# Privacy

Live location is the most sensitive data this software handles. It must be minimized.

Address searches, reverse lookups of a pin or the rider's location, and route requests go to the map provider the operator configured. That provider sees the typed query or the coordinates. The public demo and a labeled pilot that opt in to public OpenStreetMap services send those requests to FOSSGIS Valhalla and komoot Photon. A production operator's self-hosted or contracted provider receives them instead. The app does not send those lookups to Google or Mapbox.

A public operator quote carries coarse pickup and dropoff coordinates, rounded to 3 decimal places. It does not carry a rider id, name, email, phone, account, payment, or exact address. The exact pin is sent only after the rider picks an operator. See [Operator competition](OPERATOR_COMPETITION.md).

From the moment a ride is booked until pickup, the driver's live location is shared with the rider, and the rider's live location is shared with the driver. Sharing stops once the rider is picked up. Sharing also stops the moment the ride is canceled. It is not shared before booking, and it is not shared after that stop. Once the rider is picked up, the rider's phone stops sharing its location. The driver's GPS covers the trip. See [Driver flow](DRIVER_FLOW.md) and [Rider flow](RIDER_FLOW.md).

An off-app flag can use location the app already collected while the driver stayed online, for a short window after a cancel that came after arrival or after pickup. That check is for the operator's issues queue. It is not shared with the rider. It does not run after the driver goes offline. The points used for it are deleted within 7 days. They are not an idle-time record. See [Cancellation](CANCELLATION.md).

After a human match, the matched rider sees the driver's first name and photo, the vehicle's make, model, and photo, and the plate. That is the matched rider only. The list before booking does not show the photos or the plate. The receipt draws a trimmed map of the occupied trip. The NIST Handbook 44 field list, which includes the start and end locations, stays off until the operator turns that list on. See [Regional rules](REGIONAL_RULES.md) and [Routing](ROUTING.md).

The rider's emergency button is a separate share. While it is open, the live trip goes to the contact the rider chose: the live location, the pickup and drop-off, and the driver and vehicle already on that trip. That share can run after the ride has started. It stops when the emergency ends. It does not reopen the ordinary location share between the rider and the driver. The button also calls 911. See [Rider flow](RIDER_FLOW.md).

A driver's home address, used for clock-off and for heading home, is personal data too. The clock-off check runs on the driver's device. Only a travel-time estimate is sent. How the return charge measures distance to home without revealing the address is still open. See [Driver flow](DRIVER_FLOW.md) and [question 20](../OPEN_QUESTIONS.md).

Offline standby shares only what a candidacy check needs, and only while standby is on. That is a coarse area, or a home or base point the driver saved, the driver's published rates, and optional notice hours. It is not a location trail. The coarse area is not a street-by-street history. A saved home or base used for this check is not shown to the rider. An aggregate notice that riders are looking nearby does not name a rider and does not show a rider's pin. When standby is off, that coarse location is not shared for this check. See [Driver flow](DRIVER_FLOW.md).

During the rider's standby window, the rider does not see the names, cars, or locations of the offline drivers who were asked. Those drivers appear only after they come online, as a normal listing. The rider sees an aggregate count, such as how many nearby drivers were asked. When an exact count would point at one driver, the screen shows a bucket instead of that count. See [Rider flow](RIDER_FLOW.md).

A comparison with nearby drivers' published rates uses aggregates only. The screen shows a median and a 25th to 75th percentile band, and only when at least 10 other drivers are in the sample. The requesting driver is left out. Below that count the screen shows no band and no exact count, so one driver's rate cannot be read off the comparison. Nearby means other drivers within 25 miles, and only a rate published in the last 90 days counts. That is [question 101](../OPEN_QUESTIONS.md). See [Pricing](PRICING.md).

