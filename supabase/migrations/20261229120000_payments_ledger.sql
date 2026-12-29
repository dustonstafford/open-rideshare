-- Payments and payouts foundation.
-- Double-entry ledger in integer cents. Entries are append-only, balanced, and idempotent.
-- Clients never write balances, holds, payouts, refunds, or ledger rows.
-- Hold release takes an explicit clock so tests do not wait on wall time.
-- A fleet is paid like a driver, on its own connected account.
-- Standard payouts cost the payee nothing. Instant payout is off until the payee picks it.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  rider_user_id uuid not null references auth.users (id) on delete restrict,
  driver_user_id uuid references auth.users (id) on delete restrict,
  fleet_id uuid references public.fleets (id) on delete restrict,
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  status text not null check (status in ('completed', 'cancelled', 'breakdown')),
  collected_cents integer not null default 0 check (collected_cents >= 0),
  operator_fee_cents integer not null default 0 check (operator_fee_cents >= 0),
  payee_cents integer not null default 0 check (payee_cents >= 0),
  rider_charge_cents integer not null default 0 check (rider_charge_cents >= 0),
  pickup_label text not null default '',
  dropoff_label text not null default '',
  completed_at timestamptz,
  booked_trip_id uuid references public.booked_trips (id) on delete set null,
  constraint trips_one_payee check (
    (payee_kind = 'driver' and driver_user_id is not null and fleet_id is null)
    or (payee_kind = 'fleet' and fleet_id is not null and driver_user_id is null)
  ),
  constraint trips_fee_within_collected check (operator_fee_cents <= collected_cents or collected_cents = 0)
);

create table public.payment_settings (
  id integer primary key default 1 check (id = 1),
  payout_hold_days integer not null default 3 check (payout_hold_days >= 0),
  updated_at timestamptz not null default now()
);

insert into public.payment_settings (id, payout_hold_days) values (1, 3);

create table public.connect_accounts (
  id uuid primary key default gen_random_uuid(),
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  driver_user_id uuid references auth.users (id) on delete cascade,
  fleet_id uuid references public.fleets (id) on delete cascade,
  provider text not null,
  provider_account_id text not null,
  created_at timestamptz not null default now(),
  constraint connect_accounts_one_payee check (
    (payee_kind = 'driver' and driver_user_id is not null and fleet_id is null)
    or (payee_kind = 'fleet' and fleet_id is not null and driver_user_id is null)
  )
);

create unique index connect_accounts_driver_uidx on public.connect_accounts (driver_user_id) where driver_user_id is not null;
create unique index connect_accounts_fleet_uidx on public.connect_accounts (fleet_id) where fleet_id is not null;

create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null,
  memo text not null default '',
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.ledger_transactions (id) on delete restrict,
  account text not null check (length(trim(account)) > 0),
  amount_cents integer not null check (amount_cents <> 0),
  created_at timestamptz not null default now()
);

create index ledger_entries_tx_idx on public.ledger_entries (transaction_id);
create index ledger_entries_account_idx on public.ledger_entries (account);

