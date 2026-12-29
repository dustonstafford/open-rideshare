-- Final live-ride round. This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(26);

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

create function pg_temp.assume_user(
  uid uuid,
  app_role text default null,
  aal text default 'aal1',
  operator_role text default null
)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', uid,
      'role', 'authenticated',
      'aal', aal,
      'app_metadata', json_build_object('app_role', app_role, 'operator_role', operator_role)
    )::text,
    true
  );
end;
$$;

select is(
  (select presence_fresh_seconds from public.operator_ride_settings where id = 1),
  90,
  'presence stays fresh for 90 seconds'
);
select ok(
  (select presence_fresh_seconds from public.operator_ride_settings where id = 1) > 30,
  'presence freshness is longer than the 30 second heartbeat'
);
select is(
  (select pg_get_expr(adbin, adrelid)
   from pg_attrdef
   join pg_attribute on pg_attribute.attrelid = pg_attrdef.adrelid and pg_attribute.attnum = pg_attrdef.adnum
   where pg_attrdef.adrelid = 'public.operator_ride_settings'::regclass
     and pg_attribute.attname = 'presence_fresh_seconds'),
  '90',
  'the presence freshness default is 90 seconds'
);

select ok(
  has_column_privilege('authenticated', 'public.vehicles', 'plate', 'UPDATE'),
  'a driver can still update plate'
);
select ok(
  has_column_privilege('authenticated', 'public.vehicles', 'make', 'UPDATE'),
  'a driver can still update make'
);
select ok(
  has_column_privilege('authenticated', 'public.vehicles', 'seats', 'UPDATE'),
  'a driver can update seats'
);
select ok(
  has_table_privilege('authenticated', 'public.vehicles', 'INSERT'),
  'a driver can still insert a vehicle'
);

select pg_temp.make_user('d1111111-1111-4111-8111-111111111111', 'final-rider@example.com', 'rider');
select pg_temp.make_user('d3333333-3333-4333-8333-333333333333', 'final-driver@example.com', 'driver');
select pg_temp.make_user('d6666666-6666-4666-8666-666666666666', 'final-admin@example.com', 'rider');

insert into public.profiles (user_id, display_name, role)
values
  ('d1111111-1111-4111-8111-111111111111', 'Alex', 'rider'),
  ('d3333333-3333-4333-8333-333333333333', 'Sam', 'driver'),
  ('d6666666-6666-4666-8666-666666666666', 'Admin', 'rider')
on conflict (user_id) do update set display_name = excluded.display_name, role = excluded.role;

insert into public.driver_approvals (driver_user_id, status, decided_at)
values ('d3333333-3333-4333-8333-333333333333', 'approved', now());
insert into public.driver_profiles (user_id, first_name) values ('d3333333-3333-4333-8333-333333333333', 'Sam');
insert into public.vehicles (driver_user_id, make, model, plate, seats)
values ('d3333333-3333-4333-8333-333333333333', 'Honda', 'Civic', 'FIN123', 5);
insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents)
values ('d3333333-3333-4333-8333-333333333333', 92000000, 30000000);
insert into public.driver_presence (driver_user_id, latitude, longitude)
values ('d3333333-3333-4333-8333-333333333333', 32.72, -117.16);

