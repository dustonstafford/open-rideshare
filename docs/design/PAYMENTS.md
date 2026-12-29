# Payments

The operator is the payment middleman. The default implementation is Stripe Connect. The operator's account is the platform account. Each driver is a connected account, and each fleet is its own connected account. A fleet is paid through the same collection as a driver. The processor collects what the rider pays and pays the driver or the fleet.

The app does not call Stripe by name from the ride flow. It calls a processor-agnostic provider:

- create a connected-account onboarding link
- charge the rider
- transfer the driver's or the fleet's share
- pay out to the driver or the fleet
- refund
- verify a signed webhook

Stripe Connect is the default implementation. Another provider can implement the same operations. The operator is not locked to Stripe. The Stripe adapter accepts test keys only. Tests and the demo use an in-memory fake and do not need a secret.

## Ledger

Money is integer cents. The ledger is double-entry: every transaction sums to zero. Entries are append-only. A correction is a new adjustment. A retry with the same idempotency key writes once.

Supabase stores charges, trip payments, balances, holds, payouts, refunds, payment disputes, and adjustments, plus the trips those rows belong to. Clients can read their own rows. Clients cannot write balances or payouts. The money functions are executable only by `service_role`. A driver changes instant payout, confirms an instant payout, or appeals a dispute through a wrapper that checks the signed-in driver. An operator admin at aal2 decides a dispute through a wrapper that checks that role. Hold release takes a clock, so a test can move time without waiting.

Settlement, hold release, payouts, refunds, dispute decisions, and Stripe webhooks run through the `payments` Edge Function. The browser never receives the service-role key. Outside demo mode, the driver and operator screens read those Supabase rows and do not show the demo ledger.

Hold release and payout dispatch can be called by an optional scheduler. That scheduler is off by default. An example using `pg_cron`, `pg_net`, and the server token stored in Supabase Vault is in [`supabase/examples/payments-scheduler.sql`](../../supabase/examples/payments-scheduler.sql). Do not apply that file as a migration. If a release call omits `now`, or sends a value that is not a date, the function uses its own clock.

A driver confirm creates a pending payout. The server then sends that payout to Stripe with an idempotency key scoped to the payee, stores the processor id, and leaves the row pending until a `payout.paid` or `payout.failed` webhook finishes it. A failed payout credits the available balance back through the ledger. Hold release transfers the amount the hold actually released, not the original share. A refund is recorded only after Stripe accepts it, and a transfer is reversed only for the amount the ledger took from the payee.

A fleet row has no login identity. A fleet cannot read its own balance until a fleet identity exists. An operator at aal2 can read fleet balances, payouts, and disputes.

Each ride's driver or fleet share stays pending for the payout hold. The default is 3 days. The operator can change that length. A fleet uses the same hold.

## Refunds and chargebacks

During the hold, a refund or a chargeback comes out of the held balance first. If the hold has released and the share has not been paid out, the amount comes out of that unpaid available balance.

After payout, the operator carries the loss by default. Recovery from the driver or the fleet happens only after an operator dispute decision that finds that payee at fault. The decision is logged and can be appealed, the same way a review removal can be appealed. Recovery comes from future earnings and never pushes the payee into a negative balance unless that payee consented.

## Payout fees

A standard scheduled payout costs the driver or the fleet nothing. The processor cost stays inside the disclosed operator fee.

Instant payout is optional and stays off until the driver or the fleet picks it. The exact processor cost is shown before they confirm. Instant payout does not skip the hold, an open dispute, or the other fraud safeguards.

## Breakdown

A self-driving breakdown charges the rider nothing. The fleet pays for the replacement ride.

## Disclosure

The operator fee and the driver or fleet share are always disclosed. They stay separate lines.

## Stripe's published prices

These figures are Stripe's published US prices, checked 2026-12-08. They are not a quote. They move.

Two Connect models are on the [Connect pricing page](https://stripe.com/connect/pricing).

- Stripe handles pricing. The platform pays no account fee and no payout fee. The connected account pays Stripe's processing fee.
- The platform handles pricing. This matches the operator-as-platform account. Stripe charges the platform $2 per monthly active account, in any month a payout is sent, and 0.25% plus 25 cents per payout.

Card processing [starts at 2.9% plus 30 cents](https://stripe.com/pricing) per successful domestic card charge. International cards and currency conversion add more. Those add-ons are on the same page.

Instant Payouts, when a payee picks them, use Stripe's published instant rate as an illustration, not a quote. The confirm screen shows the processor's exact cost for that payout.

## Short rides

The card fee is a real cost. It is passed to the rider on the card-processing line, including when the ride is short. That share is accepted.

Grossed up so the fare before the fee still nets the rest of the price, 2.9% plus 30 cents is about 6.1% of a $10 fare and about 4.2% of a $25 fare. The arithmetic is the fee that leaves $10, or $25, after 2.9% of the charge and 30 cents. It does not include the payout fee or the $2 monthly account fee. It is an illustration of that card rate, not a quote.

## What stays open

Whether an operator who holds rider funds and pays drivers from the operator's own account is a money transmitter is [open question 59](../OPEN_QUESTIONS.md). This design uses a processor. It does not assert a result. This is not legal advice.

## See also

- [Cost engine](COST_ENGINE.md) — the card-processing line
- [Pricing](PRICING.md) — cost-recovery fees and the optional margin
- [Open questions](../OPEN_QUESTIONS.md) — question 4 and question 59
- [Decisions](../DECISIONS.md)
- [`packages/payments`](../../packages/payments/README.md)
