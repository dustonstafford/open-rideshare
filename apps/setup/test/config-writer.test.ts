import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyOperatorPatch, extractOperatorFields } from '../src/lib/config-writer.ts'
import { realConfig } from './repo.ts'

const source = readFileSync(realConfig(), 'utf8')

function jwt(role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify({ role })).toString('base64url')
  return `${header}.${body}.sig`
}

describe('operator config writer', () => {
  it('reads the public fields the wizard is allowed to edit', () => {
    const fields = extractOperatorFields(source)
    expect(fields.appName).toBe('Open Rideshare')
    expect(fields.regionId).toBe('us-ca')
    expect(fields.google).toBe(true)
    expect(fields.apple).toBe(false)
    expect(fields.opsPlacement).toBe('subdomain')
  })

  it('updates brand, region, sign-in, and the public Stripe key without touching the rest', () => {
    const next = applyOperatorPatch(source, {
      appName: 'Harbor Ride',
      shortName: 'Harbor',
      colors: { accent: '#0F6E56', onAccent: '#FFFFFF', splash: '#10211C' },
      region: 'none',
      serviceArea: { name: 'San Diego', description: 'City pickups', timezone: 'America/Los_Angeles' },
      service: { timezone: 'America/Los_Angeles' },
      auth: { providers: { google: false, emailMagicLink: true, apple: true }, googleClientId: '123456789012-abc.apps.googleusercontent.com' },
      payments: { stripePublishableKey: 'pk_test_example' },
      maps: { tiles: 'protomaps', routing: 'osrm', search: 'nominatim' },
    })
    expect(next).toContain("appName: 'Harbor Ride'")
    expect(next).toContain("accent: '#0F6E56'")
    expect(next).toContain("region: 'none'")
    expect(next).toContain('apple: true')
    expect(next).toContain("stripePublishableKey: 'pk_test_example'")
    expect(next).toContain("tiles: 'protomaps'")
    expect(next).toContain("routing: 'osrm'")
    expect(next).toContain("search: 'nominatim'")
    expect(next).toContain('Do not put a Stripe secret key')
    expect(next).toContain('operatorSiteBase')
    expect(next).not.toContain('sk_test_')
    expect(next).not.toContain('service_role')
  })

  it('leaves the file unchanged when the patch is empty', () => {
    expect(applyOperatorPatch(source, {})).toBe(source)
  })

  it('refuses a Stripe secret, a live key, and a service-role JWT', () => {
    expect(() => applyOperatorPatch(source, { payments: { stripePublishableKey: 'sk_test_OR_WIZARD_SENTINEL' } })).toThrow(/secret/i)
    expect(() => applyOperatorPatch(source, { payments: { stripePublishableKey: 'pk_live_example' } })).toThrow(/test/i)
    expect(() => applyOperatorPatch(source, { auth: { supabaseAnonKey: jwt('service_role') } })).toThrow(/anon|secret/i)
    expect(() => applyOperatorPatch(source, { maps: { tiles: 'pk.eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.signature1' } })).toThrow(/API keys|secret/i)
    const anon = applyOperatorPatch(source, { auth: { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: jwt('anon') } })
    expect(anon).toContain(jwt('anon'))
    expect(anon).not.toContain('service_role')
  })
})
