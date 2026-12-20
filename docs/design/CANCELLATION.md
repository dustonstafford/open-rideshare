# Cancellation

This rule is final for now.

If the rider cancels after they are already in the car, the rider is still charged the fare. If the rider cancels before that, the rider is not charged the fare. Either way, the rider receives an automatic 1-star review. The review states that the rider cancelled, and it is clearly marked as automatic. There is no other penalty. That review is an operator setting and defaults to on. Riders have ratings. See [Reviews](REVIEWS.md).

If the driver cancels outside the auto-accept grace window, the driver is not paid, and no charge goes through. The driver also receives an automatic 1-star review. The review states the reason: driver cancelled after grace window. It is clearly marked as automatic. That review is an operator setting and defaults to on. See [Driver flow](DRIVER_FLOW.md) and [Reviews](REVIEWS.md).

Inside the window, there is no money penalty and no star penalty. That includes no automatic review, and the rider cannot leave a rating for that decline. Declining stays free. See [Driver flow](DRIVER_FLOW.md).

Outside the grace window, and on a no-show, the affected person can also leave a star rating and a reason. How that review counts is in [Reviews](REVIEWS.md).

Riders do not get a free cancel window. That is [question 11](../OPEN_QUESTIONS.md).

## Cancel together

Either person can propose canceling together, before pickup or during the ride. It happens only when the other person accepts. Until then, the ride is unchanged.

A mutual cancel leaves no review, automatic or from a person.

Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates. There is no return charge.

Afterward, either person can report that the mutual cancel was pressured. That report is not a review. It is sent from the post-ride review screen. That is [question 23](../OPEN_QUESTIONS.md). A safety problem in the middle of a ride uses a safety report, not a rating. The default flags the report for the operator and leaves the account active. The California preset suspends the driver when a zero-tolerance complaint is filed. See [Operator signals](OPERATOR_SIGNALS.md).

## Driver no-show

A driver no-show is not a cancel. The rider pays nothing. The driver is not paid. The rider gets a one-tap rebook with the next best driver.

The driver receives an automatic 1-star review. The reason is: didn't come to pickup. It is clearly marked as automatic. That review is an operator setting and defaults to on. The driver is put offline immediately. There is no lockout. See [Driver flow](DRIVER_FLOW.md).

## Rider no-show

A rider no-show is an exception to the cancel rule above. A rider who cancels is charged the fare only when they are already in the car. A no-show is different. The rider pays the driver's real cost of driving to the pickup. It is not a penalty.

The driver sees the rider's pickup pin and the rider's live location, and chooses which one to drive to. The driver can tap Arrived only when GPS shows them at that point. That starts a free wait and pings the rider. The default wait is 5 minutes. The operator sets it. See [Operator settings](../OPERATOR_SETTINGS.md).

During the wait, the driver stays GPS-tracked and must stay at that pickup. If the driver leaves the pickup area before the wait ends, the driver loses the right to mark a no-show, and the rider pays nothing.

After the wait, if the driver has stayed, the driver can mark a no-show.

The rider pays only the driver's empty drive to the pickup. The charge is the driver's per-mile rate times the miles of that drive, plus the driver's per-minute rate times the predicted minutes. There is no wait-time charge and no fee. The trip fare is not charged. The operator's no-show wait has no fee. Pickup wait that was running is not charged. The driver's free grace is decided in [open question 25](../OPEN_QUESTIONS.md). Unpaid grace under a wage floor is [open question 49](../OPEN_QUESTIONS.md).

The rider receives an automatic 1-star review. The reason is: wasn't at pickup. It is clearly marked as automatic. That review is an operator setting and defaults to on.

The operator decides a dispute, using the GPS trail and notes from both sides. That is [question 21](../OPEN_QUESTIONS.md). The driver gets the rider's live location. If the rider is more than 0.25 miles from the pin, the rider is asked to confirm a new pin. That is [question 22](../OPEN_QUESTIONS.md).

