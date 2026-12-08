# More than one operator

The vision is many local services, and riders who can compare them and switch. This note compares four ways a rider can see more than one operator in a region. The recommendation is recorded. The choice is [open question 77](../OPEN_QUESTIONS.md). It is for Duston. This note is not legal advice.

How far the software itself is peer-to-peer is a different question. That is [open question 2](../OPEN_QUESTIONS.md).

## The four options

**(a) Separate apps.** Each operator ships its own app. A rider who wants another operator installs that app. This is how the software works today. There is no shared account and no shared dispatch.

**(b) A public directory.** A list, which an operator joins by choice, shows the operator's name, the region, a link to that operator's app, and a link to that operator's public cost report. The directory does not request a ride, quote a fare, or hold money.

**(c) One rider app that quotes several operators.** An open protocol asks each operator for a fare. The rider sees the fares and the public cost reports side by side, and books one of them. The ride still belongs to one operator.

**(d) A driver on more than one operator.** The driver finishes onboarding with each operator separately. Each trip is booked with one operator. Whether the driver may be online for two operators at the same time is [open question 78](../OPEN_QUESTIONS.md).

## Trust

Each operator publishes its own cost report. The report is how a rider sees whether the operator's costs are low. A directory can link to those reports. It does not grade operators and it does not combine their books.

A shared quote screen, option (c), would put a fare next to that operator's cost report in one place. That is closer to the sentence in the vision that riders compare operators. It also puts a new piece of software between the rider and the operator. Who runs that piece, and who a rider trusts when a quote is wrong, is not settled.

## One permit per ride

Every booked ride stays under one permitted operator. That operator holds the insurance, the receipt, the audit trail, and the duty for that ride. A directory that only links out does not take the ride.

A protocol that requests the ride on the rider's behalf could look like a transportation network company of its own. Whether it does is not answered here. That is one reason option (c) stays open. A lawyer would have to say whether the protocol holder needs a permit.

## Privacy

A directory stores no rider location and no trip. Each operator keeps its own riders.

Option (c) sends the pickup, and maybe the dropoff, to every operator that is asked for a quote. That is a new copy of the rider's trip on each operator's server, including operators the rider does not book. The privacy note today keeps a trip inside the operator the rider chose. See [Privacy](PRIVACY.md).

## Fees and money

The directory charges nothing. A fee would be a cost with no ride behind it. Saved rides stay free of operator cost, on the operator that saved them.

A rider wallet or a balance that works across operators is not part of any option here. Holding rider funds for several operators is the high-risk case in [open question 59](../OPEN_QUESTIONS.md). Stripe Connect, with each operator as its own platform account, stays the payment path. The directory does not sit in that path.

Option (c) can be built so the booked operator charges the card and the protocol never holds the fare. That design is not drawn here. Until it is, the recommendation is not to build the protocol.

## Cost reports

Side-by-side comparison, for now, means two links. The rider opens each operator's public cost report. The reports are not merged into one ledger. A merged ledger would mix two operators' costs and would no longer be that operator's report.

## Recommendation

Keep (a). Add (b) when someone wants to publish the list. Do not build (c) yet. Allow (d) as separate sign-ups, and do not allow a driver to be online for two operators at once until question 78 is answered.

The directory is a page or a file in the open repository, or a URL an operator publishes. Joining it is optional. Leaving it is deleting the row. There is no operator setting that pushes one operator's drivers into another operator's app.

## See also

- [Vision](../VISION.md) — many local services
- [Public cost report](PUBLIC_COST_REPORT.md)
- [Payments](PAYMENTS.md) — Stripe Connect, one operator at a time
- [Open questions](../OPEN_QUESTIONS.md) — questions 2, 59, and 77 through 79
- [Decisions](../DECISIONS.md)
