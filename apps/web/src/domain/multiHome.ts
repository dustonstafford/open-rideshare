import {
  DEMO_OPERATORS,
  DEMO_RATES,
  coarsenPoint,
  driverLockKey,
  estimatePublicFare,
  feeSplit,
  memoryAssignmentLock,
  type AssignmentLock,
} from '@open-rideshare/operator-protocol'

export interface OperatorSeat {
  operatorId: string
  name: string
  online: boolean
  /** Operator take of the fare, in basis points. */
  takeRateBps: number
  earnedCents: number
  rides: number
}

export interface MultiHomeState {
  identityKey: string
  seats: OperatorSeat[]
  busyOperatorId: string | null
  busyRideId: string | null
  /** Online flags from before the current trip, restored when the trip ends. */
  previousOnline: Record<string, boolean> | null
}

/** Same coarse sample trip the Compare operators demo quotes. */
const SAMPLE_PICKUP = coarsenPoint({ lat: 32.7234, lng: -117.1687 })
const SAMPLE_DROPOFF = coarsenPoint({ lat: 32.786, lng: -117.045 })

function publishedTakeRateBps(
  discovery: (typeof DEMO_OPERATORS)[keyof typeof DEMO_OPERATORS],
  rates: (typeof DEMO_RATES)[keyof typeof DEMO_RATES],
): number {
  const fare = estimatePublicFare({
    pickup: SAMPLE_PICKUP,
    dropoff: SAMPLE_DROPOFF,
    rates,
    fees: discovery.fees,
  })
  return feeSplit(fare.driverShareCents, fare.operatorFeeCents).operatorFeeBps
}

export const demoOperatorSeats: OperatorSeat[] = [
  {
    operatorId: 'open-rideshare',
    name: 'Open Rideshare',
    online: true,
    takeRateBps: publishedTakeRateBps(DEMO_OPERATORS.home, DEMO_RATES.home),
    earnedCents: 4120,
    rides: 3,
  },
  {
    operatorId: 'harbor-coop',
    name: 'Harbor Co-op',
    online: true,
    takeRateBps: publishedTakeRateBps(DEMO_OPERATORS.harbor, DEMO_RATES.harbor),
    earnedCents: 2860,
    rides: 2,
  },
  {
    operatorId: 'mesa-local',
    name: 'Mesa Local',
    online: false,
    takeRateBps: publishedTakeRateBps(DEMO_OPERATORS.mesa, DEMO_RATES.mesa),
    earnedCents: 940,
    rides: 1,
  },
]

export function createMultiHome(identityKey = 'demo-driver', lock: AssignmentLock = memoryAssignmentLock()): {
  state: MultiHomeState
  lock: AssignmentLock
} {
  return {
    lock,
    state: {
      identityKey,
      seats: demoOperatorSeats.map((seat) => ({ ...seat })),
      busyOperatorId: null,
      busyRideId: null,
      previousOnline: null,
    },
  }
}

export function setOperatorOnline(state: MultiHomeState, operatorId: string, online: boolean): MultiHomeState {
  return {
    ...state,
    seats: state.seats.map((seat) => (seat.operatorId === operatorId ? { ...seat, online } : seat)),
  }
}

/** Accepting a ride holds the same lock fleets use and withdraws offers on every other operator. */
export function acceptOnOperator(
  state: MultiHomeState,
  lock: AssignmentLock,
  operatorId: string,
  rideId: string,
): MultiHomeState {
  const seat = state.seats.find((row) => row.operatorId === operatorId)
  if (!seat?.online) throw new Error('That operator is offline')
  const key = driverLockKey(state.identityKey)
  if (!lock.tryHold(key, { operatorId, rideId })) {
    throw new Error('This driver is already booked on another operator')
  }
  return {
    ...state,
    busyOperatorId: operatorId,
    busyRideId: rideId,
    previousOnline: Object.fromEntries(state.seats.map((row) => [row.operatorId, row.online])),
    seats: state.seats.map((row) => (row.operatorId === operatorId ? row : { ...row, online: false })),
  }
}

export function finishRide(state: MultiHomeState, lock: AssignmentLock): MultiHomeState {
  if (state.busyOperatorId && state.busyRideId) {
    lock.release(driverLockKey(state.identityKey), state.busyRideId, state.busyOperatorId)
  }
  return {
    ...state,
    busyOperatorId: null,
    busyRideId: null,
    previousOnline: null,
    seats: state.seats.map((seat) => ({
      ...seat,
      online: state.previousOnline?.[seat.operatorId] ?? seat.online,
    })),
  }
}

export function offersVisible(state: MultiHomeState, operatorId: string): boolean {
  if (state.busyOperatorId && state.busyOperatorId !== operatorId) return false
  return state.seats.some((seat) => seat.operatorId === operatorId && seat.online)
}

export function cheapestTakeRate(state: MultiHomeState): OperatorSeat | null {
  const online = state.seats.filter((seat) => seat.online || seat.operatorId === state.busyOperatorId)
  if (online.length === 0) return [...state.seats].sort((a, b) => a.takeRateBps - b.takeRateBps)[0] ?? null
  return [...state.seats].sort((a, b) => a.takeRateBps - b.takeRateBps)[0] ?? null
}