create table public.charges (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete restrict,
  rider_user_id uuid not null references auth.users (id) on delete restrict,
  amount_cents integer not null check (amount_cents >= 0),
  processor_charge_id text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.trip_payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips (id) on delete restrict,
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  driver_user_id uuid references auth.users (id) on delete restrict,
  fleet_id uuid references public.fleets (id) on delete restrict,
  collected_cents integer not null check (collected_cents >= 0),
  operator_fee_cents integer not null check (operator_fee_cents >= 0),
  payee_cents integer not null check (payee_cents >= 0),
  rider_charge_cents integer not null check (rider_charge_cents >= 0),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.balances (
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  payee_id uuid not null,
  pending_cents integer not null default 0,
  available_cents integer not null default 0,
  paid_cents integer not null default 0 check (paid_cents >= 0),
  recovery_due_cents integer not null default 0 check (recovery_due_cents >= 0),
  negative_balance_consent boolean not null default false,
  instant_payout_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (payee_kind, payee_id),
  constraint balances_no_unconsented_negative check (
    negative_balance_consent
    or (pending_cents >= 0 and available_cents >= 0)
  )
);

create table public.holds (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete restrict,
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  payee_id uuid not null,
  amount_cents integer not null check (amount_cents >= 0),
  remaining_cents integer not null check (remaining_cents >= 0),
  released_cents integer not null default 0 check (released_cents >= 0),
  paid_out_cents integer not null default 0 check (paid_out_cents >= 0),
  release_at timestamptz not null,
  released_at timestamptz,
  frozen boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  payee_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  net_cents integer not null check (net_cents >= 0),
  speed text not null check (speed in ('standard', 'instant')),
  status text not null check (status in ('pending', 'paid', 'failed')),
  processor_payout_id text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint payouts_standard_fee_zero check (speed <> 'standard' or fee_cents = 0)
);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete restrict,
  charge_id uuid not null references public.charges (id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  from_hold_cents integer not null default 0 check (from_hold_cents >= 0),
  from_available_cents integer not null default 0 check (from_available_cents >= 0),
  operator_loss_cents integer not null default 0 check (operator_loss_cents >= 0),
  recovered_cents integer not null default 0 check (recovered_cents >= 0),
  kind text not null default 'refund' check (kind in ('refund', 'chargeback')),
  processor_refund_id text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.payment_disputes (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete restrict,
  payee_kind text not null check (payee_kind in ('driver', 'fleet')),
  payee_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  kind text not null check (kind in ('refund', 'chargeback')),
  status text not null check (status in ('open', 'decided', 'appealed', 'appeal_decided')),
  finding text check (finding is null or finding in ('payee_at_fault', 'operator_bears')),
  appeal_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  payee_kind text check (payee_kind is null or payee_kind in ('driver', 'fleet')),
  payee_id uuid,
  trip_id uuid references public.trips (id) on delete restrict,
  amount_cents integer not null check (amount_cents <> 0),
  reason text not null check (length(trim(reason)) > 0),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  event_id text primary key,
  provider text not null,
  event_type text not null,
  received_at timestamptz not null default now()
);

create table public.payment_audit (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  action text not null,
  detail jsonb not null default '{}'::jsonb
);

create or replace function public.payments_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'payments ledger is append-only' using errcode = 'P0001';
end;
$$;

create trigger ledger_transactions_append_only
  before update or delete on public.ledger_transactions
  for each row execute function public.payments_append_only();

create trigger ledger_entries_append_only
  before update or delete on public.ledger_entries
  for each row execute function public.payments_append_only();

create trigger charges_append_only
  before update or delete on public.charges
  for each row execute function public.payments_append_only();

create trigger trip_payments_append_only
  before update or delete on public.trip_payments
  for each row execute function public.payments_append_only();

create trigger refunds_no_delete
  before delete on public.refunds
  for each row execute function public.payments_append_only();

create trigger adjustments_append_only
  before update or delete on public.adjustments
  for each row execute function public.payments_append_only();

create trigger payment_audit_append_only
  before update or delete on public.payment_audit
  for each row execute function public.payments_append_only();

create or replace function public.ledger_transaction_balanced()
returns trigger
language plpgsql
as $$
declare
  total integer;
  line_count integer;
begin
  select coalesce(sum(amount_cents), 0), count(*)
    into total, line_count
  from public.ledger_entries
  where transaction_id = coalesce(new.transaction_id, old.transaction_id);
  if line_count > 0 and line_count < 2 then
    raise exception 'a ledger transaction needs at least two lines' using errcode = 'P0001';
  end if;
  if line_count >= 2 and total <> 0 then
    raise exception 'ledger lines must sum to zero' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create constraint trigger ledger_entries_balanced
  after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.ledger_transaction_balanced();

create or replace function public.log_payment(p_action text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.payment_audit (action, detail) values (p_action, coalesce(p_detail, '{}'::jsonb));
end;
$$;

create or replace function public.ensure_balance(p_kind text, p_payee uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.balances (payee_kind, payee_id)
  values (p_kind, p_payee)
  on conflict (payee_kind, payee_id) do nothing;
end;
$$;

create or replace function public.post_ledger(
  p_key text,
  p_kind text,
  p_memo text,
  p_at timestamptz,
  p_accounts text[],
  p_amounts integer[]
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  tx uuid;
  i integer;
  total integer := 0;
begin
  select id into existing from public.ledger_transactions where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  if p_accounts is null or p_amounts is null or array_length(p_accounts, 1) is distinct from array_length(p_amounts, 1) then
    raise exception 'ledger accounts and amounts must match' using errcode = 'P0001';
  end if;
  if array_length(p_accounts, 1) < 2 then
    raise exception 'a ledger transaction needs at least two lines' using errcode = 'P0001';
  end if;
  for i in 1 .. array_length(p_amounts, 1) loop
    if p_amounts[i] is null or p_amounts[i] = 0 then
      raise exception 'ledger amounts must be non-zero integer cents' using errcode = 'P0001';
    end if;
    total := total + p_amounts[i];
  end loop;
  if total <> 0 then
    raise exception 'ledger lines must sum to zero' using errcode = 'P0001';
  end if;
  insert into public.ledger_transactions (idempotency_key, kind, memo, occurred_at)
  values (p_key, p_kind, coalesce(p_memo, ''), p_at)
  returning id into tx;
  for i in 1 .. array_length(p_accounts, 1) loop
    insert into public.ledger_entries (transaction_id, account, amount_cents)
    values (tx, p_accounts[i], p_amounts[i]);
  end loop;
  return tx;
end;
$$;

create or replace function public.settle_trip_payment(
  p_trip uuid,
  p_rider uuid,
  p_payee_kind text,
  p_driver uuid,
  p_fleet uuid,
  p_collected integer,
  p_operator_fee integer,
  p_pickup text,
  p_dropoff text,
  p_completed_at timestamptz,
  p_key text,
  p_rider_charge integer default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  payee uuid;
  payee_cents integer;
  recovered integer := 0;
  held integer;
  hold_days integer;
  rider_charge integer;
  payment_id uuid;
  pending_account text;
begin
  select id into existing from public.trip_payments where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  if p_collected is null or p_collected <= 0 or p_operator_fee is null or p_operator_fee < 0 or p_operator_fee > p_collected then
    raise exception 'trip payment amounts are invalid' using errcode = 'P0001';
  end if;
  if p_payee_kind = 'driver' then
    payee := p_driver;
  elsif p_payee_kind = 'fleet' then
    payee := p_fleet;
  else
    raise exception 'payee kind must be driver or fleet' using errcode = 'P0001';
  end if;
  if payee is null then
    raise exception 'payee is required' using errcode = 'P0001';
  end if;
  rider_charge := coalesce(p_rider_charge, p_collected);
  payee_cents := p_collected - p_operator_fee;
  perform public.ensure_balance(p_payee_kind, payee);
  select recovery_due_cents into recovered from public.balances where payee_kind = p_payee_kind and payee_id = payee;
  recovered := least(coalesce(recovered, 0), payee_cents);
  held := payee_cents - recovered;
  select payout_hold_days into hold_days from public.payment_settings where id = 1;
  insert into public.trips (
    id, rider_user_id, driver_user_id, fleet_id, payee_kind, status,
    collected_cents, operator_fee_cents, payee_cents, rider_charge_cents,
    pickup_label, dropoff_label, completed_at
  ) values (
    p_trip, p_rider, p_driver, p_fleet, p_payee_kind, 'completed',
    p_collected, p_operator_fee, held, rider_charge,
    coalesce(p_pickup, ''), coalesce(p_dropoff, ''), p_completed_at
  );
  insert into public.charges (trip_id, rider_user_id, amount_cents, processor_charge_id, idempotency_key)
  values (p_trip, p_rider, rider_charge, 'ledger:' || p_key, p_key || ':charge');
  pending_account := 'payee_pending:' || p_payee_kind || ':' || payee::text;
  if recovered > 0 and held > 0 and p_operator_fee > 0 then
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected with recovery', p_completed_at,
      array['processor_clearing', 'operator_fee', pending_account, 'operator_loss'],
      array[p_collected, -p_operator_fee, -held, -recovered]
    );
  elsif recovered > 0 and held > 0 then
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected with recovery', p_completed_at,
      array['processor_clearing', pending_account, 'operator_loss'],
      array[p_collected, -held, -recovered]
    );
  elsif recovered > 0 and p_operator_fee > 0 then
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected, share recovered', p_completed_at,
      array['processor_clearing', 'operator_fee', 'operator_loss'],
      array[p_collected, -p_operator_fee, -recovered]
    );
  elsif held > 0 and p_operator_fee > 0 then
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected. Operator fee and payee share stay separate.', p_completed_at,
      array['processor_clearing', 'operator_fee', pending_account],
      array[p_collected, -p_operator_fee, -held]
    );
  elsif held > 0 then
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected', p_completed_at,
      array['processor_clearing', pending_account],
      array[p_collected, -held]
    );
  else
    perform public.post_ledger(
      p_key || ':ledger', 'trip_payment', 'Trip collected', p_completed_at,
      array['processor_clearing', 'operator_fee'],
      array[p_collected, -p_operator_fee]
    );
  end if;
  if held > 0 then
    insert into public.holds (trip_id, payee_kind, payee_id, amount_cents, remaining_cents, release_at)
    values (p_trip, p_payee_kind, payee, held, held, p_completed_at + make_interval(days => hold_days));
  end if;
  update public.balances
    set pending_cents = pending_cents + held,
        recovery_due_cents = recovery_due_cents - recovered,
        updated_at = now()
    where payee_kind = p_payee_kind and payee_id = payee;
  insert into public.trip_payments (
    trip_id, payee_kind, driver_user_id, fleet_id, collected_cents, operator_fee_cents,
    payee_cents, rider_charge_cents, idempotency_key
  ) values (
    p_trip, p_payee_kind, p_driver, p_fleet, p_collected, p_operator_fee, held, rider_charge, p_key
  ) returning id into payment_id;
  perform public.log_payment('trip.settled', jsonb_build_object(
    'trip_id', p_trip, 'payee_kind', p_payee_kind, 'payee_id', payee,
    'collected_cents', p_collected, 'operator_fee_cents', p_operator_fee, 'payee_cents', held
  ));
  return payment_id;
end;
$$;

create or replace function public.release_due_holds(p_now timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  hold public.holds%rowtype;
  released integer := 0;
  pending_account text;
  available_account text;
begin
  for hold in
    select * from public.holds
    where released_at is null and frozen = false and remaining_cents > 0 and release_at <= p_now
    for update
  loop
    pending_account := 'payee_pending:' || hold.payee_kind || ':' || hold.payee_id::text;
    available_account := 'payee_available:' || hold.payee_kind || ':' || hold.payee_id::text;
    perform public.post_ledger(
      'release:' || hold.id::text || ':' || hold.remaining_cents::text,
      'hold_release',
      'Hold released after the payout hold.',
      p_now,
      array[pending_account, available_account],
      array[hold.remaining_cents, -hold.remaining_cents]
    );
    update public.balances
      set pending_cents = pending_cents - hold.remaining_cents,
          available_cents = available_cents + hold.remaining_cents,
          updated_at = now()
      where payee_kind = hold.payee_kind and payee_id = hold.payee_id;
    update public.holds
      set released_cents = hold.remaining_cents,
          remaining_cents = 0,
          released_at = p_now
      where id = hold.id;
    perform public.log_payment('hold.released', jsonb_build_object('hold_id', hold.id, 'at', p_now));
    released := released + 1;
  end loop;
  return released;
end;
$$;

create or replace function public.mark_holds_paid_out(
  p_payee_kind text,
  p_payee uuid,
  p_amount integer
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hold public.holds%rowtype;
  left_to_mark integer := p_amount;
  take integer;
begin
  for hold in
    select * from public.holds
    where payee_kind = p_payee_kind
      and payee_id = p_payee
      and released_at is not null
      and paid_out_cents < released_cents
    order by released_at, created_at
    for update
  loop
    exit when left_to_mark <= 0;
    take := least(hold.released_cents - hold.paid_out_cents, left_to_mark);
    update public.holds set paid_out_cents = paid_out_cents + take where id = hold.id;
    left_to_mark := left_to_mark - take;
  end loop;
end;
$$;

create or replace function public.record_standard_payout(
  p_payee_kind text,
  p_payee uuid,
  p_amount integer,
  p_key text,
  p_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  available integer;
  open_disputes integer;
  payout_id uuid;
begin
  select id into existing from public.payouts where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  select count(*) into open_disputes
  from public.payment_disputes
  where payee_kind = p_payee_kind and payee_id = p_payee and status in ('open', 'appealed');
  if open_disputes > 0 then
    raise exception 'an open dispute blocks payout until it is decided' using errcode = 'P0001';
  end if;
  select available_cents into available from public.balances where payee_kind = p_payee_kind and payee_id = p_payee;
  if available is null or p_amount > available then
    raise exception 'payout cannot exceed the available balance' using errcode = 'P0001';
  end if;
  perform public.post_ledger(
    p_key || ':ledger', 'payout', 'Standard payout. The payee is charged nothing.', p_at,
    array['payee_available:' || p_payee_kind || ':' || p_payee::text, 'processor_clearing'],
    array[p_amount, -p_amount]
  );
  update public.balances
    set available_cents = available_cents - p_amount,
        paid_cents = paid_cents + p_amount,
        updated_at = now()
    where payee_kind = p_payee_kind and payee_id = p_payee;
  perform public.mark_holds_paid_out(p_payee_kind, p_payee, p_amount);
  insert into public.payouts (
    payee_kind, payee_id, amount_cents, fee_cents, net_cents, speed, status, processor_payout_id, idempotency_key, created_at
  ) values (
    p_payee_kind, p_payee, p_amount, 0, p_amount, 'standard', 'paid', 'ledger:' || p_key, p_key, p_at
  ) returning id into payout_id;
  perform public.log_payment('payout.sent', jsonb_build_object('id', payout_id, 'speed', 'standard', 'fee_cents', 0));
  return payout_id;
end;
$$;

create or replace function public.record_refund(
  p_trip uuid,
  p_amount integer,
  p_kind text,
  p_key text,
  p_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  payment public.trip_payments%rowtype;
  charge public.charges%rowtype;
  hold public.holds%rowtype;
  from_hold integer := 0;
  from_available integer := 0;
  operator_loss integer := 0;
  operator_share integer := 0;
  rest integer;
  unpaid integer := 0;
  available integer := 0;
  refund_id uuid;
  payee uuid;
  pending_account text;
  available_account text;
begin
  select id into existing from public.refunds where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  select * into payment from public.trip_payments where trip_id = p_trip;
  select * into charge from public.charges where trip_id = p_trip;
  if payment.id is null or charge.id is null then
    raise exception 'refund needs a settled trip payment' using errcode = 'P0001';
  end if;
  if p_amount <= 0 or p_amount > payment.rider_charge_cents then
    raise exception 'refund cannot exceed the rider charge' using errcode = 'P0001';
  end if;
  payee := coalesce(payment.driver_user_id, payment.fleet_id);
  select * into hold from public.holds where trip_id = p_trip;
  pending_account := 'payee_pending:' || payment.payee_kind || ':' || payee::text;
  available_account := 'payee_available:' || payment.payee_kind || ':' || payee::text;
  if hold.id is not null and hold.released_at is null and hold.remaining_cents > 0 then
    from_hold := least(hold.remaining_cents, p_amount);
    rest := p_amount - from_hold;
    operator_share := least(payment.operator_fee_cents, rest);
    operator_loss := rest - operator_share;
    if from_hold > 0 and operator_share > 0 and operator_loss > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund during the hold.', p_at,
        array['processor_clearing', pending_account, 'operator_fee', 'operator_loss'],
        array[-p_amount, from_hold, operator_share, operator_loss]);
    elsif from_hold > 0 and operator_share > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund during the hold.', p_at,
        array['processor_clearing', pending_account, 'operator_fee'],
        array[-p_amount, from_hold, operator_share]);
    elsif from_hold > 0 and operator_loss > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund during the hold.', p_at,
        array['processor_clearing', pending_account, 'operator_loss'],
        array[-p_amount, from_hold, operator_loss]);
    elsif from_hold > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund during the hold.', p_at,
        array['processor_clearing', pending_account],
        array[-p_amount, from_hold]);
    else
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund during the hold.', p_at,
        array['processor_clearing', 'operator_fee'],
        array[-p_amount, p_amount]);
    end if;
    update public.holds set remaining_cents = remaining_cents - from_hold where id = hold.id;
    update public.balances
      set pending_cents = pending_cents - from_hold, updated_at = now()
      where payee_kind = payment.payee_kind and payee_id = payee;
  elsif hold.id is not null and hold.released_at is not null and hold.released_cents > hold.paid_out_cents then
    select available_cents into available from public.balances
      where payee_kind = payment.payee_kind and payee_id = payee;
    unpaid := hold.released_cents - hold.paid_out_cents;
    from_available := least(unpaid, p_amount, coalesce(available, 0));
    rest := p_amount - from_available;
    operator_share := least(payment.operator_fee_cents, rest);
    operator_loss := rest - operator_share;
    if from_available > 0 and operator_share > 0 and operator_loss > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund after the hold and before payout.', p_at,
        array['processor_clearing', available_account, 'operator_fee', 'operator_loss'],
        array[-p_amount, from_available, operator_share, operator_loss]);
    elsif from_available > 0 and operator_share > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund after the hold and before payout.', p_at,
        array['processor_clearing', available_account, 'operator_fee'],
        array[-p_amount, from_available, operator_share]);
    elsif from_available > 0 and operator_loss > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund after the hold and before payout.', p_at,
        array['processor_clearing', available_account, 'operator_loss'],
        array[-p_amount, from_available, operator_loss]);
    elsif from_available > 0 then
      perform public.post_ledger(p_key || ':ledger', p_kind, 'Refund after the hold and before payout.', p_at,
        array['processor_clearing', available_account],
        array[-p_amount, from_available]);
    else
      operator_loss := p_amount;
      perform public.post_ledger(
        p_key || ':ledger', p_kind, 'After payout the operator carries the loss by default.', p_at,
        array['operator_loss', 'processor_clearing'],
        array[p_amount, -p_amount]
      );
    end if;
    if from_available > 0 then
      update public.holds
        set released_cents = released_cents - from_available
        where id = hold.id;
      update public.balances
        set available_cents = available_cents - from_available, updated_at = now()
        where payee_kind = payment.payee_kind and payee_id = payee;
    end if;
  else
    operator_loss := p_amount;
    perform public.post_ledger(
      p_key || ':ledger', p_kind, 'After payout the operator carries the loss by default.', p_at,
      array['operator_loss', 'processor_clearing'],
      array[p_amount, -p_amount]
    );
  end if;
  insert into public.refunds (
    trip_id, charge_id, amount_cents, from_hold_cents, from_available_cents, operator_loss_cents, kind, processor_refund_id, idempotency_key, created_at
  ) values (
    p_trip, charge.id, p_amount, from_hold, from_available, operator_loss, p_kind, 'ledger:' || p_key, p_key, p_at
  ) returning id into refund_id;
  perform public.log_payment(p_kind || '.recorded', jsonb_build_object(
    'trip_id', p_trip,
    'amount_cents', p_amount,
    'from_hold_cents', from_hold,
    'from_available_cents', from_available,
    'operator_loss_cents', operator_loss
  ));
  return refund_id;
