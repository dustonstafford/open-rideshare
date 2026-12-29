import { PaymentsError } from './errors.js'
import type { PaymentProvider, WebhookEvent, WebhookEventStore } from './provider.js'
import { HANDLED_WEBHOOK_TYPES } from './webhooks.js'

export interface WebhookActions {
  onPaymentSucceeded?(event: WebhookEvent): Promise<void>
  onPaymentFailed?(event: WebhookEvent): Promise<void>
  onRefunded?(event: WebhookEvent): Promise<void>
  onDisputeOpened?(event: WebhookEvent): Promise<void>
  onDisputeClosed?(event: WebhookEvent): Promise<void>
  onPayoutPaid?(event: WebhookEvent): Promise<void>
  onPayoutFailed?(event: WebhookEvent): Promise<void>
  onAccountUpdated?(event: WebhookEvent): Promise<void>
}

/**
 * Verify, claim, and apply one webhook. A failure marks the event failed so
 * the processor can retry. A processed event is ignored.
 */
export async function handleProviderWebhook(input: {
  provider: PaymentProvider
  store: WebhookEventStore
  rawBody: string
  signatureHeader: string | null
  actions?: WebhookActions
}): Promise<{ id: string; type: string; duplicate: boolean }> {
  let event: WebhookEvent
  try {
    event = await input.provider.parseWebhook(input.rawBody, input.signatureHeader)
  } catch (caught) {
    if (caught instanceof PaymentsError && caught.code === 'REPLAY') {
      return { id: '', type: '', duplicate: true }
    }
    throw caught
  }
  const claim = await input.store.claim(event.id, input.provider.id, event.type)
  if (claim === 'duplicate') return { id: event.id, type: event.type, duplicate: true }
  try {
    await applyWebhookEvent(event, input.actions ?? {})
    await input.store.finish(event.id, true)
    return { id: event.id, type: event.type, duplicate: false }
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : 'webhook handling failed'
    await input.store.finish(event.id, false, message)
    throw caught
  }
}

async function applyWebhookEvent(event: WebhookEvent, actions: WebhookActions): Promise<void> {
  if (!(HANDLED_WEBHOOK_TYPES as readonly string[]).includes(event.type)) return
  if (event.type === 'payment_intent.succeeded') await actions.onPaymentSucceeded?.(event)
  if (event.type === 'payment_intent.payment_failed') await actions.onPaymentFailed?.(event)
  if (event.type === 'charge.refunded') await actions.onRefunded?.(event)
  if (event.type === 'charge.dispute.created') await actions.onDisputeOpened?.(event)
  if (event.type === 'charge.dispute.closed') await actions.onDisputeClosed?.(event)
  if (event.type === 'payout.paid') await actions.onPayoutPaid?.(event)
  if (event.type === 'payout.failed') await actions.onPayoutFailed?.(event)
  if (event.type === 'account.updated') await actions.onAccountUpdated?.(event)
}
