import type { SupabaseClient } from '@supabase/supabase-js'
import type { PaymentProvider, SavedPaymentMethod } from '../../data/ports'
import { paymentsNotConnected } from '../../data/ports'

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

/** Stores a card label. It does not charge, transfer, pay out, or refund. */
export function createSupabasePayments(client: SupabaseClient): PaymentProvider {
  return {
    id: 'stripe',
    async savedMethod() {
      const { data, error } = await client
        .from('payments')
        .select('provider, brand, last4')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      fail(error)
      if (!data) return null
      return { provider: data.provider, brand: data.brand, last4: data.last4 }
    },
    async saveMethod(method: SavedPaymentMethod) {
      const { data: session, error: sessionError } = await client.auth.getSession()
      fail(sessionError)
      const userId = session.session?.user.id
      if (!userId) throw new Error('Sign in required')
      const { error } = await client.from('payments').insert({
        user_id: userId,
        provider: method.provider,
        brand: method.brand,
        last4: method.last4,
      })
      fail(error)
    },
    charge() {
      return Promise.reject(paymentsNotConnected())
    },
    transfer() {
      return Promise.reject(paymentsNotConnected())
    },
    payout() {
      return Promise.reject(paymentsNotConnected())
    },
    refund() {
      return Promise.reject(paymentsNotConnected())
    },
  }
}
