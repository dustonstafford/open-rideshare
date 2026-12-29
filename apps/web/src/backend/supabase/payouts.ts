import type { SupabaseClient } from '@supabase/supabase-js'
import { emptyDriverPayouts, type DriverPayoutView } from '../../driver/payouts'

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

/** Reads the signed-in driver's ledger. Demo figures are never mixed in. */
export async function readDriverPayouts(client: SupabaseClient): Promise<DriverPayoutView> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession()
  fail(sessionError)
  const userId = sessionData.session?.user.id
  if (!userId) return emptyDriverPayouts
  const [balance, payouts, trips, disputes, settings] = await Promise.all([
    client.from('balances').select('pending_cents, available_cents, paid_cents').eq('payee_kind', 'driver').eq('payee_id', userId).maybeSingle(),
    client.from('payouts').select('id, amount_cents, fee_cents, net_cents, speed, status, created_at').eq('payee_id', userId).order('created_at', { ascending: false }),
    client.from('trip_payments').select('id, payee_cents, operator_fee_cents, created_at, trip_id').eq('driver_user_id', userId),
    client.from('payment_disputes').select('id, status, finding, decision_reason').eq('payee_id', userId),
    client.from('payment_settings').select('payout_hold_days').eq('id', 1).maybeSingle(),
  ])
  fail(balance.error)
  fail(payouts.error)
  fail(trips.error)
  fail(disputes.error)
  fail(settings.error)
  const tripRows = (trips.data ?? []).map((row) => ({
    id: row.id as string,
    when: String(row.created_at).slice(0, 10),
    route: 'Trip',
    cents: row.payee_cents as number,
  }))
  const pendingTrip = (trips.data ?? [])[0]
  return {
    tripEarningsCents: tripRows.reduce((sum, row) => sum + row.cents, 0),
    pendingCents: balance.data?.pending_cents ?? 0,
    availableCents: balance.data?.available_cents ?? 0,
    paidCents: balance.data?.paid_cents ?? 0,
    holdDays: settings.data?.payout_hold_days ?? 3,
    pendingTrip: pendingTrip
      ? {
          route: 'Latest trip',
          operatorFeeCents: pendingTrip.operator_fee_cents as number,
          driverShareCents: pendingTrip.payee_cents as number,
        }
      : null,
    trips: tripRows,
    history: (payouts.data ?? []).map((row) => ({
      id: row.id as string,
      when: String(row.created_at).slice(0, 10),
      amountCents: row.amount_cents as number,
      feeCents: row.fee_cents as number,
      netCents: row.net_cents as number,
      speed: row.speed as 'standard' | 'instant',
      status: row.status as string,
    })),
    disputes: (disputes.data ?? []).map((row) => ({
      id: row.id as string,
      status: row.status as string,
      finding: (row.finding as string | null) ?? null,
      reason: (row.decision_reason as string | null) ?? null,
    })),
    source: 'live',
  }
}

export async function setDriverInstantPayout(client: SupabaseClient, enabled: boolean): Promise<void> {
  const { error } = await client.rpc('driver_set_instant_payout', { p_enabled: enabled })
  fail(error)
}

export async function confirmDriverInstantPayout(
  client: SupabaseClient,
  amountCents: number,
  feeCents: number,
): Promise<void> {
  const { error } = await client.rpc('driver_confirm_instant_payout', {
    p_amount: amountCents,
    p_fee: feeCents,
    p_key: `instant:${amountCents}:${feeCents}:${Date.now()}`,
  })
  fail(error)
}

export async function appealDriverDispute(client: SupabaseClient, disputeId: string, note: string): Promise<void> {
  const { error } = await client.rpc('driver_appeal_payment_dispute', { p_dispute: disputeId, p_note: note })
  fail(error)
}
