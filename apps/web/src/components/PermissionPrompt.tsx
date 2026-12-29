import { nativePlatformName } from '../platform/native'
import { PrimaryButton } from './PrimaryButton'

export type PermissionKind = 'location-online' | 'notifications'

export function locationPermissionBody(platform: 'ios' | 'android' | 'web' = nativePlatformName()): string {
  if (platform === 'web') {
    return 'While you are online, this page uses your location so riders can find you. Going offline stops it. During pickup and the trip, a GPS trace may be kept for up to 7 days.'
  }
  return 'While you are online, location continues if you leave the app, so riders can find you. Going offline stops it. During pickup and the trip, a GPS trace may be kept for up to 7 days.'
}

export function PermissionPrompt({
  kind,
  onAllow,
  onSkip,
}: {
  kind: PermissionKind
  onAllow: () => void
  onSkip: () => void
}) {
  const location = kind === 'location-online'
  const title = location ? 'Location while you are online' : 'Ride offers and trip updates'
  const body = location
    ? locationPermissionBody()
    : 'Notifications tell you about a ride offer or a trip update when the app is not on screen. If you skip this, the same notices still appear in the app.'
  return (
    <section className="sheet permission-sheet" role="dialog" aria-modal="true" aria-labelledby="permission-title">
      <h1 id="permission-title">{title}</h1>
      <p className="lede">{body}</p>
      <PrimaryButton onClick={onAllow}>Continue</PrimaryButton>
      <button type="button" className="text-btn" onClick={onSkip}>
        Not now
      </button>
    </section>
  )
}
