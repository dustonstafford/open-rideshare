import type { RateLine } from './cost.js'
import { OPERATOR_MARGIN_CAP_PPM } from './config.js'
import { EngineError } from './errors.js'
import {
  applyPpm,
  assertNonNegativeInt,
  grossUp,
  MICROCENTS_PER_CENT,
  mileChargeMicro,
  minuteChargeMicro,
  roundDivHalfAway,
  sumCents,
} from './money.js'

export type LineSide = 'driver' | 'operator' | 'processor' | 'discount'

export interface ReceiptLine {
  id: string
  label: string
  side: LineSide
  costType: string | null
  cents: number
}

export interface TripUsage {
  occupiedMilliMiles: number
  occupiedSeconds: number
  pickupMilliMiles: number
  pickupSeconds: number
  returnExtraMilliMiles: number
  returnExtraSeconds: number
  /** Billed stop-wait seconds, already limited to the driver's max wait. */
  stopWaitSeconds: number
  /**
   * Billed pickup-wait seconds, already past the driver's free grace.
   * Unknown at booking, so a quote leaves this at 0 and settlement does not cap it.
   */
  pickupWaitSeconds: number
}

export interface DriverFareRates {
  perMileMicrocents: number
  perMinuteMicrocents: number
  minimumFareCents: number | null
}

export interface CardFee {
  ppm: number
  fixedCents: number
}

export interface FareInput {
  driver: DriverFareRates
  trip: TripUsage
  returnChargesPerMinute: boolean
  operatorLines: readonly RateLine[]
  /** Locked at booking. 0 when the area is at or below the threshold. */
  demandPremiumPpm: number
  card: CardFee | null
  /** Custom percentage bases, in cents, keyed by line id. */
  customBasesCents?: Readonly<Record<string, number>>
  /**
   * When set, usage lines are capped at these cent amounts (the locked quote).
   * Absent on the quote itself.
   */
  caps?: Readonly<Record<string, number>>
  /** Earned return. On a quote this is the full hold. */
  returnEarnedCents?: number | null
  tipCents?: number
  cardFeeAppliesToTip?: boolean
  /** Quote path keeps the full return as a positive line and has no discount yet. */
  showReturnRelease?: boolean
  /**
   * Operator profit, in ppm of the fare before this line, the card fee, and the tip.
   * Default 0. Above 5% is refused.
   */
  operatorMarginPpm?: number
  /** Cap on the sum of per-driver fixed lines for this ride. Null means no cap here. */
  perRideFixedCostCapCents?: number | null
}

export interface PricedFare {
  lines: ReceiptLine[]
  totalCents: number
  returnHoldCents: number
  demandPremiumPpm: number
  /** Fare before a tip and before any extra card fee the tip causes. */
  fareCents: number
  /** Per-driver fixed cents that did not fit under the per-ride cap. */
  fixedCostCarryCents: number
  operatorMarginCents: number
}

function usageCents(micro: bigint): number {
  return Number(roundDivHalfAway(micro, BigInt(MICROCENTS_PER_CENT)))
}

function cap(id: string, cents: number, caps: Readonly<Record<string, number>> | undefined): number {
  const max = caps?.[id]
  if (max === undefined) return cents
  return Math.min(cents, max)
}

function engagedMiles(trip: TripUsage, scope: RateLine['scope']): number {
  if (scope === 'on_trip') return trip.occupiedMilliMiles
  if (scope === 'engaged_and_return') {
    return trip.occupiedMilliMiles + trip.pickupMilliMiles + trip.returnExtraMilliMiles
  }
  return trip.occupiedMilliMiles + trip.pickupMilliMiles
}

function engagedSeconds(trip: TripUsage, scope: RateLine['scope']): number {
  if (scope === 'on_trip') return trip.occupiedSeconds
  if (scope === 'engaged_and_return') {
    return trip.occupiedSeconds + trip.pickupSeconds + trip.returnExtraSeconds
  }
  return trip.occupiedSeconds + trip.pickupSeconds
}

