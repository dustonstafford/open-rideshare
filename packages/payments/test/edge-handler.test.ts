import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { handlePaymentsRequest, type PaymentsRuntime } from '../../../supabase/functions/payments/handler'

const SERVER_TOKEN = 'server-token'
const WEBHOOK_SECRET = 'whsec_test'
const SERVICE_KEY = 'service-role'

type Call = { url: string; method: string; body: string; headers: Record<string, string> }

function envMap(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    PAYMENTS_SERVER_TOKEN: SERVER_TOKEN,
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    STRIPE_SECRET_KEY: 'sk_test_payments',
    ...overrides,
  }
}

function jsonResponse(status: number, body: unknown): Response {
  if (status === 204) return new Response(null, { status })
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function sign(body: string, timestamp: number, secret = WEBHOOK_SECRET): string {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
}

function runtimeFor(
  handler: (call: Call) => Response | Promise<Response>,
  overrides: Record<string, string> = {},
  pageSize?: number,
): { runtime: PaymentsRuntime; calls: Call[] } {
  const calls: Call[] = []
  const env = envMap(overrides)
  const runtime: PaymentsRuntime = {
    env: (name) => env[name],
    pageSize,
    now: () => new Date('2026-12-29T12:00:00Z'),
    fetch: async (input, init) => {
      const url = String(input)
      const headers: Record<string, string> = {}
      new Headers(init?.headers).forEach((value, key) => {
        headers[key] = value
      })
      const call = { url, method: init?.method ?? 'GET', body: String(init?.body ?? ''), headers }
      calls.push(call)
      return handler(call)
    },
  }
  return { runtime, calls }
}

function actionRequest(action: string, args: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Request {
  return new Request('https://example.supabase.co/functions/v1/payments', {
    method: 'POST',
    headers: { authorization: `Bearer ${SERVER_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ action, args, ...extra }),
  })
}

const settleArgs = {
  p_trip: 'c1111111-1111-4111-8111-111111111111',
  p_rider: 'b1111111-1111-4111-8111-111111111111',
  p_payee_kind: 'driver',
  p_driver: 'b2222222-2222-4222-8222-222222222222',
  p_fleet: null,
  p_collected: 2500,
  p_operator_fee: 250,
  p_pickup: 'North Park',
  p_dropoff: 'Airport',
  p_completed_at: '2026-12-20T12:00:00Z',
  p_key: 'settle-1',
  p_rider_charge: 2500,
  customerId: 'cus_1',
  paymentMethodId: 'pm_1',
}

describe('payments edge handler', () => {
  it('refuses ledger-only settlement unless the operator setting is on', async () => {
    const { runtime } = runtimeFor((call) => {
      if (call.url.includes('/rpc/ride_settings')) return jsonResponse(200, { ledger_only_settlement: false })
      return jsonResponse(500, { error: call.url })
    }, { STRIPE_SECRET_KEY: '' })
    const response = await handlePaymentsRequest(actionRequest('settle', settleArgs), runtime)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Stripe is not configured and ledger-only settlement is off' })
  })

  it('settles on the ledger when Stripe is absent and the operator turned ledger-only on', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/ride_settings')) return jsonResponse(200, { ledger_only_settlement: true })
      if (call.url.includes('/rpc/settle_trip_payment')) return jsonResponse(200, 'pay-ledger')
      return jsonResponse(500, { error: call.url })
    }, { STRIPE_SECRET_KEY: '' })
    const response = await handlePaymentsRequest(
      actionRequest('settle', { ...settleArgs, paymentMethodId: undefined }),
      runtime,
    )
    expect(response.status).toBe(200)
    expect(calls.some((call) => call.url.includes('/rpc/settle_trip_payment'))).toBe(true)
  })

  it('rejects a settle without an idempotency key before charging', async () => {
    const { runtime, calls } = runtimeFor(() => jsonResponse(500, { error: 'should not run' }))
    const response = await handlePaymentsRequest(actionRequest('settle', { ...settleArgs, p_key: '' }), runtime)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'idempotency key is required' })
    expect(calls).toEqual([])
  })

  it('requires a payment method for an off-session charge before calling Stripe', async () => {
    const { runtime, calls } = runtimeFor(() => jsonResponse(500, { error: 'should not run' }))
    const response = await handlePaymentsRequest(
      actionRequest('settle', { ...settleArgs, paymentMethodId: undefined }),
      runtime,
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'payment method is required' })
    expect(calls).toEqual([])
  })

  it('validates settle amounts before charging', async () => {
    const { runtime, calls } = runtimeFor(() => jsonResponse(500, { error: 'should not run' }))
    const response = await handlePaymentsRequest(
      actionRequest('settle', { ...settleArgs, p_operator_fee: 9000 }),
      runtime,
    )
    expect(response.status).toBe(400)
    expect(calls).toEqual([])
  })

  it('forwards only settle RPC arguments after a successful charge', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.endsWith('/v1/payment_intents')) {
        return jsonResponse(200, { id: 'pi_1', status: 'succeeded', latest_charge: 'ch_1' })
      }
      if (call.url.includes('/rpc/settle_trip_payment')) return jsonResponse(200, 'pay-1')
      if (call.url.includes('/rpc/attach_processor_ids')) return jsonResponse(204, null)
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(actionRequest('settle', settleArgs), runtime)
    expect(response.status).toBe(200)
    const settleCall = calls.find((call) => call.url.includes('/rpc/settle_trip_payment'))
    expect(settleCall).toBeTruthy()
    expect(JSON.parse(settleCall?.body ?? '{}')).toEqual({
      p_trip: settleArgs.p_trip,
      p_rider: settleArgs.p_rider,
      p_payee_kind: 'driver',
      p_driver: settleArgs.p_driver,
      p_fleet: null,
      p_collected: 2500,
      p_operator_fee: 250,
      p_pickup: 'North Park',
      p_dropoff: 'Airport',
      p_completed_at: settleArgs.p_completed_at,
      p_key: 'settle-1',
      p_rider_charge: 2500,
    })
    const attach = calls.find((call) => call.url.includes('/rpc/attach_processor_ids'))
    expect(JSON.parse(attach?.body ?? '{}')).toMatchObject({ p_charge: 'ch_1', p_intent: 'pi_1' })
  })

  it('requires an onboard idempotency key and does not fall back to onboard', async () => {
    const { runtime, calls } = runtimeFor(() => jsonResponse(500, { error: 'should not run' }))
    const response = await handlePaymentsRequest(
      actionRequest('onboard', {
        payeeKind: 'driver',
        driverId: settleArgs.p_driver,
        refreshUrl: 'https://example.com/refresh',
        returnUrl: 'https://example.com/return',
      }),
      runtime,
    )
    expect(response.status).toBe(400)
    expect(calls).toEqual([])
  })

  it('transfers the released hold amount, skips zero, and pages rows', async () => {
    const pages = [
      [
        {
          hold_id: 'h1',
          trip_id: 't1',
          released_cents: 1800,
          payee_kind: 'driver',
          driver_user_id: settleArgs.p_driver,
          fleet_id: null,
          processor_charge_id: 'ch_1',
        },
      ],
      [
        {
          hold_id: 'h2',
          trip_id: 't2',
          released_cents: 0,
          payee_kind: 'driver',
          driver_user_id: settleArgs.p_driver,
          fleet_id: null,
          processor_charge_id: 'ch_2',
        },
      ],
    ]
    let page = 0
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/release_due_holds')) return jsonResponse(200, 2)
      if (call.url.includes('/rpc/list_untransferred_releases')) {
        const body = JSON.parse(call.body) as { p_after: string | null }
        if (!body.p_after) return jsonResponse(200, pages[0])
        if (body.p_after === 'h1') return jsonResponse(200, pages[1])
        return jsonResponse(200, [])
      }
      if (call.url.includes('/rpc/lookup_connect_account')) return jsonResponse(200, 'acct_1')
      if (call.url.endsWith('/v1/transfers')) {
        page += 1
        return jsonResponse(200, { id: `tr_${page}` })
      }
      if (call.url.includes('/rpc/attach_processor_ids')) return jsonResponse(204, null)
      return jsonResponse(500, { error: call.url })
    }, {}, 1)
    const response = await handlePaymentsRequest(actionRequest('release', {}, { now: '2026-12-23T12:00:00Z' }), runtime)
    expect(response.status).toBe(200)
    const transfers = calls.filter((call) => call.url.endsWith('/v1/transfers'))
    expect(transfers).toHaveLength(1)
    expect(transfers[0]?.body).toContain('amount=1800')
    expect(calls.filter((call) => call.url.includes('/rpc/list_untransferred_releases')).length).toBeGreaterThanOrEqual(2)
  })

  it('uses the function clock when a release omits now', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/release_due_holds')) return jsonResponse(200, 0)
      if (call.url.includes('/rpc/list_untransferred_releases')) return jsonResponse(200, [])
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(actionRequest('release'), runtime)
    expect(response.status).toBe(200)
    const releaseCall = calls.find((call) => call.url.includes('/rpc/release_due_holds'))
    expect(JSON.parse(releaseCall?.body ?? '{}')).toEqual({ p_now: '2026-12-29T12:00:00.000Z' })
  })

  it('uses the function clock when a release sends an invalid now', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/release_due_holds')) return jsonResponse(200, 0)
      if (call.url.includes('/rpc/list_untransferred_releases')) return jsonResponse(200, [])
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(actionRequest('release', {}, { now: 'not-a-date' }), runtime)
    expect(response.status).toBe(200)
    const releaseCall = calls.find((call) => call.url.includes('/rpc/release_due_holds'))
    expect(JSON.parse(releaseCall?.body ?? '{}')).toEqual({ p_now: '2026-12-29T12:00:00.000Z' })
  })


  it('dispatches a pending payout to Stripe and stores the processor id', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/record_standard_payout')) return jsonResponse(200, 'po-row')
      if (call.url.includes('/rpc/list_pending_payouts')) {
        return jsonResponse(200, [{
          id: 'po-row',
          payee_kind: 'driver',
          payee_id: settleArgs.p_driver,
          amount_cents: 1800,
          fee_cents: 0,
          net_cents: 1800,
          speed: 'standard',
          processor_payout_id: null,
          idempotency_key: 'payout-1',
        }])
      }
      if (call.url.includes('/rpc/lookup_connect_account')) return jsonResponse(200, 'acct_1')
      if (call.url.endsWith('/v1/payouts')) return jsonResponse(200, { id: 'po_stripe' })
      if (call.url.includes('/rpc/attach_payout_processor')) return jsonResponse(204, null)
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(
      actionRequest('payout', {
        p_payee_kind: 'driver',
        p_payee: settleArgs.p_driver,
        p_amount: 1800,
        p_key: 'payout-1',
        p_at: '2026-12-23T13:00:00Z',
        customerId: 'should-not-forward',
      }),
      runtime,
    )
    expect(response.status).toBe(200)
    const payoutCall = calls.find((call) => call.url.endsWith('/v1/payouts'))
    expect(payoutCall?.headers['stripe-account'] ?? payoutCall?.headers['Stripe-Account']).toBe('acct_1')
    expect(payoutCall?.headers['idempotency-key'] ?? payoutCall?.headers['Idempotency-Key']).toBe(
      `payout:driver:${settleArgs.p_driver}:payout-1`,
    )
    const recorded = calls.find((call) => call.url.includes('/rpc/record_standard_payout'))
    expect(JSON.parse(recorded?.body ?? '{}')).toEqual({
      p_payee_kind: 'driver',
      p_payee: settleArgs.p_driver,
      p_amount: 1800,
      p_key: 'payout-1',
      p_at: '2026-12-23T13:00:00Z',
    })
  })

  it('refunds at Stripe before recording the ledger and reverses only the payee take', async () => {
    const order: string[] = []
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/trip_payments?')) {
        return jsonResponse(200, [{
          processor_charge_id: 'ch_1',
          processor_payment_intent_id: 'pi_1',
          processor_transfer_id: 'tr_1',
          payee_cents: 2250,
        }])
      }
      if (call.url.endsWith('/v1/refunds')) {
        order.push('stripe-refund')
        return jsonResponse(200, { id: 're_1', status: 'succeeded' })
      }
      if (call.url.includes('/rpc/record_refund')) {
        order.push('ledger')
        return jsonResponse(200, 'rf-1')
      }
      if (call.url.includes('/refunds?')) {
        return jsonResponse(200, [{ from_hold_cents: 0, from_available_cents: 400, operator_loss_cents: 100 }])
      }
      if (call.url.includes('/reversals')) {
        order.push('reversal')
        return jsonResponse(200, { id: 'trr_1' })
      }
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(
      actionRequest('refund', {
        p_trip: settleArgs.p_trip,
        p_amount: 500,
        p_kind: 'refund',
        p_key: 'rf-1',
        p_at: '2026-12-24T12:00:00Z',
      }),
      runtime,
    )
    expect(response.status).toBe(200)
    expect(order).toEqual(['stripe-refund', 'ledger', 'reversal'])
    const reversal = calls.find((call) => call.url.includes('/reversals'))
    expect(reversal?.body).toContain('amount=400')
  })

  it('does not record a refund when Stripe fails', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/trip_payments?')) {
        return jsonResponse(200, [{
          processor_charge_id: 'ch_1',
          processor_payment_intent_id: 'pi_1',
          processor_transfer_id: 'tr_1',
          payee_cents: 2250,
        }])
      }
      if (call.url.endsWith('/v1/refunds')) return jsonResponse(402, { error: { message: 'refund failed' } })
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(
      actionRequest('refund', {
        p_trip: settleArgs.p_trip,
        p_amount: 500,
        p_kind: 'refund',
        p_key: 'rf-fail',
        p_at: '2026-12-24T12:00:00Z',
      }),
      runtime,
    )
    expect(response.status).toBe(400)
    expect(calls.some((call) => call.url.includes('/rpc/record_refund'))).toBe(false)
  })

  it('does not reverse a transfer when the operator bears the loss after payout', async () => {
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/trip_payments?')) {
        return jsonResponse(200, [{
          processor_charge_id: 'ch_1',
          processor_payment_intent_id: 'pi_1',
          processor_transfer_id: 'tr_1',
          payee_cents: 2250,
        }])
      }
      if (call.url.endsWith('/v1/refunds')) return jsonResponse(200, { id: 're_1', status: 'succeeded' })
      if (call.url.includes('/rpc/record_refund')) return jsonResponse(200, 'rf-2')
      if (call.url.includes('/refunds?')) {
        return jsonResponse(200, [{ from_hold_cents: 0, from_available_cents: 0, operator_loss_cents: 2500 }])
      }
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(
      actionRequest('refund', {
        p_trip: settleArgs.p_trip,
        p_amount: 2500,
        p_kind: 'chargeback',
        p_key: 'cb-1',
        p_at: '2026-12-24T12:00:00Z',
      }),
      runtime,
    )
    expect(response.status).toBe(200)
    expect(calls.some((call) => call.url.includes('/reversals'))).toBe(false)
  })

  it('accepts any matching v1 webhook signature and handles an empty void RPC', async () => {
    const body = JSON.stringify({
      id: 'evt_1',
      type: 'account.updated',
      livemode: false,
      data: { object: { id: 'acct_1', email: 'hidden@example.com' } },
    })
    const timestamp = Math.floor(new Date('2026-12-29T12:00:00Z').getTime() / 1000)
    const digest = sign(body, timestamp)
    const { runtime, calls } = runtimeFor((call) => {
      if (call.url.includes('/rpc/claim_webhook_event')) return jsonResponse(200, 'claimed')
      if (call.url.includes('/rpc/apply_webhook_event')) {
        const payload = JSON.parse(call.body) as { p_payload: { data: { object: Record<string, unknown> } } }
        expect(payload.p_payload.data.object.email).toBeUndefined()
        return jsonResponse(200, 'logged')
      }
      if (call.url.includes('/rpc/finish_webhook_event')) return new Response(null, { status: 204 })
      return jsonResponse(500, { error: call.url })
    })
    const response = await handlePaymentsRequest(
      new Request('https://example.supabase.co/functions/v1/payments/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${timestamp},v1=deadbeef,v1=${digest}` },
        body,
      }),
      runtime,
    )
    expect(response.status).toBe(200)
    expect(calls.some((call) => call.url.includes('/rpc/finish_webhook_event'))).toBe(true)
  })

  it('rejects a webhook with no matching signature and a request with the wrong server token', async () => {
    const body = JSON.stringify({ id: 'evt_2', type: 'account.updated', livemode: false, data: { object: { id: 'acct_1' } } })
    const timestamp = Math.floor(new Date('2026-12-29T12:00:00Z').getTime() / 1000)
    const { runtime } = runtimeFor(() => jsonResponse(500, { error: 'should not run' }))
    const webhook = await handlePaymentsRequest(
      new Request('https://example.supabase.co/functions/v1/payments/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${timestamp},v1=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` },
        body,
      }),
      runtime,
    )
    expect(webhook.status).toBe(400)
    const denied = await handlePaymentsRequest(
      new Request('https://example.supabase.co/functions/v1/payments', {
        method: 'POST',
        headers: { authorization: 'Bearer wrong-token', 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'release' }),
      }),
      runtime,
    )
    expect(denied.status).toBe(401)
  })
})
