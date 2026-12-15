import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readEnv, writeEnv } from '../src/lib/env.ts'
import { redact } from '../src/lib/redact.ts'
import { handleApi } from '../src/server.ts'
import { deployEnvironment } from '../src/lib/wizard.ts'
import { saveState, withStep, initialState } from '../src/lib/state.ts'
import { assertAnswersHaveNoSecrets, saveAdmin } from '../src/lib/wizard.ts'
import { tempRepo, trackedFiles } from './repo.ts'

const SENTINEL = 'sk_test_OR_WIZARD_SENTINEL'
const now = '2026-12-15T00:00:00.000Z'

describe('secret handling', () => {
  it('keeps secrets out of every tracked file', () => {
    const root = tempRepo()
    writeEnv(root, {
      STRIPE_SECRET_KEY: SENTINEL,
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_OR_WIZARD_SERVICE',
      SETUP_ADMIN_PASSWORD: 'correct-horse-battery',
    })
    const state = withStep(initialState(now), 'connect', 'in_progress', now, { summary: 'Token saved' })
    saveState(root, state)
    writeEnv(root, { SETUP_ADMIN_PASSWORD: 'another-horse-battery-9' })
    saveAdmin({ root, now: () => new Date(now) }, {
      email: 'ada@example.com',
      password: 'another-horse-battery-9',
      confirm: 'another-horse-battery-9',
      signIn: { google: true, emailMagicLink: true, apple: false },
    })

    const tracked = trackedFiles(root)
    expect(tracked).not.toContain('.env')
    expect(tracked.some((file) => file.startsWith('.setup/'))).toBe(false)
    const visible = tracked.map((file) => readFileSync(join(root, file), 'utf8')).join('\n')
    expect(visible).not.toContain(SENTINEL)
    expect(visible).not.toContain('sb_secret_OR_WIZARD_SERVICE')
    expect(visible).not.toContain('another-horse-battery-9')
    expect(visible).not.toContain('correct-horse-battery')
    expect(readEnv(root).get('STRIPE_SECRET_KEY')).toBe(SENTINEL)
    expect(execFileSync('git', ['check-ignore', '.env'], { cwd: root, encoding: 'utf8' }).trim()).toBe('.env')
  })

  it('does not return secrets from the local API', async () => {
    const root = tempRepo()
    writeEnv(root, { STRIPE_SECRET_KEY: SENTINEL, SETUP_ADMIN_PASSWORD: 'another-horse-battery-9' })
    saveAdmin({ root, now: () => new Date(now) }, {
      email: 'ada@example.com',
      password: 'another-horse-battery-9',
      confirm: 'another-horse-battery-9',
      signIn: { google: false, emailMagicLink: true, apple: false },
    })
    const reply = await handleApi('GET', new URL('http://127.0.0.1:4179/api/bootstrap'), {}, { root }, 4179)
    const body = JSON.stringify(reply.body)
    expect(body).not.toContain(SENTINEL)
    expect(body).not.toContain('another-horse-battery-9')
    expect(body).toContain('ada@example.com')
  })

  it('redacts known values and refuses secrets in an answers file', () => {
    expect(redact(`failed ${SENTINEL}`, [SENTINEL])).toBe('failed [redacted]')
    expect(() => assertAnswersHaveNoSecrets(JSON.stringify({ password: SENTINEL }))).toThrow(/answers file/)
    expect(() => assertAnswersHaveNoSecrets(JSON.stringify({ brand: { appName: 'Harbor Ride' } }))).not.toThrow()
    expect(() => assertAnswersHaveNoSecrets(JSON.stringify({ maps: { tiles: 'pk.eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.signature1' } }))).toThrow(/answers file/)
  })

  it('strips admin and service-role secrets from the static deploy environment', () => {
    const root = tempRepo()
    writeEnv(root, {
      STRIPE_SECRET_KEY: SENTINEL,
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_OR_WIZARD_SERVICE',
      CLOUDFLARE_API_TOKEN: 'cf_token_OR_WIZARD_HOST',
      SETUP_ADMIN_PASSWORD: 'another-horse-battery-9',
    })
    const state = initialState(now)
    state.host = { provider: 'cloudflare', connected: true, accountLabel: 'Example' }
    saveState(root, state)
    const env = deployEnvironment(root)
    expect(env.CLOUDFLARE_API_TOKEN).toBe('cf_token_OR_WIZARD_HOST')
    expect(env.STATIC_HOST).toBe('cloudflare')
    expect(env.STRIPE_SECRET_KEY).toBeUndefined()
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined()
    expect(env.SETUP_ADMIN_PASSWORD).toBeUndefined()
  })
})
