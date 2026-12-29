# Driver flow

A driver taps to go online. Online means the driver is ready to take a ride now. Once the driver is online, rides auto-accept. A driver can instead choose offline standby, which is offline and cannot be booked. See below.

A driver who has turned on ride chaining can also be booked during a trip, for a next pickup near the coming dropoff. See [Ride chaining](RIDE_CHAINING.md).

## Driver checks

License, background check, and the other driver checks are built into the software. The background check is a compliance module. The selected region turns it on when that place's law requires it. `us-ca` turns it on. `none` leaves it off. While it is off, the driver is not asked for a check. A license check starts on in every region. The operator can turn it off. There is no operator setting for a vehicle year, a vehicle age, a make, a model, a door count, or a driver age, and no region can set a vehicle-age limit. See [Compliance modules](COMPLIANCE_MODULES.md), [Operator settings](../OPERATOR_SETTINGS.md), and [question 10](../OPEN_QUESTIONS.md).

## Animals and wheelchairs

The driver cannot opt out of a service animal. There is no extra charge for one. Accepting pets defaults to no. A pet fee defaults to 0 and is a flat per-ride driver charge. A cleaning cap, when the driver has set one, is shown before a pet booking. After dropoff, photos of a pet mess taken in a short window charge that cap automatically. The rider can dispute it, and the operator reviews the dispute. A folding wheelchair defaults to yes. It is not required of every car. The duty is to carry and help stow the rider's own chair. A wheelchair-accessible vehicle defaults to no and is a fact about that vehicle, not an operator limit. See [Accessibility and pets](ACCESSIBILITY_AND_PETS.md).

## Onboarding

Onboarding collects the profile, the vehicle, the documents, and the checks the modules that are on actually ask for. The Inspection step is shown only when the selected region requires an inspection. `none` hides it. It does not ask the operator to set a vehicle year, a vehicle age, a make, a model, a door count, or a driver age. Those fields do not exist, and a region cannot add a vehicle-age limit.

With `none` selected, the software does not block a driver for age or for the kind of car. When the operator selects a region, that region's legal minimums apply, and the operator cannot change them. The California documents and checks are in [Driver onboarding](DRIVER_ONBOARDING.md). The age, the driving history, the inspection, and the seat count are the numbers in `apps/web/src/regions/us-ca/`.

An insurer may require an age or a vehicle limit on the policy. The driver and the operator handle that with the insurer. The software does not turn it into a setting.

Each driver is bound to a verified identity key. The key is a keyed hash (HMAC) of the license number and the issuing state. A secret key acts as the salt. The raw license number is not the key. The license number is normalized before the hash by uppercasing it and stripping spaces and punctuation. The state code stays a separate part of the input. That is [question 51](../OPEN_QUESTIONS.md). Signing up again with the same identity restores the prior balance and the onboarding status. It does not restore trip history. A background check or other verification that is still valid is reused. It is not run again. Re-onboarding is rate-limited, so opening and closing accounts does not buy the same check again or drop a balance. On account deletion, the identity key, one balance-carried entry, and the onboarding-cost record are kept. The other ledger rows are erased. A wind-down notice is deleted with the profile. Rotation keeps old key versions, and the license number is re-hashed with the current key on the next login. That is [question 50](../OPEN_QUESTIONS.md). See [Privacy](PRIVACY.md). The same binding for riders is out of scope for now.

Leaving with an unpaid balance is discouraged. The balance follows the identity key. There is no fee to join, no fee to be online, and no direct bill to the driver. If the driver leaves with a balance anyway, that amount becomes an operator cost. The operator can apply it to rides through the cost engine as a labeled line. That is a deliberate, bounded exception to no redistribution. See [Cost engine](COST_ENGINE.md).

