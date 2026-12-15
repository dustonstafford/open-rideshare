/**
 * Region list for the wizard.
 *
 * The ids, names, and module flags come from apps/web/src/regions.
 * This file does not copy region rules and does not edit that registry.
 * `loadRegionRegistry` is the seam. It maps the registered regions into the
 * small shape this wizard renders.
 */
import { regions } from '../../../web/src/regions/registry.ts'

export interface RegionPlugin {
  id: string
  label: string
  /** Operator-facing note. Not legal advice. */
  note: string
}

export interface RegionRegistry {
  list(): readonly RegionPlugin[]
  get(id: string): RegionPlugin | undefined
}

function noteFor(region: { modules: readonly string[]; driverNote: string | null }): string {
  const modules = region.modules.length
    ? `Modules on: ${region.modules.join(', ')}. This step does not fill their amounts.`
    : 'No compliance modules are on.'
  const extra = region.driverNote ? `${region.driverNote} ` : ''
  return `${extra}${modules}`
}

export function loadRegionRegistry(): RegionRegistry {
  const plugins = regions.map((region) => ({
    id: region.id,
    label: region.name,
    note: noteFor(region),
  }))
  return {
    list: () => plugins,
    get: (id) => plugins.find((plugin) => plugin.id === id),
  }
}

export function regionChoices(registry: RegionRegistry = loadRegionRegistry()): RegionPlugin[] {
  return [...registry.list()]
}
