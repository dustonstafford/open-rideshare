/**
 * Stand-in for `@open-rideshare/engine`.
 * Rate math is the engine. Hotspot and stop helpers below stay here until the
 * web app imports the package everywhere. Area samples are demo data only.
 * They are not a database query, and they do not live under src/data.
 */

import type { AreaRateAggregate } from '../../../../packages/engine/src/rates'

export { DEFAULT_MAX_EXTRA_PICKUP_WAIT_MINUTES } from '../../../../packages/engine/src/pickup-wait'
export {
  AREA_RATE_MINIMUM_SAMPLE,
  DEFAULT_FREE_PICKUP_WAIT_MINUTES,
  DEFAULT_LOADING_MINUTES,
  DEFAULT_SELF_EMPLOYMENT_TAX_PPM,
  DEFAULT_TURNAROUND_MINUTES,
  IRS_BUSINESS_MILEAGE_CENTS_PER_MILE,
  MINIMUM_FARE_STEP_CENTS,
  checkPublishedRates,
  compareWithAreaRates,
  fuelMicrocentsPerMile,
  perRideCentsFromMonthly,
  suggestDriverRates,
} from '../../../../packages/engine/src/rates'
export type {
  AreaRateAggregate,
  AreaRateComparison,
  AreaRateSummarySource,
  DepreciationInput,
  NamedMonthlyCost,
  NamedPerRideCost,
  RateAssistantInput,
  RateBounds,
  RateSuggestion,
} from '../../../../packages/engine/src/rates'

export const REVIEWS_BEFORE_RATED = 5
export const HOTSPOT_MINIMUM = 5

/** A rate no nearby sample should ever show. Used to prove the hidden state leaks nothing. */
const HIDDEN_SAMPLE_MICROCENTS = 999_000_000

/**
 * Demo aggregate only. `shown` has 24 drivers. `hidden` is under the minimum
 * and carries a planted rate the screen must not render.
 */
export function demoAreaRateAggregate(mode: 'shown' | 'hidden'): AreaRateAggregate {
  if (mode === 'hidden') {
    return {
      sampleSize: 3,
      perMile: {
        p25Microcents: HIDDEN_SAMPLE_MICROCENTS,
        medianMicrocents: HIDDEN_SAMPLE_MICROCENTS,
        p75Microcents: HIDDEN_SAMPLE_MICROCENTS,
      },
      perMinute: {
        p25Microcents: HIDDEN_SAMPLE_MICROCENTS,
        medianMicrocents: HIDDEN_SAMPLE_MICROCENTS,
        p75Microcents: HIDDEN_SAMPLE_MICROCENTS,
      },
    }
  }
  return {
    sampleSize: 24,
    perMile: { p25Microcents: 80_000_000, medianMicrocents: 110_000_000, p75Microcents: 150_000_000 },
    perMinute: { p25Microcents: 25_000_000, medianMicrocents: 35_000_000, p75Microcents: 50_000_000 },
  }
}

export const demoAreaRateSource = {
  loadAreaRateSummary(areaId: string): AreaRateAggregate {
    return demoAreaRateAggregate(areaId === 'demo-hidden' ? 'hidden' : 'shown')
  },
}

export function showsNewRider(reviewCount: number, reviewsBeforeRated = REVIEWS_BEFORE_RATED): boolean {
  return reviewCount < reviewsBeforeRated
}

export interface StopComparisonInput {
  perMileCents: number
  perMinuteCents: number
  outboundMiles: number
  outboundMinutes: number
  returnMiles: number
  returnMinutes: number
  waitMinutes: number
  /** Null means the driver has not set a max, so no wait minutes are billed. */
  maxWaitMinutes: number | null
  acceptsStops: boolean
}

export interface StopComparison {
  /** Null when this driver does not accept stops. */
  waitCents: number | null
  billedWaitMinutes: number
  outboundCents: number
  /** Shown beside the outbound fare. Not charged until the rider books it. */
  returnLaterCents: number
}

function legCents(miles: number, minutes: number, perMileCents: number, perMinuteCents: number): number {
  return Math.round(miles * perMileCents) + minutes * perMinuteCents
}

/** One ride that waits, beside two rides where the return is only a reminder. */
export function compareRoundTrip(input: StopComparisonInput): StopComparison {
  const outboundCents = legCents(input.outboundMiles, input.outboundMinutes, input.perMileCents, input.perMinuteCents)
  const returnLaterCents = legCents(input.returnMiles, input.returnMinutes, input.perMileCents, input.perMinuteCents)
  const billedWaitMinutes =
    input.maxWaitMinutes === null ? 0 : Math.min(input.waitMinutes, input.maxWaitMinutes)
  const waitCents = input.acceptsStops
    ? outboundCents + returnLaterCents + billedWaitMinutes * input.perMinuteCents
    : null
  return { waitCents, billedWaitMinutes, outboundCents, returnLaterCents }
}

export interface HotspotArea {
  areaId: string
  label: string
  liveRiders: number
  savedRides: number
}

export interface HotspotGroup {
  areaId: string
  label: string
  /** Live riders plus saved scheduled rides. No rider id is included. */
  riders: number
  savedRides: number
}

/** Areas with at least 5 riders. Saved scheduled rides count. Smaller groups stay hidden. */
export function groupedHotspots(areas: readonly HotspotArea[], minimum = HOTSPOT_MINIMUM): HotspotGroup[] {
  return areas
    .map((area) => ({
      areaId: area.areaId,
      label: area.label,
      riders: area.liveRiders + area.savedRides,
      savedRides: area.savedRides,
    }))
    .filter((area) => area.riders >= minimum)
    .sort((a, b) => b.riders - a.riders || a.label.localeCompare(b.label))
}
