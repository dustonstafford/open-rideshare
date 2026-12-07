# Reviews

A rider can rate a driver, and can write a review, only after a completed trip with that driver. A rider who has not finished a trip with that driver cannot leave either one.

Riders have ratings too. A rider's rating has the same structure as a driver's. It is the reviews drivers wrote after a completed trip with that rider, plus automatic reviews such as a cancellation review.

A driver can rate a rider, and can write a review, only after a completed trip with that rider. A driver who has not finished a trip with that rider cannot leave either one.

The rider and the driver each set a minimum rating they will accept, such as 4 stars and up. A match happens only when each side meets the other's minimum. A rider never sees a driver whose minimum the rider does not meet. Auto-accept does not give a driver a rider below the driver's minimum. Drivers do not browse rider ratings. See [Rider flow](RIDER_FLOW.md) and [Driver flow](DRIVER_FLOW.md).

No default minimum is given. That starting value is [open question 13](../OPEN_QUESTIONS.md). How a minimum treats a new rider or driver with no rating yet is [open question 12](../OPEN_QUESTIONS.md).

A cancellation can also leave an automatic 1-star review. The review states the reason, and it is clearly marked as automatic. It is separate from a review a person wrote.

A driver receives one for cancelling outside the auto-accept grace window. The reason is: driver cancelled after grace window. See [Cancellation](CANCELLATION.md) and [Driver flow](DRIVER_FLOW.md).

A rider receives one for cancelling, whether or not the rider is already in the car. The reason is that the rider cancelled.

Both reviews are operator settings. Both default to on. See [Operator settings](../OPERATOR_SETTINGS.md).

Whether a rider has a cancel grace window is open. That is [open question 11](../OPEN_QUESTIONS.md).

The protection against fake reviews is volume. Real completed trips produce real reviews, and a large number of them drowns out a fake.

The driver listing shows the rating and the written reviews. An automatic review there is marked as automatic. See [Rider flow](RIDER_FLOW.md). A driver who misstates the car is answered there, by riders who took the trip, rather than by a make-and-model check in the software.

Where those reviews are stored, and who can take one down, is still open on a decentralized network. That question is [open question 9](../OPEN_QUESTIONS.md).

## See also

- [Rider flow](RIDER_FLOW.md)
- [Cancellation](CANCELLATION.md) — the automatic review left when a rider or a driver cancels
- [Operator settings](../OPERATOR_SETTINGS.md) — the two automatic-review switches
- [Open questions](../OPEN_QUESTIONS.md)
- [Decisions](../DECISIONS.md)
