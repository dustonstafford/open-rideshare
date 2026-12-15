-- Row security for self-driving fleet tables. This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(18);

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
      'role', 'authenticated',
      'aal', aal,
      'app_metadata', jsonb_strip_nulls(jsonb_build_object('app_role', app_role, 'operator_role', operator_role))
    )::text,
    true
  );
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end;
$$;

select pg_temp.make_user('b1111111-1111-4111-8111-111111111111', 'fleet-rider@example.com', 'rider', 'Rae');
select pg_temp.make_user('b2222222-2222-4222-8222-222222222222', 'fleet-other@example.com', 'rider', 'Other');
select pg_temp.make_user('b3333333-3333-4333-8333-333333333333', 'fleet-admin@example.com', 'rider', 'Admin');
select pg_temp.make_user('b4444444-4444-4444-8444-444444444444', 'fleet-support@example.com', 'rider', 'Support');

insert into public.fleets (id, name, status)
values ('c1111111-1111-4111-8111-111111111111', 'Northline', 'pending');

insert into public.fleet_insurance (fleet_id, policy_number, expires_on)
values ('c1111111-1111-4111-8111-111111111111', 'POL-100', '2027-12-31');

update public.fleets set status = 'approved' where id = 'c1111111-1111-4111-8111-111111111111';

insert into public.fleets (id, name, status)
values ('c2222222-2222-4222-8222-222222222222', 'Bare', 'pending');

select throws_ok(
  $$update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222'$$,
  'P0001',
  'fleet insurance is required before approval',
  'approval without insurance is refused'
);

insert into public.fleet_car_assignments (car_key, fleet_id, vehicle_id, operator_id, ride_id)
values ('fleet-a:veh-1', 'c1111111-1111-4111-8111-111111111111', 'veh-1', 'east', 'ride-1');

select throws_ok(
  $$insert into public.fleet_car_assignments (car_key, fleet_id, vehicle_id, operator_id, ride_id)
    values ('fleet-a:veh-1', 'c1111111-1111-4111-8111-111111111111', 'veh-1', 'west', 'ride-2')$$,
  '23505',
  null,
  'one database cannot book the same car twice'
);

select is(
  public.fleet_incident_overdue('2026-12-13 08:00+00', '2026-12-14 12:00+00', '2026-12-15 12:00+00'),
  true,
  'a report after 24 hours is overdue'
);
select is(
  public.fleet_incident_overdue('2026-12-14 18:00+00', '2026-12-15 18:00+00', '2026-12-15 18:00+00'),
  false,
  'a report at exactly 24 hours is on time'
);

set local role anon;
select throws_ok(
  $$select * from public.fleets$$,
  '42501',
  null,
  'anon cannot read fleets'
);

reset role;
select pg_temp.assume_user('b1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select is_empty($$select 1 from public.fleets$$, 'a rider cannot read fleets');
select is_empty($$select 1 from public.fleet_insurance$$, 'a rider cannot read insurance');
select is_empty($$select 1 from public.fleet_incidents$$, 'a rider cannot read incidents');
select is_empty($$select 1 from public.fleet_car_assignments$$, 'a rider cannot read assignments');
select lives_ok(
  $$insert into public.fleet_ratings (fleet_id, trip_id, rider_id, stars, note)
    values ('c1111111-1111-4111-8111-111111111111', 'trip-1', 'b1111111-1111-4111-8111-111111111111', 5, 'Smooth')$$,
  'a rider can rate a fleet on their own row'
);
select throws_ok(
  $$insert into public.fleet_ratings (fleet_id, trip_id, rider_id, stars)
    values ('c1111111-1111-4111-8111-111111111111', 'trip-2', 'b2222222-2222-4222-8222-222222222222', 1)$$,
  '42501',
  null,
  'a rider cannot rate as someone else'
);
select lives_ok(
  $$insert into public.fleet_complaints (fleet_id, rider_id, trip_id, body, owner)
    values ('c1111111-1111-4111-8111-111111111111', 'b1111111-1111-4111-8111-111111111111', 'trip-1', 'The car stopped.', 'fleet')$$,
  'a complaint starts with the fleet'
);
select throws_ok(
  $$insert into public.fleet_complaints (fleet_id, rider_id, body, owner)
    values ('c1111111-1111-4111-8111-111111111111', 'b1111111-1111-4111-8111-111111111111', 'Take it now.', 'operator')$$,
  '42501',
  null,
  'a rider cannot assign a complaint to the operator'
);

reset role;
select pg_temp.assume_user('b3333333-3333-4333-8333-333333333333', 'rider', 'aal1', 'operator_admin');
set local role authenticated;
select is_empty($$select 1 from public.fleets$$, 'aal1 cannot read fleets');

reset role;
select pg_temp.assume_user('b4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_support');
set local role authenticated;
select is((select count(*) from public.fleets), 2::bigint, 'support can review fleets');
select is(
  (select count(*) from public.fleets where id = 'c2222222-2222-4222-8222-222222222222' and status = 'approved'),
  0::bigint,
  'support does not approve a fleet'
);
update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222';
select is(
  (select status from public.fleets where id = 'c2222222-2222-4222-8222-222222222222'),
  'pending',
  'a support update changes no status'
);

reset role;
insert into public.fleet_insurance (fleet_id, policy_number, expires_on)
values ('c2222222-2222-4222-8222-222222222222', 'POL-200', '2027-12-31');
select pg_temp.assume_user('b3333333-3333-4333-8333-333333333333', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222';
select is(
  (select status from public.fleets where id = 'c2222222-2222-4222-8222-222222222222'),
  'approved',
  'an admin can approve a fleet that has insurance'
);

select * from finish();
rollback;
