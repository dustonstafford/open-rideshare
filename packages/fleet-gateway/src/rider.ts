import type { VehicleKind } from './types.js'

/** Exact badge text on a fare-list item for an autonomous vehicle. */
export const AUTONOMOUS_BADGE = 'Autonomous'

export function autonomousBadge(item: { vehicleKind?: VehicleKind }): typeof AUTONOMOUS_BADGE | null {
  return item.vehicleKind === 'autonomous' ? AUTONOMOUS_BADGE : null
}

/** Fleet name shown beside the badge. A human driver has none. */
export function fareListFleetName(item: { vehicleKind?: VehicleKind; fleetName?: string | null }): string | null {
  if (item.vehicleKind !== 'autonomous') return null
  const name = item.fleetName?.trim() ?? ''
  return name.length > 0 ? name : null
}

export interface RiderAutonomousFilter {
  /** When omitted or false, autonomous cars stay on the list. */
  hideAutonomous?: boolean
}

export function applyAutonomousFilter<T extends { vehicleKind?: VehicleKind }>(
  items: readonly T[],
  filter: RiderAutonomousFilter = {},
): T[] {
  if (!filter.hideAutonomous) return [...items]
  return items.filter((item) => item.vehicleKind !== 'autonomous')
}
