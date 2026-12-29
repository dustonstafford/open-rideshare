import { Capacitor } from '@capacitor/core'

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function nativePlatformName(): 'ios' | 'android' | 'web' {
  try {
    const name = Capacitor.getPlatform()
    if (name === 'ios' || name === 'android') return name
    return 'web'
  } catch {
    return 'web'
  }
}
