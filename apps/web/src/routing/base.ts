/** Join an app path onto Vite's base, which is `/` locally and `/open-rideshare/` on Pages. */
export function joinBase(path: string, base: string): string {
  const prefix = base.endsWith('/') ? base : `${base}/`
  const clean = path.replace(/^\//, '')
  if (prefix === '/') return clean ? `/${clean}` : '/'
  return clean ? `${prefix}${clean}` : prefix
}

/** Turn a browser pathname back into an app path such as `/` or `/drive`. */
export function stripBase(pathname: string, base: string): string {
  const prefix = base.endsWith('/') ? base.slice(0, -1) : base
  if (!prefix) return pathname || '/'
  if (pathname === prefix) return '/'
  if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length) || '/'
  return pathname || '/'
}

export function withBase(path: string): string {
  return joinBase(path, import.meta.env.BASE_URL)
}

export function publicUrl(path: string): string {
  return path.startsWith('/') ? withBase(path) : path
}

export function appPathname(): string {
  return stripBase(window.location.pathname, import.meta.env.BASE_URL)
}