function checkTrip(trip: TripUsage): void {
  assertNonNegativeInt(trip.occupiedMilliMiles, 'occupiedMilliMiles')
  assertNonNegativeInt(trip.occupiedSeconds, 'occupiedSeconds')
  assertNonNegativeInt(trip.pickupMilliMiles, 'pickupMilliMiles')
  assertNonNegativeInt(trip.pickupSeconds, 'pickupSeconds')
  assertNonNegativeInt(trip.returnExtraMilliMiles, 'returnExtraMilliMiles')
  assertNonNegativeInt(trip.returnExtraSeconds, 'returnExtraSeconds')
  assertNonNegativeInt(trip.stopWaitSeconds, 'stopWaitSeconds')
  assertNonNegativeInt(trip.pickupWaitSeconds, 'pickupWaitSeconds')
}

const DRIVER_LINE_IDS = [
  'driver-occupied-mile',
  'driver-occupied-minute',
  'driver-pickup',
  'driver-minimum',
  'driver-return',
  'driver-stop-wait',
  'driver-demand',
  'operator-margin',
] as const

/**
 * Price a trip from rates and a usage.
 * Receipt lines are integer cents and sum to `totalCents`.
 * The high-demand adjustment is its own line and is entirely driver earnings.
 * A stop wait is the driver's per-minute rate. It is not an operator fee.
 * Pickup wait is the same rate, for seconds already past the driver's free grace.
 * It is not an operator fee. A quote does not include it, and settlement does not cap it.
 * Card processing and an optional operator margin are their own lines.
 */
