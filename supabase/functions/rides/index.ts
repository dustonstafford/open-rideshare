// Live quotes, booking, trip state, and settlement.
// The browser sends a user JWT. This function never trusts a client fare or state.

import { handleRidesRequest } from './bundled.js'

Deno.serve((req) =>
  handleRidesRequest(req, {
    env: (name) => Deno.env.get(name) ?? undefined,
    fetch,
  }),
)
