/** Patterns that are secrets even when we do not know the current value. */
const SECRET_PATTERNS: RegExp[] = [
  /sk_(?:test|live)_[A-Za-z0-9]+/g,
  /rk_(?:test|live)_[A-Za-z0-9]+/g,
  /whsec_[A-Za-z0-9]+/g,
  /sb_secret_[A-Za-z0-9_]+/g,
  /sbp_[A-Za-z0-9]+/g,
  /ghp_[A-Za-z0-9]+/g,
  /gho_[A-Za-z0-9]+/g,
  /github_pat_[A-Za-z0-9_]+/g,
  /[ps]k\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
  /AIza[0-9A-Za-z_-]{20,}/g,
]

const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g

export function jwtRole(token: string): string | null {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return null
  try {
    const json = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { role?: unknown }
    return typeof json.role === 'string' ? json.role : null
  } catch {
    return null
  }
}

export function findSecret(text: string): string | null {
  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0
    if (pattern.test(text)) return 'secret pattern'
  }
  JWT.lastIndex = 0
  const match = JWT.exec(text)
  if (match && jwtRole(match[0]) === 'service_role') return 'service role'
  return null
}

/**
 * Replace secret values and known secret strings. Short values are ignored so
 * a placeholder cannot blank out ordinary words.
 */
export function redact(text: string, known: readonly string[] = []): string {
  let out = text
  const secrets = [...known].filter((value) => value.length >= 8).sort((a, b) => b.length - a.length)
  for (const secret of secrets) out = out.split(secret).join('[redacted]')
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, '[redacted]')
  out = out.replace(JWT, (token) => (jwtRole(token) === 'anon' ? token : '[redacted]'))
  return out
}

export function knownSecrets(values: Iterable<string>): string[] {
  return [...values].filter((value) => value.length >= 8)
}
