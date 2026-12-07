# Driver flow

A driver taps to go online. Online means the driver is ready to take a ride now. Once the driver is online, rides auto-accept.

A driver who has turned on ride chaining can also be booked during a trip, for a next pickup near the coming dropoff. See [Ride chaining](RIDE_CHAINING.md).

## Driver checks

License, insurance, background check, vehicle checks, and the other driver checks are built into the software. Each one is optional. The local operator switches each one on or off, because requirements differ by place.

Whether each switch starts on or off is still open. See [Operator settings](../OPERATOR_SETTINGS.md) and [open question 10](../OPEN_QUESTIONS.md).

## Minimum rating

The driver sets a minimum rating they will accept in a rider. The driver also has an accept-new-riders toggle, separate from that minimum. It defaults to on. A rider who is still new bypasses the star minimum. Auto-accept gives the driver that rider only when the toggle is on. A rider who is no longer new is included only when the rider meets the driver's minimum and the driver meets the rider's minimum. The driver does not browse rider ratings. See [Reviews](REVIEWS.md) and [Rider flow](RIDER_FLOW.md).

No default minimum is given. The minimum is the driver's own setting. A user counts as new until they reach a number of reviews. That number is a market-tuning setting. The number and its bounds are not set. See [open question 12](../OPEN_QUESTIONS.md).

## Grace window

Auto-accept has a decline grace window. The default length is 45 seconds. The length is a market-tuning setting. The operator may change it only inside tight bounds around 45 seconds. The bounds are not set. See [Operator settings](../OPERATOR_SETTINGS.md).

A driver can cancel a ride after being booked. Inside the grace window, the default is no penalty and no ratings hit. That includes no automatic review. The operator can add a penalty.

Outside the grace window, the [cancellation](CANCELLATION.md) rule applies. If the driver cancels, the driver is not paid, and no charge goes through. The driver also receives an automatic 1-star review. The review states the reason: driver cancelled after grace window. It is clearly marked as automatic. That review defaults to on. The operator can turn it off. See [Reviews](REVIEWS.md) and [Operator settings](../OPERATOR_SETTINGS.md).

## Price

A driver can change their price at any time. Changing the price means the driver changes their own rates. The platform does not add surge. See [Pricing](PRICING.md). A booked ride keeps the price the rider saw. That price stays locked. A chained next ride can take a return charge off that locked total, or cut the return to progress already made. See [Ride chaining](RIDE_CHAINING.md).

A price change takes effect after 30 seconds. Going offline takes effect after the same delay. The rider list auto-refreshes every 30 seconds or less, and the delay matches that refresh. See [Rider flow](RIDER_FLOW.md).

At the moment the rider taps, the app re-checks the driver's current price. If it changed, the rider sees the new price before confirming, and the price locks on confirm. The re-check is a safety net for network lag.

## Quick offline and hybrid mode

The driver has a quick-offline toggle. Going offline takes effect after the 30-second delay above.

In hybrid mode, the driver finishes the current ride and is hidden from new riders while editing their price.

Tapping offline during a return hold shows a warning with the return amount at stake. That manual tap forfeits the return charge. A lost signal does not. See [Return hold](RETURN_HOLD.md).

## Dropoff zone

The driver sets a dropoff/idle geofence. A return empty drive is measured to the nearest edge of that zone. The zone is the driver's setting. See [Pricing](PRICING.md).

## Deferred

Service areas and a maximum pickup distance are still not specified. They wait. They are not open questions.

- Service areas
- A maximum pickup distance

## See also

- [Rider flow](RIDER_FLOW.md) — the list refresh, and the tap that re-checks the price
- [Pricing](PRICING.md) — how a driver sets a fare
- [Cancellation](CANCELLATION.md) — who is paid when a driver cancels outside the grace window, and the automatic review
- [Reviews](REVIEWS.md) — rider ratings, the minimum each side sets, and the automatic 1-star review
- [Return hold](RETURN_HOLD.md) — going offline during a return, and what that forfeits
- [Ride chaining](RIDE_CHAINING.md) — a next booking while the driver is on a trip
- [Operator settings](../OPERATOR_SETTINGS.md) — the check switches, the grace window, and the cancel penalties
- [Decisions](../DECISIONS.md)
