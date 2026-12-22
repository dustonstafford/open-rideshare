-- An approved fleet must keep current insurance and a signed dispatch agreement.
-- Deleting or invalidating either one pauses the fleet. Permits stay a region
-- checkpoint: the `none` region needs none, so SQL does not require them.

create or replace function public.pause_fleet_if_unqualified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fleet uuid;
begin
  fleet := coalesce(new.fleet_id, old.fleet_id);
  update public.fleets
  set status = 'paused'
  where id = fleet
    and status = 'approved'
    and (
      not public.fleet_insurance_current(fleet)
      or not public.fleet_dispatch_agreement_recorded(fleet)
    );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger fleet_insurance_hold_approval
  after insert or update or delete on public.fleet_insurance
  for each row execute function public.pause_fleet_if_unqualified();

create trigger fleet_dispatch_agreement_hold_approval
  after insert or update or delete on public.fleet_dispatch_agreements
  for each row execute function public.pause_fleet_if_unqualified();

revoke all on function public.pause_fleet_if_unqualified() from public, anon, authenticated;

-- Approval already calls this helper. Insurance has the matching grant.
grant execute on function public.fleet_dispatch_agreement_recorded(uuid) to authenticated;
