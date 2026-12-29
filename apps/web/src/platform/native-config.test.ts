import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'

describe('native wrap config', () => {
  it('bundles the local web build and does not point at a remote server', () => {
    const source = readFileSync(resolve(process.cwd(), 'capacitor.config.ts'), 'utf8')
    expect(source).toContain("webDir: 'dist'")
    expect(source).not.toMatch(/server:\s*\{[^}]*url:/)
    expect(source).toContain('useLegacyBridge: true')
  })

  it('keeps provider secrets out of operator config', () => {
    const packed = JSON.stringify(operator)
    expect(packed).not.toMatch(/service_role|sk_live_|sk_test_|STRIPE_SECRET|BEGIN PRIVATE KEY/)
    expect(operator.push.enabled).toBe(false)
    expect(operator.push.registerUrl).toBe('')
  })
})
