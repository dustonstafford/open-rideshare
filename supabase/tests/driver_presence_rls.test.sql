-- Latest-point driver presence. One row per driver. This file rolls back.
-- A driver writes only their own row. Operators at aal2 can read others.
-- Matching reads through a service-role function. Stale rows expire.

begin;

create extension if not exists pgtap with schema extensions;

grant usage on schema extensions to anon, authenticated;
grant execute on all functions in schema extensions to anon, authenticated;
set search_path to public, extensions, pg_temp;

select plan(27);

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

select pg_temp.make_user('e1111111-1111-4111-8111-111111111111', 'presence-driver@example.com', 'driver', 'Sam');
select pg_temp.make_user('e2222222-2222-4222-8222-222222222222', 'presence-other@example.com', 'driver', 'Pat');
select pg_temp.make_user('e3333333-3333-4333-8333-333333333333', 'presence-rider@example.com', 'rider', 'Alex');
select pg_temp.make_user('e4444444-4444-4444-8444-444444444444', 'presence-staff@example.com', 'rider', 'Staff');

update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"operator_role":"operator_support"}'::jsonb
where id = 'e4444444-4444-4444-8444-444444444444';

set local role anon;
select pg_temp.assume_anon();

select throws_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e1111111-1111-4111-8111-111111111111', 32.7, -117.1)$$,
  '42501',
  null,
  'anon cannot write a driver presence row'
);

select throws_ok(
  $$select driver_user_id from public.driver_presence$$,
  '42501',
  null,
  'anon cannot read driver presence'
);

set local role authenticated;
select pg_temp.assume_user('e1111111-1111-4111-8111-111111111111', 'driver');

select lives_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e1111111-1111-4111-8111-111111111111', 32.71, -117.16)$$,
  'a driver can insert their own presence row'
);

select lives_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e1111111-1111-4111-8111-111111111111', 32.72, -117.15)
    on conflict (driver_user_id) do update
      set latitude = excluded.latitude, longitude = excluded.longitude$$,
  'a later point overwrites the same driver row'
);

select is(
  (select count(*)::integer from public.driver_presence where driver_user_id = 'e1111111-1111-4111-8111-111111111111'),
  1,
  'presence keeps one row per driver'
);

select is(
  (select latitude from public.driver_presence where driver_user_id = 'e1111111-1111-4111-8111-111111111111'),
  32.72::double precision,
  'the stored point is the latest upload'
);

select throws_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e2222222-2222-4222-8222-222222222222', 32.7, -117.1)$$,
  '42501',
  null,
  'a driver cannot write another driver presence row'
);

select pg_temp.assume_user('e2222222-2222-4222-8222-222222222222', 'driver');

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'another driver cannot read someone else presence'
);

select pg_temp.assume_user('e3333333-3333-4333-8333-333333333333', 'rider');

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'a rider cannot read driver presence'
);

select throws_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e3333333-3333-4333-8333-333333333333', 32.7, -117.1)$$,
  '42501',
  null,
  'a rider cannot write driver presence'
);

select pg_temp.assume_user('e4444444-4444-4444-8444-444444444444', 'rider', 'aal1', 'operator_support');

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'an operator at aal1 cannot read driver presence'
);

select pg_temp.assume_user('e4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_support');

select is(
  (select count(*)::integer from public.driver_presence),
  1,
  'an operator at aal2 can read current driver presence'
);

reset role;
alter table public.driver_presence disable trigger driver_presence_touch;
update public.driver_presence
set updated_at = now() - interval '3 minutes'
where driver_user_id = 'e1111111-1111-4111-8111-111111111111';
alter table public.driver_presence enable trigger driver_presence_touch;
set local role authenticated;
select pg_temp.assume_user('e4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_support');

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'an operator cannot read a stale driver presence row'
);

select pg_temp.assume_user('e1111111-1111-4111-8111-111111111111', 'driver');

select lives_ok(
  $$insert into public.driver_presence (driver_user_id, latitude, longitude)
    values ('e1111111-1111-4111-8111-111111111111', 32.74, -117.13)
    on conflict (driver_user_id) do update
      set latitude = excluded.latitude, longitude = excluded.longitude$$,
  'upserting a stale presence row succeeds'
);

select is(
  (select latitude from public.driver_presence where driver_user_id = 'e1111111-1111-4111-8111-111111111111'),
  32.74::double precision,
  'the stale row is overwritten with the new point'
);

select pg_temp.assume_user('e4444444-4444-4444-8444-444444444444', 'rider', 'aal2', 'operator_support');

select lives_ok(
  $$update public.driver_presence set latitude = 0 where driver_user_id = 'e1111111-1111-4111-8111-111111111111'$$,
  'an operator update of a driver presence row matches no write policy'
);
select is(
  (select latitude from public.driver_presence where driver_user_id = 'e1111111-1111-4111-8111-111111111111'),
  32.74::double precision,
  'an operator cannot rewrite a driver presence row'
);

select pg_temp.assume_user('e1111111-1111-4111-8111-111111111111', 'driver');

select throws_ok(
  $$select * from public.matching_online_driver_presence()$$,
  '42501',
  null,
  'a driver cannot call the matching presence function'
);

select lives_ok(
  $$delete from public.driver_presence where driver_user_id = 'e1111111-1111-4111-8111-111111111111'$$,
  'a driver can delete their own row when going offline'
);

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'going offline removes the presence row'
);

reset role;

insert into public.driver_presence (driver_user_id, latitude, longitude, updated_at)
values ('e1111111-1111-4111-8111-111111111111', 32.7, -117.1, now());

alter table public.driver_presence disable trigger driver_presence_touch;
update public.driver_presence
set updated_at = now() - interval '3 minutes'
where driver_user_id = 'e1111111-1111-4111-8111-111111111111';
alter table public.driver_presence enable trigger driver_presence_touch;

select is(
  public.expire_stale_driver_presence(),
  1,
  'a stale presence row expires'
);

select is(
  (select count(*)::integer from public.driver_presence),
  0,
  'expired presence leaves no history row'
);

insert into public.driver_presence (driver_user_id, latitude, longitude)
values ('e2222222-2222-4222-8222-222222222222', 32.73, -117.14);

set local role service_role;
select pg_temp.assume_user('e2222222-2222-4222-8222-222222222222', 'driver');

select is(
  (select count(*)::integer from public.matching_online_driver_presence()),
  1,
  'authorized matching can read current online driver points'
);

reset role;

select is(
  has_table_privilege('authenticated', 'public.driver_presence', 'TRUNCATE'),
  false,
  'authenticated cannot truncate driver presence'
);

select is(
  has_table_privilege('authenticated', 'public.driver_presence', 'TRIGGER'),
  false,
  'authenticated cannot create a trigger on driver presence'
);

select is(
  has_table_privilege('authenticated', 'public.driver_presence', 'REFERENCES'),
  false,
  'authenticated cannot reference driver presence'
);

select is(
  has_function_privilege('authenticated', 'public.touch_driver_presence()', 'EXECUTE'),
  false,
  'authenticated cannot execute the presence touch trigger'
);

select * from finish();
rollback;
