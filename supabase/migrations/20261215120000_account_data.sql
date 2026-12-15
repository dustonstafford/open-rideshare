-- Phase 1 account data.
-- Roles are read from the JWT app_metadata.app_role claim only.
-- user_metadata is ignored. profiles.role is a mirror the client cannot write.
-- A rider reads another person only through rider_trip_driver, and only for a
-- trip they booked: first name, car, color, and plate. Not email, not a phone.
-- Saved rides are reminders and a count. They are not bookings and not fares.
-- Money columns are integer cents, except published rates, which are the
-- engine's integer microcents (1 cent = 1_000_000 microcents).

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
as $$
  select case auth.jwt() -> 'app_metadata' ->> 'app_role'
    when 'pending_driver' then 'pending_driver'::public.app_role
    when 'driver' then 'driver'::public.app_role
    when 'rider' then 'rider'::public.app_role
    else 'rider'::public.app_role
  end;
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

alter table public.profiles
  add column display_name text not null default '',
  add column emergency_name text not null default '',
  add column emergency_phone text not null default '',
  add column updated_at timestamptz not null default now();

alter table public.saved_places
  add column subtitle text not null default '',
  add column latitude double precision not null default 0,
  add column longitude double precision not null default 0,
  add column created_at timestamptz not null default now();

alter table public.saved_places
  alter column latitude drop default,
  alter column longitude drop default;

alter table public.saved_rides
  add column latitude double precision not null default 0,
  add column longitude double precision not null default 0,
  add column area_id text not null default '',
  add column created_at timestamptz not null default now();

alter table public.saved_rides
  alter column latitude drop default,
  alter column longitude drop default,
  alter column area_id drop default;

alter table public.payments
  add column brand text not null default '',
  add column last4 text not null default '',
  add column created_at timestamptz not null default now();

alter table public.payments
  add constraint payments_last4_len check (last4 = '' or char_length(last4) = 4);

alter table public.driver_earnings
  add column occurred_at timestamptz not null default now(),
  add column route_label text not null default '';

alter table public.vehicles
  add column make text not null default '',
  add column model text not null default '',
  add column color text not null default '',
  add column model_year integer,
  add column plate text not null default '';

create table public.driver_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null,
  accepts_pets boolean not null default false,
  pet_fee_cents integer not null default 0 check (pet_fee_cents >= 0),
  pet_cleaning_cap_cents integer check (pet_cleaning_cap_cents is null or pet_cleaning_cap_cents >= 0),
  updated_at timestamptz not null default now()
);

create table public.driver_rates (
  user_id uuid primary key references auth.users (id) on delete cascade,
  per_mile_microcents bigint not null check (per_mile_microcents >= 0),
  per_minute_microcents bigint not null check (per_minute_microcents >= 0),
  minimum_fare_cents integer check (minimum_fare_cents is null or minimum_fare_cents >= 0),
  updated_at timestamptz not null default now()
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  rider_user_id uuid not null references auth.users (id) on delete cascade,
  completed_at timestamptz not null,
  pickup_label text not null,
  dropoff_label text not null,
  car text not null,
  quoted_total_cents integer not null check (quoted_total_cents >= 0),
  hold_release_cents integer not null default 0 check (hold_release_cents >= 0),
  tip_cents integer not null default 0 check (tip_cents >= 0),
  driver_lines jsonb not null,
  operator_lines jsonb not null,
  constraint receipts_hold_within_quote check (hold_release_cents <= quoted_total_cents)
);

-- A booked trip is the only reason a rider may see a driver's car and plate.
-- Live matching does not write this table yet. Seed and later server jobs do.
create table public.booked_trips (
  id uuid primary key default gen_random_uuid(),
  rider_user_id uuid not null references auth.users (id) on delete cascade,
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('booked', 'completed', 'cancelled')),
  pickup_label text not null,
  dropoff_label text not null
);

alter table public.driver_profiles enable row level security;
alter table public.driver_rates enable row level security;
alter table public.receipts enable row level security;
alter table public.booked_trips enable row level security;

create index saved_places_user_idx on public.saved_places (user_id);
create index saved_rides_user_idx on public.saved_rides (user_id);
create index saved_rides_area_idx on public.saved_rides (area_id);
create index receipts_rider_idx on public.receipts (rider_user_id);

-- Own profile fields. The role column is not in this grant.
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy saved_places_insert_own on public.saved_places
  for insert to authenticated
  with check (user_id = auth.uid());

create policy saved_places_update_own on public.saved_places
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy saved_places_delete_own on public.saved_places
  for delete to authenticated
  using (user_id = auth.uid());

create policy saved_rides_insert_own on public.saved_rides
  for insert to authenticated
  with check (user_id = auth.uid());

create policy saved_rides_update_own on public.saved_rides
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy saved_rides_delete_own on public.saved_rides
  for delete to authenticated
  using (user_id = auth.uid());

create policy payments_insert_own on public.payments
  for insert to authenticated
  with check (user_id = auth.uid());

create policy payments_update_own on public.payments
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy payments_delete_own on public.payments
  for delete to authenticated
  using (user_id = auth.uid());

