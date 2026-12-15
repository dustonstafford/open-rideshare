import { useState } from 'react'
import { PrimaryButton } from './PrimaryButton'

export function RatingScreen({
  car,
  title = 'Rate your driver',
  lede,
  note: noteCopy = 'You and your driver can each leave a rating.',
  onSubmit,
  onSkip,
}: {
  car: string
  title?: string
  lede?: string
  note?: string
  onSubmit: (stars: number, note: string) => void
  onSkip: () => void
}) {
  const [stars, setStars] = useState(0)
  const [note, setNote] = useState('')
  return (
    <section className="sheet" aria-labelledby="rate-title">
      <h1 id="rate-title">{title}</h1>
      <p className="lede">{lede ?? car}</p>
      <p className="note">{noteCopy}</p>
      <div className="stars" role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={stars === value}
            aria-label={`${value} star${value === 1 ? '' : 's'}`}
            className={value <= stars ? 'is-on' : ''}
            onClick={() => setStars(value)}
          >
            ★
          </button>
        ))}
      </div>
      <label className="note-field">
        <span className="sr-only">Note</span>
        <textarea
          value={note}
          maxLength={280}
          placeholder="Optional note"
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <PrimaryButton
        disabled={stars < 1}
        onClick={() => {
          onSubmit(stars, note.trim())
        }}
      >
        Submit rating
      </PrimaryButton>
      <button type="button" className="text-btn" onClick={onSkip}>
        Not now
      </button>
    </section>
  )
}
