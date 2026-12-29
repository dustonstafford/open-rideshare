-- Review guards for live rides. This file rolls back.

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

select pg_temp.make_user('c1111111-1111-4111-8111-111111111111', 'review-rider@example.com', 'rider');
select pg_temp.make_user('c3333333-3333-4333-8333-333333333333', 'review-driver@example.com', 'driver');

insert into public.profiles (user_id, display_name, role)
values
  ('c1111111-1111-4111-8111-111111111111', 'Alex', 'rider'),
  ('c3333333-3333-4333-8333-333333333333', 'Sam', 'driver')
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role;

insert into public.driver_approvals (driver_user_id, status, decided_at)
values ('c3333333-3333-4333-8333-333333333333', 'approved', now());
insert into public.driver_profiles (user_id, first_name) values ('c3333333-3333-4333-8333-333333333333', 'Sam');
insert into public.vehicles (driver_user_id, make, model, plate, seats)
values ('c3333333-3333-4333-8333-333333333333', 'Honda', 'Civic', 'REV123', 5);
insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents)
values ('c3333333-3333-4333-8333-333333333333', 92000000, 30000000);
insert into public.driver_presence (driver_user_id, latitude, longitude)
values ('c3333333-3333-4333-8333-333333333333', 32.72, -117.16);

insert into public.ride_quotes (
  id, request_id, rider_user_id, driver_user_id, pickup_label, dropoff_label,
  pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, total_cents, operator_fee_cents, driver_share_cents,
  make, model, seats, first_name, pickup_seconds, ride_seconds, locked_quote
) values (
  'c4444444-4444-4444-8444-444444444444',
  'c5555555-5555-4555-8555-555555555555',
  'c1111111-1111-4111-8111-111111111111',
  'c3333333-3333-4333-8333-333333333333',
  'Little Italy', 'Balboa Park',
  32.72, -117.16, 32.73, -117.15, 285, 86, 199,
  'Honda', 'Civic', 5, 'Sam', 60, 120, '{"trip":{}}'::jsonb
);

select is((select approximate_pilot_routing from public.operator_ride_settings where id = 1), false, 'approximate pilot routing stays off');
select is(public.trip_shares_location('in_trip'), false, 'location share stops when the ride starts');
select is(public.trip_shares_location('arrived'), true, 'location share continues until pickup');

