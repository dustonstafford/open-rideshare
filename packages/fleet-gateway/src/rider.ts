import type { VehicleKind } from './types.js'

/** Exact badge text on a fare-list item for an autonomous vehicle. */
export const AUTONOMOUS_BADGE = 'Self-driving'

export type VehiclePreference = 'any' | 'human' | 'autonomous'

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
  /** When omitted or false, autonomous cars stay on the list. Ignored when vehiclePreference is set. */
  hideAutonomous?: boolean
  /** Any, human only, or self-driving only. Default any. */
  vehiclePreference?: VehiclePreference
}

export function applyVehiclePreference<T extends { vehicleKind?: VehicleKind }>(
  items: readonly T[],
  preference: VehiclePreference = 'any',
): T[] {
  if (preference === 'human') return items.filter((item) => item.vehicleKind !== 'autonomous')
  if (preference === 'autonomous') return items.filter((item) => item.vehicleKind === 'autonomous')
  return [...items]
}

export function applyAutonomousFilter<T extends { vehicleKind?: VehicleKind }>(
  items: readonly T[],
  filter: RiderAutonomousFilter = {},
): T[] {
  const preference = filter.vehiclePreference ?? (filter.hideAutonomous ? 'human' : 'any')
  return applyVehiclePreference(items, preference)
}
