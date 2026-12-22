# Matching

This note is the contract for `packages/matching`. It builds the list a rider sees, books one driver, and walks that trip until it ends. A database, a map service, and a fleet gateway plug in behind the interfaces below. This package does not open a socket, and it does not read a clock.

Prices come from the [pricing engine](PRICING.md). Who pays on a cancel comes from [Cancellation](CANCELLATION.md). This note does not change those rules.

A saved ride is a reminder and a demand signal. It is not dispatched. `openRequest` refuses one. `savedRideReminder` returns the pricing engine's reminder.

## States

An online driver is booked when the rider picks. The rider does not wait for a second yes. The driver, or the fleet, has a grace window to decline. Silence keeps a human ride. A silent autonomous vehicle is a free decline, and the rider returns to the list. The default window is 45 seconds. A phone and a fleet use that same window.

```mermaid
stateDiagram-v2
  [*] --> offers_shown: rider asks
  offers_shown --> grace: rider picks
  grace --> accepted: human silence, an accept, or the trip starts
  grace --> offers_shown: decline, and someone else still fits
  grace --> unmatched: decline, and nobody else fits
  accepted --> en_route: started toward the pickup
  en_route --> arrived: at the point the driver chose
  arrived --> in_trip: the rider is in the car
  in_trip --> completed: drop-off
  accepted --> driver_no_show: did not start in time
  driver_no_show --> offers_shown: one-tap rebook, when someone else fits
```

A rider cancel, a driver cancel, a rider no-show, and a mutual cancel end the trip from the state they are allowed in. A decline during the window is not a cancel. It does not add a star, and it does not add to the driver's cancel count. A driver cancel during the window is refused. The caller declines instead.

Starting toward the pickup, or tapping Arrived, ends the window early. That counts as an accept.

## The list

Each option shows the total the rider pays, the pickup time, the time until drop-off, the driver's rating, the make and model, and the seats. The license plate and the driver's first name are not on this list.

The sort is one of the pricing engine's modes: cheapest, fastest pickup, earliest drop-off, or Best Match. The weights for Best Match are the pricing engine's defaults: 1 cent per second of wait, and 50 cents per star below five.

The first option is preselected. On a tie, the order rotates with the request. The same driver does not win every tie. The rotation is a hash of the request id and the driver id, then the driver id, so the order is total and repeatable.

A standby driver is not on the booking list. The same ranking is available as a notice list. How many of those drivers to notify is not capped here.

Filters, all of them off unless the rider or the driver set them:

- Maximum pickup time. Null means the rider set no limit.
- Minimum seats. Default 1.
- Minimum rating, on both sides. A person with fewer than 5 reviews is New. Each side's "include new" switch defaults to on. The caller passes the saved value.
- Wheelchair-accessible only. This requires an operator-verified ramp or lift. A self-mark does not pass.
- Folding wheelchair. The car is assumed to carry one until the driver turns that off.
- Pets. The driver sets a flat per-ride pet fee. The default is 0. It is driver money, added beside the quote. It is not an operator line. A cleaning cap is shown beside the fare and is not added. Photos, later, decide the cleaning charge.
- A service animal alone does not filter the list and does not add the pet fee or the cleaning cap. A pet on the same ride still filters, and the pet fee still applies.
- `excludeAutonomous`. Default false. When the rider sets it, autonomous vehicles are left off the list.

Stops and a wait-and-return are priced by the pricing engine. A driver who does not accept stops is left off when the ride needs a stop or a billed wait. Two separate bookings do not require that switch. The return of a two-booking round trip is a reminder quote. It is not in the total. With no card fee and no operator margin, a wait-and-return total matches `compareRoundTrip`.

A high-demand adjustment is a number already stored on the driver. This package does not compute it. Operator cost lines are the same: the caller puts them on the driver, or passes none. A price change waits 30 seconds in the app. This package prices the rates it is given.

The pickup can be checked with an optional area predicate. Drop-offs are not checked.

A fix older than 30 seconds is left off the online list. That 30 seconds matches the list refresh. A standby location is a base point, not a live trail, so the 30 seconds do not apply to it. A driver who is already on a trip is not listed again unless chaining is on, the trip is in progress, a radius is set, and the pickup is inside that radius of the coming drop-off. The pickup time then includes the time left on the current trip. The drive starts at that drop-off.

A driver who set a clock-off time is left off when the estimate of the drive home is missing, or when the trip would get them home after that time. The home address stays behind the routing implementation.

An operator cap on pickup time, and an operator cap on straight-line radius, both default to off. A maximum pickup distance is still deferred.

## People and autonomous vehicles

`vehicleKind` is `'human'` or `'autonomous'`. It is stored on the driver and on the vehicle. `fleetId` is optional on both. Null means the vehicle is not in a fleet.

If the two kinds differ, or both fleet ids are set and they differ, that record is left off the list. The fleet id that is used is the vehicle's id when it is set, otherwise the driver's id.

A human driver with no fleet id is offered on the phone only. An autonomous vehicle, or any record with a fleet id, is also offered to the fleet gateway.

## Fleet gateway