end;
$$;

create or replace function public.set_instant_payout_preference(
  p_payee_kind text,
  p_payee uuid,
  p_enabled boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_balance(p_payee_kind, p_payee);
  update public.balances
    set instant_payout_enabled = p_enabled, updated_at = now()
    where payee_kind = p_payee_kind and payee_id = p_payee;
  perform public.log_payment('instant_payout.preference', jsonb_build_object(
    'payee_kind', p_payee_kind, 'payee_id', p_payee, 'enabled', p_enabled
  ));
end;
$$;

create or replace function public.record_instant_payout(
  p_payee_kind text,
  p_payee uuid,
  p_amount integer,
  p_fee integer,
  p_key text,
  p_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  available integer;
  open_disputes integer;
  opted_in boolean;
  payout_id uuid;
begin
  select id into existing from public.payouts where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  if p_fee is null or p_fee <= 0 or p_fee >= p_amount then
    raise exception 'instant payout needs the exact processor cost confirmed' using errcode = 'P0001';
  end if;
  select instant_payout_enabled, available_cents into opted_in, available
    from public.balances where payee_kind = p_payee_kind and payee_id = p_payee;
  if opted_in is not true then
    raise exception 'instant payout stays off until the driver or fleet picks it' using errcode = 'P0001';
  end if;
  select count(*) into open_disputes
  from public.payment_disputes
  where payee_kind = p_payee_kind and payee_id = p_payee and status in ('open', 'appealed');
  if open_disputes > 0 then
    raise exception 'an open dispute blocks payout until it is decided' using errcode = 'P0001';
  end if;
  if available is null or p_amount > available then
    raise exception 'payout cannot exceed the available balance' using errcode = 'P0001';
  end if;
  perform public.post_ledger(
    p_key || ':ledger', 'payout_instant', 'Instant payout. The payee confirmed the processor cost.', p_at,
    array[
      'payee_available:' || p_payee_kind || ':' || p_payee::text,
      'processor_clearing',
      'processor_clearing'
    ],
    array[p_amount, -(p_amount - p_fee), -p_fee]
  );
  update public.balances
    set available_cents = available_cents - p_amount,
        paid_cents = paid_cents + (p_amount - p_fee),
        updated_at = now()
    where payee_kind = p_payee_kind and payee_id = p_payee;
  perform public.mark_holds_paid_out(p_payee_kind, p_payee, p_amount);
  insert into public.payouts (
    payee_kind, payee_id, amount_cents, fee_cents, net_cents, speed, status, processor_payout_id, idempotency_key, created_at
  ) values (
    p_payee_kind, p_payee, p_amount, p_fee, p_amount - p_fee, 'instant', 'paid', 'ledger:' || p_key, p_key, p_at
  ) returning id into payout_id;
  perform public.log_payment('payout.sent', jsonb_build_object(
    'id', payout_id, 'speed', 'instant', 'fee_cents', p_fee, 'net_cents', p_amount - p_fee
  ));
  return payout_id;
end;
$$;

create or replace function public.open_payment_dispute(
  p_trip uuid,
  p_amount integer,
  p_kind text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  payment public.trip_payments%rowtype;
  payee uuid;
  dispute_id uuid;
begin
  select * into payment from public.trip_payments where trip_id = p_trip;
  if payment.id is null then
    raise exception 'a dispute needs a settled trip' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'a dispute amount must be positive cents' using errcode = 'P0001';
  end if;
  payee := coalesce(payment.driver_user_id, payment.fleet_id);
  insert into public.payment_disputes (trip_id, payee_kind, payee_id, amount_cents, kind, status)
  values (p_trip, payment.payee_kind, payee, p_amount, p_kind, 'open')
  returning id into dispute_id;
  update public.holds set frozen = true where trip_id = p_trip and released_at is null;
  perform public.log_payment('dispute.opened', jsonb_build_object(
    'id', dispute_id, 'trip_id', p_trip, 'kind', p_kind, 'amount_cents', p_amount
  ));
  return dispute_id;
end;
$$;

create or replace function public.decide_payment_dispute(
  p_dispute uuid,
  p_finding text,
  p_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  dispute public.payment_disputes%rowtype;
  previous text;
  operator_loss integer := 0;
  available integer := 0;
  take integer := 0;
begin
  select * into dispute from public.payment_disputes where id = p_dispute;
  if dispute.id is null then
    raise exception 'dispute not found' using errcode = 'P0001';
  end if;
  if dispute.status not in ('open', 'appealed') then
    raise exception 'only an open or appealed dispute can be decided' using errcode = 'P0001';
  end if;
  if p_finding not in ('payee_at_fault', 'operator_bears') then
    raise exception 'finding must be payee_at_fault or operator_bears' using errcode = 'P0001';
  end if;
  previous := dispute.finding;
  update public.payment_disputes
    set finding = p_finding,
        status = case when dispute.status = 'appealed' then 'appeal_decided' else 'decided' end,
        decided_at = p_at
    where id = p_dispute;
  update public.holds set frozen = false where trip_id = dispute.trip_id;
  select coalesce(sum(operator_loss_cents), 0) into operator_loss
    from public.refunds where trip_id = dispute.trip_id;
  if p_finding = 'payee_at_fault' and previous is distinct from 'payee_at_fault' and operator_loss > 0 then
    update public.balances
      set recovery_due_cents = recovery_due_cents + operator_loss, updated_at = now()
      where payee_kind = dispute.payee_kind and payee_id = dispute.payee_id;
    select available_cents into available from public.balances
      where payee_kind = dispute.payee_kind and payee_id = dispute.payee_id;
    take := least(coalesce(available, 0), operator_loss);
    if take > 0 then
      perform public.post_ledger(
        'recover:' || p_dispute::text || ':' || take::text,
        'recovery',
        'Recovery from available earnings after a dispute finding. The balance is not pushed negative.',
        p_at,
        array['payee_available:' || dispute.payee_kind || ':' || dispute.payee_id::text, 'operator_loss'],
        array[take, -take]
      );
      update public.balances
        set available_cents = available_cents - take,
            recovery_due_cents = recovery_due_cents - take,
            updated_at = now()
        where payee_kind = dispute.payee_kind and payee_id = dispute.payee_id;
      update public.refunds set recovered_cents = recovered_cents + take where trip_id = dispute.trip_id;
    end if;
    perform public.log_payment('recovery.scheduled', jsonb_build_object(
      'dispute_id', p_dispute, 'operator_loss_cents', operator_loss, 'recovered_now_cents', take
    ));
  end if;
  if p_finding = 'operator_bears' and previous = 'payee_at_fault' then
    update public.balances
      set recovery_due_cents = greatest(0, recovery_due_cents - operator_loss), updated_at = now()
      where payee_kind = dispute.payee_kind and payee_id = dispute.payee_id;
  end if;
  perform public.log_payment('dispute.decided', jsonb_build_object(
    'dispute_id', p_dispute, 'finding', p_finding, 'appealable', true
  ));
  return p_dispute;
end;
$$;

create or replace function public.appeal_payment_dispute(
  p_dispute uuid,
  p_note text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  dispute public.payment_disputes%rowtype;
begin
  select * into dispute from public.payment_disputes where id = p_dispute;
  if dispute.id is null then
    raise exception 'dispute not found' using errcode = 'P0001';
  end if;
  if dispute.status <> 'decided' then
    raise exception 'only a decided dispute can be appealed' using errcode = 'P0001';
  end if;
  if p_note is null or length(trim(p_note)) = 0 then
    raise exception 'an appeal needs a note' using errcode = 'P0001';
  end if;
  update public.payment_disputes
    set status = 'appealed', appeal_note = trim(p_note)
    where id = p_dispute;
  perform public.log_payment('dispute.appealed', jsonb_build_object('dispute_id', p_dispute, 'note', trim(p_note)));
  return p_dispute;
end;
$$;

create or replace function public.record_adjustment(
  p_payee_kind text,
  p_payee uuid,
  p_trip uuid,
  p_amount integer,
  p_reason text,
  p_key text,
  p_at timestamptz
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  available integer;
  consented boolean;
  adjustment_id uuid;
  payee_account text;
begin
  select id into existing from public.adjustments where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  if p_amount is null or p_amount = 0 then
    raise exception 'an adjustment is a non-zero integer number of cents' using errcode = 'P0001';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'an adjustment needs a reason' using errcode = 'P0001';
  end if;
  if p_payee is not null then
    perform public.ensure_balance(p_payee_kind, p_payee);
    select available_cents, negative_balance_consent into available, consented
      from public.balances where payee_kind = p_payee_kind and payee_id = p_payee;
    if p_amount < 0 and coalesce(available, 0) + p_amount < 0 and consented is not true then
      raise exception 'an adjustment cannot push a payee into an unconsented negative balance' using errcode = 'P0001';
    end if;
    payee_account := 'payee_available:' || p_payee_kind || ':' || p_payee::text;
    perform public.post_ledger(
      p_key || ':ledger', 'adjustment', trim(p_reason), p_at,
      array[payee_account, 'operator_loss'],
      array[-p_amount, p_amount]
    );
    update public.balances
      set available_cents = available_cents + p_amount, updated_at = now()
      where payee_kind = p_payee_kind and payee_id = p_payee;
  else
    perform public.post_ledger(
      p_key || ':ledger', 'adjustment', trim(p_reason), p_at,
      array['operator_loss', 'processor_clearing'],
      array[p_amount, -p_amount]
    );
  end if;
  insert into public.adjustments (payee_kind, payee_id, trip_id, amount_cents, reason, idempotency_key, created_at)
  values (p_payee_kind, p_payee, p_trip, p_amount, trim(p_reason), p_key, p_at)
  returning id into adjustment_id;
  perform public.log_payment('adjustment.recorded', jsonb_build_object(
    'id', adjustment_id, 'amount_cents', p_amount, 'reason', trim(p_reason)
  ));
  return adjustment_id;
end;
$$;

create or replace function public.settle_breakdown(
  p_original_trip uuid,
  p_replacement_trip uuid,
  p_rider uuid,
  p_fleet uuid,
  p_replacement_payee_kind text,
  p_replacement_driver uuid,
  p_replacement_fleet uuid,
  p_fare integer,
  p_operator_fee integer,
  p_pickup text,
  p_dropoff text,
  p_at timestamptz,
  p_key text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
  available integer := 0;
  pending integer := 0;
  consented boolean := false;
  from_available integer := 0;
  from_pending integer := 0;
  shortfall integer := 0;
  hold public.holds%rowtype;
  left_pending integer;
  take integer;
begin
  select id into existing from public.trip_payments where idempotency_key = p_key || ':replacement';
  if existing is not null then
    return existing;
  end if;
  if p_fare is null or p_fare <= 0 or p_operator_fee is null or p_operator_fee < 0 or p_operator_fee > p_fare then
    raise exception 'breakdown replacement amounts are invalid' using errcode = 'P0001';
  end if;
  perform public.ensure_balance('fleet', p_fleet);
  insert into public.trips (
    id, rider_user_id, fleet_id, payee_kind, status,
    collected_cents, operator_fee_cents, payee_cents, rider_charge_cents,
    pickup_label, dropoff_label, completed_at
  ) values (
    p_original_trip, p_rider, p_fleet, 'fleet', 'breakdown',
    0, 0, 0, 0, coalesce(p_pickup, ''), coalesce(p_dropoff, ''), p_at
  );
  insert into public.charges (trip_id, rider_user_id, amount_cents, processor_charge_id, idempotency_key)
  values (p_original_trip, p_rider, 0, 'ledger:' || p_key || ':original', p_key || ':original-charge');
  insert into public.trip_payments (
    trip_id, payee_kind, fleet_id, collected_cents, operator_fee_cents, payee_cents, rider_charge_cents, idempotency_key
  ) values (
    p_original_trip, 'fleet', p_fleet, 0, 0, 0, 0, p_key || ':original'
  );
  select available_cents, pending_cents, negative_balance_consent
    into available, pending, consented
    from public.balances where payee_kind = 'fleet' and payee_id = p_fleet;
  from_available := least(greatest(coalesce(available, 0), 0), p_fare);
  from_pending := least(greatest(coalesce(pending, 0), 0), p_fare - from_available);
  shortfall := p_fare - from_available - from_pending;
  if shortfall > 0 and consented then
    from_available := from_available + shortfall;
    shortfall := 0;
  end if;
  if from_available > 0 then
    update public.balances
      set available_cents = available_cents - from_available, updated_at = now()
      where payee_kind = 'fleet' and payee_id = p_fleet;
  end if;
  if from_pending > 0 then
    left_pending := from_pending;
    for hold in
      select * from public.holds
      where payee_kind = 'fleet' and payee_id = p_fleet and released_at is null and remaining_cents > 0
      order by created_at
      for update
    loop
      exit when left_pending <= 0;
      take := least(hold.remaining_cents, left_pending);
      update public.holds set remaining_cents = remaining_cents - take where id = hold.id;
      left_pending := left_pending - take;
    end loop;
    update public.balances
      set pending_cents = pending_cents - from_pending, updated_at = now()
      where payee_kind = 'fleet' and payee_id = p_fleet;
  end if;
  if shortfall > 0 then
    update public.balances
      set recovery_due_cents = recovery_due_cents + shortfall, updated_at = now()
      where payee_kind = 'fleet' and payee_id = p_fleet;
  end if;
  if from_available > 0 and from_pending > 0 and shortfall > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_available:fleet:' || p_fleet::text, 'payee_pending:fleet:' || p_fleet::text, 'operator_loss', 'processor_clearing'],
      array[from_available, from_pending, shortfall, -p_fare]
    );
  elsif from_available > 0 and from_pending > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_available:fleet:' || p_fleet::text, 'payee_pending:fleet:' || p_fleet::text, 'processor_clearing'],
      array[from_available, from_pending, -p_fare]
    );
  elsif from_available > 0 and shortfall > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_available:fleet:' || p_fleet::text, 'operator_loss', 'processor_clearing'],
      array[from_available, shortfall, -p_fare]
    );
  elsif from_pending > 0 and shortfall > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_pending:fleet:' || p_fleet::text, 'operator_loss', 'processor_clearing'],
      array[from_pending, shortfall, -p_fare]
    );
  elsif from_available > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_available:fleet:' || p_fleet::text, 'processor_clearing'],
      array[from_available, -p_fare]
    );
  elsif from_pending > 0 then
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['payee_pending:fleet:' || p_fleet::text, 'processor_clearing'],
      array[from_pending, -p_fare]
    );
  else
    perform public.post_ledger(
      p_key || ':fleet-funds', 'breakdown_fleet_pays',
      'The fleet pays the replacement ride. The rider is charged nothing.', p_at,
      array['operator_loss', 'processor_clearing'],
      array[p_fare, -p_fare]
    );
  end if;
  perform public.settle_trip_payment(
    p_replacement_trip, p_rider, p_replacement_payee_kind, p_replacement_driver, p_replacement_fleet,
    p_fare, p_operator_fee, p_pickup, p_dropoff, p_at, p_key || ':replacement', 0
  );
  perform public.log_payment('breakdown.settled', jsonb_build_object(
    'original_trip', p_original_trip,
    'replacement_trip', p_replacement_trip,
    'fleet_id', p_fleet,
    'replacement_fare_cents', p_fare,
    'rider_charge_cents', 0,
    'from_available_cents', from_available,
    'from_pending_cents', from_pending,
    'shortfall_cents', shortfall
  ));
  return (select id from public.trip_payments where idempotency_key = p_key || ':replacement');
end;
$$;

create or replace function public.record_webhook_event(p_event_id text, p_provider text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.webhook_events (event_id, provider, event_type)
  values (p_event_id, p_provider, p_type);
  return true;
exception
  when unique_violation then
    return false;
end;
$$;

-- Row security. Clients read their own money rows. Nobody writes balances or payouts from the client.
alter table public.trips enable row level security;
alter table public.payment_settings enable row level security;
alter table public.connect_accounts enable row level security;
alter table public.ledger_transactions enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.charges enable row level security;
alter table public.trip_payments enable row level security;
alter table public.balances enable row level security;
alter table public.holds enable row level security;
alter table public.payouts enable row level security;
alter table public.refunds enable row level security;
alter table public.payment_disputes enable row level security;
alter table public.adjustments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.payment_audit enable row level security;

create policy trips_rider_read on public.trips
  for select to authenticated
  using (rider_user_id = auth.uid());
create policy trips_driver_read on public.trips
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');
create policy trips_operator_read on public.trips
  for select to authenticated
  using (public.is_operator());

create policy payment_settings_operator_read on public.payment_settings
  for select to authenticated
  using (public.is_operator());

create policy connect_accounts_driver_read on public.connect_accounts
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');
create policy connect_accounts_operator_read on public.connect_accounts
  for select to authenticated
  using (public.is_operator());

create policy ledger_transactions_operator_read on public.ledger_transactions
  for select to authenticated
  using (public.is_operator());
create policy ledger_entries_operator_read on public.ledger_entries
  for select to authenticated
  using (public.is_operator());

create policy charges_rider_read on public.charges
  for select to authenticated
  using (rider_user_id = auth.uid());
create policy charges_operator_read on public.charges
  for select to authenticated
  using (public.is_operator());

create policy trip_payments_driver_read on public.trip_payments
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');
create policy trip_payments_operator_read on public.trip_payments
  for select to authenticated
  using (public.is_operator());

create policy balances_driver_read on public.balances
  for select to authenticated
  using (payee_kind = 'driver' and payee_id = auth.uid() and public.current_app_role() = 'driver');
create policy balances_operator_read on public.balances
  for select to authenticated
  using (public.is_operator());

create policy holds_driver_read on public.holds
  for select to authenticated
  using (payee_kind = 'driver' and payee_id = auth.uid() and public.current_app_role() = 'driver');
create policy holds_operator_read on public.holds
  for select to authenticated
  using (public.is_operator());

create policy payouts_driver_read on public.payouts
  for select to authenticated
  using (payee_kind = 'driver' and payee_id = auth.uid() and public.current_app_role() = 'driver');
create policy payouts_operator_read on public.payouts
  for select to authenticated
  using (public.is_operator());

create policy refunds_rider_read on public.refunds
  for select to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.rider_user_id = auth.uid()));
