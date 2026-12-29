import { PrimaryButton } from './PrimaryButton'

export type PermissionKind = 'location-online' | 'notifications'

const copy: Record<PermissionKind, { title: string; body: string; allow: string; skip: string }> = {
  'location-online': {
    title: 'Location while you are online',
    body: 'While you are online, this app uses your location so riders can find you and so the trip can be measured. On the phone apps that includes the background, with a persistent notice on Android. Going offline stops it. The app keeps the latest point for the current ride. It does not keep a location trail.',
    allow: 'Allow location',
    skip: 'Not now',
  },
  notifications: {
    title: 'Ride offers and trip updates',
    body: 'Notifications tell you about a ride offer or a trip update when the app is not on screen. If you skip this, the same notices still appear in the app.',
    allow: 'Allow notifications',
    skip: 'Not now',
  },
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
  const text = copy[kind]
  return (
    <section className="sheet permission-sheet" role="dialog" aria-modal="true" aria-labelledby="permission-title">
      <h1 id="permission-title">{text.title}</h1>
      <p className="lede">{text.body}</p>
      <PrimaryButton onClick={onAllow}>{text.allow}</PrimaryButton>
      <button type="button" className="text-btn" onClick={onSkip}>
        {text.skip}
      </button>
    </section>
  )
}
