-- Harden the payments ledger after the first foundation migration.
-- Clients cannot execute money functions. Only service_role can.
-- Authorized driver and operator actions go through wrappers that check the caller.
-- Money rows are locked before a balance changes. A retry with the same key writes once.
-- Fleets have no login identity in this schema, so a fleet cannot read its own balance yet.
-- Operators at aal2 can read fleet balances. See docs/design/PAYMENTS.md.

alter table public.trip_payments
  add column if not exists processor_charge_id text,
  add column if not exists processor_transfer_id text,
  add column if not exists refunded_cents integer not null default 0;

alter table public.trip_payments
  drop constraint if exists trip_payments_refunded_within_charge;
alter table public.trip_payments
  add constraint trip_payments_refunded_within_charge
  check (refunded_cents >= 0 and refunded_cents <= rider_charge_cents);

alter table public.holds
  drop constraint if exists holds_paid_within_released;
alter table public.holds
  add constraint holds_paid_within_released
  check (paid_out_cents <= released_cents and remaining_cents <= amount_cents);

alter table public.payment_disputes
  add column if not exists decision_reason text;

alter table public.webhook_events
  add column if not exists status text not null default 'processed',
  add column if not exists processed_at timestamptz,
  add column if not exists last_error text;

alter table public.webhook_events
  drop constraint if exists webhook_events_status_check;
alter table public.webhook_events
  add constraint webhook_events_status_check
  check (status in ('processing', 'processed', 'failed'));

-- Keep money inside a range that cannot overflow a later sum of ordinary trip amounts.
alter table public.charges drop constraint if exists charges_amount_bound;
alter table public.charges add constraint charges_amount_bound check (amount_cents <= 100000000);
alter table public.balances drop constraint if exists balances_amount_bound;
alter table public.balances add constraint balances_amount_bound check (
  pending_cents between -100000000 and 100000000
  and available_cents between -100000000 and 100000000
  and paid_cents <= 100000000
  and recovery_due_cents <= 100000000
);

create trigger ledger_transactions_no_truncate
  before truncate on public.ledger_transactions
  for each statement execute function public.payments_append_only();
create trigger ledger_entries_no_truncate
  before truncate on public.ledger_entries
  for each statement execute function public.payments_append_only();
create trigger charges_no_truncate
  before truncate on public.charges
  for each statement execute function public.payments_append_only();
create trigger trip_payments_no_truncate
  before truncate on public.trip_payments
  for each statement execute function public.payments_append_only();
create trigger refunds_no_truncate
  before truncate on public.refunds
  for each statement execute function public.payments_append_only();
create trigger adjustments_no_truncate
  before truncate on public.adjustments
  for each statement execute function public.payments_append_only();
create trigger payment_audit_no_truncate
  before truncate on public.payment_audit
  for each statement execute function public.payments_append_only();

-- trip_payments stays append-only except for processor ids and the refunded total.
drop trigger if exists trip_payments_append_only on public.trip_payments;

create or replace function public.trip_payments_guard()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'payments ledger is append-only' using errcode = 'P0001';
  end if;
  if new.id is distinct from old.id
     or new.trip_id is distinct from old.trip_id
     or new.payee_kind is distinct from old.payee_kind
     or new.driver_user_id is distinct from old.driver_user_id
     or new.fleet_id is distinct from old.fleet_id
     or new.collected_cents is distinct from old.collected_cents
     or new.operator_fee_cents is distinct from old.operator_fee_cents
     or new.payee_cents is distinct from old.payee_cents
     or new.rider_charge_cents is distinct from old.rider_charge_cents
     or new.idempotency_key is distinct from old.idempotency_key
     or new.created_at is distinct from old.created_at then
    raise exception 'payments ledger is append-only' using errcode = 'P0001';
  end if;
  if new.refunded_cents < old.refunded_cents then
    raise exception 'refunded cents cannot decrease' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trip_payments_guard
  before update or delete on public.trip_payments
  for each row execute function public.trip_payments_guard();

