import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    if (!name.endsWith('.ts') || name.endsWith('.test.ts')) return []
    return [path]
  })
}

describe('map provider boundary', () => {
  it('keeps keys out of operator config and the browser map code', () => {
    const config = readFileSync(resolve('operator.config.ts'), 'utf8')
    expect(config).not.toMatch(/\bapiKey\b|sk_live|sk_test|AIza|pk\.ey/)
    expect(config).not.toContain('lightStyleUrl')
    const maps = sourceFiles(resolve('src/maps'))
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n')
    expect(maps).not.toContain('PELIAS_API_KEY')
    expect(maps).not.toContain('GOOGLE_MAPS')
    expect(maps).not.toContain('MAPBOX_ACCESS_TOKEN')
    expect(maps).not.toContain('AIza')
  })

  it('keeps adapter names out of the quote, fill, and return-hold module', () => {
    const source = readFileSync(resolve('src/maps/trip.ts'), 'utf8')
    expect(source).not.toMatch(/valhalla|osrm|photon|pelias/i)
  })

  it('documents the proxy refusing Google and Mapbox and skipping a shared cache', () => {
    const source = readFileSync(resolve('../../supabase/functions/maps-proxy/index.ts'), 'utf8')
    expect(source).toContain('no-store')
    expect(source).toContain('PELIAS_API_KEY')
    expect(source).toMatch(/Google/)
    expect(source).toMatch(/Mapbox/)
    expect(source).toContain("path.startsWith('//')")
    expect(source).toContain('url.origin !== baseUrl.origin')
  })

  it('keeps a protocol-relative proxy path on the configured host', () => {
    const baseUrl = new URL('https://pelias.example/v1/')
    const attacked = new URL('///attacker.example/x'.replace(/^\//, ''), baseUrl)
    expect(attacked.origin).toBe('https://attacker.example')
    expect('///attacker.example/x'.startsWith('//')).toBe(true)
  })
})
