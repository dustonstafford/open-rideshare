import { PaymentsError } from './errors.js'
import { assertCents } from './money.js'
import type {
  ChargeRequest,
  ConnectAccountStore,
  OnboardRequest,
  OnboardResult,
  PaymentProvider,
  PaymentResult,
  PayoutRequest,
  RefundRequest,
  ReverseTransferRequest,
  TransferRequest,
  WebhookEvent,
  WebhookEventStore,
} from './provider.js'
import { parseEventBody, verifySignedWebhook } from './webhooks.js'
import type { PayeeRef } from './types.js'

export interface StripeConnectOptions {
  /** Must be a Stripe test secret. Live keys are refused. */
  secretKey: string
  webhookSecret: string
  fetchImpl?: typeof fetch
  now?: () => Date
  apiBase?: string
  accounts?: ConnectAccountStore
  webhooks?: WebhookEventStore
}

class MemoryAccountStore implements ConnectAccountStore {
  private readonly accounts = new Map<string, string>()

  async get(payee: PayeeRef): Promise<string | null> {
    return this.accounts.get(`${payee.kind}:${payee.id}`) ?? null
  }

  async save(payee: PayeeRef, accountId: string): Promise<void> {
    this.accounts.set(`${payee.kind}:${payee.id}`, accountId)
  }
}

/**
 * Stripe Connect adapter. Test mode only. A live key is refused before any
 * request. Tests inject fetch and do not need a real key or network.
 * Connected-account ids are stored through ConnectAccountStore so a restart
 * does not lose them. The default store is in memory for tests.
 */
export class StripeConnectProvider implements PaymentProvider {
  readonly id = 'stripe'
  readonly mode = 'test' as const
  private readonly secretKey: string
  private readonly webhookSecret: string
  private readonly fetchImpl: typeof fetch
  private readonly now: () => Date
  private readonly apiBase: string
  private readonly accounts: ConnectAccountStore
  private readonly webhooks: WebhookEventStore | null

  constructor(options: StripeConnectOptions) {
    if (!options.secretKey.startsWith('sk_test_')) {
      throw new PaymentsError('LIVE_KEY', 'Stripe Connect adapter accepts test keys only')
    }
    if (!options.webhookSecret.startsWith('whsec_')) {
      throw new PaymentsError('BAD_SECRET', 'webhook secret must be a Stripe signing secret')
    }
    this.secretKey = options.secretKey
    this.webhookSecret = options.webhookSecret
    this.fetchImpl = options.fetchImpl ?? fetch
    this.now = options.now ?? (() => new Date())
    this.apiBase = options.apiBase ?? 'https://api.stripe.com'
    this.accounts = options.accounts ?? new MemoryAccountStore()
    this.webhooks = options.webhooks ?? null
  }

