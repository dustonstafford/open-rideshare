-- App roles on the Supabase JWT claim `app_role`.
-- rider: a signed-in person who has not applied to drive.
-- pending_driver: applied, not approved. No /drive data.
-- driver: approved. May read a column-limited offer, own earnings, and hotspots of 5+.
-- An operator role is not in this enum yet.

create type public.app_role as enum ('rider', 'pending_driver', 'driver');

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'rider'
);

alter table public.profiles enable row level security;

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'app_role', '')::public.app_role,
    (select role from public.profiles where user_id = auth.uid()),
    'rider'::public.app_role
  );
$$;

create policy profiles_read_own on public.profiles
  for select to authenticated
  using (user_id = auth.uid());

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null
);

create table public.saved_rides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  pickup_label text not null,
  dropoff_label text not null,
  depart_at timestamptz not null
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null
);

create table public.rider_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  summary text not null
);

create table public.trip_offers (
  id uuid primary key default gen_random_uuid(),
  rider_user_id uuid not null,
  rider_first_name text not null,
  rating numeric,
  review_count integer not null,
  pickup_label text not null,
  dropoff_label text not null,
  rider_email text,
  payment_hint text,
  saved_place_label text
);

create table public.driver_earnings (
  id uuid primary key default gen_random_uuid(),
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  cents integer not null
);

create table public.hotspots (
  area_id text primary key,
  rider_count integer not null check (rider_count >= 0),
  saved_ride_count integer not null check (saved_ride_count >= 0)
);

alter table public.saved_places enable row level security;
alter table public.saved_rides enable row level security;
alter table public.payments enable row level security;
alter table public.rider_history enable row level security;
alter table public.trip_offers enable row level security;
alter table public.driver_earnings enable row level security;
alter table public.hotspots enable row level security;

-- Own rider rows only. A driver reading these is their own account, not another rider's.
create policy saved_places_own on public.saved_places
  for select to authenticated
  using (user_id = auth.uid());

create policy saved_rides_own on public.saved_rides
  for select to authenticated
  using (user_id = auth.uid());

create policy payments_own on public.payments
  for select to authenticated
  using (user_id = auth.uid());

create policy rider_history_own on public.rider_history
  for select to authenticated
  using (user_id = auth.uid());

-- The base offer row holds email, payment, and saved-place text. No client role may read it.
create policy trip_offers_none on public.trip_offers
  for select to authenticated
  using (false);

create policy driver_earnings_own on public.driver_earnings
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy hotspots_aggregated on public.hotspots
  for select to authenticated
  using (public.current_app_role() = 'driver' and rider_count >= 5);

-- Column-limited offer. security_invoker is off so the view can read past the base deny,
-- and the WHERE clause still requires the driver role.
create view public.driver_offers
with (security_invoker = false) as
select
  id,
  rider_first_name,
  rating,
  review_count,
  pickup_label,
  dropoff_label
from public.trip_offers
where public.current_app_role() = 'driver';

revoke all on public.trip_offers from anon, authenticated;
grant select on public.driver_offers to authenticated;
grant select on public.hotspots to authenticated;
grant select on public.saved_places to authenticated;
grant select on public.saved_rides to authenticated;
grant select on public.payments to authenticated;
grant select on public.rider_history to authenticated;
grant select on public.driver_earnings to authenticated;
grant select on public.profiles to authenticated;
