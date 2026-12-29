import { describe, expect, it } from 'vitest'
import { createFakePaymentProvider } from '../src/fake-provider.js'
import { handleProviderWebhook } from '../src/webhook-handler.js'
import type { WebhookEventStore } from '../src/provider.js'

function memoryStore(): WebhookEventStore & { status: Map<string, string> } {
  const status = new Map<string, string>()
  return {
    status,
    async claim(eventId) {
      const current = status.get(eventId)
      if (current === 'processed' || current === 'processing') return 'duplicate'
      status.set(eventId, 'processing')
      return 'claimed'
    },
    async finish(eventId, ok) {
      status.set(eventId, ok ? 'processed' : 'failed')
    },
  }
}

describe('webhook handler', () => {
  it('claims an event, applies it, and lets a failed event retry', async () => {
    const provider = createFakePaymentProvider()
    const store = memoryStore()
    const body = JSON.stringify({
      id: 'evt_retry',
      type: 'charge.refunded',
      created: Math.floor(Date.now() / 1000),
      livemode: false,
    })
    const header = provider.sign(body, Math.floor(Date.now() / 1000))
    let attempts = 0
    await expect(
      handleProviderWebhook({
        provider,
        store,
        rawBody: body,
        signatureHeader: header,
        actions: {
          async onRefunded() {
            attempts += 1
            throw new Error('ledger write failed')
          },
        },
      }),
    ).rejects.toThrow(/ledger write failed/)
    expect(store.status.get('evt_retry')).toBe('failed')
    const second = await handleProviderWebhook({
      provider: createFakePaymentProvider(),
      store,
      rawBody: body,
      signatureHeader: header,
      actions: {
        async onRefunded() {
          attempts += 1
        },
      },
    })
    expect(second.duplicate).toBe(false)
    expect(attempts).toBe(2)
    expect(store.status.get('evt_retry')).toBe('processed')
  })

  it('applies the handled Stripe event types and ignores an unknown type', async () => {
    const seen: string[] = []
    const store = memoryStore()
    for (const type of [
      'payment_intent.succeeded',
      'payment_intent.payment_failed',
      'charge.refunded',
      'charge.dispute.created',
      'charge.dispute.closed',
      'payout.paid',
      'payout.failed',
      'account.updated',
      'invoice.paid',
    ]) {
      const provider = createFakePaymentProvider()
      const body = JSON.stringify({ id: `evt_${type}`, type, created: Math.floor(Date.now() / 1000), livemode: false })
      await handleProviderWebhook({
        provider,
        store,
        rawBody: body,
        signatureHeader: provider.sign(body, Math.floor(Date.now() / 1000)),
        actions: {
          async onPaymentSucceeded() {
            seen.push(type)
          },
          async onPaymentFailed() {
            seen.push(type)
          },
          async onRefunded() {
            seen.push(type)
          },
          async onDisputeOpened() {
            seen.push(type)
          },
          async onDisputeClosed() {
            seen.push(type)
          },
          async onPayoutPaid() {
            seen.push(type)
          },
          async onPayoutFailed() {
            seen.push(type)
          },
          async onAccountUpdated() {
            seen.push(type)
          },
        },
      })
    }
    expect(seen).toEqual([
      'payment_intent.succeeded',
      'payment_intent.payment_failed',
      'charge.refunded',
      'charge.dispute.created',
      'charge.dispute.closed',
      'payout.paid',
      'payout.failed',
      'account.updated',
    ])
  })
})
