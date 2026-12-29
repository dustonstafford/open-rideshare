# Open Rideshare

Open Rideshare (working name) is free software for running a local rideshare service. It connects riders with drivers and, later, autonomous vehicles. There is no redistribution of costs. Each driver's own cost is passed through to that driver at cost. An optional operator margin defaults to 0% and cannot exceed 5% of the fare. Anyone can deploy it and operate a service where they live.

## Mission

Make rideshare as cheap as possible for riders. The aim is as close to 0% of ride revenue as possible. Cost-recovery fees stay. An optional operator margin defaults to 0% and cannot exceed 5% of the fare before the margin. Riders still pay for the trip. There is no redistribution of costs. The operator passes each driver's own cost through to that driver at cost: insurance for that driver's coverage gaps, and that driver's share of shared costs such as servers. Drivers do not subsidize each other. On the driver and operator side, the driver's charge and the operator's charge are separate lines. The booking view shows each option's total fare, the car, and the time timeline. Every quote and receipt shows the operator fee and the driver share. The receipt after the ride shows where the charge went. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. Operator costs are collected on fare lines by usage.

## How it is meant to be used

This is free software anyone can deploy to run a local rideshare service. There is no license fee. People and businesses with the capital to do so run the service in their own community. They take on permits, insurance, and the other costs of carrying passengers. The project publishes the software. Local operators carry the passengers. Competition among those services is how prices stay low.

Operators are responsible for following the law where they operate. In California, for example, a rideshare operator needs a permit from the California Public Utilities Commission (CPUC) and commercial insurance. The software should make those requirements easier to meet.

This is not legal advice.

## Status

Early planning. Contributions are welcome. The design docs are the source of the product. The `prototype/` folder is a throwaway exploration. It is not the base app, and it does not reflect the current design. The rider and driver app shell is in `apps/web`. The operator dashboard is in `apps/operator`. The pricing and cost library is [`packages/engine`](packages/engine/README.md). The matching library is [`packages/matching`](packages/matching/README.md). Both are standalone TypeScript packages with no UI and no network calls. The public operator directory and quote protocol is [`packages/operator-protocol`](packages/operator-protocol/README.md). The [open questions](docs/OPEN_QUESTIONS.md) are a good place to start.

## First-time setup

`npm run setup` opens a local wizard at `http://127.0.0.1:4179/`. It creates the first operator admin, connects the operator's own Supabase, Stripe, and static host, records map, routing, and address-search choices, writes `apps/web/operator.config.ts`, and can publish the two sites. Secrets stay in the gitignored `.env` file. `npm run setup -- --cli` is the headless path. The steps are in [Setup wizard](docs/SETUP_WIZARD.md).

## Rider app

The installable app for riders and drivers is in `apps/web`. One operator config file supplies the name, logo, colors, map style, and legal links. [Operator app](docs/OPERATOR_APP.md) covers rebranding and deploying the PWA. The web app stays the primary client. One Capacitor wrapper produces the Android and iOS apps from that same build. See [Mobile apps](docs/MOBILE.md). Approved drivers use `/drive`, with its own navigation. Riders apply from Account. Riders can add stops or save a ride that opens a booking only if they tap the reminder.

```bash
cd apps/web
npm install
npm run dev
npm test
npm run build
```

