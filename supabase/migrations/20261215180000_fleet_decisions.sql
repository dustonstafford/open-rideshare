-- Self-driving fleet records for one operator's database.
-- A fleet may be online for several operators. Each operator has its own database,
-- so the unique car key stops a second booking inside this database.
-- Cross-operator double booking is enforced by the matching lock at assignment.
-- Money stays integer cents. Rider ratings and complaints do not run the operator-admin audit trigger.

alter table public.operator_fees
  add column autonomous_booking_fee_cents integer
  check (autonomous_booking_fee_cents is null or autonomous_booking_fee_cents >= 0);

create table public.fleets (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended', 'paused')),
  created_at timestamptz not null default now()
);

create table public.fleet_insurance (
  fleet_id uuid primary key references public.fleets (id) on delete cascade,
  policy_number text not null check (length(trim(policy_number)) > 0),
  expires_on date not null
);

create table public.fleet_permits (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  label text not null check (length(trim(label)) > 0),
  permit_id text not null check (length(trim(permit_id)) > 0),
  expires_on date not null
);

create table public.fleet_vehicles (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  name text not null,
  online boolean not null default false
);

create table public.fleet_car_assignments (
  car_key text primary key,
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  vehicle_id text not null,
  operator_id text not null,
  ride_id text not null,
  assigned_at timestamptz not null default now()
);

create table public.fleet_incidents (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  summary text not null check (length(trim(summary)) > 0),
  occurred_at timestamptz not null,
  reported_at timestamptz,
  constraint fleet_incidents_reported_after check (reported_at is null or reported_at >= occurred_at)
);

create table public.fleet_ratings (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  trip_id text not null,
  rider_id uuid not null,
  stars integer not null check (stars between 1 and 5),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (trip_id, rider_id)
);

create table public.fleet_complaints (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  rider_id uuid not null,
  trip_id text,
  body text not null check (length(trim(body)) > 0),
  owner text not null default 'fleet' check (owner in ('fleet', 'operator')),
  opened_at timestamptz not null default now()
);

create or replace function public.fleet_insurance_current(fleet uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.fleet_insurance insurance
    where insurance.fleet_id = fleet
      and length(trim(insurance.policy_number)) > 0
      and insurance.expires_on >= (timezone('utc', now()))::date
  );
$$;

create or replace function public.guard_fleet_approval()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'approved' and not public.fleet_insurance_current(new.id) then
    raise exception 'fleet insurance is required before approval' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger fleets_require_insurance
  before insert or update of status on public.fleets
  for each row execute function public.guard_fleet_approval();

create or replace function public.fleet_incident_overdue(occurred_at timestamptz, reported_at timestamptz, now_at timestamptz default now())
returns boolean
language sql
immutable
as $$
  select coalesce(reported_at, now_at) > occurred_at + interval '24 hours';
$$;

alter table public.fleets enable row level security;
alter table public.fleet_insurance enable row level security;
alter table public.fleet_permits enable row level security;
alter table public.fleet_vehicles enable row level security;
alter table public.fleet_car_assignments enable row level security;
alter table public.fleet_incidents enable row level security;
alter table public.fleet_ratings enable row level security;
alter table public.fleet_complaints enable row level security;

create policy fleets_read on public.fleets
  for select to authenticated
  using (public.is_operator());

create policy fleets_insert on public.fleets
  for insert to authenticated
  with check (public.is_operator_admin());

create policy fleets_update on public.fleets
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_insurance_read on public.fleet_insurance
  for select to authenticated
  using (public.is_operator());

create policy fleet_insurance_write on public.fleet_insurance
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_permits_read on public.fleet_permits
  for select to authenticated
  using (public.is_operator());

create policy fleet_permits_write on public.fleet_permits
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_vehicles_read on public.fleet_vehicles
  for select to authenticated
  using (public.is_operator());

create policy fleet_vehicles_write on public.fleet_vehicles
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_assignments_read on public.fleet_car_assignments
  for select to authenticated
  using (public.is_operator());

create policy fleet_assignments_write on public.fleet_car_assignments
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_incidents_read on public.fleet_incidents
  for select to authenticated
  using (public.is_operator());

create policy fleet_incidents_write on public.fleet_incidents
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy fleet_ratings_read_own on public.fleet_ratings
  for select to authenticated
  using (rider_id = auth.uid() or public.is_operator());

create policy fleet_ratings_insert_own on public.fleet_ratings
  for insert to authenticated
  with check (rider_id = auth.uid());

create policy fleet_complaints_read on public.fleet_complaints
  for select to authenticated
  using (rider_id = auth.uid() or public.is_operator());

create policy fleet_complaints_insert on public.fleet_complaints
  for insert to authenticated
  with check (rider_id = auth.uid() and owner = 'fleet');

create policy fleet_complaints_takeover on public.fleet_complaints
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

revoke all on public.fleets from anon, authenticated;
revoke all on public.fleet_insurance from anon, authenticated;
revoke all on public.fleet_permits from anon, authenticated;
revoke all on public.fleet_vehicles from anon, authenticated;
revoke all on public.fleet_car_assignments from anon, authenticated;
revoke all on public.fleet_incidents from anon, authenticated;
revoke all on public.fleet_ratings from anon, authenticated;
revoke all on public.fleet_complaints from anon, authenticated;

grant select, insert, update on public.fleets to authenticated;
grant select, insert, update, delete on public.fleet_insurance to authenticated;
grant select, insert, update, delete on public.fleet_permits to authenticated;
grant select, insert, update, delete on public.fleet_vehicles to authenticated;
grant select, insert, update, delete on public.fleet_car_assignments to authenticated;
grant select, insert, update, delete on public.fleet_incidents to authenticated;
grant select, insert on public.fleet_ratings to authenticated;
grant select, insert, update on public.fleet_complaints to authenticated;

revoke all on function public.fleet_insurance_current(uuid) from public;
revoke all on function public.guard_fleet_approval() from public;
revoke all on function public.fleet_incident_overdue(timestamptz, timestamptz, timestamptz) from public;
grant execute on function public.fleet_insurance_current(uuid) to authenticated;
grant execute on function public.fleet_incident_overdue(timestamptz, timestamptz, timestamptz) to authenticated;
