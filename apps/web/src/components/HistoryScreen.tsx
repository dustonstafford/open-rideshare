import type { HistoryItem } from '../data/types'
import { formatCents } from '../domain/money'
import { formatWhen } from '../domain/time'

export function HistoryScreen({
  items,
  timeZone,
  onOpen,
}: {
  items: HistoryItem[]
  timeZone: string
  onOpen: (id: string) => void
}) {
  return (
    <section className="sheet tall" aria-labelledby="history-title">
      <h1 id="history-title">History & Receipts</h1>
      {items.length === 0 && <p className="note">Completed rides and their receipts show up here.</p>}
      <ul className="history">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className="history-row" onClick={() => onOpen(item.id)}>
              <span>
                <strong>
                  {item.pickupLabel} → {item.dropoffLabel}
                </strong>
                <small>
                  {formatWhen(item.completedAt, timeZone)} · {item.car}
                </small>
              </span>
              <em>{formatCents(item.chargedCents)}</em>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
