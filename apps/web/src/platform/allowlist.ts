import { operator } from '../../operator.config'

export interface AllowlistConfig {
  domain: string
  urlScheme: string
  extra: string[]
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

function configFromOperator(): AllowlistConfig {
  return {
    domain: operator.domain,
    urlScheme: operator.urlScheme,
    extra: operator.auth.redirectAllowlist,
  }
}

function hostOf(value: string): string {
  return value.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase()
}

/** True when a deep link or OAuth return is one this operator published. */
export function isAllowedAppUrl(href: string, config: AllowlistConfig = configFromOperator()): boolean {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return false
  }
  if (url.protocol === 'javascript:' || url.protocol === 'data:' || url.protocol === 'file:') return false

  const scheme = config.urlScheme.replace(/:$/, '').toLowerCase()
  if (scheme && url.protocol === `${scheme}:`) return true

  if (url.protocol === 'capacitor:' && url.hostname === 'localhost') return true

  if (url.protocol === 'https:' || url.protocol === 'http:') {
    const host = url.hostname.toLowerCase()
    if (LOCAL_HOSTS.has(host)) return url.protocol === 'http:' || url.protocol === 'https:'
    if (host === 'localhost') return true
    const domain = hostOf(config.domain)
    if (domain && (host === domain || host.endsWith(`.${domain}`))) return url.protocol === 'https:'
  }

  return config.extra.some((allowed) => {
    try {
      const expected = new URL(allowed)
      return expected.protocol === url.protocol && expected.host === url.host && url.href.startsWith(expected.origin)
    } catch {
      return false
    }
  })
}

export function nativeAuthRedirect(config: AllowlistConfig = configFromOperator()): string {
  const scheme = config.urlScheme.replace(/:$/, '')
  return `${scheme}://auth/callback`
}

export function webAuthRedirect(origin: string, pathname: string): string {
  return `${origin}${pathname}`
}