Insurance requirements are a compliance module. The selected region turns it on when that place's law requires it. `us-ca` turns it on. `none` leaves it off. The platform does not turn it on from a GPS location, and the region does not fill the amounts. While it is off, the driver does not upload a policy, and an expired policy does not take the driver offline. When it is on, a driver-held policy counts only after a document upload, structured details, and verification. An operator-held policy counts from its structured details and its bill components. The policy file for an operator-held policy is optional. While the module is off, none of that is asked. Each policy records its holder, the periods it covers, freeform coverage types and limits, a deductible, and effective and expiry dates. The California section 5433 amounts are an example preset the operator may apply. They are not a default. For each required type, the driver's verified policy is used first, then the operator's policy, and otherwise that period is blocked. The driver sees the period and the reason. Being online and accepting a trip are blocked only for the periods that action needs. A driver policy that is not yet verified does not count. If a verified policy expires, the chain runs again. There is no penalty. Only the operator policy that is primary for a type is charged, on that driver's fares. The driver's own premium is not a separate fare line. The driver includes it in their own per-mile and per-minute rates. When the driver's verified policy is primary for a type, the operator line carries no cost for that type for that driver. The record shape is in [Driver records](DRIVER_DATA.md). See [Compliance modules](COMPLIANCE_MODULES.md) and [Regional rules](REGIONAL_RULES.md).

## Minimum rating

The driver sets a minimum rating they will accept in a rider. The driver also has an accept-new-riders toggle, separate from that minimum. It defaults to on. A rider who is still new bypasses the star minimum. Auto-accept gives the driver that rider only when the toggle is on. A rider who is no longer new is included only when the rider meets the driver's minimum and the driver meets the rider's minimum. The driver does not browse rider ratings. See [Reviews](REVIEWS.md) and [Rider flow](RIDER_FLOW.md).

There is no starting minimum. The minimum is the driver's own setting. A user counts as new until they reach a number of reviews. The operator sets that count from 1 to 20. The default is 5. See [question 12](../OPEN_QUESTIONS.md).

## Grace window

Auto-accept has a decline grace window. The default length is 45 seconds. The length is a market-tuning setting. The operator may change it only inside tight bounds around 45 seconds. The bounds are not set. See [Operator settings](../OPERATOR_SETTINGS.md).

A driver can cancel a ride after being booked. Inside the grace window, there is no penalty. That includes no money penalty, no star penalty, no automatic review, and no rating from the rider. The operator cannot add a penalty. Declining stays free.

Outside the grace window, the [cancellation](CANCELLATION.md) rule applies. If the driver cancels, the driver is not paid, and no charge goes through. The driver also receives an automatic 1-star review. The review states the reason: driver cancelled after grace window. It is clearly marked as automatic. That review defaults to on. The operator can turn it off. The rider can also leave a star rating and a reason. How those reviews count is in [Reviews](REVIEWS.md). See [Operator settings](../OPERATOR_SETTINGS.md).

## Cancel together

Either person can propose canceling together, before pickup or during the ride. It happens only when the other person accepts. There is no review. Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates, and there is no return charge. See [Cancellation](CANCELLATION.md).

The software does not show an acceptance rate. It is not on a driver's profile, and a rider cannot filter by it. Drivers set their own trade-offs. See the [vision note](../VISION.md). A published acceptance rate would push a driver toward rides they do not want. In California, Proposition 22 is the founder's example of a rule that a platform must not require drivers to accept specific rides. This is not legal advice. See [Regional rules](REGIONAL_RULES.md).

A dropoff outside the driver's zone does not get a skip control. The return charge pays the driver for the drive back. See [Pricing](PRICING.md) and [Return hold](RETURN_HOLD.md).

## Price

A driver can change their price at any time. Changing the price means the driver changes their own rates. The rate assistant suggests a per-mile rate, a per-minute rate, and an optional minimum fare from the driver's costs. The driver can use a suggestion or type a rate. A rate cannot go below the operator's floor for that rate when that floor is above 0. The recommended floor is 0. The minimum fare stays off until the driver sets it. There is no minimum trip distance, so a driver cannot refuse a ride because the trip is short. The platform does not add surge. See [Pricing](PRICING.md).

Earnings and trip details show two lines for every fare. The driver line is the driver's charge from the driver's own rates, at or above the floors. The operator line is the operator's charge. Operator money is not in the driver line, and driver money is not in the operator line.

