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
})
