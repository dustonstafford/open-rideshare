/**
 * One driver or one fleet car, shared by every operator that person or car is online for.
 * The same hold used for fleets: a second operator cannot book the same key.
 */
export interface AssignmentHold {
  operatorId: string
  rideId: string
}

export interface AssignmentLock {
  tryHold(key: string, hold: AssignmentHold): boolean
  release(key: string, rideId: string, operatorId: string): void
  held(): readonly (AssignmentHold & { key: string })[]
}

export function memoryAssignmentLock(): AssignmentLock {
  const rows = new Map<string, AssignmentHold>()
  return {
    tryHold(key, hold) {
      const current = rows.get(key)
      if (!current) {
        rows.set(key, { operatorId: hold.operatorId, rideId: hold.rideId })
        return true
      }
      return current.rideId === hold.rideId && current.operatorId === hold.operatorId
    },
    release(key, rideId, operatorId) {
      const current = rows.get(key)
      if (!current || current.rideId !== rideId) return
      if (!operatorId || current.operatorId !== operatorId) return
      rows.delete(key)
    },
    held() {
      return [...rows.entries()].map(([key, hold]) => ({ key, ...hold }))
    },
  }
}

export function driverLockKey(identityKey: string): string {
  return `driver:${identityKey}`
}

export function fleetLockKey(fleetId: string, vehicleId: string): string {
  return `${fleetId}:${vehicleId}`
}
