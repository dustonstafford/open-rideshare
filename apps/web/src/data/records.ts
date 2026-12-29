import type { Receipt } from '../domain/receipt'
import type { VehicleAccess } from '../domain/vehicle'

/** A place the rider saved. The label on the row is the name. */
export interface SavedPlaceRecord {
  id: string
  name: string
  subtitle: string
  latitude: number
  longitude: number
}

export interface SavedPlaceDraft {
  name: string
  subtitle: string
  latitude: number
  longitude: number
}

/**
 * A scheduled ride is a reminder and a demand signal.
 * Saving one does not book a trip and does not add a fare.
 */
export interface SavedRideRecord {
  id: string
  when: string
  pickupLabel: string
  dropoffLabel: string
  latitude: number
  longitude: number
  areaId: string
}

export interface ProfileRecord {
  displayName: string
  emergencyName: string
  emergencyPhone: string
}

export interface DriverProfileRecord {
  firstName: string
  acceptsPets: boolean
  petFeeCents: number
  /** Null means no cleaning charge can be applied. */
  petCleaningCapCents: number | null
  /** Null means the driver set no rider-rating minimum. */
  minimumRiderRating: number | null
  includeNewRiders: boolean
  acceptsStops: boolean
  /** Null means the driver set no stop wait. */
  maxStopWaitMinutes: number | null
}

export interface VehicleRecord extends VehicleAccess {
  make: string
  model: string
  color: string
  modelYear: number | null
  plate: string
  /** Null means the driver has not stored a seat count. Live quotes skip that car. */
  seats: number | null
}

/**
 * Published driver rates. Microcents are the pricing engine's unit so a
 * fraction of a cent stays exact. Receipt lines and earnings stay integer cents.
 */
export interface DriverRatesRecord {
  perMileMicrocents: number
  perMinuteMicrocents: number
  minimumFareCents: number | null
  /** Free minutes at pickup before Pickup wait is billed. 0 to 5. Default 2. */
  pickupGraceMinutes?: number
  /** Extra minutes a rider may buy. 0 hides the button. 0 to 20. Default 10. */
  maxExtraPickupWaitMinutes?: number
}

export interface EarningRecord {
  id: string
  when: string
  route: string
  cents: number
}

export interface HistoryRecord {
  id: string
  completedAt: string
  pickupLabel: string
  dropoffLabel: string
  car: string
  chargedCents: number
}

/** What a rider may see about the driver after a trip is booked. */
export interface BookedDriverRecord {
  tripId: string
  firstName: string
  make: string
  model: string
  color: string
  plate: string
  /** Empty until the driver uploads a photo. Shown only after a match. */
  driverPhotoPath: string
  /** Empty until the driver uploads a photo. Shown only after a match. */
  vehiclePhotoPath: string
}

export type StoredReceipt = Receipt