select pg_temp.assume_user('d3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
select lives_ok(
  $$update public.vehicles set make = 'Toyota', plate = 'FIN999', seats = 4 where driver_user_id = auth.uid()$$,
  'a driver can update make, plate, and seats together'
);
reset role;
select is((select plate from public.vehicles where driver_user_id = 'd3333333-3333-4333-8333-333333333333'), 'FIN999', 'the plate update is stored');
select is((select seats from public.vehicles where driver_user_id = 'd3333333-3333-4333-8333-333333333333'), 4, 'the seat update is stored');

delete from public.vehicles where driver_user_id = 'd3333333-3333-4333-8333-333333333333';
select pg_temp.assume_user('d3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
select lives_ok(
  $$insert into public.vehicles (driver_user_id, make, model, plate, seats) values (auth.uid(), 'Honda', 'Civic', 'FIN123', 5)$$,
  'a driver can insert a vehicle with seats'
);
reset role;

update public.operator_ride_settings
set pilot_mode = false, ledger_only_settlement = true, approximate_pilot_routing = false
where id = 1;

select pg_temp.assume_user('d6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
select lives_ok(
  $$select public.set_operator_ride_settings(true, null)$$,
  'an admin can turn pilot mode on without changing ledger-only settlement'
);
reset role;
select is((select ledger_only_settlement from public.operator_ride_settings where id = 1), true, 'turning pilot mode on leaves ledger-only settlement on');
select is((select pilot_mode from public.operator_ride_settings where id = 1), true, 'pilot mode is on');

select pg_temp.assume_user('d6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
select lives_ok(
  $$select public.set_operator_ride_guards(null, null, true)$$,
  'an admin can turn approximate routing on while pilot mode is on'
);
select lives_ok(
  $$select public.set_operator_ride_settings(null, false)$$,
  'an admin can turn ledger-only settlement off without changing pilot mode'
);
reset role;
select is((select pilot_mode from public.operator_ride_settings where id = 1), true, 'turning ledger-only off leaves pilot mode on');
select is((select approximate_pilot_routing from public.operator_ride_settings where id = 1), true, 'turning ledger-only off leaves approximate routing on');

update public.operator_ride_settings set pilot_mode = false where id = 1;
select pg_temp.assume_user('d6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
select throws_ok(
  $$select public.set_operator_ride_guards(null, null, true)$$,
  'P0001',
  'approximate routing needs pilot mode'
);
reset role;

insert into public.ride_quotes (
  id, request_id, rider_user_id, driver_user_id, pickup_label, dropoff_label,
  pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, total_cents, operator_fee_cents, driver_share_cents,
  make, model, seats, first_name, pickup_seconds, ride_seconds, locked_quote
) values (
  'd4444444-4444-4444-8444-444444444444',
  'd5555555-5555-4555-8555-555555555555',
  'd1111111-1111-4111-8111-111111111111',
  'd3333333-3333-4333-8333-333333333333',
  'Little Italy', 'Balboa Park',
  32.72, -117.16, 32.73, -117.15, 0, 0, 0,
  'Honda', 'Civic', 5, 'Sam', 60, 120, '{"trip":{}}'::jsonb
);

update public.operator_ride_settings
set pilot_mode = true, approximate_pilot_routing = true
where id = 1;
select set_config('rides.pilot_simulate', '1', true);
update public.driver_presence
set latitude = 32.721, longitude = -117.161, simulated = true
where driver_user_id = 'd3333333-3333-4333-8333-333333333333';
select set_config('rides.pilot_simulate', '', true);

select pg_temp.assume_user('d1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select lives_ok($$select public.book_quoted_ride('d4444444-4444-4444-8444-444444444444')$$, 'a rider can book while approximate pilot routing is on');
reset role;
select is(
  (select approximate_routing from public.booked_trips where rider_user_id = 'd1111111-1111-4111-8111-111111111111'),
  true,
  'booking records that approximate pilot routing was used'
);

update public.booked_trips
set status = 'in_trip', started_at = now()
where rider_user_id = 'd1111111-1111-4111-8111-111111111111';

select public.complete_ride_record(
  (select id from public.booked_trips where rider_user_id = 'd1111111-1111-4111-8111-111111111111'),
  'd7777777-7777-4777-8777-777777777777',
  0, 0, 0, 0, 0,
  '[]'::jsonb,
  '[]'::jsonb,
  'Honda Civic'
);
select is(
  (select settled from public.booked_trips where rider_user_id = 'd1111111-1111-4111-8111-111111111111'),
  true,
  'a zero-amount trip is marked settled'
);
select is(
  (select approximate_routing from public.receipts where id = 'd7777777-7777-4777-8777-777777777777'),
  true,
  'the receipt records approximate pilot routing'
);
select is(
  (select simulated from public.driver_presence where driver_user_id = 'd3333333-3333-4333-8333-333333333333'),
  false,
  'closing the trip clears simulated presence'
);
select is_empty(
  $$select 1 from public.list_unsettled_rides() where id = (select id from public.booked_trips where rider_user_id = 'd1111111-1111-4111-8111-111111111111')$$,
  'a settled zero-amount trip is not retried'
);

delete from public.driver_presence where driver_user_id = 'd3333333-3333-4333-8333-333333333333';
select is_empty(
  $$select 1 from public.driver_presence where driver_user_id = 'd3333333-3333-4333-8333-333333333333'$$,
  'going offline removes the presence row'
);

update public.operator_ride_settings
set pilot_mode = false, ledger_only_settlement = false, approximate_pilot_routing = false
where id = 1;

select * from finish();
rollback;
