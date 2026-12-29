-- Review fixes for the live ride path.
-- Money stays idempotent. Start requires arrival. Location share stops at pickup.
-- Quotes are consumed, presence is checked, and clients still cannot write fares or money.

alter table public.operator_ride_settings
  add column if not exists complete_min_seconds integer not null default 120
    check (complete_min_seconds between 30 and 1800),
  add column if not exists complete_dropoff_meters integer not null default 150
    check (complete_dropoff_meters between 50 and 1000),
  add column if not exists quote_rate_limit integer not null default 12
    check (quote_rate_limit between 1 and 60),
  add column if not exists quote_nearest_drivers integer not null default 8
    check (quote_nearest_drivers between 1 and 25),
  add column if not exists presence_fresh_seconds integer not null default 30
    check (presence_fresh_seconds between 15 and 120),
  add column if not exists approximate_pilot_routing boolean not null default false;

alter table public.vehicles
  add column if not exists seats integer check (seats is null or seats between 1 and 15);

alter table public.driver_profiles
  add column if not exists accepts_stops boolean not null default false,
  add column if not exists max_stop_wait_minutes integer check (max_stop_wait_minutes is null or max_stop_wait_minutes between 0 and 60),
  add column if not exists minimum_rider_rating_milli integer check (minimum_rider_rating_milli is null or minimum_rider_rating_milli between 0 and 5000),
  add column if not exists include_new_riders boolean not null default true,
  add column if not exists rating_milli integer check (rating_milli is null or rating_milli between 0 and 5000),
  add column if not exists review_count integer not null default 0 check (review_count >= 0);

alter table public.ride_quotes
  add column if not exists consumed_at timestamptz,
  add column if not exists request_filters jsonb not null default '{}'::jsonb;

alter table public.booked_trips
  add column if not exists arrived_at timestamptz,
  add column if not exists started_at timestamptz,
  add column if not exists settlement_pending boolean not null default false;

alter table public.driver_presence
  add column if not exists simulated boolean not null default false;

