# More than one operator

A rider uses each operator's own white-label app. That is the decision in [question 77](../OPEN_QUESTIONS.md). Many local services are how prices stay low. A rider who wants another operator installs that operator's app. There is no shared account and no shared dispatch. This note is not legal advice.

How far the software itself is peer-to-peer is a different question. That is [open question 2](../OPEN_QUESTIONS.md).

## Rejected options

A public directory was considered and rejected. That list would have shown operator names, regions, app links, and public cost reports. It is not part of the design. A directory fee is moot, because there is no directory. That is [question 79](../OPEN_QUESTIONS.md).

A shared quote protocol was considered and rejected. One rider app would have asked several operators for fares and shown them side by side. That protocol is not being built. It would copy a rider's trip to operators the rider does not book, and a protocol holder might itself need a permit.

## A driver on several operators

A driver may finish onboarding with more than one operator, and may be online for several operators at the same time. Each trip is booked with one operator. That is [question 78](../OPEN_QUESTIONS.md).

Each operator is its own deployment. Operators do not call each other. There is no shared server and no shared directory of who is online.

The driver app holds a session with every operator the driver is online for. The moment the driver accepts a ride on one operator, that app signals busy, or unavailable, to every other session. The driver stays unavailable on those other operators until the trip ends. The app then signals that the driver is available again. The signal comes from the driver app. It does not come from a service in the middle.

For that trip, Periods 2 and 3 and Proposition 22 engaged time belong to the operator whose ride was accepted. The driver cannot accept a second trip on another operator during that time.

While the driver is online and waiting, more than one operator can have the driver marked available. Which operator's Period 1 coverage applies in that overlap needs a lawyer. That is [open question 81](../OPEN_QUESTIONS.md).

## One permit per ride

Every booked ride stays under one permitted operator. That operator holds the insurance, the receipt, the audit trail, and the duty for that ride.

## Privacy

Each operator keeps its own riders. A rider's pickup is not sent to every operator in the region.

## Fees and money

Saved rides stay free of operator cost, on the operator that saved them. A rider wallet or credits that work across operators are not part of this design. Holding rider funds for several operators is the high-risk case in [open question 59](../OPEN_QUESTIONS.md). Stripe Connect stays the payment path, with each operator as its own platform account.

## Cost reports

Each operator publishes its own cost report. The reports are not merged. A rider compares operators by opening each operator's app and that operator's report.

## See also

- [Vision](../VISION.md) — many local services
- [Public cost report](PUBLIC_COST_REPORT.md)
- [Payments](PAYMENTS.md) — Stripe Connect, one operator at a time
- [Insurance](INSURANCE.md) — the coverage periods
- [Open questions](../OPEN_QUESTIONS.md) — questions 2, 59, and 81
- [Decisions](../DECISIONS.md)