The cost engine keeps engaged minutes and engaged miles for every driver. While the driver wage module is on, the driver can see their own totals for the current earnings period: engaged minutes, engaged miles, net earnings, and any shortfall against the wage floor the operator entered for the service area of the pickup. The operator defines those service areas and assigns them to the wage module. The app does not look up a jurisdiction. Net earnings are the driver line. The operator line is excluded. There is no monthly subscription to subtract. An operator charge taken from the driver line would still be subtracted from that comparison. The design has no such charge. While the wage module is off, that comparison is not shown. The view does not show another driver's totals. A California wage floor is an example preset the operator may apply. It is not a default. See [Regional rules](REGIONAL_RULES.md). Whether a limit is needed on how often a driver can change rates is open. See [Open questions](../OPEN_QUESTIONS.md). A booked ride keeps the price the rider saw. That price stays locked. A chained next ride can take a return charge off that locked total, or cut the return to progress already made. See [Ride chaining](RIDE_CHAINING.md).

A price change takes effect after 30 seconds. Going offline takes effect after the same delay. The rider list auto-refreshes every 30 seconds or less, and the delay matches that refresh. See [Rider flow](RIDER_FLOW.md).

At the moment the rider taps, the app re-checks the driver's current price. If it changed, the rider sees the new price before confirming, and the price locks on confirm. The re-check is a safety net for network lag.

## Quick offline and hybrid mode

The driver has a quick-offline toggle. Going offline takes effect after the 30-second delay above.

In hybrid mode, the driver finishes the current ride and is hidden from new riders while editing their price.

Tapping offline during a return hold shows a warning with the return amount at stake. That manual tap forfeits the return charge. A lost signal does not. See [Return hold](RETURN_HOLD.md).

## Offline standby

Online time with no accepted ride is the waiting period, and that period carries insurance cost. The app discourages sitting online while no one is requesting a ride. It nudges the driver to go offline then, and it notifies the driver to come online when riders are looking. See [Regional rules](REGIONAL_RULES.md). Whether standby itself counts as that waiting period is [open question 32](../OPEN_QUESTIONS.md). This is not legal advice.

Offline standby is opt-in. The driver chooses it. On standby the driver is offline. The driver is not available, cannot be dispatched, and cannot accept a request. The driver has opted into demand notices.

Standby shares only what the candidacy check needs. That is a coarse area, or a home or base point the driver saved, the driver's published rates, and optional hours for notices. When the driver sets those hours, notices go only inside them. The share runs only while standby is on. It is not a location trail. The rider does not see the home or the base. See [Privacy](PRIVACY.md).

During the rider's standby window, the app sends a notice for that request to a standby driver who would be a top candidate if online. The default window is 30 seconds. The operator can set a different length. See [Operator settings](../OPERATOR_SETTINGS.md) and [Rider flow](RIDER_FLOW.md). Top candidate means the rank that driver would have under the rider's settings and under Best Match. The notice is one tap. Tapping it immediately puts the driver online and shows that rider's request. There is no extra screen. The driver then appears on the rider's list like any other option. The time until pickup includes the time to come online. The notice does not book the ride. When the window ends, the rider picks from whoever is available, or Best Match picks. The rider does not see who was asked, or where they are, until that driver is online and listed. The app can also send an aggregate nudge that riders are looking nearby. That nudge does not name a rider and does not show a rider's pin. The top 3 standby drivers are notified at once, best candidates first. That is [question 33](../OPEN_QUESTIONS.md).

When the driver has been online with no requests for 15 minutes, the app suggests going offline into standby. The operator can set a different length. See [question 34](../OPEN_QUESTIONS.md). The suggestion tells the driver they will not miss out: they will be notified when someone is looking and they would be a top candidate. The same screen says a notice is not guaranteed, because the rider may match a driver who is already online. It does not promise a ride.

The screen says:

> No requests for a while. You can go offline and turn on standby. We'll notify you when a rider is looking and you would be a top candidate. That notice is not guaranteed. The rider may match a driver who is already online. This does not promise you a ride.

Going offline still waits 30 seconds, including when the driver chooses standby. The suggestion does not take the driver offline. There is no minimum number of hours, no lockout, and no forced offline for being idle. Cancels in a row still put the driver offline, on the rule already set. These are nudges. In California, Proposition 22 is the reason a platform does not require hours or punish going offline. This is not legal advice.

