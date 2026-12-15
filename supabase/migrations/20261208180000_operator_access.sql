-- Operator staff access.
-- The role is app_metadata.operator_role on the Supabase JWT: operator_admin or operator_support.
-- app_metadata is written with the service role. A client cannot set it through user_metadata.
-- Every operator read and write also requires aal2 (Supabase TOTP). aal1 cannot see these rows.
-- This is separate from public.app_role, which stays rider, pending_driver, and driver.
--
-- Example, run with the service role, for one staff account:
--   update auth.users
--   set raw_app_meta_data = raw_app_meta_data || '{"operator_role":"operator_admin"}'::jsonb
--   where id = '<user uuid>';

create or replace function public.operator_role()
returns text
language sql
stable
as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'operator_role', '');
$$;

create or replace function public.is_operator()
returns boolean
language sql
stable
as $$
  select public.operator_role() in ('operator_admin', 'operator_support')
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create or replace function public.is_operator_admin()
returns boolean
language sql
stable
as $$
  select public.operator_role() = 'operator_admin'
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

revoke all on function public.operator_role() from public;
revoke all on function public.is_operator() from public;
revoke all on function public.is_operator_admin() from public;
grant execute on function public.operator_role() to authenticated;
grant execute on function public.is_operator() to authenticated;
grant execute on function public.is_operator_admin() to authenticated;

create table public.operator_rates (
  id uuid primary key default gen_random_uuid(),
  floor_per_mile_cents integer not null check (floor_per_mile_cents >= 0),
  updated_at timestamptz not null default now()
);

create table public.operator_fees (
  id uuid primary key default gen_random_uuid(),
  booking_fee_cents integer not null check (booking_fee_cents >= 0),
  updated_at timestamptz not null default now()
);

create table public.driver_approvals (
  id uuid primary key default gen_random_uuid(),
  driver_user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'approved', 'declined')),
  decided_at timestamptz
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  summary text not null,
  status text not null check (status in ('open', 'resolved')),
  opened_at timestamptz not null default now()
);

create table public.operator_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  operator_role text not null,
  action text not null,
  target text not null,
  record_id uuid,
  at timestamptz not null default now()
);

alter table public.operator_rates enable row level security;
alter table public.operator_fees enable row level security;
alter table public.driver_approvals enable row level security;
alter table public.disputes enable row level security;
alter table public.operator_audit enable row level security;

create policy operator_rates_read on public.operator_rates
  for select to authenticated
  using (public.is_operator());

create policy operator_rates_insert on public.operator_rates
  for insert to authenticated
  with check (public.is_operator_admin());

create policy operator_rates_update on public.operator_rates
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy operator_fees_read on public.operator_fees
  for select to authenticated
  using (public.is_operator());

create policy operator_fees_insert on public.operator_fees
  for insert to authenticated
  with check (public.is_operator_admin());

create policy operator_fees_update on public.operator_fees
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy driver_approvals_read on public.driver_approvals
  for select to authenticated
  using (public.is_operator());

create policy driver_approvals_update on public.driver_approvals
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy disputes_read on public.disputes
  for select to authenticated
  using (public.is_operator());

create policy disputes_update on public.disputes
  for update to authenticated
  using (public.is_operator_admin())
  with check (public.is_operator_admin());

create policy operator_audit_read on public.operator_audit
  for select to authenticated
  using (public.is_operator());

-- Privileged changes insert one audit row from the trigger. Clients have no insert grant.
create or replace function public.log_operator_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  role_claim text := coalesce(public.operator_role(), '');
begin
  if auth.role() = 'authenticated' then
    if role_claim <> 'operator_admin' or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
      raise exception 'operator change refused';
    end if;
  end if;
  insert into public.operator_audit (actor_id, operator_role, action, target, record_id)
  values (
    auth.uid(),
    case when role_claim <> '' then role_claim else coalesce(auth.role(), 'database') end,
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id)
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.log_operator_change() from public;

create trigger operator_rates_audit
  after insert or update on public.operator_rates
  for each row execute function public.log_operator_change();

create trigger operator_fees_audit
  after insert or update on public.operator_fees
  for each row execute function public.log_operator_change();

create trigger driver_approvals_audit
  after update on public.driver_approvals
  for each row execute function public.log_operator_change();

create trigger disputes_audit
  after update on public.disputes
  for each row execute function public.log_operator_change();

revoke all on public.operator_rates from anon, authenticated;
revoke all on public.operator_fees from anon, authenticated;
revoke all on public.driver_approvals from anon, authenticated;
revoke all on public.disputes from anon, authenticated;
revoke all on public.operator_audit from anon, authenticated;

grant select, insert, update on public.operator_rates to authenticated;
grant select, insert, update on public.operator_fees to authenticated;
grant select, update on public.driver_approvals to authenticated;
grant select, update on public.disputes to authenticated;
grant select on public.operator_audit to authenticated;
