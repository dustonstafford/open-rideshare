import { describe, expect, it } from 'vitest'
import { EngineError } from '../src/errors.js'
import { priceFare, quoteFare, settleFare } from '../src/fare.js'
import {
  billablePickupWaitSeconds,
  canBuyPickupWaitExtension,
  pickupWaitExtensionCents,
} from '../src/pickup-wait.js'
import { centsRate, rates, trip } from './fixtures.js'

const T = 1_700_000_000_000

function waited(input: {
  graceMinutes: number
  waitSeconds: number
  earlySeconds?: number
  scheduled?: boolean
  noShow?: boolean
}): number {
  const early = input.earlySeconds ?? 0
  const arrivedAtMs = T
  const scheduledPickupAtMs = input.scheduled ? T + early * 1000 : null
  const endedAtMs = (input.scheduled ? T + early * 1000 : T) + input.waitSeconds * 1000
  return billablePickupWaitSeconds({
    arrivedAtMs,
    endedAtMs,
    scheduledPickupAtMs,
    graceSeconds: input.graceMinutes * 60,
    noShow: input.noShow ?? false,
  })
}

describe('pickup wait clock', () => {
  it('bills nothing inside grace 0, 2, and 5, and bills the seconds past each grace', () => {
    expect(waited({ graceMinutes: 0, waitSeconds: 0 })).toBe(0)
    expect(waited({ graceMinutes: 0, waitSeconds: 90 })).toBe(90)
    expect(waited({ graceMinutes: 2, waitSeconds: 90 })).toBe(0)
    expect(waited({ graceMinutes: 2, waitSeconds: 120 })).toBe(0)
    expect(waited({ graceMinutes: 2, waitSeconds: 180 })).toBe(60)
    expect(waited({ graceMinutes: 5, waitSeconds: 240 })).toBe(0)
    expect(waited({ graceMinutes: 5, waitSeconds: 360 })).toBe(60)
  })

  it('does not start the clock before a scheduled ride, even when the driver is already at the pin', () => {
    const arrivedAtMs = T
    const scheduledPickupAtMs = T + 10 * 60 * 1000
    expect(
      billablePickupWaitSeconds({
        arrivedAtMs,
        endedAtMs: scheduledPickupAtMs + 3 * 60 * 1000,
        scheduledPickupAtMs,
        graceSeconds: 2 * 60,
        noShow: false,
      }),
    ).toBe(60)
    expect(
      billablePickupWaitSeconds({
        arrivedAtMs,
        endedAtMs: scheduledPickupAtMs,
        scheduledPickupAtMs,
        graceSeconds: 2 * 60,
        noShow: false,
      }),
    ).toBe(0)
    expect(
      billablePickupWaitSeconds({
        arrivedAtMs,
        endedAtMs: arrivedAtMs + 8 * 60 * 1000,
        scheduledPickupAtMs,
        graceSeconds: 0,
        noShow: false,
      }),
    ).toBe(0)
  })

  it('drops the wait charge on a rider no-show, including time past the grace', () => {
    expect(waited({ graceMinutes: 2, waitSeconds: 300, noShow: true })).toBe(0)
  })

  it('charges only the minutes actually waited, not an unused extension block', () => {
    expect(pickupWaitExtensionCents(centsRate(40), 5)).toBe(200)
    expect(waited({ graceMinutes: 2, waitSeconds: 4 * 60 })).toBe(120)
    expect(canBuyPickupWaitExtension({ purchasedExtraSeconds: 5 * 60, maxExtraSeconds: 10 * 60, addMinutes: 5 })).toBe(
      true,
    )
    expect(canBuyPickupWaitExtension({ purchasedExtraSeconds: 8 * 60, maxExtraSeconds: 10 * 60, addMinutes: 5 })).toBe(
      false,
    )
    expect(canBuyPickupWaitExtension({ purchasedExtraSeconds: 0, maxExtraSeconds: 0, addMinutes: 2 })).toBe(false)
  })
})

describe('pickup wait fare line', () => {
  it('adds a Pickup wait driver line at the per-minute rate, in integer cents', () => {
    const priced = priceFare({
      driver: rates(100, 40),
      trip: trip({ pickupWaitSeconds: 5 * 60 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    const line = priced.lines.find((row) => row.id === 'driver-pickup-wait')
    expect(line).toMatchObject({ label: 'Pickup wait', side: 'driver', costType: null, cents: 200 })
    expect(priced.totalCents).toBe(200)
  })

  it('lets settlement bill a wait the quote did not know, and keeps a no-show at zero', () => {
    const quote = quoteFare({
      driver: rates(100, 30),
      trip: trip({ occupiedMilliMiles: 1_000, occupiedSeconds: 60, pickupWaitSeconds: 0 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    const settled = settleFare({
      quote,
      measured: {
        occupiedMilliMiles: 1_000,
        occupiedSeconds: 60,
        pickupMilliMiles: 0,
        pickupSeconds: 0,
        pickupWaitSeconds: 3 * 60,
      },
      returnEarnedCents: 0,
    })
    expect(settled.lines.find((line) => line.id === 'driver-pickup-wait')?.cents).toBe(90)
    expect(settled.fareCents).toBeGreaterThan(quote.maxCents)
    const noShow = settleFare({
      quote,
      measured: {
        occupiedMilliMiles: 0,
        occupiedSeconds: 0,
        pickupMilliMiles: 0,
        pickupSeconds: 0,
        pickupWaitSeconds: 0,
      },
      returnEarnedCents: 0,
    })
    expect(noShow.lines.some((line) => line.id === 'driver-pickup-wait')).toBe(false)
  })

  it('counts pickup wait toward the minimum so a short ride does not pay the same minutes twice', () => {
    const priced = priceFare({
      driver: rates(0, 50, 200),
      trip: trip({ pickupWaitSeconds: 5 * 60 }),
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.lines.find((line) => line.id === 'driver-pickup-wait')?.cents).toBe(250)
    expect(priced.lines.some((line) => line.id === 'driver-minimum')).toBe(false)
  })

  it('rejects a negative pickup-wait rate', () => {
    expect(() => pickupWaitExtensionCents(-1_000_000, 2)).toThrow(EngineError)
  })
})
