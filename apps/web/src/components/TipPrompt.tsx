import { formatCents } from '../domain/money'
import { PrimaryButton } from './PrimaryButton'

const amounts = [100, 200, 500]

export function TipPrompt({ onTip, onSkip }: { onTip: (cents: number) => void; onSkip: () => void }) {
  return (
    <section className="sheet" aria-labelledby="tip-title">
      <h1 id="tip-title">Add a tip?</h1>
      <p className="lede">A tip is extra. It was not part of the fare, and it shows on the receipt.</p>
      <div className="tip-row">
        {amounts.map((cents) => (
          <PrimaryButton key={cents} onClick={() => onTip(cents)}>
            {formatCents(cents)}
          </PrimaryButton>
        ))}
      </div>
      <button type="button" className="text-btn" onClick={onSkip}>
        No tip
      </button>
    </section>
  )
}
