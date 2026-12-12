begin;

insert into public.settings (key, value)
values ('withdrawal_end', '19:30')
on conflict (key) do update
set value = excluded.value;

commit;
