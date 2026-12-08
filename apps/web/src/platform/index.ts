import { Capacitor, registerPlugin } from '@capacitor/core'
import type { LngLat } from '../domain/geo'
import {
  browserCurrentPosition,
  browserNotify,
  browserNotificationPermission,
  browserRequestNotification,
  browserWatchPosition,
  type NotifyPermission,
} from './browser'

/**
 * Platform features go through these functions.
 * On the web they use the browser. Inside a Capacitor shell the same names
 * call the native plugins when those packages are installed (`cap sync`).
 * The PWA does not need the native packages to build.
 */

interface GeoPlugin {
  getCurrentPosition(options?: {
    enableHighAccuracy?: boolean
    timeout?: number
  }): Promise<{ coords: { latitude: number; longitude: number } }>
  watchPosition(
    options: { enableHighAccuracy?: boolean },
    callback: (position: { coords: { latitude: number; longitude: number } } | null, err?: unknown) => void,
  ): Promise<string>
  clearWatch(options: { id: string }): Promise<void>
}

interface AppPlugin {
  getLaunchUrl(): Promise<{ url: string } | undefined>
  addListener(event: 'appUrlOpen', handler: (event: { url: string }) => void): Promise<{ remove: () => Promise<void> }>
}

interface LocalNotificationsPlugin {
  checkPermissions(): Promise<{ display: NotifyPermission }>
  requestPermissions(): Promise<{ display: NotifyPermission }>
  schedule(options: { notifications: { id: number; title: string; body: string }[] }): Promise<void>
}

const Geolocation = registerPlugin<GeoPlugin>('Geolocation')
const AppPluginRef = registerPlugin<AppPlugin>('App')
const LocalNotifications = registerPlugin<LocalNotificationsPlugin>('LocalNotifications')

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export async function getCurrentPosition(): Promise<LngLat | null> {
  if (isNativePlatform()) {
    try {
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 8000 })
      return { lng: position.coords.longitude, lat: position.coords.latitude }
    } catch {
      return browserCurrentPosition()
    }
  }
  return browserCurrentPosition()
}

export function watchPosition(onChange: (point: LngLat) => void): () => void {
  if (!isNativePlatform()) return browserWatchPosition(onChange)
  let watchId: string | null = null
  let stopped = false
  void Geolocation.watchPosition({ enableHighAccuracy: true }, (position) => {
    if (position) onChange({ lng: position.coords.longitude, lat: position.coords.latitude })
  })
    .then((id) => {
      watchId = id
      if (stopped) void Geolocation.clearWatch({ id })
    })
    .catch(() => undefined)
  return () => {
    stopped = true
    if (watchId) void Geolocation.clearWatch({ id: watchId })
  }
}

export async function notificationPermission(): Promise<NotifyPermission> {
  if (!isNativePlatform()) return browserNotificationPermission()
  try {
    const result = await LocalNotifications.checkPermissions()
    return result.display
  } catch {
    return browserNotificationPermission()
  }
}

export async function requestNotificationPermission(): Promise<NotifyPermission> {
  if (!isNativePlatform()) return browserRequestNotification()
  try {
    const result = await LocalNotifications.requestPermissions()
    return result.display
  } catch {
    return browserRequestNotification()
  }
}

export async function notify(title: string, body: string): Promise<void> {
  if (!isNativePlatform()) {
    await browserNotify(title, body)
    return
  }
  try {
    await LocalNotifications.schedule({
      notifications: [{ id: Date.now() % 1_000_000, title, body }],
    })
  } catch {
    await browserNotify(title, body)
  }
}

export async function getInitialUrl(): Promise<string> {
  if (isNativePlatform()) {
    try {
      const launch = await AppPluginRef.getLaunchUrl()
      if (launch?.url) return launch.url
    } catch {
      /* fall through to the web view location */
    }
  }
  return window.location.href
}

export type { NotifyPermission }

export function subscribeToUrls(onUrl: (url: string) => void): () => void {
  let removeNative: (() => Promise<void>) | undefined
  let disposed = false
  if (isNativePlatform()) {
    void AppPluginRef.addListener('appUrlOpen', (event) => {
      if (event.url) onUrl(event.url)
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
