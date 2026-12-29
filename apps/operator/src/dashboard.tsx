import { useEffect, useState } from 'react'
import { operator } from '../../web/operator.config'
import { operatorFeeCents } from '../../../packages/engine/src/operatorFee'
import { auditRecord, canPerform, type OperatorRole, type PrivilegedAction } from './access'
import { CoverageView } from './coverage'
import { FleetDesk } from './fleets'
import { signals } from './sample'
import {
  demoOperatorPayments,
  emptyOperatorPayments,
  formatOperatorCents,
  type OperatorPaymentsView,
} from './payments'
import { defaultPilotSettings, type PilotSettings } from './pilotSettings'

type Page = 'signals' | 'coverage' | 'rates' | 'fees' | 'supply' | 'demand' | 'safety' | 'approvals' | 'payouts' | 'disputes' | 'fleets' | 'pilot'

const pageIds: Page[] = ['signals', 'coverage', 'rates', 'fees', 'supply', 'demand', 'safety', 'approvals', 'payouts', 'disputes', 'fleets', 'pilot']

export function dashboardPage(value: string | null): Page {
  return pageIds.includes(value as Page) ? (value as Page) : 'signals'
}

const pages: { id: Page; label: string }[] = [
  { id: 'signals', label: 'Signals' },
  { id: 'coverage', label: 'Coverage' },
  { id: 'rates', label: 'Rates' },
  { id: 'fees', label: 'Fees' },
  { id: 'supply', label: 'Supply' },
  { id: 'demand', label: 'Demand' },
  { id: 'safety', label: 'Safety' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'disputes', label: 'Disputes' },
  { id: 'fleets', label: 'Fleets' },
  { id: 'pilot', label: 'Pilot settings' },
]

const demoBuild = import.meta.env.VITE_DEMO === 'true'

export function Dashboard({
  role,
  initialPage = 'signals',
  onPersist,
  payments,
  onDecideDispute,
  pilotSettings,
  onPilotChange,
}: {
  role: OperatorRole
  initialPage?: Page
  onPersist?: (action: PrivilegedAction) => Promise<void>
  payments?: OperatorPaymentsView
  onDecideDispute?: (disputeId: string, finding: 'payee_at_fault' | 'operator_bears', reason: string) => Promise<void>
  pilotSettings?: PilotSettings
  onPilotChange?: (change: Partial<PilotSettings>) => Promise<PilotSettings>
}) {
  const [page, setPage] = useState<Page>(initialPage)
  const [notice, setNotice] = useState<string | null>(null)
  const [localPilot, setLocalPilot] = useState<PilotSettings>(pilotSettings ?? defaultPilotSettings)
  const admin = role === 'operator_admin'
  useEffect(() => {
    if (pilotSettings) setLocalPilot(pilotSettings)
  }, [pilotSettings])
  const paymentView = payments ?? (demoBuild ? demoOperatorPayments : emptyOperatorPayments)
  function save(action: PrivilegedAction) {
    if (!canPerform(role, 'aal2', action)) return
    const entry = auditRecord(role, action)
    void Promise.resolve(onPersist?.(action))
      .then(() => {
        setNotice(
          onPersist
            ? `Saved. The audit trigger records ${entry.action}.`
            : `Demo only. A real admin session records ${entry.action}.`,
        )
      })
      .catch((caught: unknown) => {
        setNotice(caught instanceof Error ? caught.message : 'The change was refused.')
      })
  }
  return (
    <div className="desk" data-ready="true">
      <aside>
        <p className="mark">Operator</p>
        <p className="aside-note">
          {admin ? 'Admin' : 'Support'} · Aggregates, plus current coverage. No location trail.
        </p>
        <nav aria-label="Dashboard">
          {pages
            .filter((item) => item.id !== 'pilot' || admin)
            .map((item) => (
              <button key={item.id} type="button" className={page === item.id ? 'is-on' : ''} onClick={() => setPage(item.id)}>
                {item.label}
              </button>
            ))}
        </nav>
      </aside>
      <main>
        {notice && <p className="notice">{notice}</p>}
        {page === 'signals' && <Signals />}
        {page === 'coverage' && <CoverageView />}
        {page === 'rates' && <Rates admin={admin} onSave={() => save('rates.update')} />}
        {page === 'fees' && <Fees admin={admin} onSave={() => save('fees.update')} />}
        {page === 'supply' && <Supply />}
        {page === 'demand' && <Demand />}
        {page === 'safety' && <Safety />}
        {page === 'approvals' && <Approvals admin={admin} onSave={() => save('approvals.update')} />}
        {page === 'payouts' && <Payouts view={paymentView} />}
        {page === 'disputes' && (
          <Disputes
            admin={admin}
            view={paymentView}
            onSave={() => save('disputes.resolve')}
            onDecide={onDecideDispute}
          />
        )}
        {page === 'fleets' && <FleetDesk admin={admin} />}
        {page === 'pilot' && admin && (
          <PilotPanel
            settings={localPilot}
            onChange={async (change) => {
              try {
                const next = onPilotChange ? await onPilotChange(change) : { ...localPilot, ...change }
                setLocalPilot(next)
                setNotice(
                  onPilotChange
                    ? 'Saved. The audit trail records the operator change.'
                    : 'Demo only. A real admin session records this change.',
                )
              } catch (caught: unknown) {
                setNotice(caught instanceof Error ? caught.message : 'The change was refused.')
              }
            }}
          />
        )}
      </main>
    </div>
  )
}

