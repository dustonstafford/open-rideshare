import { EngineError } from './errors.js'
import { assertNonNegativeInt } from './money.js'

/**
 * A saved ride is a reminder. It is not a booking.
 * The reminder job adds no fare line, no hold, and no card check.
 */
export interface ScheduledReminder {
  kind: 'reminder'
  fareCents: 0
  holdCents: 0
  cardCheck: false
  countsTowardDemandPremium: false
}

export function scheduledRideReminder(): ScheduledReminder {
  return {
    kind: 'reminder',
    fareCents: 0,
    holdCents: 0,
    cardCheck: false,
    countsTowardDemandPremium: false,
  }
}

/** Same minimum as a live hotspot. A smaller group is not shown, so one saved rider stays hidden. */
export const SAVED_RIDE_HOTSPOT_MINIMUM = 5

export interface SavedRideGroup {
  areaId: string
  savedRideCount: number
}

/**
 * Grouped upcoming hotspots. The input has counts only, never a rider id.
 * Groups under the minimum are omitted.
 */
export function savedRideHotspots(
  groups: readonly SavedRideGroup[],
  minimum: number = SAVED_RIDE_HOTSPOT_MINIMUM,
): SavedRideGroup[] {
  if (minimum < 1) throw new EngineError('BAD_CONFIG', 'saved-ride hotspot minimum must be at least 1')
  const shown: SavedRideGroup[] = []
  for (const group of groups) {
    if (!group.areaId) throw new EngineError('BAD_INPUT', 'area id is required')
    assertNonNegativeInt(group.savedRideCount, 'savedRideCount')
    if (group.savedRideCount < minimum) continue
    shown.push({ areaId: group.areaId, savedRideCount: group.savedRideCount })
  }
  shown.sort((a, b) => b.savedRideCount - a.savedRideCount || (a.areaId < b.areaId ? -1 : a.areaId > b.areaId ? 1 : 0))
  return shown
}