  private async stripe<T>(
    path: string,
    body: Record<string, string>,
    idempotencyKey: string,
    account?: string,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': idempotencyKey,
    }
    if (account) headers['Stripe-Account'] = account
    const response = await this.fetchImpl(`${this.apiBase}${path}`, {
      method: 'POST',
      headers,
      body: new URLSearchParams(body).toString(),
    })
    const json = (await response.json()) as T & { error?: { message?: string } }
    if (!response.ok) {
      throw new PaymentsError('PROCESSOR', json.error?.message ?? `Stripe request failed: ${response.status}`)
    }
    return json
  }

  async createOnboardingLink(request: OnboardRequest): Promise<OnboardResult> {
    assertRedirectUrl(request.refreshUrl)
    assertRedirectUrl(request.returnUrl)
    let accountId = await this.accounts.get(request.payee)
    if (!accountId) {
      const account = await this.stripe<{ id: string }>(
        '/v1/accounts',
        {
          type: 'express',
          'capabilities[transfers][requested]': 'true',
          'settings[payouts][schedule][interval]': 'manual',
          'metadata[payee_kind]': request.payee.kind,
          'metadata[payee_id]': request.payee.id,
        },
        `${request.idempotencyKey}:account`,
      )
      accountId = account.id
      await this.accounts.save(request.payee, accountId)
    }
    const link = await this.stripe<{ url: string }>(
      '/v1/account_links',
      {
        account: accountId,
        refresh_url: request.refreshUrl,
        return_url: request.returnUrl,
        type: 'account_onboarding',
      },
      `${request.idempotencyKey}:link`,
    )
    return { accountId, url: link.url }
  }

  async charge(request: ChargeRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    if (!request.paymentMethodId && !request.customerId) {
      throw new PaymentsError('NO_PAYMENT_METHOD', 'a charge needs a customer or a payment method')
    }
    const body: Record<string, string> = {
      amount: String(request.amountCents),
      currency: 'usd',
      confirm: 'true',
      'metadata[trip_id]': request.tripId,
      'metadata[rider_id]': request.riderId,
    }
    if (request.customerId) body.customer = request.customerId
    if (request.paymentMethodId) body.payment_method = request.paymentMethodId
    if (request.offSession) body.off_session = 'true'
    const intent = await this.stripe<{ id: string; status?: string; latest_charge?: string | { id?: string } }>(
      '/v1/payment_intents',
      body,
      request.idempotencyKey,
    )
    if (intent.status !== 'succeeded') {
      throw new PaymentsError('CHARGE_INCOMPLETE', `charge status is ${intent.status ?? 'missing'}, not succeeded`)
    }
    const chargeId = typeof intent.latest_charge === 'string' ? intent.latest_charge : intent.latest_charge?.id
    return { id: intent.id, chargeId }
  }

  async transfer(request: TransferRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const destination = await this.accounts.get(request.payee)
    if (!destination) throw new PaymentsError('NO_ACCOUNT', 'payee has no connected account')
    const body: Record<string, string> = {
      amount: String(request.amountCents),
      currency: 'usd',
      destination,
      transfer_group: request.transferGroup ?? request.tripId,
      'metadata[trip_id]': request.tripId,
    }
    if (request.sourceTransaction) body.source_transaction = request.sourceTransaction
    const transfer = await this.stripe<{ id: string }>('/v1/transfers', body, request.idempotencyKey)
    return { id: transfer.id }
  }

  async reverseTransfer(request: ReverseTransferRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const reversal = await this.stripe<{ id: string }>(
      `/v1/transfers/${request.transferId}/reversals`,
      { amount: String(request.amountCents) },
      request.idempotencyKey,
    )
    return { id: reversal.id }
  }

  async payout(request: PayoutRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const account = await this.accounts.get(request.payee)
    if (!account) throw new PaymentsError('NO_ACCOUNT', 'payee has no connected account')
    const payout = await this.stripe<{ id: string; status?: string }>(
      '/v1/payouts',
      {
        amount: String(request.amountCents),
        currency: 'usd',
        method: request.speed === 'instant' ? 'instant' : 'standard',
      },
      request.idempotencyKey,
      account,
    )
    return { id: payout.id }
  }

  async refund(request: RefundRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const refundBody: Record<string, string> = { amount: String(request.amountCents) }
    if (request.chargeId.startsWith('ch_')) refundBody.charge = request.chargeId
    else refundBody.payment_intent = request.chargeId
    const refund = await this.stripe<{ id: string; status?: string }>('/v1/refunds', refundBody, request.idempotencyKey)
    if (refund.status && refund.status !== 'succeeded' && refund.status !== 'pending') {
      throw new PaymentsError('REFUND_FAILED', `refund status is ${refund.status}`)
    }
    return { id: refund.id }
  }

  async parseWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookEvent> {
    const nowSeconds = Math.floor(this.now().getTime() / 1000)
    verifySignedWebhook({
      secret: this.webhookSecret,
      rawBody,
      signatureHeader,
      nowSeconds,
    })
    return parseEventBody(rawBody)
  }

  async finishWebhook(eventId: string, ok: boolean, error?: string): Promise<void> {
    if (this.webhooks) await this.webhooks.finish(eventId, ok, error)
  }
}

export function assertRedirectUrl(value: string): void {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new PaymentsError('BAD_REDIRECT', 'onboarding redirect must be an absolute URL')
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local)) return
  throw new PaymentsError('BAD_REDIRECT', 'onboarding redirect must be https, or http on localhost')
}

export function createStripeConnectProvider(options: StripeConnectOptions): StripeConnectProvider {
  return new StripeConnectProvider(options)
}
