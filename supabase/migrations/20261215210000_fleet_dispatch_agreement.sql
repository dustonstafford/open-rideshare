-- A signed dispatch agreement is required before a fleet is approved,
-- in addition to permits and insurance. The row stores a file reference,
-- the signed date, and the two parties. The uploaded file is not a column.

create table public.fleet_dispatch_agreements (
  fleet_id uuid primary key references public.fleets (id) on delete cascade,
  file_ref text not null check (
    length(trim(file_ref)) between 1 and 240
    and file_ref !~* '^data:'
  ),
  signed_on date not null,
  fleet_party text not null check (length(trim(fleet_party)) between 1 and 80),
  operator_party text not null check (length(trim(operator_party)) between 1 and 80)
);

comment on table public.fleet_dispatch_agreements is
  'File reference, signed date, and parties for the fleet-operator dispatch agreement. The file bytes are not stored.';

create or replace function public.guard_dispatch_signed_date()
returns trigger
language plpgsql
as $$
begin
  if new.signed_on > (timezone('utc', now()))::date then
    raise exception 'a signed date cannot be in the future' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger fleet_dispatch_agreements_signed_date
  before insert or update of signed_on on public.fleet_dispatch_agreements
  for each row execute function public.guard_dispatch_signed_date();

create or replace function public.fleet_dispatch_agreement_recorded(fleet uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.fleet_dispatch_agreements agreement
    where agreement.fleet_id = fleet
      and length(trim(agreement.file_ref)) > 0
      and length(trim(agreement.fleet_party)) > 0
      and length(trim(agreement.operator_party)) > 0
      and agreement.signed_on <= (timezone('utc', now()))::date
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
  if new.status = 'approved' and not public.fleet_dispatch_agreement_recorded(new.id) then
    raise exception 'a signed dispatch agreement is required before approval' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

alter table public.fleet_dispatch_agreements enable row level security;

create policy fleet_dispatch_agreements_read on public.fleet_dispatch_agreements
  for select to authenticated
  using (public.is_operator());

create policy fleet_dispatch_agreements_write on public.fleet_dispatch_agreements
  for all to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

revoke all on public.fleet_dispatch_agreements from anon, authenticated;
grant select, insert, update, delete on public.fleet_dispatch_agreements to authenticated;

revoke all on function public.guard_dispatch_signed_date() from public;
revoke all on function public.fleet_dispatch_agreement_recorded(uuid) from public;
revoke all on function public.guard_fleet_approval() from public;