`packages/fleet-gateway` calls this contract. Its REST routes `POST /v1/offers/{id}/accept` and `POST /v1/offers/{id}/decline` are `MatchingSession.accept` and `MatchingSession.decline`. Matching calls the gateway through `FleetAcceptProvider`: `offer` when the rider picks, `close` when that offer is no longer waiting, and `end` when a kept trip ends.

The window is `declineGraceSeconds`, 45 seconds. Silence keeps a human ride, including a person who belongs to a fleet. If an autonomous vehicle sends neither accept nor decline, the window's end is a decline. The rider goes back to the list. There is no charge and no penalty. That is [question 104](../OPEN_QUESTIONS.md).

```ts
interface FleetAcceptProvider {
  offer(offer: FleetOffer): void
  close(notice: FleetCloseNotice): void
  end(notice: FleetEndNotice): void
}

interface FleetOffer {
  rideId: string
  fleetId: string | null
  driverId: string
  vehicleId: string
  vehicleKind: 'human' | 'autonomous'
  acceptByMs: number
  totalFareCents: number
}
```

`offer` is sent when the rider picks. `acceptByMs` is the end of the grace window.

`close` means the offer is no longer waiting. `outcome` is one of `accepted`, `timeout_kept`, `declined`, or `rider_cancelled`. `timeout_kept` is human silence. The ride is still on. `declined` is an explicit decline, or the end of the window on an autonomous vehicle. `accepted` is an explicit accept, or the trip starting inside the window. A mutual cancel during the window closes the offer as `declined`.

`end` is sent only after the offer was kept. `outcome` is one of `completed`, `rider_cancelled`, `driver_cancelled`, `driver_no_show`, `rider_no_show`, or `mutual_cancelled`. A decline does not call `end`.

## Engaged time

Proposition 22 engaged time runs from accept to the end of the trip. This package emits `engaged_start` and `engaged_stop` only when `vehicleKind` is `'human'`. An autonomous trip emits neither. Time after a rider cancels does not count. The stop is at the cancel.

A decline inside the window stops the interval with reason `driver_declined`. A chained human trip starts its own interval at the moment it is booked. That interval is not merged with the trip already underway. The wage floor counts the overlap once. The earlier trip keeps the overlapping minutes and miles. Miles on a span are spread evenly across that span. `engagedForWageFloor` is that total. An autonomous trip still emits neither interval. That is [question 103](../OPEN_QUESTIONS.md). This is research from a legal first pass, not legal advice.

The busy signal is separate. It is emitted for a person and for an autonomous vehicle. The driver app sends it to its other operator sessions. There is no shared server, and this package does not deliver it. `busy` is true while this operator holds the driver. `offline` is true when this operator has taken the driver offline, so the other sessions should not list them until the driver taps online again.

## After the booking

The rider's fallback is `return_to_list` by default. A decline puts the rider back on the list, with the next option preselected, and that driver is not offered again on this request. `auto_next` books the next option only when that option was already on the list at the same price. A changed price waits for the rider. It is not locked in silence. There is no extra cap on how many declines can fall through. The list is the cap.

A driver no-show takes the driver offline immediately. It does not use the cancel count. The rider gets the list again, with the next option preselected. That rebook does not auto-pick, even when the rider's fallback is `auto_next`. The rider can rebook if the driver has not started moving within 3 minutes, or if the predicted arrival is 10 minutes or more past the quoted pickup. The clock does not run during the grace window. For a chained ride it starts when the previous trip ends, not when the chain is booked. There is no no-show fee.

A rider no-show is only after the operator's no-show wait. The default is 5 minutes, and it starts when the pickup-wait clock starts. The rider pays the pickup-drive line only, not the pet fee, and not Pickup wait. If the driver left during the wait, the rider pays nothing.

## Pickup wait

The driver's free grace is separate from that no-show wait. The default grace is 2 minutes. The driver sets it from 0 to 5. The fare list shows it before booking. The clock starts when the driver is at the pickup pin. On a scheduled ride it does not start before the booked time. Seconds after the grace are the Pickup wait line, at the driver's per-minute rate. The quote leaves those seconds at 0. Settlement uses the measured seconds and does not cap them at the booking total.

During the grace or the paid wait, the rider can add 2, 5, or 10 minutes. The price shown is the driver's per-minute rate times those minutes. Confirming adds the minutes to the no-show deadline. It does not prepay them. The rider pays only the seconds actually waited past the grace. The driver's maximum extra defaults to 10 minutes and can be 0 to 20. At 0 the button is hidden. A fleet sets its own maximum, and 0 is allowed. An autonomous trip can bill Pickup wait and still emits no engaged-time interval. Pickup-wait seconds are not added to the operator's engaged-minute scopes. See [question 25](../OPEN_QUESTIONS.md).

A rider cancel before the trip starts pays nothing. A rider cancel in the car pays the locked total, including the pet fee. A mutual cancel needs the other person to accept. Before the pickup it pays nothing. During the ride it pays the driven-so-far cents the caller supplies. It does not add a return. The off-app cancel fee stays off until an operator sets an amount. No amount is shipped.

Two driver cancels outside the window, in a row, take the driver offline. A completed trip clears that count. A decline does not add to it.

