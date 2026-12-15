import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readEnv } from '../src/lib/env.ts'
import { licenseWarnings, loadMapsRegistry, mapKeyError, requiredMapSecrets } from '../src/lib/maps.ts'
import { deployEnvironment, saveMaps } from '../src/lib/wizard.ts'
import { handleApi } from '../src/server.ts'
import { initialState, saveState } from '../src/lib/state.ts'
import { tempRepo, trackedFiles } from './repo.ts'

const MAPBOX = 'pk.eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.signature1'
const GOOGLE = 'AIzaSyAORWIZARDSENTINELKEY12'
const now = '2026-12-15T00:00:00.000Z'

describe('maps and routing', () => {
  it('defaults to OpenFreeMap, Valhalla, and Photon, and lists the stub choices', () => {
    const registry = loadMapsRegistry()
    expect(registry.tiles().map((provider) => provider.id)).toEqual(['openfreemap', 'protomaps', 'maptiler', 'stadia', 'mapbox'])
    expect(registry.routing().map((provider) => provider.id)).toEqual(['valhalla', 'osrm', 'graphhopper', 'stadia', 'mapbox', 'google'])
    expect(registry.search().map((provider) => provider.id)).toEqual(['photon', 'nominatim', 'pelias', 'mapbox', 'google'])
    expect(licenseWarnings({ tiles: 'openfreemap', routing: 'valhalla', search: 'photon' })).toEqual([])
    expect(licenseWarnings({ tiles: 'openfreemap', routing: 'valhalla', search: 'nominatim' })).toEqual([])
  })

  it('warns when Google or Mapbox results would be drawn on another map', () => {
    expect(licenseWarnings({ tiles: 'openfreemap', routing: 'google', search: 'photon' }).join(' ')).toMatch(/non-Google map/)
    expect(licenseWarnings({ tiles: 'mapbox', routing: 'valhalla', search: 'google' }).join(' ')).toMatch(/non-Google map/)
    expect(licenseWarnings({ tiles: 'openfreemap', routing: 'mapbox', search: 'photon' }).join(' ')).toMatch(/not Mapbox/)
    expect(licenseWarnings({ tiles: 'mapbox', routing: 'mapbox', search: 'mapbox' })).toEqual([])
    expect(requiredMapSecrets({ tiles: 'mapbox', routing: 'mapbox', search: 'mapbox' })).toHaveLength(1)
  })

  it('refuses a key that does not match the provider, without echoing it', () => {
    const message = mapKeyError('MAPBOX_ACCESS_TOKEN', 'not-a-token')
    expect(message).toMatch(/pk\. or sk\./)
    expect(message).not.toContain('not-a-token')
    expect(mapKeyError('GOOGLE_MAPS_API_KEY', GOOGLE)).toBeNull()
    expect(mapKeyError('MAPTILER_API_KEY', 'sk_test_OR_WIZARD_SENTINEL')).toMatch(/different secret/)
  })

  it('writes provider ids to config and the key only to .env', async () => {
    const root = tempRepo()
    const reply = await handleApi('POST', new URL('http://127.0.0.1:4179/api/maps'), {
      tiles: 'mapbox',
      routing: 'mapbox',
      search: 'photon',
      keys: { MAPBOX_ACCESS_TOKEN: MAPBOX },
    }, { root }, 4179)
    expect(reply.status).toBe(200)
    const body = JSON.stringify(reply.body)
    expect(body).not.toContain(MAPBOX)
    expect(body).not.toContain('eyJ')
    expect(body).not.toMatch(/not legal advice/)
    const config = readFileSync(join(root, 'apps/web/operator.config.ts'), 'utf8')
    expect(config).toContain("tiles: 'mapbox'")
    expect(config).toContain("routing: 'mapbox'")
    expect(config).toContain("search: 'photon'")
    expect(config).not.toContain(MAPBOX)
    expect(config).not.toContain('eyJ')
    expect(readEnv(root).get('MAPBOX_ACCESS_TOKEN')).toBe(MAPBOX)
    const tracked = trackedFiles(root)
    expect(tracked).not.toContain('.env')
    const visible = tracked.map((file) => readFileSync(join(root, file), 'utf8')).join('\n')
    expect(visible).not.toContain(MAPBOX)
    expect(visible).not.toContain('eyJ')
  })

  it('does not write config when the required key is missing', async () => {
    const root = tempRepo()
    const before = readFileSync(join(root, 'apps/web/operator.config.ts'), 'utf8')
    const reply = await handleApi('POST', new URL('http://127.0.0.1:4179/api/maps'), {
      tiles: 'openfreemap',
      routing: 'google',
      search: 'photon',
      keys: {},
    }, { root }, 4179)
    expect(reply.status).toBe(400)
    expect(JSON.stringify(reply.body)).not.toContain(GOOGLE)
    expect(readFileSync(join(root, 'apps/web/operator.config.ts'), 'utf8')).toBe(before)
  })

  it('keeps a stored key when the field is left blank, and strips it from the static deploy', () => {
    const root = tempRepo()
    saveMaps({ root, now: () => new Date(now) }, {
      tiles: 'openfreemap',
      routing: 'valhalla',
      search: 'google',
      keys: { GOOGLE_MAPS_API_KEY: GOOGLE },
    })
    saveMaps({ root, now: () => new Date(now) }, {
      tiles: 'openfreemap',
      routing: 'valhalla',
      search: 'google',
      keys: {},
    })
    expect(readEnv(root).get('GOOGLE_MAPS_API_KEY')).toBe(GOOGLE)
    const config = readFileSync(join(root, 'apps/web/operator.config.ts'), 'utf8')
    expect(config).toContain("search: 'google'")
    expect(config).not.toContain(GOOGLE)
    const state = initialState(now)
    state.host = { provider: 'github-pages', connected: true, accountLabel: 'Actions' }
    saveState(root, state)
    const env = deployEnvironment(root)
    expect(env.GOOGLE_MAPS_API_KEY).toBeUndefined()
    expect(env.MAPBOX_ACCESS_TOKEN).toBeUndefined()
  })
})
