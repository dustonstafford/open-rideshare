# Return hold

When a trip has a return charge, that charge is held as pending. It is not charged and then refunded. The rider's money for the return stays pending until the driver earns it, or until the unearned part is released.

If the dropoff is inside the driver's zone, there is no return charge and no hold. How the quote is built is in [Pricing](PRICING.md). How the money moves is still [open question 4](../OPEN_QUESTIONS.md). This note settles what is earned.

The two part charges are the amounts locked in the quote. Partial pay scales those amounts. It does not build a new fare from the miles actually driven.

## How long the hold lasts

The length is automatic. It is the estimated drive time from the dropoff back to the nearest edge of the driver's zone, plus a traffic cushion.

The estimated drive time is the [routing](ROUTING.md) engine's duration for that route. The cushion lengthens the hold. It is not added to the quoted minutes, and it is not a charge.

The cushion is a market-tuning setting. Its length is not set, and the bounds around it are not set. See [Operator settings](../OPERATOR_SETTINGS.md).

## Earning the return

The driver earns the full return charge by reaching the zone within the hold.

If the driver does not reach the zone in time, the driver is paid only for progress. The part that is not earned is released to the rider.

The per-mile part and the per-minute part are measured separately.

- The per-mile part uses miles closer to the zone.
- The per-minute part uses estimated drive time saved.

## Progress

Progress uses the closest point the driver reached during the hold. That point is the one where the route distance still left to the nearest edge was smallest.

Driving closer, and then away, does not erase that progress. A stop on the way, such as for gas, does not wipe out a closer point the driver already reached.

For the mile part:

p = (starting distance - distance left) / starting distance

Starting distance is the route distance from the dropoff to the nearest edge. That is the same distance the return charge used. Distance left is the route distance from the closest point to the nearest edge.

p is clamped to the range 0 to 1. If the driver never gets closer than the dropoff, p is 0. Driving in circles, or driving away, earns nothing. If the driver reaches the zone, distance left is 0 and p is 1.

For the minute part, estimated drive time replaces distance in that formula. Starting time is the estimated drive from the dropoff to the nearest edge. Time left is the estimated drive from the closest point to the nearest edge. p is (starting time - time left) / starting time, clamped to the range 0 to 1.

Both distances and both times are route measurements to the nearest edge of the zone, from the routing engine. They are not straight lines, and they are not measured to the center of the zone.

## Partial pay

Each part pays:

part charge × p^k

k is greater than 1. The final stretch counts the most. Being closer to the zone is what makes another booking much more likely, so the last of the drive is worth more than the first.

The default k is 2. Halfway back, p is 0.5, and 0.5 to the power 2 is 0.25, so the driver earns 25% of that part's charge.

The operator may set k only from 1.25 to 4. See [Operator settings](../OPERATOR_SETTINGS.md). Later this is meant to be tuned from the network's own data. That design is in progress. It is [open question 15](../OPEN_QUESTIONS.md).

The share of a part's charge:

| Way back | k = 1.5 | k = 2 | k = 3 |
| --- | --- | --- | --- |
| 25% | 12.5% | 6.25% | 1.6% |
| 50% | 35.4% | 25% | 12.5% |
| 75% | 65.0% | 56.25% | 42.2% |
| 90% | 85.4% | 81% | 72.9% |

The k = 2 column is exact. Other cells are rounded to the nearest tenth of a percent.

The driver is paid the two parts added together. Whatever share of a part is not earned is released to the rider.

A new booking during the return can end the hold at the booking point. For that booking, the booking point counts as the closest point. See [Ride chaining](RIDE_CHAINING.md).

## Going offline

Only a manual go-offline tap during the hold forfeits the return charge. The tap shows a warning with the amount at stake. The driver does not earn the return charge, and the pending amount is released to the rider.

A lost signal does not forfeit the charge. A dead zone does not forfeit it. The phone records location on the device and syncs later. Progress is taken from that record, including points saved while the phone had no signal.

## See also

- [Pricing](PRICING.md) — when a return charge exists, and the two part charges
- [Ride chaining](RIDE_CHAINING.md) — a next booking drops the hold, or ends it at the booking point
- [Driver flow](DRIVER_FLOW.md) — the go-offline control, and the 30-second delay
- [Routing](ROUTING.md) — the route to the nearest edge
- [Operator settings](../OPERATOR_SETTINGS.md) — k, and the traffic cushion
- [Open questions](../OPEN_QUESTIONS.md) — payments, and auto-tuning
- [Decisions](../DECISIONS.md)
