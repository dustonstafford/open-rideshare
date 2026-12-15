import { describe, expect, it } from 'vitest'
import { ratingTarget, riderCommandNote } from './avRide'

describe('autonomous ride copy', () => {
  it('attaches a rating to the fleet', () => {
    expect(ratingTarget({ vehicleKind: 'autonomous', fleetName: 'Northline', car: 'Northline S4' })).toEqual({
      title: 'Rate this fleet',
      lede: 'Northline',
      note: 'This rating is for the fleet, not a person.',
    })
    expect(ratingTarget({ vehicleKind: 'human', car: 'Honda Civic' }).title).toBe('Rate your driver')
  })

  it('names the fleet command that was sent', () => {
    expect(riderCommandNote('unlock')).toMatch(/Unlock/)
    expect(riderCommandNote('emergency')).toMatch(/911/)
    expect(riderCommandNote('help')).toMatch(/assistance/)
  })
})
