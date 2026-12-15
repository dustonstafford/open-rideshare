import type { Clock, IdGenerator, MatchingStore } from './ports.js'
import type { DriverRecord, RideRecord } from './types.js'

export function manualClock(startMs: number): Clock & { set(ms: number): void; advance(ms: number): void } {
  let now = startMs
  return {
    nowMs: () => now,
    set: (ms: number) => {
      now = ms
    },
    advance: (ms: number) => {
      now += ms
    },
  }
}

export function counterIds(prefix = ''): IdGenerator {
  let n = 0
  return {
    next: (kind: string) => `${prefix}${kind}-${++n}`,
  }
}

/** Synchronous store. A database adapter must make `tryAssign` a conditional write. */
export function memoryStore(): MatchingStore {
  const drivers = new Map<string, DriverRecord>()
  const rides = new Map<string, RideRecord>()
  return {
    getDriver(driverId) {
      const found = drivers.get(driverId)
      return found ? structuredClone(found) : null
    },
    listDrivers() {
      return [...drivers.values()].map((driver) => structuredClone(driver))
    },
    saveDriver(driver) {
      drivers.set(driver.driverId, structuredClone(driver))
    },
    getRide(rideId) {
      const found = rides.get(rideId)
      return found ? structuredClone(found) : null
    },
    saveRide(ride) {
      rides.set(ride.rideId, structuredClone(ride))
    },
    tryAssign(driverId, rideId, slot) {
      const driver = drivers.get(driverId)
      if (!driver) return false
      if (slot === 'primary') {
        if (driver.activeRideId === rideId) return true
        if (driver.activeRideId !== null || driver.chainedRideId !== null) return false
        driver.activeRideId = rideId
        return true
      }
      if (driver.chainedRideId === rideId) return true
      if (driver.activeRideId === null || driver.chainedRideId !== null) return false
      driver.chainedRideId = rideId
      return true
    },
    release(driverId, rideId) {
      const driver = drivers.get(driverId)
      if (!driver) return
      if (driver.activeRideId === rideId) {
        driver.activeRideId = null
        driver.activePhase = null
        driver.activeDropoff = null
        driver.activeRemainingSeconds = 0
        return
      }
      if (driver.chainedRideId === rideId) driver.chainedRideId = null
    },
  }
}
