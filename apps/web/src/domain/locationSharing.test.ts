import { describe, expect, it } from 'vitest'
import { locationSharing } from './locationSharing'

describe('location sharing', () => {
  it('shares the phone only until pickup and keeps the driver on the map', () => {
    expect(locationSharing('to-pickup')).toEqual({ riderPhone: true, driver: true })
    expect(locationSharing('on-trip')).toEqual({ riderPhone: false, driver: true })
  })
})
