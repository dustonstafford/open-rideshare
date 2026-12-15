# Ride chaining

Chaining is an opt-in setting the driver controls. It is off until the driver turns it on. The driver also chooses a radius around the dropoff. No default radius is given. See [Operator settings](../OPERATOR_SETTINGS.md).

While the driver is on a trip, a rider can book them for a next pickup inside that radius of the coming dropoff. The radius is around the dropoff, not around the driver's current location.

In the rider list, the pickup time for that driver includes the time left to finish the current ride. The next rider is picked up after that ride ends, by a drive that starts at the dropoff. See [Rider flow](RIDER_FLOW.md).

## Chained instead of a return

If the next ride is booked as a chain, the first rider pays no return. Any return hold on that trip is dropped.

The first rider's quote may have locked with a return charge. That return charge comes off. The rest of the locked quote stays. The return, when there is one, is only the extra distance. See [Pricing](PRICING.md).

The next rider pays the empty drive from the last dropoff to their pickup. That drive is the pickup empty drive on the next rider's quote. It is one charge, as in [Pricing](PRICING.md): the driver's per-mile rate times the miles, plus the driver's per-minute rate times the predicted minutes. It uses the driver's own rates.

The first rider does not pay for a return drive the driver is not going to make. The next rider pays for the empty drive their own pickup needs.

## Booked during the return

A driver can be booked partway through the drive back, while the driver is outside the chaining radius around the dropoff.

The place where that booking happens is the booking point. It counts as the closest point reached on the return. The first rider pays the partial return for progress up to that point. Partial pay is in [Return hold](RETURN_HOLD.md). The part of the return charge that is not earned is released to the first rider.

The next rider pays the empty drive from the booking point to their pickup. That is the pickup empty drive on the next quote. It is not measured from the earlier dropoff. It is charged per mile and per minute at the driver's own rates, the same as any other pickup drive. The return the first rider already started is also charged per minute, for the extra time only. That is [question 16](../OPEN_QUESTIONS.md).

## See also

- [Pricing](PRICING.md) — the pickup empty drive, and the locked quote
- [Return hold](RETURN_HOLD.md) — partial pay from the closest point
- [Rider flow](RIDER_FLOW.md) — the pickup time on a listing
- [Driver flow](DRIVER_FLOW.md) — going online, and booking during a trip
- [Operator settings](../OPERATOR_SETTINGS.md) — the opt-in, and the radius
- [Decisions](../DECISIONS.md)
