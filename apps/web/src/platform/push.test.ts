import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'
import { announceRideNotice, lockScreenBody, subscribeRideNotices } from './push'

describe('push config', () => {
  it('stays off and carries no provider secret', () => {
    expect(operator.push.enabled).toBe(false)
    expect(operator.push.registerUrl).toBe('')
    expect(JSON.stringify(operator.push)).not.toMatch(/AIza|BEGIN PRIVATE KEY|service_role|sk_live|sk_test/)
  })
})

describe('ride notices', () => {
  it('keeps rider names off the lock-screen body', () => {
    expect(
      lockScreenBody({
        kind: 'ride-offer',
        title: 'Ride offer',
        body: 'Jamie · $22.10',
      }),
    ).toBe('A ride offer is waiting.')
  })

  it('shows an in-app toast in the foreground and skips a second system notice', async () => {
    const seen: string[] = []
    const stop = subscribeRideNotices((notice) => seen.push(notice.body))
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    await announceRideNotice({ kind: 'ride-offer', title: 'Ride offer', body: 'Jamie · $22.10' })
    expect(seen).toEqual(['Jamie · $22.10'])
    stop()
  })
})
