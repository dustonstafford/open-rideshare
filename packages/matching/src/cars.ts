/**
 * One physical car, shared by every operator that fleet is online for.
 * Assignment is the gate: a hold on any operator makes the car unavailable.
 */
export interface CarHold {
  operatorId: string
  rideId: string
}

export interface CarAssignmentLock {
  tryHold(carKey: string, hold: CarHold): boolean
  /** operatorId keeps a same-looking ride id on another operator from releasing this hold. */
  release(carKey: string, rideId: string, operatorId: string): void
  held(): readonly (CarHold & { carKey: string })[]
}

export function memoryCarLock(): CarAssignmentLock {
  const rows = new Map<string, CarHold>()
  return {
    tryHold(carKey, hold) {
      const current = rows.get(carKey)
      if (!current) {
        rows.set(carKey, { operatorId: hold.operatorId, rideId: hold.rideId })
        return true
      }
      return current.rideId === hold.rideId && current.operatorId === hold.operatorId
    },
    release(carKey, rideId, operatorId) {
      const current = rows.get(carKey)
      if (!current || current.rideId !== rideId) return
      if (!operatorId || current.operatorId !== operatorId) return
      rows.delete(carKey)
    },
    held() {
      return [...rows.entries()].map(([carKey, hold]) => ({ carKey, ...hold }))
    },
  }
}

/** Stable id for an autonomous car. Human drivers use the busy signal instead. */
export function fleetCarKey(driver: {
  vehicleKind: 'human' | 'autonomous'
  fleetId: string | null
  vehicle: { vehicleId: string; vehicleKind: 'human' | 'autonomous'; fleetId: string | null }
}): string | null {
  if (driver.vehicleKind !== 'autonomous' || driver.vehicle.vehicleKind !== 'autonomous') return null
  const fleetId = driver.vehicle.fleetId ?? driver.fleetId
  if (!fleetId || !driver.vehicle.vehicleId) return null
  return `${fleetId}:${driver.vehicle.vehicleId}`
}

/**
 * Lock key for one driver or one fleet car.
 * A human driver uses `driver:<id>`. A fleet car keeps `<fleetId>:<vehicleId>`.
 * The same hold refuses a second booking on another operator.
 */
export function assignmentKey(driver: {
  driverId: string
  vehicleKind: 'human' | 'autonomous'
  fleetId: string | null
  vehicle: { vehicleId: string; vehicleKind: 'human' | 'autonomous'; fleetId: string | null }
}): string | null {
  const carKey = fleetCarKey(driver)
  if (carKey) return carKey
  if (driver.vehicleKind === 'human' && driver.driverId) return `driver:${driver.driverId}`
  return null
}
