-- Admin-issued, one-time gift codes with a server-assigned, immutable NGN value.
-- Historical Spin & Win rows and wallet transactions are preserved; only new issuance/claims stop.

insert into public.settings (key, value) values
  ('gift_code_min_amount', '30'),
  ('gift_code_max_amount', '300')
on conflict (key) do nothing;

create table if not exists public.gift_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  amount numeric(15,2) not null check (amount >= 1 and amount <= 1000000 and amount = trunc(amount)),
  is_active boolean not null default true,
  used_count integer not null default 0 check (used_count in (0, 1)),
  max_uses integer not null default 1 check (max_uses = 1),
  expires_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists gift_codes_created_at_idx on public.gift_codes (created_at desc);

create table if not exists public.gift_code_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null unique references public.gift_codes(id) on delete restrict,
  code text not null,
  user_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric(15,2) not null check (amount >= 1 and amount <= 1000000 and amount = trunc(amount)),
  redeemed_at timestamptz not null default now()
);
create index if not exists gift_code_redemptions_user_idx
  on public.gift_code_redemptions (user_id, redeemed_at desc);

alter table public.gift_codes enable row level security;
alter table public.gift_code_redemptions enable row level security;
revoke all on public.gift_codes, public.gift_code_redemptions from public, anon, authenticated;
grant all on public.gift_codes, public.gift_code_redemptions to service_role;

drop function if exists public.redeem_gift_code(uuid, uuid);
create function public.redeem_gift_code(p_user uuid, p_code uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code public.gift_codes%rowtype;
  v_reference text;
begin
  if p_user is null or p_code is null then
    raise exception 'A member and gift code are required.';
  end if;

  select * into v_code
  from public.gift_codes
  where id = p_code
  for update;
  if not found then raise exception 'That gift code is not valid.'; end if;
  if not v_code.is_active then raise exception 'This gift code is no longer active.'; end if;
  if v_code.expires_at is not null and v_code.expires_at <= now() then
    raise exception 'This gift code has expired.';
  end if;
  if v_code.used_count >= v_code.max_uses then
    raise exception 'This gift code has already been redeemed.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and is_active is distinct from false) then
    raise exception 'Member account was not found or is suspended.';
  end if;

  insert into public.gift_code_redemptions (code_id, code, user_id, amount)
  values (v_code.id, v_code.code, p_user, v_code.amount);

  update public.gift_codes set used_count = 1 where id = v_code.id;

  v_reference := 'GFT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  insert into public.transactions (user_id, type, amount, fee, net_amount, description, reference, status)
  values (p_user, 'gift_code_redemption', v_code.amount, 0, v_code.amount,
          'Gift code ' || v_code.code || ' redeemed', v_reference, 'completed');

  update public.wallets
  set balance = balance + v_code.amount, updated_at = now()
  where user_id = p_user;
  if not found then raise exception 'Member wallet was not found.'; end if;

  return v_code.amount;
end;
$$;
revoke all on function public.redeem_gift_code(uuid, uuid) from public, anon, authenticated;
grant execute on function public.redeem_gift_code(uuid, uuid) to service_role;

-- Stop new referral spins and disable the claim RPC without deleting its historical ledger.
drop trigger if exists queue_referral_spin_on_success_deposit on public.transactions;
revoke all on function public.queue_referral_spin_on_success_deposit() from public, anon, authenticated, service_role;
revoke all on function public.spin_referral_opportunity(uuid, uuid) from public, anon, authenticated, service_role;

-- Gift amount bounds are admin-only configuration; member-readable settings remain unchanged
-- except that the retired Spin prize setting is no longer exposed.
drop policy if exists settings_public_read on public.settings;
drop policy if exists settings_member_read on public.settings;
create policy settings_member_read on public.settings for select using (key in (
  'min_deposit','max_deposit','min_withdrawal','max_withdrawal','withdrawal_fee','withdrawals_per_day',
  'income_days','income_drop_days','welcome_bonus','checkin_bonus','streak_7','streak_14','streak_30',
  'withdrawal_days','withdrawal_start','withdrawal_end','withdrawal_mode',
  'deposit_bank_1_name','deposit_bank_1_account_number','deposit_bank_1_account_name',
  'deposit_bank_2_name','deposit_bank_2_account_number','deposit_bank_2_account_name',
  'bank_name','account_number','account_name','whatsapp_link','telegram_link','support_link','support_email'
));
