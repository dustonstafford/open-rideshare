# Operator settings

An operator might misjudge what makes fares cheapest, or might want higher fares. Settings are split into four groups so a core rule is not a knob, and so a personal choice is not left with the operator.

Legal and local rules, and market tuning, are the operator's settings. They are published in the app. Riders and drivers can compare operators and switch. Competition between operators punishes a bad setting.

Personal choices belong to the rider or the driver. Core rules are fixed in the software on every deployment.

Where this page does not have a default or a bound, the cell says TBD. Those open points are recorded in [Open questions](OPEN_QUESTIONS.md).

This is not legal advice. The operator follows the law where they carry passengers.

## Legal and local rules

The operator controls these. They are the duties of a place, and the local setup of the service that operator runs. The count of cancels in a row that takes a driver offline, the free wait before a rider no-show, and the review response window, are local setup too. These are not the market-tuning knobs further down, which stay inside tight bounds.

| Setting | Recommended default | Allowed values / range | Reason |
| --- | --- | --- | --- |
| Region | None | A contributed region, or none | A place with no contributed rules has none, and the operator selects the region they use. |
| Per-minute rate floor | 0 (no floor) | A per-minute amount the operator sets. 0 means no floor. | The operator sets this. It is not looked up from a map. A driver cannot publish a per-minute rate below it when it is above 0. It is an operator setting, not a core rule. The screen shows the notice below. |
| Per-mile rate floor | 0 (no floor) | A per-mile amount the operator sets. 0 means no floor. | The operator sets this. It is not looked up from a map. A driver cannot publish a per-mile rate below it when it is above 0. It is an operator setting, not a core rule. The screen shows the same notice. |
| Per-mile operator fee | 0 | An amount per mile the operator sets. 0 means no fee. | Charged to the rider as its own labeled line, on the price before booking and on the receipt. It counts every mile from accept to drop-off: the pickup deadhead plus the occupied ride. It is not deducted from the driver's fare, and it is not part of driver net earnings. Operator fees only cover costs. |
| Per-ride operator fee | 0 | A flat amount per ride the operator sets. 0 means no fee. | Charged to the rider as its own labeled line, on the price before booking and on the receipt. It is not deducted from the driver's fare, and it is not part of driver net earnings. |
| Cost report | Off | On or off | Optional. A periodic report of operator costs, so riders and drivers can see that the fees match those costs. The period is not set. |
| Earnings period | TBD. At most 14 consecutive calendar days. | A length the operator sets, up to 14 consecutive calendar days | Where Proposition 22 applies, the earnings check uses this period and may be an average. California Business and Professions Code section 7453 sets the maximum. |
| Pickup area | Unset | An area the operator draws, or none | Optional. A ride can be picked up only inside it. The rider's booking map shows the area, and a pin outside it cannot be requested. There is no operator drop-off area. Drop-offs can be anywhere. This is not a driver's dropoff zone. A pickup area can keep pickups inside one jurisdiction so one rate floor matches that place's minimum wage. |
| License check | TBD | On or off | Requirements differ by place, so the local operator switches this check on or off. |
| Insurance requirements | TBD | California section 5433 amounts, custom amounts, or off | The California amounts are shown as the requirement for California pickups. Off and custom amounts are for places where those requirements do not apply. When off, no driver uploads a policy, and an expired policy does not take a driver offline. The screen shows the notice below. |
| Ride-period coverage | TBD | Drivers, the operator, or a combination | Used when requirements are the California amounts or custom amounts. Who holds the primary coverage from accept until the ride is complete, or until the transaction on the app is complete, whichever is later. For California pickups that amount is $1,000,000 for death, personal injury, and property damage. |
| Waiting-period coverage | TBD | Drivers, the operator, or a combination | Used when requirements are the California amounts or custom amounts. Who holds the primary coverage while the app is on with no accepted ride, and after a ride until the next accept or log off. For California pickups those amounts are at least $50,000 per person and $100,000 per incident for death and personal injury, and at least $30,000 for property damage. |
| Background check | TBD | On or off | Requirements differ by place, so the local operator switches this check on or off. |
| Vehicle checks | TBD | On or off | Requirements differ by place, so the local operator switches these checks on or off. |
| Other built-in driver checks | TBD | On or off, for each check | Requirements differ by place, so any further check built into the software is its own switch. |
| Routing engine | Valhalla | Valhalla, OSRM, GraphHopper, or another OpenStreetMap engine the operator runs | The operator runs the engine for their service. The routing note recommends Valhalla, and names OSRM and GraphHopper as fit alternatives. This is local setup, not a fare knob. |
| Traffic feed | None | A feed the operator has the rights to use, or none | No outside feed is the default. An operator can load one for a region when they have the rights. The feed is a source of speeds, not a fare multiplier. |
| Automatic review when a driver cancels outside the grace window | On | On or off | The cancel goes on the driver's rating as an automatic 1-star review that states the reason. The operator can turn that review off. Marking it automatic is a core rule, and that label stays on. |
| Automatic review when a rider cancels | On | On or off | The cancel goes on the rider's rating as an automatic 1-star review that states the reason, in the car or not. The operator can turn that review off. Marking it automatic is a core rule, and that label stays on. |
| Cancels in a row before offline | 2 | A count the operator sets | That many driver cancels in a row put the driver offline. With the default, the first cancel shows: 1 more cancel and you'll be put offline. |
| Automatic review when a driver does not come to the pickup | On | On or off | The no-show goes on the driver's rating as an automatic 1-star review. The reason is: didn't come to pickup. The operator can turn that review off. Marking it automatic is a core rule, and that label stays on. |
| Free wait before a rider no-show | 5 minutes | A duration the operator sets | After the driver taps Arrived, the rider has this long before the driver can mark a no-show. The wait has no wait-time charge. That wait counts as Proposition 22 engaged time. How it is paid is open. See [open question 25](OPEN_QUESTIONS.md). |
| Automatic review when a rider is not at the pickup | On | On or off | The no-show goes on the rider's rating as an automatic 1-star review. The reason is: wasn't at pickup. The operator can turn that review off. Marking it automatic is a core rule, and that label stays on. |
| Review response window | 24 hours (proposed) | A duration the operator sets | After a cancel or no-show review, the person it is about has this long to Confirm, Decline, or mark N/A. Silence becomes No response. 24 hours is a proposed default. On an automatic review, that reply does not change the stars. |