create policy receipts_own on public.receipts
  for select to authenticated
  using (rider_user_id = auth.uid());

create policy receipts_operator_read on public.receipts
  for select to authenticated
  using (public.is_operator());

create policy driver_profiles_own on public.driver_profiles
  for select to authenticated
  using (user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_profiles_insert_own on public.driver_profiles
  for insert to authenticated
  with check (user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_profiles_update_own on public.driver_profiles
  for update to authenticated
  using (user_id = auth.uid() and public.current_app_role() = 'driver')
  with check (user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_rates_own on public.driver_rates
  for select to authenticated
  using (user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_rates_insert_own on public.driver_rates
  for insert to authenticated
  with check (user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_rates_update_own on public.driver_rates
  for update to authenticated
  using (user_id = auth.uid() and public.current_app_role() = 'driver')
  with check (user_id = auth.uid() and public.current_app_role() = 'driver');

-- Staff read a review row. They do not get the emergency phone or saved places.
create policy driver_profiles_operator_read on public.driver_profiles
  for select to authenticated
  using (public.is_operator());

create policy driver_rates_operator_read on public.driver_rates
  for select to authenticated
  using (public.is_operator());

create policy vehicles_operator_read on public.vehicles
  for select to authenticated
  using (public.is_operator());

-- Both counts are distinct riders, and the threshold for each stays 5.
-- rider_count is distinct riders with a live request. It is not a count of request rows.
-- saved_ride_count is distinct riders with a future saved ride. Five reminders
-- from one person stay hidden. The hotspot row has no rider id.
drop policy hotspots_aggregated on public.hotspots;
create policy hotspots_aggregated on public.hotspots
  for select to authenticated
  using (
    public.current_app_role() = 'driver'
    and (rider_count >= 5 or saved_ride_count >= 5)
  );

comment on column public.hotspots.rider_count is
  'Distinct riders with a live request in this area. The visibility threshold is 5. This is not a count of request rows.';
comment on column public.hotspots.saved_ride_count is
  'Distinct riders with a future saved ride in this area. The visibility threshold is 5.';

revoke all on public.driver_profiles from anon, authenticated;
revoke all on public.driver_rates from anon, authenticated;
revoke all on public.receipts from anon, authenticated;
revoke all on public.booked_trips from anon, authenticated;

-- Default privileges grant every command to authenticated. Truncate ignores
-- row security, and a table-level update grant would let a rider write
-- profiles.role. Leave only the commands each table allows.
revoke all on public.saved_places from anon, authenticated;
revoke all on public.saved_rides from anon, authenticated;
revoke all on public.payments from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
revoke all on public.vehicles from anon, authenticated;
revoke all on public.driver_earnings from anon, authenticated;
revoke all on public.hotspots from anon, authenticated;
revoke all on public.rider_history from anon, authenticated;
revoke all on public.driver_offers from anon, authenticated;

grant select, insert, update, delete on public.saved_places to authenticated;
grant select, insert, update, delete on public.saved_rides to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select on public.receipts to authenticated;
grant select, insert, update on public.driver_profiles to authenticated;
grant select, insert, update on public.driver_rates to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, emergency_name, emergency_phone, updated_at) on public.profiles to authenticated;
grant select, insert on public.vehicles to authenticated;
grant update (
  wheelchair_accessible,
  carries_folding_wheelchair,
  make,
  model,
  color,
  model_year,
  plate
) on public.vehicles to authenticated;
grant select on public.driver_earnings to authenticated;
grant select on public.hotspots to authenticated;
grant select on public.rider_history to authenticated;
grant select on public.driver_offers to authenticated;

-- A driver cannot set wav_verified. Turning the claim on or off clears it
-- unless an admin at aal2 is the one writing the row.
create or replace function public.guard_vehicle_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_operator_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.wav_verified := false;
    return new;
  end if;
  if new.wheelchair_accessible is distinct from old.wheelchair_accessible then
    new.wav_verified := false;
  else
    new.wav_verified := old.wav_verified;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_vehicle_verification() from public, anon, authenticated;

create trigger vehicles_guard_verification
  before insert or update on public.vehicles
  for each row execute function public.guard_vehicle_verification();

create or replace function public.recount_hotspot(area text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if area is null or area = '' then
    return;
  end if;
  insert into public.hotspots (area_id, rider_count, saved_ride_count)
  values (
    area,
    0,
    (
      select count(distinct user_id)::integer
      from public.saved_rides
      where area_id = area and depart_at > now()
    )
  )
  on conflict (area_id) do update
  set saved_ride_count = excluded.saved_ride_count;
end;
$$;

revoke all on function public.recount_hotspot(text) from public, anon, authenticated;

create or replace function public.refresh_saved_hotspot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' or tg_op = 'DELETE' then
    perform public.recount_hotspot(old.area_id);
  end if;
  if tg_op = 'INSERT' or tg_op = 'UPDATE' then
    perform public.recount_hotspot(new.area_id);
  end if;
  return coalesce(new, old);
end;
$$;

revoke all on function public.refresh_saved_hotspot() from public, anon, authenticated;

create trigger saved_rides_hotspot
  after insert or update or delete on public.saved_rides
  for each row execute function public.refresh_saved_hotspot();

-- Ignore a role stuffed into user_metadata. A preset claim is kept for seed
-- and for the service role. Everyone else starts as a rider.
create or replace function public.stamp_app_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed text := coalesce(new.raw_app_meta_data ->> 'app_role', '');
begin
  if claimed not in ('rider', 'pending_driver', 'driver') then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('app_role', 'rider');
  end if;
  return new;
end;
$$;

revoke all on function public.stamp_app_role() from public, anon, authenticated;

create trigger stamp_app_role
  before insert on auth.users
  for each row execute function public.stamp_app_role();

create or replace function public.create_profile_for_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_role public.app_role := case new.raw_app_meta_data ->> 'app_role'
    when 'pending_driver' then 'pending_driver'::public.app_role
    when 'driver' then 'driver'::public.app_role
    else 'rider'::public.app_role
  end;
  display text := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Rider'
  );
begin
  insert into public.profiles (user_id, role, display_name)
  values (new.id, next_role, display)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_profile_for_user() from public, anon, authenticated;

create trigger create_profile_for_user
  after insert on auth.users
  for each row execute function public.create_profile_for_user();

-- A rider asks to drive. This cannot grant driver, and it cannot be aimed at
-- someone else's account.
create or replace function public.apply_to_drive()
returns public.app_role
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sign in required';
  end if;
  if public.current_app_role() <> 'rider' then
    raise exception 'already applied';
  end if;
  -- The stored role is the authority. A stale rider token cannot apply twice
  -- and cannot move a driver back to pending_driver.
  if coalesce((select role from public.profiles where user_id = uid), 'rider'::public.app_role) <> 'rider' then
    raise exception 'already applied';
  end if;
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('app_role', 'pending_driver')
  where id = uid;
  update public.profiles
  set role = 'pending_driver', updated_at = now()
  where user_id = uid;
  insert into public.driver_approvals (driver_user_id, status)
  select uid, 'pending'
  where not exists (
    select 1 from public.driver_approvals
    where driver_user_id = uid and status = 'pending'
  );
  return 'pending_driver';
end;
$$;

revoke all on function public.apply_to_drive() from public, anon;
grant execute on function public.apply_to_drive() to authenticated;

create or replace function public.sync_driver_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_role public.app_role := case new.status
    when 'approved' then 'driver'::public.app_role
    when 'declined' then 'rider'::public.app_role
    else 'pending_driver'::public.app_role
  end;
begin
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('app_role', next_role)
  where id = new.driver_user_id;
  update public.profiles
  set role = next_role, updated_at = now()
  where user_id = new.driver_user_id;
  if next_role = 'driver' then
    insert into public.vehicles (driver_user_id)
    values (new.driver_user_id)
    on conflict (driver_user_id) do nothing;
    insert into public.driver_profiles (user_id, first_name)
    select new.driver_user_id, coalesce(nullif(display_name, ''), 'Driver')
    from public.profiles
    where user_id = new.driver_user_id
    on conflict (user_id) do nothing;
    insert into public.driver_rates (user_id, per_mile_microcents, per_minute_microcents)
    values (new.driver_user_id, 0, 0)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_driver_approval() from public, anon, authenticated;

create trigger driver_approvals_sync_role
  after update on public.driver_approvals
  for each row execute function public.sync_driver_approval();

create or replace function public.verify_wheelchair_access(target uuid, verified boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  vehicle_id uuid;
begin
  if not public.is_operator_admin() then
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

revoke all on function public.verify_wheelchair_access(uuid, boolean) from public, anon;
grant execute on function public.verify_wheelchair_access(uuid, boolean) to authenticated;

-- security_invoker is off so the view can read the driver row the rider cannot
-- select. The WHERE clause still limits it to that rider's booked trip.
create view public.rider_trip_driver
with (security_invoker = false) as
select
  t.id as trip_id,
  d.first_name,
  v.make,
  v.model,
  v.color,
  v.plate
from public.booked_trips t
join public.driver_profiles d on d.user_id = t.driver_user_id
join public.vehicles v on v.driver_user_id = t.driver_user_id
where t.rider_user_id = auth.uid()
  and t.status in ('booked', 'completed');

create view public.operator_driver_review
with (security_invoker = false) as
select
  p.user_id,
  p.display_name,
  p.role,
  d.first_name,
  v.make,
  v.model,
  v.color,
  v.model_year,
  v.plate,
  v.wheelchair_accessible,
  v.wav_verified,
  v.carries_folding_wheelchair
from public.profiles p
left join public.driver_profiles d on d.user_id = p.user_id
left join public.vehicles v on v.driver_user_id = p.user_id
where public.is_operator();

revoke all on public.rider_trip_driver from anon, authenticated;
revoke all on public.operator_driver_review from anon, authenticated;
grant select on public.rider_trip_driver to authenticated;
grant select on public.operator_driver_review to authenticated;