create or replace function public.lock_balance(p_kind text, p_payee uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_balance(p_kind, p_payee);
  perform 1 from public.balances where payee_kind = p_kind and payee_id = p_payee for update;
end;
$$;

create or replace function public.instant_payout_fee_cents(p_amount integer)
returns integer
language plpgsql
immutable
as $$
declare
  percent integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'instant payout amount must be positive cents' using errcode = 'P0001';
  end if;
  -- Same illustration as packages/payments: 1%, minimum 50 cents. Not a quote.
  percent := (p_amount * 100 + 5000) / 10000;
  return greatest(50, percent);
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
    if p_amounts[i] > 100000000 or p_amounts[i] < -100000000 then
      raise exception 'ledger amounts must stay within the money bound' using errcode = 'P0001';
    end if;
    total := total + p_amounts[i];
  end loop;
  if total <> 0 then
    raise exception 'ledger lines must sum to zero' using errcode = 'P0001';
  end if;
  begin
    insert into public.ledger_transactions (idempotency_key, kind, memo, occurred_at)
    values (p_key, p_kind, coalesce(p_memo, ''), p_at)
    returning id into tx;
  exception
    when unique_violation then
      select id into existing from public.ledger_transactions where idempotency_key = p_key;
      return existing;
  end;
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
  perform public.lock_balance(p_payee_kind, payee);
  select recovery_due_cents into recovered from public.balances where payee_kind = p_payee_kind and payee_id = payee;
  recovered := least(coalesce(recovered, 0), payee_cents);
  held := payee_cents - recovered;
  select payout_hold_days into hold_days from public.payment_settings where id = 1;
  begin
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
  exception
    when unique_violation then
      select id into existing from public.trip_payments where idempotency_key = p_key;
      if existing is not null then
        return existing;
      end if;
      raise;
  end;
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
    payee_cents, rider_charge_cents, idempotency_key, processor_charge_id
  ) values (
    p_trip, p_payee_kind, p_driver, p_fleet, p_collected, p_operator_fee, held, rider_charge, p_key, 'ledger:' || p_key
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
    perform public.lock_balance(hold.payee_kind, hold.payee_id);
    select * into hold from public.holds where id = hold.id;
    if hold.released_at is not null or hold.frozen or hold.remaining_cents <= 0 then
      continue;
    end if;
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
      where id = hold.id and released_at is null;
    perform public.log_payment('hold.released', jsonb_build_object('hold_id', hold.id, 'at', p_now));
    released := released + 1;
  end loop;
  return released;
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
  perform public.lock_balance(p_payee_kind, p_payee);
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
  expected_fee integer;
  payout_id uuid;
begin
  select id into existing from public.payouts where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  perform public.lock_balance(p_payee_kind, p_payee);
  select id into existing from public.payouts where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  expected_fee := public.instant_payout_fee_cents(p_amount);
  if p_fee is distinct from expected_fee or p_fee >= p_amount then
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
    array['payee_available:' || p_payee_kind || ':' || p_payee::text, 'processor_clearing'],
    array[p_amount, -p_amount]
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
  already integer := 0;
  refund_id uuid;
  payee uuid;
  pending_account text;
  available_account text;
begin
  select id into existing from public.refunds where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  select * into payment from public.trip_payments where trip_id = p_trip for update;
  select id into existing from public.refunds where idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  select * into charge from public.charges where trip_id = p_trip;
  if payment.id is null or charge.id is null then
    raise exception 'refund needs a settled trip payment' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount_cents), 0) into already from public.refunds where trip_id = p_trip;
  if p_amount <= 0 or already + p_amount > payment.rider_charge_cents then
    raise exception 'refund cannot exceed the rider charge' using errcode = 'P0001';
  end if;
  payee := coalesce(payment.driver_user_id, payment.fleet_id);
  perform public.lock_balance(payment.payee_kind, payee);
  select * into hold from public.holds where trip_id = p_trip for update;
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
      update public.holds set released_cents = released_cents - from_available where id = hold.id;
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
  if payment.processor_transfer_id is not null then
    perform public.log_payment('transfer.reversal_needed', jsonb_build_object(
      'trip_id', p_trip, 'transfer_id', payment.processor_transfer_id, 'amount_cents', p_amount
    ));
  end if;
  update public.trip_payments set refunded_cents = refunded_cents + p_amount where id = payment.id;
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

drop function if exists public.decide_payment_dispute(uuid, text, timestamptz);

