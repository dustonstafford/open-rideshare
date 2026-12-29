import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('supabase role policies', () => {
  it('limits the driver offer view and hotspot rows', () => {
    const sql = readFileSync(resolve(process.cwd(), '../../supabase/migrations/20261208120000_app_roles.sql'), 'utf8')
    expect(sql).toContain("enum ('rider', 'pending_driver', 'driver')")
    expect(sql).toContain('using (false)')
    expect(sql).toContain('rider_count >= 5')
    const view = sql.slice(sql.indexOf('create view public.driver_offers'))
    expect(view).toContain('rider_first_name')
    expect(view).toContain('pickup_label')
    expect(view).toContain('dropoff_label')
    expect(view).not.toContain('rider_email')
    expect(view).not.toContain('payment_hint')
    expect(view).not.toContain('saved_place_label')
  })

  it('stores the wheelchair claim on the driver vehicle and keeps verification off that grant', () => {
    const sql = readFileSync(
      resolve(process.cwd(), '../../supabase/migrations/20261208140000_vehicle_access.sql'),
      'utf8',
    )
    expect(sql).toContain('wheelchair_accessible boolean not null default false')
    expect(sql).toContain('wav_verified boolean not null default false')
    expect(sql).toContain('carries_folding_wheelchair boolean not null default true')
    expect(sql).toContain("public.current_app_role() = 'driver'")
    expect(sql).toContain('driver_user_id = auth.uid()')
    expect(sql).toContain('grant update (wheelchair_accessible, carries_folding_wheelchair)')
    expect(sql).not.toContain('grant update (wav_verified')
    expect(sql).toContain('wav_verified = false')
  })

  it('keeps one latest driver presence row with tight read and write rules', () => {
    const sql = readFileSync(
      resolve(process.cwd(), '../../supabase/migrations/20261230010000_driver_presence.sql'),
      'utf8',
    )
    expect(sql).toContain('driver_user_id uuid primary key')
    expect(sql).toContain('driver_user_id = auth.uid()')
    expect(sql).toContain('public.is_operator()')
    expect(sql).toContain('matching_online_driver_presence')
    expect(sql).toContain('expire_stale_driver_presence')
    expect(sql).toContain('revoke all on table public.driver_presence from public, anon, authenticated')
    expect(sql).toContain('revoke all on function public.touch_driver_presence() from public, anon, authenticated')
    expect(sql).toContain('public.is_operator()')
    expect(sql).toContain('updated_at >= now() - public.driver_presence_stale_after()')
    const trigger = sql.slice(sql.indexOf('create or replace function public.touch_driver_presence'))
    expect(trigger.slice(0, trigger.indexOf('create trigger'))).not.toContain('expire_stale_driver_presence')
    expect(sql).not.toContain('history')
  })

  it('keeps live ride writes off the client and leaves pilot mode off', () => {
    const sql = readFileSync(
      resolve(process.cwd(), '../../supabase/migrations/20261230120000_live_rides.sql'),
      'utf8',
    )
    expect(sql).toContain('pilot_mode boolean not null default false')
    expect(sql).toContain('ledger_only_settlement boolean not null default false')
    expect(sql).toContain('revoke all on table public.ride_quotes from public, anon, authenticated')
    expect(sql).toContain('revoke all on table public.booked_trips from public, anon, authenticated')
    expect(sql).toContain('revoke all on function public.book_quoted_ride(uuid) from public, anon, authenticated')
    expect(sql).toContain('revoke all on function public.complete_ride_record(uuid, uuid, integer, integer, integer, integer, integer, jsonb, jsonb, text) from public, anon, authenticated')
    expect(sql).toContain('public.is_operator_admin() is not true')
    expect(sql).toContain('if pilot is not true')
    expect(sql).toContain('pg_advisory_xact_lock')
    expect(sql).not.toContain('grant select on table public.booked_trips to authenticated')
  })

  it('keeps the live ride review guards on the server', () => {
    const sql = readFileSync(
      resolve(process.cwd(), '../../supabase/migrations/20261230180000_live_rides_review.sql'),
      'utf8',
    )
    expect(sql).toContain('trip_shares_location(t.status)')
    expect(sql).toContain('the ride starts only after arrival')
    expect(sql).toContain('consumed_at = now()')
    expect(sql).toContain('settlement_pending = true')
    expect(sql).toContain('if trip.receipt_id is not null then')
    expect(sql).toContain('approximate_pilot_routing boolean not null default false')
    expect(sql).toContain("interval '30 minutes'")
    expect(sql).toContain('revoke all on function public.claim_ride_quote_slot() from public, anon, authenticated')
    expect(sql).toContain('grant update (seats) on public.vehicles to authenticated')
    expect(sql).toContain('keep_pilot_simulation')
    expect(sql).toContain('match-photos')
  })

  it('keeps presence freshness longer than the heartbeat and gates approximate routing on pilot mode', () => {
    const sql = readFileSync(
      resolve(process.cwd(), '../../supabase/migrations/20261230190000_pilot_round.sql'),
      'utf8',
    )
    expect(sql).toContain('alter column presence_fresh_seconds set default 90')
    expect(sql).toContain('approximate routing needs pilot mode')
    expect(sql).toContain('clear_driver_simulation')
    expect(sql).toContain('settled = p_charged_cents < 1')
    expect(sql).toContain('approximate_routing boolean not null default false')
  })
})
