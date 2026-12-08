import { describe, expect, it } from 'vitest'
import { canRead } from '../auth/access'
import { roleFromDriverStatus } from '../auth/roles'
import { driveGuard, pathForDrive } from './drive'

describe('drive route guard', () => {
  it('sends a rider and a pending applicant away from /drive', () => {
    expect(driveGuard('rider', '/drive')).toEqual({ allowed: false, redirect: '/' })
    expect(driveGuard('pending_driver', '/drive/earnings')).toEqual({ allowed: false, redirect: '/' })
    expect(driveGuard('rider', '/drive/rates')).toEqual({ allowed: false, redirect: '/' })
  })

  it('lets an approved driver open the drive tree and rejects an unknown drive path', () => {
    expect(driveGuard('driver', '/drive')).toEqual({ allowed: true, page: 'home' })
    expect(driveGuard('driver', pathForDrive('earnings'))).toEqual({ allowed: true, page: 'earnings' })
    expect(driveGuard('driver', '/drive/nope')).toEqual({ allowed: false, redirect: '/' })
    expect(driveGuard('rider', '/')).toEqual({ allowed: true, page: null })
  })

  it('maps approval status onto the role claim', () => {
    expect(roleFromDriverStatus('none')).toBe('rider')
    expect(roleFromDriverStatus('pending')).toBe('pending_driver')
    expect(roleFromDriverStatus('approved')).toBe('driver')
  })
})

describe('row policies', () => {
  it('hides other riders from a driver and hides the full offer row from everyone', () => {
    expect(canRead({ role: 'driver', table: 'saved_rides', actorId: 'driver-1', ownerId: 'rider-2' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'payments', actorId: 'driver-1', ownerId: 'rider-2' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'rider_history', actorId: 'driver-1', ownerId: 'rider-2' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'saved_places', actorId: 'driver-1', ownerId: 'rider-2' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'trip_offers', actorId: 'driver-1' })).toBe(false)
    expect(canRead({ role: 'rider', table: 'trip_offers', actorId: 'rider-2' })).toBe(false)
    expect(canRead({ role: 'pending_driver', table: 'driver_offers', actorId: 'p-1' })).toBe(false)
  })

  it('shows a driver the limited offer, own earnings, and hotspots of 5 or more', () => {
    expect(canRead({ role: 'driver', table: 'driver_offers', actorId: 'driver-1' })).toBe(true)
    expect(canRead({ role: 'driver', table: 'driver_earnings', actorId: 'driver-1', ownerId: 'driver-1' })).toBe(true)
    expect(canRead({ role: 'driver', table: 'driver_earnings', actorId: 'driver-1', ownerId: 'driver-2' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'hotspots', actorId: 'driver-1', hotspotRiders: 5 })).toBe(true)
    expect(canRead({ role: 'driver', table: 'hotspots', actorId: 'driver-1', hotspotRiders: 4 })).toBe(false)
    expect(canRead({ role: 'rider', table: 'hotspots', actorId: 'rider-1', hotspotRiders: 8 })).toBe(false)
  })

  it('lets a person read only their own rider records', () => {
    expect(canRead({ role: 'rider', table: 'payments', actorId: 'rider-1', ownerId: 'rider-1' })).toBe(true)
    expect(canRead({ role: 'rider', table: 'saved_rides', actorId: 'rider-1', ownerId: 'rider-9' })).toBe(false)
    expect(canRead({ role: 'driver', table: 'saved_rides', actorId: 'driver-1', ownerId: 'driver-1' })).toBe(true)
  })

})