export function priceFare(input: FareInput): PricedFare {
  checkTrip(input.trip)
  assertNonNegativeInt(input.driver.perMileMicrocents, 'perMileMicrocents')
  assertNonNegativeInt(input.driver.perMinuteMicrocents, 'perMinuteMicrocents')
  assertNonNegativeInt(input.demandPremiumPpm, 'demandPremiumPpm')
  const marginPpm = input.operatorMarginPpm ?? 0
  assertNonNegativeInt(marginPpm, 'operatorMarginPpm')
  if (marginPpm > OPERATOR_MARGIN_CAP_PPM) {
    throw new EngineError('MARGIN_CAP', 'operator margin cannot exceed 5% of the fare before the margin')
  }
  if (input.driver.minimumFareCents !== null) {
    assertNonNegativeInt(input.driver.minimumFareCents, 'minimumFareCents')
  }
  const tip = input.tipCents ?? 0
  assertNonNegativeInt(tip, 'tipCents')
  if (input.perRideFixedCostCapCents != null) {
    assertNonNegativeInt(input.perRideFixedCostCapCents, 'perRideFixedCostCapCents')
  }

  const occupiedMile = cap(
    'driver-occupied-mile',
    usageCents(mileChargeMicro(input.driver.perMileMicrocents, input.trip.occupiedMilliMiles)),
    input.caps,
  )
  const occupiedMinute = cap(
    'driver-occupied-minute',
    usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.occupiedSeconds)),
    input.caps,
  )
  const pickup = cap(
    'driver-pickup',
    usageCents(
      mileChargeMicro(input.driver.perMileMicrocents, input.trip.pickupMilliMiles) +
        minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.pickupSeconds),
    ),
    input.caps,
  )
  const stopWait = cap(
    'driver-stop-wait',
    usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.stopWaitSeconds)),
    input.caps,
  )
  const pickupWait = usageCents(
    minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.pickupWaitSeconds),
  )
  // Round the mile charge and the minute charge separately, matching quoteReturn.
  const returnHold = cap(
    'driver-return',
    usageCents(mileChargeMicro(input.driver.perMileMicrocents, input.trip.returnExtraMilliMiles)) +
      (input.returnChargesPerMinute
        ? usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.returnExtraSeconds))
        : 0),
    input.caps,
  )
  const usageSum = occupiedMile + occupiedMinute + pickup + stopWait + pickupWait + returnHold
  const minimum = input.driver.minimumFareCents
  let minimumLift = minimum !== null && usageSum < minimum ? minimum - usageSum : 0
  minimumLift = cap('driver-minimum', minimumLift, input.caps)

  const earnedReturn =
    input.returnEarnedCents === null || input.returnEarnedCents === undefined
      ? returnHold
      : input.returnEarnedCents
  assertNonNegativeInt(earnedReturn, 'returnEarnedCents')
  if (earnedReturn > returnHold) {
    throw new EngineError('BAD_RETURN', 'earned return cannot exceed the hold')
  }

  const demandBase = occupiedMile + occupiedMinute + pickup + stopWait + pickupWait + minimumLift + earnedReturn
  const demand = cap('driver-demand', applyPpm(demandBase, input.demandPremiumPpm), input.caps)

  const lines: ReceiptLine[] = []
  const add = (line: ReceiptLine) => {
    if (line.cents !== 0) lines.push(line)
  }
  add({ id: 'driver-occupied-mile', label: 'Distance', side: 'driver', costType: null, cents: occupiedMile })
  add({ id: 'driver-occupied-minute', label: 'Time', side: 'driver', costType: null, cents: occupiedMinute })
  add({ id: 'driver-pickup', label: 'Pickup drive', side: 'driver', costType: null, cents: pickup })
  add({ id: 'driver-stop-wait', label: 'Stop wait', side: 'driver', costType: null, cents: stopWait })
  add({ id: 'driver-pickup-wait', label: 'Pickup wait', side: 'driver', costType: null, cents: pickupWait })
  add({ id: 'driver-minimum', label: 'Minimum fare', side: 'driver', costType: null, cents: minimumLift })
  add({ id: 'driver-return', label: 'Return', side: 'driver', costType: null, cents: returnHold })
  add({
    id: 'driver-demand',
    label: 'High-demand adjustment',
    side: 'driver',
    costType: null,
    cents: demand,
  })

  const driverFareBase = demandBase + demand
  let preMargin = driverFareBase + (returnHold - earnedReturn)
  const fixedIds = new Set<string>()

  for (const operatorLine of input.operatorLines) {
    if (operatorLine.kind === 'percentage_total') continue
    let cents = 0
    if (operatorLine.kind === 'per_mile') {
      cents = usageCents(mileChargeMicro(operatorLine.microcentsPerMile, engagedMiles(input.trip, operatorLine.scope)))
    } else if (operatorLine.kind === 'per_minute') {
      cents = usageCents(
        minuteChargeMicro(operatorLine.microcentsPerMinute, engagedSeconds(input.trip, operatorLine.scope)),
      )
    } else if (operatorLine.kind === 'per_ride') {
      cents = operatorLine.cents
    } else if (operatorLine.kind === 'regulator_per_trip') {
      cents = operatorLine.cents
    } else if (operatorLine.kind === 'percentage_driver_fares') {
      cents = applyPpm(driverFareBase, operatorLine.ppm)
    } else if (operatorLine.kind === 'percentage_custom') {
      const base = input.customBasesCents?.[operatorLine.id]
      if (base === undefined) {
        throw new EngineError('MISSING_BASE', `${operatorLine.id} needs its named base`)
      }
      cents = applyPpm(base, operatorLine.ppm)
    }
    cents = cap(operatorLine.id, cents, input.caps)
    add({
      id: operatorLine.id,
      label: operatorLine.label,
      side: 'operator',
      costType: operatorLine.costType,
      cents,
    })
    preMargin += cents
    if (operatorLine.perDriverFixed) fixedIds.add(operatorLine.id)
  }

  let fixedCostCarryCents = 0
  if (input.perRideFixedCostCapCents != null && fixedIds.size > 0) {
    const fixed = lines.filter((line) => fixedIds.has(line.id))
    const fixedSum = sumCents(fixed.map((line) => line.cents))
    if (fixedSum > input.perRideFixedCostCapCents) {
      let excess = fixedSum - input.perRideFixedCostCapCents
      fixedCostCarryCents = excess
      for (let i = fixed.length - 1; i >= 0 && excess > 0; i -= 1) {
        const line = fixed[i]
        if (!line) continue
        const cut = Math.min(line.cents, excess)
        line.cents -= cut
        excess -= cut
        preMargin -= cut
      }
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i]
        if (line && line.cents === 0) lines.splice(i, 1)
      }
    }
  }

  if (input.showReturnRelease && returnHold !== earnedReturn) {
    lines.push({
      id: 'return-hold-released',
      label: 'Return hold released',
      side: 'discount',
      costType: null,
      cents: earnedReturn - returnHold,
    })
    preMargin -= returnHold - earnedReturn
  }

  const margin = cap('operator-margin', applyPpm(Math.max(0, preMargin), marginPpm), input.caps)
  add({
    id: 'operator-margin',
    label: 'Operator margin',
    side: 'operator',
    costType: 'margin',
    cents: margin,
  })
  const preCard = preMargin + margin

  const cardAppliesToTip = input.cardFeeAppliesToTip ?? true
  const fareParts: { id: string; ppm: number; fixedCents: number }[] = []
  if (input.card && (input.card.ppm > 0 || input.card.fixedCents > 0)) {
    fareParts.push({ id: 'card-processing', ppm: input.card.ppm, fixedCents: input.card.fixedCents })
  }
  for (const operatorLine of input.operatorLines) {
    if (operatorLine.kind === 'percentage_total' && operatorLine.ppm > 0) {
      fareParts.push({ id: operatorLine.id, ppm: operatorLine.ppm, fixedCents: 0 })
    }
  }
  // Operator percentage-of-total lines apply to the fare. A tip is not an operator fee.
  const fareGross = grossUp({ preFeeCents: Math.max(0, preCard), parts: fareParts })
  const percentageFees = fareGross.fees.filter((fee) => fee.id !== 'card-processing')
  let fees = fareGross.fees
  if (tip > 0 && cardAppliesToTip && input.card && (input.card.ppm > 0 || input.card.fixedCents > 0)) {
    const percentageSum = sumCents(percentageFees.map((fee) => fee.cents))
    const tipped = grossUp({
      preFeeCents: Math.max(0, preCard) + percentageSum + tip,
      parts: [{ id: 'card-processing', ppm: input.card.ppm, fixedCents: input.card.fixedCents }],
    })
    fees = [...tipped.fees, ...percentageFees]
  }
  for (const fee of fees) {
    const operatorLine = input.operatorLines.find((line) => line.id === fee.id)
    const isCard = fee.id === 'card-processing'
    add({
      id: fee.id,
      label: isCard ? 'Card processing' : (operatorLine?.label ?? fee.id),
      side: isCard ? 'processor' : 'operator',
      costType: isCard ? 'card_processing' : (operatorLine?.costType ?? 'other'),
      cents: fee.cents,
    })
  }

  if (tip > 0) {
    add({ id: 'tip', label: 'Tip', side: 'driver', costType: null, cents: tip })
  }

  const totalCents = sumCents(lines.map((line) => line.cents))
  // The fare is the charge with no tip. Extra card cents caused by the tip stay outside the locked total.
  const fareCents = fareGross.totalCents
  return {
    lines,
    totalCents,
    returnHoldCents: returnHold,
    demandPremiumPpm: input.demandPremiumPpm,
    fareCents,
    fixedCostCarryCents,
    operatorMarginCents: margin,
  }
}

