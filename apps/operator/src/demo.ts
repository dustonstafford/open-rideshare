export const demoBanner = 'Demo: fake data, no real rides or payments'

export function riderAndDriverLinks(base: string, origin = 'https://dustonstafford.github.io'): { rider: string; driver: string } {
  const root = new URL('..', origin + (base.endsWith('/') ? base : `${base}/`))
  return {
    rider: root.pathname,
    driver: new URL('drive', root).pathname,
  }
}
