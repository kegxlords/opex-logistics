-- Spin & Win: one eligible spin for a direct referrer per successful referred deposit.
-- Existing completed deposits are intentionally not backfilled.

create table if not exists public.spin_opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null references public.profiles(id) on delete cascade,
  source_tx_id uuid not null unique references public.transactions(id) on delete cascade,
  prize_amount numeric(15,2),
  prize_index integer,
  prize_options jsonb,
  reward_transaction_id uuid unique references public.transactions(id) on delete restrict,
  spun_at timestamptz,
  created_at timestamptz not null default now(),
  constraint spin_opportunities_not_self check (user_id <> referred_user_id),
  constraint spin_opportunities_result_check check (
    (spun_at is null and prize_amount is null and prize_index is null and prize_options is null and reward_transaction_id is null)
    or
    (spun_at is not null and prize_amount is not null and prize_amount > 0
      and prize_index is not null and prize_index >= 0 and prize_options is not null
      and jsonb_typeof(prize_options) = 'array' and reward_transaction_id is not null)
  )
);
create index if not exists spin_opportunities_user_available_idx
  on public.spin_opportunities (user_id, created_at) where spun_at is null;
create index if not exists spin_opportunities_user_history_idx
  on public.spin_opportunities (user_id, spun_at desc) where spun_at is not null;

insert into public.settings (key, value)
values ('spin_prizes', '[30,50,65,90,125,180,250,300]')
on conflict (key) do nothing;

create or replace function public.queue_referral_spin_on_success_deposit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referrer uuid;
begin
  if new.type <> 'deposit' or new.status <> 'completed' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'completed' then
    return new;
  end if;

  select referred_by into v_referrer
  from public.profiles
  where id = new.user_id;

  if v_referrer is not null and v_referrer <> new.user_id then
    insert into public.spin_opportunities (user_id, referred_user_id, source_tx_id)
    values (v_referrer, new.user_id, new.id)
    on conflict (source_tx_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists queue_referral_spin_on_success_deposit on public.transactions;
create trigger queue_referral_spin_on_success_deposit
after insert or update of status on public.transactions
for each row execute function public.queue_referral_spin_on_success_deposit();

create or replace function public.spin_referral_opportunity(p_user uuid, p_opportunity uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_opportunity public.spin_opportunities%rowtype;
  v_options jsonb;
  v_count integer;
  v_index integer;
  v_random bytea;
  v_draw bigint;
  v_limit bigint;
  v_amount numeric(15,2);
  v_transaction uuid;
  v_spun_at timestamptz;
  v_reference text;
begin
  if p_user is null or p_opportunity is null then
    raise exception 'A member and eligible spin are required.';
  end if;

  select * into v_opportunity
  from public.spin_opportunities
  where id = p_opportunity and user_id = p_user
  for update;
  if not found then
    raise exception 'This spin is not available for your account.';
  end if;

  if v_opportunity.spun_at is not null then
    return jsonb_build_object(
      'opportunity_id', v_opportunity.id,
      'prize_amount', v_opportunity.prize_amount,
      'prize_index', v_opportunity.prize_index,
      'prizes', v_opportunity.prize_options,
      'spun_at', v_opportunity.spun_at,
      'transaction_id', v_opportunity.reward_transaction_id,
      'replayed', true
    );
  end if;

  select value::jsonb into v_options
  from public.settings
  where key = 'spin_prizes';
  if v_options is null or jsonb_typeof(v_options) <> 'array' then
    raise exception 'Spin prizes are not configured correctly.';
  end if;

  v_count := jsonb_array_length(v_options);
  if v_count < 2 or v_count > 16 then
    raise exception 'Spin prizes must contain between 2 and 16 amounts.';
  end if;

  -- Use cryptographically strong UUID bytes and reject the uneven tail so every segment has equal odds.
  v_limit := floor(4294967296::numeric / v_count)::bigint * v_count;
  loop
    v_random := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
    v_draw := get_byte(v_random, 0)::bigint * 16777216
      + get_byte(v_random, 1)::bigint * 65536
      + get_byte(v_random, 2)::bigint * 256
      + get_byte(v_random, 3)::bigint;
    exit when v_draw < v_limit;
  end loop;
  v_index := (v_draw % v_count)::integer;
  begin
    v_amount := (v_options ->> v_index)::numeric;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'A configured spin prize is invalid.';
  end;
  if v_amount <= 0 or v_amount > 1000000 or round(v_amount, 2) <> v_amount then
    raise exception 'A configured spin prize is outside the allowed range.';
  end if;

  v_reference := 'SPN-' || upper(substr(replace(v_opportunity.id::text, '-', ''), 1, 16));
  insert into public.transactions (user_id, type, amount, fee, net_amount, description, reference, status)
  values (p_user, 'spin_reward', v_amount, 0, v_amount, 'Spin & Win reward', v_reference, 'completed')
  returning id into v_transaction;

  update public.wallets
  set balance = balance + v_amount, updated_at = now()
  where user_id = p_user;
  if not found then
    raise exception 'Member wallet was not found.';
  end if;

  v_spun_at := now();
  update public.spin_opportunities
  set prize_amount = v_amount,
      prize_index = v_index,
      prize_options = v_options,
      reward_transaction_id = v_transaction,
      spun_at = v_spun_at
  where id = v_opportunity.id;

  return jsonb_build_object(
    'opportunity_id', v_opportunity.id,
    'prize_amount', v_amount,
    'prize_index', v_index,
    'prizes', v_options,
    'spun_at', v_spun_at,
    'transaction_id', v_transaction,
    'replayed', false
  );
end;
$$;

alter table public.spin_opportunities enable row level security;
drop policy if exists spin_opportunities_self_read on public.spin_opportunities;
create policy spin_opportunities_self_read on public.spin_opportunities
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists spin_opportunities_admin_read on public.spin_opportunities;
create policy spin_opportunities_admin_read on public.spin_opportunities
  for select to authenticated using (public.is_admin());
revoke all on public.spin_opportunities from public, anon, authenticated;
grant select on public.spin_opportunities to authenticated;
grant all on public.spin_opportunities to service_role;

revoke all on function public.queue_referral_spin_on_success_deposit() from public, anon, authenticated;
revoke all on function public.spin_referral_opportunity(uuid, uuid) from public, anon, authenticated;
grant execute on function public.spin_referral_opportunity(uuid, uuid) to service_role;

-- Keep the existing member-visible setting keys and expose only the prize list in addition.
drop policy if exists settings_public_read on public.settings;
drop policy if exists settings_member_read on public.settings;
create policy settings_member_read on public.settings for select using (key in (
  'min_deposit','max_deposit','min_withdrawal','max_withdrawal','withdrawal_fee','withdrawals_per_day',
  'income_days','income_drop_days','welcome_bonus','checkin_bonus','streak_7','streak_14','streak_30',
  'withdrawal_days','withdrawal_start','withdrawal_end','withdrawal_mode','spin_prizes',
  'deposit_bank_1_name','deposit_bank_1_account_number','deposit_bank_1_account_name',
  'deposit_bank_2_name','deposit_bank_2_account_number','deposit_bank_2_account_name',
  'bank_name','account_number','account_name','whatsapp_link','telegram_link','support_link','support_email'
));
