# Return hold

When a trip has a return charge, that charge is held as pending. It is not charged and then refunded. The rider's money for the return stays pending until the driver earns it, or until the unearned part is released.

If the extra distance is zero, there is no return charge and no hold. How the quote is built is in [Pricing](PRICING.md). Each ride's driver or fleet payout is released 3 days after the ride, unless the operator sets another hold. That is [question 4](../OPEN_QUESTIONS.md). This note settles the hold, the mile progress, k, the weight of the two parts, and the time reading. The return time part is charged, for the extra time only. That is [question 16](../OPEN_QUESTIONS.md). The pickup drive is already charged per minute.

The return is charged per mile and per minute, for the extra distance and the extra time only. See [question 16](../OPEN_QUESTIONS.md). The minute side below measures that time part.

If the return has a mile part and a time part, those amounts lock in the quote. Partial pay scales them. It does not build a new fare from the miles actually driven.

## Booking distance

At booking, record the driver's route distance to the nearest edge of the zone. That is the booking distance. A driver inside the zone has a booking distance of 0.

At the dropoff, measure the route distance to the nearest edge again. The return distance is that dropoff distance minus the booking distance. It is never below zero. The quote holds that extra distance, not the whole drive to the zone. See [Pricing](PRICING.md).

The driver earns the return by getting back to the booking distance. That is a point whose route distance to the nearest edge is the booking distance. The driver does not have to reach the zone when the booking distance is above zero. When the booking distance is 0, getting back to it is reaching the zone.

Heading home uses the saved home address instead of the zone edge. The booking distance and the dropoff distance are both measured to home. The driver earns the return by getting back to that booking distance from home, not all the way home. See [Driver flow](DRIVER_FLOW.md).

## How long the hold lasts

The length is automatic. It is the predicted drive time for the extra distance, from the dropoff back to the booking distance, plus a traffic cushion.

The predicted drive time is the [routing](ROUTING.md) engine's duration for that extra drive. It is not the full drive to the zone, unless the booking distance is 0. The cushion is a percentage of that predicted time. The percentage is not set. The cushion sets the deadline only. It does not change the amount held, and it is not added to the quoted minutes. The amount held is the driver's rates times that extra return.

The cushion is a market-tuning setting. Auto-tuning picks the smallest percentage that does not make out-of-zone dropoffs get canceled more often than other rides. The hard limits are not set. See [Operator settings](../OPERATOR_SETTINGS.md) and [Auto-tuning](AUTO_TUNING.md).

## Earning the return

The driver earns the full return charge by getting back to the booking distance within the hold.

If the driver does not get back to the booking distance in time, the driver is paid only for progress. The part that is not earned is released to the rider.

The mile part and the time part are measured separately.

- The mile part uses miles closer to the booking distance.
- The time part, if it is charged, uses predicted remaining drive time from the routing engine, for the extra distance only.

## Progress

Progress uses the closest point the driver reached during the hold. That point is the one where the route distance still left to the target was smallest. The target is the nearest edge of the zone, or home when heading home is on.

Driving closer, and then away, does not erase that progress. A stop on the way, such as for gas, does not wipe out a closer point the driver already reached.

For the mile part:

p = (return distance - distance left) / return distance

Return distance here is the extra distance, the same distance the return charge used. Distance left is the route distance from the closest point to the target, minus the booking distance recorded at booking, and never below zero.

p is clamped to the range 0 to 1. If the driver never gets closer than the dropoff, p is 0. Driving in circles, or driving away, earns nothing. When distance left is 0, the driver is back at the booking distance and p is 1.

Those route distances come from the routing engine. They are not a straight line. Toward the zone, the route is to the nearest edge, not the center.

## Time progress

The return time part is charged. That is [question 16](../OPEN_QUESTIONS.md). Time progress is predicted remaining drive time from the routing engine. It is the prediction at the closest point, compared with the prediction at the dropoff. It is not the minutes the driver has spent.

