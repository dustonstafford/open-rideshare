import { copyFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { operator } from './operator.config'
import { brandStyleBlock } from './src/brand/applyBrand'
import { licenseWarnings } from './src/maps/licenses'
import { assertKnownGeocoder, assertKnownMap, assertKnownRouter } from './src/maps/registry'
import { tileNeedsStyleUrl } from './src/maps/styles'
import { assertKnownRegion } from './src/regions/registry'

assertKnownRegion(operator.region)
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
if (tileNeedsStyleUrl(operator.maps.tiles)) {
  const light = process.env.VITE_MAP_LIGHT_STYLE_URL?.trim() ?? ''
  const dark = process.env.VITE_MAP_DARK_STYLE_URL?.trim() ?? ''
  if (!light || !dark) {
    console.warn(
      'maps.tiles needs VITE_MAP_LIGHT_STYLE_URL and VITE_MAP_DARK_STYLE_URL. Do not put those URLs in operator.config.ts.',
    )
  }
}

const pages = process.env.GITHUB_PAGES === 'true'
const nativeWrap = process.env.CAPACITOR === 'true'
const base = pages ? '/open-rideshare/' : '/'
const rootDir = dirname(fileURLToPath(import.meta.url))

function rooted(path: string): string {
  return `${base}${path.replace(/^\//, '')}`
}

function brandPlugin() {
  const brand = brandStyleBlock(operator)
  return {
    name: 'operator-brand',
    transformIndexHtml(html: string) {
      return html
        .replaceAll('__APP_NAME__', operator.appName)
        .replaceAll('__APP_DESCRIPTION__', operator.description)
        .replaceAll('__THEME_COLOR__', operator.colors.accent)
        .replaceAll('__APP_SHORT_NAME__', operator.shortName)
        .replaceAll('__FAVICON__', rooted(operator.icons.favicon))
        .replaceAll('__APPLE_TOUCH__', rooted(operator.icons.appleTouch))
        .replaceAll('__BRAND_STYLE__', brand.css)
        .replaceAll('__ACCENT_INK_LIGHT__', brand.lightInk)
        .replaceAll('__ACCENT_INK_DARK__', brand.darkInk)
    },
  }
}

export default defineConfig({
  base,
  resolve: {
    alias: {
      '@open-rideshare/engine': resolve(rootDir, '../../packages/engine/src/index.ts'),
      ...(nativeWrap ? { 'virtual:pwa-register': resolve(rootDir, 'src/pwa-register-stub.ts') } : {}),
    },
  },
  plugins: [
    react(),
    brandPlugin(),
    process.env.VITEST || nativeWrap
      ? undefined
      : VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['brand/favicon.svg', 'brand/icon-192.png', 'brand/icon-512.png'],
          manifest: {
            name: operator.appName,
            short_name: operator.shortName,
            description: operator.description,
            start_url: base,
            scope: base,
            display: operator.pwa.display,
            background_color: operator.colors.splash,
            theme_color: operator.colors.accent,
            icons: [
              { src: rooted(operator.icons.pwa192), sizes: '192x192', type: 'image/png' },
              { src: rooted(operator.icons.pwa512), sizes: '512x512', type: 'image/png' },
              {
                src: rooted(operator.icons.maskable512),
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
              },
            ],
          },
          workbox: {
            globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
            maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
            navigateFallback: 'index.html',
            navigateFallbackDenylist: pages
              ? [/^\/open-rideshare\/operator(?:\/|$)/, /^\/open-rideshare\/prototype(?:\/|$)/]
              : [],
            runtimeCaching: [],
          },
        }),
    pages
      ? {
          name: 'pages-spa-fallback',
          apply: 'build',
          closeBundle() {
            copyFileSync(resolve('dist/index.html'), resolve('dist/404.html'))
          },
        }
      : undefined,
  ],
  server: { fs: { allow: ['../..'] } },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['**/*.{test,spec}.?(c|m)[jt]s?(x)', '../../supabase/functions/rides/handler.test.ts'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
})