select pg_temp.assume_user('c1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select lives_ok($$select public.book_quoted_ride('c4444444-4444-4444-8444-444444444444')$$, 'a rider can book a fresh approved driver');
select throws_ok($$select public.book_quoted_ride('c4444444-4444-4444-8444-444444444444')$$, 'P0001');

reset role;
select isnt((select consumed_at from public.ride_quotes where id = 'c4444444-4444-4444-8444-444444444444'), null, 'booking consumes the quote');

select pg_temp.assume_user('c3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
select throws_ok(
  $$select public.start_ride((select trip_id from public.party_trip_status where user_id = 'c3333333-3333-4333-8333-333333333333' and status = 'grace'))$$,
  'P0001',
  'the ride starts only after arrival'
);

reset role;
update public.booked_trips
set status = 'in_trip', started_at = now()
where rider_user_id = 'c1111111-1111-4111-8111-111111111111';

select pg_temp.assume_user('c1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select is_empty(
  $$select * from public.trip_live_driver where trip_id = (select trip_id from public.party_trip_status where status = 'in_trip')$$,
  'the rider does not see the driver location after the ride starts'
);
select lives_ok(
  $$select public.cancel_ride((select trip_id from public.party_trip_status where status = 'in_trip' and user_id = 'c1111111-1111-4111-8111-111111111111'))$$,
  'a rider can cancel in the car'
);

reset role;
select is(
  (select settlement_pending from public.booked_trips where rider_user_id = 'c1111111-1111-4111-8111-111111111111' and status = 'rider_cancelled'),
  true,
  'an in-car cancel records a pending settlement'
);

select public.complete_ride_record(
  (select id from public.booked_trips where rider_user_id = 'c1111111-1111-4111-8111-111111111111' and status = 'rider_cancelled'),
  'c6666666-6666-4666-8666-666666666666',
  285, 86, 199, 285, 0,
  '[{"label":"Fare","amountCents":199}]'::jsonb,
  '[{"label":"Operator fee","amountCents":86}]'::jsonb,
  'Honda Civic'
);
select public.complete_ride_record(
  (select id from public.booked_trips where rider_user_id = 'c1111111-1111-4111-8111-111111111111' and status = 'rider_cancelled'),
  'c7777777-7777-4777-8777-777777777777',
  285, 86, 199, 285, 0,
  '[{"label":"Fare","amountCents":199}]'::jsonb,
  '[{"label":"Operator fee","amountCents":86}]'::jsonb,
  'Honda Civic'
);
select is(
  (select count(*)::integer from public.receipts where rider_user_id = 'c1111111-1111-4111-8111-111111111111' and pickup_label = 'Little Italy'),
  1,
  'a repeated completion writes one receipt'
);
select is(
  (select count(*)::integer from public.driver_earnings where driver_user_id = 'c3333333-3333-4333-8333-333333333333' and route_label = 'Little Italy to Balboa Park'),
  1,
  'a repeated completion writes one earnings row'
);

select lives_ok(
  $$select public.complete_ride_record(
    (select id from public.booked_trips where rider_user_id = 'c1111111-1111-4111-8111-111111111111'),
    'c8888888-8888-4888-8888-888888888888',
    0, 0, 0, 285, 285,
    '[]'::jsonb,
    '[]'::jsonb,
    'Honda Civic'
  )$$,
  'a finished cancel returns the existing receipt'
);
select is(
  (select count(*)::integer from public.receipts where rider_user_id = 'c1111111-1111-4111-8111-111111111111'),
  1,
  'a finished cancel still has one receipt'
);

select pg_temp.assume_user('c1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select lives_ok($$select public.claim_ride_quote_slot()$$, 'a rider can claim a quote slot');
reset role;
update public.operator_ride_settings set quote_rate_limit = 1 where id = 1;
select pg_temp.assume_user('c1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select throws_ok($$select public.claim_ride_quote_slot()$$, 'P0001', 'quote requests are limited. Try again in a minute.');
reset role;
update public.operator_ride_settings set quote_rate_limit = 12 where id = 1;

insert into public.ride_quotes (
  id, request_id, rider_user_id, driver_user_id, pickup_label, dropoff_label,
  pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, total_cents, operator_fee_cents, driver_share_cents,
  make, model, seats, first_name, pickup_seconds, ride_seconds, locked_quote
) values (
  'c9999999-9999-4999-8999-999999999999',
  'caaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111',
  'c3333333-3333-4333-8333-333333333333',
  'Little Italy', 'Balboa Park',
  32.72, -117.16, 32.73, -117.15, 285, 86, 199,
  'Honda', 'Civic', 5, 'Sam', 60, 120, '{"trip":{}}'::jsonb
);
delete from public.driver_presence where driver_user_id = 'c3333333-3333-4333-8333-333333333333';
select pg_temp.assume_user('c1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select throws_ok(
  $$select public.book_quoted_ride('c9999999-9999-4999-8999-999999999999')$$,
  'P0001',
  'that driver is no longer online'
);
reset role;

select set_config('rides.pilot_simulate', '1', true);
insert into public.driver_presence (driver_user_id, latitude, longitude, simulated)
values ('c3333333-3333-4333-8333-333333333333', 32.721, -117.161, true);
select set_config('rides.pilot_simulate', '', true);
update public.operator_ride_settings set pilot_mode = true where id = 1;
update public.driver_presence
set latitude = 32.80, longitude = -117.20
where driver_user_id = 'c3333333-3333-4333-8333-333333333333';
select is(
  (select latitude from public.driver_presence where driver_user_id = 'c3333333-3333-4333-8333-333333333333'),
  32.721::double precision,
  'a GPS upload does not overwrite a pilot simulated point'
);
update public.operator_ride_settings set pilot_mode = false where id = 1;

select pg_temp.assume_user('c3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
update public.driver_profiles set review_count = 40, rating_milli = 5000 where user_id = 'c3333333-3333-4333-8333-333333333333';
reset role;
select is(
  (select review_count from public.driver_profiles where user_id = 'c3333333-3333-4333-8333-333333333333'),
  0,
  'a driver cannot write their own rating'
);

select * from finish();
rollback;