create or replace function public.decide_payment_dispute(
  p_dispute uuid,
  p_finding text,
  p_at timestamptz,
  p_reason text default null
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
  select * into dispute from public.payment_disputes where id = p_dispute for update;
  if dispute.id is null then
    raise exception 'dispute not found' using errcode = 'P0001';
  end if;
  if dispute.status not in ('open', 'appealed') then
    raise exception 'only an open or appealed dispute can be decided' using errcode = 'P0001';
  end if;
  if p_finding not in ('payee_at_fault', 'operator_bears') then
    raise exception 'finding must be payee_at_fault or operator_bears' using errcode = 'P0001';
  end if;
  if p_finding = 'payee_at_fault' and (p_reason is null or length(trim(p_reason)) = 0) then
    raise exception 'an at-fault decision needs a written reason' using errcode = 'P0001';
  end if;
  previous := dispute.finding;
  perform public.lock_balance(dispute.payee_kind, dispute.payee_id);
  update public.payment_disputes
    set finding = p_finding,
        decision_reason = nullif(trim(coalesce(p_reason, '')), ''),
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
    'dispute_id', p_dispute, 'finding', p_finding, 'reason', p_reason, 'appealable', true
  ));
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
    perform public.lock_balance(p_payee_kind, p_payee);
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

