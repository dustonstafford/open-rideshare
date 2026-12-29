import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'

describe('push config', () => {
  it('stays off and carries no provider secret', () => {
    expect(operator.push.enabled).toBe(false)
    expect(operator.push.registerUrl).toBe('')
    expect(JSON.stringify(operator.push)).not.toMatch(/AIza|BEGIN PRIVATE KEY|service_role|sk_live|sk_test/)
  })
})