One driver is not booked onto two primary rides. The store's `tryAssign` is the lock. A real database must make that write conditional. A chain uses the other slot. Releasing a ride does not promote the chain by itself. The session promotes it when the primary trip ends, unless the driver is being taken offline. In that case the chained ride is closed.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| Decline grace window | 45 seconds | How long a driver or a fleet has to decline. Silence keeps a human ride. A silent autonomous vehicle falls through. |
| Max search time | off | Operator cap on the pickup estimate. |
| Max search radius | off | Operator cap on straight-line distance, in meters. |
| Fallback cap | off | How many declines may auto-pick the next option. The list is the limit. |
| Rider no-show wait | 5 minutes | No fee. Starts with the pickup-wait clock. A purchased extension pushes it back. |
| Pickup grace | 2 minutes | Driver setting, 0 to 5. Shown before booking. Unpaid. |
| Max extra pickup wait | 10 minutes | Driver setting, 0 to 20. 0 hides the rider's extra-time button. |
| Driver no-show start | 3 minutes | After accept, with no movement toward the pickup. The rider can rebook. |
| Driver no-show slip | 10 minutes | Predicted arrival this far past the quoted pickup. The rider can rebook. Null turns the check off. |
| Standby notices | 3 | Top standby candidates notified at once. |
| Stale location | 30 seconds | Online fixes older than this are left off. Standby is exempt. |
| Standby window | 30 seconds | How long a standby notice is meant to last. It does not book. |
| Cancels before offline | 2 | Driver cancels outside the window, in a row. |
| Minimum reviews | 5 | From the pricing engine. The operator can set 1 to 20. Below this, the person is New. |
| Best Match wait | 1 cent per second | From the pricing engine. |
| Best Match stars | 50 cents per star below five | From the pricing engine. |
| Return time part | on | Extra return time, at the driver's per-minute rate. |
| Off-app cancel fee | off | No amount is shipped. |
| Operator margin | 0 | Above 5% is refused by the pricing engine. |
| Card fee | off | No card line until the operator enters a bill. |
| Per-ride fixed-cost cap | none | From the pricing engine. Null means a ride can carry the whole remaining balance. |

`excludeAutonomous` is a rider filter, not an operator setting. It defaults to false.

## Extension points

- `Clock`. `nowMs()` only. Matching does not call the wall clock.
- `IdGenerator`. Matching does not draw a random id.
- `Routing`. `route` returns milli-miles and seconds. `returnTarget` and `secondsFromDropoffToHome` are optional. Home and zone geometry stay behind the implementation. `constantSpeedRouter` is a straight-line stand-in for tests. It is not the operator's Valhalla service. See [Routing](ROUTING.md).
- `MatchingStore`. Load and save drivers and rides. `tryAssign(driverId, rideId, 'primary' | 'chain')` must succeed only when that slot is free. The same ride id is idempotent. `release` clears the slot and does not promote a chain.
- `MultiOperatorBusy`. One method, `signal`. The driver app delivers it. See [More than one operator](MULTI_OPERATOR.md).
- `FleetAcceptProvider`. The three methods above. Omit it when there is no fleet.
- `pickupAllowed`. Optional. A pickup outside it is refused. Drop-offs are not checked.
- Operator cost lines and the demand premium live on the driver record. Matching does not invent them.

## Fleet tracking and positioning

Matching also tracks every online car for the operator: human drivers and self-driving cars. Status is `idle`, `en_route_to_pickup`, `on_trip`, or `repositioning`. The tracker keeps the latest location. A car on a trip or heading to pickup also carries the dropoff and an ETA, so a car that will finish soon can count as incoming supply.

`optimizeFleetPositioning` in `packages/matching/src/positioning.ts` compares those cars with live and recent demand zones. A zone with fewer distinct riders than the hotspot minimum stays hidden. The default minimum is 5. Saved rides can add a lighter demand signal. They still do not count as live requests.

Idle cars are assigned with a global anti-herding match. The match looks at the supply-demand gap, empty-drive distance and time, and cars that already tapped Navigate or otherwise started toward a zone. A move is recommended only when the expected demand gain outweighs that empty drive, and only inside a maximum distance and time. The result is deterministic for the same inputs.

Every recommendation is advisory. A human driver or a fleet can ignore it or dismiss it with no penalty. `MatchingSession.fleetPositioning` runs the same optimizer over the session's online drivers. Booking a ride clears an optional repositioning mark.

## Open questions

- [102](../OPEN_QUESTIONS.md). How old an online fix may be. The default is 30 seconds.
- [103](../OPEN_QUESTIONS.md). Decided. A chained overlap counts once for the wage floor. The chain's no-show clock still starts when the previous trip ends.
- [104](../OPEN_QUESTIONS.md). Decided. Silence keeps a human ride. A silent autonomous vehicle is a free decline, and the rider returns to the list.
- [105](../OPEN_QUESTIONS.md). Decided. The search caps by time and by radius stay, and both default to off.
- [106](../OPEN_QUESTIONS.md). Decided. The rider default after a decline is return to the list. Auto-pick stays optional, with no extra cap.
