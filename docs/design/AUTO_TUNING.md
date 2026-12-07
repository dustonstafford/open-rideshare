# Auto-tuning

Market-tuning settings are moved from the network's own trips. Each setting has its own goal. There is not one optimizer that moves all of them together.

An operator may still adjust a setting inside its bounds. Auto-tuning uses those same bounds. It does not open a wider range. See [Operator settings](../OPERATOR_SETTINGS.md).

## When tuning runs

Tuning starts only after enough completed paid trips. That count is TBD. Below the count, the network is small and keeps the defaults.

Only a real paid trip counts. An unpaid trip does not move a setting.

Each change is a small step. No step size is recorded. A setting changes at most once a week.

The new value stays inside the bounds an operator is already allowed. Every change is published.

What is still open is [open question 15](../OPEN_QUESTIONS.md).

## Traffic cushion

The cushion is tuned so that the share of tracked returns finishing inside the hold is at or under 50%. The measure is the median of those returns.

Tracked returns are returns on real paid trips. The median is the measure because a minority of drivers cannot move it much by idling, or by making a return look slow.

The trade-off is that about half of honest drivers finish slightly late and receive partial pay. The default k of 2 softens that. At 90% of the way back, the driver earns 81% of that part. See [Return hold](RETURN_HOLD.md).

An alternative is open, and it is not the rule. It would set aside the slowest 10% to 20% of tracked returns, and then aim for about 75% finishing inside the hold. See [open question 15](../OPEN_QUESTIONS.md).

The cushion's length, and the bounds around it, are not set.

## Partial-pay exponent k

k is tuned to match how the chance of a booking rises as a driver gets closer to their zone. The tuned value stays inside 1.25 to 4.

## Decline grace window

The grace window is tuned to just past how long drivers actually take to decline a ride that auto-accepted. The percentile of those decline times is TBD.

The default length is 45 seconds. The window stays inside the bounds an operator is allowed. Those bounds are not set.

## New-user review threshold

Auto-tuning of the number of reviews that ends the new-user period is deferred. It will be reconsidered later.

The number stays a market-tuning setting. An operator may move it inside bounds. The number and the bounds are TBD. No goal is recorded for it, so trip data does not move it yet.

## Tests

A test may give different drivers different settings. Testing is disclosed in public.

What a test may change is a core rule. A test may change only how a driver earns the return charge, and only during the drive back to their zone. A test never changes the rider's quoted price, before the ride or during it. The hold never exceeds the quoted return charge.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the bounds, and the core rule on tests
- [Return hold](RETURN_HOLD.md) — the hold, k, and partial pay
- [Driver flow](DRIVER_FLOW.md) — the grace window
- [Reviews](REVIEWS.md) — the new-user period
- [Open questions](../OPEN_QUESTIONS.md) — the trip count, the step size, the grace percentile, and the cushion alternative
- [Decisions](../DECISIONS.md)
