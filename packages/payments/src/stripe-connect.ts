import { PaymentsError } from './errors.js'
import { assertCents } from './money.js'
import type {
  ChargeRequest,
  OnboardRequest,
  OnboardResult,
  PaymentProvider,
  PaymentResult,
  PayoutRequest,
  RefundRequest,
  TransferRequest,
  WebhookEvent,
} from './provider.js'
import { parseEventBody, ReplayGuard, verifySignedWebhook } from './webhooks.js'

export interface StripeConnectOptions {
  /** Must be a Stripe test secret. Live keys are refused. */
  secretKey: string
  webhookSecret: string
  fetchImpl?: typeof fetch
  now?: () => Date
  apiBase?: string
}

interface StripeListAccount {
  id: string
}

interface StripeLink {
  url: string
}

/**
 * Stripe Connect adapter. Test mode only. A live key is refused before any
 * request. Tests inject fetch and do not need a real key or network.
 */
export class StripeConnectProvider implements PaymentProvider {
  readonly id = 'stripe'
  readonly mode = 'test' as const
  private readonly secretKey: string
  private readonly webhookSecret: string
  private readonly fetchImpl: typeof fetch
  private readonly now: () => Date
  private readonly apiBase: string
  private readonly replay = new ReplayGuard()
  private readonly accounts = new Map<string, string>()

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
  }

  private async stripe<T>(path: string, body: Record<string, string>, idempotencyKey: string, account?: string): Promise<T> {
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

  private payeeKey(payee: { kind: string; id: string }): string {
    return `${payee.kind}:${payee.id}`
  }

  async createOnboardingLink(request: OnboardRequest): Promise<OnboardResult> {
    const key = this.payeeKey(request.payee)
    let accountId = this.accounts.get(key)
    if (!accountId) {
      const account = await this.stripe<StripeListAccount>(
        '/v1/accounts',
        {
          type: 'express',
          'capabilities[transfers][requested]': 'true',
          'metadata[payee_kind]': request.payee.kind,
          'metadata[payee_id]': request.payee.id,
        },
        `${request.idempotencyKey}:account`,
      )
      accountId = account.id
      this.accounts.set(key, accountId)
    }
    const link = await this.stripe<StripeLink>(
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
    const intent = await this.stripe<{ id: string }>(
      '/v1/payment_intents',
      {
        amount: String(request.amountCents),
        currency: 'usd',
        confirm: 'true',
        'automatic_payment_methods[enabled]': 'true',
        'automatic_payment_methods[allow_redirects]': 'never',
        'metadata[trip_id]': request.tripId,
        'metadata[rider_id]': request.riderId,
      },
      request.idempotencyKey,
    )
    return { id: intent.id }
  }

  async transfer(request: TransferRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const destination = this.accounts.get(this.payeeKey(request.payee))
    if (!destination) throw new PaymentsError('NO_ACCOUNT', 'payee has no connected account')
    const transfer = await this.stripe<{ id: string }>(
      '/v1/transfers',
      {
        amount: String(request.amountCents),
        currency: 'usd',
        destination,
        'metadata[trip_id]': request.tripId,
      },
      request.idempotencyKey,
    )
    return { id: transfer.id }
  }

  async payout(request: PayoutRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    const account = this.accounts.get(this.payeeKey(request.payee))
    if (!account) throw new PaymentsError('NO_ACCOUNT', 'payee has no connected account')
    const payout = await this.stripe<{ id: string }>(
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
    const refund = await this.stripe<{ id: string }>(
      '/v1/refunds',
      {
        payment_intent: request.chargeId,
        amount: String(request.amountCents),
      },
      request.idempotencyKey,
    )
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
    const event = parseEventBody(rawBody)
    if (!this.replay.accept(event.id, nowSeconds)) {
      throw new PaymentsError('REPLAY', 'webhook event was already processed')
    }
    return event
  }
}

export function createStripeConnectProvider(options: StripeConnectOptions): StripeConnectProvider {
  return new StripeConnectProvider(options)
}