function LockedNote({ admin }: { admin: boolean }) {
  if (admin) return null
  return <p className="fine">Support can view this. An admin changes it. The database policy is the same rule.</p>
}

function Signals() {
  return (
    <section>
      <h1>Market signals</h1>
      <p className="lede">Counts for this week. A decline here is not an acceptance rate on a profile.</p>
      <div className="grid">
        <Stat label="Drivers online" value={String(signals.onlineDrivers)} />
        <Stat label="Requests" value={String(signals.requests)} />
        <Stat label="Unmet" value={String(signals.unmet)} />
        <Stat label="Booked after a quote" value={`${signals.booked} of ${signals.quotesShown}`} />
      </div>
    </section>
  )
}

function Rates({ admin, onSave }: { admin: boolean; onSave: () => void }) {
  return (
    <section>
      <h1>Published rates</h1>
      <p className="lede">
        Drivers in each band, set against a {'$'}
        {(signals.floorPerMileCents / 100).toFixed(2)} per-mile floor. No driver is named.
      </p>
      <LockedNote admin={admin} />
      <label>
        Per-mile floor (cents)
        <input aria-label="Per-mile floor (cents)" type="number" defaultValue={signals.floorPerMileCents} disabled={!admin} />
      </label>
      <button type="button" disabled={!admin} onClick={onSave}>
        Save floor
      </button>
      <ul>
        {signals.rateBuckets.map((bucket) => (
          <li key={bucket.label}>
            <strong>{bucket.drivers}</strong> {bucket.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Fees({ admin, onSave }: { admin: boolean; onSave: () => void }) {
  const [humanCents, setHumanCents] = useState(operator.fees.humanTripFeeCents)
  const [autonomousText, setAutonomousText] = useState(
    operator.fees.autonomousTripFeeCents == null ? '' : String(operator.fees.autonomousTripFeeCents),
  )
  const autonomousCents = autonomousText.trim() === '' ? null : Number(autonomousText)
  const autonomousOk = autonomousCents === null || (Number.isSafeInteger(autonomousCents) && autonomousCents >= 0)
  const humanOk = Number.isSafeInteger(humanCents) && humanCents >= 0
  const effective =
    humanOk && autonomousOk ? operatorFeeCents({ humanCents, autonomousCents }, 'autonomous') : null
  return (
    <section>
      <h1>Fees</h1>
      <p className="lede">Cost-recovery lines. Support can read them. An admin is the only role that can change them.</p>
      <LockedNote admin={admin} />
      <label>
        Human trip fee (cents)
        <input
          aria-label="Human trip fee (cents)"
          type="number"
          min={0}
          step={1}
          value={humanCents}
          disabled={!admin}
          onChange={(event) => setHumanCents(Number(event.target.value))}
        />
      </label>
      <label>
        Self-driving trip fee (cents)
        <input
          aria-label="Self-driving trip fee (cents)"
          type="number"
          min={0}
          step={1}
          value={autonomousText}
          placeholder="Same as the human trip"
          disabled={!admin}
          onChange={(event) => setAutonomousText(event.target.value)}
        />
      </label>
      <p>
        {effective === null
          ? 'Enter a whole number of cents.'
          : `Self-driving trips use ${effective} cents. A blank self-driving fee uses the human trip fee.`}
      </p>
      <p className="lede" data-testid="fee-disclosure">
        Public quotes and receipts show this operator fee and the driver share. There is no hidden fee. The directory
        listing fee is 0. Discovery is at `/v1/public/operator`. Quotes are at `/v1/public/quote`.
      </p>
      <p>
        Published human trip fee: {humanOk ? humanCents : '—'} cents. Margin stays capped at 5%. Driver share is the rest
        of the fare.
      </p>
      <button type="button" disabled={!admin || effective === null} onClick={onSave}>
        Save fee
      </button>
    </section>
  )
}

function Supply() {
  return (
    <section>
      <h1>Supply by area</h1>
      <p className="lede">Area buckets with enough trips to show. This is not a street-by-street history.</p>
      <ul>
        {signals.areas.map((area) => (
          <li key={area.area}>
            <strong>{area.area}</strong> · {area.onlineDrivers} online · {area.requests} requests
          </li>
        ))}
      </ul>
    </section>
  )
}

function Demand() {
  return (
    <section>
      <h1>Demand</h1>
      <div className="grid">
        <Stat label="Unmet requests" value={String(signals.unmet)} />
        <Stat label="Abandoned" value={String(signals.abandoned)} />
        <Stat label="Driver declines" value={String(signals.declines)} />
        <Stat label="Joined" value={`${signals.ridersJoined} riders · ${signals.driversJoined} drivers`} />
        <Stat label="Left" value={`${signals.ridersLeft} riders · ${signals.driversLeft} drivers`} />
      </div>
    </section>
  )
}

function Safety() {
  return (
    <section>
      <h1>Safety reports</h1>
      <p className="lede">Each report is handled directly. This screen has no name and no location trail.</p>
      <ul>
        {signals.safety.map((item) => (
          <li key={`${item.category}-${item.when}`}>
            <strong>{item.category}</strong> · {item.when} · {item.state === 'waiting' ? 'Waiting' : 'Handled'}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Approvals({ admin, onSave }: { admin: boolean; onSave: () => void }) {
  return (
    <section>
      <h1>Driver approvals</h1>
      <p className="lede">Pending applications. Support can read the queue. Approval is an admin action.</p>
      <LockedNote admin={admin} />
      <ul>
        <li>
          <strong>Application 1842</strong> · vehicle on file
          <span className="row-actions">
            <button type="button" disabled={!admin} onClick={onSave}>
              Approve
            </button>
            <button type="button" disabled={!admin} onClick={onSave}>
              Decline
            </button>
          </span>
        </li>
      </ul>
    </section>
  )
}

function Payouts({ view }: { view: OperatorPaymentsView }) {
  return (
    <section data-testid="operator-payouts">
      <h1>Payouts</h1>
      <p className="lede">
        Holds release after {view.holdDays} days unless the operator sets another length. A fleet uses that same hold.
        Standard payouts cost the driver or fleet nothing. Clients cannot write these rows. Fleet balances are readable
        here because a fleet has no login identity of its own.
      </p>
      <div className="grid">
        <Stat label="Pending holds" value={formatOperatorCents(view.pendingCents)} />
        <Stat label="Available" value={formatOperatorCents(view.availableCents)} />
        <Stat label="Paid" value={formatOperatorCents(view.paidCents)} />
        <Stat label="Hold length" value={`${view.holdDays} days`} />
      </div>
      <h2>Recent payouts</h2>
      <ul>
        {view.payouts.map((row) => (
          <li key={row.id}>
            <strong>{formatOperatorCents(row.amountCents)}</strong> {row.payeeKind} · {row.speed} · fee{' '}
            {formatOperatorCents(row.feeCents)} · {row.status} {row.when}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Disputes({
  admin,
  view,
  onSave,
  onDecide,
}: {
  admin: boolean
  view: OperatorPaymentsView
  onSave: () => void
  onDecide?: (disputeId: string, finding: 'payee_at_fault' | 'operator_bears', reason: string) => Promise<void>
}) {
  const [faultId, setFaultId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  return (
    <section data-testid="operator-disputes">
      <h1>Disputes</h1>
      <p className="lede">
        Open cases. Support can read them. Resolving one is an admin action and is written to the audit table. After
        payout the operator carries a refund or chargeback unless a logged decision finds the driver or fleet at fault.
        That decision needs a written reason and can be appealed.
      </p>
      <LockedNote admin={admin} />
      {note && <p className="notice">{note}</p>}
      <ul>
        {view.disputes.map((row) => (
          <li key={row.id}>
            <strong>{row.label}</strong> · {row.detail} · {row.status}
            <span className="row-actions">
              {row.id === 'case-1842' || row.status === 'open' ? (
                <button type="button" disabled={!admin} onClick={onSave}>
                  Mark resolved
                </button>
              ) : null}
              <button
                type="button"
                disabled={!admin}
                onClick={() => {
                  setFaultId(row.id)
                  setConfirming(false)
                  setReason('')
                }}
              >
                Find payee at fault
              </button>
              <button
                type="button"
                disabled={!admin}
                onClick={() => {
                  void Promise.resolve(onDecide?.(row.id, 'operator_bears', 'The operator bears this loss.'))
                    .then(() => {
                      onSave()
                      setNote(view.source === 'demo' ? 'Demo only. The operator bears the loss.' : 'Decision saved.')
                    })
                    .catch((caught: unknown) => {
                      setNote(caught instanceof Error ? caught.message : 'The decision was refused.')
                    })
                }}
              >
                Operator bears loss
              </button>
            </span>
            {faultId === row.id && (
              <div data-testid="fault-reason">
                <label>
                  Written reason
                  <textarea value={reason} onChange={(event) => setReason(event.target.value)} />
                </label>
                {!confirming ? (
                  <button
                    type="button"
                    disabled={!admin || reason.trim().length === 0}
                    onClick={() => setConfirming(true)}
                  >
                    Review at-fault decision
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!admin}
                    onClick={() => {
                      void Promise.resolve(onDecide?.(row.id, 'payee_at_fault', reason.trim()))
                        .then(() => {
                          onSave()
                          setNote(
                            view.source === 'demo'
                              ? 'Demo only. The at-fault decision was recorded locally.'
                              : 'At-fault decision saved.',
                          )
                          setFaultId(null)
                          setConfirming(false)
                        })
                        .catch((caught: unknown) => {
                          setNote(caught instanceof Error ? caught.message : 'The decision was refused.')
                        })
                    }}
                  >
                    Confirm payee at fault
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function PilotPanel({
  settings,
  onChange,
}: {
  settings: PilotSettings
  onChange: (change: Partial<PilotSettings>) => Promise<void>
}) {
  return (
    <section data-testid="pilot-settings">
      <h1>Pilot settings</h1>
      <p className="lede">
        Admin only. Each switch is saved on its own. Turning one on leaves the others as they are.
      </p>
      <label className="switch-row">
        <input
          type="checkbox"
          checked={settings.pilotMode}
          onChange={(event) => void onChange({ pilotMode: event.target.checked })}
        />
        Pilot mode
      </label>
      <p className="fine">Labeled test mode. Simulated driver movement and the longer presence window stay off until this is on.</p>
      <label className="switch-row">
        <input
          type="checkbox"
          checked={settings.ledgerOnlySettlement}
          onChange={(event) => void onChange({ ledgerOnlySettlement: event.target.checked })}
        />
        Ledger-only settlement
      </label>
      <p className="fine">Use the ledger when Stripe is not configured. Leave this off when Stripe test mode is set.</p>
      <label className="switch-row">
        <input
          type="checkbox"
          checked={settings.approximatePilotRouting}
          disabled={!settings.pilotMode && !settings.approximatePilotRouting}
          onChange={(event) => void onChange({ approximatePilotRouting: event.target.checked })}
        />
        Approximate pilot routing
      </label>
      <p className="fine">
        Straight-line estimates. This runs only while pilot mode is on, and the quote and receipt say so.
      </p>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article>
      <p>{label}</p>
      <strong>{value}</strong>
    </article>
  )
}
