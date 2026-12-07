# Cancellation

This rule is final for now.

If the rider cancels after they are already in the car, the rider is still charged the fare. If the rider cancels before that, the rider is not charged the fare. Either way, the rider receives an automatic 1-star review. The review states that the rider cancelled, and it is clearly marked as automatic. There is no other penalty. That review is an operator setting and defaults to on. Riders have ratings. See [Reviews](REVIEWS.md).

If the driver cancels outside the auto-accept grace window, the driver is not paid, and no charge goes through. The driver also receives an automatic 1-star review. The review states the reason: driver cancelled after grace window. It is clearly marked as automatic. That review is an operator setting and defaults to on. See [Driver flow](DRIVER_FLOW.md) and [Reviews](REVIEWS.md).

Inside the window, there is no money penalty and no star penalty. That includes no automatic review, and the rider cannot leave a rating for that decline. Declining stays free. See [Driver flow](DRIVER_FLOW.md).

Outside the grace window, and on a no-show, the affected person can also leave a star rating and a reason. How that review counts is in [Reviews](REVIEWS.md).

Whether a rider has a cancel grace window is open. That is [open question 11](../OPEN_QUESTIONS.md).

## Cancel together

Either person can propose canceling together, before pickup or during the ride. It happens only when the other person accepts. Until then, the ride is unchanged.

A mutual cancel leaves no review, automatic or from a person.

Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates. There is no return charge.

Afterward, either person can report that the mutual cancel was pressured. That report is not a review. A safety problem in the middle of a ride uses a safety report, not a rating. How those reports work is [open question 23](../OPEN_QUESTIONS.md).

## Driver no-show

A driver no-show is not a cancel. The rider pays nothing. The driver is not paid. The rider gets a one-tap rebook with the next best driver.

The driver receives an automatic 1-star review. The reason is: didn't come to pickup. It is clearly marked as automatic. That review is an operator setting and defaults to on. The driver is put offline immediately. There is no lockout. See [Driver flow](DRIVER_FLOW.md).

## Rider no-show

A rider no-show is an exception to the cancel rule above. A rider who cancels is charged the fare only when they are already in the car. A no-show is different. The rider pays the driver's real cost of driving to the pickup. It is not a penalty.

The driver sees the rider's pickup pin and the rider's live location, and chooses which one to drive to. The driver can tap Arrived only when GPS shows them at that point. That starts a free wait and pings the rider. The default wait is 5 minutes. The operator sets it. See [Operator settings](../OPERATOR_SETTINGS.md).

During the wait, the driver stays GPS-tracked and must stay at that pickup. If the driver leaves the pickup area before the wait ends, the driver loses the right to mark a no-show, and the rider pays nothing.

After the wait, if the driver has stayed, the driver can mark a no-show.

The rider pays only the driver's empty drive to the pickup. The charge is the driver's per-mile rate times the miles of that drive, plus the driver's per-minute rate times the predicted minutes. There is no wait-time charge and no fee. The trip fare is not charged. The free wait counts as Proposition 22 engaged time. How that time is paid is [open question 25](../OPEN_QUESTIONS.md).

The rider receives an automatic 1-star review. The reason is: wasn't at pickup. It is clearly marked as automatic. That review is an operator setting and defaults to on.

How a dispute is handled, for example when GPS drifts or the pin is wrong, is [open question 21](../OPEN_QUESTIONS.md). What to do when a rider moves far from the pin is [open question 22](../OPEN_QUESTIONS.md).

Everything else is handled by ratings and by a "you get what you pay for" mindset. See [Reviews](REVIEWS.md).

This is not legal advice.

## Deferred

The fare and the automatic review above already cover a rider who cancels, including before the rider is in the car. A rider no-show is decided above. A mutual cancel is decided above. Neither is one of these waiting cases. A safety report for a mid-ride cancel is [open question 23](../OPEN_QUESTIONS.md). It is not a rating, and it is not the deferred abandon case. These cases still wait until later layers of the product are built.

- A rider cancels before pickup, after the driver has already driven toward them. The rider is not charged the fare, and the automatic review above still applies. The rest of this case waits.
- A driver abandons a rider mid-ride.

## See also

- [Driver flow](DRIVER_FLOW.md) — the grace window before this rule applies to a driver cancel
- [Pricing](PRICING.md) — the fare a rider cancellation still charges once the rider is in the car
- [Reviews](REVIEWS.md) — ratings after a cancel or a no-show, and when the stars count
- [Operator settings](../OPERATOR_SETTINGS.md) — the free wait before a rider no-show
- [Privacy](PRIVACY.md) — live location until pickup
- [Regional rules](REGIONAL_RULES.md)
- [Decisions](../DECISIONS.md)