create policy refunds_operator_read on public.refunds
  for select to authenticated
  using (public.is_operator());

create policy payment_disputes_driver_read on public.payment_disputes
  for select to authenticated
  using (payee_kind = 'driver' and payee_id = auth.uid() and public.current_app_role() = 'driver');
create policy payment_disputes_operator_read on public.payment_disputes
  for select to authenticated
  using (public.is_operator());

create policy adjustments_driver_read on public.adjustments
  for select to authenticated
  using (payee_kind = 'driver' and payee_id = auth.uid() and public.current_app_role() = 'driver');
create policy adjustments_operator_read on public.adjustments
  for select to authenticated
  using (public.is_operator());

create policy payment_audit_operator_read on public.payment_audit
  for select to authenticated
  using (public.is_operator());

revoke all on public.trips from anon, authenticated;
revoke all on public.payment_settings from anon, authenticated;
revoke all on public.connect_accounts from anon, authenticated;
revoke all on public.ledger_transactions from anon, authenticated;
revoke all on public.ledger_entries from anon, authenticated;
revoke all on public.charges from anon, authenticated;
revoke all on public.trip_payments from anon, authenticated;
revoke all on public.balances from anon, authenticated;
revoke all on public.holds from anon, authenticated;
revoke all on public.payouts from anon, authenticated;
revoke all on public.refunds from anon, authenticated;
revoke all on public.payment_disputes from anon, authenticated;
revoke all on public.adjustments from anon, authenticated;
revoke all on public.webhook_events from anon, authenticated;
revoke all on public.payment_audit from anon, authenticated;

