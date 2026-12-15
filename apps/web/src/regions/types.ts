import type { EligibilityRules } from '../domain/eligibility'
import type { OperatorChecks } from '../domain/match'

/** Legal modules a region can turn on. New module kinds are core. A region only chooses. */
export const complianceModuleIds = ['driverWage', 'insurance', 'backgroundCheck'] as const

export type ComplianceModuleId = (typeof complianceModuleIds)[number]

export interface LegalSource {
  /** What the link is, in a few words. */
  title: string
  /** Public statute, order, or agency page. */
  url: string
}

export type { EligibilityRules }

/**
 * One contributed place.
 * Add a folder under src/regions and register it. Core screens read this shape.
 */
export interface RegionModule {
  /** Stable id, such as us-ca. The operator config uses this. */
  id: string
  /** Place name for drivers and operators. */
  name: string
  sources: readonly LegalSource[]
  /**
   * Compliance modules this region turns on.
   * Empty means every legal module is off.
   * The region does not fill wage or insurance amounts. The operator enters those.
   */
  modules: readonly ComplianceModuleId[]
  /**
   * Null means no eligibility rules.
   * There is no vehicle-age field. No region can set one.
   */
  eligibility: EligibilityRules | null
  /** Driver-facing lines, such as onboarding. */
  driverCopy: readonly string[]
  /** Short note under the driver copy. Null when there is nothing to add. */
  driverNote: string | null
  /**
   * Rider label for the fare list and driver details.
   * Null hides it. The label is informational and does not block a driver.
   */
  riderCheckLabel: ((checks: OperatorChecks) => string) | null
}
