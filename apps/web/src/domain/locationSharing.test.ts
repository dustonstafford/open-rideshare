import { describe, expect, it } from 'vitest'
import { locationSharing } from './locationSharing'

describe('location sharing', () => {
  it('shares both locations until pickup and stops the share when the ride starts', () => {
    expect(locationSharing('to-pickup')).toEqual({ riderPhone: true, driver: true })
    expect(locationSharing('on-trip')).toEqual({ riderPhone: false, driver: false })
  })
})
