# Pricing

Drivers set their own prices. They set a per-mile rate and a per-minute rate, and they may set a minimum fare. The software does not invent the price. There is no platform surge. When a driver wants a higher price, or a lower one, the driver changes their own rates.

The driver sets the rates before going online, and can change them at any time. The app quotes each trip up front. The total locks on booking. A booked trip keeps that total. The driver is not asked to price that trip again. [Driver flow](DRIVER_FLOW.md) describes when a rate change shows up, and how the app checks the price when the rider taps.

## What the driver sets

- a per-mile rate
- a per-minute rate
- an optional minimum fare

The per-minute rate is there so a driver does not have to pad the per-mile rate for the worst traffic. A slow trip has more predicted minutes. A fast trip has fewer. The average fare is lower because the per-mile rate can stay at the cost of a mile.

The cost calculator suggests the per-mile rate. The driver can use the suggestion or type a rate. The calculator does not suggest the per-minute rate, and it does not suggest the minimum fare. The driver sets those.

The operator sets a floor on the per-minute rate and a floor on the per-mile rate. The recommended default for each floor is 0, which means no floor. The app does not look up a floor from the pickup point. A driver cannot publish a rate below a floor that is above 0. The floors are operator settings, not core rules. The floor screen describes the Proposition 22 duty, including that the pickup location's wage covers the drive to the pickup and the ride, even across a city line, and that an operator who sets the floors below that duty must compensate drivers for the difference. An engaged-time tracker is always on. The operator's reference report uses it to show any shortfall for the earnings period. See [Operator settings](../OPERATOR_SETTINGS.md) and [Regional rules](REGIONAL_RULES.md).

## The quote

The quote is built from the [route estimate](ROUTING.md): the miles, and the predicted minutes.

The occupied trip is the per-mile rate times the miles from pickup to dropoff, plus the per-minute rate times the predicted minutes of that same route.

The pickup empty drive is added. The return empty drive is added when the trip leaves the driver farther from the target than they started. Both are described below.

If the driver set a minimum fare, and the sum of the trip and the empty drives is lower, the quoted total is the minimum fare. That lift does not change the return charge, which is still held on its own. The minimum fare is the driver's. It is separate from the operator's rate floors. See [Regional rules](REGIONAL_RULES.md). Whether the rate also has a base fee, and how that fee relates to the minimum fare, is open. See [open questions](../OPEN_QUESTIONS.md).

The rider sees the driver's fare. The operator's fees, when they are above 0, appear beside it as their own labeled lines. The whole price locks on booking. Who is charged when a trip is cancelled is in [Cancellation](CANCELLATION.md).

A later booking can take the return charge off a quote that already locked, or cut the return back to the progress the driver has made. The rest of the quote stays. See [Ride chaining](RIDE_CHAINING.md).

## Operator fees

Operator fees should cover costs. That is the aim. An operator needs revenue for insurance, payment processing, servers, support, and state fees, and needs to at least break even. The operator chooses which fee components to use. See [Operator settings](../OPERATOR_SETTINGS.md).

The allowed components are these four. The operator may use any combination. The operator sets each amount. Each amount may be 0. The recommended default for each is 0.

- a per-mile fee
- a per-minute fee
- a flat fee per ride
- a percentage of the driver's fare

Each fee that is above 0 is charged to the rider. On the price shown before booking, and on the receipt, each one is its own line. The lines are labeled as the operator's per-mile fee, the operator's per-minute fee, the operator's per-ride fee, and the operator's percentage of the fare. The percentage is a percentage of the driver's fare, added for the rider to pay. The fees are not folded into the driver's fare. They are not deducted from what the driver earns. They are not part of the driver's net earnings.

The lines lock with the rest of the price when the rider books. A later change to an operator fee applies to a new quote. A booked trip keeps the lines it locked.

For the per-mile fee and the per-minute fee, the operator chooses the span. The suggested default is from booking, when the ride is accepted, through drop-off. That span is the pickup deadhead plus the occupied ride. The operator may instead include the billed return as well. That wider span adds the billed return miles to the per-mile fee, and the minutes of that return to the per-minute fee. See [question 27](../OPEN_QUESTIONS.md).

A subscription, or any other fee charged to a driver to be online, is not allowed. That limit is a core rule.

An operator may publish a periodic cost report. It is optional. Riders and drivers use it to see that the fees match the operator's costs. The period of that report is not set.

An operator may also set different fee amounts for each driver coverage tier. That setting is optional, and it starts off. A tier is the set of periods that driver's verified insurance covers. When the setting is on, the labeled lines use the amounts for that driver's tier. A driver who carries more coverage can have lower fees. The lines are still charged to the rider, and they are still not deducted from the driver's fare. See [Regional rules](REGIONAL_RULES.md).