export interface Quote extends PricedFare {
  /**
   * The booking total of the quoted lines. Those lines cannot exceed it.
   * Pickup wait is measured after arrival and is not part of this cap. Tips are extra.
   */
  maxCents: number
  driver: DriverFareRates
  trip: TripUsage
  returnChargesPerMinute: boolean
  operatorLines: RateLine[]
  card: CardFee | null
  customBasesCents: Readonly<Record<string, number>>
  lineCaps: Record<string, number>
  operatorMarginPpm: number
  perRideFixedCostCapCents: number | null
}

export function quoteFare(
  input: Omit<FareInput, 'caps' | 'returnEarnedCents' | 'showReturnRelease' | 'tipCents'>,
): Quote {
  const priced = priceFare({ ...input, showReturnRelease: false, tipCents: 0, returnEarnedCents: null })
  const lineCaps: Record<string, number> = {}
  for (const id of DRIVER_LINE_IDS) {
    lineCaps[id] = priced.lines.find((line) => line.id === id)?.cents ?? 0
  }
  for (const operatorLine of input.operatorLines) {
    lineCaps[operatorLine.id] = priced.lines.find((line) => line.id === operatorLine.id)?.cents ?? 0
  }
  lineCaps['driver-return'] = priced.returnHoldCents
  return {
    ...priced,
    maxCents: priced.totalCents,
    driver: input.driver,
    trip: input.trip,
    returnChargesPerMinute: input.returnChargesPerMinute,
    operatorLines: [...input.operatorLines],
    card: input.card,
    customBasesCents: input.customBasesCents ?? {},
    lineCaps,
    operatorMarginPpm: input.operatorMarginPpm ?? 0,
    perRideFixedCostCapCents: input.perRideFixedCostCapCents ?? null,
  }
}

