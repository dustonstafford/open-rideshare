import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { knownSecrets, redact } from './redact.ts'

export const ENV_FILE = '.env'

/** Keys whose values must never be written to a tracked file or a log line. */
export const SECRET_ENV_KEYS = [
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_DB_PASSWORD',
  'SUPABASE_OAUTH_CLIENT_SECRET',
  'SUPABASE_OAUTH_REFRESH_TOKEN',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'CLOUDFLARE_API_TOKEN',
  'NETLIFY_AUTH_TOKEN',
  'GITHUB_TOKEN',
  'GOOGLE_CLIENT_SECRET',
  'SETUP_ADMIN_PASSWORD',
  'SETUP_ADMIN_TOTP_SECRET',
  'MAPTILER_API_KEY',
  'STADIA_API_KEY',
  'MAPBOX_ACCESS_TOKEN',
  'GOOGLE_MAPS_API_KEY',
] as const

const HEADER = '# Local operator secrets for the setup wizard. Gitignored. Do not commit.\n'

export function envPath(root: string): string {
  return join(root, ENV_FILE)
}

export function assertGitignored(root: string, relativePath: string): void {
  const result = spawnSync('git', ['check-ignore', '-q', '--', relativePath], { cwd: root, encoding: 'utf8' })
  if (result.status !== 0) {
    throw new Error(`Refusing to write ${relativePath} because it is not gitignored.`)
  }
}

export function parseEnv(text: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) continue
    let value = line.slice(eq + 1)
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    }
    map.set(key, value)
  }
  return map
}

function quoteEnv(value: string): string {
  if (/^[A-Za-z0-9_./:@+=-]*$/.test(value)) return value
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
}

export function serializeEnv(values: Map<string, string>): string {
  const lines = [HEADER.trimEnd()]
  for (const [key, value] of values) lines.push(`${key}=${quoteEnv(value)}`)
  return `${lines.join('\n')}\n`
}

export function readEnv(root: string): Map<string, string> {
  const path = envPath(root)
  if (!existsSync(path)) return new Map()
  return parseEnv(readFileSync(path, 'utf8'))
}

export function secretValues(root: string): string[] {
  const env = readEnv(root)
  const values: string[] = []
  for (const key of SECRET_ENV_KEYS) {
    const value = env.get(key)
    if (value) values.push(value)
  }
  return knownSecrets(values)
}

export function writeEnv(root: string, updates: Record<string, string | null>): void {
  assertGitignored(root, ENV_FILE)
  const next = readEnv(root)
  for (const [key, value] of Object.entries(updates)) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error('Refusing an unexpected environment key.')
    if (value === null || value === '') next.delete(key)
    else next.set(key, value)
  }
  const path = envPath(root)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, serializeEnv(next), { mode: 0o600 })
  chmodSync(path, 0o600)
}

export function redactEnv(root: string, text: string): string {
  return redact(text, secretValues(root))
}
