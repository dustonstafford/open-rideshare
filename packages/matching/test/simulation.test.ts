import { describe, expect, it } from 'vitest'
import { runSimulation } from '../src/simulate.js'

describe('simulation', () => {
  it('matches a fixed field of 20 drivers and 50 requests', () => {
    expect(runSimulation()).toEqual({
      drivers: 20,
      requests: 50,
      matched: 48,
      unmatched: 2,
      matchRatePpm: 960_000,
      averagePickupWaitSeconds: 23,
      pickupWaitSecondsTotal: 1107,
      fallbacksUsed: 32,
      humanEngagedStarts: 58,
      humanEngagedStops: 58,
      autonomousCompletions: 0,
      autonomousEngagedStarts: 0,
      autonomousEngagedStops: 0,
    })
  })
})
