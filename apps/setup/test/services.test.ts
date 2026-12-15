import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStripeSecret } from '../src/lib/stripe.ts'
import { migrationFiles, selectSupabaseKeys, projectCreateBody } from '../src/lib/supabase.ts'
import { validateGoogleClientId } from '../src/lib/validators.ts'
import { storeChecklist, deployArgs } from '../src/lib/launch.ts'
import { verifyTotp, totpCode } from '../src/lib/totp.ts'

describe('connected services', () => {
  it('checks a Stripe test secret and refuses a live key before calling Stripe', async () => {
    await expect(checkStripeSecret('sk_live_not_used', fetch)).rejects.toThrow(/test mode/i)
    const fetchImpl = (async () => new Response(JSON.stringify({ id: 'acct_123', livemode: false }), { status: 200 })) as typeof fetch
    await expect(checkStripeSecret('sk_test_example', fetchImpl)).resolves.toEqual({ id: 'acct_123' })
  })

  it('keeps the service-role key out of the public key selection', () => {
    const keys = selectSupabaseKeys(
      [
        { name: 'anon', api_key: 'anon-public' },
        { name: 'service_role', api_key: 'service-secret' },
      ],
      'abcdefghij',
    )
    expect(keys.publicKey).toBe('anon-public')
    expect(keys.privilegedKey).toBe('service-secret')
    expect(keys.url).toBe('https://abcdefghij.supabase.co')
    expect(JSON.stringify(projectCreateBody({
      name: 'Open Rideshare',
      organizationSlug: 'example',
      dbPassword: 'not-logged',
      regionGroup: 'americas',
    })).includes('desired_instance_size')).toBe(false)
  })

  it('validates a Google client id and blocks the iOS checklist when Apple is off', () => {
    expect(validateGoogleClientId('123456789012-abcdef.apps.googleusercontent.com')).toBeNull()
    expect(validateGoogleClientId('sk_test_nope')).toMatch(/client ID|secret/)
    const checklist = storeChecklist({ google: true, emailMagicLink: true, apple: false })
    expect(checklist.find((item) => item.id === 'apple-sign-in')?.blocked).toBe(true)
    expect(checklist.find((item) => item.id === 'no-upload')?.label).toMatch(/does not upload/)
    expect(deployArgs()).toContain('scripts/deploy-static.ts')
  })

  it('lists the SQL migrations in filename order', () => {
    const dir = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url))
    const files = migrationFiles(dir)
    expect(files.map((file) => file.name)).toEqual([...files.map((file) => file.name)].sort())
    expect(files.length).toBeGreaterThan(0)
    expect(files.every((file) => file.sql.length > 0)).toBe(true)
  })

  it('keeps store templates free of private keys and keeps the store workflow off pull requests', () => {
    const root = fileURLToPath(new URL('../', import.meta.url))
    const names = walk(join(root, 'templates'))
    const text = names.map((file) => readFileSync(file, 'utf8')).join('\n')
    expect(text).toContain('ENV.fetch')
    expect(text).not.toMatch(/BEGIN [A-Z ]*PRIVATE KEY/)
    expect(text).not.toMatch(/sk_(test|live)_/)
    const workflow = readFileSync(fileURLToPath(new URL('../../../.github/workflows/store-release.yml', import.meta.url)), 'utf8')
    expect(workflow).toContain('workflow_dispatch')
    expect(workflow).not.toContain('pull_request')
    expect(workflow).not.toMatch(/BEGIN [A-Z ]*PRIVATE KEY/)
  })

  it('accepts the current authenticator code and rejects a different one', () => {
    const secret = 'JBSWY3DPEHPK3PXP'
    const at = 1_700_000_000_000
    const code = totpCode(secret, at)
    expect(verifyTotp(secret, code, at)).toBe(true)
    expect(verifyTotp(secret, code === '000000' ? '111111' : '000000', at)).toBe(false)
  })
})

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}