The engaged-time record used by the cost engine stores engaged minutes and engaged miles. It does not store online idle time. An app-on or waiting-period insurance bill is recovered from those engaged miles and minutes, not from idle minutes. While the driver wage module is on, each ride also stores the service area the operator assigned to that pickup, and the net earnings. The operator defines service areas and assigns them to the wage module. The app does not look up a jurisdiction. The tag is the name the operator entered. It is not a street address. While the wage module is off, the record does not store that tag and does not store a wage comparison. For each earnings period it stores the sums of those ride records. The record does not store the route, and it does not store any other location history. A driver can see their own totals. See [Regional rules](REGIONAL_RULES.md).

A driver is bound to a verified identity key so that opening and closing accounts does not shed a balance or buy the same onboarding check again. The key is a keyed hash (HMAC) of the license number and the issuing state. A secret key acts as the salt. The raw license number is not the key. See [Driver flow](DRIVER_FLOW.md).

When a driver deletes the account, the software keeps the identity key, one balance-carried ledger entry whose amount is the remaining balance, and the onboarding-cost record. The other ledger rows are erased. A wind-down notice is deleted with the profile. It is not part of the kept set. That is the minimum retention. The raw license number is not kept. The privacy notice discloses this record, and it states the basis as fraud and security prevention. Whether a California Consumer Privacy Act or California Privacy Rights Act deletion exception covers the record needs legal review. This is not legal advice.

The same kind of binding for riders is out of scope for now.

## Traffic speeds

Road speeds come from drivers' locations. By default the service keeps a GPS trace only while the driver is on the way to the pickup and while the trip is underway. Online idle time is not part of that trace. The return drive is not a traffic trace. Riders' locations are not used. Once the rider is picked up, the rider's phone stops sharing its location, and the driver's GPS covers the trip.

The trace is map-matched and aggregated into a speed on a road segment. It is not a per-driver speed profile. A segment speed is used only after enough distinct trips contribute. That count is an operator setting, and the default is 5. Raw traces are deleted within 7 days at most, whether or not they have been aggregated. Drivers are told this in onboarding. The receipt keeps a trimmed map of the occupied trip, not the raw points. The default trim is 0.25 miles at each end.

In the browser, the driver app is a web page. While it is backgrounded, GPS stops. A gap is filled from the planned route and marked route-filled. That filled segment is not a trace and is not used as a speed. In the Capacitor phone apps, driver location continues while the driver is online, including in the background, and stops when the driver goes offline. While the driver is online, the service keeps one current point for that driver. Each upload overwrites the previous point. Going offline deletes it. A stale point expires. That current point is not a location trail. During pickup and the occupied trip, the service may also keep a GPS trace for up to 7 days. See [Routing](ROUTING.md) and [Mobile apps](../MOBILE.md).

An operator may allow a driver to opt in to probes while online and idle. That setting is off by default, and the driver's switch is off until the driver turns it on. Those probes follow the same deletion and the same trip count. They are not an idle-time log for the cost engine. A third-party traffic feed is an optional plug-in, off by default, and it does not replace a driver speed.

How the California Consumer Privacy Act or the California Privacy Rights Act treats a raw trace, or the aggregate speed, is not a product decision. This is not legal advice. See [open question 86](../OPEN_QUESTIONS.md) and the [lawyer questions](../OPEN_QUESTIONS.md#lawyer-questions) list.

## See also

- [Driver flow](DRIVER_FLOW.md) — the share window, clock-off, offline standby, and the identity key
- [Cost engine](COST_ENGINE.md) — a balance left when a driver leaves, which the operator can apply as a labeled cost line
- [Driver records](DRIVER_DATA.md) — the fields that remain after deletion, and who can read documents
- [Regional rules](REGIONAL_RULES.md) — the engaged-time tracker and the operator's reference report
- [Rider flow](RIDER_FLOW.md) — what the rider sees before pickup, and the count of drivers asked
- [Routing](ROUTING.md) — segment speeds, trace deletion, and route-filled gaps
- [Open questions](../OPEN_QUESTIONS.md) — a private clock-off check, and the lawyer question on how the CCPA and the CPRA treat traces
- [Operator signals](OPERATOR_SIGNALS.md) — dashboard aggregates, with no individual location trail
- [Decisions](../DECISIONS.md)
