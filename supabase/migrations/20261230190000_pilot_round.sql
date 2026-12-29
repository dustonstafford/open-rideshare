-- Final live-ride round: presence stays fresh across the heartbeat, approximate
-- routing runs only in pilot mode, simulated presence clears when a trip closes,
-- and a zero-amount trip is marked settled.

alter table public.operator_ride_settings
  alter column presence_fresh_seconds set default 90;

update public.operator_ride_settings
set presence_fresh_seconds = 90
where id = 1
  and presence_fresh_seconds = 30;

alter table public.booked_trips
  add column if not exists approximate_routing boolean not null default false;

alter table public.receipts
  add column if not exists approximate_routing boolean not null default false;

create or replace function public.presence_is_fresh(p_updated_at timestamptz)
returns boolean
language sql
stable
as $$
  select p_updated_at is not null
    and p_updated_at >= now() - make_interval(secs => coalesce(
      (select presence_fresh_seconds from public.operator_ride_settings where id = 1),
      90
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
  if coalesce(current_setting('rides.clear_pilot_simulate', true), '') = '1' then
    new.simulated := false;
  elsif coalesce(current_setting('rides.pilot_simulate', true), '') is distinct from '1' then
    if tg_op = 'INSERT' then
      new.simulated := false;
    else
      new.simulated := old.simulated;
    end if;
  end if;
  if tg_op = 'UPDATE'
    and old.simulated is true
    and pilot is true
    and coalesce(current_setting('rides.pilot_simulate', true), '') is distinct from '1'
    and coalesce(current_setting('rides.clear_pilot_simulate', true), '') is distinct from '1' then
    new.latitude := old.latitude;
    new.longitude := old.longitude;
    new.simulated := true;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.clear_driver_simulation(p_driver uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_driver is null then
    return;
  end if;
  perform set_config('rides.clear_pilot_simulate', '1', true);
  update public.driver_presence
  set simulated = false
  where driver_user_id = p_driver
    and simulated is true;
  perform set_config('rides.clear_pilot_simulate', '', true);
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
  approximate boolean;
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

  select pilot_mode,
         pilot_mode is true and approximate_pilot_routing is true
    into pilot, approximate
  from public.operator_ride_settings
  where id = 1;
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
    pickup_seconds, ride_seconds, grace_ends_at, rider_first_name, car_label, route_polyline,
    approximate_routing
  ) values (
    uid, quote.driver_user_id, 'grace', quote.pickup_label, quote.dropoff_label,
    quote.id, quote.pickup_lat, quote.pickup_lng, quote.dropoff_lat, quote.dropoff_lng,
    quote.total_cents, quote.operator_fee_cents, quote.driver_share_cents, quote.locked_quote,
    quote.pickup_seconds, quote.ride_seconds, now() + make_interval(secs => grace),
    rider_name, quote.make || ' ' || quote.model, quote.route_polyline,
    coalesce(approximate, false)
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
  perform public.clear_driver_simulation(trip.driver_user_id);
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
  perform public.clear_driver_simulation(trip.driver_user_id);
  return public.trip_public_json(trip);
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
    if coalesce(trip.charged_cents, 0) < 1 and trip.settled is not true then
      update public.booked_trips
      set settled = true, updated_at = now()
      where id = p_trip_id
      returning * into trip;
    end if;
    perform public.clear_driver_simulation(trip.driver_user_id);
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
    quoted_total_cents, hold_release_cents, tip_cents, driver_lines, operator_lines,
    approximate_routing
  ) values (
    p_receipt_id, trip.rider_user_id, now(), trip.pickup_label, trip.dropoff_label, coalesce(p_car, trip.car_label),
    p_quoted_total_cents, coalesce(p_hold_release_cents, 0), 0, p_driver_lines, p_operator_lines,
    coalesce(trip.approximate_routing, false)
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
      settled = p_charged_cents < 1,
      settlement_pending = false,
      updated_at = now()
  where id = p_trip_id
  returning * into trip;

  update public.ride_offers set status = 'closed' where trip_id = p_trip_id;
  delete from public.driver_assignment_locks where trip_id = p_trip_id;
  delete from public.rider_presence where trip_id = p_trip_id;
  perform public.clear_driver_simulation(trip.driver_user_id);
  return public.trip_public_json(trip);
end;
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
  if p_approximate_pilot_routing is true
    and coalesce((select pilot_mode from public.operator_ride_settings where id = 1), false) is not true then
    raise exception 'approximate routing needs pilot mode' using errcode = 'P0001';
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

revoke all on function public.clear_driver_simulation(uuid) from public, anon, authenticated;
grant execute on function public.clear_driver_simulation(uuid) to service_role;
