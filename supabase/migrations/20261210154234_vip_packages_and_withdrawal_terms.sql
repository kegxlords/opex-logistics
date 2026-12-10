begin;

-- Preserve existing lease snapshots while retiring the previous live catalogue.
-- Existing leases continue with their stored price, yield, duration and schedule.
drop trigger if exists enforce_vip5_package_terms on public.units;
drop function if exists public.enforce_vip5_package_terms();
drop function if exists public.vip_package_rank(text);

update public.units
set status = 'deleted'
where status = 'live';

insert into public.units (
  slug, name, tier, price, daily_yield, duration_days, income_drop_days,
  purchase_limit, bedrooms, bathrooms, sqm, image_url, amenities, description,
  status, sort_order
) values
  ('vip-1', 'VIP 1', 'VIP 1', 1000, 750, 2, '0,1,2,3,4,5,6', 2147483647, 1, 1, 0, null, '{}', '₦1,000 package · 2-day cycle · ₦1,500 total earnings.', 'live', 0),
  ('vip-2', 'VIP 2', 'VIP 2', 4000, 2000, 3, '0,1,2,3,4,5,6', 2147483647, 1, 1, 0, null, '{}', '₦4,000 package · 3-day cycle · ₦6,000 total earnings.', 'live', 1),
  ('vip-3', 'VIP 3', 'VIP 3', 10000, 3000, 5, '0,1,2,3,4,5,6', 2147483647, 1, 1, 0, null, '{}', '₦10,000 package · 5-day cycle · ₦15,000 total earnings.', 'live', 2),
  ('vip-4', 'VIP 4', 'VIP 4', 30000, 5000, 7, '0,1,2,3,4,5,6', 2147483647, 1, 1, 0, null, '{}', '₦30,000 package · 7-day cycle · ₦35,000 total earnings.', 'live', 3),
  ('vip-5', 'VIP 5', 'VIP 5', 80000, 10000, 10, '0,1,2,3,4,5,6', 2147483647, 1, 1, 0, null, '{}', '₦80,000 package · 10-day cycle · ₦100,000 total earnings.', 'live', 4)
on conflict (slug) do update set
  name = excluded.name,
  tier = excluded.tier,
  price = excluded.price,
  daily_yield = excluded.daily_yield,
  duration_days = excluded.duration_days,
  income_drop_days = excluded.income_drop_days,
  purchase_limit = excluded.purchase_limit,
  bedrooms = excluded.bedrooms,
  bathrooms = excluded.bathrooms,
  sqm = excluded.sqm,
  image_url = excluded.image_url,
  amenities = excluded.amenities,
  description = excluded.description,
  status = excluded.status,
  sort_order = excluded.sort_order;

insert into public.settings (key, value) values
  ('min_withdrawal', '700'),
  ('withdrawal_fee', '10'),
  ('referral_l1', '10'),
  ('referral_l2', '0'),
  ('referral_l3', '0'),
  ('withdrawal_days', '0,1,2,3,4,5,6'),
  ('withdrawal_start', '10:00'),
  ('withdrawal_end', '17:00')
on conflict (key) do update set value = excluded.value;

commit;
