-- Public operator competition layer for one operator deployment.
-- Discovery and fee disclosure are public. Quote requests are not stored.
-- A driver busy lock uses the same one-row-per-key rule as fleet cars.
-- Money stays integer cents. The directory fee is 0.

create table public.operator_public_profile (
  operator_id text primary key check (operator_id ~ '^[a-z0-9-]{1,64}$'),
  name text not null check (length(trim(name)) > 0),
  region text not null check (length(trim(region)) > 0),
  service_area_name text not null check (length(trim(service_area_name)) > 0),
  south double precision not null,
  west double precision not null,
  north double precision not null,
  east double precision not null,
  quote_url text not null,
  app_url text not null,
  handoff_url text not null,
  signing_public_key text not null check (length(trim(signing_public_key)) > 0),
  rating_milli integer check (rating_milli is null or (rating_milli >= 0 and rating_milli <= 5000)),
  review_count integer not null default 0 check (review_count >= 0),
  directory_fee_cents integer not null default 0 check (directory_fee_cents = 0),
  updated_at timestamptz not null default now(),
  constraint operator_public_profile_bounds check (south <= north and west <= east)
);

create table public.operator_fee_disclosure (
  operator_id text primary key references public.operator_public_profile (operator_id) on delete cascade,
  human_trip_fee_cents integer not null check (human_trip_fee_cents >= 0),
  autonomous_trip_fee_cents integer check (autonomous_trip_fee_cents is null or autonomous_trip_fee_cents >= 0),
  margin_ppm integer not null default 0 check (margin_ppm >= 0 and margin_ppm <= 50000),
  currency text not null default 'USD' check (currency = 'USD'),
  updated_at timestamptz not null default now()
);

create table public.operator_directory_peers (
  operator_id text primary key check (operator_id ~ '^[a-z0-9-]{1,64}$'),
  name text not null check (length(trim(name)) > 0),
  region text not null,
  discovery_url text not null,
  app_url text not null
);

create table public.driver_operator_presence (
  driver_user_id uuid primary key references auth.users (id) on delete cascade,
  identity_key text not null check (length(trim(identity_key)) > 0),
  online boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.driver_busy_locks (
  identity_key text primary key,
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  operator_id text not null,
  ride_id text not null,
  held_at timestamptz not null default now()
);

create or replace view public.public_operator_directory
with (security_invoker = true) as
select
  profile.operator_id,
  profile.name,
  profile.region,
  profile.service_area_name,
  profile.south,
  profile.west,
  profile.north,
  profile.east,
  profile.quote_url,
  profile.app_url,
  profile.handoff_url,
  profile.signing_public_key,
  profile.rating_milli,
  profile.review_count,
  profile.directory_fee_cents,
  fees.human_trip_fee_cents,
  fees.autonomous_trip_fee_cents,
  fees.margin_ppm,
  fees.currency
from public.operator_public_profile profile
join public.operator_fee_disclosure fees on fees.operator_id = profile.operator_id;

alter table public.operator_public_profile enable row level security;
alter table public.operator_fee_disclosure enable row level security;
alter table public.operator_directory_peers enable row level security;
alter table public.driver_operator_presence enable row level security;
alter table public.driver_busy_locks enable row level security;

create policy operator_public_profile_read on public.operator_public_profile
  for select to anon, authenticated
  using (true);

create policy operator_public_profile_write on public.operator_public_profile
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy operator_fee_disclosure_read on public.operator_fee_disclosure
  for select to anon, authenticated
  using (true);

create policy operator_fee_disclosure_write on public.operator_fee_disclosure
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy operator_directory_peers_read on public.operator_directory_peers
  for select to anon, authenticated
  using (true);

create policy operator_directory_peers_write on public.operator_directory_peers
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy driver_operator_presence_own on public.driver_operator_presence
  for all to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver')
  with check (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_busy_locks_own_read on public.driver_busy_locks
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create or replace function public.hold_driver_busy(p_identity_key text, p_operator_id text, p_ride_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  existing public.driver_busy_locks%rowtype;
  bound_key text;
begin
  if public.current_app_role() is distinct from 'driver' then
    raise exception 'driver busy lock refused' using errcode = '42501';
  end if;
  if p_identity_key is null or length(trim(p_identity_key)) = 0 then
    raise exception 'identity key required' using errcode = '22023';
  end if;
  if p_operator_id is null or length(trim(p_operator_id)) = 0 or p_ride_id is null or length(trim(p_ride_id)) = 0 then
    raise exception 'operator and ride are required' using errcode = '22023';
  end if;
  select identity_key into bound_key
  from public.driver_operator_presence
  where driver_user_id = auth.uid();
  if bound_key is null or bound_key <> p_identity_key then
    raise exception 'identity key refused' using errcode = '42501';
  end if;
  begin
    insert into public.driver_busy_locks (identity_key, driver_user_id, operator_id, ride_id)
    values (p_identity_key, auth.uid(), p_operator_id, p_ride_id);
    return true;
  exception
    when unique_violation then
      select * into existing from public.driver_busy_locks where identity_key = p_identity_key;
      return existing.operator_id = p_operator_id
        and existing.ride_id = p_ride_id
        and existing.driver_user_id = auth.uid();
  end;
end;
$$;

create or replace function public.release_driver_busy(p_identity_key text, p_operator_id text, p_ride_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_app_role() is distinct from 'driver' then
    raise exception 'driver busy lock refused' using errcode = '42501';
  end if;
  delete from public.driver_busy_locks
  where identity_key = p_identity_key
    and driver_user_id = auth.uid()
    and operator_id = p_operator_id
    and ride_id = p_ride_id;
end;
$$;

revoke all on function public.hold_driver_busy(text, text, text) from public;
revoke all on function public.release_driver_busy(text, text, text) from public;
grant execute on function public.hold_driver_busy(text, text, text) to authenticated;
grant execute on function public.release_driver_busy(text, text, text) to authenticated;

grant select on public.operator_public_profile to anon, authenticated;
grant select on public.operator_fee_disclosure to anon, authenticated;
grant select on public.operator_directory_peers to anon, authenticated;
grant select on public.public_operator_directory to anon, authenticated;
grant insert, update, delete on public.operator_public_profile to authenticated;
grant insert, update, delete on public.operator_fee_disclosure to authenticated;
grant insert, update, delete on public.operator_directory_peers to authenticated;
grant select, insert, update, delete on public.driver_operator_presence to authenticated;
grant select on public.driver_busy_locks to authenticated;

insert into public.operator_public_profile (
  operator_id, name, region, service_area_name, south, west, north, east,
  quote_url, app_url, handoff_url, signing_public_key, rating_milli, review_count
) values (
  'open-rideshare',
  'Open Rideshare',
  'us-ca',
  'San Diego',
  32.53, -117.28, 33.05, -116.85,
  'https://rides.example.com/v1/public/quote',
  'https://rides.example.com/',
  'https://rides.example.com/',
  'MCowBQYDK2VwAyEAmHkj8llltFsra08tZfgGLzEKxUzltFeLAk3XmeU6ULE=',
  4800,
  420
);

insert into public.operator_fee_disclosure (
  operator_id, human_trip_fee_cents, autonomous_trip_fee_cents, margin_ppm
) values (
  'open-rideshare', 86, null, 0
);
