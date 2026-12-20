# Reviews

A rider can rate a driver, and can write a review, after a completed trip with that driver. A driver can rate a rider, and can write a review, after a completed trip with that rider.

A cancel outside the grace window, and a no-show, are the exception. The affected person can leave a star rating and a reason then, before pickup or during the ride, even though the trip was not completed. See below.

Riders have ratings too. A rider's rating has the same structure as a driver's. It is the reviews drivers wrote after a completed trip with that rider, plus automatic reviews such as a cancellation review, plus a rating left after a cancel or a no-show.

The rider and the driver each set a minimum rating they will accept, such as 4 stars and up. For someone who is no longer new, a match happens only when each side meets the other's minimum. A rider never sees a driver whose minimum the rider does not meet. Auto-accept does not give a driver a rider below the driver's minimum. Drivers do not browse rider ratings. See [Rider flow](RIDER_FLOW.md) and [Driver flow](DRIVER_FLOW.md).

Someone who is still new is handled by a separate filter. The rider has an accept-new-drivers toggle. The driver has an accept-new-riders toggle. Each toggle is independent of the star minimum. A user who is still new bypasses the star minimum and is allowed or excluded only by that toggle. The toggle defaults to on, so a newcomer can get a first ride and build a rating.

A user counts as new until they reach a number of reviews. The operator sets that count from 1 to 20. The default is 5. That is [question 12](../OPEN_QUESTIONS.md). See [Operator settings](../OPERATOR_SETTINGS.md).

There is no starting minimum. The minimum stays unset until the person sets one. That is [question 13](../OPEN_QUESTIONS.md).

A cancellation can also leave an automatic 1-star review. The review states the reason, and it is clearly marked as automatic. It is separate from a review a person wrote.

A driver receives one for cancelling outside the auto-accept grace window. The reason is: driver cancelled after grace window. See [Cancellation](CANCELLATION.md) and [Driver flow](DRIVER_FLOW.md).

A rider receives one for cancelling, whether or not the rider is already in the car. The reason is that the rider cancelled.

A driver receives one for a no-show. The reason is: didn't come to pickup. See [Driver flow](DRIVER_FLOW.md).

A rider receives one for a no-show. The reason is: wasn't at pickup. See [Cancellation](CANCELLATION.md).

These automatic reviews are operator settings. They default to on. Marking a review as automatic is not a setting. The label stays. See [Operator settings](../OPERATOR_SETTINGS.md).

## Cancels and no-shows

After a cancel outside the grace window, or after a no-show, the affected person can leave a star rating and choose a reason. That can be before pickup or during the ride. The affected person is the rider or the driver who was canceled on, or who was left waiting.

A cancel inside the grace window has no rating. Declining there stays free. There is no automatic review, and the other person cannot leave one.

The person the review is about can Confirm, Decline, or mark N/A. N/A means it does not apply. They can also not respond. After the response window, silence becomes No response. The proposed default is 24 hours. The operator sets the length. See [Operator settings](../OPERATOR_SETTINGS.md).

The reason and the response both show on the review.

For a rating a person wrote, the stars count only if the other person confirms, or does not respond. A Decline or an N/A does not count toward stars, and it does not count toward a star minimum. It stays as its own review with no stars, and it shows both sides. N/A is treated like Decline for now. That treatment can be revisited. See [Open questions](../OPEN_QUESTIONS.md).

An automatic 1-star review always counts toward stars and toward star minimums. Decline or N/A does not take it off. It is removed only when the app's own logs back up a glitch, such as a recorded GPS outage, an app crash, or a routing error. The review rests on those recorded facts. A person who can tap Decline would otherwise decline every one.

A profile shows the percentage of reviews a person declines. That is [question 24](../OPEN_QUESTIONS.md).

A mutual cancel leaves no review, automatic or from a person. See [Cancellation](CANCELLATION.md).

A safety problem in the middle of a ride is not one of these ratings. A pressured-cancel report is sent from the post-ride review screen. See [question 23](../OPEN_QUESTIONS.md).

Riders do not get a free cancel window. That is [question 11](../OPEN_QUESTIONS.md).

The protection against fake reviews is volume. Real completed trips produce real reviews, and a large number of them drowns out a fake.

The booking list does not show the rating or the written reviews. A rider can still filter by a minimum star rating. A cancel or no-show review stays on the record, including one with no stars. An automatic review is marked as automatic. See [Rider flow](RIDER_FLOW.md). A driver who misstates the car is answered by riders who took the trip, rather than by a make-and-model check in the software.

Reviews are stored on the operator's server. The operator can remove a review for a rule break, such as harassment or personal information. Every removal is logged and can be appealed. An automatic review is still removed only for a glitch the logs back up. That is [question 9](../OPEN_QUESTIONS.md).

## See also

- [Rider flow](RIDER_FLOW.md)
- [Cancellation](CANCELLATION.md) — the automatic review left when a rider or a driver cancels, and on a no-show
- [Operator settings](../OPERATOR_SETTINGS.md) — the automatic-review switches, and the response window
- [Open questions](../OPEN_QUESTIONS.md)
- [Decisions](../DECISIONS.md)
