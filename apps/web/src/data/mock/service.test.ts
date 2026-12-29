import { describe, expect, it } from 'vitest'
import { listRides } from '../../domain/match'
import { receiptBalances } from '../../domain/receipt'
import { currentLocationPlace, samplePlaces } from './places'
import { MockRideService } from './MockRideService'

const now = new Date('2026-12-08T23:17:00.000Z')
const balboa = samplePlaces.find((place) => place.id === 'balboa')!

describe('MockRideService', () => {
  it('quotes options whose internal parts match the total, and balances a finished receipt', async () => {
    const service = new MockRideService(() => now)
    const opened = await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    expect(opened.route.length).toBeGreaterThan(2)
    expect(opened.options.length).toBeGreaterThan(3)
    expect(opened.askedCount).toBeGreaterThan(1)
    const cheapest = [...opened.options].sort((a, b) => a.totalCents - b.totalCents)[0]
    const trip = await service.book(cheapest.id, now)
    expect(trip.plate.length).toBeGreaterThan(0)
    expect(trip.driverPhotoUrl.startsWith('data:image/svg+xml')).toBe(true)
    expect(decodeURIComponent(trip.vehiclePhotoUrl)).toContain(trip.plate)
    expect(trip.option).not.toHaveProperty('plate')
    expect(trip.option).not.toHaveProperty('driverPhotoUrl')
    const receipt = await service.complete(trip.id, now)
    expect(receiptBalances(receipt)).toBe(true)
  })

  it('cancels for free while the rider is waiting and charges once they are in the car', async () => {
    const service = new MockRideService(() => now)
    const opened = await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    const trip = await service.book(opened.options[0].id, now)
    expect((await service.cancel(trip.id)).chargedCents).toBe(0)

    const again = await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    const second = await service.book(again.options[0].id, now)
    await service.enterCar(second.id)
    const charged = await service.cancel(second.id)
    expect(charged.chargedCents).toBeGreaterThan(0)
    expect(receiptBalances(service.receipt(`receipt-${second.id}`)!)).toBe(true)
  })

  it('shows a changed fare before that booking locks', async () => {
    const service = new MockRideService(() => now)
    await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    const first = await service.recheck('camry', now)
    expect(first.changed).toBe(true)
    expect(first.option.totalCents).toBeGreaterThan(0)
    const second = await service.recheck('camry', now)
    expect(second.changed).toBe(false)
    expect(second.option.totalCents).toBe(first.option.totalCents)
  })

  it('sorts the sample list differently by mode and hides new drivers when asked', async () => {
    const service = new MockRideService(() => now)
    const opened = await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    const base = {
      maxPickupMinutes: 15,
      minSeats: 1,
      minRating: null,
      includeNewDrivers: true,
      reviewsBeforeRated: 5,
      wheelchairAccessibleOnly: false,
    } as const
    const cheap = listRides(opened.options, { ...base, mode: 'cheapest' })[0]
    const quick = listRides(opened.options, { ...base, mode: 'quickest' })[0]
    const best = listRides(opened.options, { ...base, mode: 'best' })[0]
    expect(new Set([cheap?.id, quick?.id, best?.id]).size).toBeGreaterThan(1)
    const withNew = listRides(opened.options, { ...base, mode: 'cheapest' })
    const withoutNew = listRides(opened.options, { ...base, mode: 'cheapest', includeNewDrivers: false })
    expect(withNew.some((option) => option.reviewCount < 5)).toBe(true)
    expect(withoutNew.some((option) => option.reviewCount < 5)).toBe(false)
  })

  it('keeps a far cheap driver out of a 15 minute pickup cap', async () => {
    const service = new MockRideService(() => now)
    const opened = await service.openRequest({ pickup: currentLocationPlace, dropoff: balboa, now })
    const maverick = opened.options.find((option) => option.id === 'maverick')
    expect(maverick).toBeTruthy()
    expect(maverick!.minutesUntilPickup).toBeGreaterThan(15)
  })

  it('lists a nearby demo fare for a San Carlos pickup', async () => {
    const service = new MockRideService(() => now)
    const pickup = {
      id: 'san-carlos',
      name: 'Current location',
      subtitle: '5700 Cowles Mountain Boulevard, San Carlos',
      lng: -117.0324,
      lat: 32.7842,
    }
    const opened = await service.openRequest({ pickup, dropoff: balboa, now })
    const nearby = listRides(opened.options, {
      maxPickupMinutes: 15,
      minSeats: 1,
      minRating: null,
      includeNewDrivers: true,
      reviewsBeforeRated: 5,
      wheelchairAccessibleOnly: false,
      mode: 'cheapest',
    })
    expect(nearby.length).toBeGreaterThan(0)
    expect(nearby.some((option) => option.id === 'fit' || option.id === 'leaf')).toBe(true)
  })
})
