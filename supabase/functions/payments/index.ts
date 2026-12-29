// Server path for settlement, hold release, payouts, disputes, and webhooks.
// The browser never receives the service-role key or the Stripe secret.
// Deploy with: supabase functions deploy payments
// Secrets stay in the shell:
//   supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_...
// Live keys and livemode events are refused. edge_runtime stays off until deploy.
// Stripe webhooks send no Supabase JWT, so this function sets verify_jwt = false
// and checks the Stripe signature or the server token itself.

import { handlePaymentsRequest } from './handler.ts'

Deno.serve((req) =>
  handlePaymentsRequest(req, {
    env: (name) => Deno.env.get(name) ?? undefined,
    fetch,
  }),
)
