export function HelpScreen({
  email,
  phone,
  helpUrl,
  onBack,
}: {
  email: string
  phone: string
  helpUrl: string
  onBack: () => void
}) {
  return (
    <section className="sheet tall" aria-labelledby="help-title">
      <button type="button" className="text-btn back-link" onClick={onBack}>
        Back
      </button>
      <h1 id="help-title">Help</h1>
      <p className="lede">Contact this service if a ride needs a person.</p>
      <ul className="plain-list">
        {email && (
          <li>
            <a href={`mailto:${email}`}>{email}</a>
          </li>
        )}
        {phone && (
          <li>
            <a href={`tel:${phone}`}>{phone}</a>
          </li>
        )}
        {helpUrl && (
          <li>
            <a href={helpUrl} target="_blank" rel="noreferrer">
              Help center
            </a>
          </li>
        )}
      </ul>
    </section>
  )
}
