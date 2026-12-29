// Testable payments handler. The Deno entrypoint injects env and fetch.
// Stripe webhooks arrive without a Supabase JWT. Signature verification stays here.

export type PaymentsRuntime = {
  env: (name: string) => string | undefined
  fetch: typeof fetch
  now?: () => Date
  pageSize?: number
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey, stripe-signature',
  'cache-control': 'no-store',
}

const HANDLED = new Set([
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
  'payout.paid',
  'payout.failed',
  'account.updated',
])

const VOID_RPCS = new Set([
  'finish_webhook_event',
  'attach_processor_ids',
  'attach_payout_processor',
])

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  })
}

function requiredEnv(runtime: PaymentsRuntime, name: string): string {
  const value = runtime.env(name) ?? ''
  if (!value) throw new Error(`${name} is not set`)
  return value
}

function optionalEnv(runtime: PaymentsRuntime, name: string): string {
  return runtime.env(name) ?? ''
}

function timingSafeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left)
  const b = new TextEncoder().encode(right)
  const length = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  }
  return diff === 0
}

function requireKey(value: unknown, label = 'idempotency key'): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} is required`)
  return value.trim()
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} is required`)
  return value.trim()
}

function requireInt(value: unknown, label: string, minimum: number): number {
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(amount) || amount < minimum) throw new Error(`${label} must be an integer of at least ${minimum}`)
  return amount
}

/** A scheduler may omit `now`. The function clock is the safe default. */
export function releaseClock(value: unknown, runtime: PaymentsRuntime): string {
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return (runtime.now?.() ?? new Date()).toISOString()
}

function pick(args: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const picked: Record<string, unknown> = {}
  for (const key of keys) {
    if (key in args) picked[key] = args[key] ?? null
  }
  return picked
}

async function rpc(runtime: PaymentsRuntime, name: string, args: Record<string, unknown>): Promise<unknown> {
  const url = requiredEnv(runtime, 'SUPABASE_URL')
  const key = requiredEnv(runtime, 'SUPABASE_SERVICE_ROLE_KEY')
  const response = await runtime.fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (response.status === 204) return null
  const text = await response.text()
  if (!text) {
    if (!response.ok) throw new Error(`rpc ${name} failed`)
    return null
  }
  const body = JSON.parse(text) as { message?: string }
  if (!response.ok) throw new Error(typeof body?.message === 'string' ? body.message : `rpc ${name} failed`)
  if (VOID_RPCS.has(name)) return null
  return body
}

async function rest(runtime: PaymentsRuntime, path: string): Promise<unknown> {
  const url = requiredEnv(runtime, 'SUPABASE_URL')
  const key = requiredEnv(runtime, 'SUPABASE_SERVICE_ROLE_KEY')
  const response = await runtime.fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  })
  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  if (!response.ok) throw new Error(`read ${path} failed`)
  return body
}

async function rpcPages(
  runtime: PaymentsRuntime,
  name: string,
  extra: Record<string, unknown>,
  idKey: string,
): Promise<Array<Record<string, unknown>>> {
  const pageSize = runtime.pageSize ?? 100
  const rows: Array<Record<string, unknown>> = []
  let after: string | null = null
  for (;;) {
    const page = (await rpc(runtime, name, { ...extra, p_after: after, p_limit: pageSize })) as Array<Record<string, unknown>> | null
    if (!Array.isArray(page) || page.length === 0) break
    rows.push(...page)
    const last = page[page.length - 1]
    after = last && typeof last[idKey] === 'string' ? String(last[idKey]) : null
    if (!after || page.length < pageSize) break
  }
  return rows
}

function parseStripeSignatures(header: string): { timestamp: string; signatures: string[] } {
  let timestamp = ''
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = part.slice(0, eq).trim()
    const value = part.slice(eq + 1).trim()
    if (key === 't') timestamp = value
    if (key === 'v1' && value) signatures.push(value)
  }
  return { timestamp, signatures }
}

