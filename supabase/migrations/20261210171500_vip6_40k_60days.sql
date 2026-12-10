-- Add VIP 6: ₦40,000 package, ₦800 daily earnings, 60-day cycle.
insert into public.units (
  slug, name, tier, price, daily_yield, duration_days, income_drop_days,
  purchase_limit, status, sort_order, description
)
select slug, name, tier, price, daily_yield, duration_days, income_drop_days,
       purchase_limit, status, sort_order, description
from (values (
  'vip-6', 'VIP 6', 'VIP 6', 40000, 800, 60, '0,1,2,3,4,5,6',
  2147483647, 'live', 5,
  '₦40,000 package · 60-day cycle · ₦48,000 total earnings.'
)) as requested_package(
  slug, name, tier, price, daily_yield, duration_days, income_drop_days,
  purchase_limit, status, sort_order, description
)
limit 1
on conflict (slug) do update set
  name = excluded.name,
  tier = excluded.tier,
  price = excluded.price,
  daily_yield = excluded.daily_yield,
  duration_days = excluded.duration_days,
  income_drop_days = excluded.income_drop_days,
  purchase_limit = excluded.purchase_limit,
  status = excluded.status,
  sort_order = excluded.sort_order,
  description = excluded.description;
