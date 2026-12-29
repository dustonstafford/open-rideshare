-- Live ride matching, trip lifecycle, location share, and settlement hooks.
-- Clients never write fares, trip states they do not control, or money.
-- Quotes and state changes go through SECURITY DEFINER functions that check
-- auth.uid() and role. Fare math runs in the rides Edge Function with
-- packages/engine and packages/matching. This migration stores the locked
-- quote and enforces assignment with a row lock.

-- Operator switches. Both stay off until the operator turns them on.
create table public.operator_ride_settings (
  id integer primary key default 1 check (id = 1),
  pilot_mode boolean not null default false,
  ledger_only_settlement boolean not null default false,
  decline_grace_seconds integer not null default 45 check (decline_grace_seconds between 15 and 120),
  updated_at timestamptz not null default now()
);

insert into public.operator_ride_settings (id) values (1);

alter table public.operator_ride_settings enable row level security;

create policy operator_ride_settings_read on public.operator_ride_settings
  for select to authenticated
  using (true);

-- Writes go through set_operator_ride_settings so a client cannot flip the switches.

-- Live trip columns on the existing booked_trips table.
alter table public.booked_trips
  drop constraint if exists booked_trips_status_check;

alter table public.booked_trips
  add column if not exists quote_id uuid,
  add column if not exists pickup_lat double precision,
  add column if not exists pickup_lng double precision,
  add column if not exists dropoff_lat double precision,
  add column if not exists dropoff_lng double precision,
  add column if not exists quoted_total_cents integer not null default 0 check (quoted_total_cents >= 0),
  add column if not exists operator_fee_cents integer not null default 0 check (operator_fee_cents >= 0),
  add column if not exists driver_share_cents integer not null default 0 check (driver_share_cents >= 0),
  add column if not exists locked_quote jsonb,
  add column if not exists pickup_seconds integer not null default 0 check (pickup_seconds >= 0),
  add column if not exists ride_seconds integer not null default 0 check (ride_seconds >= 0),
  add column if not exists grace_ends_at timestamptz,
  add column if not exists rider_first_name text not null default '',
  add column if not exists car_label text not null default '',
  add column if not exists receipt_id uuid,
  add column if not exists settled boolean not null default false,
  add column if not exists charged_cents integer not null default 0 check (charged_cents >= 0),
  add column if not exists route_polyline jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.booked_trips
  add constraint booked_trips_status_check check (
    status in (
      'booked',
      'grace',
      'accepted',
      'en_route',
      'arrived',
      'in_trip',
      'completed',
      'cancelled',
      'rider_cancelled',
      'driver_cancelled',
      'driver_declined',
      'unmatched'
    )
  );

create unique index booked_trips_one_active_driver
  on public.booked_trips (driver_user_id)
  where status in ('booked', 'grace', 'accepted', 'en_route', 'arrived', 'in_trip');

create unique index booked_trips_one_active_rider
  on public.booked_trips (rider_user_id)
  where status in ('booked', 'grace', 'accepted', 'en_route', 'arrived', 'in_trip');

-- Server-stored quotes. The rider books a quote id. Driver ids stay off the client list.
create table public.ride_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  rider_user_id uuid not null references auth.users (id) on delete cascade,
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  pickup_label text not null,
  dropoff_label text not null,
  pickup_lat double precision not null,
  pickup_lng double precision not null,
  dropoff_lat double precision not null,
  dropoff_lng double precision not null,
  total_cents integer not null check (total_cents >= 0),
  operator_fee_cents integer not null check (operator_fee_cents >= 0),
  driver_share_cents integer not null check (driver_share_cents >= 0),
  make text not null,
  model text not null,
  seats integer not null default 4 check (seats >= 1),
  first_name text not null,
  rating numeric not null default 0,
  review_count integer not null default 0,
  pickup_seconds integer not null check (pickup_seconds >= 0),
  ride_seconds integer not null check (ride_seconds >= 0),
  pickup_grace_minutes integer not null default 2,
  locked_quote jsonb not null,
  route_polyline jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 minutes')
);

create index ride_quotes_rider_idx on public.ride_quotes (rider_user_id, created_at desc);
create index ride_quotes_request_idx on public.ride_quotes (request_id);

alter table public.ride_quotes enable row level security;

