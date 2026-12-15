import { mapsEnv, type MapsEnv } from './env'
import { assertKnownMap } from './registry'

/** The OpenFreeMap styles this demo already uses. No key. */
export const OPENFREEMAP_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron'
export const OPENFREEMAP_DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark'

/**
 * Style URL for the booking map.
 * openfreemap returns the public styles above.
 * style-url reads VITE_MAP_LIGHT_STYLE_URL and VITE_MAP_DARK_STYLE_URL.
 * That covers a self-hosted Protomaps or PMTiles style, and a keyed style
 * such as MapTiler or Stadia. The URL stays in the environment.
 */
const styleUrlTiles = new Set(['protomaps', 'maptiler', 'stadia', 'style-url'])

/** True when the tile id reads the two style URLs from the environment. */
export function tileNeedsStyleUrl(tiles: string): boolean {
  return styleUrlTiles.has(tiles)
}

export function mapStyleUrl(
  tiles: string,
  dark: boolean,
  env: Pick<MapsEnv, 'lightStyleUrl' | 'darkStyleUrl'> = mapsEnv(),
): string {
  const provider = assertKnownMap(tiles)
  if (provider === 'openfreemap') return dark ? OPENFREEMAP_DARK_STYLE : OPENFREEMAP_LIGHT_STYLE
  const url = dark ? env.darkStyleUrl : env.lightStyleUrl
  if (!env.lightStyleUrl || !env.darkStyleUrl || !url) {
    throw new Error(
      'This tile id needs VITE_MAP_LIGHT_STYLE_URL and VITE_MAP_DARK_STYLE_URL. Those URLs stay in the environment, not in operator.config.ts.',
    )
  }
  return url
}
