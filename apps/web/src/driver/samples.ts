import type { RiderRequest } from '../domain/driverWork'
import type { HotspotArea } from '../engine/stub'

export const sampleRequests: RiderRequest[] = [
  {
    id: 'alex',
    riderName: 'Alex',
    reviewCount: 22,
    rating: 4.9,
    pickupLabel: 'Little Italy',
    dropoffLabel: 'Balboa Park',
    stops: [],
    requestedWaitMinutes: 0,
    fareCents: 1945,
    pickupMinutes: 6,
    latitude: 32.7312,
    longitude: -117.1538,
  },
  {
    id: 'jamie',
    riderName: 'Jamie',
    reviewCount: 2,
    rating: 3.4,
    pickupLabel: 'North Park',
    dropoffLabel: 'Ocean Beach',
    stops: [],
    requestedWaitMinutes: 0,
    fareCents: 2210,
    pickupMinutes: 9,
    latitude: 32.7503,
    longitude: -117.252,
  },
  {
    id: 'sam',
    riderName: 'Sam',
    reviewCount: 14,
    rating: 4.2,
    pickupLabel: 'Hillcrest',
    dropoffLabel: 'La Jolla',
    stops: ['Balboa Park'],
    requestedWaitMinutes: 12,
    fareCents: 3180,
    pickupMinutes: 8,
    latitude: 32.8328,
    longitude: -117.2713,
  },
]

export const sampleHotspots: HotspotArea[] = [
  { areaId: 'hillcrest', label: 'Hillcrest', liveRiders: 4, savedRides: 3 },
  { areaId: 'north-park', label: 'North Park', liveRiders: 5, savedRides: 0 },
  { areaId: 'la-jolla', label: 'La Jolla', liveRiders: 2, savedRides: 1 },
  { areaId: 'ocean-beach', label: 'Ocean Beach', liveRiders: 0, savedRides: 6 },
]

export const sampleEarnings = [
  { id: 'e1', when: 'Dec 7', route: 'Little Italy to the airport', cents: 2240 },
  { id: 'e2', when: 'Dec 6', route: 'Hillcrest to La Jolla', cents: 1860 },
  { id: 'e3', when: 'Dec 5', route: 'North Park to Balboa Park', cents: 940 },
]
