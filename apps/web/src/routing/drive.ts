import type { AppRole } from '../auth/roles'
import { isApprovedDriver } from '../auth/roles'

export type DrivePage = 'home' | 'earnings' | 'rates' | 'account' | 'hotspots'

const pages = new Set<DrivePage>(['home', 'earnings', 'rates', 'account', 'hotspots'])

export function isDrivePath(pathname: string): boolean {
  return pathname === '/drive' || pathname.startsWith('/drive/')
}

export function pathForDrive(page: DrivePage): string {
  return page === 'home' ? '/drive' : `/drive/${page}`
}

export function parseDrivePath(pathname: string): DrivePage | null {
  if (!isDrivePath(pathname)) return null
  if (pathname === '/drive' || pathname === '/drive/') return 'home'
  const page = pathname.slice('/drive/'.length).replace(/\/$/, '')
  return pages.has(page as DrivePage) ? (page as DrivePage) : null
}

/** Approved drivers may open /drive. Everyone else is sent back to the rider app. */
export function driveGuard(role: AppRole, pathname: string): { allowed: true; page: DrivePage | null } | { allowed: false; redirect: '/' } {
  if (!isDrivePath(pathname)) return { allowed: true, page: null }
  if (!isApprovedDriver(role)) return { allowed: false, redirect: '/' }
  const page = parseDrivePath(pathname)
  if (!page) return { allowed: false, redirect: '/' }
  return { allowed: true, page }
}
