# Rider flow

A rider has two ways to pick a driver.

**Best Match** is one tap when the price on screen is still current. It balances the fare and the wait, and it shows both: the fare, and the time until pickup.

A later Best Match is planned. It is not this rule yet. It ranks the ride options by the estimated cost after the return hold settles. See [Return hold](RETURN_HOLD.md). For each option, estimate the expected portion of the return hold that will be released. One example is the likelihood and timing of the driver getting a next ride near the drop-off, from historical or aggregate demand. Rank by the upfront total minus that expected release. The price on the list stays the upfront total. That total is the maximum that can be charged. There is no surprise charge. Best Match changes the order and the selection only. The rider view stays the list and each option's price. Whether a small hint such as "likely lower" fits that minimal view is open. What data the estimate uses, and whether this Best Match is the default way a rider picks, are open. See [open questions 30 and 31](../OPEN_QUESTIONS.md).

**The list** is the other way. The rider's saved preferences are already applied. The rider can change the sort and the filter. The list auto-refreshes every 30 seconds or less.

Tapping a driver, in Best Match or in the list, re-checks that driver's current price. If the price changed, the rider sees the new price before confirming, and the price locks on confirm. If the price did not change, the tap books the fare the rider was shown. See [Driver flow](DRIVER_FLOW.md) and [Pricing](PRICING.md).

## What each listing shows

The rider's main ride view is minimalist. This is a core rule. It shows the list of planned ride options and each option's total cost. It does not show the driver's charge and the operator's charge as separate lines. There is no setting to show that split.

Every driver in the list, and the Best Match result, shows:

- the driver's rating
- written reviews
- the car's make and model
- the total cost
- the estimated pickup time
- the estimated dropoff time

The total is the only price on that view. Whether a California rule requires more fare disclosure, or a receipt, is open. If it does, that disclosure is a minimal receipt after the ride, not on this view. See [open question 29](../OPEN_QUESTIONS.md).

Pickup time and dropoff time come from the [routing](ROUTING.md) estimate.

## Pickup area

An operator may draw a pickup area. It is optional. When it is set, the booking map shows the area, and a ride can be picked up only inside it. See [Operator settings](../OPERATOR_SETTINGS.md).

The map shows this line:

> Pickups must be inside the highlighted area. Drop-offs can be anywhere.

If the rider's pickup pin is outside the area, the app does not offer a ride. It shows:

> This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be anywhere.

There is no operator drop-off area. The drop-off pin is not checked against an area. Drop-offs can be anywhere.

A driver's dropoff zone is a different setting. It is not drawn as a limit on the rider's drop-off. It only affects the return charge. See [Pricing](PRICING.md).

When the operator has not drawn a pickup area, pickups can be anywhere. The map does not show an area. Drop-offs can still be anywhere.

The fare is the upfront quote. It locks on booking. See [Pricing](PRICING.md).

If the driver has turned on ride chaining and is still finishing another trip, the pickup time includes the time left on that trip. See [Ride chaining](RIDE_CHAINING.md).

## Sort and filter

The rider can sort in either of these ways:

- cheapest fare, among drivers whose wait is within the maximum wait the rider will accept
- shortest wait
- earliest dropoff

The rider sets a minimum rating they will accept in a driver, such as 4 stars and up. The rider also has an accept-new-drivers toggle, separate from that minimum. It defaults to on. A driver who is still new bypasses the star minimum and is shown only when that toggle is on. A driver who is no longer new is included only when that driver meets the rider's minimum and the rider meets the driver's minimum. A rider who is still new sees a driver only when that driver accepts new riders. No default minimum is given. See [Reviews](REVIEWS.md).

There is no acceptance-rate filter. An acceptance rate is not shown. See [Driver flow](DRIVER_FLOW.md).

There is no luxury class. The listing states the make and model. The software does not check that the car is the one stated. A driver who misrepresents it gets bad reviews. See [Reviews](REVIEWS.md).

## Live location

From booking until pickup, the rider sees the driver's live location, and the driver sees the rider's live location. Sharing stops the moment the ride starts. Sharing also stops the moment the ride is canceled. Live location is the most sensitive data this software handles. It must be minimized. See [Privacy](PRIVACY.md).

The driver sees the rider's pickup pin and the rider's live location, and chooses which one to drive to. See [Driver flow](DRIVER_FLOW.md).

## When the driver does not come

If the booked driver has not started toward the pickup, the rider pays nothing. The rider gets a one-tap rebook with the next best driver. The driver is not paid. See [Driver flow](DRIVER_FLOW.md) and [Cancellation](CANCELLATION.md).

## When the rider is not at the pickup

The driver can tap Arrived only when GPS shows them at the point they chose, the pin or the rider's live location. That starts a free wait. The default is 5 minutes. The rider is pinged. During the wait, the driver must stay at that pickup. If the driver leaves the pickup area before the wait ends, the driver cannot mark a no-show, and the rider pays nothing. If the driver stays, then after the wait the driver can mark a no-show. The rider pays only the empty drive to the pickup: the driver's per-mile rate times the miles, plus the driver's per-minute rate times the predicted minutes. There is no wait-time charge and no fee. How the free wait is paid under Proposition 22 is [open question 25](../OPEN_QUESTIONS.md). The rider receives an automatic 1-star review. The reason is: wasn't at pickup. See [Cancellation](CANCELLATION.md).

## Cancel together

Either person can propose canceling together, before pickup or during the ride. It happens only when the other person accepts. There is no review. Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates, and there is no return charge. See [Cancellation](CANCELLATION.md).

After a cancel outside the grace window, or a no-show, the affected person can leave a star rating and a reason. A decline inside the grace window has no rating. See [Reviews](REVIEWS.md).

## License plate

The listing shows the license plate. That is a safety suggestion so the rider gets in the right car. It is not a check that the plate is real, and it is not a verification of the make or model.

## See also

- [Driver flow](DRIVER_FLOW.md) — the list refresh, the price check when the rider taps, and a driver who does not come
- [Privacy](PRIVACY.md) — live location until pickup
- [Cancellation](CANCELLATION.md) — a rider no-show, and what that charges
- [Pricing](PRICING.md) — the upfront quote, and a driver's dropoff zone
- [Operator settings](../OPERATOR_SETTINGS.md) — the optional pickup area
- [Ride chaining](RIDE_CHAINING.md) — pickup time while the driver finishes another trip
- [Reviews](REVIEWS.md) — a rating after a cancel or a no-show
- [Routing](ROUTING.md)
- [Decisions](../DECISIONS.md)
