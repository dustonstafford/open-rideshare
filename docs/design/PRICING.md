# Pricing

Drivers set their own fare. They can type a per-mile rate, or they can use the built-in calculator and then add what they want to earn. The software does not invent the price.

The driver does this before going online. A rider who sees a driver sees a fare that is already set. That fare is locked once it is shown. Tapping the driver books the ride at that fare. The driver is not asked to price the trip again.

## What the driver sets beforehand

A manual fare is a per-mile rate the driver types.

The calculator is the other path. Before going online, the driver enters the car, the fuel, the maintenance, the fixed costs, and the earnings they want. For a particular trip, the dollar fare is that setting applied to the route. The rider sees the result, and it locks.

## True cost per mile

The calculator builds a true cost per mile, then adds the driver's earnings on top.

True cost per mile is:

- car cost per mile
- fuel per mile
- maintenance per mile
- fixed costs per mile

Car cost per mile is the purchase price minus the expected resale value, divided by the expected lifetime miles. Subtracting resale is optional. The founder's example leaves it out: a $20,000 car over 200,000 miles is $0.10 per mile.

Fuel per mile is the local fuel price divided by the car's miles per gallon. For an electric vehicle it is the local electricity price divided by the car's efficiency. The driver supplies the price and the efficiency.

Maintenance per mile is the driver's own figure. They can enter it per mile, or enter a yearly maintenance cost and spread it over the miles they drive in a year. The calculator does not ship a default maintenance rate.

Fixed yearly costs are insurance, registration, and loan interest. Those are spread over the miles the driver expects to drive that year.

## Empty miles

Empty miles are the miles driven to a pickup with no rider in the car. They are unpaid. The calculator spreads their cost over the miles the rider pays for:

cost per paid mile = (car + fuel + maintenance + fixed) × (paid miles + empty miles) / paid miles

The paid miles are the routed trip from pickup to dropoff. The empty miles are the routed trip from the driver to the pickup. Both distances come from the [routing](ROUTING.md) engine. The driver then adds the earnings they want. The fare the rider sees is that total for the trip.

A driver who typed a manual rate is responsible for covering empty miles inside the number they typed. The true cost is still shown beside it.

## Showing the cost

The true cost per mile is shown on the same screen where the driver sets the rate or the earnings, in the same view, before they confirm. The point is that underpricing is obvious. Riders do not see this cost. They see the fare.

## See also

- [Rider flow](RIDER_FLOW.md) — the fare the rider sees, and booking on a tap
- [Routing](ROUTING.md) — where the paid miles and the empty miles come from
- [Decisions](../DECISIONS.md)