async function verifyStripe(
  runtime: PaymentsRuntime,
  rawBody: string,
  header: string | null,
  secret: string,
): Promise<void> {
  if (!header) throw new Error('webhook signature header is missing')
  const { timestamp, signatures } = parseStripeSignatures(header)
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
    throw new Error('webhook timestamp must be decimal digits')
  }
  const nowSeconds = Math.floor((runtime.now?.() ?? new Date()).getTime() / 1000)
  const age = Math.abs(nowSeconds - Number(timestamp))
  if (age > 300) throw new Error('webhook timestamp is outside the replay window')
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${rawBody}`))
  const digest = [...new Uint8Array(signed)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  if (!signatures.some((signature) => timingSafeEqual(signature, digest))) {
    throw new Error('webhook signature does not match')
  }
}

async function stripe(
  runtime: PaymentsRuntime,
  path: string,
  body: Record<string, string>,
  idempotencyKey: string,
  account?: string,
) {
  const secret = optionalEnv(runtime, 'STRIPE_SECRET_KEY')
  if (!secret) return null
  if (!secret.startsWith('sk_test_')) throw new Error('Stripe Connect adapter accepts test keys only')
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    'Content-Type': 'application/x-www-form-urlencoded',
    'Idempotency-Key': idempotencyKey,
  }
  if (account) headers['Stripe-Account'] = account
  const response = await runtime.fetch(`https://api.stripe.com${path}`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(body).toString(),
  })
  const payload = await response.json() as { error?: { message?: string }; id?: string; status?: string; url?: string; latest_charge?: string }
  if (!response.ok) throw new Error(payload?.error?.message ?? `Stripe request failed: ${response.status}`)
  return payload
}

function assertRedirect(value: string): void {
  const parsed = new URL(value)
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local)) return
  throw new Error('onboarding redirect must be https, or http on localhost')
}

function slimWebhook(event: Record<string, unknown>): Record<string, unknown> {
  const data = (event.data ?? {}) as Record<string, unknown>
  const object = (data.object ?? {}) as Record<string, unknown>
  const metadata = (object.metadata ?? {}) as Record<string, unknown>
  return {
    id: event.id ?? null,
    type: event.type ?? null,
    data: {
      object: {
        id: object.id ?? null,
        amount: object.amount ?? null,
        amount_refunded: object.amount_refunded ?? null,
        charge: object.charge ?? null,
        payment_intent: object.payment_intent ?? null,
        status: object.status ?? null,
        latest_charge: object.latest_charge ?? null,
        metadata: metadata.trip_id ? { trip_id: metadata.trip_id } : {},
      },
    },
  }
}

function validateSettle(args: Record<string, unknown>, charging: boolean): Record<string, unknown> {
  const key = requireKey(args.p_key)
  const trip = requireText(args.p_trip, 'trip')
  const rider = requireText(args.p_rider, 'rider')
  const payeeKind = requireText(args.p_payee_kind, 'payee kind')
  if (payeeKind !== 'driver' && payeeKind !== 'fleet') throw new Error('payee kind must be driver or fleet')
  if (payeeKind === 'driver') requireText(args.p_driver, 'driver')
  if (payeeKind === 'fleet') requireText(args.p_fleet, 'fleet')
  const collected = requireInt(args.p_collected, 'collected cents', 1)
  const operatorFee = requireInt(args.p_operator_fee, 'operator fee cents', 0)
  if (operatorFee > collected) throw new Error('operator fee cannot exceed the collected amount')
  requireText(args.p_completed_at, 'completed at')
  const riderCharge = args.p_rider_charge == null ? collected : requireInt(args.p_rider_charge, 'rider charge cents', 0)
  if (charging && riderCharge > 0) requireText(args.paymentMethodId, 'payment method')
  return {
    p_trip: trip,
    p_rider: rider,
    p_payee_kind: payeeKind,
    p_driver: args.p_driver ?? null,
    p_fleet: args.p_fleet ?? null,
    p_collected: collected,
    p_operator_fee: operatorFee,
    p_pickup: typeof args.p_pickup === 'string' ? args.p_pickup : '',
    p_dropoff: typeof args.p_dropoff === 'string' ? args.p_dropoff : '',
    p_completed_at: args.p_completed_at,
    p_key: key,
    p_rider_charge: riderCharge,
  }
}