Starting time is the engine's predicted drive for the extra distance, from the dropoff back to the booking distance. Time left is the predicted drive from the closest point back to the booking distance. The closest point is the same point the mile part uses.

p = (starting time - time left) / starting time

p is clamped to the range 0 to 1.

Driving slowly does not earn more. Minutes on the clock do not raise this part. Only a closer point, with a shorter predicted drive still left, does.

## Partial pay

Each part pays:

part charge × p^k

k is greater than 1. The final stretch counts the most. Getting back to the booking distance is full pay. The last of that extra drive is worth more than the first. When the booking distance is 0, that drive is the drive to the zone.

The default k is 2. Halfway back, p is 0.5, and 0.5 to the power 2 is 0.25, so the driver earns 25% of that part's charge.

The operator may set k only from 1.25 to 4. See [Operator settings](../OPERATOR_SETTINGS.md). Auto-tuning moves k inside that range to match how bookings rise as a driver gets closer to their zone. See [Auto-tuning](AUTO_TUNING.md). What is still open is [open question 15](../OPEN_QUESTIONS.md).

The share of a part's charge:

| Way back | k = 1.5 | k = 2 | k = 3 |
| --- | --- | --- | --- |
| 25% | 12.5% | 6.25% | 1.6% |
| 50% | 35.4% | 25% | 12.5% |
| 75% | 65.0% | 56.25% | 42.2% |
| 90% | 85.4% | 81% | 72.9% |

The k = 2 column is exact. Other cells are rounded to the nearest tenth of a percent.

The table is the share of one part. It does not set how the mile part and the time part are weighted against each other.

## Weight of the two parts

When the return has both a distance part and a time part, the parts are weighted by the driver's own per-mile rate and per-minute rate, in proportion to the dollars each part comes to. It is not a fixed half and half. This is the rule for now. It is to be revisited when how drivers set those rates is designed. See [Open questions](../OPEN_QUESTIONS.md).

Example, not a rate the project ships: 6 miles at $0.50 a mile is $3.00, and 12 minutes at $0.10 a minute is $1.20. Together that is $4.20. The distance part is about 71%. The time part is about 29%.

Each part pays its own charge times p to the power k, and the two payments are added. The part charges are those dollar amounts, so the larger part counts for more.

Whatever share is not earned is released to the rider.

The booking view does not show that split. The price there is the total fare, which includes the full hold, and that total is the maximum that can be charged. After the ride, the receipt shows the released part as a discount the rider received. The return charge that was earned is a driver line on that receipt. The receipt lines add up to the amount charged, to the cent. See [Rider flow](RIDER_FLOW.md).

A new booking during the return can end the hold at the booking point. For that booking, the booking point counts as the closest point. See [Ride chaining](RIDE_CHAINING.md).

## Going offline

Only a manual go-offline tap during the hold forfeits the return charge. The tap shows a warning with the amount at stake. The driver does not earn the return charge, and the pending amount is released to the rider.

A lost signal does not forfeit the charge. A dead zone does not forfeit it. While the driver app is open, fixes already recorded sync when the server can be reached. Progress is taken from those fixes.

The driver app is a web page. While it is backgrounded, GPS stops, so the phone does not add fixes during that gap. A route-filled gap does not count as a closer point. See [Routing](ROUTING.md).

## See also

- [Pricing](PRICING.md) — when a return charge exists, and the open charge basis
- [Ride chaining](RIDE_CHAINING.md) — a next booking drops the hold, or ends it at the booking point
- [Driver flow](DRIVER_FLOW.md) — the go-offline control, and the 30-second delay
- [Routing](ROUTING.md) — the route for the extra distance, and GPS gaps while the app is backgrounded
- [Operator settings](../OPERATOR_SETTINGS.md) — k, and the traffic cushion
- [Open questions](../OPEN_QUESTIONS.md) — payments, whether a time part is charged, the later revisit of this weighting, and auto-tuning
- [Rider flow](RIDER_FLOW.md) — a planned Best Match rank by the expected release of this hold
- [Decisions](../DECISIONS.md)
