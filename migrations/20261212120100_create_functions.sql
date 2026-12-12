-- Same Building: functions.
-- Pattern ("public counts over private rows", aws-amplify skill): the work is done by
-- SECURITY DEFINER functions in schema `private` (not served by /rest/rpc), each with
-- search_path = '', fully qualified names, and an auth.uid() check in its body.
-- Thin SECURITY INVOKER wrappers in `public` make them callable via backend.rpc(...).
-- Execute is granted only to the role that needs each one.

create schema private;
revoke all on schema private from public;
alter default privileges in schema private revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- Pure helpers (no grants to API roles; only the definer functions call them)
-- ---------------------------------------------------------------------------
create function private.hash_code(p_code text) returns text
language sql immutable set search_path = ''
as $$ select encode(pg_catalog.sha256(pg_catalog.convert_to(p_code, 'UTF8')), 'hex') $$;

-- 122 random bits (uuid v4) as 32 hex chars, with a readable prefix.
create function private.new_code(p_prefix text) returns text
language sql volatile set search_path = ''
as $$ select p_prefix || pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '') $$;

-- $100 bands, floor: 2349.99 -> 2300
create function private.rent_band(p_rent numeric) returns int
language sql immutable set search_path = ''
as $$ select (pg_catalog.floor(p_rent / 100) * 100)::int $$;

-- exact increase in percent (never stored)
create function private.increase_pct(p_current numeric, p_new numeric) returns numeric
language sql immutable set search_path = ''
as $$ select (p_new - p_current) / p_current * 100 $$;

-- whole-point bands, floor: 2.1% -> 2, 4.99% -> 4, -0.5% -> -1
create function private.increase_band(p_current numeric, p_new numeric) returns int
language sql immutable set search_path = ''
as $$ select pg_catalog.floor(private.increase_pct(p_current, p_new))::int $$;

create function private.guideline_pct() returns numeric
language sql stable set search_path = ''
as $$ select s.value::numeric from public.settings s where s.key = 'guideline_pct' $$;

-- Batch thresholds: 5, 8, 12, 16, 20, then every +5 (25, 30, ...), never below k.
create function private.is_threshold(p_n int, p_k int) returns boolean
language sql immutable set search_path = ''
as $$ select p_n >= p_k and (p_n = any (array[5, 8, 12, 16, 20]) or (p_n > 20 and p_n % 5 = 0)) $$;

create function private.next_threshold(p_n int, p_k int) returns int
language plpgsql immutable set search_path = ''
as $$
declare t int := p_n + 1;
begin
  while not private.is_threshold(t, p_k) loop
    t := t + 1;
  end loop;
  return t;
end $$;

-- Aggregates over a building's banded rows, optionally plus one extra (hypothetical) row.
-- Only median / quartiles (percentile_disc: always an actual band, never interpolated)
-- and a count above the guideline. Never min or max.
create function private.compute_summary(
  p_building_id bigint,
  p_extra_rent_band int default null,
  p_extra_increase_band int default null,
  p_extra_above boolean default null
) returns table (
  n int, median_rent_band int, q1_increase_band int,
  median_increase_band int, q3_increase_band int, above_guideline int
)
language sql stable set search_path = ''
as $$
  with r as (
    select s.rent_band, s.increase_band, s.above_guideline
      from public.submissions s where s.building_id = p_building_id
    union all
    select p_extra_rent_band, p_extra_increase_band, p_extra_above
     where p_extra_rent_band is not null
  )
  select count(*)::int,
         percentile_disc(0.5)  within group (order by r.rent_band),
         percentile_disc(0.25) within group (order by r.increase_band),
         percentile_disc(0.5)  within group (order by r.increase_band),
         percentile_disc(0.75) within group (order by r.increase_band),
         (count(*) filter (where r.above_guideline))::int
    from r
$$;

