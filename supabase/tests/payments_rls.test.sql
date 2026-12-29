-- Row security and ledger invariants for payments. This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(36);

create function pg_temp.make_user(uid uuid, email text, app_role text, full_name text, operator_role text default null)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000',
    uid,
    'authenticated',
    'authenticated',
    email,
    '',
    now(),
    jsonb_strip_nulls(jsonb_build_object(
      'provider', 'email',
      'providers', jsonb_build_array('email'),
      'app_role', app_role,
      'operator_role', operator_role
    )),
    jsonb_build_object('full_name', full_name),
    now(),
    now(),
    '',
    '',
    '',
    ''
  );
end;
$$;

create function pg_temp.assume_user(
  uid uuid,
  app_role text default null,
  aal text default 'aal1',
  operator_role text default null
) returns void
language plpgsql
as $$
declare
  claims jsonb := jsonb_build_object(
    'sub', uid::text,
    'role', 'authenticated',
    'aal', aal,
    'app_metadata', jsonb_strip_nulls(jsonb_build_object('app_role', app_role, 'operator_role', operator_role)),
    'user_metadata', '{}'::jsonb
  );
begin
  perform set_config('request.jwt.claims', claims::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end;
$$;

select pg_temp.make_user('b1111111-1111-4111-8111-111111111111', 'pay-rider@example.com', 'rider', 'Rider');
select pg_temp.make_user('b2222222-2222-4222-8222-222222222222', 'pay-driver@example.com', 'driver', 'Driver');
select pg_temp.make_user('b3333333-3333-4333-8333-333333333333', 'pay-other@example.com', 'driver', 'Other');
select pg_temp.make_user('b4444444-4444-4444-8444-444444444444', 'pay-admin@example.com', 'rider', 'Admin', 'operator_admin');

select public.settle_trip_payment(
  'c1111111-1111-4111-8111-111111111111',
  'b1111111-1111-4111-8111-111111111111',
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  null,
  2500,
  250,
  'North Park',
  'Airport',
  '2026-12-20T12:00:00Z',
  'settle-rls-1',
  2500
);

select is(
  (select pending_cents from public.balances where payee_kind = 'driver' and payee_id = 'b2222222-2222-4222-8222-222222222222'),
  2250,
  'settlement holds the driver share'
);

select is(
  public.settle_trip_payment(
    'c1111111-1111-4111-8111-111111111111',
    'b1111111-1111-4111-8111-111111111111',
    'driver',
    'b2222222-2222-4222-8222-222222222222',
    null,
    2500,
    250,
    'North Park',
    'Airport',
    '2026-12-20T12:00:00Z',
    'settle-rls-1',
    2500
  ),
  (select id from public.trip_payments where idempotency_key = 'settle-rls-1'),
  'settlement is idempotent'
);

select is(
  (select count(*)::integer from public.trip_payments),
  1,
  'a repeated settlement does not insert a second trip payment'
);

select throws_ok(
  $$select public.post_ledger('bad-balance', 'test', 'off', now(), array['a','b'], array[10, -3])$$,
  'P0001',
  'ledger lines must sum to zero',
  'an unbalanced ledger post is refused'
);

select lives_ok(
  $$select public.post_ledger('ok-balance', 'test', 'ok', now(), array['a','b'], array[10, -10])$$,
  'a balanced ledger post is accepted'
);

select throws_ok(
  $$update public.ledger_entries set amount_cents = 1$$,
  'P0001',
  'payments ledger is append-only',
  'ledger entries cannot be updated'
);

select throws_ok(
  $$delete from public.ledger_transactions$$,
  'P0001',
  'payments ledger is append-only',
  'ledger transactions cannot be deleted'
);

select is(public.release_due_holds('2026-12-22T12:00:00Z'), 0, 'the test clock does not release a hold before 3 days');
select is(public.release_due_holds('2026-12-23T12:00:00Z'), 1, 'the test clock releases the hold at 3 days');
select is(
  (select available_cents from public.balances where payee_id = 'b2222222-2222-4222-8222-222222222222'),
  2250,
  'released funds become available'
);

select public.record_standard_payout(
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  2250,
  'payout-rls-1',
  '2026-12-23T13:00:00Z'
);

select is(
  (select fee_cents from public.payouts where idempotency_key = 'payout-rls-1'),
  0,
  'a standard payout charges the driver nothing'
);

select public.record_refund(
  'c1111111-1111-4111-8111-111111111111',
  2500,
  'chargeback',
  'cb-rls-1',
  '2026-12-24T12:00:00Z'
);

select is(
  (select operator_loss_cents from public.refunds where idempotency_key = 'cb-rls-1'),
  2500,
  'after payout the operator carries the chargeback'
);

select public.settle_trip_payment(
  'c2222222-2222-4222-8222-222222222222',
  'b1111111-1111-4111-8111-111111111111',
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  null,
  2000,
  200,
  'Hillcrest',
  'Airport',
  '2026-12-21T12:00:00Z',
  'settle-rls-2',
  2000
);
select is(public.release_due_holds('2026-12-24T12:00:00Z'), 1, 'the second hold releases on the test clock');
select public.record_refund(
  'c2222222-2222-4222-8222-222222222222',
  500,
  'refund',
  'rf-available-1',
  '2026-12-24T13:00:00Z'
);
select is(
  (select from_available_cents from public.refunds where idempotency_key = 'rf-available-1'),
  500,
  'a refund after the hold and before payout comes from available funds'
);
select is(
  (select available_cents from public.balances where payee_id = 'b2222222-2222-4222-8222-222222222222'),
  1300,
  'available funds drop by the unpaid refund'
);

select throws_ok(
  $$select public.record_instant_payout('driver', 'b2222222-2222-4222-8222-222222222222', 1300, 50, 'instant-off', '2026-12-24T14:00:00Z')$$,
  'P0001',
  'instant payout stays off until the driver or fleet picks it',
  'instant payout stays off until the payee picks it'
);
select public.set_instant_payout_preference('driver', 'b2222222-2222-4222-8222-222222222222', true);
select public.record_instant_payout(
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  1300,
  50,
  'instant-on',
  '2026-12-24T14:05:00Z'
);
select is(
  (select fee_cents from public.payouts where idempotency_key = 'instant-on'),
  50,
  'an opted-in instant payout records the confirmed processor cost'
);

select throws_ok(
  $$select public.record_adjustment('driver', 'b2222222-2222-4222-8222-222222222222', null, -100, 'correction', 'adj-neg', '2026-12-24T15:00:00Z')$$,
  'P0001',
  'an adjustment cannot push a payee into an unconsented negative balance',
  'an adjustment cannot create an unconsented negative balance'
);

select public.settle_trip_payment(
  'c3333333-3333-4333-8333-333333333333',
  'b1111111-1111-4111-8111-111111111111',
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  null,
  1500,
  150,
  'A',
  'B',
  '2026-12-25T12:00:00Z',
  'settle-rls-3',
  1500
);
select public.release_due_holds('2026-12-28T12:00:00Z');
select public.record_standard_payout(
  'driver',
  'b2222222-2222-4222-8222-222222222222',
  1350,
  'payout-rls-3',
  '2026-12-28T13:00:00Z'
);
select public.record_refund(
  'c3333333-3333-4333-8333-333333333333',
  1500,
  'chargeback',
  'cb-rls-3',
  '2026-12-29T12:00:00Z'
);
select public.decide_payment_dispute(
  public.open_payment_dispute('c3333333-3333-4333-8333-333333333333', 1500, 'chargeback'),
  'payee_at_fault',
  '2026-12-29T13:00:00Z'
);
select is(
  (select recovery_due_cents from public.balances where payee_id = 'b2222222-2222-4222-8222-222222222222'),
  1500,
  'an at-fault decision schedules recovery of the operator loss'
);
select public.appeal_payment_dispute(
  (select id from public.payment_disputes where trip_id = 'c3333333-3333-4333-8333-333333333333'),
  'The trip completed.'
);
select is(
  (select status from public.payment_disputes where trip_id = 'c3333333-3333-4333-8333-333333333333'),
  'appealed',
  'a decided payment dispute can be appealed'
);

select is(public.record_webhook_event('evt_1', 'stripe', 'payout.paid'), true, 'the first webhook event is stored');
select is(public.record_webhook_event('evt_1', 'stripe', 'payout.paid'), false, 'a replayed webhook event is rejected');

-- Driver sees own balance and payout, and cannot write them.
select pg_temp.assume_user('b2222222-2222-4222-8222-222222222222', 'driver');
select is((select count(*)::integer from public.balances), 1, 'a driver sees their own balance');
select is((select count(*)::integer from public.payouts), 3, 'a driver sees their own payouts');
select throws_ok(
  $$insert into public.balances (payee_kind, payee_id, available_cents) values ('driver', 'b2222222-2222-4222-8222-222222222222', 9999)$$,
  '42501'
);
select throws_ok(
  $$update public.balances set available_cents = 1$$,
  '42501'
);
select throws_ok(
  $$insert into public.payouts (payee_kind, payee_id, amount_cents, net_cents, speed, status, idempotency_key) values ('driver', 'b2222222-2222-4222-8222-222222222222', 10, 10, 'standard', 'paid', 'client-payout')$$,
  '42501'
);
select throws_ok(
  $$insert into public.ledger_entries (transaction_id, account, amount_cents) values ('c1111111-1111-4111-8111-111111111111', 'x', 1)$$,
  '42501'
);
select throws_ok(
  $$insert into public.payment_disputes (trip_id, payee_kind, payee_id, amount_cents, kind, status) values ('c1111111-1111-4111-8111-111111111111', 'driver', 'b2222222-2222-4222-8222-222222222222', 10, 'refund', 'open')$$,
  '42501'
);

-- Another driver sees nothing.
select pg_temp.assume_user('b3333333-3333-4333-8333-333333333333', 'driver');
select is((select count(*)::integer from public.balances), 0, 'a driver cannot read another driver balance');
select is((select count(*)::integer from public.payouts), 0, 'a driver cannot read another driver payout');

-- Rider cannot read driver balances or payouts.
select pg_temp.assume_user('b1111111-1111-4111-8111-111111111111', 'rider');
select is((select count(*)::integer from public.balances), 0, 'a rider cannot read balances');
select is((select count(*)::integer from public.charges), 3, 'a rider sees their own charge');
select throws_ok(
  $$update public.payouts set status = 'failed'$$,
  '42501'
);

-- Operator at aal2 can read payouts. aal1 cannot.
select pg_temp.assume_user('b4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_admin');
select is((select count(*)::integer from public.payouts), 3, 'an operator admin at aal2 reads payouts');
select pg_temp.assume_user('b4444444-4444-4444-8444-444444444444', 'rider', 'aal1', 'operator_admin');
select is((select count(*)::integer from public.payouts), 0, 'an operator at aal1 cannot read payouts');

select * from finish();
rollback;
