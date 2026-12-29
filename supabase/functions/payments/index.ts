// Server path for settlement, hold release, payouts, disputes, and webhooks.
// The browser never receives the service-role key or the Stripe secret.
// Deploy with: supabase functions deploy payments
// Secrets stay in the shell:
//   supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_...
// Live keys and livemode events are refused. edge_runtime stays off until deploy.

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

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  })
}

function env(name: string): string {
  const value = Deno.env.get(name) ?? ''
  if (!value) throw new Error(`${name} is not set`)
  return value
}

function optionalEnv(name: string): string {
  return Deno.env.get(name) ?? ''
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const url = env('SUPABASE_URL')
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(typeof body?.message === 'string' ? body.message : `rpc ${name} failed`)
  return body
}

async function rest(path: string): Promise<unknown> {
  const url = env('SUPABASE_URL')
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  })
  const body = await response.json()
  if (!response.ok) throw new Error(`read ${path} failed`)
  return body
}

async function verifyStripe(rawBody: string, header: string | null, secret: string): Promise<void> {
  if (!header) throw new Error('webhook signature header is missing')
  const parts = Object.fromEntries(
    header.split(',').map((part) => {
      const eq = part.indexOf('=')
      return [part.slice(0, eq).trim(), part.slice(eq + 1).trim()]
    }),
  )
  if (!parts.t || !/^\d+$/.test(parts.t) || !parts.v1) throw new Error('webhook timestamp must be decimal digits')
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(parts.t))
  if (age > 300) throw new Error('webhook timestamp is outside the replay window')
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signed = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.t}.${rawBody}`))
  const digest = [...new Uint8Array(signed)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== parts.v1) throw new Error('webhook signature does not match')
}

async function stripe(path: string, body: Record<string, string>, idempotencyKey: string, account?: string) {
  const secret = optionalEnv('STRIPE_SECRET_KEY')
  if (!secret) return null
  if (!secret.startsWith('sk_test_')) throw new Error('Stripe Connect adapter accepts test keys only')
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    'Content-Type': 'application/x-www-form-urlencoded',
    'Idempotency-Key': idempotencyKey,
  }
  if (account) headers['Stripe-Account'] = account
  const response = await fetch(`https://api.stripe.com${path}`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(body).toString(),
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload?.error?.message ?? `Stripe request failed: ${response.status}`)
  return payload as Record<string, unknown>
}