A public preview of this app, with fake trips, is published from `main`: [https://dustonstafford.github.io/open-rideshare/](https://dustonstafford.github.io/open-rideshare/). The throwaway mockup stays at [https://dustonstafford.github.io/open-rideshare/prototype/](https://dustonstafford.github.io/open-rideshare/prototype/).

## Operator dashboard

The desktop dashboard is in `apps/operator`. It is a separate site from the rider app. The default address is `https://ops.<domain>`. It shows aggregate market signals and has no live map. Staff sign in with Supabase Auth, an `operator_admin` or `operator_support` claim, and an authenticator code. `node --experimental-strip-types scripts/deploy-static.ts` builds both apps. The public preview still serves a demo dashboard, with a fake authenticator step, at [https://dustonstafford.github.io/open-rideshare/operator/](https://dustonstafford.github.io/open-rideshare/operator/).

```bash
cd apps/operator
npm install
npm run dev
npm test
npm run build
```

## Pricing engine

```bash
cd packages/engine
npm install
npm test
npm run typecheck
```

## Autonomous fleet gateway

A fleet of self-driving cars can register on an operator's network and take the same kind of trip a human driver takes. The gateway, the reference server, and a five-car simulator are in [`packages/fleet-gateway`](packages/fleet-gateway/README.md). The plain-language note is [Autonomous fleets](docs/AV_FLEETS.md).

```bash
cd packages/fleet-gateway
npm install
npm test
npm run typecheck
npm run simulate
```

## Matching

```bash
cd packages/matching
npm install
npm test
npm run typecheck
```

## Payments

The ledger, the processor-agnostic provider, the Stripe Connect test-mode adapter, and the in-memory fake are in [`packages/payments`](packages/payments/README.md). Tests need no secret and move no real money.

```bash
cd packages/payments
npm install
npm test
npm run typecheck
```

## Operator competition

Each operator publishes a signed discovery document and a signed public quote. The rider app can compare operators in range. Drivers can be online with several operators and see each take rate. See [Operator competition](docs/design/OPERATOR_COMPETITION.md).

```bash
cd packages/operator-protocol
npm install
npm test
npm run typecheck
npm run serve
```

## License

[Apache License 2.0](LICENSE).

## Docs

- [Vision](docs/VISION.md) — founding goal, design principles, and the long-term picture
- [Decisions](docs/DECISIONS.md) — choices already made, and why
- [Open questions](docs/OPEN_QUESTIONS.md) — what is still unresolved
- [Pricing](docs/design/PRICING.md) — per-mile and per-minute rates, an upfront quote, and empty drives
- [Cost engine](docs/design/COST_ENGINE.md) — operator bills become fee lines automatically
- [Return hold](docs/design/RETURN_HOLD.md) — the pending return charge and partial pay
- [Ride chaining](docs/design/RIDE_CHAINING.md) — an opt-in next pickup near the dropoff
- [Regional rules](docs/design/REGIONAL_RULES.md) — local law as settings an operator fills in
- [Extending](docs/EXTENDING.md) — add a region, and the other extension points
- [Insurance](docs/design/INSURANCE.md) — California coverage periods, a recommended fleet arrangement, and cost estimates
- [Accessibility and pets](docs/design/ACCESSIBILITY_AND_PETS.md) — service animals, pets, and wheelchair-accessible vehicles
- [Driver onboarding](docs/design/DRIVER_ONBOARDING.md) — California preset documents, who checks them, and published prices
- [More than one operator](docs/design/MULTI_OPERATOR.md) — separate deployments, a driver online for several operators, and a clean handoff
- [Operator competition](docs/design/OPERATOR_COMPETITION.md) — public directory, signed quotes, Compare operators, and take rates
- [Compliance modules](docs/design/COMPLIANCE_MODULES.md) — wage rules, insurance requirements, and background checks, off until the operator turns them on
- [Autonomous fleets](docs/AV_FLEETS.md) — a robotaxi fleet on the operator's network
- [Operator settings](docs/OPERATOR_SETTINGS.md) — legal and local rules, personal choices, market tuning, and core rules
- [Operator app](docs/OPERATOR_APP.md) — rebrand, deploy the PWA, and wrap it for the stores
- [Mobile apps](docs/MOBILE.md) — Capacitor Android and iOS wrap of the same web build
- [Operator signals](docs/design/OPERATOR_SIGNALS.md) — aggregate price and supply signals for the operator
- [Auto-tuning](docs/design/AUTO_TUNING.md) — one goal per market-tuning setting, from real paid trips
- [Matching](docs/design/MATCHING.md) — the rider list, the grace window, fleets, and engaged time
- [Rider flow](docs/design/RIDER_FLOW.md) — Best Match, the driver list, the offline-driver prompt, and what each listing shows
- [Driver flow](docs/design/DRIVER_FLOW.md) — going online, offline standby, auto-accept, the grace window, and price changes
- [Reviews](docs/design/REVIEWS.md) — who can rate a driver
- [Cancellation](docs/design/CANCELLATION.md) — who is charged when a trip is cancelled, and how an off-app cancel is flagged
- [Routing](docs/design/ROUTING.md) — the operator's Valhalla service, driver speeds, and GPS gaps when a build cannot read a background position
- [Maps](docs/MAPS.md) — map tiles, routing, and address search: the provider ids, costs, and keys
- [Privacy](docs/design/PRIVACY.md) — live location is shared only from booking until pickup
- [Payments](docs/design/PAYMENTS.md) — Stripe Connect by default, and a small provider interface
- [Self-hosting](docs/design/SELF_HOSTING.md) — Supabase, sign-in, and the operator's own app
- [Backend](docs/BACKEND.md) — AuthService, data repositories, and how to swap the Supabase implementation
- [Setup wizard](docs/SETUP_WIZARD.md) — first run, from an empty checkout to a launched site
- [Roadmap](docs/ROADMAP.md) — a one-command operator deploy
- [Driver records](docs/design/DRIVER_DATA.md) — ledger, identity fingerprint, documents, and access
