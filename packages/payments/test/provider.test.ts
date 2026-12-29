import { describe, expect, it } from 'vitest'
import { createFakePaymentProvider } from '../src/fake-provider.js'
import { createStripeConnectProvider } from '../src/stripe-connect.js'
import { signWebhookPayload } from '../src/webhooks.js'

describe('fake provider', () => {
  it('onboards, charges, and rejects a replayed webhook without any secret from the environment', async () => {
    const provider = createFakePaymentProvider()
    const link = await provider.createOnboardingLink({
      payee: { kind: 'driver', id: 'd1' },
      refreshUrl: 'https://example.test/r',
      returnUrl: 'https://example.test/ok',
      idempotencyKey: 'on1',
    })
    expect(link.url).toContain('connect.example.test')
    const charge = await provider.charge({
      amountCents: 1200,
      riderId: 'r1',
      tripId: 't1',
      idempotencyKey: 'c1',
    })
    const again = await provider.charge({
      amountCents: 1200,
      riderId: 'r1',
      tripId: 't1',
      idempotencyKey: 'c1',
    })
    expect(again.id).toBe(charge.id)
    const body = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded', created: Math.floor(Date.now() / 1000) })
    const header = provider.sign(body, Math.floor(Date.now() / 1000))
    const event = await provider.parseWebhook(body, header)
    expect(event.id).toBe('evt_1')
    await expect(provider.parseWebhook(body, header)).rejects.toThrow(/already processed/)
  })
})