create table if not exists public.ride_quote_attempts (
  id uuid primary key default gen_random_uuid(),
  rider_user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ride_quote_attempts_rider_idx
  on public.ride_quote_attempts (rider_user_id, created_at desc);

alter table public.ride_quote_attempts enable row level security;

insert into public.driver_approvals (driver_user_id, status, decided_at)
select p.user_id, 'approved', now()
from public.profiles p
where p.role = 'driver'
  and not exists (
    select 1 from public.driver_approvals a
    where a.driver_user_id = p.user_id and a.status = 'approved'
  );

update public.vehicles
set seats = 5
where driver_user_id = '33333333-3333-4333-8333-333333333333'
  and seats is null;

create or replace function public.driver_presence_stale_after()
returns interval
language sql
stable
as $$
  select case
    when coalesce((select pilot_mode from public.operator_ride_settings where id = 1), false)
      then interval '30 minutes'
    else interval '2 minutes'
  end;
$$;

create or replace function public.presence_is_fresh(p_updated_at timestamptz)
returns boolean
language sql
stable
as $$
  select p_updated_at is not null
    and p_updated_at >= now() - make_interval(secs => coalesce(
      (select presence_fresh_seconds from public.operator_ride_settings where id = 1),
      30
    ));
$$;

create or replace function public.keep_pilot_simulation()
returns trigger
language plpgsql
as $$
declare
  pilot boolean;
begin
  select pilot_mode into pilot from public.operator_ride_settings where id = 1;
  if coalesce(current_setting('rides.pilot_simulate', true), '') is distinct from '1' then
    if tg_op = 'INSERT' then
      new.simulated := false;
    else
      new.simulated := old.simulated;
    end if;
  end if;
  if tg_op = 'UPDATE'
    and old.simulated is true
    and pilot is true
    and coalesce(current_setting('rides.pilot_simulate', true), '') is distinct from '1' then
    new.latitude := old.latitude;
    new.longitude := old.longitude;
    new.simulated := true;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.guard_driver_rating()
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
    new.rating_milli := null;
    new.review_count := 0;
    return new;
  end if;
  new.rating_milli := old.rating_milli;
  new.review_count := old.review_count;
  return new;
end;
$$;

drop trigger if exists driver_profiles_guard_rating on public.driver_profiles;
create trigger driver_profiles_guard_rating
before insert or update on public.driver_profiles
for each row execute function public.guard_driver_rating();

drop trigger if exists driver_presence_touch on public.driver_presence;
create trigger driver_presence_touch
before insert or update on public.driver_presence
for each row execute function public.keep_pilot_simulation();

create or replace view public.trip_live_driver
with (security_invoker = false) as
select
  t.id as trip_id,
  p.latitude,
  p.longitude,
  p.updated_at
from public.booked_trips t
join public.driver_presence p on p.driver_user_id = t.driver_user_id
where public.trip_shares_location(t.status)
  and (
    t.rider_user_id = auth.uid()
    or t.driver_user_id = auth.uid()
  );

create table public.party_trip_status (
  user_id uuid not null references auth.users (id) on delete cascade,
  trip_id uuid not null references public.booked_trips (id) on delete cascade,
  status text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);

alter table public.party_trip_status enable row level security;

create policy party_trip_status_own on public.party_trip_status
  for select to authenticated
  using (user_id = auth.uid());

create or replace function public.sync_party_trip_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.party_trip_status (user_id, trip_id, status, updated_at)
  values
    (new.rider_user_id, new.id, new.status, now()),
    (new.driver_user_id, new.id, new.status, now())
  on conflict (user_id, trip_id) do update
    set status = excluded.status,
        updated_at = excluded.updated_at;
  return new;
end;
$$;

create trigger booked_trips_party_status
after insert or update of status on public.booked_trips
for each row execute function public.sync_party_trip_status();

create or replace view public.rider_trip_driver
with (security_invoker = false) as
select
  t.id as trip_id,
  d.first_name,
  v.make,
  v.model,
  v.color,
  v.plate,
  d.photo_path as driver_photo_path,
  v.photo_path as vehicle_photo_path,
  v.seats
from public.booked_trips t
join public.driver_profiles d on d.user_id = t.driver_user_id
join public.vehicles v on v.driver_user_id = t.driver_user_id
where t.rider_user_id = auth.uid()
  and t.status in (
    'booked',
    'grace',
    'accepted',
    'en_route',
    'arrived',
    'in_trip',
    'completed'
  );

create or replace function public.store_ride_quotes(p_quotes jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
begin
  if jsonb_typeof(p_quotes) is distinct from 'array' then
    raise exception 'quotes must be an array' using errcode = '22023';
  end if;
  delete from public.ride_quotes where expires_at < now();
  for item in select value from jsonb_array_elements(p_quotes)
  loop
    insert into public.ride_quotes (
      id, request_id, rider_user_id, driver_user_id,
      pickup_label, dropoff_label, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
      total_cents, operator_fee_cents, driver_share_cents,
      make, model, seats, first_name, rating, review_count,
      pickup_seconds, ride_seconds, pickup_grace_minutes, locked_quote, route_polyline, request_filters
    ) values (
      coalesce((item ->> 'id')::uuid, gen_random_uuid()),
      (item ->> 'request_id')::uuid,
      (item ->> 'rider_user_id')::uuid,
      (item ->> 'driver_user_id')::uuid,
      left(item ->> 'pickup_label', 120),
      left(item ->> 'dropoff_label', 120),
      (item ->> 'pickup_lat')::double precision,
      (item ->> 'pickup_lng')::double precision,
      (item ->> 'dropoff_lat')::double precision,
      (item ->> 'dropoff_lng')::double precision,
      (item ->> 'total_cents')::integer,
      (item ->> 'operator_fee_cents')::integer,
      (item ->> 'driver_share_cents')::integer,
      item ->> 'make',
      item ->> 'model',
      (item ->> 'seats')::integer,
      item ->> 'first_name',
      coalesce((item ->> 'rating')::numeric, 0),
      coalesce((item ->> 'review_count')::integer, 0),
      (item ->> 'pickup_seconds')::integer,
      (item ->> 'ride_seconds')::integer,
      coalesce((item ->> 'pickup_grace_minutes')::integer, 2),
      item -> 'locked_quote',
      item -> 'route_polyline',
      coalesce(item -> 'request_filters', '{}'::jsonb)
    );
  end loop;
end;
$$;

create or replace function public.claim_ride_quote_slot()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  limit_count integer;
  recent integer;
begin
  if (public.current_app_role() = 'rider') is not true then
    raise exception 'only a rider can request quotes' using errcode = '42501';
  end if;
  delete from public.ride_quotes where expires_at < now() or consumed_at is not null;
  delete from public.ride_quote_attempts where created_at < now() - interval '10 minutes';
  select quote_rate_limit into limit_count from public.operator_ride_settings where id = 1;
  select count(*) into recent
  from public.ride_quote_attempts
  where rider_user_id = uid
    and created_at >= now() - interval '1 minute';
  if recent >= coalesce(limit_count, 12) then
    raise exception 'quote requests are limited. Try again in a minute.' using errcode = 'P0001';
  end if;
  insert into public.ride_quote_attempts (rider_user_id) values (uid);
end;
$$;

create or replace function public.book_quoted_ride(p_quote_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  quote public.ride_quotes%rowtype;
  trip public.booked_trips%rowtype;
  grace integer;
  rider_name text;
  fix public.driver_presence%rowtype;
  approved boolean;
  pilot boolean;
begin
  if (public.current_app_role() = 'rider') is not true then
    raise exception 'only a rider can book' using errcode = '42501';
  end if;

  select * into quote
  from public.ride_quotes
  where id = p_quote_id
    and rider_user_id = uid
  for update;

  if quote.id is null or quote.consumed_at is not null then
    raise exception 'that ride is no longer available' using errcode = 'P0001';
  end if;
  if quote.expires_at < now() then
    raise exception 'that quote expired' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext(quote.driver_user_id::text));

  select exists (
    select 1 from public.driver_approvals
    where driver_user_id = quote.driver_user_id
      and status = 'approved'
  ) into approved;
  if approved is not true then
    raise exception 'that driver is no longer available' using errcode = 'P0001';
  end if;

  select pilot_mode into pilot from public.operator_ride_settings where id = 1;
  select * into fix from public.driver_presence where driver_user_id = quote.driver_user_id;
  if fix.driver_user_id is null then
    raise exception 'that driver is no longer online' using errcode = 'P0001';
  end if;
  if pilot is not true and public.presence_is_fresh(fix.updated_at) is not true then
    raise exception 'that driver location is stale' using errcode = 'P0001';
  end if;
  if fix.updated_at < now() - public.driver_presence_stale_after() then
    raise exception 'that driver is no longer online' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.driver_assignment_locks where driver_user_id = quote.driver_user_id
  ) then
    raise exception 'that driver is no longer available' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.booked_trips
    where rider_user_id = uid
      and public.trip_is_active(status)
  ) then
    raise exception 'you already have a ride in progress' using errcode = 'P0001';
  end if;

  select decline_grace_seconds into grace from public.operator_ride_settings where id = 1;
  select split_part(display_name, ' ', 1) into rider_name from public.profiles where user_id = uid;
  if rider_name is null or length(trim(rider_name)) = 0 then
    rider_name := 'Rider';
  end if;

  insert into public.booked_trips (
    rider_user_id, driver_user_id, status, pickup_label, dropoff_label,
    quote_id, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
    quoted_total_cents, operator_fee_cents, driver_share_cents, locked_quote,
    pickup_seconds, ride_seconds, grace_ends_at, rider_first_name, car_label, route_polyline
  ) values (
    uid, quote.driver_user_id, 'grace', quote.pickup_label, quote.dropoff_label,
    quote.id, quote.pickup_lat, quote.pickup_lng, quote.dropoff_lat, quote.dropoff_lng,
    quote.total_cents, quote.operator_fee_cents, quote.driver_share_cents, quote.locked_quote,
    quote.pickup_seconds, quote.ride_seconds, now() + make_interval(secs => grace),
    rider_name, quote.make || ' ' || quote.model, quote.route_polyline
  )
  returning * into trip;

  insert into public.driver_assignment_locks (driver_user_id, trip_id)
  values (quote.driver_user_id, trip.id);

  insert into public.ride_offers (
    trip_id, driver_user_id, rider_first_name, pickup_label, dropoff_label,
    pickup_lat, pickup_lng, fare_cents, pickup_minutes, grace_ends_at
  ) values (
    trip.id, quote.driver_user_id, rider_name, quote.pickup_label, quote.dropoff_label,
    quote.pickup_lat, quote.pickup_lng, quote.driver_share_cents,
    greatest(1, ceil(quote.pickup_seconds / 60.0)::integer),
    trip.grace_ends_at
  );

  update public.ride_quotes
  set consumed_at = now()
  where request_id = quote.request_id
    and rider_user_id = uid
    and consumed_at is null;

  return public.trip_public_json(trip);
