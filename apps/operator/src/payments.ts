export interface OperatorPayoutRow {
  id: string
  payeeKind: 'driver' | 'fleet'
  amountCents: number
  feeCents: number
  speed: string
  status: string
  when: string
}

export interface OperatorDisputeRow {
  id: string
  label: string
  status: string
  detail: string
}

export interface OperatorPaymentsView {
  pendingCents: number
  availableCents: number
  paidCents: number
  holdDays: number
  payouts: OperatorPayoutRow[]
  disputes: OperatorDisputeRow[]
  source: 'demo' | 'live'
}

/** Same demo ledger as the driver screen. Trip shares stay labeled in cents. */
export const demoOperatorPayments: OperatorPaymentsView = {
  pendingCents: 3960,
  availableCents: 1860,
  paidCents: 2250,
  holdDays: 3,
  payouts: [
    {
      id: 'pay-demo-1',
      payeeKind: 'driver',
      amountCents: 2250,
      feeCents: 0,
      speed: 'standard',
      status: 'paid',
      when: 'Dec 23',
    },
    {
      id: 'pay-demo-fleet',
      payeeKind: 'fleet',
      amountCents: 1720,
      feeCents: 0,
      speed: 'standard',
      status: 'held',
      when: 'dispute open',
    },
  ],
  disputes: [
    { id: 'case-1842', label: 'Case 1842', status: 'open', detail: 'fare question' },
    {
      id: 'case-2201',
      label: 'Chargeback 2201',
      status: 'open',
      detail: 'fleet trip · operator bears the loss · appealable',
    },
  ],
  source: 'demo',
}

export const emptyOperatorPayments: OperatorPaymentsView = {
  pendingCents: 0,
  availableCents: 0,
  paidCents: 0,
  holdDays: 3,
  payouts: [],
  disputes: [],
  source: 'live',
}

function money(cents: number): string {
  const dollars = Math.floor(Math.abs(cents) / 100)
  const rem = Math.abs(cents) % 100
  return `$${dollars}.${String(rem).padStart(2, '0')}`
}

export function formatOperatorCents(cents: number): string {
  return money(cents)
}

type QueryClient = {
  from: (table: string) => {
    select: (columns: string) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }> & {
      eq: (column: string, value: string | number) => PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>
    }
  }
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ error: { message: string } | null }>
}

export async function readOperatorPayments(client: QueryClient): Promise<OperatorPaymentsView> {
  const [balances, payouts, disputes, settings] = await Promise.all([
    client.from('balances').select('pending_cents, available_cents, paid_cents'),
    client.from('payouts').select('id, payee_kind, amount_cents, fee_cents, speed, status, created_at'),
    client.from('payment_disputes').select('id, status, kind, amount_cents, finding'),
    client.from('payment_settings').select('payout_hold_days').eq('id', 1),
  ])
  for (const result of [balances, payouts, disputes, settings]) {
    if (result.error) throw new Error(result.error.message)
  }
  const rows = balances.data ?? []
  return {
    pendingCents: rows.reduce((sum, row) => sum + Number(row.pending_cents ?? 0), 0),
    availableCents: rows.reduce((sum, row) => sum + Number(row.available_cents ?? 0), 0),
    paidCents: rows.reduce((sum, row) => sum + Number(row.paid_cents ?? 0), 0),
    holdDays: Number(settings.data?.[0]?.payout_hold_days ?? 3),
    payouts: (payouts.data ?? []).map((row) => ({
      id: String(row.id),
      payeeKind: row.payee_kind === 'fleet' ? 'fleet' : 'driver',
      amountCents: Number(row.amount_cents ?? 0),
      feeCents: Number(row.fee_cents ?? 0),
      speed: String(row.speed ?? 'standard'),
      status: String(row.status ?? ''),
      when: String(row.created_at ?? '').slice(0, 10),
    })),
    disputes: (disputes.data ?? []).map((row) => ({
      id: String(row.id),
      label: `Dispute ${String(row.id).slice(0, 8)}`,
      status: String(row.status ?? ''),
      detail: `${String(row.kind ?? 'refund')} · ${money(Number(row.amount_cents ?? 0))}${row.finding ? ` · ${String(row.finding)}` : ''}`,
    })),
    source: 'live',
  }
}

export async function decideOperatorDispute(
  client: QueryClient,
  disputeId: string,
  finding: 'payee_at_fault' | 'operator_bears',
  reason: string,
): Promise<void> {
  const { error } = await client.rpc('operator_decide_payment_dispute', {
    p_dispute: disputeId,
    p_finding: finding,
    p_reason: reason,
  })
  if (error) throw new Error(error.message)
}