create or replace function public.remember_connect_account(
  p_payee_kind text,
  p_driver uuid,
  p_fleet uuid,
  p_provider text,
  p_account text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing uuid;
begin
  if p_payee_kind = 'driver' then
    select id into existing from public.connect_accounts where driver_user_id = p_driver;
  else
    select id into existing from public.connect_accounts where fleet_id = p_fleet;
  end if;
  if existing is not null then
    return existing;
  end if;
  insert into public.connect_accounts (payee_kind, driver_user_id, fleet_id, provider, provider_account_id)
  values (p_payee_kind, p_driver, p_fleet, p_provider, p_account)
  returning id into existing;
  return existing;
end;
$$;

create or replace function public.claim_webhook_event(p_event_id text, p_provider text, p_type text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current public.webhook_events%rowtype;
begin
  select * into current from public.webhook_events where event_id = p_event_id for update;
  if current.event_id is null then
    begin
      insert into public.webhook_events (event_id, provider, event_type, status)
      values (p_event_id, p_provider, p_type, 'processing');
      return 'claimed';
    exception
      when unique_violation then
        select * into current from public.webhook_events where event_id = p_event_id for update;
    end;
  end if;
  if current.status = 'processed' then
    return 'duplicate';
  end if;
  if current.status = 'processing' and current.received_at > now() - interval '5 minutes' then
    return 'duplicate';
  end if;
  update public.webhook_events
    set status = 'processing', last_error = null, received_at = now()
    where event_id = p_event_id;
  return 'claimed';
end;
$$;

create or replace function public.finish_webhook_event(p_event_id text, p_ok boolean, p_error text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.webhook_events
    set status = case when p_ok then 'processed' else 'failed' end,
        processed_at = case when p_ok then now() else processed_at end,
        last_error = case when p_ok then null else p_error end
    where event_id = p_event_id;
end;
$$;

create or replace function public.driver_set_instant_payout(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_app_role() is distinct from 'driver' or auth.uid() is null then
    raise exception 'only the signed-in driver can change instant payout' using errcode = '42501';
  end if;
  perform public.set_instant_payout_preference('driver', auth.uid(), p_enabled);
end;
$$;

create or replace function public.driver_confirm_instant_payout(p_amount integer, p_fee integer, p_key text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_app_role() is distinct from 'driver' or auth.uid() is null then
    raise exception 'only the signed-in driver can confirm an instant payout' using errcode = '42501';
  end if;
  return public.record_instant_payout('driver', auth.uid(), p_amount, p_fee, p_key, now());
end;
$$;

create or replace function public.driver_appeal_payment_dispute(p_dispute uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  dispute public.payment_disputes%rowtype;
begin
  if public.current_app_role() is distinct from 'driver' or auth.uid() is null then
    raise exception 'only the signed-in driver can appeal a payment dispute' using errcode = '42501';
  end if;
  select * into dispute from public.payment_disputes where id = p_dispute;
  if dispute.id is null or dispute.payee_kind <> 'driver' or dispute.payee_id <> auth.uid() then
    raise exception 'only the signed-in driver can appeal a payment dispute' using errcode = '42501';
  end if;
  return public.appeal_payment_dispute(p_dispute, p_note);
end;
$$;

create or replace function public.operator_decide_payment_dispute(p_dispute uuid, p_finding text, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_operator_admin() then
    raise exception 'only an operator admin at aal2 can decide a payment dispute' using errcode = '42501';
  end if;
  return public.decide_payment_dispute(p_dispute, p_finding, now(), p_reason);
end;
$$;

create or replace function public.attach_processor_ids(
  p_trip uuid,
  p_charge text,
  p_transfer text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.trip_payments
    set processor_charge_id = coalesce(nullif(p_charge, ''), processor_charge_id),
        processor_transfer_id = coalesce(nullif(p_transfer, ''), processor_transfer_id)
    where trip_id = p_trip;
  if not found then
    raise exception 'processor ids need a settled trip payment' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.lookup_connect_account(p_payee_kind text, p_driver uuid, p_fleet uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  account text;
begin
  if p_payee_kind = 'driver' then
    select provider_account_id into account from public.connect_accounts where driver_user_id = p_driver;
  else
    select provider_account_id into account from public.connect_accounts where fleet_id = p_fleet;
  end if;
  return account;
end;
$$;

create or replace function public.apply_webhook_event(p_type text, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  object jsonb := coalesce(p_payload -> 'data' -> 'object', '{}'::jsonb);
  trip uuid;
  amount integer;
  charge_id text;
  payout_id text;
  dispute_id uuid;
begin
  charge_id := coalesce(object ->> 'payment_intent', object ->> 'charge', object ->> 'id');
  if object -> 'metadata' ->> 'trip_id' is not null then
    trip := (object -> 'metadata' ->> 'trip_id')::uuid;
  else
    select trip_id into trip
    from public.trip_payments
    where processor_charge_id = charge_id
       or processor_charge_id = object ->> 'id'
    limit 1;
  end if;

  if p_type = 'payment_intent.succeeded' then
    perform public.log_payment('webhook.payment_succeeded', object);
    return 'logged';
  elsif p_type = 'payment_intent.payment_failed' then
    perform public.log_payment('webhook.payment_failed', object);
    return 'logged';
  elsif p_type = 'charge.refunded' then
    amount := coalesce((object ->> 'amount_refunded')::integer, (object ->> 'amount')::integer);
    if trip is null or amount is null or amount <= 0 then
      perform public.log_payment('webhook.refund_unmatched', object);
      return 'unmatched';
    end if;
    select greatest(amount - coalesce(refunded_cents, 0), 0) into amount
      from public.trip_payments where trip_id = trip;
    if amount <= 0 then
      return 'already-refunded';
    end if;
    perform public.record_refund(
      trip,
      amount,
      'refund',
      'webhook-refund:' || coalesce(p_payload ->> 'id', object ->> 'id', p_type) || ':' || amount::text,
      now()
    );
    return 'refunded';
  elsif p_type = 'charge.dispute.created' then
    amount := coalesce((object ->> 'amount')::integer, 0);
    if trip is null or amount <= 0 then
      perform public.log_payment('webhook.dispute_unmatched', object);
      return 'unmatched';
    end if;
    dispute_id := public.open_payment_dispute(trip, amount, 'chargeback');
    return dispute_id::text;
  elsif p_type = 'charge.dispute.closed' then
    perform public.log_payment('webhook.dispute_closed', object);
    return 'logged';
  elsif p_type = 'payout.paid' or p_type = 'payout.failed' then
    payout_id := object ->> 'id';
    update public.payouts
      set status = case when p_type = 'payout.paid' then 'paid' else 'failed' end
      where processor_payout_id = payout_id;
    perform public.log_payment('webhook.' || replace(p_type, '.', '_'), object);
    return 'payout';
  elsif p_type = 'account.updated' then
    perform public.log_payment('webhook.account_updated', object);
    return 'logged';
  end if;
  perform public.log_payment('webhook.ignored', jsonb_build_object('type', p_type));
  return 'ignored';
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
  perform public.lock_balance('fleet', p_fleet);
  select id into existing from public.trip_payments where idempotency_key = p_key || ':replacement';
  if existing is not null then
    return existing;
  end if;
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

-- Raw money functions stay off the client roles.
revoke all on function public.payments_append_only() from public, anon, authenticated;
revoke all on function public.ledger_transaction_balanced() from public, anon, authenticated;
revoke all on function public.log_payment(text, jsonb) from public, anon, authenticated;
revoke all on function public.ensure_balance(text, uuid) from public, anon, authenticated;
revoke all on function public.lock_balance(text, uuid) from public, anon, authenticated;
revoke all on function public.instant_payout_fee_cents(integer) from public, anon, authenticated;
revoke all on function public.post_ledger(text, text, text, timestamptz, text[], integer[]) from public, anon, authenticated;
revoke all on function public.settle_trip_payment(uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text, integer) from public, anon, authenticated;
revoke all on function public.release_due_holds(timestamptz) from public, anon, authenticated;
revoke all on function public.record_standard_payout(text, uuid, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_refund(uuid, integer, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_webhook_event(text, text, text) from public, anon, authenticated;
revoke all on function public.mark_holds_paid_out(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.set_instant_payout_preference(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.record_instant_payout(text, uuid, integer, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.open_payment_dispute(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.decide_payment_dispute(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.appeal_payment_dispute(uuid, text) from public, anon, authenticated;
revoke all on function public.record_adjustment(text, uuid, uuid, integer, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.settle_breakdown(uuid, uuid, uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.remember_connect_account(text, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.claim_webhook_event(text, text, text) from public, anon, authenticated;
revoke all on function public.finish_webhook_event(text, boolean, text) from public, anon, authenticated;
revoke all on function public.attach_processor_ids(uuid, text, text) from public, anon, authenticated;
revoke all on function public.lookup_connect_account(text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.apply_webhook_event(text, jsonb) from public, anon, authenticated;
revoke all on function public.trip_payments_guard() from public, anon, authenticated;

grant execute on function public.log_payment(text, jsonb) to service_role;
grant execute on function public.post_ledger(text, text, text, timestamptz, text[], integer[]) to service_role;
grant execute on function public.settle_trip_payment(uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text, integer) to service_role;
grant execute on function public.release_due_holds(timestamptz) to service_role;
grant execute on function public.record_standard_payout(text, uuid, integer, text, timestamptz) to service_role;
grant execute on function public.record_refund(uuid, integer, text, text, timestamptz) to service_role;
grant execute on function public.record_webhook_event(text, text, text) to service_role;
grant execute on function public.mark_holds_paid_out(text, uuid, integer) to service_role;
grant execute on function public.set_instant_payout_preference(text, uuid, boolean) to service_role;
grant execute on function public.record_instant_payout(text, uuid, integer, integer, text, timestamptz) to service_role;
grant execute on function public.open_payment_dispute(uuid, integer, text) to service_role;
grant execute on function public.decide_payment_dispute(uuid, text, timestamptz, text) to service_role;
grant execute on function public.appeal_payment_dispute(uuid, text) to service_role;
grant execute on function public.record_adjustment(text, uuid, uuid, integer, text, text, timestamptz) to service_role;
grant execute on function public.settle_breakdown(uuid, uuid, uuid, uuid, text, uuid, uuid, integer, integer, text, text, timestamptz, text) to service_role;
grant execute on function public.remember_connect_account(text, uuid, uuid, text, text) to service_role;
grant execute on function public.claim_webhook_event(text, text, text) to service_role;
grant execute on function public.finish_webhook_event(text, boolean, text) to service_role;
grant execute on function public.attach_processor_ids(uuid, text, text) to service_role;
grant execute on function public.lookup_connect_account(text, uuid, uuid) to service_role;
grant execute on function public.apply_webhook_event(text, jsonb) to service_role;
grant execute on function public.instant_payout_fee_cents(integer) to service_role;

revoke all on function public.driver_set_instant_payout(boolean) from public, anon;
revoke all on function public.driver_confirm_instant_payout(integer, integer, text) from public, anon;
revoke all on function public.driver_appeal_payment_dispute(uuid, text) from public, anon;
revoke all on function public.operator_decide_payment_dispute(uuid, text, text) from public, anon;
grant execute on function public.driver_set_instant_payout(boolean) to authenticated;
grant execute on function public.driver_confirm_instant_payout(integer, integer, text) to authenticated;
grant execute on function public.driver_appeal_payment_dispute(uuid, text) to authenticated;
grant execute on function public.operator_decide_payment_dispute(uuid, text, text) to authenticated;
