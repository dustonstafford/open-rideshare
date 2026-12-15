import { noneRegion } from './none'
import { complianceModuleIds, type RegionModule } from './types'
import { usCaRegion } from './us-ca'

/**
 * Register a region by adding its folder and one entry here.
 * Core screens do not import a region folder directly.
 */
export const regions = [usCaRegion, noneRegion] as const

export type RegionId = (typeof regions)[number]['id']

const regionIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const byId = new Map<string, RegionModule>()

export function knownRegionIds(): string[] {
  return regions.map((region) => region.id)
}

/**
 * Stop the build or the app when the operator config has no region or an unknown one.
 * There is no default region.
 */
export function assertKnownRegion(id: string | undefined): RegionModule {
  const trimmed = id?.trim() ?? ''
  if (!trimmed) {
    throw new Error(
      'operator.region is missing. Set region in apps/web/operator.config.ts to a registered id such as "us-ca" or "none". There is no default region.',
    )
  }
  const region = byId.get(trimmed)
  if (!region) {
    const known = knownRegionIds().join(', ')
    throw new Error(
      `Unknown region "${trimmed}". Registered regions: ${known}. Add apps/web/src/regions/${trimmed}/ and register it in apps/web/src/regions/registry.ts, or choose one of the registered ids in operator.config.ts.`,
    )
  }
  return region
}

/** A region that turns rules on has to cite https sources. Called when the registry loads. */
export function validateRegion(region: RegionModule): void {
  if (!regionIdPattern.test(region.id)) {
    throw new Error(
      `Region id "${region.id}" must be lowercase words separated by hyphens, such as us-ca.`,
    )
  }
  const turnsOnRules = region.eligibility != null || region.modules.length > 0
  if (turnsOnRules && region.sources.length === 0) {
    throw new Error(
      `Region "${region.id}" turns on rules but cites no legal sources. Add the statute or order links in that region's folder.`,
    )
  }
  for (const source of region.sources) {
    if (!source.title.trim() || !source.url.startsWith('https://')) {
      throw new Error(`Region "${region.id}" has a source without a title and an https link.`)
    }
  }
  if (new Set(region.modules).size !== region.modules.length) {
    throw new Error(`Region "${region.id}" lists a compliance module more than once.`)
  }
  const allowed = new Set<string>(complianceModuleIds)
  for (const moduleId of region.modules) {
    if (!allowed.has(moduleId)) {
      throw new Error(`Region "${region.id}" turns on unknown compliance module "${moduleId}".`)
    }
  }
  if (region.eligibility && Object.prototype.hasOwnProperty.call(region.eligibility, 'vehicleAgeLimit')) {
    throw new Error(
      `Region "${region.id}" sets a vehicle-age limit. No region can, and an operator cannot either.`,
    )
  }
}

for (const region of regions) {
  validateRegion(region)
  if (byId.has(region.id)) {
    throw new Error(`Region "${region.id}" is registered more than once.`)
  }
  byId.set(region.id, region)
}