A standby driver does not appear on the rider's booking list until that driver is online. There is no separate listing for a driver who is still offline. Once the driver is online, the listing is the usual one, and the time until pickup includes the time to come online. See [Rider flow](RIDER_FLOW.md).

Saved rides show up only as grouped upcoming hotspots. A hotspot is shown when at least 5 distinct riders have a future saved ride in that group. Five reminders from one rider stay hidden. The driver does not see an individual rider, a name, or a pickup pin from a save. A save is not a request and does not count toward the high-demand adjustment. While that adjustment is on, standby drivers are notified the same way as for a live request. See [Pricing](PRICING.md).

When an idle online driver has a worthwhile nearby zone, the app may show an optional card: "Higher likelihood of getting a ride near" that zone, with estimated drive time and distance. The card has Navigate and Dismiss. Navigate opens Google Maps, the same way other driver directions do. Dismiss hides that zone. Ignoring the card, dismissing it, or changing course after Navigate has no penalty and does not change how rides are offered. The suggestion is advice. It is not a required move. In California, Proposition 22 is one reason a platform does not require a driver to take that advice. This is not legal advice.

## Stops

The driver sets whether they accept rides with stops. The default is no. They also set a max wait per stop. No max is shipped. A ride with a stop is offered only when the driver accepts stops. The wait on a single round-trip ride is billed at the driver's per-minute rate and cannot exceed that max. There is no operator fee on the wait. A stop change during the ride waits for the rider to confirm the new price. See [Rider flow](RIDER_FLOW.md).

## Dropoff zone

The driver sets a dropoff/idle geofence. A return is measured to the nearest edge of that zone. The rider pays only the extra distance past where the driver already was at booking. A driver inside the zone has a booking distance of 0. The zone is the driver's setting. It is not an operator service area, and it does not limit where a rider may be dropped off. See [Pricing](PRICING.md) and [Return hold](RETURN_HOLD.md).

An operator may separately draw a pickup area. That area limits pickups only. There is no operator drop-off area. Drop-offs can be anywhere. See [Operator settings](../OPERATOR_SETTINGS.md) and [Rider flow](RIDER_FLOW.md).

## Auto-offline

After a ride is booked, the app uses the driver's GPS. It checks whether the predicted arrival time is shrinking.

If the driver has not started moving within 3 minutes, the rider can rebook and the driver is put offline. The same happens if the predicted arrival is 10 minutes or more past the quoted pickup. See [question 19](../OPEN_QUESTIONS.md).

The rider pays nothing. The driver is not paid. The rider gets a one-tap rebook with the next best driver. See [Rider flow](RIDER_FLOW.md) and [Cancellation](CANCELLATION.md).

The driver receives an automatic 1-star review. The reason is: didn't come to pickup. It is clearly marked as automatic. That review defaults to on. The operator can turn it off. See [Reviews](REVIEWS.md).

The driver is put offline immediately. The driver taps back online themselves, whenever they want. There is no lockout.

Cancels in a row also put the driver offline. The default is 2. The operator sets the count. See [Operator settings](../OPERATOR_SETTINGS.md). When one cancel remains, the driver sees: 1 more cancel and you'll be put offline. With the default of 2, that warning is after the first cancel.

## Live location

From booking until pickup, the driver's live location is shared with the rider, and the rider's live location is shared with the driver. Sharing stops once the rider is picked up. Sharing also stops the moment the ride is canceled. Once the rider is picked up, the rider's phone stops sharing its location. The driver's GPS covers the trip. Live location is the most sensitive data this software handles. It must be minimized. See [Privacy](PRIVACY.md).

The web app stays the primary client. One Capacitor wrapper produces the Android and iOS apps from that same build. In those phone apps, driver background location runs only while the driver is online, and Android shows a foreground-service notice. Going offline stops it. The browser still cannot read a background position. Where a build cannot read a background position, the route estimate fills the miles and minutes. See [Mobile apps](../MOBILE.md) and [Self-hosting](SELF_HOSTING.md).

## Which point to drive to

