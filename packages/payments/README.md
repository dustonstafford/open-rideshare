# Payments

Double-entry ledger and a processor-agnostic payment provider for Open Rideshare. Money is integer cents. The package does not need a secret to run tests.

```bash
cd packages/payments
npm install
npm test
npm run typecheck
```

## What it does

- Append-only ledger entries that balance and are idempotent
- A 3-day payout hold by default, released by a clock the tests can move
- Drivers and fleets paid the same way, each on its own connected account
- Refunds and chargebacks: held funds first, then the operator carries the loss unless a logged, appealable dispute finds the payee at fault
- Standard payouts cost the driver or fleet nothing. Instant payout is off until they pick it, and the processor cost is shown before they confirm
- Stripe Connect adapter locked to test mode, plus an in-memory fake for tests and the demo
- Charges succeed only when the PaymentIntent status is `succeeded`, connected accounts use a manual payout schedule, and transfers wait until the hold releases
- Signed webhooks reject livemode events and timestamps that are not decimal digits
- The `payments` Edge Function handler is covered by mocked `fetch` tests, including settle argument checks, released-amount transfers, Stripe payout dispatch, refund order, and webhook signatures

The ride flow talks to `PaymentProvider`. It does not call Stripe by name. Hold release and payout dispatch can be called by an optional scheduler that stays off by default. See [Payments](../../docs/design/PAYMENTS.md) and [`supabase/examples/payments-scheduler.sql`](../../supabase/examples/payments-scheduler.sql).