Everything else is handled by ratings and by a "you get what you pay for" mindset. See [Reviews](REVIEWS.md).

This is not legal advice.

## Off-app collusion

A rider and a driver can cancel and then take the same trip off the app for a lower cash price. The design discourages that in four ways. It does not add an automatic penalty.

The operator line is cost-matched. It recovers insurance, card processing, servers, and the other bills, in the unit each bill uses. See [Cost engine](COST_ENGINE.md). Once those fees match the costs, little of the in-app price is left to save by going off the app. The driver's own rates still have to cover the driver's own costs either way.

Onboarding tells the driver that a ride arranged off the app is not covered by the operator's policy or by a transportation network company policy, and that a personal auto policy usually excludes a paid ride. This notice is not a coverage opinion. This is not legal advice.

Calls and chat stay in the app. The numbers are masked. The rider sees the driver's first name. The driver sees the rider's first name. A last name is not shown, and a direct phone number is not shown. The booking list stays the total fare, the make and model, and the timeline. The plate shown when the rider is meeting the car stays.

Three patterns are flagged to the operator's issues queue. A flag does not charge a fee, suspend an account, or add a star. The automatic 1-star reviews already decided for an ordinary cancel stay as they are. They are not this flag.

- The driver has arrived, or the rider is already in the car, and then the trip is canceled. While the driver stays online, the driver's location keeps heading toward the original destination. The check uses a short window after the cancel. The length is an operator setting. No length is shipped, so this flag stays quiet until the operator sets one.
- The same rider and the same driver cancel together more than once. The count is an operator setting. No count is shipped, so this flag stays quiet until the operator sets one.
- Late cancels, meaning a cancel after arrival or after pickup, are unusually frequent. The rate is an operator setting. No rate is shipped, so this flag stays quiet until the operator sets one.

The location check uses points already collected while the driver is online. It does not start a new trace after the driver goes offline, and it does not share that location with the rider. The share between the rider and the driver still stops when the ride is canceled. Those points are deleted within 7 days. They are not an idle-time record for the cost engine. See [Privacy](PRIVACY.md).

A cancel fee for these patterns is an operator setting. It is off. A normal cancel has no such fee. When the operator turns it on, it applies only to a pattern already flagged, and the operator sets the amount. No amount is shipped. It does not apply inside the auto-accept grace window. It does not replace the fare already charged when the rider cancels after they are in the car, the empty-drive charge on a rider no-show, or the pay on a mutual cancel during the ride. It is not a fee to join and not a fee to be online.

## Driverless trip

A rider cancels a driverless trip under the same rules as a human trip, including the charge once the rider is in the car and the automatic review on the rider. A fleet cancel after accept counts as one automatic star on the fleet. A decline inside the accept window does not. See [Decisions](../DECISIONS.md#av-cancel).

## Deferred

The fare and the automatic review above already cover a rider who cancels, including before the rider is in the car. A rider no-show is decided above. A mutual cancel is decided above. Neither is one of these waiting cases. A safety report for a mid-ride cancel is a safety report. It is not a rating, and it is not the deferred abandon case. The default and the California zero-tolerance suspension are in [Operator signals](OPERATOR_SIGNALS.md). These cases still wait until later layers of the product are built.

- A rider cancels before pickup, after the driver has already driven toward them. The rider is not charged the fare, and the automatic review above still applies. The rest of this case waits.
- A driver abandons a rider mid-ride.

## See also

- [Driver flow](DRIVER_FLOW.md) — the grace window before this rule applies to a driver cancel
- [Pricing](PRICING.md) — the fare a rider cancellation still charges once the rider is in the car
- [Reviews](REVIEWS.md) — ratings after a cancel or a no-show, and when the stars count
- [Operator settings](../OPERATOR_SETTINGS.md) — the free wait before a rider no-show
- [Privacy](PRIVACY.md) — live location until pickup, and the short off-app check after a cancel
- [Regional rules](REGIONAL_RULES.md)
- [Decisions](../DECISIONS.md)
