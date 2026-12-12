-- Demo building: fictional address, synthetic data, clearly flagged is_demo = true.
-- It lives in a migration, not seed.sql, because the deployed landing page needs it
-- and `deploy` never runs seed.sql (aws-amplify skill: reference data a deployed app
-- needs belongs in a migration).
-- No invite code (invite_code_hash null): nobody can join it, so nobody can submit to
-- it or read its rows; only demo_preview() aggregates it.

create unique index buildings_one_demo_idx on public.buildings (is_demo) where is_demo;

with demo as (
  insert into public.buildings (name, city, declared_units, k, invite_code_hash, is_demo, created_by)
  values ('88 Cedar Row', 'Toronto', 24, 5, null, true, null)
  returning id
)
-- Four simulated neighbours, banded values only (bands follow the same rules as submit_rent):
--   rent band | increase band | above 2.1% | bedrooms
insert into public.submissions (building_id, rent_band, increase_band, above_guideline, bedrooms, withdraw_hash)
select demo.id, v.rent_band, v.increase_band, v.above_guideline, v.bedrooms, null
  from demo, (values
    (1900, 4, true,  1),   -- e.g. 1950 -> 2041 (+4.7%)
    (2200, 2, false, 2),   -- e.g. 2200 -> 2246 (+2.09%)
    (2400, 5, true,  2),   -- e.g. 2480 -> 2604 (+5.0%)
    (1700, 2, false, 0)    -- e.g. 1725 -> 1761 (+2.09%), studio
  ) as v(rent_band, increase_band, above_guideline, bedrooms);
