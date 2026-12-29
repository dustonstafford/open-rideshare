import { describe, expect, it } from 'vitest'
import {
  acceptOnOperator,
  cheapestTakeRate,
  createMultiHome,
  finishRide,
  offersVisible,
  setOperatorOnline,
} from './multiHome'

describe('driver multi-homing', () => {
  it('lets a driver stay online with several operators and withdraws the others on accept', () => {
    const home = createMultiHome()
    expect(offersVisible(home.state, 'open-rideshare')).toBe(true)
    expect(offersVisible(home.state, 'harbor-coop')).toBe(true)
    const accepted = acceptOnOperator(home.state, home.lock, 'harbor-coop', 'ride-9')
    expect(accepted.busyOperatorId).toBe('harbor-coop')
    expect(offersVisible(accepted, 'harbor-coop')).toBe(true)
    expect(offersVisible(accepted, 'open-rideshare')).toBe(false)
    expect(() => acceptOnOperator(accepted, home.lock, 'open-rideshare', 'ride-10')).toThrow(/offline|already booked/)
    const done = finishRide(accepted, home.lock)
    expect(offersVisible(done, 'open-rideshare')).toBe(true)
    expect(offersVisible(done, 'harbor-coop')).toBe(true)
    const paused = setOperatorOnline(done, 'mesa-local', false)
    expect(offersVisible(paused, 'mesa-local')).toBe(false)
    expect(cheapestTakeRate(home.state)?.operatorId).toBe('harbor-coop')
    const rates = home.state.seats.map((seat) => seat.takeRateBps)
    expect(rates.every((bps) => Number.isSafeInteger(bps) && bps >= 0 && bps <= 10_000)).toBe(true)
  })
})
