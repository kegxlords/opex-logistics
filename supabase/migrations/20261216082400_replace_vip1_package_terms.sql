-- Replace VIP 1 terms for future purchases; existing leases retain their saved terms.
update public.units
set price = 8000,
    daily_yield = 3300,
    duration_days = 4,
    description = '₦8,000 package · 4-day cycle · ₦13,200 total earnings.'
where slug = 'vip-1'
  and status = 'live';
