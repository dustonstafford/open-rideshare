-- Latest online position for each driver. One row, overwritten in place.
-- Going offline deletes the row. Reads ignore a stale row. Cleanup runs from
-- matching and from an optional scheduler. This is not a location trail.
-- A driver writes only their own row. Operators at aal2 and authorized matching can read others.

create table public.driver_presence (
  driver_user_id uuid primary key references auth.users (id) on delete cascade,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  updated_at timestamptz not null default now()
);

alter table public.driver_presence enable row level security;

create or replace function public.driver_presence_stale_after()
returns interval
language sql
immutable
as $$
  select interval '2 minutes';
$$;

create or replace function public.expire_stale_driver_presence()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  delete from public.driver_presence
  where updated_at < now() - public.driver_presence_stale_after();
  get diagnostics removed = row_count;
  return removed;
end;
$$;

create or replace function public.touch_driver_presence()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger driver_presence_touch
before insert or update on public.driver_presence
for each row execute function public.touch_driver_presence();

create policy driver_presence_own_select on public.driver_presence
  for select to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_presence_own_write on public.driver_presence
  for insert to authenticated
  with check (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_presence_own_update on public.driver_presence
  for update to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver')
  with check (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_presence_own_delete on public.driver_presence
  for delete to authenticated
  using (driver_user_id = auth.uid() and public.current_app_role() = 'driver');

create policy driver_presence_operator_select on public.driver_presence
  for select to authenticated
  using (
    public.is_operator()
    and updated_at >= now() - public.driver_presence_stale_after()
  );

create or replace function public.matching_online_driver_presence()
returns table (
  driver_user_id uuid,
  latitude double precision,
  longitude double precision,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.expire_stale_driver_presence();
  return query
    select presence.driver_user_id, presence.latitude, presence.longitude, presence.updated_at
    from public.driver_presence presence
    where presence.updated_at >= now() - public.driver_presence_stale_after();
end;
$$;

revoke all on table public.driver_presence from public, anon, authenticated;
grant select, insert, update, delete on table public.driver_presence to authenticated;
grant select on table public.driver_presence to service_role;

revoke all on function public.driver_presence_stale_after() from public, anon;
grant execute on function public.driver_presence_stale_after() to authenticated, service_role;

revoke all on function public.touch_driver_presence() from public, anon, authenticated;

revoke all on function public.expire_stale_driver_presence() from public, anon, authenticated;
grant execute on function public.expire_stale_driver_presence() to service_role;

revoke all on function public.matching_online_driver_presence() from public, anon, authenticated;
grant execute on function public.matching_online_driver_presence() to service_role;
