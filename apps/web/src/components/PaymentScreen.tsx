import type { OperatorConfig } from '../../operator.config'

export function PaymentScreen({
  provider,
  onBack,
}: {
  provider: OperatorConfig['payments']['provider']
  onBack: () => void
}) {
  const label = provider === 'stripe' ? 'Stripe' : provider
  return (
    <section className="sheet tall" aria-labelledby="pay-title">
      <button type="button" className="text-btn back-link" onClick={onBack}>
        Back
      </button>
      <h1 id="pay-title">Payment</h1>
      <p className="lede">
        Payments use {label}. Your operator connects {label} before a card can be charged. Nothing is sent to{' '}
        {label} from this screen.
      </p>
      <fieldset className="card-form" disabled>
        <legend>Card</legend>
        <input aria-label="Card number" placeholder="Card number" />
        <div className="card-row">
          <input aria-label="Expiry" placeholder="MM / YY" />
          <input aria-label="CVC" placeholder="CVC" />
        </div>
      </fieldset>
      <p className="note">{label} is not connected yet.</p>
    </section>
  )
}
