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
  /** Lock-screen text. Rider names stay off this field. */
  lockBody?: string
}

export interface PushAuth {
  accessToken: () => Promise<string | null>
}

type NoticeListener = (notice: RideNotice) => void

const listeners = new Set<NoticeListener>()
let lastDeviceToken: string | null = null
let lastAuth: PushAuth | null = null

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

function appIsForeground(): boolean {
  if (typeof document === 'undefined') return true
  return document.visibilityState !== 'hidden'
}

export function lockScreenBody(notice: RideNotice): string {
  if (notice.lockBody) return notice.lockBody
  if (notice.kind === 'ride-offer') return 'A ride offer is waiting.'
  return notice.body
}

export async function nativeNotificationPermission(): Promise<NotifyPermission> {
  try {
    const push = await PushNotifications.checkPermissions()
    if (push.receive === 'granted' || push.receive === 'denied') return push.receive
    const local = await LocalNotifications.checkPermissions()
    if (local.display === 'granted' || local.display === 'denied' || local.display === 'prompt') return local.display
    return 'prompt'
  } catch {
    return browserNotificationPermission()
  }
}

export async function nativeRequestNotification(): Promise<NotifyPermission> {
  try {
    const push = await PushNotifications.requestPermissions()
    if (push.receive === 'granted' || push.receive === 'denied') {
      await LocalNotifications.requestPermissions().catch(() => undefined)
      return push.receive
    }
    const local = await LocalNotifications.requestPermissions()
    if (local.display === 'granted' || local.display === 'denied' || local.display === 'prompt') return local.display
    return 'prompt'
  } catch {
    return browserRequestNotification()
  }
}

async function postDeviceToken(token: string, action: 'register' | 'unregister'): Promise<void> {
  const url = pushRegisterUrl()
  if (!url) return
  const accessToken = lastAuth ? await lastAuth.accessToken() : null
  if (!accessToken) return
  await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ token, platform: nativePlatformName(), action }),
  })
}

export async function unregisterPush(): Promise<void> {
  const token = lastDeviceToken
  lastDeviceToken = null
  if (!token) return
  await postDeviceToken(token, 'unregister').catch(() => undefined)
}

/** Registers for native push when the operator configured a hook and permission is granted. */
export async function startPushPlumbing(auth?: PushAuth): Promise<() => void> {
  lastAuth = auth ?? lastAuth
  if (!isNativePlatform()) return () => undefined
  if (!pushRegisterUrl()) return () => undefined
  const removers: Array<() => void> = []
  try {
    const registration = await PushNotifications.addListener('registration', (token) => {
      lastDeviceToken = token.value
      void postDeviceToken(token.value, 'register').catch(() => undefined)
    })
    removers.push(() => {
      void registration.remove()
    })
    const received = await PushNotifications.addListener('pushNotificationReceived', (event) => {
      const title = event.title || 'Trip update'
      const body = event.body || ''
      const kind: RideNoticeKind = event.data?.kind === 'ride-offer' ? 'ride-offer' : 'trip-update'
      const notice = { kind, title, body, lockBody: lockScreenBody({ kind, title, body }) }
      if (appIsForeground()) emit(notice)
    })
    removers.push(() => {
      void received.remove()
    })
    const push = await PushNotifications.checkPermissions()
    if (push.receive === 'granted') await PushNotifications.register()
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
  if (appIsForeground()) {
    emit(notice)
    return
  }
  const body = lockScreenBody(notice)
  if (!isNativePlatform()) {
    await browserNotify(notice.title, body)
    return
  }
  await nativeNotify(notice.title, body)
}
