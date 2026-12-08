/** Aggregate signals only. No person, no coordinate, no street-level trail. */

export interface AreaBucket {
  area: string
  onlineDrivers: number
  requests: number
}

export interface RateBucket {
  label: string
  drivers: number
}

export interface SafetyItem {
  category: string
  when: string
  state: 'waiting' | 'handled'
}

export interface OperatorSignals {
  onlineDrivers: number
  floorPerMileCents: number
  rateBuckets: RateBucket[]
  areas: AreaBucket[]
  requests: number
  unmet: number
  abandoned: number
  quotesShown: number
  booked: number
  declines: number
  ridersJoined: number
  driversJoined: number
  ridersLeft: number
  driversLeft: number
  safety: SafetyItem[]
}

export const signals: OperatorSignals = {
  onlineDrivers: 42,
  floorPerMileCents: 90,
  rateBuckets: [
    { label: '$0.90–$1.10 per mile', drivers: 18 },
    { label: '$1.11–$1.40 per mile', drivers: 15 },
    { label: 'Above $1.40 per mile', drivers: 9 },
  ],
  areas: [
    { area: 'Hillcrest', onlineDrivers: 11, requests: 28 },
    { area: 'North Park', onlineDrivers: 8, requests: 19 },
    { area: 'Ocean Beach', onlineDrivers: 6, requests: 12 },
  ],
  requests: 86,
  unmet: 14,
  abandoned: 9,
  quotesShown: 320,
  booked: 210,
  declines: 36,
  ridersJoined: 12,
  driversJoined: 4,
  ridersLeft: 3,
  driversLeft: 1,
  safety: [
    { category: 'In-trip report', when: 'This week', state: 'waiting' },
    { category: 'After the ride', when: 'This week', state: 'handled' },
  ],
}

const hidden = /@|latitude|longitude|rider id|driver id|-11[67]\./i

export function signalsStayAggregate(value: OperatorSignals): boolean {
  if (JSON.stringify(value).match(hidden)) return false
  return value.areas.every((area) => area.requests >= 5) && value.safety.every((item) => !('name' in item))
}
