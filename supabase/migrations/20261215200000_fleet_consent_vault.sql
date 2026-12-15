-- Driverless consent, the California TCP number, a DMV review date, and
-- webhook signing secrets referenced by Supabase Vault name.
-- The secret value is not a column. Money stays integer cents.

alter table public.fleets
  add column tcp_number text,
  add column webhook_secret_name text,
  add constraint fleets_tcp_number_text check (tcp_number is null or length(trim(tcp_number)) > 0),
  add constraint fleets_webhook_secret_name_ref check (
    webhook_secret_name is null or webhook_secret_name !~ '^whsec_'
  );

comment on column public.fleets.webhook_secret_name is
  'Name of the current webhook signing secret in Supabase Vault. The secret value is not stored here.';

comment on column public.fleets.tcp_number is
  'TCP number for a California driverless fleet. The software stores it and does not look it up.';

alter table public.fleet_permits
  add column expiry_source text not null default 'printed'
  check (expiry_source in ('printed', 'review'));

comment on column public.fleet_permits.expiry_source is
  'printed uses the date on the permit. review is the operator date when a DMV deployment permit prints no expiry.';

create or replace function public.fleet_permit_review_window()
returns trigger
language plpgsql
as $$
begin
  if new.expiry_source = 'review' and new.expires_on > (current_date + interval '1 year')::date then
    raise exception 'a review date can be at most 1 year out' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger fleet_permits_review_window
  before insert or update on public.fleet_permits
  for each row
  execute function public.fleet_permit_review_window();

create table public.fleet_webhook_secrets (
  id uuid primary key default gen_random_uuid(),
  fleet_id uuid not null references public.fleets (id) on delete cascade,
  secret_name text not null,
  retires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint fleet_webhook_secrets_name_ref check (secret_name !~ '^whsec_'),
  unique (secret_name)
);

create unique index fleet_webhook_one_current
  on public.fleet_webhook_secrets (fleet_id)
  where retires_at is null;

comment on table public.fleet_webhook_secrets is
  'Vault names for webhook signing secrets. A rotated name stays listed until retires_at, 24 hours after rotation. The secret value lives in Supabase Vault.';

alter table public.fleet_ratings
  add column automatic boolean not null default false;

alter table public.fleet_ratings
  alter column rider_id drop not null;

alter table public.fleet_ratings
  add constraint fleet_ratings_automatic_shape check (
    (automatic = true and rider_id is null)
    or (automatic = false and rider_id is not null)
  );

create unique index fleet_ratings_one_cancel
  on public.fleet_ratings (trip_id)
  where automatic;

drop policy fleet_ratings_insert_own on public.fleet_ratings;

create policy fleet_ratings_insert_own on public.fleet_ratings
  for insert to authenticated
  with check (rider_id = auth.uid() and automatic = false);

create table public.rider_driverless_consent (
  rider_id uuid primary key references auth.users (id) on delete cascade,
  agreed_at timestamptz not null
);

comment on table public.rider_driverless_consent is
  'One agree tap before a rider''s first driverless ride. agreed_at is the time of that tap.';

alter table public.fleet_webhook_secrets enable row level security;
alter table public.rider_driverless_consent enable row level security;

revoke all on public.fleet_webhook_secrets from anon, authenticated;
revoke all on public.rider_driverless_consent from anon, authenticated;

grant select on public.fleet_webhook_secrets to authenticated;
grant select, insert on public.rider_driverless_consent to authenticated;

create policy fleet_webhook_secrets_read on public.fleet_webhook_secrets
  for select to authenticated
  using (public.is_operator());

create policy rider_driverless_consent_read on public.rider_driverless_consent
  for select to authenticated
  using (rider_id = auth.uid());

create policy rider_driverless_consent_insert on public.rider_driverless_consent
  for insert to authenticated
  with check (rider_id = auth.uid());

do $$
begin
  create extension if not exists supabase_vault;
exception
  when others then
    raise notice 'supabase_vault is not available: %', sqlerrm;
end
$$;

create or replace function public.fleet_webhook_secret(secret_name text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  found text;
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'webhook secrets are not readable here' using errcode = '42501';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'supabase vault is not installed' using errcode = '55000';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
    into found
    using secret_name;
  return found;
end;
$$;

revoke all on function public.fleet_webhook_secret(text) from public;
revoke all on function public.fleet_webhook_secret(text) from anon;
revoke all on function public.fleet_webhook_secret(text) from authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.fleet_webhook_secret(text) to service_role;
  end if;
end
$$;
