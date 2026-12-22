-- Row security for self-driving fleet tables. This file rolls back.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(37);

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

insert into public.fleet_dispatch_agreements (fleet_id, file_ref, signed_on, fleet_party, operator_party)
values (
  'c1111111-1111-4111-8111-111111111111',
  'agreements/northline/dispatch.pdf',
  '2026-01-15',
  'Northline',
  'City operator'
);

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
select is_empty($$select 1 from public.fleet_dispatch_agreements$$, 'a rider cannot read a dispatch agreement');
select throws_ok(
  $$insert into public.fleet_dispatch_agreements (fleet_id, file_ref, signed_on, fleet_party, operator_party)
    values ('c1111111-1111-4111-8111-111111111111', 'agreements/rider/dispatch.pdf', '2026-01-15', 'Northline', 'City operator')$$,
  '42501',
  null,
  'a rider cannot store a dispatch agreement'
);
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
select throws_ok(
  $$update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222'$$,
  'P0001',
  'a signed dispatch agreement is required before approval',
  'approval without a dispatch agreement is refused'
);
select throws_ok(
  $$insert into public.fleet_dispatch_agreements (fleet_id, file_ref, signed_on, fleet_party, operator_party)
    values ('c2222222-2222-4222-8222-222222222222', 'data:application/pdf;base64,AAAA', '2026-01-15', 'Bare', 'City operator')$$,
  '23514',
  null,
  'the agreement file is stored as a reference'
);
select throws_ok(
  $$insert into public.fleet_dispatch_agreements (fleet_id, file_ref, signed_on, fleet_party, operator_party)
    values ('c2222222-2222-4222-8222-222222222222', 'agreements/bare/dispatch.pdf', '2099-01-01', 'Bare', 'City operator')$$,
  '22023',
  'a signed date cannot be in the future',
  'a future signed date is refused'
);
insert into public.fleet_dispatch_agreements (fleet_id, file_ref, signed_on, fleet_party, operator_party)
values (
  'c2222222-2222-4222-8222-222222222222',
  'agreements/bare/dispatch.pdf',
  '2026-01-15',
  'Bare',
  'City operator'
);
select is(
  (select file_ref || '|' || signed_on::text || '|' || fleet_party || '|' || operator_party
   from public.fleet_dispatch_agreements
   where fleet_id = 'c2222222-2222-4222-8222-222222222222'),
  'agreements/bare/dispatch.pdf|2026-01-15|Bare|City operator',
  'the agreement stores the file reference, signed date, and parties'
);
select pg_temp.assume_user('b3333333-3333-4333-8333-333333333333', 'rider', 'aal2', 'operator_admin');
set local role authenticated;
update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222';
select is(
  (select status from public.fleets where id = 'c2222222-2222-4222-8222-222222222222'),
  'approved',
  'an admin can approve a fleet that has insurance and a signed dispatch agreement'
);
delete from public.fleet_insurance where fleet_id = 'c2222222-2222-4222-8222-222222222222';
select is(
  (select status from public.fleets where id = 'c2222222-2222-4222-8222-222222222222'),
  'paused',
  'deleting insurance pauses an approved fleet'
);
insert into public.fleet_insurance (fleet_id, policy_number, expires_on)
values ('c2222222-2222-4222-8222-222222222222', 'POL-200', '2027-12-31');
update public.fleets set status = 'approved' where id = 'c2222222-2222-4222-8222-222222222222';
delete from public.fleet_dispatch_agreements where fleet_id = 'c2222222-2222-4222-8222-222222222222';
select is(
  (select status from public.fleets where id = 'c2222222-2222-4222-8222-222222222222'),
  'paused',
  'deleting the dispatch agreement pauses an approved fleet'
);

reset role;
select lives_ok(
  $$insert into public.fleet_permits (fleet_id, label, permit_id, expires_on, expiry_source)
    values ('c1111111-1111-4111-8111-111111111111', 'DMV review', 'OL-321A', (current_date + interval '1 year')::date, 'review')$$,
  'a review date one year out is stored'
);
select throws_ok(
  $$insert into public.fleet_permits (fleet_id, label, permit_id, expires_on, expiry_source)
    values ('c1111111-1111-4111-8111-111111111111', 'DMV review late', 'OL-321B', (current_date + interval '1 year' + interval '1 day')::date, 'review')$$,
  '22023',
  'a review date can be at most 1 year out',
  'a review date more than 1 year out is refused'
);
update public.fleets
set tcp_number = 'PSG001234', webhook_secret_name = 'fleet/northline/webhook/1'
where id = 'c1111111-1111-4111-8111-111111111111';
select is(
  (select tcp_number from public.fleets where id = 'c1111111-1111-4111-8111-111111111111'),
  'PSG001234',
  'the TCP number is stored'
);
select is(
  (select webhook_secret_name from public.fleets where id = 'c1111111-1111-4111-8111-111111111111'),
  'fleet/northline/webhook/1',
  'the fleet row stores the vault name'
);
select throws_ok(
  $$insert into public.fleet_webhook_secrets (fleet_id, secret_name)
    values ('c1111111-1111-4111-8111-111111111111', 'whsec_raw_secret')$$,
  '23514',
  null,
  'a webhook secret value cannot be stored as the name'
);
insert into public.fleet_webhook_secrets (fleet_id, secret_name)
values ('c1111111-1111-4111-8111-111111111111', 'fleet/northline/webhook/1');

select pg_temp.assume_user('b1111111-1111-4111-8111-111111111111', 'rider');
set local role authenticated;
select is_empty(
  $$select 1 from public.fleet_webhook_secrets$$,
  'a rider cannot read webhook secret names'
);
select lives_ok(
  $$insert into public.rider_driverless_consent (rider_id, agreed_at)
    values ('b1111111-1111-4111-8111-111111111111', '2026-12-15 12:00+00')$$,
  'a rider can store the time they agreed'
);
select throws_ok(
  $$insert into public.rider_driverless_consent (rider_id, agreed_at)
    values ('b2222222-2222-4222-8222-222222222222', '2026-12-15 12:00+00')$$,
  '42501',
  null,
  'a rider cannot store consent for someone else'
);
select throws_ok(
  $$insert into public.fleet_ratings (fleet_id, trip_id, stars, automatic)
    values ('c1111111-1111-4111-8111-111111111111', 'trip-cancel', 1, true)$$,
  '42501',
  null,
  'a rider cannot write an automatic cancel rating'
);
select throws_ok(
  $$select public.fleet_webhook_secret('fleet/northline/webhook/1')$$,
  '42501',
  null,
  'a rider cannot read a webhook secret'
);

reset role;
select pg_temp.assume_user('b2222222-2222-4222-8222-222222222222', 'rider');
set local role authenticated;
select is_empty(
  $$select 1 from public.rider_driverless_consent$$,
  'another rider cannot read the consent timestamp'
);

select * from finish();
rollback;
