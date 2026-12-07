# Cancellation

This rule is final for now.

If the rider cancels after they are already in the car, the rider is still charged the fare. If the rider cancels before that, the rider is not charged the fare. Either way, the rider receives an automatic 1-star review. The review states that the rider cancelled, and it is clearly marked as automatic. There is no other penalty. That review is an operator setting and defaults to on. Riders have ratings. See [Reviews](REVIEWS.md).

If the driver cancels outside the auto-accept grace window, the driver is not paid, and no charge goes through. The driver also receives an automatic 1-star review. The review states the reason: driver cancelled after grace window. It is clearly marked as automatic. That review is an operator setting and defaults to on. See [Driver flow](DRIVER_FLOW.md) and [Reviews](REVIEWS.md).

Inside the window, the default is no penalty and no ratings hit. That includes no automatic review. The operator can add a penalty. See [Driver flow](DRIVER_FLOW.md).

Whether a driver sees a rider's rating, and whether a rider has a cancel grace window, are open. See [Open questions](../OPEN_QUESTIONS.md).

Everything else is handled by ratings and by a "you get what you pay for" mindset. See [Reviews](REVIEWS.md).

This is not legal advice.

## Deferred

The fare and the automatic review above already cover a rider who cancels, including before the rider is in the car. These cases still wait until later layers of the product are built.

- A rider cancels before pickup, after the driver has already driven toward them. The rider is not charged the fare, and the automatic review above still applies. The rest of this case waits.
- A driver abandons a rider mid-ride.

## See also

- [Driver flow](DRIVER_FLOW.md) — the grace window before this rule applies to a driver cancel
- [Pricing](PRICING.md) — the fare a rider cancellation still charges once the rider is in the car
- [Reviews](REVIEWS.md) — the automatic 1-star review, and rider ratings
- [Regional rules](REGIONAL_RULES.md)
- [Decisions](../DECISIONS.md)
