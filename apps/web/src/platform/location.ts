import { registerPlugin } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { LngLat } from '../domain/geo'
import { browserCurrentPosition } from './browser'
import { isNativePlatform, nativePlatformName } from './native'
import { startPresenceHeartbeat } from './presenceUpload'

/**
 * Background location while a driver is online uses
 * `@capacitor-community/background-geolocation` 1.3.2, MIT license.
 * MIT is compatible with this project's Apache 2.0 license.
 * The watcher keeps only the latest point. It does not store a trail.
 */

interface BackgroundGeolocationPlugin {
  addWatcher(
    options: {
      backgroundMessage?: string
      backgroundTitle?: string
      requestPermissions?: boolean
      stale?: boolean
      distanceFilter?: number
    },
    callback: (
      position?: { latitude: number; longitude: number },
      error?: { code?: string },
    ) => void,
  ): Promise<string>
  removeWatcher(options: { id: string }): Promise<void>
}

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation')

export type LocationPermissionState = 'granted' | 'denied' | 'prompt'

/** Latest online-driver point only. Cleared when the driver goes offline. */
let latestDriverPoint: LngLat | null = null

function pointFrom(latitude: number, longitude: number): LngLat {
  return { lng: longitude, lat: latitude }
}

export function latestOnlineDriverPoint(): LngLat | null {
  return latestDriverPoint
}

export async function locationPermissionState(): Promise<LocationPermissionState> {
  if (!isNativePlatform()) {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return 'prompt'
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' })
      if (status.state === 'granted' || status.state === 'denied') return status.state
      return 'prompt'
    } catch {
      return 'prompt'
    }
  }
  try {
    const status = await Geolocation.checkPermissions()
    if (status.location === 'granted' || status.coarseLocation === 'granted') return 'granted'
    if (status.location === 'denied' && status.coarseLocation === 'denied') return 'denied'
    return 'prompt'
  } catch {
    return 'prompt'
  }
}

export async function requestLocationPermission(): Promise<boolean> {
  if (!isNativePlatform()) {
    const point = await browserCurrentPosition()
    return point !== null
  }
  try {
    const status = await Geolocation.requestPermissions()
    return status.location === 'granted' || status.coarseLocation === 'granted'
  } catch {
    return false
  }
}

export async function nativeCurrentPosition(): Promise<LngLat | null> {
  try {
    await Geolocation.requestPermissions()
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 8000 })
    return pointFrom(position.coords.latitude, position.coords.longitude)
  } catch {
    return browserCurrentPosition()
  }
}

export function nativeWatchPosition(onChange: (point: LngLat) => void, onDenied?: () => void): () => void {
  let watchId: string | null = null
  let stopped = false
  void Geolocation.watchPosition({ enableHighAccuracy: true }, (position, error) => {
    if (error) {
      onDenied?.()
      return
    }
    if (position) onChange(pointFrom(position.coords.latitude, position.coords.longitude))
  })
    .then((id) => {
      watchId = id
      if (stopped) void Geolocation.clearWatch({ id })
    })
    .catch(() => onDenied?.())
  return () => {
    stopped = true
    if (watchId) void Geolocation.clearWatch({ id: watchId })
  }
}

async function ensureAndroidTrackingNotice(): Promise<void> {
  if (nativePlatformName() !== 'android') return
  try {
    const current = await LocalNotifications.checkPermissions()
    if (current.display !== 'granted') await LocalNotifications.requestPermissions()
  } catch {
    /* The foreground service can still start. The notice is best-effort. */
  }
}

function isNotAuthorized(error?: { code?: string | number }): boolean {
  if (!error) return false
  return error.code === 'NOT_AUTHORIZED' || error.code === 1 || error.code === '1'
}

/** Latest driver point only. Stops when the returned function runs. */
export function watchDriverOnlinePosition(
  onChange: (point: LngLat) => void,
  onDenied?: () => void,
): () => void {
  const remember = (point: LngLat) => {
    latestDriverPoint = point
    onChange(point)
  }
  const stopHeartbeat = startPresenceHeartbeat(
    () => latestDriverPoint,
    (point) => remember(point),
  )
  if (!isNativePlatform()) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      stopHeartbeat()
      onDenied?.()
      return () => undefined
    }
    const id = navigator.geolocation.watchPosition(
      (position) => remember(pointFrom(position.coords.latitude, position.coords.longitude)),
      (error) => {
        if (isNotAuthorized(error)) onDenied?.()
      },
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => {
      stopHeartbeat()
      latestDriverPoint = null
      navigator.geolocation.clearWatch(id)
    }
  }
  let watchId: string | null = null
  let fallbackStop: (() => void) | undefined
  let stopped = false
  void ensureAndroidTrackingNotice()
    .then(() =>
      BackgroundGeolocation.addWatcher(
        {
          backgroundTitle: 'You are online',
          backgroundMessage: 'Location is used while you are online so riders can find you. Going offline stops it.',
          requestPermissions: false,
          stale: false,
          distanceFilter: 15,
        },
        (position, error) => {
          if (isNotAuthorized(error)) {
            onDenied?.()
            return
          }
          if (position) remember(pointFrom(position.latitude, position.longitude))
        },
      ),
    )
    .then((id) => {
      watchId = id
      if (stopped) void BackgroundGeolocation.removeWatcher({ id })
    })
    .catch(() => {
      if (!stopped) fallbackStop = nativeWatchPosition(remember, onDenied)
    })
  return () => {
    stopped = true
    stopHeartbeat()
    latestDriverPoint = null
    fallbackStop?.()
    if (watchId) void BackgroundGeolocation.removeWatcher({ id: watchId })
  }
}
