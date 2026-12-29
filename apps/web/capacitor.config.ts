import type { CapacitorConfig } from '@capacitor/cli'
import { operator } from './operator.config'

/**
 * Native wrap of the same Vite build the PWA uses.
 * webDir is the local dist folder. There is no remote server URL.
 * App id and name come from operator.config.ts so each operator can brand the store apps.
 */
const config: CapacitorConfig = {
  appId: operator.appIds.android || operator.appIds.ios,
  appName: operator.appName,
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // Background location callbacks otherwise stop after about five minutes.
    useLegacyBridge: true,
  },
  ios: {
    contentInset: 'automatic',
    scheme: operator.urlScheme,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
    },
  },
}

export default config
