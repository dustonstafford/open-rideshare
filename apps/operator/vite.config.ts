import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { operator, operatorSiteBase } from '../web/operator.config'
import { licenseWarnings } from '../web/src/maps/licenses'
import { assertKnownGeocoder, assertKnownMap, assertKnownRouter } from '../web/src/maps/registry'

assertKnownMap(operator.maps.tiles)
assertKnownRouter(operator.maps.routing)
assertKnownGeocoder(operator.maps.search)
for (const warning of licenseWarnings({
  map: operator.maps.tiles,
  mapVendor: 'osm',
  router: operator.maps.routing,
  geocoder: operator.maps.search,
})) {
  console.warn(warning)
}

const pages = process.env.GITHUB_PAGES === 'true'

export default defineConfig({
  base: operatorSiteBase({ githubPages: pages }),
  plugins: [
    react(),
    {
      name: 'operator-spa-fallback',
      apply: 'build',
      closeBundle() {
        copyFileSync(resolve('dist/index.html'), resolve('dist/404.html'))
      },
    },
  ],
  server: { host: '127.0.0.1', port: 5174, fs: { allow: ['../..'] } },
  preview: { host: '127.0.0.1', port: 4174 },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts' },
})
