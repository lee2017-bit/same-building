-- Ontario's rent increase guideline for 2027 is 1.9% (2026 was 2.1%). It applies to increases
-- that take effect in 2027, which is what today's notices are for.
-- Source: https://www.ontario.ca/page/residential-rent-increases
update public.settings set value = '1.9' where key = 'guideline_pct';

-- Existing submissions were compared with 2.1%. Bands are whole points, so an increase band of 2
-- or more is at least 2.0%: certainly above 1.9%.
-- Band-1 rows (1.00-1.99%) keep their flag: whether one lies between 1.9% and 2.0% can't be
-- recomputed from a band, and the exact increase was never stored.
-- Published summaries are not touched: they change at their next batch threshold, as always.
update public.submissions set above_guideline = true
 where increase_band >= 2 and not above_guideline;

-- Demo building: the same four fictional neighbours, for 2027. The two who got the guideline
-- increase now get 1.9% (band 1, not above); the other two are unchanged.
delete from public.submissions s
 using public.buildings b
 where b.id = s.building_id and b.is_demo;

--   rent band | increase band | above 1.9% | bedrooms
insert into public.submissions (building_id, rent_band, increase_band, above_guideline, bedrooms, withdraw_hash)
select demo.id, v.rent_band, v.increase_band, v.above_guideline, v.bedrooms, null
  from public.buildings demo, (values
    (1900, 4, true,  1),   -- e.g. 1950 -> 2041 (+4.7%)
    (2200, 1, false, 2),   -- e.g. 2200 -> 2241.80 (+1.9%, exactly the guideline)
    (2400, 5, true,  2),   -- e.g. 2480 -> 2604 (+5.0%)
    (1700, 1, false, 0)    -- e.g. 1725 -> 1757.77 (+1.9%, rounded down to the cent), studio
  ) as v(rent_band, increase_band, above_guideline, bedrooms)
 where demo.is_demo;