## True cost per mile

The calculator builds a true cost per mile, then adds the earnings the driver wants. That sum is the suggested per-mile rate.

True cost per mile is:

- car cost per mile
- fuel per mile
- maintenance per mile
- fixed costs per mile

Car cost per mile is the purchase price minus the expected resale value, divided by the expected lifetime miles. Subtracting resale is optional. The founder's example leaves it out: a $20,000 car over 200,000 miles is $0.10 per mile.

Fuel per mile is the local fuel price divided by the car's miles per gallon. For an electric vehicle it is the local electricity price divided by the car's efficiency. The driver supplies the price and the efficiency.

Maintenance per mile is the driver's own figure. They can enter it per mile, or enter a yearly maintenance cost and spread it over the miles they drive in a year. The calculator does not ship a default maintenance rate.

Fixed yearly costs are insurance, registration, and loan interest. Those are spread over the miles the driver expects to drive that year.

Empty miles are not part of this rate. The pickup drive and the return drive are charged on the trip, on their own. Putting them into the per-mile rate as well would count them twice.

## Pickup empty drive

The rider pays for the driver's drive from the driver's location to the pickup.

The charge is the driver's per-mile rate times the miles of that drive, plus the driver's per-minute rate times the predicted minutes of that drive. Both are the driver's own rates. There is no separate pickup rate.

A far driver costs more, so the cheapest options are usually the closest drivers. Across the network, that cuts driving with no rider in the car.

Whether the return drive also charges per minute is still open. See [open question 16](../OPEN_QUESTIONS.md).

## Return empty drive

The driver sets a dropoff/idle geofence. It is a personal setting. It only affects the return charge. It is not an operator limit on where a rider may be dropped off. See [Operator settings](../OPERATOR_SETTINGS.md). The usual target is the nearest edge of that zone, not the center.

At booking, record the driver's route distance to that edge. That is the start distance. A driver who is already inside the zone has a start distance of 0.

At the dropoff, measure the route distance to the nearest edge again. That is the dropoff distance.

The rider pays the return only for the dropoff distance minus the start distance. That result is never below zero. A ride that ends closer to the zone, or at the same distance, has no return charge.

Example: the driver starts 8 miles out, and the dropoff is 10 miles out. The rider pays for 2 miles back, not 10.

A driver who started inside the zone is unchanged. The start distance is 0, so a dropoff outside the zone is the whole drive back to the nearest edge. A dropoff inside the zone has no return charge.

Whether the return is charged per mile only, or per mile plus per minute, is open. The pickup drive is already both. See [open question 16](../OPEN_QUESTIONS.md). If a time part is charged, it uses this same extra-only rule. The predicted time is for the extra distance, the drive from the dropoff back to the start distance, not the full drive to the zone.

[Return hold](RETURN_HOLD.md) assumes a time part exists, so partial pay has a minute side to measure. That assumption is not confirmed.

Heading home is a driver switch. When it is on, the target is the driver's saved home address instead of the zone. The same extra-distance rule is measured to home. See [Driver flow](DRIVER_FLOW.md).

Whatever the empty-drive charge is, it locks with the rest of the quote. The return charge is held as pending. What the driver earns is in the return-hold note. Which per-mile rate applies, when the charge uses one, is [open question 14](../OPEN_QUESTIONS.md).

An optional operator pickup area can limit where a ride is picked up. It does not limit drop-offs. There is no operator drop-off area. See [Rider flow](RIDER_FLOW.md). A maximum pickup distance is still not part of this. It remains deferred in [Driver flow](DRIVER_FLOW.md).

## Showing the cost

The true cost per mile, and the suggested per-mile rate, are shown on the same screen where the driver sets the rates, in the same view, before they confirm. The point is that underpricing is obvious. Riders do not see this cost. They see the quote.

## See also

- [Return hold](RETURN_HOLD.md) — the pending return charge, and partial pay
- [Ride chaining](RIDE_CHAINING.md) — when a later booking changes the return
- [Driver flow](DRIVER_FLOW.md) — changing a rate, and the price a booked ride keeps
- [Rider flow](RIDER_FLOW.md) — the fare the rider sees, and the check when the rider taps
- [Routing](ROUTING.md) — the miles and the predicted minutes
- [Regional rules](REGIONAL_RULES.md) — operator floors on the driver's rates, and the Proposition 22 description
- [Cancellation](CANCELLATION.md) — who is charged when a trip is cancelled
- [Open questions](../OPEN_QUESTIONS.md) — whether the return charges per minute, and whether it uses a separate rate
- [Decisions](../DECISIONS.md)
