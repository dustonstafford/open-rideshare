import { describe, expect, it } from 'vitest'
import {
  FOLDING_WHEELCHAIR_REQUIRED,
  defaultVehicleAccess,
  setWheelchairAccessible,
  vehicleMatchesWav,
  wavClaim,
} from './vehicle'

describe('wheelchair-accessible vehicle', () => {
  it('defaults the ramp or lift off and a folding wheelchair on', () => {
    const vehicle = defaultVehicleAccess()
    expect(vehicle.wheelchairAccessible).toBe(false)
    expect(vehicle.wavVerified).toBe(false)
    expect(vehicle.carriesFoldingWheelchair).toBe(true)
    expect(FOLDING_WHEELCHAIR_REQUIRED).toBe(false)
    expect(wavClaim(vehicle)).toBe('off')
  })

  it('keeps a new claim pending until an operator verifies it', () => {
    const pending = setWheelchairAccessible(defaultVehicleAccess(), true)
    expect(wavClaim(pending)).toBe('pending')
    expect(pending.wavVerified).toBe(false)
    expect(vehicleMatchesWav(pending, true)).toBe(false)
    const verified = { ...pending, wavVerified: true }
    expect(wavClaim(verified)).toBe('verified')
    expect(vehicleMatchesWav(verified, true)).toBe(true)
    expect(wavClaim(setWheelchairAccessible(verified, false))).toBe('off')
  })
})
