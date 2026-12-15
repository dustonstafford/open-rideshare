import { asRecord, readJson } from './http.ts'
import { StepError } from './validators.ts'

export function assertStripeSecret(secret: string): void {
  if (secret.startsWith('sk_live_') || secret.startsWith('rk_live_') || secret.startsWith('pk_')) {
    throw new StepError(
      'Setup checks a Stripe test secret key only. In the Stripe dashboard, turn on test mode and copy the secret key.',
      'stripe_live_key',
    )
  }
  if (!secret.startsWith('sk_test_')) {
    throw new StepError('Paste a Stripe test secret key. It starts with sk_test_.', 'stripe_bad_key')
  }
}

export function assertStripePublishable(key: string): void {
  if (key.startsWith('pk_live_') || key.startsWith('sk_')) {
    throw new StepError('Paste a Stripe test publishable key. It starts with pk_test_.', 'stripe_bad_publishable')
  }
  if (!key.startsWith('pk_test_')) throw new StepError('Paste a Stripe test publishable key. It starts with pk_test_.', 'stripe_bad_publishable')
}

export async function checkStripeSecret(secret: string, fetchImpl: typeof fetch): Promise<{ id: string }> {
  assertStripeSecret(secret)
  const response = await fetchImpl('https://api.stripe.com/v1/account', {
    headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' },
  })
  const body = asRecord(await readJson(response, [secret]))
  if (body.livemode === true) {
    throw new StepError('Stripe reported live mode. Setup uses test mode first.', 'stripe_livemode')
  }
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) throw new StepError('Stripe did not return an account id. Check the test secret key.', 'stripe_account')
  return { id }
}
