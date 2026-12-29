import { buildReceipt, chargedCents, type Receipt, type ReceiptLine } from '../../domain/receipt'
import type { AppRole } from '../../auth/roles'
import { appRoleFromClaim } from '../../auth/claims'
import type {
  BookedDriverRecord,
  DriverProfileRecord,
  DriverRatesRecord,
  EarningRecord,
  HistoryRecord,
  ProfileRecord,
  SavedPlaceRecord,
  SavedRideRecord,
  VehicleRecord,
} from '../../data/records'

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function integer(value: unknown, name: string): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isSafeInteger(parsed)) throw new Error(`${name} is not an integer`)
  return parsed
}

function lines(value: unknown): ReceiptLine[] {
  if (!Array.isArray(value)) return []
  return value.map((line) => {
    const row = line as { label?: unknown; amountCents?: unknown; costType?: unknown }
    const next: ReceiptLine = { label: text(row.label), amountCents: integer(row.amountCents, 'amountCents') }
    if (typeof row.costType === 'string' && row.costType) next.costType = row.costType
    return next
  })
}

export function profileFromRow(row: Record<string, unknown>): ProfileRecord {
  return {
    displayName: text(row.display_name),
    emergencyName: text(row.emergency_name),
    emergencyPhone: text(row.emergency_phone),
  }
}

export function placeFromRow(row: Record<string, unknown>): SavedPlaceRecord {
  return {
    id: text(row.id),
    name: text(row.label),
    subtitle: text(row.subtitle),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
  }
}

export function rideFromRow(row: Record<string, unknown>): SavedRideRecord {
  return {
    id: text(row.id),
    when: text(row.depart_at),
    pickupLabel: text(row.pickup_label),
    dropoffLabel: text(row.dropoff_label),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    areaId: text(row.area_id),
  }
}

export function vehicleFromRow(row: Record<string, unknown>): VehicleRecord {
  return {
    wheelchairAccessible: Boolean(row.wheelchair_accessible),
    wavVerified: Boolean(row.wav_verified),
    carriesFoldingWheelchair: Boolean(row.carries_folding_wheelchair),
    make: text(row.make),
    model: text(row.model),
    color: text(row.color),
    modelYear: row.model_year === null || row.model_year === undefined ? null : integer(row.model_year, 'modelYear'),
    plate: text(row.plate),
    seats: row.seats === null || row.seats === undefined ? null : integer(row.seats, 'seats'),
  }
}

export function driverProfileFromRow(row: Record<string, unknown>): DriverProfileRecord {
  return {
    firstName: text(row.first_name),
    acceptsPets: Boolean(row.accepts_pets),
    petFeeCents: integer(row.pet_fee_cents, 'petFeeCents'),
    petCleaningCapCents:
      row.pet_cleaning_cap_cents === null || row.pet_cleaning_cap_cents === undefined
        ? null
        : integer(row.pet_cleaning_cap_cents, 'petCleaningCapCents'),
    minimumRiderRating:
      row.minimum_rider_rating_milli === null || row.minimum_rider_rating_milli === undefined
        ? null
        : Number(row.minimum_rider_rating_milli) / 1000,
    includeNewRiders: row.include_new_riders !== false,
    acceptsStops: row.accepts_stops === true,
    maxStopWaitMinutes:
      row.max_stop_wait_minutes === null || row.max_stop_wait_minutes === undefined
        ? null
        : integer(row.max_stop_wait_minutes, 'maxStopWaitMinutes'),
  }
}

export function ratesFromRow(row: Record<string, unknown>): DriverRatesRecord {
  return {
    perMileMicrocents: integer(row.per_mile_microcents, 'perMileMicrocents'),
    perMinuteMicrocents: integer(row.per_minute_microcents, 'perMinuteMicrocents'),
    minimumFareCents:
      row.minimum_fare_cents === null || row.minimum_fare_cents === undefined
        ? null
        : integer(row.minimum_fare_cents, 'minimumFareCents'),
    pickupGraceMinutes:
      row.pickup_grace_minutes === null || row.pickup_grace_minutes === undefined
        ? 2
        : integer(row.pickup_grace_minutes, 'pickupGraceMinutes'),
    maxExtraPickupWaitMinutes:
      row.max_extra_pickup_wait_minutes === null || row.max_extra_pickup_wait_minutes === undefined
        ? 10
        : integer(row.max_extra_pickup_wait_minutes, 'maxExtraPickupWaitMinutes'),
  }
}

export function earningFromRow(row: Record<string, unknown>): EarningRecord {
  return {
    id: text(row.id),
    when: text(row.occurred_at),
    route: text(row.route_label),
    cents: integer(row.cents, 'cents'),
  }
}

export function receiptFromRow(row: Record<string, unknown>): Receipt {
  return buildReceipt({
    id: text(row.id),
    completedAt: text(row.completed_at),
    pickupLabel: text(row.pickup_label),
    dropoffLabel: text(row.dropoff_label),
    car: text(row.car),
    quotedTotalCents: integer(row.quoted_total_cents, 'quotedTotalCents'),
    holdReleaseCents: integer(row.hold_release_cents, 'holdReleaseCents'),
    tipCents: integer(row.tip_cents, 'tipCents'),
    driverLines: lines(row.driver_lines),
    operatorLines: lines(row.operator_lines),
    approximateRouting: row.approximate_routing === true,
  })
}

export function historyFromReceipt(receipt: Receipt): HistoryRecord {
  return {
    id: receipt.id,
    completedAt: receipt.completedAt,
    pickupLabel: receipt.pickupLabel,
    dropoffLabel: receipt.dropoffLabel,
    car: receipt.car,
    chargedCents: chargedCents(receipt),
  }
}

export function bookedDriverFromRow(row: Record<string, unknown>): BookedDriverRecord {
  return {
    tripId: text(row.trip_id),
    firstName: text(row.first_name),
    make: text(row.make),
    model: text(row.model),
    color: text(row.color),
    plate: text(row.plate),
    driverPhotoPath: text(row.driver_photo_path),
    vehiclePhotoPath: text(row.vehicle_photo_path),
  }
}

export function roleFromRpc(value: unknown): AppRole {
  return appRoleFromClaim(value)
}
