-- Row security for account data. This file rolls back. It does not use the seed accounts.
-- A client sees only their own rows. A rider sees a driver only on a trip they booked.
-- Roles come from app_metadata.app_role. user_metadata and a top-level app_role claim do not count.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(89);

create function pg_temp.make_user(uid uuid, email text, app_role text, full_name text)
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
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'app_role', app_role),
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
  operator_role text default null,
  user_meta jsonb default '{}'::jsonb,
  top_level_app_role text default null
) returns void
language plpgsql
as $$
declare
  claims jsonb := jsonb_build_object(
    'sub', uid::text,
    'role', 'authenticated',
    'aal', aal,
    'app_metadata', jsonb_strip_nulls(jsonb_build_object('app_role', app_role, 'operator_role', operator_role)),
    'user_metadata', user_meta
  );
begin
  if top_level_app_role is not null then
    claims := claims || jsonb_build_object('app_role', top_level_app_role);
  end if;
  perform set_config('request.jwt.claims', claims::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end;
$$;

select pg_temp.make_user('a1111111-1111-4111-8111-111111111111', 'rls-a@example.com', 'rider', 'Alex');
select pg_temp.make_user('a2222222-2222-4222-8222-222222222222', 'rls-b@example.com', 'rider', 'Blair');
select pg_temp.make_user('a3333333-3333-4333-8333-333333333333', 'rls-driver@example.com', 'driver', 'Sam');
select pg_temp.make_user('a4444444-4444-4444-8444-444444444444', 'rls-other-driver@example.com', 'driver', 'Pat');
select pg_temp.make_user('a5555555-5555-4555-8555-555555555555', 'rls-pending@example.com', 'pending_driver', 'Pending');
select pg_temp.make_user('a6666666-6666-4666-8666-666666666666', 'rls-staff@example.com', 'rider', 'Staff');
select pg_temp.make_user('d4111111-1111-4111-8111-111111111111', 'rls-h1@example.com', 'rider', 'H1');
select pg_temp.make_user('d4222222-2222-4222-8222-222222222222', 'rls-h2@example.com', 'rider', 'H2');
select pg_temp.make_user('d4333333-3333-4333-8333-333333333333', 'rls-h3@example.com', 'rider', 'H3');
select pg_temp.make_user('d4444444-4444-4444-8444-444444444444', 'rls-h4@example.com', 'rider', 'H4');
select pg_temp.make_user('d5111111-1111-4111-8111-111111111111', 'rls-d1@example.com', 'rider', 'D1');
select pg_temp.make_user('d5222222-2222-4222-8222-222222222222', 'rls-d2@example.com', 'rider', 'D2');
select pg_temp.make_user('d5333333-3333-4333-8333-333333333333', 'rls-d3@example.com', 'rider', 'D3');
select pg_temp.make_user('d5444444-4444-4444-8444-444444444444', 'rls-d4@example.com', 'rider', 'D4');
select pg_temp.make_user('d5555555-5555-4555-8555-555555555555', 'rls-d5@example.com', 'rider', 'D5');

update public.profiles
set emergency_phone = '555-0100'
where user_id = 'a1111111-1111-4111-8111-111111111111';

insert into public.saved_places (id, user_id, label, latitude, longitude) values
  ('b1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'North Park', 32.75, -117.13),
  ('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'Blair Home', 32.71, -117.16);

insert into public.saved_rides (id, user_id, pickup_label, dropoff_label, depart_at, latitude, longitude, area_id) values
  ('c1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'North Park', 'Airport', now() + interval '2 days', 32.75, -117.13, ''),
  ('c2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'Blair Home', 'Airport', now() + interval '2 days', 32.71, -117.16, '');

insert into public.payments (id, user_id, provider, brand, last4) values
  ('d1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'card', 'Visa', '4242'),
  ('d2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'card', 'Visa', '1111');

insert into public.driver_profiles (user_id, first_name) values
  ('a3333333-3333-4333-8333-333333333333', 'Sam'),
  ('a4444444-4444-4444-8444-444444444444', 'Pat');

insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents) values
  ('a3333333-3333-4333-8333-333333333333', 92000000, 30000000),
  ('a4444444-4444-4444-8444-444444444444', 10000000, 10000000);

insert into public.vehicles (driver_user_id, make, model, color, plate) values
  ('a3333333-3333-4333-8333-333333333333', 'Honda', 'Civic', 'gray', 'RLS123'),
  ('a4444444-4444-4444-8444-444444444444', 'Toyota', 'Corolla', 'white', 'NOPE999'),
  ('a5555555-5555-4555-8555-555555555555', 'Ford', 'Focus', 'blue', 'PEND111');

insert into public.driver_earnings (driver_user_id, cents, route_label) values
  ('a3333333-3333-4333-8333-333333333333', 1306, 'North Park to Ocean Beach'),
  ('a4444444-4444-4444-8444-444444444444', 200, 'Hidden');

insert into public.booked_trips (id, rider_user_id, driver_user_id, status, pickup_label, dropoff_label) values
  ('f1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 'a3333333-3333-4333-8333-333333333333', 'completed', 'North Park', 'Ocean Beach'),
  ('f2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 'a4444444-4444-4444-8444-444444444444', 'completed', 'Blair Home', 'Airport');

insert into public.receipts (
  id, rider_user_id, completed_at, pickup_label, dropoff_label, car,
  quoted_total_cents, hold_release_cents, tip_cents, driver_lines, operator_lines
) values
  ('e1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', now(), 'North Park', 'Ocean Beach', 'Honda Civic', 100, 0, 0, '[]'::jsonb, '[]'::jsonb),
  ('e2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', now(), 'Blair Home', 'Airport', 'Toyota Corolla', 100, 0, 0, '[]'::jsonb, '[]'::jsonb);

insert into public.saved_rides (user_id, pickup_label, dropoff_label, depart_at, latitude, longitude, area_id)
select
  'a1111111-1111-4111-8111-111111111111',
  'North Park',
  'Airport',
  now() + interval '1 day',
  32.75,
  -117.13,
  'rls-five'
from generate_series(1, 5);

insert into public.saved_rides (user_id, pickup_label, dropoff_label, depart_at, latitude, longitude, area_id)
values
  ('d4111111-1111-4111-8111-111111111111', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-four'),
  ('d4222222-2222-4222-8222-222222222222', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-four'),
  ('d4333333-3333-4333-8333-333333333333', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-four'),
  ('d4444444-4444-4444-8444-444444444444', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-four'),
  ('d5111111-1111-4111-8111-111111111111', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-distinct'),
  ('d5222222-2222-4222-8222-222222222222', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-distinct'),
  ('d5333333-3333-4333-8333-333333333333', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-distinct'),
  ('d5444444-4444-4444-8444-444444444444', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-distinct'),
  ('d5555555-5555-4555-8555-555555555555', 'North Park', 'Airport', now() + interval '1 day', 32.75, -117.13, 'rls-distinct');

insert into public.hotspots (area_id, rider_count, saved_ride_count) values ('rls-live', 5, 0);
insert into public.operator_rates (floor_per_mile_cents) values (37);

select hasnt_column('public', 'rider_trip_driver', 'email', 'the booked-driver view has no email');
select hasnt_column('public', 'rider_trip_driver', 'driver_user_id', 'the booked-driver view has no driver id');
select hasnt_column('public', 'operator_driver_review', 'emergency_phone', 'staff review has no emergency phone');
select hasnt_column('public', 'operator_driver_review', 'email', 'staff review has no email');
select has_column('public', 'rider_trip_driver', 'driver_photo_path', 'the booked-driver view has the driver photo');
select has_column('public', 'rider_trip_driver', 'vehicle_photo_path', 'the booked-driver view has the vehicle photo');
select has_column('public', 'driver_profiles', 'training_completed', 'training is a completion flag');
select has_column('public', 'driver_profiles', 'training_completed_on', 'training stores a completion date');
select hasnt_column('public', 'driver_profiles', 'training_certificate', 'training does not store a certificate');

-- Rider A. Own rows are visible. Someone else's rows are not.
select pg_temp.assume_user('a1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;

select is((select count(*) from public.saved_places), 1::bigint, 'a rider sees only their place');
select is((select label from public.saved_places), 'North Park', 'the visible place is their own');
select throws_ok(
  $$insert into public.saved_places (user_id, label, latitude, longitude) values ('a2222222-2222-4222-8222-222222222222', 'nope', 1, 2)$$,
  '42501'
);
select lives_ok(
  $$update public.saved_places set label = 'hacked' where id = 'b2222222-2222-4222-8222-222222222222'$$,
  'updating another rider place changes nothing'
);
select lives_ok(
  $$delete from public.saved_places where id = 'b2222222-2222-4222-8222-222222222222'$$,
  'deleting another rider place changes nothing'
);

select throws_ok(
  $$insert into public.saved_rides (user_id, pickup_label, dropoff_label, depart_at, latitude, longitude, area_id) values ('a2222222-2222-4222-8222-222222222222', 'a', 'b', now(), 1, 2, 'x')$$,
  '42501'
);
select lives_ok(
  $$update public.saved_rides set pickup_label = 'hacked' where id = 'c2222222-2222-4222-8222-222222222222'$$,
  'updating another rider reminder changes nothing'
);
select lives_ok(
  $$delete from public.saved_rides where id = 'c2222222-2222-4222-8222-222222222222'$$,
  'deleting another rider reminder changes nothing'
);

select throws_ok(
  $$insert into public.payments (user_id, provider, last4) values ('a2222222-2222-4222-8222-222222222222', 'card', '9999')$$,
  '42501'
);
select is((select count(*) from public.payments), 1::bigint, 'a rider sees only their card label');

select is((select count(*) from public.receipts), 1::bigint, 'a rider sees only their receipt');
select throws_ok(
  $$insert into public.receipts (rider_user_id, completed_at, pickup_label, dropoff_label, car, quoted_total_cents, driver_lines, operator_lines) values ('a1111111-1111-4111-8111-111111111111', now(), 'a', 'b', 'car', 0, '[]'::jsonb, '[]'::jsonb)$$,
  '42501'
);

select is((select count(*) from public.vehicles), 0::bigint, 'a rider cannot read vehicles');
select is((select count(*) from public.driver_profiles), 0::bigint, 'a rider cannot read driver profiles');
select is((select count(*) from public.driver_rates), 0::bigint, 'a rider cannot read driver rates');
select is((select count(*) from public.driver_earnings), 0::bigint, 'a rider cannot read earnings');
select throws_ok('select * from public.trip_offers', '42501');
select throws_ok('select * from public.booked_trips', '42501');
select is_empty($$select 1 from public.hotspots where area_id = 'rls-five'$$, 'a rider does not see a saved-ride hotspot');

select results_eq(
  'select first_name, plate from public.rider_trip_driver',
  $$values ('Sam'::text, 'RLS123'::text)$$,
  'a rider sees the first name and plate for their booked trip'
);

select throws_ok(
  $$update public.profiles set role = 'driver' where user_id = 'a1111111-1111-4111-8111-111111111111'$$,
  '42501'
);
select lives_ok(
  $$update public.profiles set display_name = 'Alex' where user_id = 'a1111111-1111-4111-8111-111111111111'$$,
  'a rider can rename their own profile'
);
select lives_ok(
  $$update public.profiles set display_name = 'hacked' where user_id = 'a2222222-2222-4222-8222-222222222222'$$,
  'renaming someone else changes nothing'
);

reset role;
select is((select label from public.saved_places where id = 'b2222222-2222-4222-8222-222222222222'), 'Blair Home', 'the other place is unchanged');
select is((select pickup_label from public.saved_rides where id = 'c2222222-2222-4222-8222-222222222222'), 'Blair Home', 'the other reminder is unchanged');
select is((select display_name from public.profiles where user_id = 'a2222222-2222-4222-8222-222222222222'), 'Blair', 'the other profile name is unchanged');
select is((select count(*) from public.saved_places where id = 'b2222222-2222-4222-8222-222222222222'), 1::bigint, 'the other place was not deleted');

-- Forged claims do not make a driver.
select pg_temp.assume_user(
  'a3333333-3333-4333-8333-333333333333',
  'rider',
  'aal1',
  null,
  '{}'::jsonb,
  'driver'
);
set local role authenticated;
select is(public.current_app_role(), 'rider'::public.app_role, 'a top-level app_role claim is ignored');
select is((select count(*) from public.driver_earnings), 0::bigint, 'a forged top-level driver claim sees no earnings');

reset role;
select pg_temp.assume_user(
  'a3333333-3333-4333-8333-333333333333',
  null,
  'aal1',
  null,
  '{"app_role":"driver"}'::jsonb
);
set local role authenticated;
select is(public.current_app_role(), 'rider'::public.app_role, 'user_metadata cannot grant driver');
select is((select count(*) from public.driver_earnings), 0::bigint, 'a user_metadata driver claim sees no earnings');

reset role;
select pg_temp.assume_user('a3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
select is(public.current_app_role(), 'driver'::public.app_role, 'app_metadata driver is the driver role');
select is((select count(*) from public.driver_earnings), 1::bigint, 'a driver reads their own earnings');
select is((select plate from public.vehicles), 'RLS123', 'a driver reads their own vehicle');
select lives_ok(
  $$update public.driver_profiles set photo_path = 'drivers/sam.jpg', training_completed = true, training_completed_on = '2026-12-15' where user_id = auth.uid()$$,
  'a driver can save a photo'
);
select lives_ok(
  $$update public.vehicles set photo_path = 'vehicles/civic.jpg' where driver_user_id = auth.uid()$$,
  'a driver can save a vehicle photo'
);
select lives_ok(
  $$update public.vehicles set plate = 'hacked' where driver_user_id = 'a4444444-4444-4444-8444-444444444444'$$,
  'updating another vehicle changes nothing'
);
select is_empty($$select 1 from public.hotspots where area_id = 'rls-five'$$, 'one rider with five saved rides does not light the cell');
select is_empty($$select 1 from public.hotspots where area_id = 'rls-four'$$, 'four distinct riders stay hidden');
select is((select saved_ride_count from public.hotspots where area_id = 'rls-distinct'), 5, 'five distinct riders make the saved-ride cell visible');
select is((select rider_count from public.hotspots where area_id = 'rls-live'), 5, 'a live cluster of five distinct riders stays visible');

reset role;
select is((select training_completed from public.driver_profiles where user_id = 'a3333333-3333-4333-8333-333333333333'), false, 'a driver cannot mark their own training complete');
select ok((select training_completed_on is null from public.driver_profiles where user_id = 'a3333333-3333-4333-8333-333333333333'), 'a driver cannot set the training date');
select is((select photo_path from public.driver_profiles where user_id = 'a3333333-3333-4333-8333-333333333333'), 'drivers/sam.jpg', 'a driver photo is stored');
select is((select photo_path from public.vehicles where driver_user_id = 'a3333333-3333-4333-8333-333333333333'), 'vehicles/civic.jpg', 'a vehicle photo is stored');
select is((select saved_ride_count from public.hotspots where area_id = 'rls-five'), 1, 'five reminders from one rider count as one');
select is((select saved_ride_count from public.hotspots where area_id = 'rls-four'), 4, 'four distinct riders are stored as four');

reset role;
select pg_temp.assume_user('a6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_admin');
update public.vehicles
set wav_verified = true, wheelchair_accessible = true
where driver_user_id = 'a3333333-3333-4333-8333-333333333333';

select pg_temp.assume_user('a3333333-3333-4333-8333-333333333333', 'driver');
set local role authenticated;
select throws_ok(
  $$update public.vehicles set wav_verified = true where driver_user_id = 'a3333333-3333-4333-8333-333333333333'$$,
  '42501'
);
select lives_ok(
  $$update public.vehicles set wheelchair_accessible = false where driver_user_id = 'a3333333-3333-4333-8333-333333333333'$$,
  'a driver can change the ramp claim'
);

reset role;
select is((select wav_verified from public.vehicles where driver_user_id = 'a3333333-3333-4333-8333-333333333333'), false, 'changing the claim clears verification');
select is((select plate from public.vehicles where driver_user_id = 'a4444444-4444-4444-8444-444444444444'), 'NOPE999', 'the other plate is unchanged');

select pg_temp.assume_user('a5555555-5555-4555-8555-555555555555', 'pending_driver');
set local role authenticated;
select is((select count(*) from public.vehicles), 0::bigint, 'a pending driver cannot read vehicles');

reset role;
set local role anon;
select throws_ok('select * from public.saved_places', '42501');

reset role;
select pg_temp.assume_user('a6666666-6666-4666-8666-666666666666', 'rider', 'aal1', 'operator_admin');
set local role authenticated;
select is((select count(*) from public.operator_rates), 0::bigint, 'staff at aal1 cannot read operator rates');
select is((select count(*) from public.operator_driver_review), 0::bigint, 'staff at aal1 cannot read the driver review');

reset role;
select pg_temp.assume_user('a6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_support');
set local role authenticated;
select is((select count(*) from public.operator_driver_review where plate = 'RLS123'), 1::bigint, 'support at aal2 can read the review plate');
select is((select count(*) from public.profiles where emergency_phone = '555-0100'), 0::bigint, 'support cannot read an emergency phone');
select is((select count(*) from public.saved_places), 0::bigint, 'support cannot read saved places');
select ok((select count(*) from public.receipts) >= 1, 'support at aal2 can read receipts');
select throws_ok(
  $$select public.verify_wheelchair_access('a3333333-3333-4333-8333-333333333333', true)$$,
  'P0001'
);
select throws_ok(
  $$select public.record_driver_training('a3333333-3333-4333-8333-333333333333', '2026-12-01')$$,
  'P0001'
);

reset role;
select pg_temp.assume_user('a6666666-6666-4666-8666-666666666666', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
select lives_ok(
  $$select public.verify_wheelchair_access('a3333333-3333-4333-8333-333333333333', true)$$,
  'an admin at aal2 can verify a ramp'
);
select lives_ok(
  $$select public.record_driver_training('a3333333-3333-4333-8333-333333333333', '2026-12-01')$$,
  'an admin records training completion'
);

reset role;
select is((select wav_verified from public.vehicles where driver_user_id = 'a3333333-3333-4333-8333-333333333333'), true, 'verification is stored');
select is((select training_completed from public.driver_profiles where user_id = 'a3333333-3333-4333-8333-333333333333'), true, 'training completion is stored');
select is((select training_completed_on from public.driver_profiles where user_id = 'a3333333-3333-4333-8333-333333333333'), '2026-12-01'::date, 'training date is stored');
select is((select count(*) from public.operator_audit where action = 'vehicles.verify'), 1::bigint, 'verification is audited');

select pg_temp.assume_user('a1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select is(public.apply_to_drive(), 'pending_driver'::public.app_role, 'apply to drive returns pending');

reset role;
select is(
  (select raw_app_meta_data ->> 'app_role' from auth.users where id = 'a1111111-1111-4111-8111-111111111111'),
  'pending_driver',
  'apply to drive stores the role on app metadata'
);
select is(
  (select role from public.profiles where user_id = 'a1111111-1111-4111-8111-111111111111'),
  'pending_driver'::public.app_role,
  'apply to drive mirrors the role on the profile'
);

select pg_temp.assume_user('a1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select throws_ok('select public.apply_to_drive()', 'P0001');

reset role;
select pg_temp.assume_user('a3333333-3333-4333-8333-333333333333', 'driver', 'aal2');
set local role authenticated;
select is(public.is_operator(), false, 'an aal2 driver is not an operator');
select is(public.is_operator_admin(), false, 'an aal2 driver is not an operator admin');
select throws_ok(
  $$select public.verify_wheelchair_access('a3333333-3333-4333-8333-333333333333', true)$$,
  'P0001',
  'operator change refused',
  'an aal2 driver cannot verify a ramp'
);
select throws_ok(
  $$select public.record_driver_training('a3333333-3333-4333-8333-333333333333', '2026-12-01')$$,
  'P0001',
  'operator change refused',
  'an aal2 driver cannot record training'
);

reset role;
select pg_temp.assume_user('a2222222-2222-4222-8222-222222222222', 'rider', 'aal2');
set local role authenticated;
select is(public.is_operator(), false, 'an aal2 rider is not an operator');
select is(public.is_operator_admin(), false, 'an aal2 rider is not an operator admin');
select throws_ok(
  $$select public.verify_wheelchair_access('a3333333-3333-4333-8333-333333333333', true)$$,
  'P0001',
  'operator change refused',
  'an aal2 rider cannot verify a ramp'
);
select throws_ok(
  $$select public.record_driver_training('a3333333-3333-4333-8333-333333333333', '2026-12-01')$$,
  'P0001',
  'operator change refused',
  'an aal2 rider cannot record training'
);

reset role;
select pg_temp.assume_user('a1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select results_eq(
  'select driver_photo_path, vehicle_photo_path, first_name, make, model, plate from public.rider_trip_driver',
  $$values ('drivers/sam.jpg'::text, 'vehicles/civic.jpg'::text, 'Sam'::text, 'Honda'::text, 'Civic'::text, 'RLS123'::text)$$,
  'a matched rider sees the name, the car, the plate, and both photos'
);

select * from finish();
rollback;
