# More than one operator

A rider can compare operators from the home operator's app, then book with one operator. That is the 2026-12-28 decision. Each operator still runs its own server. There is no shared account, no shared dispatch, and no shared wallet. This note is not legal advice.

Each operator runs its own server. That is decided in [question 2](../OPEN_QUESTIONS.md).

## Directory and quotes

Each operator publishes a signed discovery document and a signed public quote. A rider app may ask several operators in range for a quote. The request carries coarse coordinates and no rider personal data. The directory fee is 0. The protocol is [Operator competition](OPERATOR_COMPETITION.md).

The 2026-12-08 rejection of a directory and a quote protocol is superseded. A protocol holder that dispatched rides or held money is still not part of the design. Each booked ride stays with one permitted operator.

## A driver on several operators

A driver may finish onboarding with more than one operator, and may be online for several operators at the same time. Each trip is booked with one operator. That is [question 78](../OPEN_QUESTIONS.md).

Each operator is its own deployment. Operators do not call each other. There is no shared server.

The driver app holds a session with every operator the driver is online for. The moment the driver accepts a ride on one operator, that app holds the same assignment lock used for fleets and signals busy, or unavailable, to every other session. The driver stays unavailable on those other operators until the trip ends. The app then signals that the driver is available again. The signal comes from the driver app. It does not come from a service in the middle.

The earnings view shows each operator's take rate so the driver can move to the cheapest operator.

For that trip, Periods 2 and 3 and Proposition 22 engaged time belong to the operator whose ride was accepted. The driver cannot accept a second trip on another operator during that time.

While the driver is online and waiting, more than one operator can have the driver marked available. Which operator's Period 1 coverage applies in that overlap needs a lawyer. That is [open question 81](../OPEN_QUESTIONS.md).

## One permit per ride

Every booked ride stays under one permitted operator. That operator holds the insurance, the receipt, the audit trail, and the duty for that ride.

## Privacy

Each operator keeps its own riders. A public quote sends coarse pickup and dropoff coordinates, not a name, phone, account, or exact address. The exact pin is sent only after the rider picks an operator.

## Fees and money

Saved rides stay free of operator cost, on the operator that saved them. A rider wallet or credits that work across operators are not part of this design. Holding rider funds for several operators is the high-risk case in [open question 59](../OPEN_QUESTIONS.md). Stripe Connect stays the payment path, with each operator as its own platform account.

Every quote and receipt shows the operator fee and the driver share.

## Cost reports

Each operator publishes its own cost report. The reports are not merged. A rider can also open each operator's report from that operator's discovery document.

## See also

- [Operator competition](OPERATOR_COMPETITION.md) — directory, quotes, compare, and take rates
- [Vision](../VISION.md) — many local services
- [Payments](PAYMENTS.md) — Stripe Connect, one operator at a time
- [Insurance](INSURANCE.md) — the coverage periods
- [Open questions](../OPEN_QUESTIONS.md) — questions 2, 59, and 81
- [Decisions](../DECISIONS.md)
