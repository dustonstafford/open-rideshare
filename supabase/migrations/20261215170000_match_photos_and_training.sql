-- After a human match the rider sees the driver's photo and the vehicle photo.
-- Training is a completion flag and a date. There is no certificate.
-- Collecting a registration card stays optional, so this migration does not add one.
-- Research from a legal first pass, not legal advice.

alter table public.driver_profiles
  add column photo_path text,
  add column training_completed boolean not null default false,
  add column training_completed_on date,
  add constraint driver_profiles_training_pair check (
    (training_completed = true and training_completed_on is not null)
    or (training_completed = false and training_completed_on is null)
  );

comment on column public.driver_profiles.photo_path is
  'Driver photo shown to the matched rider. Not on the fare list.';
comment on column public.driver_profiles.training_completed is
  'Per-driver training completion. There is no certificate file.';
comment on column public.driver_profiles.training_completed_on is
  'Date the driver finished training. Null until then.';

alter table public.vehicles
  add column photo_path text;

comment on column public.vehicles.photo_path is
  'Vehicle photo shown to the matched rider, with the plate. Not on the fare list.';

grant update (photo_path) on public.vehicles to authenticated;

create or replace function public.guard_driver_training()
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
    new.training_completed := false;
    new.training_completed_on := null;
    return new;
  end if;
  new.training_completed := old.training_completed;
  new.training_completed_on := old.training_completed_on;
  return new;
end;
$$;

revoke all on function public.guard_driver_training() from public, anon, authenticated;

create trigger driver_profiles_guard_training
  before insert or update on public.driver_profiles
  for each row execute function public.guard_driver_training();

create or replace function public.record_driver_training(target uuid, completed_on date)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_operator_admin() then
    raise exception 'operator change refused';
  end if;
  if completed_on is null then
    update public.driver_profiles
    set training_completed = false,
        training_completed_on = null
    where user_id = target;
  else
    update public.driver_profiles
    set training_completed = true,
        training_completed_on = completed_on
    where user_id = target;
  end if;
  if not found then
    raise exception 'driver missing';
  end if;
end;
$$;

revoke all on function public.record_driver_training(uuid, date) from public, anon;
grant execute on function public.record_driver_training(uuid, date) to authenticated;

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
  and t.status in ('booked', 'completed');

create or replace view public.operator_driver_review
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
  v.carries_folding_wheelchair,
  d.training_completed,
  d.training_completed_on,
  d.photo_path as driver_photo_path,
  v.photo_path as vehicle_photo_path
from public.profiles p
left join public.driver_profiles d on d.user_id = p.user_id
left join public.vehicles v on v.driver_user_id = p.user_id
where public.is_operator();
