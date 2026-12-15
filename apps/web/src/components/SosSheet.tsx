import { smsHref } from '../domain/emergency'

export function SosButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="sos-btn" data-testid="sos" onClick={onClick}>
      SOS
    </button>
  )
}

export function SosSheet({
  text,
  contactName,
  contactPhone,
  onClose,
  onCall911,
}: {
  text: string
  contactName: string
  contactPhone: string
  onClose: () => void
  /** On a self-driving ride, calling 911 also alerts the fleet. Opening this sheet does not. */
  onCall911?: () => void
}) {
  const named = contactName.trim() || 'emergency contact'
  return (
    <div className="scrim">
      <section className="sheet sos-sheet" role="dialog" aria-labelledby="sos-title" aria-modal="true">
        <h1 id="sos-title">Emergency</h1>
        <p className="lede">Call 911. You can also send this alert to your emergency contact.</p>
        <pre className="alert-text">{text}</pre>
        <a className="btn-primary" href="tel:911" onClick={() => onCall911?.()}>
          Call 911
        </a>
        {contactPhone.trim() ? (
          <a className="btn-secondary" href={smsHref(contactPhone, text)}>
            Alert {named}
          </a>
        ) : (
          <p className="note">Add an emergency contact in Account to alert someone with these details.</p>
        )}
        <button type="button" className="text-btn" onClick={onClose}>
          Close
        </button>
      </section>
    </div>
  )
}