export interface SettleInput {
  quote: Quote
  measured: Pick<
    TripUsage,
    'occupiedMilliMiles' | 'occupiedSeconds' | 'pickupMilliMiles' | 'pickupSeconds'
  > & { stopWaitSeconds?: number; pickupWaitSeconds?: number }
  returnEarnedCents: number
  tipCents?: number
  cardFeeAppliesToTip?: boolean
  tipsEnabled?: boolean
}

/**
 * Final fare from measured miles and minutes.
 * Each usage line is capped at the locked quote. The return that was not
 * earned is a discount. A tip, and the card fee on that tip, sit after the fare.
 * A stop change does not replace this total until the rider confirms a new quote.
 */
export function settleFare(input: SettleInput): PricedFare {
  const tipsEnabled = input.tipsEnabled ?? true
  const tip = tipsEnabled ? (input.tipCents ?? 0) : 0
  const measured: TripUsage = {
    ...input.quote.trip,
    occupiedMilliMiles: input.measured.occupiedMilliMiles,
    occupiedSeconds: input.measured.occupiedSeconds,
    pickupMilliMiles: input.measured.pickupMilliMiles,
    pickupSeconds: input.measured.pickupSeconds,
    stopWaitSeconds: input.measured.stopWaitSeconds ?? input.quote.trip.stopWaitSeconds,
    pickupWaitSeconds: input.measured.pickupWaitSeconds ?? input.quote.trip.pickupWaitSeconds,
  }
  return priceFare({
    driver: input.quote.driver,
    trip: measured,
    returnChargesPerMinute: input.quote.returnChargesPerMinute,
    operatorLines: input.quote.operatorLines,
    demandPremiumPpm: input.quote.demandPremiumPpm,
    card: input.quote.card,
    customBasesCents: input.quote.customBasesCents,
    caps: input.quote.lineCaps,
    returnEarnedCents: input.returnEarnedCents,
    tipCents: tip,
    cardFeeAppliesToTip: input.cardFeeAppliesToTip ?? true,
    showReturnRelease: true,
    operatorMarginPpm: input.quote.operatorMarginPpm,
    perRideFixedCostCapCents: input.quote.perRideFixedCostCapCents,
  })
}

export interface PayoutSplit {
  driverCents: number
  operatorCents: number
  processorCents: number
}

/** Amounts a processor would separate. This does not move money. */
export function settlementSplit(lines: readonly ReceiptLine[]): PayoutSplit {
  const split: PayoutSplit = { driverCents: 0, operatorCents: 0, processorCents: 0 }
  for (const line of lines) {
    if (line.side === 'driver' || line.side === 'discount') split.driverCents += line.cents
    else if (line.side === 'operator') split.operatorCents += line.cents
    else split.processorCents += line.cents
  }
  return split
}