async function dispatchPendingPayouts(runtime: PaymentsRuntime): Promise<number> {
  if (!optionalEnv(runtime, 'STRIPE_SECRET_KEY')) return 0
  const pending = await rpcPages(runtime, 'list_pending_payouts', {}, 'id')
  let sent = 0
  for (const payout of pending) {
    const account = await rpc(runtime, 'lookup_connect_account', {
      p_payee_kind: payout.payee_kind,
      p_driver: payout.payee_kind === 'driver' ? payout.payee_id : null,
      p_fleet: payout.payee_kind === 'fleet' ? payout.payee_id : null,
    })
    if (!account) continue
    const created = await stripe(
      runtime,
      '/v1/payouts',
      {
        amount: String(payout.net_cents),
        currency: 'usd',
        method: payout.speed === 'instant' ? 'instant' : 'standard',
        'metadata[payout_id]': String(payout.id),
      },
      `payout:${String(payout.payee_kind)}:${String(payout.payee_id)}:${String(payout.idempotency_key)}`,
      String(account),
    )
    if (!created?.id) throw new Error('processor payout was not created')
    await rpc(runtime, 'attach_payout_processor', { p_payout: payout.id, p_processor: created.id })
    sent += 1
  }
  return sent
}

async function releaseTransfers(runtime: PaymentsRuntime): Promise<void> {
  if (!optionalEnv(runtime, 'STRIPE_SECRET_KEY')) return
  const rows = await rpcPages(runtime, 'list_untransferred_releases', {}, 'hold_id')
  for (const row of rows) {
    const amount = Number(row.released_cents ?? 0)
    if (!Number.isInteger(amount) || amount <= 0) continue
    const account = await rpc(runtime, 'lookup_connect_account', {
      p_payee_kind: row.payee_kind,
      p_driver: row.driver_user_id ?? null,
      p_fleet: row.fleet_id ?? null,
    })
    if (!account) continue
    const transferBody: Record<string, string> = {
      amount: String(amount),
      currency: 'usd',
      destination: String(account),
      transfer_group: String(row.trip_id),
    }
    const source = String(row.processor_charge_id ?? '')
    if (source.startsWith('ch_')) transferBody.source_transaction = source
    const transfer = await stripe(runtime, '/v1/transfers', transferBody, `release-transfer:${String(row.trip_id)}`)
    if (transfer?.id) {
      await rpc(runtime, 'attach_processor_ids', {
        p_trip: row.trip_id,
        p_charge: source,
        p_transfer: String(transfer.id),
        p_intent: null,
      })
    }
  }
}