For a region, the settings say which duties are on, and they hold the numbers the operator enters. The operator sets the per-minute floor and the per-mile floor. The recommended default for each is 0, which means no floor. There is no jurisdiction dataset and no automatic lookup from the pickup point. With a floor above 0, a driver cannot publish that rate below it. The floors are not a floor on the quoted total, and they are not core rules.

The floor screen shows this description:

> These Proposition 22 requirements apply only to rides picked up in California. Operators elsewhere should check their own state and local driver pay laws. Where it applies, drivers must earn at least 120% of the applicable minimum wage of the pickup location for all engaged time. That time is both the drive to the pickup and the ride itself. The pickup location's wage applies to the whole ride, even when the ride crosses a city line. Only the wage part varies by city. The per-mile amount is $0.37 per engaged mile for 2026, and it is the same statewide across all of California. The California State Treasurer adjusts that amount yearly for inflation: https://www.treasurer.ca.gov/prop-22. The check is per earnings period. You set that period. It cannot be longer than 14 days, and it may be an average across the period. Tips, tolls, and airport fees do not count. If you set these floors below this requirement, you must compensate drivers for the difference.

Reference figures for 2026, not defaults. California's minimum wage of $16.90 is $20.28 an hour at 120%, about 33.8 cents a minute. The City of San Diego's minimum wage of $17.75 is $21.30 an hour at 120%, about 35.5 cents a minute. The mileage amount does not change between those places: $0.37 per engaged mile for 2026. The [California State Treasurer](https://www.treasurer.ca.gov/prop-22) adjusts it yearly for inflation. The rest of the legal source is in [Regional rules](design/REGIONAL_RULES.md). This is not legal advice.

An operator who wants every pickup inside one wage jurisdiction can draw a pickup area. That area limits pickups only. There is no operator drop-off area. Drop-offs can be anywhere. A driver's dropoff zone is a separate personal setting and only affects the return charge.

An engaged-time tracker runs for every driver. The operator cannot turn it off. It is the reference when the rate floors are 0, or below the legal minimum described above. For each driver and each earnings period, it records engaged minutes and engaged miles from acceptance through drop-off, tagged by the pickup location, and net earnings. Net earnings exclude tips, tolls, airport fees, and cleaning fees. The operator's reference report computes the Proposition 22 floor for California pickups, compares it with net earnings on those pickups, and shows any shortfall to pay by the next period. The operator supplies each California pickup place's applicable minimum wage for that report only. Those entries do not change the rate floors. A driver can see their own totals. See [Regional rules](design/REGIONAL_RULES.md) and [Privacy](design/PRIVACY.md).

The insurance screen shows the California amounts as the requirement for California pickups. The operator can use those amounts, set custom amounts, or turn the requirements off. Off and custom amounts are for places where the California requirements do not apply. No recommended default is set. When the requirements are on, the screen has one choice for the ride period and one choice for the waiting period. Each choice is drivers, the operator, or a combination. The screen shows this description:

> The amounts in this notice are the requirement for rides picked up in California. They come from California Public Utilities Code section 5433, as amended by SB 371, effective January 1, 2026: https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433. Most US states have their own transportation network company insurance laws. You must check the law where you operate. Operating without adequate coverage exposes you and your drivers to personal liability. This is not legal advice. Where the California requirements do not apply, you can turn these requirements off or set your own amounts. When they are off, drivers do not upload a policy, and an expired policy does not take a driver offline. The ride period runs from accept until the ride is complete, or until the transaction on the app is complete, whichever is later. Primary coverage for that period is $1,000,000 for death, personal injury, and property damage. You choose whether drivers provide it, you hold it, or the two are combined. The waiting period is while the app is on and no ride is accepted, and after a ride until the next accept or until the driver logs off. Primary coverage for that period is at least $50,000 per person and $100,000 per incident for death and personal injury, and at least $30,000 for property damage. You choose whether drivers provide it, you hold it, or the two are combined. Under the California amounts, two coverages are yours no matter which of those choices you make. Excess coverage of at least $200,000 per occurrence applies to the waiting period. Uninsured and underinsured motorist coverage is $60,000 per person and $300,000 per incident while a passenger is in the vehicle. A driver policy counts only if you verify that it is maintained and that it is written to cover transportation network company use. A personal auto policy does not qualify. If a driver policy lapses or ceases, you must cover the claim from the first dollar. If you rely on driver policies, you still need backup coverage.

When the requirements are off, drivers do not upload proof, and an expired policy does not take a driver offline. When the operator sets custom amounts, those amounts replace the California figures, and the per-period choice still applies. When a choice requires a driver policy, the driver uploads proof: the insurer, the policy number, the coverage limits for each period, the transportation network company endorsement, and the expiry. The operator verifies that proof. An unverified upload does not count. The app tracks the expiry and reminds the driver and the operator before it. If the required verified policy expires, the driver is put offline until the operator verifies a renewal. There is no money penalty and no star penalty. A driver cannot go online while a required policy is missing, unverified, or expired. What those operator policies cost, and whether per-mile or usage-based options exist for small operators, is [open question 26](OPEN_QUESTIONS.md). The legal source is in [Regional rules](design/REGIONAL_RULES.md).

Operator fees only cover costs. The operator sets a per-mile fee and a flat per-ride fee. The recommended default for each is 0, and 0 is allowed. Both are charged to the rider as separate labeled lines on the price before booking and on the receipt. They are not deducted from the driver's fare. A percentage of the fare, and a fee charged to a driver to be online, are core rules against those charges. The operator may turn on an optional periodic cost report so riders and drivers can see that the fees match costs. The per-mile fee counts every mile from accept to drop-off, the pickup deadhead plus the occupied ride. See [Pricing](design/PRICING.md).

## Personal choices

The rider or the driver controls these. The operator does not. Sorting, and the maximum wait used when sorting by cheapest fare, are personal choices too. [Rider flow](design/RIDER_FLOW.md) describes them. No operator default applies, so they are not given a row here.

| Setting | Default | Who sets it | Reason |
| --- | --- | --- | --- |
| Per-mile rate | None | Driver | The driver sets the rate. The calculator suggests one. There is no shipped rate. The rate cannot go below the operator's per-mile floor when that floor is above 0. |
| Per-minute rate | None | Driver | The driver sets the rate. The calculator does not suggest one. The rate cannot go below the operator's per-minute floor when that floor is above 0. |
| Minimum fare | Unset | Driver | Optional. When it is set, the quoted total is at least this amount. It is separate from the operator's rate floors. How a base fee relates to this minimum is open. See [open questions](OPEN_QUESTIONS.md). |
| Dropoff/idle geofence | None | Driver | The usual return target is the nearest edge of this zone. The rider pays only the extra distance. No default zone is given. This is the driver's own zone. It is not the operator's pickup area, and it does not limit where a rider may be dropped off. |
| Ride chaining | Off | Driver | Opt-in. While on a trip, the driver can be booked for a next pickup near the coming dropoff. It stays off until the driver turns it on. |
| Chaining radius | TBD | Driver | The driver chooses how far from the dropoff a next pickup may be. No radius is given. |
| Minimum rating | TBD | Rider, and driver | Each person sets the lowest rating they will accept. No starting value is given. |
| Accept new drivers | On | Rider | A new driver bypasses the rider's star minimum and is shown only when this is on, so a newcomer can get a first ride. |
| Accept new riders | On | Driver | A new rider bypasses the driver's star minimum and is auto-accepted only when this is on, so a newcomer can get a first ride. |
| Clock-off time | Unset | Driver | Optional. The driver is not offered a ride that would get them home after this time. It can be set or changed while online. There is no maximum trip distance or duration. |
| Home address for clock-off | Unset | Driver | Used for the clock-off check and for heading home. It is personal data. The aim is to keep it on the driver's device. How those checks stay private is open. |
| Heading home | Off | Driver | When on, the return charge and the hold use the saved home address instead of the zone, with the same extra-distance rule. It does not turn on by itself, including near clock-off. It does not filter rides. There is no daily cap. |

## Market tuning

The operator may adjust these only inside tight bounds around a tested default. Auto-tuning moves the same knobs toward a goal measured from real paid trips, and it stays inside those same bounds. See [Auto-tuning](design/AUTO_TUNING.md). Tuning waits until the network has enough completed paid trips. That count is TBD. Below it, the network keeps the defaults. What is still open is [open question 15](OPEN_QUESTIONS.md).

| Setting | Default | Allowed range | Reason |
| --- | --- | --- | --- |
| Partial-pay exponent k | 2 | 1.25 to 4 | Partial pay is the part's charge times progress to the power k. k is greater than 1, so the final stretch of a return counts the most. Halfway back at the default earns 25% of that part. Auto-tuning matches k to how the chance of a booking rises as a driver gets closer to their zone, inside this range. See [Return hold](design/RETURN_HOLD.md). |
| Traffic cushion | TBD | TBD | A percentage of the predicted return drive time. It sets the hold's deadline only. It does not change the amount held. Auto-tuning uses the smallest percentage that does not make out-of-zone dropoffs get canceled more often than other rides. The percentage and the hard limits are not set. |
| Decline grace window | 45 seconds | TBD | The driver gets a short chance to decline a ride that auto-accepted. Auto-tuning sets the length just past how long drivers take to decline. The percentile is TBD. The operator may move the length only inside tight bounds around 45 seconds. Those bounds are not set. |
| Reviews before a user is no longer new | TBD | TBD | A user counts as new until they reach this count. No count is given, and no bounds are given. Auto-tuning of this count is deferred. |

## Core rules

These are fixed in the software. An operator cannot change them, and they are not a rider's or a driver's setting.

| Rule | What is fixed | Reason |
| --- | --- | --- |
| Price locks on booking | The quoted total locks when the rider books. A booked trip keeps that total. | The rider keeps the price the booking locked. A chain can still take the return charge off, or cut it to progress already made. See [Ride chaining](design/RIDE_CHAINING.md). |
| 30-second delay | A price change, or going offline, takes effect after 30 seconds. | The delay lines up with the rider list refresh. |
| Tap-time price re-check | At the tap, the app re-checks the driver's current price. If it changed, the rider sees the new price before confirming, and the price locks on confirm. | The re-check covers network lag. |
| Return pay follows real progress | A return charge is paid only for progress the driver made, using the closest point reached during the hold. The unearned part is released to the rider. | Driving in circles, or driving away, earns nothing. See [Return hold](design/RETURN_HOLD.md). |
| Automatic reviews are labeled | An automatic review is clearly marked as automatic. The label cannot be turned off. | The label keeps it distinct from a review a person wrote. The operator can still turn the review itself off. That switch is above. |
| No platform surge | The platform does not raise or lower the fare. Drivers change their own rates. | Drivers moving their own prices is what replaces surge. |
| Return tests leave the rider's price | A test may change only how a driver earns the return charge, and only during the drive back toward the start distance, to the zone or toward home. It never changes the rider's quoted price, before the ride or during it. The hold never exceeds the quoted return charge. Testing is disclosed in public. | The return is where a test can learn. The price the rider locked is not a test. |
| No in-grace money or star penalty | A cancel inside the grace window has no money penalty and no star penalty. There is no automatic review and no rating from the other person. The operator cannot add one. | Drivers set their own trade-offs. A charge or a star hit for declining would push them to take a specific ride. |
| Cancel and no-show stars a person wrote | A rating a person wrote after a cancel or a no-show counts toward stars only when the other person confirms it or does not respond. A Decline or an N/A does not count toward stars or star minimums. It stays visible with no stars, and it shows both sides. N/A is treated like Decline for now. | Silence should not hide a review a person wrote. A declined one should not move the star average. |
| Automatic reviews always count | An automatic 1-star review always counts toward stars and star minimums. Decline or N/A does not remove it. It is removed only when the app's own logs back up a glitch, such as a recorded GPS outage, an app crash, or a routing error. | The person being rated would otherwise decline every automatic review. The review rests on recorded facts. |
| Mutual cancel | Either person can propose canceling together, before pickup or during the ride. It happens only if the other accepts. There are no reviews. Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates, with no return charge. | Both people agreed to stop. The pay during a ride covers the driving already done. |
| No acceptance rate | An acceptance rate is not shown on a profile and is not a rider filter. | A published rate would push drivers to accept rides they do not want. In California, Proposition 22 is the example of a rule against requiring specific rides. This is not legal advice. |
| No skip control for an out-of-zone dropoff | A driver has no switch to skip a dropoff outside their zone. | The return charge pays for the drive back. |
| Auto-offline has no lockout | Auto-offline takes the driver offline. The driver taps back online themselves, whenever they want. When insurance requirements are on, a required policy that is missing, unverified, or expired keeps the driver offline until the operator verifies it. When those requirements are off, an expired policy does not. | The software stops offering rides. Coming back online is the driver's own tap, except while a required policy is not verified. |
| No-show charges | A driver no-show charges the rider nothing, and the driver is not paid. A rider no-show charges the driver's per-mile rate times the miles of the empty drive to the pickup, plus the driver's per-minute rate times the predicted minutes of that drive. There is no wait-time charge and no fee. The driver can tap Arrived only when GPS shows them at the point they chose. If the driver leaves the pickup area before the wait ends, the rider pays nothing. | The rider no-show charge covers the drive the driver already made, in miles and minutes. It is not a penalty. A driver who does not come is not paid. A driver who leaves the wait is not paid for it. How the free wait is paid under Proposition 22 is open. See [open question 25](OPEN_QUESTIONS.md). |
| Live location is limited | From booking until pickup, the driver and the rider share live location with each other. Sharing stops when the ride starts or is canceled. Live location is the most sensitive data handled, and it must be minimized. | The share is so the two people can meet. It does not run before booking, and it does not run after the ride starts or is canceled. |
| The driver chooses the pickup point | The driver sees the rider's pickup pin and the rider's live location, and chooses which to drive to. Arrived counts at that one. | A rider walking toward the car should not block Arrived. |
| Return is the extra distance | The rider pays a return only for how much farther the dropoff is than the driver already was. The result is never below zero. A driver who started inside the zone has a start distance of 0. The hold is earned by getting back to that start distance. | The rider pays for the extra drive the trip adds. A ride that ends closer has no return charge. |
| Heading home has no cap and no filter | Heading home does not turn on by itself. It does not limit which rides are offered. There is no daily cap. | The driver chooses when the return target is home. The mode is not a shift limit. |
| No operator drop-off area | An operator cannot draw an area that limits drop-offs. Drop-offs can be anywhere. | The pickup area limits only where a ride may start. A driver's dropoff zone is separate and only affects the return charge. |
| Engaged-time tracker | Always on. For each driver and each earnings period, the software records engaged minutes, engaged miles, the pickup location, and net earnings. The operator's reference report shows any Proposition 22 shortfall. A driver can see their own totals. The record is aggregates, not a location trail. Operator fees charged to the rider are not part of those net earnings. See [Regional rules](design/REGIONAL_RULES.md). | The period comparison has to be available when the rate floors are 0 or below the legal minimum. The record does not keep a route. |
| No percentage of the fare | The operator cannot take a percentage of the fare. | Operator costs scale with miles and rides, not with the size of the fare. The allowed fees are the per-mile fee and the flat per-ride fee. |
| No driver fee to be online | The operator cannot charge a driver a subscription, or any other fee, to be online. | Operator fees are charged to the rider. They are not deducted from the driver's fare. |
| Expired required policy | When insurance requirements are on, a driver whose required verified policy is missing, unverified, or expired is offline until the operator verifies a renewal. There is no money penalty and no star penalty. When the requirements are off, this rule does not run. | The driver comes back online after that verification. Under the California amounts, a lapse still leaves the operator covering a claim from the first dollar. |

## Deferred

The pickup area is a setting, above. The driver's dropoff zone is a personal choice, above. A maximum pickup distance still waits. It is not an open question. See [Driver flow](design/DRIVER_FLOW.md).

- A maximum pickup distance

## See also

- [Pricing](design/PRICING.md) — rates, the quote, the operator fees, and empty drives
- [Auto-tuning](design/AUTO_TUNING.md) — the goal for each market-tuning setting
- [Return hold](design/RETURN_HOLD.md) — k, the traffic cushion, and partial pay
- [Ride chaining](design/RIDE_CHAINING.md) — the opt-in and the radius
- [Driver flow](design/DRIVER_FLOW.md) — checks, the grace window, and going offline
- [Rider flow](design/RIDER_FLOW.md) — the pickup area on the booking map
- [Regional rules](design/REGIONAL_RULES.md) — the region, the rate floors, the engaged-time tracker, and transportation network company insurance
- [Routing](design/ROUTING.md) — the engine and traffic feeds
- [Reviews](design/REVIEWS.md) — ratings, new users, and automatic reviews
- [Cancellation](design/CANCELLATION.md) — the rule outside the grace window
- [Privacy](design/PRIVACY.md) — live location until pickup, and the engaged-time aggregates
- [Vision](VISION.md) — the four groups, as a design principle
- [Open questions](OPEN_QUESTIONS.md) — defaults and bounds this page marks TBD
- [Decisions](DECISIONS.md)