The driver gets the rider's live location and sees the pickup pin. The driver chooses which one to drive to. GPS Arrived counts at the one the driver chose. A rider walking toward the car does not keep Arrived from counting. If the rider is more than 0.25 miles from the pin, the rider is asked to confirm a new pin. See [question 22](../OPEN_QUESTIONS.md).

## Rider no-show

The driver can tap Arrived only when GPS shows them at the point they chose. That tap starts the pickup-wait clock and pings the rider. The driver's free grace defaults to 2 minutes. After it, waiting is Pickup wait. The operator's no-show wait defaults to 5 minutes and has no fee. See [Operator settings](../OPERATOR_SETTINGS.md) and [open question 25](../OPEN_QUESTIONS.md).

During the wait, the driver stays GPS-tracked and must stay at that pickup. If the driver leaves the pickup area before the wait ends, the driver loses the right to mark a no-show, and the rider pays nothing.

After the wait, if the driver has stayed, the driver can mark a no-show. The rider pays only the driver's empty drive to the pickup. The charge is the driver's per-mile rate times the miles of that drive, plus the driver's per-minute rate times the predicted minutes. There is no wait-time charge and no fee. See [Cancellation](CANCELLATION.md). The operator's no-show wait has no fee. The driver's free pickup grace is separate. It defaults to 2 minutes. Minutes after it are Pickup wait, and a no-show does not bill them. See [open question 25](../OPEN_QUESTIONS.md). Unpaid grace under a wage floor is [open question 49](../OPEN_QUESTIONS.md).

The rider receives an automatic 1-star review. The reason is: wasn't at pickup. It is clearly marked as automatic.

The operator decides a dispute, using the GPS trail and notes from both sides. See [question 21](../OPEN_QUESTIONS.md).

## Clock-off

Clock-off is optional. The driver can set it, or change it, at any time, including while online.

When it is set, the driver is not offered a ride whose predicted dropoff time, plus the predicted drive from that dropoff to the driver's saved home address, would pass the clock-off time. There is no maximum trip distance and no maximum trip duration. Clock-off is that limit.

Clock-off and heading home are separate. Clock-off does not turn heading home on. A driver can use clock-off without heading home. They share only the saved home address. Both can be on at the same time. There is no combined button. They stay two separate switches.

The home address is personal data. The clock-off check runs on the driver's device. Only a travel-time estimate is sent. See [Privacy](PRIVACY.md) and [question 20](../OPEN_QUESTIONS.md).

## Heading home

Heading home is a switch the driver turns on. It does not turn on by itself, including when clock-off is near.

Heading home and clock-off are separate. A driver can use heading home with no clock-off time set, including a driver who has no time they need to be home by. A driver can use clock-off without heading home. The two share only the saved home address. Both can be on at the same time. When both are on, rides are priced relative to home, and none is offered that would get the driver home after the clock-off time. There is no combined button. They stay two separate switches.

When heading home is on, the return charge and the hold use that saved home address instead of the zone. The extra-distance rule is the same, measured to home. The driver earns the return by getting back to the booking distance from home, not all the way home. See [Pricing](PRICING.md) and [Return hold](RETURN_HOLD.md).

Heading home does not filter rides. When clock-off is also on, clock-off still withholds a ride that would get the driver home too late. There is no daily cap.

The home address stays on the device. How the return charge measures distance to home without revealing the address is still open. See [question 20](../OPEN_QUESTIONS.md).

## Dormant

Dormant is a cost status. It is not standby. Standby is the opt-in offline state for demand notices. A driver on standby is not dormant because of that choice.

A driver becomes dormant after 60 days with no rides. The operator can set a different stretch. See [question 42](../OPEN_QUESTIONS.md).

Where the operator's policy allows it, a dormant driver is removed from per-driver insurance costs, such as an insurance roster or a per-driver premium. If the policy does not allow removal, that cost stays with the driver. A check the California preset keeps while the driver is still authorized does not stop at dormancy. The annual criminal screen, the quarterly driving-record pull, and the Employer Pull Notice fees stay on that driver. See [Compliance modules](COMPLIANCE_MODULES.md). California transportation network company coverage applies when a driver is logged on and available, or on a ride. A registered driver who is offline is outside that requirement. Some policies still charge per rostered driver, or charge a minimum premium. That is why dormancy takes an inactive driver off the roster where the policy allows. See [Regional rules](REGIONAL_RULES.md) and [Cost engine](COST_ENGINE.md). This is not legal advice.