-- Called after every insert/delete on submissions, with the building row locked.
-- Recomputes the snapshot ONLY when the count is exactly a batch threshold;
-- removes it when the count drops below k; otherwise only refreshes the
-- "more submissions than declared units" flag.
create function private.refresh_summary(p_building_id bigint) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_k int; v_units int; v_n int;
begin
  select b.k, b.declared_units into v_k, v_units from public.buildings b where b.id = p_building_id;
  select count(*)::int into v_n from public.submissions s where s.building_id = p_building_id;

  if v_n < v_k then
    delete from public.summaries where building_id = p_building_id;
  elsif private.is_threshold(v_n, v_k) then
    insert into public.summaries as t (building_id, n, published_at, median_rent_band,
        q1_increase_band, median_increase_band, q3_increase_band, above_guideline, exceeds_declared_units)
    select p_building_id, c.n, now(), c.median_rent_band, c.q1_increase_band,
           c.median_increase_band, c.q3_increase_band, c.above_guideline, v_n > v_units
      from private.compute_summary(p_building_id) c
    on conflict (building_id) do update set
      n = excluded.n, published_at = excluded.published_at,
      median_rent_band = excluded.median_rent_band,
      q1_increase_band = excluded.q1_increase_band,
      median_increase_band = excluded.median_increase_band,
      q3_increase_band = excluded.q3_increase_band,
      above_guideline = excluded.above_guideline,
      exceeds_declared_units = excluded.exceeds_declared_units;
  else
    update public.summaries set exceeds_declared_units = v_n > v_units
     where building_id = p_building_id;
  end if;
end $$;

create function private.require_uid() returns text
language plpgsql stable set search_path = ''
as $$
declare v_uid text := auth.uid();
begin
  if v_uid is null then
    raise exception 'sign-in required' using errcode = '42501';
  end if;
  return v_uid;
end $$;

create function private.validate_rents(p_current numeric, p_new numeric, p_bedrooms int) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_current is null or p_new is null or p_bedrooms is null then
    raise exception 'current_rent, new_rent and bedrooms are required' using errcode = '22023';
  end if;
  if p_current < 100 or p_current > 50000 or p_new < 100 or p_new > 50000 then
    raise exception 'rent must be between 100 and 50000' using errcode = '22023';
  end if;
  if p_bedrooms < 0 or p_bedrooms > 5 then
    raise exception 'bedrooms must be 0 (studio) to 5 (5+)' using errcode = '22023';
  end if;
  if private.increase_pct(p_current, p_new) < -50 or private.increase_pct(p_current, p_new) >= 100 then
    raise exception 'increase must be between -50%% and 100%%' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER entry points
-- ---------------------------------------------------------------------------