end;
$$;

create or replace function public.driver_mark_arrived(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
  fix public.driver_presence%rowtype;
  meters double precision;
  pilot boolean;
begin
  if (public.current_app_role() = 'driver') is not true then
    raise exception 'only a driver can mark arrived' using errcode = '42501';
  end if;
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null or trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.status not in ('grace', 'accepted', 'en_route') then
    raise exception 'ride cannot be marked arrived' using errcode = 'P0001';
  end if;
  select * into fix from public.driver_presence where driver_user_id = uid;
  if fix.driver_user_id is null then
    raise exception 'a current location is required to mark arrived' using errcode = 'P0001';
  end if;
  select pilot_mode into pilot from public.operator_ride_settings where id = 1;
  if pilot is not true and public.presence_is_fresh(fix.updated_at) is not true then
    raise exception 'a fresh location is required to mark arrived' using errcode = 'P0001';
  end if;
  meters := 6371000 * 2 * asin(sqrt(
    power(sin(radians(trip.pickup_lat - fix.latitude) / 2), 2)
    + cos(radians(fix.latitude)) * cos(radians(trip.pickup_lat))
    * power(sin(radians(trip.pickup_lng - fix.longitude) / 2), 2)
  ));
  if meters > 150 then
    raise exception 'arrived counts only at the pickup' using errcode = 'P0001';
  end if;
  update public.booked_trips
  set status = 'arrived', arrived_at = now(), updated_at = now()
  where id = p_trip_id
  returning * into trip;
  update public.ride_offers set status = 'accepted' where trip_id = p_trip_id and status = 'open';
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.start_ride(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
  fix public.driver_presence%rowtype;
  meters double precision;
  pilot boolean;
begin
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.rider_user_id is distinct from uid and trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  -- The rider confirms they are in the car, or the driver starts after arrival.
  if trip.status is distinct from 'arrived' then
    raise exception 'the ride starts only after arrival' using errcode = 'P0001';
  end if;
  if trip.driver_user_id = uid then
    select * into fix from public.driver_presence where driver_user_id = uid;
    if fix.driver_user_id is null then
      raise exception 'a current location is required to start' using errcode = 'P0001';
    end if;
    select pilot_mode into pilot from public.operator_ride_settings where id = 1;
    if pilot is not true and public.presence_is_fresh(fix.updated_at) is not true then
      raise exception 'a fresh location is required to start' using errcode = 'P0001';
    end if;
    meters := 6371000 * 2 * asin(sqrt(
      power(sin(radians(trip.pickup_lat - fix.latitude) / 2), 2)
      + cos(radians(fix.latitude)) * cos(radians(trip.pickup_lat))
      * power(sin(radians(trip.pickup_lng - fix.longitude) / 2), 2)
    ));
    if meters > 150 then
      raise exception 'start counts only at the pickup' using errcode = 'P0001';
    end if;
  end if;
  update public.booked_trips
  set status = 'in_trip', started_at = now(), updated_at = now()
  where id = p_trip_id
  returning * into trip;
  delete from public.rider_presence where trip_id = p_trip_id;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.assert_driver_can_complete(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  trip public.booked_trips%rowtype;
  fix public.driver_presence%rowtype;
  settings public.operator_ride_settings%rowtype;
  meters double precision;
begin
  select * into trip from public.booked_trips where id = p_trip_id;
  select * into settings from public.operator_ride_settings where id = 1;
  if trip.id is null then
    raise exception 'ride not found' using errcode = 'P0001';
  end if;
  if settings.pilot_mode is true then
    return;
  end if;
  if trip.started_at is not null
    and trip.started_at <= now() - make_interval(secs => settings.complete_min_seconds) then
    return;
  end if;
  select * into fix from public.driver_presence where driver_user_id = trip.driver_user_id;
  if fix.driver_user_id is null or public.presence_is_fresh(fix.updated_at) is not true then
    raise exception 'completion needs a fresh location near the dropoff or the minimum trip time' using errcode = 'P0001';
  end if;
  meters := 6371000 * 2 * asin(sqrt(
    power(sin(radians(trip.dropoff_lat - fix.latitude) / 2), 2)
    + cos(radians(fix.latitude)) * cos(radians(trip.dropoff_lat))
    * power(sin(radians(trip.dropoff_lng - fix.longitude) / 2), 2)
  ));
  if meters > settings.complete_dropoff_meters then
    raise exception 'completion needs a fresh location near the dropoff or the minimum trip time' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.cancel_ride(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
  next_status text;
begin
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.rider_user_id is distinct from uid and trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if public.trip_is_active(trip.status) is not true then
    raise exception 'ride is already closed' using errcode = 'P0001';
  end if;

  if trip.rider_user_id = uid then
    next_status := 'rider_cancelled';
    if trip.status = 'in_trip' then
      update public.booked_trips
      set charged_cents = quoted_total_cents,
          settlement_pending = true
      where id = p_trip_id;
    end if;
  else
    if trip.status = 'grace' then
      raise exception 'decline instead of cancel inside the grace window' using errcode = 'P0001';
    end if;
    next_status := 'driver_cancelled';
  end if;

  update public.booked_trips
  set status = next_status, updated_at = now()
  where id = p_trip_id
  returning * into trip;
  update public.ride_offers set status = 'closed' where trip_id = p_trip_id;
  delete from public.driver_assignment_locks where trip_id = p_trip_id;
  delete from public.rider_presence where trip_id = p_trip_id;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.pilot_simulate_driver(p_trip_id uuid, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
  pilot boolean;
begin
  if (public.current_app_role() = 'driver') is not true then
    raise exception 'only a driver can simulate movement' using errcode = '42501';
  end if;
  if p_lat < -90 or p_lat > 90 or p_lng < -180 or p_lng > 180 then
    raise exception 'location is out of range' using errcode = '22023';
  end if;
  select pilot_mode into pilot from public.operator_ride_settings where id = 1;
  if pilot is not true then
    raise exception 'pilot mode is off' using errcode = '42501';
  end if;
  select * into trip from public.booked_trips where id = p_trip_id;
  if trip.id is null or trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if public.trip_is_active(trip.status) is not true then
    raise exception 'ride is not active' using errcode = 'P0001';
  end if;
  perform set_config('rides.pilot_simulate', '1', true);
  insert into public.driver_presence (driver_user_id, latitude, longitude, simulated)
  values (uid, p_lat, p_lng, true)
  on conflict (driver_user_id) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude,
        simulated = true;
end;
$$;

create or replace function public.complete_ride_record(
  p_trip_id uuid,
  p_receipt_id uuid,
  p_charged_cents integer,
  p_operator_fee_cents integer,
  p_driver_share_cents integer,
  p_quoted_total_cents integer,
  p_hold_release_cents integer,
  p_driver_lines jsonb,
  p_operator_lines jsonb,
  p_car text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  trip public.booked_trips%rowtype;
begin
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null then
    raise exception 'ride not found' using errcode = 'P0001';
  end if;
  if trip.receipt_id is not null then
    return public.trip_public_json(trip);
  end if;
  if trip.status is distinct from 'in_trip' and trip.status is distinct from 'rider_cancelled' then
    raise exception 'ride cannot be completed' using errcode = 'P0001';
  end if;
  if trip.status = 'rider_cancelled' and trip.settlement_pending is not true then
    raise exception 'ride cannot be completed' using errcode = 'P0001';
  end if;
  if p_charged_cents is null or p_charged_cents < 0 then
    raise exception 'charged amount is invalid' using errcode = '22023';
  end if;

  insert into public.receipts (
    id, rider_user_id, completed_at, pickup_label, dropoff_label, car,
    quoted_total_cents, hold_release_cents, tip_cents, driver_lines, operator_lines
  ) values (
    p_receipt_id, trip.rider_user_id, now(), trip.pickup_label, trip.dropoff_label, coalesce(p_car, trip.car_label),
    p_quoted_total_cents, coalesce(p_hold_release_cents, 0), 0, p_driver_lines, p_operator_lines
  );

  insert into public.driver_earnings (driver_user_id, cents, occurred_at, route_label)
  values (
    trip.driver_user_id,
    p_driver_share_cents,
    now(),
    trip.pickup_label || ' to ' || trip.dropoff_label
  );

  update public.booked_trips
  set status = case when trip.status = 'rider_cancelled' then 'rider_cancelled' else 'completed' end,
      receipt_id = p_receipt_id,
      charged_cents = p_charged_cents,
      operator_fee_cents = p_operator_fee_cents,
      driver_share_cents = p_driver_share_cents,
      settled = false,
      settlement_pending = false,
      updated_at = now()
  where id = p_trip_id
  returning * into trip;

  update public.ride_offers set status = 'closed' where trip_id = p_trip_id;
  delete from public.driver_assignment_locks where trip_id = p_trip_id;
  delete from public.rider_presence where trip_id = p_trip_id;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.list_unsettled_rides()
returns table (
  id uuid,
  rider_user_id uuid,
  driver_user_id uuid,
  status text,
  receipt_id uuid,
  settled boolean,
  settlement_pending boolean,
  charged_cents integer,
  quoted_total_cents integer,
  operator_fee_cents integer,
  driver_share_cents integer,
  pickup_label text,
  dropoff_label text,
  car_label text,
  locked_quote jsonb
)
language sql
security definer
set search_path = public
as $$
  select
    t.id, t.rider_user_id, t.driver_user_id, t.status, t.receipt_id, t.settled, t.settlement_pending,
    t.charged_cents, t.quoted_total_cents, t.operator_fee_cents, t.driver_share_cents,
    t.pickup_label, t.dropoff_label, t.car_label, t.locked_quote
  from public.booked_trips t
  where t.settled is not true
    and (
      t.receipt_id is not null
      or (t.status = 'rider_cancelled' and t.settlement_pending is true)
    );
$$;

create or replace function public.set_operator_ride_guards(
  p_complete_min_seconds integer,
  p_complete_dropoff_meters integer,
  p_approximate_pilot_routing boolean
)
returns public.operator_ride_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  settings public.operator_ride_settings%rowtype;
begin
  if public.is_operator_admin() is not true then
    raise exception 'operator change refused' using errcode = '42501';
  end if;
  update public.operator_ride_settings
  set complete_min_seconds = coalesce(p_complete_min_seconds, complete_min_seconds),
      complete_dropoff_meters = coalesce(p_complete_dropoff_meters, complete_dropoff_meters),
      approximate_pilot_routing = coalesce(p_approximate_pilot_routing, approximate_pilot_routing),
      updated_at = now()
  where id = 1
  returning * into settings;
  return settings;
end;
$$;

revoke all on table public.ride_quote_attempts from public, anon, authenticated;
revoke all on table public.party_trip_status from public, anon, authenticated;
grant select on table public.party_trip_status to authenticated;
grant select, insert, update, delete on table public.party_trip_status to service_role;
revoke all on function public.sync_party_trip_status() from public, anon, authenticated;
grant select, insert, update, delete on table public.ride_quote_attempts to service_role;

revoke all on function public.presence_is_fresh(timestamptz) from public, anon, authenticated;
revoke all on function public.keep_pilot_simulation() from public, anon, authenticated;
revoke all on function public.guard_driver_rating() from public, anon, authenticated;
grant update (seats) on public.vehicles to authenticated;
revoke all on function public.claim_ride_quote_slot() from public, anon, authenticated;
revoke all on function public.assert_driver_can_complete(uuid) from public, anon, authenticated;
revoke all on function public.list_unsettled_rides() from public, anon, authenticated;
revoke all on function public.set_operator_ride_guards(integer, integer, boolean) from public, anon, authenticated;

grant execute on function public.presence_is_fresh(timestamptz) to service_role;
grant execute on function public.claim_ride_quote_slot() to authenticated;
grant execute on function public.assert_driver_can_complete(uuid) to service_role;
grant execute on function public.list_unsettled_rides() to service_role;
grant execute on function public.set_operator_ride_guards(integer, integer, boolean) to authenticated;

do $$
begin
  begin
    alter publication supabase_realtime add table public.party_trip_status;
  exception when duplicate_object then null;
  end;
end;
$$;

alter table public.party_trip_status replica identity full;

insert into storage.buckets (id, name, public)
values ('match-photos', 'match-photos', false)
on conflict (id) do nothing;

create policy match_photos_own_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'match-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy match_photos_own_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'match-photos'
    and public.current_app_role() = 'driver'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy match_photos_own_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'match-photos'
    and public.current_app_role() = 'driver'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'match-photos'
    and public.current_app_role() = 'driver'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
