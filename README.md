# Open Rideshare

Open Rideshare (working name) is free software for running a local rideshare service. It connects riders with drivers and, later, autonomous vehicles. Operator fees should cover costs. The operator chooses any combination of a per-mile fee, a per-minute fee, a flat per-ride fee, and a percentage of the fare. Each fee is charged to the rider. Anyone can deploy it and operate a service where they live.

## Mission

Make rideshare as cheap as possible for riders. Riders still pay for the trip. Operator fees should cover costs: insurance, payment processing, servers, support, and state fees, at least breaking even. The operator chooses any combination of a per-mile fee, a per-minute fee, a flat per-ride fee, and a percentage of the fare. Those fees are charged to the rider, on their own lines.

## How it is meant to be used

This is free software anyone can deploy to run a local rideshare service. There is no license fee. People and businesses with the capital to do so run the service in their own community. They take on permits, insurance, and the other costs of carrying passengers. The project publishes the software. Local operators carry the passengers. Competition among those services is how prices stay low.

Operators are responsible for following the law where they operate. In California, for example, a rideshare operator needs a permit from the California Public Utilities Commission (CPUC) and commercial insurance. The software should make those requirements easier to meet.

This is not legal advice.

## Status

Early planning. Contributions are welcome. This repository has no application code yet. The [open questions](docs/OPEN_QUESTIONS.md) are a good place to start.

## License

[Apache License 2.0](LICENSE).

## Docs

- [Vision](docs/VISION.md) — founding goal, design principles, and the long-term picture
- [Decisions](docs/DECISIONS.md) — choices already made, and why
- [Open questions](docs/OPEN_QUESTIONS.md) — what is still unresolved
- [Pricing](docs/design/PRICING.md) — per-mile and per-minute rates, an upfront quote, and empty drives
- [Return hold](docs/design/RETURN_HOLD.md) — the pending return charge and partial pay
- [Ride chaining](docs/design/RIDE_CHAINING.md) — an opt-in next pickup near the dropoff
- [Regional rules](docs/design/REGIONAL_RULES.md) — local law as settings an operator fills in
- [Operator settings](docs/OPERATOR_SETTINGS.md) — legal and local rules, personal choices, market tuning, and core rules
- [Auto-tuning](docs/design/AUTO_TUNING.md) — one goal per market-tuning setting, from real paid trips
- [Rider flow](docs/design/RIDER_FLOW.md) — Best Match, the driver list, and what each listing shows
- [Driver flow](docs/design/DRIVER_FLOW.md) — going online, auto-accept, the grace window, and price changes
- [Reviews](docs/design/REVIEWS.md) — who can rate a driver
- [Cancellation](docs/design/CANCELLATION.md) — who is charged when a trip is cancelled
- [Routing](docs/design/ROUTING.md) — open routing engines, traffic data, and driver navigation
- [Privacy](docs/design/PRIVACY.md) — live location is shared only from booking until pickup
