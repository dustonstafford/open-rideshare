/**
 * Stand-in for `@open-rideshare/engine` (pull request #39).
 * The names match the engine's driver-cost, hotspot, stop, and rating ideas.
 * Swap these functions for the package once that pull request is on main.
 */

export const REVIEWS_BEFORE_RATED = 5
export const HOTSPOT_MINIMUM = 5

export interface RateAssistantInput {
  fuelCentsPerMile: number
  maintenanceCentsPerMile: number
  carPaymentCentsPerMonth: number
  personalInsuranceCentsPerMonth: number
  otherFixedCentsPerMonth: number
  expectedMiles: number
  expectedHours: number
  desiredProfitCentsPerHour: number
}

export interface RateSuggestion {
  perMileCents: number
  perMinuteCents: number
  lines: { label: string; detail: string }[]
}

/** Suggest per-mile and per-minute rates from the driver's own costs. The driver can still type another pair. */
export function suggestDriverRates(input: RateAssistantInput): RateSuggestion {
  const miles = Math.max(1, Math.round(input.expectedMiles))
  const minutes = Math.max(1, Math.round(input.expectedHours * 60))
  const fixed =
    input.carPaymentCentsPerMonth + input.personalInsuranceCentsPerMonth + input.otherFixedCentsPerMonth
  const fixedPerMile = Math.round(fixed / 2 / miles)
  const fixedPerMinute = Math.round(fixed / 2 / minutes)
  const profitPerMinute = Math.round(input.desiredProfitCentsPerHour / 60)
  return {
    perMileCents: input.fuelCentsPerMile + input.maintenanceCentsPerMile + fixedPerMile,
    perMinuteCents: fixedPerMinute + profitPerMinute,
    lines: [
      { label: 'Fuel or energy', detail: 'Per mile' },
      { label: 'Maintenance', detail: 'Per mile' },
      { label: 'Fixed monthly costs', detail: 'Split across expected miles and hours' },
      { label: 'Desired profit', detail: 'Per hour, shown per minute' },
    ],
  }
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