function assertRedirect(value: string): void {
  const parsed = new URL(value)
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local)) return
  throw new Error('onboarding redirect must be https, or http on localhost')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    const url = new URL(req.url)
    if (url.pathname.endsWith('/webhook')) {
      const rawBody = await req.text()
      await verifyStripe(rawBody, req.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'))
      const event = JSON.parse(rawBody) as { id?: string; type?: string; livemode?: boolean }
      if (event.livemode === true) return json(400, { error: 'livemode webhook events are refused' })
      if (!event.id || !event.type) return json(400, { error: 'webhook body needs id and type' })
      const claim = await rpc('claim_webhook_event', {
        p_event_id: event.id,
        p_provider: 'stripe',
        p_type: event.type,
      })
      if (claim === 'duplicate') return json(200, { duplicate: true })
      try {
        if (HANDLED.has(event.type)) {
          await rpc('apply_webhook_event', { p_type: event.type, p_payload: event })
        }
        await rpc('finish_webhook_event', { p_event_id: event.id, p_ok: true })
        return json(200, { id: event.id, type: event.type })
      } catch (caught) {
        await rpc('finish_webhook_event', {
          p_event_id: event.id,
          p_ok: false,
          p_error: caught instanceof Error ? caught.message : 'webhook failed',
        })
        throw caught
      }
    }

    const auth = req.headers.get('authorization') ?? ''
    if (auth !== `Bearer ${env('PAYMENTS_SERVER_TOKEN')}`) return json(401, { error: 'server token required' })
    const body = (await req.json()) as Record<string, unknown>
    const action = typeof body.action === 'string' ? body.action : ''
    const args = (body.args ?? {}) as Record<string, unknown>

    if (action === 'onboard') {
      assertRedirect(String(args.refreshUrl ?? ''))
      assertRedirect(String(args.returnUrl ?? ''))
      const payeeKind = String(args.payeeKind ?? '')
      const existing = await rpc('lookup_connect_account', {
        p_payee_kind: payeeKind,
        p_driver: args.driverId ?? null,
        p_fleet: args.fleetId ?? null,
      })
      let accountId = typeof existing === 'string' ? existing : ''
      if (!accountId) {
        const created = await stripe(
          '/v1/accounts',
          {
            type: 'express',
            'capabilities[transfers][requested]': 'true',
            'settings[payouts][schedule][interval]': 'manual',
            'metadata[payee_kind]': payeeKind,
            'metadata[payee_id]': String(args.driverId ?? args.fleetId ?? ''),
          },
          String(args.idempotencyKey ?? 'onboard'),
        )
        accountId = String(created?.id ?? '')
        if (!accountId) throw new Error('connected account was not created')
        await rpc('remember_connect_account', {
          p_payee_kind: payeeKind,
          p_driver: args.driverId ?? null,
          p_fleet: args.fleetId ?? null,
          p_provider: 'stripe',
          p_account: accountId,
        })
      }
      const link = await stripe(
        '/v1/account_links',
        {
          account: accountId,
          refresh_url: String(args.refreshUrl),
          return_url: String(args.returnUrl),
          type: 'account_onboarding',
        },
        `${String(args.idempotencyKey ?? 'onboard')}:link`,
      )
      return json(200, { accountId, url: link?.url ?? null })
    }

    if (action === 'settle') {
      const riderCharge = Number(args.p_rider_charge ?? args.p_collected ?? 0)
      let chargeId = ''
      if (riderCharge > 0 && optionalEnv('STRIPE_SECRET_KEY')) {
        if (!args.customerId && !args.paymentMethodId) throw new Error('a charge needs a customer or a payment method')
        const intentBody: Record<string, string> = {
          amount: String(riderCharge),
          currency: 'usd',
          confirm: 'true',
          off_session: 'true',
          'metadata[trip_id]': String(args.p_trip ?? ''),
        }
        if (args.customerId) intentBody.customer = String(args.customerId)
        if (args.paymentMethodId) intentBody.payment_method = String(args.paymentMethodId)
        const intent = await stripe('/v1/payment_intents', intentBody, `${String(args.p_key)}:charge`)
        if (intent?.status !== 'succeeded') throw new Error(`charge status is ${String(intent?.status ?? 'missing')}, not succeeded`)
        chargeId = String(intent.latest_charge ?? intent.id ?? '')
      }
      const id = await rpc('settle_trip_payment', args)
      if (chargeId) await rpc('attach_processor_ids', { p_trip: args.p_trip, p_charge: chargeId, p_transfer: null })
      return json(200, { id, chargeId: chargeId || null })
    }

    if (action === 'release') {
      const released = await rpc('release_due_holds', { p_now: body.now })
      const payments = (await rest(
        'trip_payments?processor_transfer_id=is.null&select=trip_id,payee_kind,driver_user_id,fleet_id,payee_cents,processor_charge_id',
      )) as Array<Record<string, unknown>>
      const holds = (await rest('holds?released_at=not.is.null&select=trip_id,released_cents')) as Array<Record<string, unknown>>
      const releasedTrips = new Set(holds.map((hold) => String(hold.trip_id)))
      for (const payment of payments) {
        if (!releasedTrips.has(String(payment.trip_id))) continue
        const account = await rpc('lookup_connect_account', {
          p_payee_kind: payment.payee_kind,
          p_driver: payment.driver_user_id,
          p_fleet: payment.fleet_id,
        })
        if (!account || !optionalEnv('STRIPE_SECRET_KEY')) continue
        const transferBody: Record<string, string> = {
          amount: String(payment.payee_cents),
          currency: 'usd',
          destination: String(account),
          transfer_group: String(payment.trip_id),
        }
        const source = String(payment.processor_charge_id ?? '')
        if (source.startsWith('ch_')) transferBody.source_transaction = source
        const transfer = await stripe('/v1/transfers', transferBody, `release-transfer:${String(payment.trip_id)}`)
        if (transfer?.id) {
          await rpc('attach_processor_ids', {
            p_trip: payment.trip_id,
            p_charge: source,
            p_transfer: String(transfer.id),
          })
        }
      }
      return json(200, { released })
    }

    if (action === 'payout') {
      const speed = String(args.speed ?? 'standard')
      if (speed === 'instant') {
        return json(200, {
          id: await rpc('record_instant_payout', {
            p_payee_kind: args.p_payee_kind,
            p_payee: args.p_payee,
            p_amount: args.p_amount,
            p_fee: args.p_fee,
            p_key: args.p_key,
            p_at: args.p_at,
          }),
        })
      }
      return json(200, { id: await rpc('record_standard_payout', args) })
    }

    if (action === 'refund') {
      const id = await rpc('record_refund', args)
      const rows = (await rest(
        `trip_payments?trip_id=eq.${String(args.p_trip)}&select=processor_charge_id,processor_transfer_id,payee_cents`,
      )) as Array<Record<string, unknown>>
      const payment = rows[0]
      if (payment && optionalEnv('STRIPE_SECRET_KEY')) {
        const chargeId = String(payment.processor_charge_id ?? '')
        if (chargeId.startsWith('pi_') || chargeId.startsWith('ch_')) {
          const refundBody: Record<string, string> = { amount: String(args.p_amount) }
          if (chargeId.startsWith('ch_')) refundBody.charge = chargeId
          else refundBody.payment_intent = chargeId
          await stripe('/v1/refunds', refundBody, String(args.p_key))
        }
        if (payment.processor_transfer_id) {
          await stripe(
            `/v1/transfers/${String(payment.processor_transfer_id)}/reversals`,
            { amount: String(Math.min(Number(args.p_amount), Number(payment.payee_cents))) },
            `${String(args.p_key)}:reversal`,
          )
        }
      }
      return json(200, { id })
    }

    if (action === 'dispute') return json(200, { id: await rpc('decide_payment_dispute', args) })
    return json(400, { error: 'unknown action' })
  } catch (caught) {
    return json(400, { error: caught instanceof Error ? caught.message : 'payments request failed' })
  }
})
