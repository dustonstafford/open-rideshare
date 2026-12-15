# Payments

The operator is the payment middleman. The default implementation is Stripe Connect. The operator's account is the platform account. Each driver is a connected account, and each fleet is its own connected account. A fleet is paid through the same collection as a driver. The processor collects what the rider pays and pays the driver or the fleet.

The app does not call Stripe by name from the ride flow. It calls four operations:

- charge the rider
- transfer the driver's or the fleet's share
- pay out to the driver or the fleet
- refund

Stripe Connect is the default implementation of those four operations. Another provider can implement the same four. The operator is not locked to Stripe.

## Stripe's published prices

These figures are Stripe's published US prices, checked 2026-12-08. They are not a quote. They move.

Two Connect models are on the [Connect pricing page](https://stripe.com/connect/pricing).

- Stripe handles pricing. The platform pays no account fee and no payout fee. The connected account pays Stripe's processing fee.
- The platform handles pricing. This matches the operator-as-platform account. Stripe charges the platform $2 per monthly active account, in any month a payout is sent, and 0.25% plus 25 cents per payout.

Card processing [starts at 2.9% plus 30 cents](https://stripe.com/pricing) per successful domestic card charge. International cards and currency conversion add more. Those add-ons are on the same page.

Payout timing is an operator setting. The default is one batched payout a day. A fleet uses that same setting. A payout per ride would pay the 0.25% plus 25 cents again on every ride. A daily batch pays it once. Who pays that fee is [question 109](../OPEN_QUESTIONS.md). A chargeback or a refund after the payout has gone out is [question 108](../OPEN_QUESTIONS.md).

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
