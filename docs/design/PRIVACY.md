# Privacy

Live location is the most sensitive data this software handles. It must be minimized.

From the moment a ride is booked until pickup, the driver's live location is shared with the rider, and the rider's live location is shared with the driver. Sharing stops the moment the ride starts. Sharing also stops the moment the ride is canceled. It is not shared before booking, and it is not shared after that stop. See [Driver flow](DRIVER_FLOW.md) and [Rider flow](RIDER_FLOW.md).

A driver's home address, used for clock-off, is personal data too. The aim is to keep it on the driver's device, or to send only the travel-time estimate the check needs. How to do that is open. See [Driver flow](DRIVER_FLOW.md) and [open question 20](../OPEN_QUESTIONS.md).

## See also

- [Driver flow](DRIVER_FLOW.md) — the share window, and clock-off
- [Rider flow](RIDER_FLOW.md) — what the rider sees before pickup
- [Open questions](../OPEN_QUESTIONS.md) — a private clock-off check
- [Decisions](../DECISIONS.md)
