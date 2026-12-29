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
  ReverseTransferRequest,
  TransferRequest,
  WebhookEvent,
} from './provider.js'
import { parseEventBody, ReplayGuard, signWebhookPayload, verifySignedWebhook } from './webhooks.js'

interface StoredResult {
  id: string
}

/**
 * In-memory processor for tests and the demo. No network and no keys.
 * Signed webhooks use a local test secret that is not a live credential.
 */
export class FakePaymentProvider implements PaymentProvider {
  readonly id = 'fake'
  readonly mode = 'fake' as const
  readonly webhookSecret: string
  private seq = 0
  private readonly results = new Map<string, StoredResult>()
  private readonly accounts = new Map<string, string>()
  private readonly replay = new ReplayGuard()
  readonly charges: ChargeRequest[] = []
  readonly transfers: TransferRequest[] = []
  readonly payouts: PayoutRequest[] = []
  readonly refunds: RefundRequest[] = []
  readonly reversals: ReverseTransferRequest[] = []

  constructor(webhookSecret = 'whsec_fake_demo_only') {
    this.webhookSecret = webhookSecret
  }

  private next(prefix: string): string {
    this.seq += 1
    return `${prefix}_${this.seq}`
  }

  private remember(key: string, prefix: string): PaymentResult {
    const existing = this.results.get(key)
    if (existing) return existing
    const created = { id: this.next(prefix) }
    this.results.set(key, created)
    return created
  }

  async createOnboardingLink(request: OnboardRequest): Promise<OnboardResult> {
    const key = `${request.payee.kind}:${request.payee.id}`
    const accountId = this.accounts.get(key) ?? this.next('acct_fake')
    this.accounts.set(key, accountId)
    return {
      accountId,
      url: `https://connect.example.test/onboard/${accountId}?return=${encodeURIComponent(request.returnUrl)}`,
    }
  }

  async charge(request: ChargeRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    this.charges.push(request)
    return this.remember(request.idempotencyKey, 'ch_fake')
  }

  async transfer(request: TransferRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    this.transfers.push(request)
    return this.remember(request.idempotencyKey, 'tr_fake')
  }

  async payout(request: PayoutRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    this.payouts.push(request)
    return this.remember(request.idempotencyKey, 'po_fake')
  }

  async reverseTransfer(request: ReverseTransferRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    this.reversals.push(request)
    return this.remember(request.idempotencyKey, 'trr_fake')
  }

  async refund(request: RefundRequest): Promise<PaymentResult> {
    assertCents(request.amountCents, 'amountCents', false)
    this.refunds.push(request)
    return this.remember(request.idempotencyKey, 're_fake')
  }

  sign(rawBody: string, timestamp: number): string {
    return signWebhookPayload(this.webhookSecret, rawBody, timestamp)
  }

  async parseWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookEvent> {
    const nowSeconds = Math.floor(Date.now() / 1000)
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

export function createFakePaymentProvider(webhookSecret?: string): FakePaymentProvider {
  return new FakePaymentProvider(webhookSecret)
}
