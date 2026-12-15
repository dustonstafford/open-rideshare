import { describe, expect, it } from 'vitest'
import { recordSignedAgreement } from './agreement.js'
import { InMemoryFleetGateway } from '../src/memory.js'
import { oneYearOut, reviewDateError } from '../src/permitExpiry.js'
import type { Clock, ServiceAreaPolygon } from '../src/types.js'

const now = new Date('2026-12-15T12:00:00.000Z')

const area: ServiceAreaPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  ],
}

class ManualClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms)
  }
}

describe('DMV review date', () => {
  it('allows today through one year out, including a leap day', () => {
    expect(oneYearOut(now)).toBe('2027-12-15')
    expect(reviewDateError('2026-12-15', now)).toBeNull()
    expect(reviewDateError('2027-12-15', now)).toBeNull()
    expect(reviewDateError('2027-12-16', now)).toMatch(/1 year/)
    expect(reviewDateError('2026-12-14', now)).toMatch(/past/)
    expect(reviewDateError('soon', now)).toMatch(/calendar date/)
    const leap = new Date('2024-02-29T00:00:00.000Z')
    expect(oneYearOut(leap)).toBe('2025-02-28')
    expect(reviewDateError('2025-02-28', leap)).toBeNull()
    expect(reviewDateError('2025-03-01', leap)).toMatch(/1 year/)
  })

  it('stores the TCP number and uses a review date as the expiry', () => {
    const clock = new ManualClock(now)
    const server = new InMemoryFleetGateway({ regionId: 'us-ca', clock })
    const created = server.createFleet({ name: 'Northline' })
    expect(() =>
      server.recordPermits(created.fleet.id, {
        tcpNumber: ' ',
        cpucDriverlessDeployment: { id: 'CPUC-1', expiresOn: '2027-06-01' },
        caDmvDriverlessDeployment: { id: 'DMV-1', reviewOn: '2027-01-10' },
      }),
    ).toThrow(/TCP/)
    expect(() =>
      server.recordPermits(created.fleet.id, {
        tcpNumber: 'PSG001234',
        cpucDriverlessDeployment: { id: 'CPUC-1', expiresOn: '2027-06-01' },
        caDmvDriverlessDeployment: { id: 'DMV-1', reviewOn: '2027-12-16' },
      }),
    ).toThrow(/1 year/)

    const recorded = server.recordPermits(created.fleet.id, {
      tcpNumber: 'PSG001234',
      cpucDriverlessDeployment: { id: 'CPUC-1', expiresOn: '2027-06-01' },
      caDmvDriverlessDeployment: { id: 'DMV-1', expiresOn: null, reviewOn: '2027-01-10' },
    })
    expect(recorded.permits?.tcpNumber).toBe('PSG001234')
    expect(recorded.permits?.caDmvDriverlessDeployment).toEqual({
      id: 'DMV-1',
      expiresOn: '2027-01-10',
      expirySource: 'review',
    })
    server.recordInsurance(created.fleet.id, { policyNumber: 'POL-1', expiresOn: '2027-06-01' })
    recordSignedAgreement(server, created.fleet.id)
    server.approveFleet(created.fleet.id)
    expect(server.expiryWarnings(created.fleet.id).map((item) => item.label)).toEqual([
      'California DMV deployment review date',
    ])

    const vehicle = server.registerVehicle(created.fleet.id, {
      name: 'S4',
      make: 'Northline',
      model: 'S4',
      seats: 4,
      wheelchairAccessible: false,
      petPolicy: 'no_pets',
      petFeeCents: 0,
      cleaningCapCents: null,
      serviceArea: area,
    })
    server.setRates(created.fleet.id, vehicle.id, {
      perMileMicrocents: 80_000_000,
      perMinuteMicrocents: 20_000_000,
      minimumFareCents: null,
    })
    server.setAvailability(created.fleet.id, vehicle.id, true)
    clock.advance(new Date('2027-01-11T00:00:00.000Z').getTime() - now.getTime())
    server.tick()
    expect(server.inspect().fleets[0]?.status).toBe('paused')
    expect(server.listVehicles(created.fleet.id)[0]?.online).toBe(false)
  })
})
