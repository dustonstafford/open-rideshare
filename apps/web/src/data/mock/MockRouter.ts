import { minutesFor, routeBetween } from './quoteMath'
import { milliMiles } from '../../domain/geo'
import type { LngLat } from '../../domain/geo'
import type { Router } from '../types'

/** Straight-enough city curves until an operator connects a routing engine. */
export class MockRouter implements Router {
  route(from: LngLat, to: LngLat) {
    const { points, meters } = routeBetween(from, to)
    const minutes = minutesFor(milliMiles(meters), 32, 4)
    return Promise.resolve({ points, meters, minutes })
  }
}