-- Returns the plaintext invite code ONCE; only its hash is stored. Creator becomes a member.
create function private.create_building(p_name text, p_city text, p_declared_units int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  v_code text := private.new_code('sb-');
  v_id bigint;
begin
  insert into public.buildings (name, city, declared_units, invite_code_hash, is_demo, created_by)
  values (pg_catalog.btrim(p_name), pg_catalog.btrim(p_city), p_declared_units, private.hash_code(v_code), false, v_uid)
  returning id into v_id;
  insert into public.memberships (building_id, user_id) values (v_id, v_uid);
  return jsonb_build_object('building_id', v_id, 'invite_code', v_code);
end $$;

create function private.join_building(p_invite_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  v_id bigint;
begin
  select b.id into v_id from public.buildings b
   where b.invite_code_hash = private.hash_code(pg_catalog.btrim(p_invite_code)) and not b.is_demo;
  if v_id is null then
    raise exception 'invalid invite code' using errcode = 'P0002';
  end if;
  insert into public.memberships (building_id, user_id) values (v_id, v_uid)
  on conflict (building_id, user_id) do nothing;
  return jsonb_build_object('building_id', v_id);
end $$;

-- Once per member. Stores bands only; returns a one-time withdraw code (only its hash is stored,
-- and nothing links it to the member).
create function private.submit_rent(p_building_id bigint, p_current numeric, p_new numeric, p_bedrooms int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  v_is_demo boolean;
  v_has_submitted boolean;
  v_code text := private.new_code('wd-');
begin
  perform private.validate_rents(p_current, p_new, p_bedrooms);

  -- Lock order everywhere: building, then membership. Serializes snapshot recomputation.
  select b.is_demo into v_is_demo from public.buildings b where b.id = p_building_id for update;
  select m.has_submitted into v_has_submitted from public.memberships m
   where m.building_id = p_building_id and m.user_id = v_uid for update;
  if v_has_submitted is null then
    raise exception 'not a member of this building' using errcode = '42501';
  end if;
  if v_is_demo then
    raise exception 'the demo building does not accept submissions' using errcode = '42501';
  end if;
  if v_has_submitted then
    raise exception 'already submitted for this building' using errcode = 'P0001';
  end if;

  insert into public.submissions (building_id, rent_band, increase_band, above_guideline, bedrooms, withdraw_hash)
  values (p_building_id,
          private.rent_band(p_current),
          private.increase_band(p_current, p_new),
          private.increase_pct(p_current, p_new) > private.guideline_pct(),
          p_bedrooms,
          private.hash_code(v_code));
  update public.memberships set has_submitted = true
   where building_id = p_building_id and user_id = v_uid;

  perform private.refresh_summary(p_building_id);
  return jsonb_build_object('withdraw_code', v_code);
end $$;

-- Deletes the submission the code belongs to. The caller must be signed in and a member of
-- that building (a leaked code is useless to outsiders). has_submitted stays true: the
-- submission is not linked to an account, so withdrawing does not re-open submitting.
create function private.withdraw_submission(p_withdraw_code text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  v_hash text := private.hash_code(pg_catalog.btrim(p_withdraw_code));
  v_building bigint;
begin
  select s.building_id into v_building from public.submissions s where s.withdraw_hash = v_hash;
  if v_building is null or not exists (
       select 1 from public.memberships m where m.building_id = v_building and m.user_id = v_uid) then
    raise exception 'invalid withdraw code' using errcode = 'P0002';
  end if;

  perform 1 from public.buildings b where b.id = v_building for update;
  delete from public.submissions s where s.withdraw_hash = v_hash;
  if not found then
    raise exception 'invalid withdraw code' using errcode = 'P0002';
  end if;

  perform private.refresh_summary(v_building);
  return jsonb_build_object('withdrawn', true, 'building_id', v_building);
end $$;

-- Members only. Returns the published snapshot, or a locked state with n_submitted and k.
create function private.get_summary(p_building_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  b record;
  s record;
  v_n int;
begin
  if not exists (select 1 from public.memberships m where m.building_id = p_building_id and m.user_id = v_uid) then
    raise exception 'not a member of this building' using errcode = '42501';
  end if;

  select x.k, x.declared_units into b from public.buildings x where x.id = p_building_id;
  select count(*)::int into v_n from public.submissions x where x.building_id = p_building_id;
  select * into s from public.summaries x where x.building_id = p_building_id;

  if not found then
    return jsonb_build_object(
      'status', 'locked',
      'building_id', p_building_id,
      'n_submitted', v_n,
      'k', b.k,
      'declared_units', b.declared_units,
      'exceeds_declared_units', v_n > b.declared_units,
      'guideline_pct', private.guideline_pct());
  end if;

  return jsonb_build_object(
    'status', 'unlocked',
    'building_id', p_building_id,
    'n_submitted', v_n,
    'k', b.k,
    'declared_units', b.declared_units,
    'exceeds_declared_units', v_n > b.declared_units,
    'guideline_pct', private.guideline_pct(),
    'next_update_at', private.next_threshold(s.n, b.k),
    'snapshot', jsonb_build_object(
      'n', s.n,
      'published_at', s.published_at,
      'median_rent_band', s.median_rent_band,
      'q1_increase_band', s.q1_increase_band,
      'median_increase_band', s.median_increase_band,
      'q3_increase_band', s.q3_increase_band,
      'above_guideline', s.above_guideline,
      'exceeds_declared_units', s.exceeds_declared_units));
end $$;

-- Anonymous demo: what the demo building's summary would look like with the visitor as
-- one more submission. STABLE, so Postgres itself refuses any write inside it: nothing
-- the visitor types is stored.
create function private.demo_preview(p_current numeric, p_new numeric, p_bedrooms int) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  b record;
  c record;
  v_rent int;
  v_inc int;
  v_above boolean;
begin
  perform private.validate_rents(p_current, p_new, p_bedrooms);
  select x.id, x.name, x.city, x.k, x.declared_units into b
    from public.buildings x where x.is_demo order by x.id limit 1;
  if not found then
    raise exception 'demo building not found' using errcode = 'P0002';
  end if;

  v_rent  := private.rent_band(p_current);
  v_inc   := private.increase_band(p_current, p_new);
  v_above := private.increase_pct(p_current, p_new) > private.guideline_pct();

  select * into c from private.compute_summary(b.id, v_rent, v_inc, v_above);

  return jsonb_build_object(
    'sample_data', true,
    'building', jsonb_build_object('name', b.name, 'city', b.city, 'is_demo', true),
    'status', case when c.n >= b.k then 'unlocked' else 'locked' end,
    'n_submitted', c.n,
    'k', b.k,
    'declared_units', b.declared_units,
    'exceeds_declared_units', c.n > b.declared_units,
    'guideline_pct', private.guideline_pct(),
    'your_bands', jsonb_build_object('rent_band', v_rent, 'increase_band', v_inc, 'above_guideline', v_above),
    'snapshot', case when c.n >= b.k then jsonb_build_object(
      'n', c.n,
      'median_rent_band', c.median_rent_band,
      'q1_increase_band', c.q1_increase_band,
      'median_increase_band', c.median_increase_band,
      'q3_increase_band', c.q3_increase_band,
      'above_guideline', c.above_guideline) end);
end $$;

-- ---------------------------------------------------------------------------
-- Public wrappers (SECURITY INVOKER), served at /rest/rpc/<name>
-- ---------------------------------------------------------------------------
create function public.create_building(name text, city text, declared_units int) returns jsonb
language sql volatile set search_path = ''
as $$ select private.create_building($1, $2, $3) $$;

create function public.join_building(invite_code text) returns jsonb
language sql volatile set search_path = ''
as $$ select private.join_building($1) $$;

create function public.submit_rent(building_id bigint, current_rent numeric, new_rent numeric, bedrooms int) returns jsonb
language sql volatile set search_path = ''
as $$ select private.submit_rent($1, $2, $3, $4) $$;

create function public.withdraw_submission(withdraw_code text) returns jsonb
language sql volatile set search_path = ''
as $$ select private.withdraw_submission($1) $$;

create function public.get_summary(building_id bigint) returns jsonb
language sql stable set search_path = ''
as $$ select private.get_summary($1) $$;

create function public.demo_preview(current_rent numeric, new_rent numeric, bedrooms int) returns jsonb
language sql stable set search_path = ''
as $$ select private.demo_preview($1, $2, $3) $$;

-- ---------------------------------------------------------------------------
-- Grants: execute only to the role that needs it.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.create_building(text, text, int), public.join_building(text),
  public.submit_rent(bigint, numeric, numeric, int), public.withdraw_submission(text),
  public.get_summary(bigint), public.demo_preview(numeric, numeric, int)
  from public, anon, authenticated;

grant usage on schema private to anon, authenticated;

grant execute on function
  private.create_building(text, text, int), public.create_building(text, text, int),
  private.join_building(text), public.join_building(text),
  private.submit_rent(bigint, numeric, numeric, int), public.submit_rent(bigint, numeric, numeric, int),
  private.withdraw_submission(text), public.withdraw_submission(text),
  private.get_summary(bigint), public.get_summary(bigint)
  to authenticated;

-- The demo is the one thing a signed-out visitor may call.
grant execute on function
  private.demo_preview(numeric, numeric, int), public.demo_preview(numeric, numeric, int)
  to anon, authenticated;
