import { toRouteLeg } from '../../maps/contract'
import { milliMiles } from '../../domain/geo'
import type { LngLat } from '../../domain/geo'
import type { Router } from '../types'
import { minutesFor, routeBetween } from './quoteMath'

/** Straight-enough city curves until an operator connects a routing engine. */
export class MockRouter implements Router {
  route(from: LngLat, to: LngLat) {
    const { points, meters } = routeBetween(from, to)
    const minutes = minutesFor(milliMiles(meters), 32, 4)
    return Promise.resolve(toRouteLeg({ meters, seconds: minutes * 60, polyline: points }))
  }
}
