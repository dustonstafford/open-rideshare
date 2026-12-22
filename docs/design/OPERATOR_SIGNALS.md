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

Ratings, written reports, and comments still exist. They are not the main way the operator hears from riders and drivers. A safety report is always handled directly. It is not left inside an aggregate.

The network default for a safety report is flag for operator review. The account stays active. The driver can keep going online while the operator reviews the report. The person who was reported can appeal, and the operator reviews that appeal.

If the operator applied the California preset, a zero-tolerance complaint is the exception. That complaint is a report that the driver was under the influence of drugs or alcohol during the ride. When it is filed, the preset suspends the driver before the investigation. The driver cannot go online while that suspension lasts. [Decision 13-09-045](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M077/K192/77192335.PDF), Safety Requirement D, part 3, and [General Order 157-E, part 11.04](https://docs.cpuc.ca.gov/PublishedDocs/SupDoc/I2112001/6012/508069584.pdf), say the company shall promptly suspend the driver for further investigation. The preset treats that as suspension at the moment the complaint is filed. Other safety reports on that network still use the default. A location does not apply the preset. This is not legal advice.

During a trip, the rider has an emergency button. It calls 911. It also shares the live trip with a contact the rider chose: the live location, the pickup and drop-off, and the driver and vehicle already on that trip. The share lasts while the emergency is open. If the rider has not chosen a contact, the button still calls 911. See [Rider flow](RIDER_FLOW.md) and [Privacy](PRIVACY.md).

The dashboard follows [Privacy](PRIVACY.md). Most pages show aggregates. The coverage page shows the current position of each online car, human and self-driving, with that car's status, the live demand zones, the supply-demand balance, and any active positioning recommendations. It keeps the latest point only. It does not keep a location trail. It does not show one rider's path or one driver's path. An area on the other dashboard pages is a bucket of many trips, not a street-by-street history. How those areas are drawn is open.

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
