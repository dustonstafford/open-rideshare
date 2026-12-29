#!/usr/bin/env node
/**
 * Fail if a built app bundle contains a service-role key or a Stripe secret.
 * Publishable Stripe keys and the Supabase anon key are allowed.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const roots = process.argv.slice(2)
if (roots.length === 0) {
  console.error('Usage: node scripts/check-app-bundle-secrets.mjs <dir>...')
  process.exit(2)
}

const markers = [
  /service_role/,
  /SUPABASE_SERVICE_ROLE/,
  /sk_live_/,
  /sk_test_/,
  /STRIPE_SECRET/,
  /whsec_/,
]

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return [path]
  })
}

let failed = false
for (const root of roots) {
  for (const file of files(resolve(root))) {
    if (!/\.(js|css|html|json|map|txt)$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    for (const marker of markers) {
      if (marker.test(text)) {
        console.error(`Secret marker ${marker} found in ${file}`)
        failed = true
      }
    }
  }
}

if (failed) process.exit(1)
console.log('No service-role or Stripe secret markers in the scanned bundle.')
