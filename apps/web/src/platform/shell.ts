import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { isNativePlatform } from './native'

export async function applyNativeChrome(dark: boolean): Promise<void> {
  if (!isNativePlatform()) return
  document.documentElement.classList.add('is-native')
  try {
    await StatusBar.setOverlaysWebView({ overlay: true })
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
  } catch {
    /* Status bar plugin is absent in the browser preview. */
  }
}

export function subscribeNativeBackButton(): () => void {
  if (!isNativePlatform()) return () => undefined
  let remove: (() => Promise<void>) | undefined
  let disposed = false
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack || window.history.length > 1) {
      window.history.back()
      return
    }
    void App.minimizeApp()
  }).then((handle) => {
    if (disposed) void handle.remove()
    else remove = handle.remove
  })
  return () => {
    disposed = true
    void remove?.()
  }
}

export async function unregisterServiceWorkers(): Promise<void> {
  if (!isNativePlatform() || typeof navigator === 'undefined' || !navigator.serviceWorker) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  await Promise.all(registrations.map((registration) => registration.unregister()))
}