-- Offers the assigned driver sees. Realtime publishes this table.
create table public.ride_offers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.booked_trips (id) on delete cascade,
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  rider_first_name text not null,
  pickup_label text not null,
  dropoff_label text not null,
  pickup_lat double precision not null,
  pickup_lng double precision not null,
  fare_cents integer not null check (fare_cents >= 0),
  pickup_minutes integer not null check (pickup_minutes >= 0),
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'closed')),
  grace_ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.ride_offers enable row level security;

create policy ride_offers_driver_read on public.ride_offers
  for select to authenticated
  using (
    driver_user_id = auth.uid()
    and (public.current_app_role() = 'driver') is true
  );

-- Rider's latest point, only while a trip is booked and not yet picked up.
create table public.rider_presence (
  rider_user_id uuid primary key references auth.users (id) on delete cascade,
  trip_id uuid not null references public.booked_trips (id) on delete cascade,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  updated_at timestamptz not null default now()
);

alter table public.rider_presence enable row level security;

-- Assignment lock. One row per driver while a primary ride is held.
create table public.driver_assignment_locks (
  driver_user_id uuid primary key references auth.users (id) on delete cascade,
  trip_id uuid not null unique references public.booked_trips (id) on delete cascade,
  held_at timestamptz not null default now()
);

alter table public.driver_assignment_locks enable row level security;

-- Parties read trip state through SECURITY DEFINER functions.
-- booked_trips stays closed to direct client selects, matching the account RLS tests.

create or replace function public.trip_is_active(p_status text)
returns boolean
language sql
immutable
as $$
  select p_status in ('booked', 'grace', 'accepted', 'en_route', 'arrived', 'in_trip');
$$;

create or replace function public.trip_shares_location(p_status text)
returns boolean
language sql
immutable
as $$
  select p_status in ('booked', 'grace', 'accepted', 'en_route', 'arrived');
$$;

create or replace view public.trip_live_driver
with (security_invoker = false) as
select
  t.id as trip_id,
  p.latitude,
  p.longitude,
  p.updated_at
from public.booked_trips t
join public.driver_presence p on p.driver_user_id = t.driver_user_id
where public.trip_is_active(t.status)
  and (
    t.rider_user_id = auth.uid()
    or t.driver_user_id = auth.uid()
  );

create or replace view public.trip_live_rider
with (security_invoker = false) as
select
  t.id as trip_id,
  p.latitude,
  p.longitude,
  p.updated_at
from public.booked_trips t
join public.rider_presence p on p.trip_id = t.id
where public.trip_shares_location(t.status)
  and (
    t.rider_user_id = auth.uid()
    or t.driver_user_id = auth.uid()
  );

-- Matched rider still sees the authorized driver card for live statuses.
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
  v.photo_path as vehicle_photo_path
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

