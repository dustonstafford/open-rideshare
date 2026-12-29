-- Live ride privileges. Clients cannot write fares, states, or money.
-- Boolean permission checks use IS NOT TRUE. This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(19);

create function pg_temp.make_user(uid uuid, email text, app_role text)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', email,
    extensions.crypt('x', extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'app_role', app_role),
    '{}'::jsonb, now(), now(), '', '', '', ''
  );
end;
$$;

create function pg_temp.assume_user(uid uuid, app_role text)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'app_metadata', json_build_object('app_role', app_role))::text,
    true
  );
end;
$$;

select pg_temp.make_user('b1111111-1111-4111-8111-111111111111', 'live-rider@example.com', 'rider');
select pg_temp.make_user('b3333333-3333-4333-8333-333333333333', 'live-driver@example.com', 'driver');

insert into public.driver_profiles (user_id, first_name) values ('b3333333-3333-4333-8333-333333333333', 'Sam');
insert into public.vehicles (driver_user_id, make, model, plate) values ('b3333333-3333-4333-8333-333333333333', 'Honda', 'Civic', 'LIVE123');
insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents)
values ('b3333333-3333-4333-8333-333333333333', 92000000, 30000000);

select is((select pilot_mode from public.operator_ride_settings where id = 1), false, 'pilot mode stays off by default');
select is((select ledger_only_settlement from public.operator_ride_settings where id = 1), true, 'local seed turns ledger-only on for the pilot database');

select pg_temp.assume_user('b1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;

select throws_ok('select * from public.booked_trips', '42501');
select throws_ok('select * from public.ride_quotes', '42501');
select throws_ok('select * from public.rider_presence', '42501');
select throws_ok('select * from public.driver_assignment_locks', '42501');
select throws_ok(
  $$insert into public.ride_quotes (request_id, rider_user_id, driver_user_id, pickup_label, dropoff_label, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, total_cents, operator_fee_cents, driver_share_cents, make, model, first_name, pickup_seconds, ride_seconds, locked_quote) values (gen_random_uuid(), 'b1111111-1111-4111-8111-111111111111', 'b3333333-3333-4333-8333-333333333333', 'a', 'b', 1, 2, 3, 4, 100, 10, 90, 'Honda', 'Civic', 'Sam', 60, 120, '{}'::jsonb)$$,
  '42501'
);
select throws_ok(
  $$update public.operator_ride_settings set pilot_mode = true where id = 1$$,
  '42501'
);
select throws_ok(
  $$select public.set_operator_ride_settings(true, true)$$,
  '42501'
);
select throws_ok($$select public.pilot_simulate_driver(gen_random_uuid(), 32.7, -117.1)$$, '42501');
select throws_ok($$select public.store_ride_quotes('[]'::jsonb)$$, '42501');
select throws_ok($$select public.complete_ride_record(gen_random_uuid(), gen_random_uuid(), 1, 0, 1, 1, 0, '[]'::jsonb, '[]'::jsonb, 'car')$$, '42501');

select pg_temp.assume_user('b3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;

select throws_ok($$select public.book_quoted_ride(gen_random_uuid())$$, '42501');
select throws_ok($$select public.pilot_simulate_driver(gen_random_uuid(), 32.7, -117.1)$$, '42501');
select is_empty('select * from public.ride_offers', 'a driver sees no offer before a booking');

reset role;
select pg_temp.assume_user('b1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select throws_ok($$select public.driver_accept_ride(gen_random_uuid())$$, '42501');
select lives_ok($$select public.ride_settings()$$, 'a signed-in rider can read ride settings');

select ok(
  (select prosecdef from pg_proc where proname = 'book_quoted_ride'),
  'booking runs as security definer'
);

reset role;
set local role anon;
select throws_ok(
  $$select public.book_quoted_ride('00000000-0000-4000-8000-000000000000')$$,
  '42501'
);

select * from finish();
rollback;
