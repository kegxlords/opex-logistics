-- Switch deposits to manual transfer and publish the supplied receiving account.
insert into public.settings (key, value)
select key, value
from (values
  ('deposit_mode', 'manual'),
  ('deposit_bank_1_name', 'KUDA BANK'),
  ('deposit_bank_1_account_number', '2072314340'),
  ('deposit_bank_1_account_name', 'SALANG LAWO ESBORN'),
  ('deposit_bank_2_name', ''),
  ('deposit_bank_2_account_number', ''),
  ('deposit_bank_2_account_name', ''),
  ('bank_name', 'KUDA BANK'),
  ('account_number', '2072314340'),
  ('account_name', 'SALANG LAWO ESBORN')
) as requested_settings(key, value)
limit 10
on conflict (key) do update set value = excluded.value;
