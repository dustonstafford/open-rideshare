import { App as CapApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { isNativePlatform } from './native'

export async function applyNativeChrome(dark: boolean): Promise<void> {
  if (!isNativePlatform()) return
  document.documentElement.classList.add('is-native')
  try {
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    await StatusBar.setOverlaysWebView({ overlay: true })
  } catch {
    /* Status bar APIs are missing on some WebViews. Safe-area CSS still applies. */
  }
}

export function subscribeNativeBackButton(): () => void {
  if (!isNativePlatform()) return () => undefined
  let remove: (() => Promise<void>) | undefined
  let disposed = false
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back()
      return
    }
    void CapApp.minimizeApp()
  })
    .then((handle) => {
      if (disposed) void handle.remove()
      else remove = handle.remove
    })
    .catch(() => undefined)
  return () => {
    disposed = true
    void remove?.()
  }
}

export function unregisterServiceWorkers(): void {
  if (!isNativePlatform() || typeof navigator === 'undefined' || !navigator.serviceWorker) return
  void navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) void registration.unregister()
  })
}
