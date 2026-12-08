import { useState } from 'react'
import { PrimaryButton } from './PrimaryButton'

export function SafetyReport({
  onSubmit,
  onClose,
}: {
  onSubmit: (details: string) => void
  onClose: () => void
}) {
  const [details, setDetails] = useState('')
  return (
    <section className="sheet" aria-labelledby="safety-title">
      <h1 id="safety-title">Report a safety issue</h1>
      <p className="note">This is stored with the ride. It is separate from a star rating.</p>
      <label className="field">
        <span className="sr-only">What happened</span>
        <textarea
          value={details}
          rows={4}
          onChange={(event) => setDetails(event.target.value)}
          placeholder="What happened"
        />
      </label>
      <PrimaryButton disabled={details.trim().length === 0} onClick={() => onSubmit(details.trim())}>
        Send report
      </PrimaryButton>
      <button type="button" className="text-btn" onClick={onClose}>
        Cancel
      </button>
    </section>
  )
}
