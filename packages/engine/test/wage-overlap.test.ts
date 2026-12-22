import { describe, expect, it } from 'vitest'
import { EngineError } from '../src/errors.js'
import { MICROCENTS_PER_CENT } from '../src/money.js'
import { engagedForWageFloor, wageComparison, type EngagedSpan } from '../src/wage.js'

const driver = 'ada'
const other = 'bea'

function span(partial: Partial<EngagedSpan> & Pick<EngagedSpan, 'rideId' | 'startMs' | 'endMs'>): EngagedSpan {
  return {
    driverId: driver,
    engagedMilliMiles: 0,
    ...partial,
  }
}

describe('chained engaged time on the wage floor', () => {
  it('counts an overlapping chained accept once', () => {
    const rows = engagedForWageFloor([
      span({ rideId: 'first', startMs: 0, endMs: 300_000, engagedMilliMiles: 10_000 }),
      span({ rideId: 'chain', startMs: 120_000, endMs: 540_000, engagedMilliMiles: 8_000 }),
    ])
    expect(rows).toEqual([
      { rideId: 'first', driverId: driver, engagedSeconds: 300, engagedMilliMiles: 10_000 },
      { rideId: 'chain', driverId: driver, engagedSeconds: 240, engagedMilliMiles: 4_571 },
    ])
    const once = rows.reduce((sum, row) => sum + row.engagedSeconds, 0)
    expect(once).toBe(540)
    expect(once).toBeLessThan(300 + 420)
    const miles = rows.reduce((sum, row) => sum + row.engagedMilliMiles, 0)
    expect(miles).toBe(14_571)
    expect(miles).toBeLessThan(18_000)
  })

  it('leaves separate trips and separate drivers unchanged', () => {
    const rows = engagedForWageFloor([
      span({ rideId: 'a', startMs: 0, endMs: 60_000, engagedMilliMiles: 1_000 }),
      span({ rideId: 'b', driverId: other, startMs: 0, endMs: 60_000, engagedMilliMiles: 2_000 }),
      span({ rideId: 'c', startMs: 60_000, endMs: 90_000, engagedMilliMiles: 500 }),
    ])
    expect(rows.map((row) => row.engagedSeconds)).toEqual([60, 60, 30])
    expect(rows.map((row) => row.engagedMilliMiles)).toEqual([1_000, 2_000, 500])
  })

  it('drops a span that sits entirely inside an earlier one', () => {
    const rows = engagedForWageFloor([
      span({ rideId: 'outer', startMs: 0, endMs: 100_000, engagedMilliMiles: 4_000 }),
      span({ rideId: 'inner', startMs: 20_000, endMs: 80_000, engagedMilliMiles: 9_000 }),
    ])
    expect(rows[1]).toMatchObject({ engagedSeconds: 0, engagedMilliMiles: 0 })
    expect(rows[0]).toMatchObject({ engagedSeconds: 100, engagedMilliMiles: 4_000 })
  })

  it('uses the deduped minutes in the wage comparison', () => {
    const rows = engagedForWageFloor([
      span({ rideId: 'first', startMs: 0, endMs: 300_000, engagedMilliMiles: 0 }),
      span({ rideId: 'chain', startMs: 120_000, endMs: 540_000, engagedMilliMiles: 0 }),
    ])
    const compared = wageComparison({
      moduleEnabled: true,
      floorPerMinuteMicrocents: 60 * MICROCENTS_PER_CENT,
      floorPerMileMicrocents: 0,
      rides: rows.map((row) => ({
        engagedSeconds: row.engagedSeconds,
        engagedMilliMiles: row.engagedMilliMiles,
        driverEarningsCents: 0,
        tipsCents: 0,
        tollsCents: 0,
        airportFeesCents: 0,
        cleaningFeesCents: 0,
        serviceAreaId: 'city',
      })),
    })
    expect(compared?.floorCents).toBe(540)
  })

  it('refuses a span that ends early or carries miles with no duration', () => {
    expect(() => engagedForWageFloor([span({ rideId: 'bad', startMs: 10, endMs: 9 })])).toThrow(EngineError)
    expect(() =>
      engagedForWageFloor([span({ rideId: 'bad', startMs: 10, endMs: 10, engagedMilliMiles: 1 })]),
    ).toThrow(/zero-length/)
  })

  it('does not let a zero-length span steal a later interval', () => {
    const rows = engagedForWageFloor([
      span({ rideId: 'zero', startMs: 0, endMs: 0, engagedMilliMiles: 0 }),
      span({ rideId: 'later', startMs: 0, endMs: 60_000, engagedMilliMiles: 1_000 }),
    ])
    expect(rows.map((row) => row.engagedSeconds)).toEqual([0, 60])
  })
})
