import { operator } from './operator.config'

/**
 * Used only when an operator wraps the built PWA with Capacitor.
 * The PWA build does not require the Capacitor CLI.
 * App ids come from operator.config.ts. iOS and Android match unless
 * the native project is given a different bundle id after `cap add`.
 */
const config = {
  appId: operator.appIds.android || operator.appIds.ios,
  appName: operator.appName,
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
  },
}

export default config
