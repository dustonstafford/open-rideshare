import { haversineMeters, metersToMilliMiles } from '@open-rideshare/engine'
import type { ReturnTargetEstimate, RouteLeg, Routing } from './ports.js'

/**
 * Straight-line distance at a constant speed.
 * Tests and the simulation use this. An operator's Valhalla service is the
 * production routing implementation. This is not that service.
 */
export function constantSpeedRouter(options: {
  metersPerSecond: number
  returnTargets?: Readonly<Record<string, ReturnTargetEstimate>>
  secondsHome?: Readonly<Record<string, number | null>>
}): Routing {
  const speed = options.metersPerSecond
  return {
    route(query) {
      if (!Number.isFinite(speed) || speed < 0) return null
      let meters = 0
      let cursor = query.from
      for (const point of [...(query.via ?? []), query.to]) {
        meters += haversineMeters(cursor, point)
        cursor = point
      }
      const seconds = speed === 0 ? 0 : Math.round(meters / speed)
      const leg: RouteLeg = { milliMiles: metersToMilliMiles(meters), seconds }
      return leg
    },
    returnTarget(driverId) {
      return options.returnTargets?.[driverId] ?? null
    },
    secondsFromDropoffToHome(driverId) {
      if (!options.secondsHome || !(driverId in options.secondsHome)) return null
      return options.secondsHome[driverId] ?? null
    },
  }
}
