import { App as CapApp } from '@capacitor/app'
import type { LngLat } from '../domain/geo'
import { isAllowedAppUrl } from './allowlist'
import {
  browserCurrentPosition,
  browserNotificationPermission,
  browserRequestNotification,
  browserWatchPosition,
  type NotifyPermission,
} from './browser'
import {
  latestOnlineDriverPoint,
  locationPermissionState,
  nativeCurrentPosition,
  nativeWatchPosition,
  requestLocationPermission as requestNativeOrBrowserLocation,
  watchDriverOnlinePosition,
} from './location'
import { isNativePlatform } from './native'
import {
  announceRideNotice,
  nativeNotificationPermission,
  nativeNotify,
  nativeRequestNotification,
  startPushPlumbing,
  subscribeRideNotices,
  unregisterPush,
  type RideNotice,
} from './push'

/**
 * Platform features go through these functions.
 * The browser uses web geolocation and the Notification API.
 * The Capacitor apps use native location, push, and deep links.
 */

export { isNativePlatform }
export { latestOnlineDriverPoint, locationPermissionState, watchDriverOnlinePosition }
export { announceRideNotice, startPushPlumbing, subscribeRideNotices, unregisterPush }
export type { NotifyPermission, RideNotice }

export async function requestLocationPermission(): Promise<boolean> {
  return requestNativeOrBrowserLocation()
}

export async function getCurrentPosition(): Promise<LngLat | null> {
  if (isNativePlatform()) return nativeCurrentPosition()
  return browserCurrentPosition()
}

export function watchPosition(onChange: (point: LngLat) => void): () => void {
  if (!isNativePlatform()) return browserWatchPosition(onChange)
  return nativeWatchPosition(onChange)
}

export async function notificationPermission(): Promise<NotifyPermission> {
  if (!isNativePlatform()) return browserNotificationPermission()
  return nativeNotificationPermission()
}

export async function requestNotificationPermission(): Promise<NotifyPermission> {
  if (!isNativePlatform()) return browserRequestNotification()
  return nativeRequestNotification()
}

export async function notify(title: string, body: string): Promise<void> {
  if (!isNativePlatform()) {
    const { browserNotify } = await import('./browser')
    await browserNotify(title, body)
    return
  }
  await nativeNotify(title, body)
}

export async function getInitialUrl(): Promise<string> {
  if (isNativePlatform()) {
    try {
      const launch = await CapApp.getLaunchUrl()
      if (launch?.url && isAllowedAppUrl(launch.url)) return launch.url
    } catch {
      /* fall through to the web view location */
    }
  }
  return window.location.href
}

export function subscribeToUrls(onUrl: (url: string) => void): () => void {
  let removeNative: (() => Promise<void>) | undefined
  let disposed = false
  if (isNativePlatform()) {
    void CapApp.addListener('appUrlOpen', (event) => {
      if (event.url && isAllowedAppUrl(event.url)) onUrl(event.url)
    })
      .then((handle) => {
        if (disposed) void handle.remove()
        else removeNative = handle.remove
      })
      .catch(() => undefined)
  }
  const onPop = () => onUrl(window.location.href)
  window.addEventListener('popstate', onPop)
  return () => {
    disposed = true
    window.removeEventListener('popstate', onPop)
    void removeNative?.()
  }
}
