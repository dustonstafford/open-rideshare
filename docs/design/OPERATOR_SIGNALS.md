# Operator signals

Rider and driver feedback reaches the operator primarily through price signals and through supply and demand. Direct feedback is secondary.

The operator dashboard shows these signals in aggregate. The list below is examples. The exact measures, the time buckets, and the area buckets are not chosen.

- The distribution of the rates drivers publish, set against the operator's floors.
- How many drivers are online, by time and by area.
- Rider requests, including requests that went unmet or were abandoned.
- Quotes shown compared with rides booked. That is riders who saw a price and did not book.
- How often drivers decline.
- Drivers and riders joining, and drivers and riders leaving.
- How the operator's fees and cost pass-throughs relate to how often riders book.

Those fees are cost-matched. The cost engine derives them from the bills, so the operator does not pick the unit. A mismatch can still be saved. It is shown on the public cost report, including when the amount was typed in manual fee entry. The report is generated every period. Each period, what was collected is compared with the actual cost, and the next rate changes automatically. How fast it moves is open. The signal riders and drivers see is then closer to the cost, rather than an unmarked add-on. See [Pricing](PRICING.md) and [Cost engine](COST_ENGINE.md).

A decline figure on this dashboard is an aggregate for the operator. It is not an acceptance rate on a profile, and it is not a rider filter. See [Operator settings](../OPERATOR_SETTINGS.md).

Ratings, written reports, and comments still exist. They are not the main way the operator hears from riders and drivers. A safety report is always handled directly. It is not left inside an aggregate. How a safety report works is [open question 23](../OPEN_QUESTIONS.md).

The dashboard follows [Privacy](PRIVACY.md). It shows aggregates. It has no live network map. It does not show an individual location trail. It does not show one rider's path or one driver's path. An area on the dashboard is a bucket of many trips, not a street-by-street history. How those areas are drawn is open.

A driver hears that riders are looking through offline standby. See [Driver flow](DRIVER_FLOW.md). A reliability badge a rider can see, and drivers having a say in operator settings, are not part of this design. They are parked. See [open questions](../OPEN_QUESTIONS.md).

This is not legal advice.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the dashboard sits with the operator's tools
- [Vision](../VISION.md) — price and supply as the feedback channel
- [Privacy](PRIVACY.md) — no location trail
- [Pricing](PRICING.md) — driver rates, floors, fees, and pass-throughs
- [Reviews](REVIEWS.md) — ratings, which stay secondary here
- [Open questions](../OPEN_QUESTIONS.md) — safety reports, and the ideas parked for later
- [Decisions](../DECISIONS.md)
