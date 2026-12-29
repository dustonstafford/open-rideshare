import { LocalNotifications } from '@capacitor/local-notifications'
import { PushNotifications } from '@capacitor/push-notifications'
import { operator } from '../../operator.config'
import {
  browserNotificationPermission,
  browserNotify,
  browserRequestNotification,
  type NotifyPermission,
} from './browser'
import { isNativePlatform, nativePlatformName } from './native'

export type RideNoticeKind = 'ride-offer' | 'trip-update'

export interface RideNotice {
  kind: RideNoticeKind
  title: string
  body: string
}

type NoticeListener = (notice: RideNotice) => void

const listeners = new Set<NoticeListener>()

export function subscribeRideNotices(listener: NoticeListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emit(notice: RideNotice): void {
  for (const listener of listeners) listener(notice)
}

function pushRegisterUrl(): string | null {
  if (!operator.push.enabled) return null
  const url = operator.push.registerUrl.trim()
  if (!url.startsWith('https://')) return null
  return url
}

export async function nativeNotificationPermission(): Promise<NotifyPermission> {
  try {
    const result = await LocalNotifications.checkPermissions()
    if (result.display === 'granted' || result.display === 'denied' || result.display === 'prompt') return result.display
    return 'prompt'
  } catch {
    return browserNotificationPermission()
  }
}

export async function nativeRequestNotification(): Promise<NotifyPermission> {
  try {
    const result = await LocalNotifications.requestPermissions()
    if (result.display === 'granted' || result.display === 'denied' || result.display === 'prompt') return result.display
    return 'prompt'
  } catch {
    return browserRequestNotification()
  }
}

async function postDeviceToken(token: string): Promise<void> {
  const url = pushRegisterUrl()
  if (!url) return
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, platform: nativePlatformName() }),
  })
}

/** Registers for native push when the operator configured a hook. Falls back to in-app notices. */
export async function startPushPlumbing(): Promise<() => void> {
  if (!isNativePlatform()) return () => undefined
  if (!pushRegisterUrl()) return () => undefined
  const removers: Array<() => void> = []
  try {
    const push = await PushNotifications.checkPermissions()
    if (push.receive !== 'granted') await PushNotifications.requestPermissions()
    await PushNotifications.register()
    const registration = await PushNotifications.addListener('registration', (token) => {
      void postDeviceToken(token.value).catch(() => undefined)
    })
    removers.push(() => {
      void registration.remove()
    })
    const received = await PushNotifications.addListener('pushNotificationReceived', (event) => {
      const title = event.title || 'Trip update'
      const body = event.body || ''
      const kind: RideNoticeKind = event.data?.kind === 'ride-offer' ? 'ride-offer' : 'trip-update'
      emit({ kind, title, body })
      void nativeNotify(title, body)
    })
    removers.push(() => {
      void received.remove()
    })
  } catch {
    /* Provider files are operator-supplied. The in-app path still works. */
  }
  return () => {
    for (const remove of removers) remove()
  }
}

export async function nativeNotify(title: string, body: string): Promise<void> {
  try {
    await LocalNotifications.schedule({
      notifications: [{ id: Date.now() % 1_000_000, title, body }],
    })
  } catch {
    await browserNotify(title, body)
  }
}

export async function announceRideNotice(notice: RideNotice): Promise<void> {
  emit(notice)
  if (!isNativePlatform()) {
    await browserNotify(notice.title, notice.body)
    return
  }
  await nativeNotify(notice.title, notice.body)
}
