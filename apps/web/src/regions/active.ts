import { operator } from '../../operator.config'
import type { OperatorChecks } from '../domain/match'
import { assertKnownRegion } from './registry'

/** The region for this build. Importing this module fails fast when the id is missing or unknown. */
export const activeRegion = assertKnownRegion(operator.region)

/** Null when this region does not show the informational check label. */
export function riderLabelFor(checks: OperatorChecks | undefined): string | null {
  if (!checks || !activeRegion.riderCheckLabel) return null
  return activeRegion.riderCheckLabel(checks)
}