export async function handlePaymentsRequest(req: Request, runtime: PaymentsRuntime): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    const url = new URL(req.url)
    if (url.pathname.endsWith('/webhook')) {
      const rawBody = await req.text()
      await verifyStripe(runtime, rawBody, req.headers.get('stripe-signature'), requiredEnv(runtime, 'STRIPE_WEBHOOK_SECRET'))
      const event = JSON.parse(rawBody) as Record<string, unknown>
      if (event.livemode === true) return json(400, { error: 'livemode webhook events are refused' })
      if (typeof event.id !== 'string' || typeof event.type !== 'string') {
        return json(400, { error: 'webhook body needs id and type' })
      }
      const claim = await rpc(runtime, 'claim_webhook_event', {
        p_event_id: event.id,
        p_provider: 'stripe',
        p_type: event.type,
      })
      if (claim === 'duplicate') return json(200, { duplicate: true })
      try {
        if (HANDLED.has(event.type)) {
          await rpc(runtime, 'apply_webhook_event', { p_type: event.type, p_payload: slimWebhook(event) })
        }
        await rpc(runtime, 'finish_webhook_event', { p_event_id: event.id, p_ok: true })
        return json(200, { id: event.id, type: event.type })
      } catch (caught) {
        await rpc(runtime, 'finish_webhook_event', {
          p_event_id: event.id,
          p_ok: false,
          p_error: caught instanceof Error ? caught.message : 'webhook failed',
        })
        throw caught
      }
    }

    const auth = req.headers.get('authorization') ?? ''
    const expected = `Bearer ${requiredEnv(runtime, 'PAYMENTS_SERVER_TOKEN')}`
    if (!timingSafeEqual(auth, expected)) return json(401, { error: 'server token required' })
    const body = (await req.json()) as Record<string, unknown>
    const action = typeof body.action === 'string' ? body.action : ''
    const args = (body.args ?? {}) as Record<string, unknown>

    if (action === 'onboard') {
      const idempotencyKey = requireKey(args.idempotencyKey)
      assertRedirect(String(args.refreshUrl ?? ''))
      assertRedirect(String(args.returnUrl ?? ''))
      const payeeKind = requireText(args.payeeKind, 'payee kind')
      const existing = await rpc(runtime, 'lookup_connect_account', {
        p_payee_kind: payeeKind,
        p_driver: args.driverId ?? null,
        p_fleet: args.fleetId ?? null,
      })
      let accountId = typeof existing === 'string' ? existing : ''
      if (!accountId) {
        const created = await stripe(
          runtime,
          '/v1/accounts',
          {
            type: 'express',
            'capabilities[transfers][requested]': 'true',
            'settings[payouts][schedule][interval]': 'manual',
            'metadata[payee_kind]': payeeKind,
            'metadata[payee_id]': String(args.driverId ?? args.fleetId ?? ''),
          },
          idempotencyKey,
        )
        accountId = String(created?.id ?? '')
        if (!accountId) throw new Error('connected account was not created')
        await rpc(runtime, 'remember_connect_account', {
          p_payee_kind: payeeKind,
          p_driver: args.driverId ?? null,
          p_fleet: args.fleetId ?? null,
          p_provider: 'stripe',
          p_account: accountId,
        })
      }
      const link = await stripe(
        runtime,
        '/v1/account_links',
        {
          account: accountId,
          refresh_url: String(args.refreshUrl),
          return_url: String(args.returnUrl),
          type: 'account_onboarding',
        },
        `${idempotencyKey}:link`,
      )
      return json(200, { accountId, url: link?.url ?? null })
    }

    if (action === 'settle') {
      const charging = Boolean(optionalEnv(runtime, 'STRIPE_SECRET_KEY'))
      if (!charging) {
        const settings = (await rpc(runtime, 'ride_settings', {})) as { ledger_only_settlement?: boolean } | null
        if (settings?.ledger_only_settlement !== true) {
          throw new Error('Stripe is not configured and ledger-only settlement is off')
        }
      }
      const settleArgs = validateSettle(args, charging)
      const riderCharge = Number(settleArgs.p_rider_charge ?? 0)
      let chargeId = ''
      let intentId = ''
      if (riderCharge > 0 && charging) {
        const intentBody: Record<string, string> = {
          amount: String(riderCharge),
          currency: 'usd',
          confirm: 'true',
          off_session: 'true',
          payment_method: String(args.paymentMethodId),
          'metadata[trip_id]': String(settleArgs.p_trip),
        }
        if (args.customerId) intentBody.customer = String(args.customerId)
        const intent = await stripe(runtime, '/v1/payment_intents', intentBody, `${String(settleArgs.p_key)}:charge`)
        if (intent?.status !== 'succeeded') {
          throw new Error(`charge status is ${String(intent?.status ?? 'missing')}, not succeeded`)
        }
        intentId = String(intent.id ?? '')
        chargeId = String(intent.latest_charge ?? intent.id ?? '')
      }
      const id = await rpc(runtime, 'settle_trip_payment', settleArgs)
      if (chargeId || intentId) {
        await rpc(runtime, 'attach_processor_ids', {
          p_trip: settleArgs.p_trip,
          p_charge: chargeId || null,
          p_transfer: null,
          p_intent: intentId || null,
        })
      }
      return json(200, { id, chargeId: chargeId || null })
    }

    if (action === 'release') {
      const released = await rpc(runtime, 'release_due_holds', { p_now: releaseClock(body.now, runtime) })
      await releaseTransfers(runtime)
      return json(200, { released })
    }

    if (action === 'payout' || action === 'dispatch') {
      let id: unknown = null
      if (action === 'payout') {
        const key = requireKey(args.p_key)
        const speed = String(args.speed ?? 'standard')
        if (speed === 'instant') {
          id = await rpc(runtime, 'record_instant_payout', {
            p_payee_kind: args.p_payee_kind,
            p_payee: args.p_payee,
            p_amount: requireInt(args.p_amount, 'payout amount', 1),
            p_fee: requireInt(args.p_fee, 'payout fee', 0),
            p_key: key,
            p_at: args.p_at,
          })
        } else {
          id = await rpc(runtime, 'record_standard_payout', {
            p_payee_kind: args.p_payee_kind,
            p_payee: args.p_payee,
            p_amount: requireInt(args.p_amount, 'payout amount', 1),
            p_key: key,
            p_at: args.p_at,
          })
        }
      }
      const dispatched = await dispatchPendingPayouts(runtime)
      return json(200, { id, dispatched })
    }

    if (action === 'refund') {
      const refundArgs = {
        p_trip: requireText(args.p_trip, 'trip'),
        p_amount: requireInt(args.p_amount, 'refund amount', 1),
        p_kind: requireText(args.p_kind, 'refund kind'),
        p_key: requireKey(args.p_key),
        p_at: requireText(args.p_at, 'refund time'),
      }
      const payments = (await rest(
        runtime,
        `trip_payments?trip_id=eq.${refundArgs.p_trip}&select=processor_charge_id,processor_payment_intent_id,processor_transfer_id,payee_cents`,
      )) as Array<Record<string, unknown>>
      const payment = payments[0]
      if (!payment) throw new Error('refund needs a settled trip payment')
      if (optionalEnv(runtime, 'STRIPE_SECRET_KEY')) {
        const chargeId = String(payment.processor_charge_id ?? '')
        const intentId = String(payment.processor_payment_intent_id ?? '')
        const refundBody: Record<string, string> = { amount: String(refundArgs.p_amount) }
        if (chargeId.startsWith('ch_')) refundBody.charge = chargeId
        else if (intentId.startsWith('pi_') || chargeId.startsWith('pi_')) {
          refundBody.payment_intent = intentId.startsWith('pi_') ? intentId : chargeId
        }
        if (refundBody.charge || refundBody.payment_intent) {
          const refunded = await stripe(runtime, '/v1/refunds', refundBody, refundArgs.p_key)
          if (refunded?.status && refunded.status !== 'succeeded' && refunded.status !== 'pending') {
            throw new Error(`refund status is ${refunded.status}`)
          }
        }
      }
      const id = await rpc(runtime, 'record_refund', refundArgs)
      const refunds = (await rest(
        runtime,
        `refunds?id=eq.${String(id)}&select=from_hold_cents,from_available_cents,operator_loss_cents`,
      )) as Array<Record<string, unknown>>
      const recorded = refunds[0]
      const take = Number(recorded?.from_hold_cents ?? 0) + Number(recorded?.from_available_cents ?? 0)
      if (take > 0 && payment.processor_transfer_id && optionalEnv(runtime, 'STRIPE_SECRET_KEY')) {
        await stripe(
          runtime,
          `/v1/transfers/${String(payment.processor_transfer_id)}/reversals`,
          { amount: String(take) },
          `${refundArgs.p_key}:reversal`,
        )
      }
      return json(200, { id, reversedCents: take > 0 ? take : 0 })
    }

    if (action === 'dispute') {
      return json(200, {
        id: await rpc(runtime, 'decide_payment_dispute', pick(args, ['p_dispute', 'p_finding', 'p_at', 'p_reason'])),
      })
    }
    return json(400, { error: 'unknown action' })
  } catch (caught) {
    return json(400, { error: caught instanceof Error ? caught.message : 'payments request failed' })
  }
}
