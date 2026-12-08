import type { LngLat } from '../domain/geo'

export async function browserCurrentPosition(): Promise<LngLat | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lng: position.coords.longitude, lat: position.coords.latitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    )
  })
}

export function browserWatchPosition(onChange: (point: LngLat) => void): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return () => undefined
  const id = navigator.geolocation.watchPosition(
    (position) => onChange({ lng: position.coords.longitude, lat: position.coords.latitude }),
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 5000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}

export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported'

export function browserNotificationPermission(): NotifyPermission {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return Notification.permission
  return 'prompt'
}

export async function browserRequestNotification(): Promise<NotifyPermission> {
  if (typeof Notification === 'undefined') return 'unsupported'
  const result = await Notification.requestPermission()
  if (result === 'granted' || result === 'denied') return result
  return 'prompt'
}

export async function browserNotify(title: string, body: string): Promise<void> {
  if (typeof Notification === 'undefined') return
  if (Notification.permission !== 'granted') return
  new Notification(title, { body })
}
