-- Set the bonus for future member signups to ₦100.
insert into public.settings (key, value)
select key, value
from (values ('welcome_bonus', '100')) as requested_setting(key, value)
limit 1
on conflict (key) do update set value = excluded.value;
