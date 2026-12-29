import { operator } from '../../operator.config'

export interface AllowlistConfig {
  domain: string
  urlScheme: string
  extra: string[]
  /** Cleartext localhost is for local Vite only. Store builds leave this off. */
  allowHttpLocalhost?: boolean
}

export function operatorAllowlist(): AllowlistConfig {
  return {
    domain: operator.domain,
    urlScheme: operator.urlScheme,
    extra: operator.auth.redirectAllowlist,
    allowHttpLocalhost: import.meta.env.DEV,
  }
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase()
}

function isLocalHttpHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1'
}

/** True when a deep link or OAuth return belongs to this operator's app. */
export function isAllowedAppUrl(href: string, config: AllowlistConfig = operatorAllowlist()): boolean {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return false
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase()
  if (scheme === 'javascript' || scheme === 'data' || scheme === 'file') return false

  if (scheme === config.urlScheme.toLowerCase()) return true

  if (scheme === 'capacitor' && hostOf(url) === 'localhost') return true

  if (scheme === 'https' && hostOf(url) === 'localhost') return true

  if (scheme === 'http' && isLocalHttpHost(hostOf(url))) {
    return config.allowHttpLocalhost === true
  }

  if (scheme === 'https') {
    const host = hostOf(url)
    const domain = config.domain.toLowerCase()
    if (host === domain || host === `www.${domain}`) return true
  }

  return config.extra.some((allowed) => {
    try {
      const allowedUrl = new URL(allowed)
      return url.origin === allowedUrl.origin && url.pathname.startsWith(allowedUrl.pathname)
    } catch {
      return href === allowed || href.startsWith(`${allowed}?`) || href.startsWith(`${allowed}#`)
    }
  })
}

export function nativeAuthRedirect(config: AllowlistConfig = operatorAllowlist()): string {
  return `${config.urlScheme}://auth/callback`
}

/** Native OAuth and magic-link returns use only this path. */
export function isNativeAuthCallback(href: string, config: AllowlistConfig = operatorAllowlist()): boolean {
  if (!isAllowedAppUrl(href, config)) return false
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return false
  }
  const scheme = url.protocol.replace(/:$/, '').toLowerCase()
  if (scheme !== config.urlScheme.toLowerCase()) return false
  const path = `${url.hostname}${url.pathname}`.replace(/\/+$/, '')
  return path === 'auth/callback'
}

export function webAuthRedirect(origin: string, pathname: string): string {
  return `${origin}${pathname}`
}
