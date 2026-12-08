import type { AppRole } from '../auth/roles'
import type { Session } from '../auth/types'
import type { ServiceSettings } from '../data/types'
import type { ThemeChoice } from '../platform/launch'
import type { NotifyPermission } from '../platform/browser'

export function AccountScreen({
  appName,
  description,
  session,
  role,
  onDriveWithUs,
  onSwitchToDriving,
  theme,
  onTheme,
  settings,
  emergencyName,
  emergencyPhone,
  onEmergency,
  supportEnabled,
  termsUrl,
  privacyUrl,
  notificationPermission,
  onEnableNotifications,
  onOpenPayment,
  onOpenHelp,
  onSignOut,
}: {
  appName: string
  description: string
  session: Session
  role: AppRole
  onDriveWithUs: () => void
  onSwitchToDriving: () => void
  theme: ThemeChoice
  onTheme: (theme: ThemeChoice) => void
  settings: ServiceSettings
  emergencyName: string
  emergencyPhone: string
  onEmergency: (name: string, phone: string) => void
  supportEnabled: boolean
  termsUrl: string
  privacyUrl: string
  notificationPermission: NotifyPermission | null
  onEnableNotifications: () => void
  onOpenPayment: () => void
  onOpenHelp: () => void
  onSignOut: () => void
}) {
  return (
    <section className="sheet tall" aria-labelledby="account-title">
      <h1 id="account-title">Account & Settings</h1>
      {role === 'rider' && (
        <button type="button" className="menu-row" onClick={onDriveWithUs}>
          <span>Drive with us</span>
          <small>Apply to drive</small>
        </button>
      )}
      {role === 'pending_driver' && (
        <p className="note" role="status">
          Pending operator approval. You can't go online until your operator approves your profile, vehicle,
          documents, and insurance.
        </p>
      )}
      {role === 'driver' && (
        <button type="button" className="menu-row" onClick={onSwitchToDriving}>
          <span>Switch to driving</span>
          <small>Driver home</small>
        </button>
      )}
      <h2>Profile</h2>
      <p className="profile">
        <strong>{session.name}</strong>
        <span>{session.email}</span>
      </p>
      <button type="button" className="menu-row" onClick={onOpenPayment}>
        <span>Payment</span>
        <small>Stripe placeholder</small>
      </button>
      <button type="button" className="menu-row" onClick={onEnableNotifications}>
        <span>Trip notifications</span>
        <small>{notificationPermission ?? 'Off'}</small>
      </button>
      <h2>Theme</h2>
      <div className="mode-picker" role="radiogroup" aria-label="Theme">
        {(['system', 'light', 'dark'] as const).map((choice) => (
          <button
            key={choice}
            type="button"
            role="radio"
            aria-checked={theme === choice}
            className={theme === choice ? 'is-on' : ''}
            onClick={() => onTheme(choice)}
          >
            {choice === 'system' ? 'System' : choice === 'light' ? 'Light' : 'Dark'}
          </button>
        ))}
      </div>
      <h2>Emergency contact</h2>
      <p className="note">SOS alerts this person with your live location and trip details, and still calls 911.</p>
      <label className="field">
        <span>Name</span>
        <input
          value={emergencyName}
          autoComplete="name"
          onChange={(event) => onEmergency(event.target.value, emergencyPhone)}
        />
      </label>
      <label className="field">
        <span>Phone</span>
        <input
          value={emergencyPhone}
          inputMode="tel"
          autoComplete="tel"
          onChange={(event) => onEmergency(emergencyName, event.target.value)}
        />
      </label>
      <h2>This service</h2>
      <ul className="plain-list">
        <li>Standby window: {settings.standbyWindowSeconds} seconds</li>
        <li>Pickup under {settings.maxPickupMinutes} min by default</li>
        <li>Drop-offs can be anywhere</li>
      </ul>
      {supportEnabled && (
        <button type="button" className="menu-row" onClick={onOpenHelp}>
          <span>Help</span>
          <small>Contact</small>
        </button>
      )}
      <h2>About</h2>
      <p className="lede">
        <strong>{appName}</strong>
      </p>
      <p className="note">{description}</p>
      <p className="fine">
        {termsUrl && (
          <a href={termsUrl} target="_blank" rel="noreferrer">
            Terms
          </a>
        )}
        {termsUrl && privacyUrl && ' · '}
        {privacyUrl && (
          <a href={privacyUrl} target="_blank" rel="noreferrer">
            Privacy
          </a>
        )}
      </p>
      <button type="button" className="text-btn danger" onClick={onSignOut}>
        Sign out
      </button>
    </section>
  )
}
