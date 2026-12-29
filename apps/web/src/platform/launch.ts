import { parseHandoff, type HandoffInput } from '@open-rideshare/operator-protocol'

export type ThemeChoice = 'system' | 'light' | 'dark'

export type DemoScreen =
  | 'signin'
  | 'home'
  | 'pickup'
  | 'dropoff'
  | 'standby'
  | 'match'
  | 'reprice'
  | 'booked'
  | 'ontrip'
  | 'rating'
  | 'tip'
  | 'sos'
  | 'safety'
  | 'history'
  | 'receipt'
  | 'account'
  | 'payment'
  | 'help'
  | 'onboarding'
  | 'pending'
  | 'driver'
  | 'driver-offline'
  | 'driver-offer'
  | 'driver-stop'
  | 'driver-new'
  | 'driver-nav'
  | 'driver-trip'
  | 'driver-earnings'
  | 'driver-rates'
  | 'driver-arrived'
  | 'driver-hotspots'
  | 'driver-positioning'
  | 'pickup-wait'
  | 'pickup-extend'
  | 'stops'
  | 'schedule'
  | 'schedule-due'
  | 'av-ride'
  | 'av-consent'
  | 'fleet'
  | 'compare-operators'
  | 'location-permission'
  | 'notify-permission'

export type DriverStatus = 'none' | 'pending' | 'approved'

export interface LaunchParams {
  href: string
  theme: ThemeChoice | null
  screen: DemoScreen | null
  trip: string | null
  driver: DriverStatus | null
  freeze: boolean
  receiptId: string | null
  /** Demo: the rider asked for a verified wheelchair-accessible vehicle. */
  wheelchairAccessibleOnly: boolean
  /** Coarse trip from another operator. Null when this is not a handoff. */
  handoff: HandoffInput | null
}

const screens = new Set<DemoScreen>([
  'signin',
  'home',
  'pickup',
  'dropoff',
  'standby',
  'match',
  'reprice',
  'booked',
  'ontrip',
  'rating',
  'tip',
  'sos',
  'safety',
  'history',
  'receipt',
  'account',
  'payment',
  'help',
  'onboarding',
  'pending',
  'driver',
  'driver-offline',
  'driver-offer',
  'driver-stop',
  'driver-new',
  'driver-nav',
  'driver-trip',
  'driver-earnings',
  'driver-rates',
  'driver-arrived',
  'driver-hotspots',
  'driver-positioning',
  'pickup-wait',
  'pickup-extend',
  'stops',
  'schedule',
  'schedule-due',
  'av-ride',
  'av-consent',
  'fleet',
  'compare-operators',
  'location-permission',
  'notify-permission',
])

export function parseLaunchUrl(href: string): LaunchParams {
  const url = new URL(href, 'https://rides.local')
  const themeParam = url.searchParams.get('theme')
  const screenParam = url.searchParams.get('screen')
  const driverParam = url.searchParams.get('driver')
  const theme: ThemeChoice | null =
    themeParam === 'light' || themeParam === 'dark' || themeParam === 'system' ? themeParam : null
  const screen = screenParam && screens.has(screenParam as DemoScreen) ? (screenParam as DemoScreen) : null
  const driver: DriverStatus | null =
    driverParam === 'none' || driverParam === 'pending' || driverParam === 'approved' ? driverParam : null
  return {
    href,
    theme,
    screen,
    trip: url.searchParams.get('trip'),
    driver,
    freeze: url.searchParams.get('freeze') === '1',
    receiptId: url.searchParams.get('receipt'),
    wheelchairAccessibleOnly: url.searchParams.get('wav') === 'only',
    handoff: readHandoff(href),
  }
}

function readHandoff(href: string): HandoffInput | null {
  try {
    return parseHandoff(href)
  } catch {
    return null
  }
}
