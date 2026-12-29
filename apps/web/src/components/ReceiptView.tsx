import { chargedCents, receiptSplit, type Receipt } from '../domain/receipt'
import { formatBps, formatCents, formatDiscount } from '../domain/money'
import { formatWhen } from '../domain/time'

export function ReceiptView({
  receipt,
  timeZone,
  onBack,
  onReport,
}: {
  receipt: Receipt
  timeZone: string
  onBack: () => void
  onReport?: () => void
}) {
  const charged = chargedCents(receipt)
  return (
    <section className="sheet tall" aria-labelledby="receipt-title">
      <button type="button" className="text-btn back-link" onClick={onBack}>
        Back
      </button>
      <h1 id="receipt-title">Receipt</h1>
      <p className="meta">
        {formatWhen(receipt.completedAt, timeZone)} · {receipt.car}
      </p>
      <p className="route-labels">
        <span>{receipt.pickupLabel}</span>
        <span aria-hidden="true">→</span>
        <span>{receipt.dropoffLabel}</span>
      </p>
      {receipt.holdReleaseCents > 0 && (
        <div className="discount">
          <div>
            <strong>Return hold released</strong>
            <p>This part of the quote was not charged.</p>
          </div>
          <span>{formatDiscount(receipt.holdReleaseCents)}</span>
        </div>
      )}
      {receipt.approximateRouting && (
        <p className="note" data-testid="receipt-approximate">
          Approximate pilot routing. Times and fares used straight-line estimates, not a road route.
        </p>
      )}
      <p className="quoted-line">Quoted maximum {formatCents(receipt.quotedTotalCents)}</p>
      <h2>Amount charged</h2>
      <p className="fare" data-testid="amount-charged">
        {formatCents(charged)}
      </p>
      <LineTable title="Driver" lines={receipt.driverLines} testId="driver-lines" />
      <LineTable title="Operator" lines={receipt.operatorLines} testId="operator-lines" />
      <p className="note" data-testid="receipt-split">
        Operator fee {formatBps(receiptSplit(receipt).operatorFeeBps)} · Driver share{' '}
        {formatBps(receiptSplit(receipt).driverShareBps)}
      </p>
      {receipt.tipCents > 0 && (
        <div className="total-row">
          <span>Tip</span>
          <strong>{formatCents(receipt.tipCents)}</strong>
        </div>
      )}
      <div className="total-row">
        <span>Total</span>
        <strong data-testid="receipt-total">{formatCents(charged)}</strong>
      </div>
      <p className="fine">Driver and operator lines, plus any tip, add up to the amount charged.</p>
      {onReport && (
        <button type="button" className="text-btn" onClick={onReport}>
          Report a safety issue
        </button>
      )}
    </section>
  )
}

function LineTable({
  title,
  lines,
  testId,
}: {
  title: string
  lines: Receipt['driverLines']
  testId: string
}) {
  return (
    <table className="lines" data-testid={testId}>
      <caption>{title}</caption>
      <tbody>
        {lines.map((line) => (
          <tr key={line.label}>
            <th scope="row">{line.label}</th>
            <td>{formatCents(line.amountCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
