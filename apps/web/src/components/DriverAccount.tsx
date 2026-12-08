import type { Session } from '../auth/types'

export function DriverAccount({
  session,
  onSwitchToRiding,
  onSignOut,
}: {
  session: Session
  onSwitchToRiding: () => void
  onSignOut: () => void
}) {
  return (
    <section className="sheet" aria-labelledby="driver-account-title">
      <h1 id="driver-account-title">Driver account</h1>
      <p className="profile">
        <strong>{session.name}</strong>
        <span>{session.email}</span>
      </p>
      <p className="note">This account shows your driving tools. Rider history and payment stay in the rider app.</p>
      <button type="button" className="menu-row" onClick={onSwitchToRiding}>
        <span>Switch to riding</span>
        <small>Rider home</small>
      </button>
      <button type="button" className="text-btn danger" onClick={onSignOut}>
        Sign out
      </button>
    </section>
  )
}
