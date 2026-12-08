-- Wheelchair access on the driver's own vehicle.
-- wheelchair_accessible is the driver's claim and defaults off.
-- wav_verified is set only after an operator confirms the ramp or lift.
-- Drivers can update the claim and the folding-wheelchair flag. They cannot update wav_verified.
-- carries_folding_wheelchair is a separate flag and defaults on.
-- Uses the same app_role claim as 20261208120000_app_roles.sql.

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_user_id uuid not null unique references auth.users (id) on delete cascade,
  wheelchair_accessible boolean not null default false,
  wav_verified boolean not null default false,
  carries_folding_wheelchair boolean not null default true
);

alter table public.vehicles enable row level security;

create policy vehicles_own on public.vehicles
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy vehicles_insert_own on public.vehicles
  for insert to authenticated
  with check (
    driver_user_id = auth.uid()
    and public.current_app_role() = 'driver'
    and wav_verified = false
  );

create policy vehicles_update_own on public.vehicles
  for update to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver')
  with check (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

revoke all on public.vehicles from anon, authenticated;
grant select, insert on public.vehicles to authenticated;
grant update (wheelchair_accessible, carries_folding_wheelchair) on public.vehicles to authenticated;
