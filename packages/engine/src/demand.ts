import { EngineError } from './errors.js'
import { assertNonNegativeInt, PPM_SCALE, roundDivHalfAway } from './money.js'

export interface DemandConfig {
  thresholdMilli: number
  capPpm: number
  slopePpm: number
  smoothingAlphaPpm: number
  smoothingIntervalSeconds: number
  minDistinctRiders: number
  minUnmet: number
}

export interface AreaCell {
  areaId: string
  /** Live booking requests only. Saved rides are not included. */
  openRequests: number
  distinctRiderCount: number
  availableDrivers: number
}

/**
 * Build a demand cell from live booking requests.
 * `savedRides` is accepted and discarded. A saved ride never counts toward the ratio.
 */
export function liveDemandCell(input: {
  areaId: string
  liveOpenRequests: number
  savedRides: number
  distinctRiderCount: number
  availableDrivers: number
}): AreaCell {
  assertNonNegativeInt(input.savedRides, 'savedRides')
  assertNonNegativeInt(input.liveOpenRequests, 'liveOpenRequests')
  return {
    areaId: input.areaId,
    openRequests: input.liveOpenRequests,
    distinctRiderCount: input.distinctRiderCount,
    availableDrivers: input.availableDrivers,
  }
}

export interface AreaSignal {
  areaId: string
  openRequests: number
  distinctRiderCount: number
  availableDrivers: number
  /** Open requests per available driver, in thousandths. Null when no driver is available and requests are open. */
  ratioMilli: number | null
  /** Smoothed premium in ppm. */
  premiumPpm: number
  notifyStandby: boolean
  driversNeeded: number
  suppressed: boolean
}

export interface Hotspot {
  areaId: string
  openRequests: number
  onlineDrivers: number
  distinctRiderCount: number
  unmetRequests: number
}

function checkCell(cell: AreaCell): void {
  if (!cell.areaId) throw new EngineError('BAD_INPUT', 'area id is required')
  assertNonNegativeInt(cell.openRequests, 'openRequests')
  assertNonNegativeInt(cell.distinctRiderCount, 'distinctRiderCount')
  assertNonNegativeInt(cell.availableDrivers, 'availableDrivers')
  if (cell.distinctRiderCount > cell.openRequests) {
    throw new EngineError('BAD_INPUT', 'distinct riders cannot exceed open requests')
  }
}

/** Unclamped linear premium, then the cap. Ratio at or below the threshold is 0. */
export function rawPremiumPpm(
  openRequests: number,
  availableDrivers: number,
  config: Pick<DemandConfig, 'thresholdMilli' | 'capPpm' | 'slopePpm'>,
): number {
  assertNonNegativeInt(openRequests, 'openRequests')
  assertNonNegativeInt(availableDrivers, 'availableDrivers')
  if (openRequests <= 0) return 0
  if (availableDrivers <= 0) return config.capPpm
  const ratioMilli = Number(
    roundDivHalfAway(BigInt(openRequests) * 1000n, BigInt(availableDrivers)),
  )
  if (ratioMilli <= config.thresholdMilli) return 0
  const excess = ratioMilli - config.thresholdMilli
  const linear = Number(
    roundDivHalfAway(BigInt(config.slopePpm) * BigInt(excess), BigInt(config.thresholdMilli)),
  )
  return Math.min(config.capPpm, Math.max(0, linear))
}

/**
 * Move the previous premium toward the new target.
 * Elapsed time of 0 keeps the previous value, so a single noisy reading cannot jump the fare.
 * A long gap decays all the way to the new target, including 0 when supply has caught up.
 */
export function smoothPremiumPpm(
  targetPpm: number,
  previousPpm: number | null,
  elapsedSeconds: number,
  config: Pick<DemandConfig, 'smoothingAlphaPpm' | 'smoothingIntervalSeconds' | 'capPpm'>,
): number {
  assertNonNegativeInt(targetPpm, 'targetPpm')
  assertNonNegativeInt(elapsedSeconds, 'elapsedSeconds')
  const cappedTarget = Math.min(config.capPpm, targetPpm)
  if (previousPpm === null) return cappedTarget
  assertNonNegativeInt(previousPpm, 'previousPpm')
  if (elapsedSeconds === 0) return Math.min(config.capPpm, previousPpm)
  const alpha = config.smoothingAlphaPpm / PPM_SCALE
  const steps = elapsedSeconds / config.smoothingIntervalSeconds
  const retain = Math.pow(1 - alpha, steps)
  const next = cappedTarget * (1 - retain) + previousPpm * retain
  const rounded = Number(roundDivHalfAway(BigInt(Math.round(next * 1000)), 1000n))
  return Math.min(config.capPpm, Math.max(0, rounded))
}

function driversNeeded(openRequests: number, availableDrivers: number, thresholdMilli: number): number {
  if (openRequests <= 0) return 0
  const target = Number(
    (BigInt(openRequests) * 1000n + BigInt(thresholdMilli) - 1n) / BigInt(thresholdMilli),
  )
  return Math.max(0, target - availableDrivers)
}

/**
 * Premium and standby notice for each area cell.
 * Cells under the distinct-rider minimum are suppressed so the result cannot point at one rider.
 * Rider identities are not an input and not an output.
 */
export function demandSignals(
  cells: readonly AreaCell[],
  config: DemandConfig,
  previousPpmByArea: Readonly<Record<string, number>> | null,
  elapsedSeconds: number,
): AreaSignal[] {
  const signals: AreaSignal[] = []
  for (const cell of cells) {
    checkCell(cell)
    const suppressed = cell.distinctRiderCount < config.minDistinctRiders
    const target = rawPremiumPpm(cell.openRequests, cell.availableDrivers, config)
    const previous = previousPpmByArea?.[cell.areaId] ?? null
    const premiumPpm = suppressed
      ? 0
      : smoothPremiumPpm(target, previous, elapsedSeconds, config)
    const needed = driversNeeded(cell.openRequests, cell.availableDrivers, config.thresholdMilli)
    const ratioMilli =
      cell.availableDrivers > 0
        ? Number(roundDivHalfAway(BigInt(cell.openRequests) * 1000n, BigInt(cell.availableDrivers)))
        : null
    signals.push({
      areaId: cell.areaId,
      openRequests: cell.openRequests,
      distinctRiderCount: cell.distinctRiderCount,
      availableDrivers: cell.availableDrivers,
      ratioMilli: suppressed ? null : ratioMilli,
      premiumPpm,
      notifyStandby: !suppressed && (premiumPpm > 0 || needed > 0),
      driversNeeded: suppressed ? 0 : needed,
      suppressed,
    })
  }
  return signals
}

/**
 * Area cells where unmet demand is high.
 * A cell with fewer than the minimum distinct riders is left out.
 */
export function demandHotspots(cells: readonly AreaCell[], config: DemandConfig): Hotspot[] {
  const hotspots: Hotspot[] = []
  for (const cell of cells) {
    checkCell(cell)
    if (cell.distinctRiderCount < config.minDistinctRiders) continue
    const unmet = Math.max(0, cell.openRequests - cell.availableDrivers)
    if (unmet < config.minUnmet) continue
    hotspots.push({
      areaId: cell.areaId,
      openRequests: cell.openRequests,
      onlineDrivers: cell.availableDrivers,
      distinctRiderCount: cell.distinctRiderCount,
      unmetRequests: unmet,
    })
  }
  hotspots.sort((a, b) => b.unmetRequests - a.unmetRequests || (a.areaId < b.areaId ? -1 : a.areaId > b.areaId ? 1 : 0))
  return hotspots
}