create or replace function public.set_operator_ride_settings(
  p_pilot_mode boolean,
  p_ledger_only_settlement boolean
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
  set pilot_mode = coalesce(p_pilot_mode, pilot_mode),
      ledger_only_settlement = coalesce(p_ledger_only_settlement, ledger_only_settlement),
      updated_at = now()
  where id = 1
  returning * into settings;
  return settings;
end;
$$;

create or replace function public.ride_settings()
returns public.operator_ride_settings
language sql
stable
security definer
set search_path = public
as $$
  select * from public.operator_ride_settings where id = 1;
$$;

create or replace function public.require_signed_in()
returns uuid
language plpgsql
stable
as $$
declare
  uid uuid := auth.uid();
begin
  if (uid is not null) is not true then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  return uid;
end;
$$;

create or replace function public.trip_public_json(trip public.booked_trips)
returns jsonb
language sql
stable
as $$
  select case when trip.id is null then null else jsonb_build_object(
    'id', trip.id,
    'status', trip.status,
    'pickup_label', trip.pickup_label,
    'dropoff_label', trip.dropoff_label,
    'pickup_lat', trip.pickup_lat,
    'pickup_lng', trip.pickup_lng,
    'dropoff_lat', trip.dropoff_lat,
    'dropoff_lng', trip.dropoff_lng,
    'quoted_total_cents', trip.quoted_total_cents,
    'operator_fee_cents', trip.operator_fee_cents,
    'driver_share_cents', trip.driver_share_cents,
    'pickup_seconds', trip.pickup_seconds,
    'ride_seconds', trip.ride_seconds,
    'grace_ends_at', trip.grace_ends_at,
    'rider_first_name', trip.rider_first_name,
    'car_label', trip.car_label,
    'quote_id', trip.quote_id,
    'route_polyline', trip.route_polyline,
    'charged_cents', trip.charged_cents,
    'receipt_id', trip.receipt_id
  ) end;
$$;

create or replace function public.promote_grace_if_due(p_trip uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.booked_trips
  set status = 'accepted', updated_at = now()
  where id = p_trip
    and status = 'grace'
    and grace_ends_at is not null
    and grace_ends_at <= now();

  update public.ride_offers
  set status = 'accepted'
  where trip_id = p_trip
    and status = 'open'
    and grace_ends_at <= now();
end;
$$;

-- Service role stores quotes computed by the rides function.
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
  for item in select value from jsonb_array_elements(p_quotes)
  loop
    insert into public.ride_quotes (
      id, request_id, rider_user_id, driver_user_id,
      pickup_label, dropoff_label, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
      total_cents, operator_fee_cents, driver_share_cents,
      make, model, seats, first_name, rating, review_count,
      pickup_seconds, ride_seconds, pickup_grace_minutes, locked_quote, route_polyline
    ) values (
      coalesce((item ->> 'id')::uuid, gen_random_uuid()),
      (item ->> 'request_id')::uuid,
      (item ->> 'rider_user_id')::uuid,
      (item ->> 'driver_user_id')::uuid,
      item ->> 'pickup_label',
      item ->> 'dropoff_label',
      (item ->> 'pickup_lat')::double precision,
      (item ->> 'pickup_lng')::double precision,
      (item ->> 'dropoff_lat')::double precision,
      (item ->> 'dropoff_lng')::double precision,
      (item ->> 'total_cents')::integer,
      (item ->> 'operator_fee_cents')::integer,
      (item ->> 'driver_share_cents')::integer,
      item ->> 'make',
      item ->> 'model',
      coalesce((item ->> 'seats')::integer, 4),
      item ->> 'first_name',
      coalesce((item ->> 'rating')::numeric, 0),
      coalesce((item ->> 'review_count')::integer, 0),
      (item ->> 'pickup_seconds')::integer,
      (item ->> 'ride_seconds')::integer,
      coalesce((item ->> 'pickup_grace_minutes')::integer, 2),
      item -> 'locked_quote',
      item -> 'route_polyline'
    );
  end loop;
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
begin
  if (public.current_app_role() = 'rider') is not true then
    raise exception 'only a rider can book' using errcode = '42501';
  end if;

  select * into quote
  from public.ride_quotes
  where id = p_quote_id
    and rider_user_id = uid
  for update;

  if quote.id is null then
    raise exception 'that ride is no longer available' using errcode = 'P0001';
  end if;
  if quote.expires_at < now() then
    raise exception 'that quote expired' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext(quote.driver_user_id::text));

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

  return public.trip_public_json(trip);
end;
$$;

create or replace function public.driver_accept_ride(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
begin
  if (public.current_app_role() = 'driver') is not true then
    raise exception 'only a driver can accept' using errcode = '42501';
  end if;
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null or trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.status not in ('grace', 'accepted') then
    raise exception 'ride cannot be accepted' using errcode = 'P0001';
  end if;
  update public.booked_trips
  set status = 'accepted', updated_at = now()
  where id = p_trip_id
  returning * into trip;
  update public.ride_offers set status = 'accepted' where trip_id = p_trip_id;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.driver_decline_ride(p_trip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
begin
  if (public.current_app_role() = 'driver') is not true then
    raise exception 'only a driver can decline' using errcode = '42501';
  end if;
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null or trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.status is distinct from 'grace' then
    raise exception 'decline is only inside the grace window' using errcode = 'P0001';
  end if;
  update public.booked_trips
  set status = 'driver_declined', updated_at = now()
  where id = p_trip_id
  returning * into trip;
  update public.ride_offers set status = 'declined' where trip_id = p_trip_id;
  delete from public.driver_assignment_locks where trip_id = p_trip_id;
  delete from public.rider_presence where trip_id = p_trip_id;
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
  meters := 6371000 * 2 * asin(sqrt(
    power(sin(radians(trip.pickup_lat - fix.latitude) / 2), 2)
    + cos(radians(fix.latitude)) * cos(radians(trip.pickup_lat))
    * power(sin(radians(trip.pickup_lng - fix.longitude) / 2), 2)
  ));
  if meters > 150 then
    raise exception 'arrived counts only at the pickup' using errcode = 'P0001';
  end if;
  update public.booked_trips
  set status = 'arrived', updated_at = now()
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
begin
  perform public.promote_grace_if_due(p_trip_id);
  select * into trip from public.booked_trips where id = p_trip_id for update;
  if trip.id is null then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.rider_user_id is distinct from uid and trip.driver_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if trip.status not in ('arrived', 'accepted', 'en_route', 'grace') then
    raise exception 'ride cannot start' using errcode = 'P0001';
  end if;
  update public.booked_trips
  set status = 'in_trip', updated_at = now()
  where id = p_trip_id
  returning * into trip;
  delete from public.rider_presence where trip_id = p_trip_id;
  return public.trip_public_json(trip);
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
      set charged_cents = quoted_total_cents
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

create or replace function public.publish_rider_presence(p_trip_id uuid, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
begin
  if (public.current_app_role() = 'rider') is not true then
    raise exception 'only a rider can publish rider location' using errcode = '42501';
  end if;
  select * into trip from public.booked_trips where id = p_trip_id;
  if trip.id is null or trip.rider_user_id is distinct from uid then
    raise exception 'ride not found' using errcode = '42501';
  end if;
  if public.trip_shares_location(trip.status) is not true then
    delete from public.rider_presence where rider_user_id = uid;
    return;
  end if;
  insert into public.rider_presence (rider_user_id, trip_id, latitude, longitude, updated_at)
  values (uid, p_trip_id, p_lat, p_lng, now())
  on conflict (rider_user_id) do update
    set trip_id = excluded.trip_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = now();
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
  insert into public.driver_presence (driver_user_id, latitude, longitude)
  values (uid, p_lat, p_lng)
  on conflict (driver_user_id) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude;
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
  if trip.status is distinct from 'in_trip' and trip.status is distinct from 'rider_cancelled' then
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
      updated_at = now()
  where id = p_trip_id
  returning * into trip;

  update public.ride_offers set status = 'closed' where trip_id = p_trip_id;
  delete from public.driver_assignment_locks where trip_id = p_trip_id;
  delete from public.rider_presence where trip_id = p_trip_id;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.mark_ride_settled(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.booked_trips set settled = true, updated_at = now() where id = p_trip_id;
end;
$$;

create or replace function public.read_active_trip()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  trip public.booked_trips%rowtype;
begin
  select * into trip
  from public.booked_trips
  where (rider_user_id = uid or driver_user_id = uid)
    and public.trip_is_active(status)
  order by updated_at desc
  limit 1;
  if trip.id is not null then
    perform public.promote_grace_if_due(trip.id);
    select * into trip from public.booked_trips where id = trip.id;
  end if;
  return public.trip_public_json(trip);
end;
$$;

create or replace function public.read_driver_offer()
returns public.ride_offers
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := public.require_signed_in();
  offer public.ride_offers%rowtype;
begin
  if (public.current_app_role() = 'driver') is not true then
    raise exception 'only a driver can read offers' using errcode = '42501';
  end if;
  select * into offer
  from public.ride_offers
  where driver_user_id = uid
    and status = 'open'
  order by created_at desc
  limit 1;
  if offer.id is not null then
    perform public.promote_grace_if_due(offer.trip_id);
    select * into offer from public.ride_offers where id = offer.id;
  end if;
  return offer;
end;
$$;

-- Privileges: revoke default grants, then grant only what each role needs.
revoke all on table public.operator_ride_settings from public, anon, authenticated;
revoke all on table public.ride_quotes from public, anon, authenticated;
revoke all on table public.ride_offers from public, anon, authenticated;
revoke all on table public.rider_presence from public, anon, authenticated;
revoke all on table public.driver_assignment_locks from public, anon, authenticated;
revoke all on table public.booked_trips from public, anon, authenticated;
revoke all on table public.trip_live_driver from public, anon, authenticated;
revoke all on table public.trip_live_rider from public, anon, authenticated;

grant select on table public.operator_ride_settings to authenticated;
grant select on table public.ride_offers to authenticated;
grant select on table public.trip_live_driver to authenticated;
grant select on table public.trip_live_rider to authenticated;
grant select on table public.rider_trip_driver to authenticated;

grant select, insert, update, delete on table public.ride_quotes to service_role;
grant select, insert, update, delete on table public.ride_offers to service_role;
grant select, insert, update, delete on table public.booked_trips to service_role;
grant select, insert, update, delete on table public.rider_presence to service_role;
grant select, insert, update, delete on table public.driver_assignment_locks to service_role;
grant select on table public.operator_ride_settings to service_role;
grant select, insert, update, delete on table public.receipts to service_role;
grant select, insert on table public.driver_earnings to service_role;

revoke all on function public.trip_is_active(text) from public, anon, authenticated;
revoke all on function public.trip_shares_location(text) from public, anon, authenticated;
revoke all on function public.ride_settings() from public, anon, authenticated;
revoke all on function public.set_operator_ride_settings(boolean, boolean) from public, anon, authenticated;
revoke all on function public.require_signed_in() from public, anon, authenticated;
revoke all on function public.trip_public_json(public.booked_trips) from public, anon, authenticated;
revoke all on function public.promote_grace_if_due(uuid) from public, anon, authenticated;
revoke all on function public.store_ride_quotes(jsonb) from public, anon, authenticated;
revoke all on function public.book_quoted_ride(uuid) from public, anon, authenticated;
revoke all on function public.driver_accept_ride(uuid) from public, anon, authenticated;
revoke all on function public.driver_decline_ride(uuid) from public, anon, authenticated;
revoke all on function public.driver_mark_arrived(uuid) from public, anon, authenticated;
revoke all on function public.start_ride(uuid) from public, anon, authenticated;
revoke all on function public.cancel_ride(uuid) from public, anon, authenticated;
revoke all on function public.publish_rider_presence(uuid, double precision, double precision) from public, anon, authenticated;
revoke all on function public.pilot_simulate_driver(uuid, double precision, double precision) from public, anon, authenticated;
revoke all on function public.complete_ride_record(uuid, uuid, integer, integer, integer, integer, integer, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.mark_ride_settled(uuid) from public, anon, authenticated;
revoke all on function public.read_active_trip() from public, anon, authenticated;
revoke all on function public.read_driver_offer() from public, anon, authenticated;

grant execute on function public.trip_is_active(text) to authenticated, service_role;
grant execute on function public.trip_shares_location(text) to authenticated, service_role;
grant execute on function public.ride_settings() to authenticated, service_role;
grant execute on function public.set_operator_ride_settings(boolean, boolean) to authenticated;
grant execute on function public.book_quoted_ride(uuid) to authenticated;
grant execute on function public.driver_accept_ride(uuid) to authenticated;
grant execute on function public.driver_decline_ride(uuid) to authenticated;
grant execute on function public.driver_mark_arrived(uuid) to authenticated;
grant execute on function public.start_ride(uuid) to authenticated;
grant execute on function public.cancel_ride(uuid) to authenticated;
grant execute on function public.publish_rider_presence(uuid, double precision, double precision) to authenticated;
grant execute on function public.pilot_simulate_driver(uuid, double precision, double precision) to authenticated;
grant execute on function public.read_active_trip() to authenticated;
grant execute on function public.read_driver_offer() to authenticated;
grant execute on function public.store_ride_quotes(jsonb) to service_role;
grant execute on function public.complete_ride_record(uuid, uuid, integer, integer, integer, integer, integer, jsonb, jsonb, text) to service_role;
grant execute on function public.mark_ride_settled(uuid) to service_role;
grant execute on function public.promote_grace_if_due(uuid) to service_role;
grant execute on function public.trip_public_json(public.booked_trips) to service_role;

-- Realtime for offers, trips, and current points.
do $$
begin
  begin
    alter publication supabase_realtime add table public.booked_trips;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.ride_offers;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.driver_presence;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.rider_presence;
  exception when duplicate_object then null;
  end;
end;
$$;

alter table public.booked_trips replica identity full;
alter table public.ride_offers replica identity full;
alter table public.driver_presence replica identity full;
alter table public.rider_presence replica identity full;
