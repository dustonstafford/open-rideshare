-- Row security for the public operator directory, fee disclosure, and driver busy lock.
-- This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(21);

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
  operator_role text default null
) returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', uid::text,
      'role', case when uid is null then 'anon' else 'authenticated' end,
      'aal', aal,
      'app_metadata', jsonb_strip_nulls(jsonb_build_object('app_role', app_role, 'operator_role', operator_role))
    )::text,
    true
  );
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('request.jwt.claim.role', case when uid is null then 'anon' else 'authenticated' end, true);
end;
$$;

create function pg_temp.assume_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  perform set_config('role', 'anon', true);
end;
$$;

select pg_temp.make_user('d1111111-1111-4111-8111-111111111111', 'comp-rider@example.com', 'rider', 'Rae');
select pg_temp.make_user('d2222222-2222-4222-8222-222222222222', 'comp-driver@example.com', 'driver', 'Sam');
select pg_temp.make_user('d3333333-3333-4333-8333-333333333333', 'comp-other@example.com', 'driver', 'Ada');
select pg_temp.make_user('d4444444-4444-4444-8444-444444444444', 'comp-admin@example.com', 'rider', 'Admin');

update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"operator_role":"operator_admin"}'::jsonb
where id = 'd4444444-4444-4444-8444-444444444444';

set local role anon;
select pg_temp.assume_anon();

select is(
  (select directory_fee_cents from public.operator_public_profile where operator_id = 'open-rideshare'),
  0,
  'anon can read the public profile and the directory fee is 0'
);

select is(
  (select human_trip_fee_cents from public.operator_fee_disclosure where operator_id = 'open-rideshare'),
  86,
  'anon can read the published operator fee in cents'
);

select is(
  (select count(*)::integer from public.public_operator_directory),
  1,
  'anon can read the public directory view'
);

select throws_ok(
  $$insert into public.operator_public_profile (
      operator_id, name, region, service_area_name, south, west, north, east,
      quote_url, app_url, handoff_url, signing_public_key
    ) values (
      'sneaky', 'Sneaky', 'none', 'Nowhere', 0, 0, 1, 1,
      'https://example.com/q', 'https://example.com/', 'https://example.com/', 'abc'
    )$$,
  '42501',
  null,
  'anon cannot insert a public profile'
);

set local role authenticated;
select pg_temp.assume_user('d1111111-1111-4111-8111-111111111111', 'rider');

select lives_ok(
  $$update public.operator_fee_disclosure set human_trip_fee_cents = 1 where operator_id = 'open-rideshare'$$,
  'a rider update of the published fee matches no policy row'
);
select is(
  (select human_trip_fee_cents from public.operator_fee_disclosure where operator_id = 'open-rideshare'),
  86,
  'a rider cannot change the published fee'
);

select is_empty(
  $$select * from public.driver_busy_locks$$,
  'a rider cannot read driver busy locks'
);

select pg_temp.assume_user('d2222222-2222-4222-8222-222222222222', 'driver');

select lives_ok(
  $$insert into public.driver_operator_presence (driver_user_id, identity_key, online)
    values ('d2222222-2222-4222-8222-222222222222', 'license-sam', true)$$,
  'a driver can mark their own presence'
);

select ok(
  public.hold_driver_busy('license-sam', 'open-rideshare', 'ride-1'),
  'a driver can hold the busy lock'
);

select is(
  public.hold_driver_busy('license-sam', 'harbor-coop', 'ride-2'),
  false,
  'the same identity cannot be booked on a second operator'
);

select pg_temp.assume_user('d3333333-3333-4333-8333-333333333333', 'driver');

select is_empty(
  $$select * from public.driver_busy_locks$$,
  'another driver cannot read someone else''s busy lock'
);

select throws_ok(
  $$select public.hold_driver_busy('license-sam', 'mesa-local', 'ride-3')$$,
  '42501',
  null,
  'another driver cannot take a held identity key'
);

select lives_ok(
  $$insert into public.driver_operator_presence (driver_user_id, identity_key, online)
    values ('d3333333-3333-4333-8333-333333333333', 'license-ada', true)$$,
  'the other driver can mark their own presence'
);

select throws_ok(
  $$select public.hold_driver_busy('license-sam', 'mesa-local', 'ride-3')$$,
  '42501',
  null,
  'a driver cannot hold an identity key that is not theirs'
);

select pg_temp.assume_user('d2222222-2222-4222-8222-222222222222', 'driver');
select lives_ok(
  $$select public.release_driver_busy('license-sam', 'harbor-coop', 'ride-2')$$,
  'a mismatched operator cannot release the hold'
);
select is(
  (select count(*)::integer from public.driver_busy_locks where identity_key = 'license-sam'),
  1,
  'the hold stays after a mismatched release'
);

select lives_ok(
  $$select public.release_driver_busy('license-sam', 'open-rideshare', 'ride-1')$$,
  'the holding driver can release the lock'
);

select pg_temp.assume_user('d4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_admin');

select lives_ok(
  $$update public.operator_fee_disclosure set human_trip_fee_cents = 90 where operator_id = 'open-rideshare'$$,
  'an operator admin at aal2 can change the published fee'
);

select throws_ok(
  $$update public.operator_public_profile set directory_fee_cents = 25 where operator_id = 'open-rideshare'$$,
  '23514',
  null,
  'the directory fee cannot be set above 0'
);

select pg_temp.assume_user('d4444444-4444-4444-8444-444444444444', 'rider', 'aal1', 'operator_admin');

select lives_ok(
  $$update public.operator_fee_disclosure set human_trip_fee_cents = 10 where operator_id = 'open-rideshare'$$,
  'an aal1 admin update matches no policy row'
);
select is(
  (select human_trip_fee_cents from public.operator_fee_disclosure where operator_id = 'open-rideshare'),
  90,
  'an operator admin at aal1 cannot change the fee'
);

select * from finish();
rollback;
