import { describe, expect, it } from 'vitest'
import { initialState, loadState, normalizeState, resumeStep, saveState, skipStep, withStep } from '../src/lib/state.ts'
import { tempRepo } from './repo.ts'
import { appleSignInWarning } from '../src/lib/validators.ts'
import { regionChoices } from '../src/lib/regions.ts'

const now = '2026-12-15T00:00:00.000Z'

describe('wizard step state', () => {
  it('starts on admin with every step pending', () => {
    const state = initialState(now)
    expect(state.current).toBe('admin')
    expect(state.steps.admin.status).toBe('pending')
    expect(state.steps.launch.status).toBe('pending')
    expect(resumeStep(state)).toBe('admin')
  })

  it('skips a step and resumes on the next open one', () => {
    const skipped = skipStep(initialState(now), 'admin', now)
    expect(skipped.steps.admin.status).toBe('skipped')
    expect(skipped.current).toBe('connect')
    const done = withStep(skipped, 'connect', 'done', now, { summary: 'Ready' })
    expect(done.current).toBe('brand')
    expect(resumeStep(done)).toBe('brand')
  })

  it('keeps an error on the same step and stores it without a secret', () => {
    const failed = withStep(initialState(now), 'connect', 'error', now, {
      error: 'Stripe rejected sk_test_OR_WIZARD_SENTINEL',
    }, ['sk_test_OR_WIZARD_SENTINEL'])
    expect(failed.current).toBe('connect')
    expect(failed.steps.connect.status).toBe('error')
    expect(failed.steps.connect.error).toBe('Stripe rejected [redacted]')
    expect(JSON.stringify(failed)).not.toContain('OR_WIZARD_SENTINEL')
  })

  it('round-trips through normalize and drops nothing the wizard needs to resume', () => {
    const saved = withStep(initialState(now), 'admin', 'in_progress', now, { summary: 'Credentials saved' })
    saved.admin = { ...saved.admin, email: 'ada@example.com', credentialsStored: true }
    const again = normalizeState(JSON.parse(JSON.stringify(saved)) as unknown, now)
    expect(again.admin.email).toBe('ada@example.com')
    expect(again.steps.admin.status).toBe('in_progress')
    expect(again.admin.credentialsStored).toBe(true)
  })

  it('resumes from disk after a skip and keeps an error on that step', () => {
    const root = tempRepo()
    const skipped = skipStep(initialState(now), 'admin', now)
    const failed = withStep(skipped, 'connect', 'error', now, { error: 'Host token was rejected.' })
    saveState(root, failed)
    const loaded = loadState(root, now)
    expect(loaded.steps.admin.status).toBe('skipped')
    expect(loaded.steps.connect.status).toBe('error')
    expect(loaded.steps.connect.error).toBe('Host token was rejected.')
    expect(loaded.current).toBe('connect')
    expect(resumeStep(loaded)).toBe('connect')
    expect(JSON.stringify(loaded)).not.toMatch(/sk_test_|sb_secret_/)
  })

  it('warns when Google is offered without Apple, and not for email alone', () => {
    expect(appleSignInWarning({ google: true, apple: false })).toMatch(/Sign in with Apple/)
    expect(appleSignInWarning({ google: false, apple: false })).toBeNull()
    expect(appleSignInWarning({ google: true, apple: true })).toBeNull()
  })

  it('lists the registered regions and shows which modules each one turns on', () => {
    expect(regionChoices().map((region) => region.id)).toEqual(['us-ca', 'none'])
    expect(regionChoices().find((region) => region.id === 'us-ca')?.note).toMatch(/driverWage, insurance, backgroundCheck/)
    expect(regionChoices().find((region) => region.id === 'none')?.note).toMatch(/No compliance modules are on/)
  })
})