Reactivation is quick. It may require insurance proof and the license again. It is not a penalty. There is no lockout and no minimum number of hours. In California, Proposition 22 is the reason a platform does not require hours. This is not legal advice.

A per-driver fixed cost is recovered on that driver's own rides. A driver who takes very few rides has a higher total on those rides. There is no cap on how much of that cost or a carried balance one ride can collect. The remainder carries forward onto that driver's later rides. A one-time onboarding cost is recovered over that driver's first 5 rides. Any uncovered amount rolls onto that driver's later rides. Dormancy rules are unchanged. See [question 40](../OPEN_QUESTIONS.md), [question 43](../OPEN_QUESTIONS.md), and [question 53](../OPEN_QUESTIONS.md).

The operator should prefer a usage-rated policy when one is available, so the per-driver fixed cost stays small.

## Expected rides

At signup a driver may state how many rides they expect to do in a period. The field is optional. When it is filled, it seeds that driver's usage estimate in place of the network average. When it is left blank, the network average is used. See [Cost engine](COST_ENGINE.md).

A higher stated count makes the early share of a per-driver fixed cost smaller, so early fares are lower. Any shortfall stays with that driver. The forward true-up and the carry-forward collect it on that driver's later rides.

As actual rides accrue, the stated count loses weight and the measured rides take its place. Whether the statement is also weighted by how accurate that driver has been before is [open question 58](../OPEN_QUESTIONS.md). A driver with no past rides has no accuracy to use. Signing up again with the same identity keeps the prior balance. A new statement does not clear a shortfall from an earlier count.

The field on the driver record is `expectedRidesPerPeriod`. It is an integer, or empty. Timestamps elsewhere on these records are UTC.

## Ride-count nudge

The driver sees how many more rides in the current period would spread that driver's per-driver fixed costs enough to lower the per-ride cost by a stated amount. The line reads like: N more rides this month lowers your fare by about $X. The period name follows the bill.

The line is information. It does not change the fare. It does not require the rides. There is no penalty for ignoring it, and no penalty for going offline. It is the same kind of notice as the standby suggestion. N and X are estimates from that driver's own costs. The booking view stays the total fare, the make and model, and the timeline.

## Wind-down notice

A driver who plans to stop can give notice. The driver states how many more rides they intend, to cover the remaining balance. The app also shows how many more rides would collect that balance at the recovery already on that driver's fares. The two counts can differ. The shown count is an estimate. It changes when the balance changes. It is computed. It is not a stored field.

The notice is not a quota. Stopping with rides still intended leaves no penalty and no bill to the driver. The driver owes nothing for those rides they do not take. Any balance still uncollected follows the residual already decided. It becomes an operator cost. The operator can apply it to rides as a labeled cost line. The balance stays on the driver's verified identity. See [open question 44](../OPEN_QUESTIONS.md) and [Cost engine](COST_ENGINE.md).

The notice asks the operator to set a non-renewal date for that driver's per-driver costs. A per-rostered-driver insurance roster and a per-seat service are examples. On that date those costs stop accruing. Until that date they stay on that driver. A cost the policy does not allow ending stays attributed, as with dormancy. The notice does not take the driver offline and does not block a ride. If the driver is still taking rides after the date, coverage follows the usual chain, and any operator cost that still applies is charged on that driver's fares.

The notice is a map named `windDown` on the driver record. It is empty when the driver has not given notice. Timestamps are UTC. This status is its own field. It does not replace dormant, and it does not close the account.

| Field | Type | Meaning |
| --- | --- | --- |
| `noticeAt` | timestamp | When the driver gave notice |
| `intendedRides` | int | How many more rides the driver says they intend |
| `nonRenewalAt` | timestamp | When those per-driver costs stop accruing. The operator sets this date |
| `status` | string | `scheduled`, `ended`, or `withdrawn` |

