-- Same Building: tables, grants, row level security and policies.
-- Source of truth: docs/SPEC.md. See docs/BACKEND.md for the threat model.

-- ---------------------------------------------------------------------------
-- settings: public reference values (not user data).
-- ---------------------------------------------------------------------------
create table public.settings (
  key   text primary key,
  value text not null
);
alter table public.settings enable row level security;
-- Public reference data (the Ontario guideline), readable by everyone.
create policy "settings_read_all" on public.settings for select
  to anon, authenticated using (true);
grant select on public.settings to anon, authenticated;

insert into public.settings (key, value) values ('guideline_pct', '2.1');  -- Ontario 2026 rent increase guideline

-- ---------------------------------------------------------------------------
-- buildings
-- ---------------------------------------------------------------------------
create table public.buildings (
  id               bigint generated always as identity primary key,
  name             text not null check (char_length(name) between 1 and 200),
  city             text not null check (char_length(city) between 1 and 100),
  declared_units   int  not null check (declared_units between 1 and 5000),
  k                int  not null default 5 check (k >= 5),
  invite_code_hash text unique,                       -- sha256 hex; null for the demo building (cannot be joined)
  is_demo          boolean not null default false,
  created_by       text default auth.uid() references auth."user"(id) on delete set null
);
create index buildings_created_by_idx on public.buildings (created_by);
alter table public.buildings enable row level security;

-- ---------------------------------------------------------------------------
-- memberships: who belongs to which building, and only a has_submitted flag.
-- ---------------------------------------------------------------------------
create table public.memberships (
  id            bigint generated always as identity primary key,
  building_id   bigint not null references public.buildings(id) on delete cascade,
  user_id       text   not null default auth.uid() references auth."user"(id) on delete cascade,
  has_submitted boolean not null default false,
  unique (building_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);
alter table public.memberships enable row level security;

-- ---------------------------------------------------------------------------
-- submissions: banded values only. NO user id, NO timestamp column.
-- Random uuid key so the key itself does not encode insert order.
-- ---------------------------------------------------------------------------
create table public.submissions (
  id              uuid primary key default gen_random_uuid(),
  building_id     bigint not null references public.buildings(id) on delete cascade,
  rent_band       int not null check (rent_band >= 0 and rent_band % 100 = 0),   -- floor of current rent to $100
  increase_band   int not null check (increase_band between -100 and 100),      -- floor of increase %, whole points
  above_guideline boolean not null,                                             -- exact % > guideline at submit time
  bedrooms        int not null check (bedrooms between 0 and 5),                -- 0 = studio, 5 = 5+
  withdraw_hash   text unique                                                   -- sha256 hex; null for demo rows
);
create index submissions_building_idx on public.submissions (building_id);
alter table public.submissions enable row level security;
-- Deliberately NO grant and NO policy: nobody reads or writes submissions
-- through the Data API. Only the definer functions in schema private do.

-- ---------------------------------------------------------------------------
-- summaries: the published snapshot per building (recomputed only at batch thresholds).
-- ---------------------------------------------------------------------------
create table public.summaries (
  building_id            bigint primary key references public.buildings(id) on delete cascade,
  n                      int not null,
  published_at           timestamptz not null default now(),
  median_rent_band       int not null,
  q1_increase_band       int not null,
  median_increase_band   int not null,
  q3_increase_band       int not null,
  above_guideline        int not null,
  exceeds_declared_units boolean not null default false
);
alter table public.summaries enable row level security;

-- ---------------------------------------------------------------------------
-- Policies. Membership is read as the caller (own rows only), so no definer
-- helper is needed and there is no policy recursion.
-- ---------------------------------------------------------------------------
create policy "memberships_select_own" on public.memberships for select
  to authenticated using (user_id = (select auth.uid()));

create policy "buildings_select_member" on public.buildings for select
  to authenticated using (
    id in (select m.building_id from public.memberships m where m.user_id = (select auth.uid()))
  );

create policy "summaries_select_member" on public.summaries for select
  to authenticated using (
    building_id in (select m.building_id from public.memberships m where m.user_id = (select auth.uid()))
  );

-- Read-only grants, column-scoped: the invite hash and creator id are never served.
-- No insert/update/delete grants: every write goes through the functions.
grant select (id, name, city, declared_units, k, is_demo) on public.buildings to authenticated;
grant select (id, building_id, user_id, has_submitted) on public.memberships to authenticated;
grant select on public.summaries to authenticated;
