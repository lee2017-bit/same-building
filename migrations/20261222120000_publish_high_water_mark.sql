-- Fix the "swap attack" on published snapshots.
--
-- Before: refresh_summary republished every time the count LANDED on a batch threshold.
-- A member could withdraw (8 -> 7, the snapshot stays) and wait for one newcomer (7 -> 8):
-- the snapshot was recomputed with exactly one person swapped, and the difference gave the
-- newcomer away (above_guideline alone tells whether they are above the guideline).
-- The same at k: 5 -> 4 (snapshot deleted) -> 5.
--
-- After: each building remembers the largest n it ever published (published_n). A snapshot is
-- published only at a threshold strictly ABOVE that mark. Falling below k still hides the
-- summary but keeps the mark, so the building unlocks again only at the next threshold above it.

-- ---------------------------------------------------------------------------
-- The high-water mark. Not served: `authenticated` has a column-scoped select grant on
-- public.buildings (create_tables migration) that does not include this column, and there is
-- no insert/update grant. Only the definer functions touch it.
-- ---------------------------------------------------------------------------
alter table public.buildings
  add column published_n int not null default 0 check (published_n >= 0);

comment on column public.buildings.published_n is
  'High-water mark: largest n ever published in summaries (0 = never). Never decreases. Not granted to API roles.';

-- Existing buildings: a summary's n can be lower than an earlier published n (8 -> 12 -> 8
-- republished at 8 under the old rule), and a re-locked building has no summary at all.
-- has_submitted never goes back to false, so the number of members who ever submitted bounds
-- every count the building has reached. Take the largest threshold within that bound: exact for
-- buildings without withdrawals, on the safe (later) side otherwise.
update public.buildings b
   set published_n = greatest(
     coalesce((select s.n from public.summaries s where s.building_id = b.id), 0),
     coalesce((select max(g.t)
                 from generate_series(1, (select count(*)::int from public.memberships m
                                           where m.building_id = b.id and m.has_submitted)) as g(t)
                where private.is_threshold(g.t, b.k)), 0));

-- ---------------------------------------------------------------------------
-- Called after every insert/delete on submissions, with the building row locked.
-- count < k: the snapshot is removed, the mark stays.
-- count is a threshold above the mark: the snapshot is recomputed and the mark moves up.
-- otherwise: only the "more submissions than declared units" flag is refreshed.
-- create or replace keeps the owner and the (absent) grants; search_path is restated.
-- ---------------------------------------------------------------------------
create or replace function private.refresh_summary(p_building_id bigint) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_k int; v_units int; v_published_n int; v_n int;
begin
  select b.k, b.declared_units, b.published_n into v_k, v_units, v_published_n
    from public.buildings b where b.id = p_building_id;
  select count(*)::int into v_n from public.submissions s where s.building_id = p_building_id;

  if v_n < v_k then
    delete from public.summaries where building_id = p_building_id;
  elsif private.is_threshold(v_n, v_k) and v_n > v_published_n then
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
    update public.buildings set published_n = v_n where id = p_building_id;
  else
    update public.summaries set exceeds_declared_units = v_n > v_units
     where building_id = p_building_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Members only. Same as before, except next_update_at: it now comes from the high-water mark,
-- and is also returned while locked, because a re-locked building does not unlock at k.
-- For a building that never published it is simply the first threshold (5 for k = 5).
-- ---------------------------------------------------------------------------
create or replace function private.get_summary(p_building_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid text := private.require_uid();
  b record;
  s record;
  v_n int;
  v_next int;
begin
  if not exists (select 1 from public.memberships m where m.building_id = p_building_id and m.user_id = v_uid) then
    raise exception 'not a member of this building' using errcode = '42501';
  end if;

  select x.k, x.declared_units, x.published_n into b from public.buildings x where x.id = p_building_id;
  select count(*)::int into v_n from public.submissions x where x.building_id = p_building_id;
  v_next := private.next_threshold(b.published_n, b.k);
  select * into s from public.summaries x where x.building_id = p_building_id;

  if not found then
    return jsonb_build_object(
      'status', 'locked',
      'building_id', p_building_id,
      'n_submitted', v_n,
      'k', b.k,
      'declared_units', b.declared_units,
      'exceeds_declared_units', v_n > b.declared_units,
      'guideline_pct', private.guideline_pct(),
      'next_update_at', v_next);
  end if;

  return jsonb_build_object(
    'status', 'unlocked',
    'building_id', p_building_id,
    'n_submitted', v_n,
    'k', b.k,
    'declared_units', b.declared_units,
    'exceeds_declared_units', v_n > b.declared_units,
    'guideline_pct', private.guideline_pct(),
    'next_update_at', v_next,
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
