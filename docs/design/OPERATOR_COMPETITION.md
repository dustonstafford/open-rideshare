# Operator competition

Riders compare operators. Drivers see each operator's take rate. Each operator still runs its own server. There is no shared dispatch and no peer-to-peer network. This note is the 2026-12-28 decision. It is not legal advice.

The earlier choice that rejected a directory and a quote protocol is superseded. See [Decisions](../DECISIONS.md#operator-competition).

## Public protocol

The protocol lives in [`packages/operator-protocol`](../../packages/operator-protocol/README.md). Version 1 routes:

- `GET /v1/public/operator` and `GET /.well-known/open-rideshare-operator` — signed discovery document
- `GET /v1/public/directory` — this operator and peer links
- `GET /v1/public/quote` — signed quote

A discovery document names the operator, region, service-area bounds, quote URL, app URL, handoff URL, Ed25519 public key, fee schedule, rating, and a directory fee of 0.

A quote request may include version, pickup, dropoff, region, seats, and a wheelchair flag. Coordinates are rounded to 3 decimal places, about 110 meters. A rider id, name, email, phone, account, payment token, or exact address is refused. The exact pin is sent only after the rider picks an operator.

A quote response includes `priceCents`, `etaMinutes`, `operatorFeeCents`, `driverShareCents`, `operatorFeeBps`, and `driverShareBps`. The cents add up. The response is signed. The rider app checks the signature against the discovery public key.

Anonymous traffic is rate-limited. A pickup outside the operator's bounds is refused.

## Rider compare

After the pickup and drop-off are set, the rider can open Compare operators. The view asks the home operator and other discovered operators in range. Each row shows price, ETA, operator fee percent, driver share percent, and rating. Labels mark Home and Other operator. The lowest-price quote is always badged Cheapest. The shortest ETA is always badged Fastest. The Best Match quote is always badged Best Match. The rider can sort by Best Match, Cheapest, or Fastest. The default is Best Match.

Best Match values rider time with constants that no operator can change:

- One minute of ETA costs 25 cents.
- Only the first 15 minutes of ETA count. A longer wait adds no more time cost.
- The score is `priceCents + min(etaMinutes, 15) * 25`. A lower score is better.
- Quotes whose scores are within 3% of the best score are a near-tie. The near-tie goes to the lower operator fee in cents.
- Rating is only a later tie-break. Home status, operator name, and any other operator setting do not change the order.

A shorter ETA wins Best Match only when the minutes saved are worth at least the extra fare at 25 cents a minute, and only inside the 15-minute cap. A high operator fee cannot buy the top place with a short ETA when the fare gap is larger than that time value.

Picking the home operator continues in this app. Picking another operator opens a handoff screen, then that operator's app with `handoff=1`, the quote id, and the coarse trip. The rider's name, phone, and account are not on that URL.

## Driver multi-homing

A driver may be online with several operators. The earnings view shows each operator's take rate, earnings, and ride count, and names the lowest take rate. Accepting a ride holds the same assignment lock fleets use. Offers on the other operators are withdrawn until the trip ends. A fleet car booked on one operator stays unavailable everywhere else, as already decided.

Period 1 coverage while a driver waits on several operators stays [question 81](../OPEN_QUESTIONS.md#81-whose-period-1-coverage-applies-when-a-driver-is-online-for-several-operators-at-once).

## Fee transparency

Every quote and every receipt shows the operator fee and the driver share. The quoted total includes the operator line. Operator config publishes the fee schedule. The public quote repeats it. There is no hidden fee and no directory fee.

The 3-day payout hold, the wage floor, and advisory-only positioning with zero penalties stay as already decided.

## Data

Each operator database stores a public profile, a public fee disclosure, peer discovery links, the driver's own presence, and a busy lock keyed by identity. Anon may read the public profile, the fee disclosure, and the directory view. A driver may read and write only their own presence and lock. Quote requests are not stored.

## See also

- [More than one operator](MULTI_OPERATOR.md)
- [Pricing](PRICING.md)
- [Privacy](PRIVACY.md)
- [Backend](../BACKEND.md)
