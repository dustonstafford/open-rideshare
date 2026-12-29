-- Second payments review.
-- is_operator() and is_operator_admin() return false when the role is missing.
-- Operator checks use IS NOT TRUE so a NULL result cannot skip the refusal.
-- Payouts stay pending until Stripe confirms them. A failed payout credits the balance back.
-- Idempotency keys are unique per payee. Processor ids include the payment intent.

create or replace function public.is_operator()
returns boolean
language sql
stable
as $$
  select coalesce(
    public.operator_role() in ('operator_admin', 'operator_support')
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2',
    false
  );
$$;

create or replace function public.is_operator_admin()
returns boolean
language sql
stable
as $$
  select coalesce(
    public.operator_role() = 'operator_admin'
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2',
    false
  );
$$;

create or replace function public.verify_wheelchair_access(target uuid, verified boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  vehicle_id uuid;
begin
  if public.is_operator_admin() is not true then
    raise exception 'operator change refused';
  end if;
  update public.vehicles
  set wav_verified = verified,
      wheelchair_accessible = case when verified then true else wheelchair_accessible end
  where driver_user_id = target
  returning id into vehicle_id;
  if vehicle_id is null then
    raise exception 'vehicle missing';
  end if;
  insert into public.operator_audit (actor_id, operator_role, action, target, record_id)
  values (auth.uid(), public.operator_role(), 'vehicles.verify', 'vehicles', vehicle_id);
end;
$$;

create or replace function public.record_driver_training(target uuid, completed_on date)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_operator_admin() is not true then
    raise exception 'operator change refused';
  end if;
  if completed_on is null then
    update public.driver_profiles
    set training_completed = false,
        training_completed_on = null
    where user_id = target;
  else
    update public.driver_profiles
    set training_completed = true,
        training_completed_on = completed_on
    where user_id = target;
  end if;
  if not found then
    raise exception 'driver missing';
  end if;
end;
$$;

create or replace function public.operator_decide_payment_dispute(p_dispute uuid, p_finding text, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_operator_admin() is not true then
    raise exception 'only an operator admin at aal2 can decide a payment dispute' using errcode = '42501';
  end if;
  return public.decide_payment_dispute(p_dispute, p_finding, now(), p_reason);
end;
$$;

alter table public.trip_payments
  add column if not exists processor_payment_intent_id text;

alter table public.payouts drop constraint if exists payouts_idempotency_key_key;
drop index if exists public.payouts_payee_idempotency_uidx;
create unique index payouts_payee_idempotency_uidx
  on public.payouts (payee_kind, payee_id, idempotency_key);

create or replace function public.unmark_holds_paid_out(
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
  left_to_unmark integer := p_amount;
  take integer;
begin
  for hold in
    select * from public.holds
    where payee_kind = p_payee_kind
      and payee_id = p_payee
      and released_at is not null
      and paid_out_cents > 0
    order by released_at desc, created_at desc
    for update
  loop
    exit when left_to_unmark <= 0;
    take := least(hold.paid_out_cents, left_to_unmark);
    update public.holds set paid_out_cents = paid_out_cents - take where id = hold.id;
    left_to_unmark := left_to_unmark - take;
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
  ledger_key text;
begin
  if p_key is null or length(trim(p_key)) = 0 then
    raise exception 'a payout needs an idempotency key' using errcode = 'P0001';
  end if;
  select id into existing
    from public.payouts
    where payee_kind = p_payee_kind and payee_id = p_payee and idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  perform public.lock_balance(p_payee_kind, p_payee);
  select id into existing
    from public.payouts
    where payee_kind = p_payee_kind and payee_id = p_payee and idempotency_key = p_key;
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
  ledger_key := 'payout:' || p_payee_kind || ':' || p_payee::text || ':' || p_key;
  perform public.post_ledger(
    ledger_key || ':ledger', 'payout', 'Standard payout reserved until the processor confirms it.', p_at,
    array['payee_available:' || p_payee_kind || ':' || p_payee::text, 'processor_clearing'],
    array[p_amount, -p_amount]
  );
  update public.balances
    set available_cents = available_cents - p_amount,
        updated_at = now()
    where payee_kind = p_payee_kind and payee_id = p_payee;
  perform public.mark_holds_paid_out(p_payee_kind, p_payee, p_amount);
  insert into public.payouts (
    payee_kind, payee_id, amount_cents, fee_cents, net_cents, speed, status, processor_payout_id, idempotency_key, created_at
  ) values (
    p_payee_kind, p_payee, p_amount, 0, p_amount, 'standard', 'pending', null, p_key, p_at
  ) returning id into payout_id;
  perform public.log_payment('payout.requested', jsonb_build_object('id', payout_id, 'speed', 'standard', 'fee_cents', 0));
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
  ledger_key text;
begin
  if p_key is null or length(trim(p_key)) = 0 then
    raise exception 'a payout needs an idempotency key' using errcode = 'P0001';
  end if;
  select id into existing
    from public.payouts
    where payee_kind = p_payee_kind and payee_id = p_payee and idempotency_key = p_key;
  if existing is not null then
    return existing;
  end if;
  perform public.lock_balance(p_payee_kind, p_payee);
  select id into existing
    from public.payouts
    where payee_kind = p_payee_kind and payee_id = p_payee and idempotency_key = p_key;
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
  ledger_key := 'payout:' || p_payee_kind || ':' || p_payee::text || ':' || p_key;
  perform public.post_ledger(
    ledger_key || ':ledger', 'payout_instant', 'Instant payout reserved until the processor confirms it.', p_at,
    array['payee_available:' || p_payee_kind || ':' || p_payee::text, 'processor_clearing'],
    array[p_amount, -p_amount]
  );
  update public.balances
    set available_cents = available_cents - p_amount,
        updated_at = now()
    where payee_kind = p_payee_kind and payee_id = p_payee;
  perform public.mark_holds_paid_out(p_payee_kind, p_payee, p_amount);
  insert into public.payouts (
    payee_kind, payee_id, amount_cents, fee_cents, net_cents, speed, status, processor_payout_id, idempotency_key, created_at
  ) values (
    p_payee_kind, p_payee, p_amount, p_fee, p_amount - p_fee, 'instant', 'pending', null, p_key, p_at
  ) returning id into payout_id;
  perform public.log_payment('payout.requested', jsonb_build_object(
    'id', payout_id, 'speed', 'instant', 'fee_cents', p_fee, 'net_cents', p_amount - p_fee
  ));
  return payout_id;
end;
$$;

create or replace function public.attach_payout_processor(p_payout uuid, p_processor text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_processor is null or length(trim(p_processor)) = 0 then
    raise exception 'a processor payout id is required' using errcode = 'P0001';
  end if;
  update public.payouts
    set processor_payout_id = p_processor
    where id = p_payout and status = 'pending';
  if not found then
    raise exception 'processor id needs a pending payout' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.complete_payout(
  p_payout uuid,
  p_paid boolean,
  p_at timestamptz default now()
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  payout public.payouts%rowtype;
  ledger_key text;
begin
  select * into payout from public.payouts where id = p_payout for update;
  if payout.id is null then
    raise exception 'payout not found' using errcode = 'P0001';
  end if;
  if p_paid and payout.status = 'paid' then
    return payout.id;
  end if;
  if not p_paid and payout.status = 'failed' then
    return payout.id;
  end if;
  perform public.lock_balance(payout.payee_kind, payout.payee_id);
  select * into payout from public.payouts where id = p_payout for update;
  ledger_key := 'payout:' || payout.payee_kind || ':' || payout.payee_id::text || ':' || payout.idempotency_key;
  if p_paid then
    if payout.status = 'failed' then
      raise exception 'a failed payout cannot be marked paid' using errcode = 'P0001';
    end if;
    update public.balances
      set paid_cents = paid_cents + payout.net_cents,
          updated_at = now()
      where payee_kind = payout.payee_kind and payee_id = payout.payee_id;
    update public.payouts set status = 'paid' where id = payout.id;
    perform public.log_payment('payout.paid', jsonb_build_object(
      'id', payout.id, 'processor_payout_id', payout.processor_payout_id, 'net_cents', payout.net_cents
    ));
    return payout.id;
  end if;
  if payout.status = 'paid' then
    update public.balances
      set paid_cents = paid_cents - payout.net_cents,
          updated_at = now()
      where payee_kind = payout.payee_kind and payee_id = payout.payee_id;
  end if;
  perform public.post_ledger(
    ledger_key || ':failed', 'payout_failed', 'Failed payout credited back to the available balance.', p_at,
    array['processor_clearing', 'payee_available:' || payout.payee_kind || ':' || payout.payee_id::text],
    array[payout.amount_cents, -payout.amount_cents]
  );
  update public.balances
    set available_cents = available_cents + payout.amount_cents,
        updated_at = now()
    where payee_kind = payout.payee_kind and payee_id = payout.payee_id;
  perform public.unmark_holds_paid_out(payout.payee_kind, payout.payee_id, payout.amount_cents);
  update public.payouts set status = 'failed' where id = payout.id;
  perform public.log_payment('payout.failed', jsonb_build_object(
    'id', payout.id, 'processor_payout_id', payout.processor_payout_id, 'amount_cents', payout.amount_cents
  ));
  return payout.id;
end;
$$;

create or replace function public.complete_payout_by_processor(
  p_processor text,
  p_paid boolean,
  p_at timestamptz default now()
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  payout_id uuid;
begin
  select id into payout_id from public.payouts where processor_payout_id = p_processor;
  if payout_id is null then
    raise exception 'processor payout was not found' using errcode = 'P0001';
  end if;
  return public.complete_payout(payout_id, p_paid, p_at);
end;
$$;

create or replace function public.list_pending_payouts(p_after uuid default null, p_limit integer default 100)
returns table (
  id uuid,
  payee_kind text,
  payee_id uuid,
  amount_cents integer,
  fee_cents integer,
  net_cents integer,
  speed text,
  processor_payout_id text,
  idempotency_key text
)
language sql
security definer
set search_path = public
as $$
  select payouts.id, payouts.payee_kind, payouts.payee_id, payouts.amount_cents, payouts.fee_cents,
         payouts.net_cents, payouts.speed, payouts.processor_payout_id, payouts.idempotency_key
  from public.payouts
  where payouts.status = 'pending'
    and payouts.processor_payout_id is null
    and (p_after is null or payouts.id > p_after)
  order by payouts.id
  limit greatest(1, least(coalesce(p_limit, 100), 100));
$$;

create or replace function public.list_untransferred_releases(p_after uuid default null, p_limit integer default 100)
returns table (
  hold_id uuid,
  trip_id uuid,
  released_cents integer,
  payee_kind text,
  driver_user_id uuid,
  fleet_id uuid,
  processor_charge_id text
)
language sql
security definer
set search_path = public
as $$
  select holds.id, holds.trip_id, holds.released_cents, trip_payments.payee_kind,
         trip_payments.driver_user_id, trip_payments.fleet_id, trip_payments.processor_charge_id
  from public.holds
  join public.trip_payments on trip_payments.trip_id = holds.trip_id
  where holds.released_at is not null
    and holds.released_cents > 0
    and trip_payments.processor_transfer_id is null
    and (p_after is null or holds.id > p_after)
  order by holds.id
  limit greatest(1, least(coalesce(p_limit, 100), 100));
$$;

drop function if exists public.attach_processor_ids(uuid, text, text);

create or replace function public.attach_processor_ids(
  p_trip uuid,
  p_charge text,
  p_transfer text default null,
  p_intent text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.trip_payments
    set processor_charge_id = coalesce(nullif(p_charge, ''), processor_charge_id),
        processor_transfer_id = coalesce(nullif(p_transfer, ''), processor_transfer_id),
        processor_payment_intent_id = coalesce(nullif(p_intent, ''), processor_payment_intent_id)
    where trip_id = p_trip;
  if not found then
    raise exception 'processor ids need a settled trip payment' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.webhook_audit_detail(p_type text, p_payload jsonb, p_trip uuid)
returns jsonb
language sql
immutable
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'event_id', p_payload ->> 'id',
    'type', p_type,
    'object_id', p_payload -> 'data' -> 'object' ->> 'id',
    'amount', p_payload -> 'data' -> 'object' -> 'amount',
    'amount_refunded', p_payload -> 'data' -> 'object' -> 'amount_refunded',
    'charge', p_payload -> 'data' -> 'object' ->> 'charge',
    'payment_intent', p_payload -> 'data' -> 'object' ->> 'payment_intent',
    'status', p_payload -> 'data' -> 'object' ->> 'status',
    'trip_id', p_trip
  ));
$$;

create or replace function public.match_webhook_trip(p_object jsonb)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  trip uuid;
  object_id text := p_object ->> 'id';
  charge_id text := p_object ->> 'charge';
  intent_id text := p_object ->> 'payment_intent';
begin
  if p_object -> 'metadata' ->> 'trip_id' is not null then
    return (p_object -> 'metadata' ->> 'trip_id')::uuid;
  end if;
  select trip_id into trip
  from public.trip_payments
  where processor_charge_id in (object_id, charge_id, intent_id)
     or processor_payment_intent_id in (object_id, charge_id, intent_id)
  limit 1;
  return trip;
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
  payout_id text;
  dispute_id uuid;
  dispute_status text;
  detail jsonb;
  already integer;
begin
  trip := public.match_webhook_trip(object);
  detail := public.webhook_audit_detail(p_type, p_payload, trip);

  if p_type = 'payment_intent.succeeded' then
    perform public.log_payment('webhook.payment_succeeded', detail);
    return 'logged';
  elsif p_type = 'payment_intent.payment_failed' then
    perform public.log_payment('webhook.payment_failed', detail);
    return 'logged';
  elsif p_type = 'charge.refunded' then
    amount := coalesce((object ->> 'amount_refunded')::integer, (object ->> 'amount')::integer);
    if trip is null or amount is null or amount <= 0 then
      perform public.log_payment('webhook.refund_unmatched', detail);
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
      perform public.log_payment('webhook.dispute_unmatched', detail);
      return 'unmatched';
    end if;
    dispute_id := public.open_payment_dispute(trip, amount, 'chargeback');
    return dispute_id::text;
  elsif p_type = 'charge.dispute.closed' then
    dispute_status := coalesce(object ->> 'status', '');
    perform public.log_payment('webhook.dispute_closed', detail || jsonb_build_object('status', dispute_status));
    if trip is null then
      return 'unmatched';
    end if;
    if dispute_status = 'lost' then
      amount := coalesce((object ->> 'amount')::integer, 0);
      select coalesce(refunded_cents, 0) into already from public.trip_payments where trip_id = trip;
      if amount > already then
        perform public.record_refund(
          trip,
          amount - already,
          'chargeback',
          'webhook-dispute-lost:' || coalesce(object ->> 'id', p_payload ->> 'id', trip::text),
          now()
        );
      end if;
      return 'lost';
    end if;
    if dispute_status = 'won' then
      update public.holds set frozen = false where trip_id = trip and released_at is null;
      select id into dispute_id
        from public.payment_disputes
        where trip_id = trip and status in ('open', 'appealed')
        order by created_at desc
        limit 1;
      if dispute_id is not null then
        perform public.decide_payment_dispute(dispute_id, 'operator_bears', now(), 'The processor closed the dispute as won.');
      end if;
      return 'won';
    end if;
    return 'logged';
  elsif p_type = 'payout.paid' or p_type = 'payout.failed' then
    payout_id := object ->> 'id';
    if payout_id is null then
      perform public.log_payment('webhook.payout_unmatched', detail);
      return 'unmatched';
    end if;
    perform public.complete_payout_by_processor(payout_id, p_type = 'payout.paid', now());
    perform public.log_payment('webhook.' || replace(p_type, '.', '_'), detail);
    return 'payout';
  elsif p_type = 'account.updated' then
    perform public.log_payment('webhook.account_updated', detail);
    return 'logged';
  end if;
  perform public.log_payment('webhook.ignored', jsonb_build_object('type', p_type));
  return 'ignored';
end;
$$;

revoke all on function public.unmark_holds_paid_out(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.attach_payout_processor(uuid, text) from public, anon, authenticated;
revoke all on function public.complete_payout(uuid, boolean, timestamptz) from public, anon, authenticated;
revoke all on function public.complete_payout_by_processor(text, boolean, timestamptz) from public, anon, authenticated;
revoke all on function public.list_pending_payouts(uuid, integer) from public, anon, authenticated;
revoke all on function public.list_untransferred_releases(uuid, integer) from public, anon, authenticated;
revoke all on function public.attach_processor_ids(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.webhook_audit_detail(text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.match_webhook_trip(jsonb) from public, anon, authenticated;
revoke all on function public.apply_webhook_event(text, jsonb) from public, anon, authenticated;
revoke all on function public.record_standard_payout(text, uuid, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_instant_payout(text, uuid, integer, integer, text, timestamptz) from public, anon, authenticated;

grant execute on function public.unmark_holds_paid_out(text, uuid, integer) to service_role;
grant execute on function public.attach_payout_processor(uuid, text) to service_role;
grant execute on function public.complete_payout(uuid, boolean, timestamptz) to service_role;
grant execute on function public.complete_payout_by_processor(text, boolean, timestamptz) to service_role;
grant execute on function public.list_pending_payouts(uuid, integer) to service_role;
grant execute on function public.list_untransferred_releases(uuid, integer) to service_role;
grant execute on function public.attach_processor_ids(uuid, text, text, text) to service_role;
grant execute on function public.apply_webhook_event(text, jsonb) to service_role;
grant execute on function public.record_standard_payout(text, uuid, integer, text, timestamptz) to service_role;
grant execute on function public.record_instant_payout(text, uuid, integer, integer, text, timestamptz) to service_role;