describe('stripe connect adapter', () => {
  it('refuses a live key and never needs a real secret to construct a test double', () => {
    expect(() =>
      createStripeConnectProvider({
        secretKey: 'sk_live_not_allowed',
        webhookSecret: 'whsec_test',
      }),
    ).toThrow(/test keys only/)
  })

  it('creates an onboarding link, charges, transfers, pays out, and verifies a signed webhook', async () => {
    const calls: { url: string; body: string; headers: Record<string, string> }[] = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      const headers: Record<string, string> = {}
      new Headers(init?.headers).forEach((value, key) => {
        headers[key] = value
      })
      calls.push({ url, body: String(init?.body ?? ''), headers })
      if (url.endsWith('/v1/accounts')) return json({ id: 'acct_test_1' })
      if (url.endsWith('/v1/account_links')) return json({ url: 'https://connect.stripe.com/setup/test' })
      if (url.endsWith('/v1/payment_intents')) return json({ id: 'pi_test_1', status: 'succeeded', latest_charge: 'ch_test_1' })
      if (url.endsWith('/v1/transfers')) return json({ id: 'tr_test_1' })
      if (url.includes('/reversals')) return json({ id: 'trr_test_1' })
      if (url.endsWith('/v1/payouts')) return json({ id: 'po_test_1' })
      if (url.endsWith('/v1/refunds')) return json({ id: 're_test_1', status: 'succeeded' })
      return json({ error: { message: 'unexpected' } }, 404)
    }
    const now = new Date('2026-12-28T12:00:00Z')
    const provider = createStripeConnectProvider({
      secretKey: 'sk_test_dummy_not_a_real_key',
      webhookSecret: 'whsec_dummy_not_a_real_secret',
      fetchImpl,
      now: () => now,
    })
    const onboard = await provider.createOnboardingLink({
      payee: { kind: 'fleet', id: 'fleet-1' },
      refreshUrl: 'https://ops.example/refresh',
      returnUrl: 'https://ops.example/return',
      idempotencyKey: 'ob1',
    })
    expect(onboard.accountId).toBe('acct_test_1')
    expect(onboard.url).toContain('connect.stripe.com')
    await expect(
      provider.charge({ amountCents: 2500, riderId: 'r1', tripId: 't1', idempotencyKey: 'ch-missing' }),
    ).rejects.toThrow(/payment method/)
    await provider.charge({
      amountCents: 2500,
      riderId: 'r1',
      tripId: 't1',
      customerId: 'cus_test',
      paymentMethodId: 'pm_test',
      offSession: true,
      idempotencyKey: 'ch1',
    })
    await provider.transfer({
      payee: { kind: 'fleet', id: 'fleet-1' },
      amountCents: 2420,
      tripId: 't1',
      sourceTransaction: 'ch_test_source',
      transferGroup: 't1',
      idempotencyKey: 'tr1',
    })
    expect(calls.some((call) => call.body.includes('settings%5Bpayouts%5D%5Bschedule%5D%5Binterval%5D=manual'))).toBe(true)
    expect(calls.some((call) => call.body.includes('source_transaction=ch_test_source'))).toBe(true)
    expect(calls.some((call) => call.body.includes('transfer_group=t1'))).toBe(true)
    expect(calls.some((call) => call.body.includes('off_session=true'))).toBe(true)
    await provider.payout({
      payee: { kind: 'fleet', id: 'fleet-1' },
      amountCents: 2420,
      speed: 'standard',
      idempotencyKey: 'po1',
    })
    await provider.refund({ chargeId: 'pi_test_1', amountCents: 2500, idempotencyKey: 'rf1' })
    expect(calls.every((call) => call.headers.authorization === 'Bearer sk_test_dummy_not_a_real_key')).toBe(true)
    const raw = JSON.stringify({ id: 'evt_stripe_1', type: 'payout.paid', created: Math.floor(now.getTime() / 1000) })
    const header = signWebhookPayload('whsec_dummy_not_a_real_secret', raw, Math.floor(now.getTime() / 1000))
    const event = await provider.parseWebhook(raw, header)
    expect(event.type).toBe('payout.paid')
    await provider.parseWebhook(raw, header)
    const live = JSON.stringify({
      id: 'evt_live',
      type: 'payout.paid',
      created: Math.floor(now.getTime() / 1000),
      livemode: true,
    })
    const liveHeader = signWebhookPayload('whsec_dummy_not_a_real_secret', live, Math.floor(now.getTime() / 1000))
    await expect(provider.parseWebhook(live, liveHeader)).rejects.toThrow(/livemode/)
    await expect(provider.parseWebhook(raw, 't=12.5,v1=deadbeef')).rejects.toThrow(/decimal digits/)
    await expect(provider.parseWebhook(raw, 't=12e2,v1=deadbeef')).rejects.toThrow(/decimal digits/)
    await expect(provider.parseWebhook(raw, 't=1,v1=deadbeef')).rejects.toThrow()
    await expect(
      provider.createOnboardingLink({
        payee: { kind: 'driver', id: 'd1' },
        refreshUrl: 'javascript:alert(1)',
        returnUrl: 'https://ops.example/return',
        idempotencyKey: 'bad-redirect',
      }),
    ).rejects.toThrow(/redirect/)
  })

  it('reuses a connected account saved in the persistent store', async () => {
    const saved = new Map<string, string>()
    const store = {
      async get(payee: { kind: string; id: string }) {
        return saved.get(`${payee.kind}:${payee.id}`) ?? null
      },
      async save(payee: { kind: string; id: string }, accountId: string) {
        saved.set(`${payee.kind}:${payee.id}`, accountId)
      },
    }
    let created = 0
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/v1/accounts')) {
        created += 1
        return json({ id: 'acct_persisted' })
      }
      if (url.endsWith('/v1/account_links')) return json({ url: 'https://connect.stripe.com/setup/test' })
      return json({ error: { message: 'unexpected' } }, 404)
    }
    const first = createStripeConnectProvider({
      secretKey: 'sk_test_dummy_not_a_real_key',
      webhookSecret: 'whsec_dummy_not_a_real_secret',
      fetchImpl,
      accounts: store,
    })
    await first.createOnboardingLink({
      payee: { kind: 'driver', id: 'driver-1' },
      refreshUrl: 'https://ops.example/refresh',
      returnUrl: 'https://ops.example/return',
      idempotencyKey: 'ob-persist-1',
    })
    const second = createStripeConnectProvider({
      secretKey: 'sk_test_dummy_not_a_real_key',
      webhookSecret: 'whsec_dummy_not_a_real_secret',
      fetchImpl,
      accounts: store,
    })
    const again = await second.createOnboardingLink({
      payee: { kind: 'driver', id: 'driver-1' },
      refreshUrl: 'http://localhost:5173/refresh',
      returnUrl: 'http://127.0.0.1:5173/return',
      idempotencyKey: 'ob-persist-2',
    })
    expect(again.accountId).toBe('acct_persisted')
    expect(created).toBe(1)
  })

  it('refuses a charge whose PaymentIntent did not succeed', async () => {
    const provider = createStripeConnectProvider({
      secretKey: 'sk_test_dummy_not_a_real_key',
      webhookSecret: 'whsec_dummy_not_a_real_secret',
      fetchImpl: async () => json({ id: 'pi_pending', status: 'requires_action' }),
    })
    await expect(
      provider.charge({
        amountCents: 1200,
        riderId: 'r1',
        tripId: 't1',
        paymentMethodId: 'pm_test',
        idempotencyKey: 'ch-pending',
      }),
    ).rejects.toThrow(/not succeeded/)
  })
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}
