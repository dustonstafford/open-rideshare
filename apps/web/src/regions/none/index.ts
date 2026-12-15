import type { OperatorChecks } from '../../domain/match'
import type { RegionModule } from '../types'

/**
 * Informational only. It does not block a driver, and it does not claim a check passed.
 * "On file" means the operator has a record, not that this software verified it.
 */
export function operatorCheckLabel(checks: OperatorChecks): string {
  const background = checks.backgroundCheckOnFile ? 'Background check on file' : 'No background check on file'
  const vehicle = checks.vehicleInspectionOnFile ? 'Vehicle inspected' : 'Vehicle not inspected'
  return `${background}. ${vehicle}.`
}

/** A place with no contributed rules. Every legal module is off, and nothing is enforced. */
export const noneRegion = {
  id: 'none',
  name: 'No contributed rules',
  sources: [],
  modules: [],
  eligibility: null,
  driverCopy: [],
  driverNote:
    'No contributed eligibility rules apply here. An operator cannot add a driver-age or vehicle limit.',
  riderCheckLabel: operatorCheckLabel,
} satisfies RegionModule