`scheduled` means the date is set and the per-driver costs still accrue until then. `ended` means that date has passed and those costs have stopped accruing. `withdrawn` means the driver took the notice back before the date, so the non-renewal does not happen. Taking it back is allowed. It is not a penalty.

Account deletion keeps the identity key, the outstanding balance, and the onboarding-cost record. The notice is not part of that kept set. See [Privacy](PRIVACY.md). The fields use the same record shape as the other driver fields: a string status, integer counts, and UTC timestamps.

## Off-app rides

Onboarding tells the driver that a ride arranged off the app is not covered by the operator's policy or by a transportation network company policy, and that a personal auto policy usually excludes a paid ride. Calls and chat stay in the app on masked numbers. The driver sees the rider's first name. The patterns that flag an off-app cancel, and the optional fee that stays off, are in [Cancellation](CANCELLATION.md). This is not legal advice.

## Safety hold

A safety report flags the driver for operator review. The account stays active, and the driver can keep going online. The reported person can appeal, and the operator reviews the appeal.

If the operator applied the California preset, a zero-tolerance complaint sets `safetyHold` to `suspended` when it is filed. The driver cannot go online until the operator finishes the investigation. The account stays open. See [Operator signals](OPERATOR_SIGNALS.md) and [Driver records](DRIVER_DATA.md). This is not legal advice.

## Traffic traces and navigation

Onboarding tells the driver that locations from the drive to the pickup and from the trip can be used to build road speeds. Those traces are map-matched and then aggregated. A speed is stored for a road segment, not as a profile of that driver. A segment speed is used only after enough distinct trips contribute. The default is 5. Raw traces are deleted within 7 days at most. Online time with no ride is not part of this by default. If the operator turns idle location probes on, the driver can opt in. That operator setting is off unless the operator turns it on, and the driver's own switch stays off until the driver turns it on. The rider's location is not used. Once the rider is picked up, the rider's phone stops sharing its location.

The driver app is the same web build, wrapped with Capacitor for the stores. Turn-by-turn is handed off to Google Maps, Waze, or Apple Maps. While the web page is in the background, GPS stops. In the phone apps, location continues while the driver is online, including after that handoff. Where the running build cannot read a background position, the gap is filled from the route. The ride's state is on the server, so opening this app again resumes the trip. See [Routing](ROUTING.md).

## Deferred

A maximum pickup distance is still not specified. It waits. It is not an open question. The operator pickup area is a setting. It is not this deferred item. See [Operator settings](../OPERATOR_SETTINGS.md). A minimum trip distance will not be built. Drivers cannot refuse a ride by trip length.

- A maximum pickup distance

## See also

- [Rider flow](RIDER_FLOW.md) — the list refresh, and the tap that re-checks the price
- [Pricing](PRICING.md) — how a driver sets a fare
- [Cancellation](CANCELLATION.md) — who is paid when a driver cancels outside the grace window, and who pays on a no-show
- [Reviews](REVIEWS.md) — rider ratings, the minimum each side sets, and the automatic 1-star review
- [Return hold](RETURN_HOLD.md) — going offline during a return, and what that forfeits
- [Ride chaining](RIDE_CHAINING.md) — a next booking while the driver is on a trip
- [Compliance modules](COMPLIANCE_MODULES.md) — background checks and insurance requirements start off
- [Operator settings](../OPERATOR_SETTINGS.md) — the check switches, the grace window, and auto-offline
- [Privacy](PRIVACY.md) — live location, the home address, standby, traffic traces, the identity key kept after deletion, and the engaged-time aggregates
- [Routing](ROUTING.md) — the navigation handoff, and GPS gaps while the app is backgrounded
- [Regional rules](REGIONAL_RULES.md) — the driver's own engaged-time totals
- [Cost engine](COST_ENGINE.md) — per-driver fixed costs, expected usage, onboarding costs, and carry-forward
- [Driver records](DRIVER_DATA.md) — ledger, identity fingerprint, and documents
- [Open questions](../OPEN_QUESTIONS.md) — standby and the waiting period, and how a return charge measures distance to home
- [Decisions](../DECISIONS.md)