grant select on public.trips to authenticated;
grant select on public.payment_settings to authenticated;
grant select on public.connect_accounts to authenticated;
grant select on public.ledger_transactions to authenticated;
grant select on public.ledger_entries to authenticated;
grant select on public.charges to authenticated;
grant select on public.trip_payments to authenticated;
grant select on public.balances to authenticated;
grant select on public.holds to authenticated;
grant select on public.payouts to authenticated;
grant select on public.refunds to authenticated;
grant select on public.payment_disputes to authenticated;
grant select on public.adjustments to authenticated;
grant select on public.payment_audit to authenticated;

revoke all on function public.payments_append_only() from public;
revoke all on function public.ledger_transaction_balanced() from public;
revoke all on function public.log_payment(text, jsonb) from public;
revoke all on function public.ensure_balance(text, uuid) from public;
revoke all on function public.post_ledger(text, text, text, timestamptz, text[], integer[]) from public;
revoke all on function public.settle_trip_payment(uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text, integer) from public;
revoke all on function public.release_due_holds(timestamptz) from public;
revoke all on function public.record_standard_payout(text, uuid, integer, text, timestamptz) from public;
revoke all on function public.record_refund(uuid, integer, text, text, timestamptz) from public;
revoke all on function public.record_webhook_event(text, text, text) from public;
revoke all on function public.mark_holds_paid_out(text, uuid, integer) from public;
revoke all on function public.set_instant_payout_preference(text, uuid, boolean) from public;
revoke all on function public.record_instant_payout(text, uuid, integer, integer, text, timestamptz) from public;
revoke all on function public.open_payment_dispute(uuid, integer, text) from public;
revoke all on function public.decide_payment_dispute(uuid, text, timestamptz) from public;
revoke all on function public.appeal_payment_dispute(uuid, text) from public;
revoke all on function public.record_adjustment(text, uuid, uuid, integer, text, text, timestamptz) from public;
revoke all on function public.settle_breakdown(uuid, uuid, uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text) from public;
