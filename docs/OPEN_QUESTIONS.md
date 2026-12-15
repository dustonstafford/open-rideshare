# Open questions

These questions are unresolved. They are written down so contributors know where thinking is still needed. Please read the [decisions log](DECISIONS.md) before proposing an answer. A proposal should fit the choices already made.

Practical experience is welcome, whether you have run a local service, organized a driver cooperative, or worked from the published rules of a city or state.

## 1. How do operators fund their costs?

Decided. No redistribution of costs, with one bounded exception. The operator passes each driver's own cost through to that driver at cost. An optional operator margin defaults to 0% and cannot exceed 5% of the fare before the margin. Drivers do not subsidize each other. A balance a driver leaves behind, or a cost that cannot be attributed to a driver, becomes an operator cost. The operator can apply that cost to rides as a labeled line. That exception is question 44. The cost of that driver's insurance gaps follows the per-driver split. A driver whose verified policy covers those gaps owes nothing for them. The operator collects every pass-through on fare lines, by usage. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. Fare collection uses a per-mile amount, a per-minute amount, a per-ride amount, and a percentage of the fare. Those amounts are the operator line. The driver line is separate. The booking view shows each option's total fare, the make and model, and the time timeline, and does not show the split. The receipt after the ride shows where the amount charged went. A shared cost is split by the usage that matches what it covers, and each driver's share is collected on that driver's fares. A percentage uses the base the bill names. See [Pricing](design/PRICING.md) and [Operator settings](OPERATOR_SETTINGS.md).

For the per-mile component and the per-minute component, the operator chooses the span. The suggested default is from accept through drop-off. The operator may include the billed return. That is question 27. How a charge to the driver affects the Proposition 22 check in California is decided in question 28. It is a conservative default, not legal advice.

## 2. How is the network run?

Decided. Each operator runs its own lightweight server (Supabase plus the self-hosted services). Costs pass through at cost, with no redistribution. Trust stays: verified identity, proof of insurance, and ratings. A design with no operator server is not the architecture.

## 3. How do riders and drivers find each other?

Decided. The operator's server holds the request and the drivers who are online. The rider app and the driver app talk to that server. A phone still cannot keep sharing location after the page is in the background. That limit is already in the routing note. It is not a second way to find a trip.

## 4. How do payments work?

Partly decided. The operator is the payment middleman through Stripe Connect. The operator's account is the platform account. Each driver is a connected account, and a fleet is paid through the same collection. The processor collects what the rider pays and pays the driver or the fleet. The driver's fare stays separate from a pass-through the rider pays. Drivers and fleets are paid when the rider's payment succeeds. A daily batch and a weekly batch are not the payout. The app calls four payment operations, and Stripe Connect is the default implementation. Another provider can implement the same operations. The card fee on a short ride is accepted and passed to the rider. See [Payments](design/PAYMENTS.md). A chargeback or a refund after that payout is [question 108](#108-how-is-a-chargeback-or-a-refund-handled-after-the-payout). The processor fee for paying out immediately is [question 109](#109-who-pays-the-processor-fee-for-paying-out-immediately). The [cancellation note](design/CANCELLATION.md) settles who is charged when a rider or a driver cancels. A driver who cancels inside the auto-accept grace window is covered in [Driver flow](design/DRIVER_FLOW.md). A return charge is held as pending until the driver earns it. What is earned, and what is released to the rider, is settled in [Return hold](design/RETURN_HOLD.md). Whether the operator may instead hold rider funds and pay drivers from the operator's own account is question 59. That question needs a lawyer.

## 5. How do trust and safety work?

Verified identity, proof of insurance, and ratings are already in scope, as recorded in the [decisions log](DECISIONS.md). Who may write a review of a driver after a trip is settled in [Reviews](design/REVIEWS.md): only a rider who finished a trip with that driver. A cancellation can also leave an automatic 1-star review, marked as automatic. Riders have ratings, built the same way as driver ratings. Drivers do not browse them. Each side sets a minimum, and that minimum does the matching. See [Reviews](design/REVIEWS.md). Whether riders get a cancel grace window is question 11. Someone who is still new bypasses the star minimum and is allowed or excluded by a separate accept-new toggle, which defaults to on. How many reviews end that new period is question 12. No starting minimum is recorded. That is question 13. Whether the software requires a license check or a background check is a switch the operator sets. There is no switch for a vehicle year, a vehicle age, a make, a model, a door count, or a driver age. See [Driver flow](design/DRIVER_FLOW.md). The background check module and the insurance requirements module start off. Which way the license switch starts is question 10. When the insurance module is on, each driver's split follows that driver's verified policy. See [Compliance modules](design/COMPLIANCE_MODULES.md) and [Regional rules](design/REGIONAL_RULES.md). What operator policies cost is question 26. Still open is how background checks, bans, and incident response work for an operator running its own server. Licensed local operators and driver cooperatives run that trust layer themselves. Where reviews are stored, and who moderates them, is question 9.

## 6. Which platform comes first?

Not decided. The current client is the web app in `apps/web`. An operator can wrap that same build with Capacitor and publish it to the Apple App Store or Google Play. Driver background GPS is web-only for now. A separate native codebase is not part of this design. See [Operator app](OPERATOR_APP.md) and [Routing](design/ROUTING.md).

## 7. What is the tech stack?

Partly decided. The default data path is Supabase: Postgres, Auth, and Storage. Sign-in is Supabase Auth. Email and Google are the defaults. Google uses an OAuth client the operator owns. Phone SMS sign-in needs a paid SMS provider. Self-hosted Supabase has no license fee. Hosted prices are on the pricing page and are not a claim that a hosted plan is free. Routing is a separate service the operator runs. It does not run inside Supabase. Firebase Auth, Firestore, Cloud Storage, and Secret Manager stay an example. The Spark plan cannot use Cloud Storage or Secret Manager, and phone SMS authentication needs Blaze. The example does not say any of those services is free. See [Self-hosting](design/SELF_HOSTING.md), [Driver records](design/DRIVER_DATA.md), and [Routing](design/ROUTING.md). The client platform is still question 6. Each operator runs the server. That is decided in question 2. The web app in `apps/web` is the current client.

## 8. What is the final name?

Open Rideshare is a working name. The permanent name is undecided.

## 9. Where are reviews stored, and who moderates them?

A rating or a written review of a driver can come from a rider who completed a trip with that driver. A rider's rating is the same kind of record: reviews from drivers after a completed trip, plus automatic reviews. A cancellation can also leave an automatic 1-star review, marked as automatic. That is decided in [Reviews](design/REVIEWS.md). An automatic 1-star review is removed only when the app's own logs back up a glitch. That is also decided. What is still open is where the operator keeps those reviews, and who can take one down besides that glitch rule.

## 10. What is the recommended default for each driver check?

License, background check, and any other driver check that is not an age or a vehicle limit are built into the software. Each of those is optional. The local operator switches it on or off, because requirements differ by place. See [Driver flow](design/DRIVER_FLOW.md).

There is no operator setting for a vehicle year, a vehicle age, a make, a model, a door count, or a driver age. No region can set a vehicle-age limit. A region can include the other legal minimums, and those minimums cannot be edited. The California region is in [Regional rules](design/REGIONAL_RULES.md).

The background check is decided. It is a compliance module. The selected region turns it on when that place's law requires it. `us-ca` turns it on. `none` leaves it off. The region does not fill a validity length. The operator enters that. License checks, and any other driver check that is not an age or a vehicle limit, still have no on or off default. [Operator settings](OPERATOR_SETTINGS.md) marks those TBD.

Insurance requirements are a module too. The selected region turns it on when that place's law requires it. `us-ca` turns it on. `none` leaves it off. The region does not fill the amounts. When it is on, the operator defines policies by attributes and the required types and limits for each period, or applies the California section 5433 example for those amounts. The amounts are not a default. The fallback chain is the driver's verified policy, then the operator's policy, then a block for that period. The older accept, require, or always-provide choice is a shortcut for that chain. No default is recorded for the shortcut. Unknown verification counts as not covered. See [Compliance modules](design/COMPLIANCE_MODULES.md) and [Regional rules](design/REGIONAL_RULES.md).

## 11. Do riders get a cancel grace window?

A driver has a decline grace window. See [Driver flow](design/DRIVER_FLOW.md). A rider who cancels is charged the fare only when they are already in the car, and receives an automatic 1-star review either way. See [Cancellation](design/CANCELLATION.md). Whether the rider also gets a grace window is undecided.

## 12. How many reviews end the new-user period?

A rider or a driver counts as new until they reach a number of reviews. While they are new, the other side's accept-new toggle decides the match, and the star minimum does not. See [Reviews](design/REVIEWS.md).

That number is a market-tuning setting. The operator may adjust it only inside tight bounds around a default. The default is 5 reviews. The bounds are still not recorded. [Operator settings](OPERATOR_SETTINGS.md) records the default and leaves the bounds TBD. Auto-tuning of this count is deferred. See [Auto-tuning](design/AUTO_TUNING.md) and the decisions log.

## 13. What is the starting minimum rating?

Each person sets the lowest rating they will accept. That minimum is their own setting, not an operator setting. Four stars is an example someone might choose. It is not a default. No starting value is recorded. [Operator settings](OPERATOR_SETTINGS.md) marks it TBD under personal choices.

## 14. Do empty drives use a separate per-mile rate?

The rider pays for the drive to the pickup, and for the extra distance of a return. See [Pricing](design/PRICING.md).

The pickup drive uses the driver's own per-mile rate and the driver's own per-minute rate. A separate pickup rate is not used.

Whether the return is charged per minute as well as per mile is question 16.

If the return is charged per mile, whether that charge uses the driver's normal per-mile rate, or a separate return rate, is not decided. The same question covers a per-minute rate if the return has a time part.

## 15. What is still open in auto-tuning?

The approach is decided. Each market-tuning setting has its own goal, measured from real paid trips. The safety rules, the cushion target, the goal for k, and the goal for the grace window are in [Auto-tuning](design/AUTO_TUNING.md).

Still open:

- How many completed paid trips are required before a network is tuned. Below that count the network keeps the defaults. No count is recorded.
- How large a step a change may take. The step is small, and a setting changes at most once a week. No step size is recorded.
- Which percentile of decline times sets the grace window. The window is tuned to just past how long drivers take to decline. The percentile is TBD.
- The traffic cushion percentage, and the hard limits around it. The goal is decided. The cushion is a percentage of the predicted return drive time, and it sets only the deadline. See [Auto-tuning](design/AUTO_TUNING.md). The percentage and the limits are not set.
- How much recent data is required before the cushion steps down. No count is recorded.

Tuning the new-user review count is deferred. It is not one of the gaps above. It will be reconsidered later.

## 16. Are empty drives charged per mile only, or per mile and per minute?

Half decided. The pickup empty drive is charged per mile and per minute, both at the driver's own rates. See [Pricing](design/PRICING.md) and the [decisions log](DECISIONS.md).

Still open: whether the empty return drive also charges per minute. The mile part of a return is the extra distance only. If a time part is charged, it uses that same extra-only rule.

The [return hold](design/RETURN_HOLD.md) assumes a time part exists on the return, so partial pay has a minute side to measure. That assumption is not confirmed.

## 17. How are the distance part and the time part of a return weighted?

Decided for now. The parts are weighted in proportion to the driver's own per-mile rate and per-minute rate, not a fixed 50/50. See the [decisions log](DECISIONS.md) and [Return hold](design/RETURN_HOLD.md). Revisit it when driver rate-setting is designed. That note is under Future driver rate-setting, below.

## 18. Is return time progress predicted drive time, or minutes spent?

Decided. Time progress is predicted remaining drive time from the routing engine. It is the prediction at the closest point, compared with the prediction at the dropoff. It is not the minutes the driver has spent. Driving slowly does not earn more. See the [decisions log](DECISIONS.md) and [Return hold](design/RETURN_HOLD.md).

Whether a return time part is charged at all is still question 16. The pickup time part is decided.

## 19. What are the exact thresholds for a driver no-show?

After booking, the app uses GPS to check whether the driver's predicted arrival is shrinking. See [Driver flow](design/DRIVER_FLOW.md). If the driver has not started toward the point they chose within about 2 minutes, or the predicted arrival slips well past the quoted pickup time, the rider can rebook and the driver is put offline. About 2 minutes is a proposed default. The exact thresholds are not set. That includes how far past the quoted pickup time counts.

## 20. How does the clock-off check keep the home address private?

A driver can save a home address and a clock-off time. The driver is not offered a ride that would get them home after that time. See [Driver flow](design/DRIVER_FLOW.md).

The home address is personal data. The aim is to keep it on the driver's device and do the check there, or to send only the travel-time estimate the check needs. How that is done is open.

Heading home uses the same address for the return charge. See [Driver flow](design/DRIVER_FLOW.md). That charge needs a privacy-preserving distance computation. The rider should not learn the driver's home. How to compute that distance is open.

## 21. How is a disputed no-show handled?

A driver taps Arrived only when GPS shows them at the point they chose, the rider's pin or the rider's live location. A driver no-show is also read from GPS. See [Driver flow](design/DRIVER_FLOW.md) and [Cancellation](design/CANCELLATION.md). GPS can drift, and the pickup pin can be wrong. How a dispute about that is handled is open.

## 22. What if the rider moves far from the pickup pin?

The driver sees the rider's pickup pin and the rider's live location, and chooses which one to drive to. See [Driver flow](design/DRIVER_FLOW.md). What to do when the rider moves far from the pin is open. No distance is set.

## 23. How does a safety report work?

Partly decided. A cancel in the middle of a ride that is about safety uses a safety report. It is not a star rating. The network default flags the report for operator review and leaves the account active. The person who was reported can appeal, and the operator reviews the appeal. If the operator applied the California preset, a zero-tolerance complaint suspends the driver when it is filed, pending investigation. Decision 13-09-045, Safety Requirement D, part 3, and General Order 157-E part 11.04 say the company shall promptly suspend the driver for further investigation. An emergency button calls 911 and shares the live trip with a contact the rider chose. See [Operator signals](design/OPERATOR_SIGNALS.md). This is not legal advice.

After a mutual cancel, either person can report that the cancel was pressured. That report is not a review. How it is sent is open.

## 24. Should a profile show how often someone declines reviews?

A person can Decline a cancel or no-show rating that another person wrote. That Decline keeps the review off the star average. See [Reviews](design/REVIEWS.md). Whether the profile shows how often they decline the reviews they get, so the dodging is visible, is open.

## 25. How is the free pickup wait paid when it counts as engaged time?

Decided. Each driver sets a free pickup grace. The default is 2 minutes. The range is 0 to 5. Riders see it on the fare list before they book. The wait clock starts when the driver is at the pickup pin, and not before a scheduled ride's booked time. After the grace, waiting is a Pickup wait driver line at that driver's per-minute rate. The quote does not include it, because the wait is not known at booking.

A rider can buy 2, 5, or 10 more minutes during the grace or the paid wait. The sheet shows the price first, which is the driver's per-minute rate times those minutes. The driver sets the maximum extra a rider can buy. The default is 10 minutes. The range is 0 to 20. At 0 the button is hidden. There is no per-request approval. The purchase pushes the no-show cancel point back by those minutes. The rider pays only the minutes actually waited. If they get in early, unused extra minutes are not charged.

A rider no-show still has no wait fee. The operator's no-show wait stays 5 minutes, and Pickup wait is $0 when the ride ends that way. The rider pays only the empty pickup drive. See [Cancellation](design/CANCELLATION.md).

The grace minutes stay unpaid. For a human driver they are still engaged time. How unpaid grace, a cancel, and a no-show sit under a wage floor is question 49. Billed Pickup wait minutes are rider-paid and are not added again into the operator's engaged-minute scopes. An autonomous trip can bill Pickup wait. It still emits no engaged-time interval. The rate assistant puts the driver's grace minutes into the suggested minimum, together with loading and turnaround. Minutes billed as Pickup wait are not in that minimum. This is not legal advice.

## 26. What do operator transportation network company policies cost?

An operator who holds the coverage, or who keeps backup coverage because a driver policy can lapse, has to buy that insurance. Published minimum premiums and other estimates are in [Insurance](design/INSURANCE.md). They are estimates, not quotes. A price a broker would actually charge a small operator is still open. Getting quotes from two or three brokers is question 63. The coverage amounts and the per-period choice are already decided. See [Regional rules](design/REGIONAL_RULES.md). This is not legal advice.

## 27. Which miles and minutes do the per-mile and per-minute pass-throughs count?

Decided, for manual fee entry. The operator chooses the span for the per-mile pass-through and the span for the per-minute pass-through. The suggested default for each is from booking, when the ride is accepted, through drop-off. That span is the pickup deadhead plus the occupied ride. The operator may instead include the billed return. That choice covers miles after drop-off: the billed return miles are included only when the operator selects that wider span, and the per-minute component then includes the minutes of that return.

On the default path, the cost engine supersedes that choice. It counts the miles or minutes that incur the cost. Ride-period insurance uses the miles from accept to drop-off. A per-mile component is charged on each mile in the period or condition it covers, such as on-trip miles only. Miles outside that condition are not charged and are not used to average the rate. A per-minute component for engaged time follows the same rule for each engaged minute. An app-on or waiting-period bill is converted into engaged-mile and engaged-minute rates. Online idle time is not tracked. The span choice above applies only while manual fee entry is on. See [Cost engine](design/COST_ENGINE.md) and [Pricing](design/PRICING.md).

## 28. Do operator charges to the driver reduce net earnings for the Proposition 22 guarantee?

Decided, as a conservative default. This is not legal advice. Operators should confirm it with counsel.

[Business and Professions Code section 7453(d)(3)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) defines net earnings as all earnings received by an app-based driver. Section 7453(a) says the net earnings floor cannot be reduced. The statute says nothing explicit about fees the network charges drivers.

While the driver wage module is on, the driver line is the driver's earnings and the operator line is excluded. The California figures are an example preset, not a module that turns itself on. The comparison below is the conservative reading when that module is on, including when the operator applied the California preset. There is no monthly subscription to subtract. An operator charge taken from the driver line would still be subtracted before the comparison with the floor. The design has no such charge. Operator costs are rider-paid fare lines. The earnings period is at most 14 consecutive calendar days. The operator line is not driver earnings and is not taken out of the driver line. That is the same kind of exclusion as the customer pass-throughs in section 7453(d)(3)(A).

In California, a charge taken from a driver whose earnings are at or below the floor recovers nothing, because the top-up rises by the same amount. The operator line does not reduce the driver's earnings. Outside California, no Proposition 22 adjustment applies. See [Regional rules](design/REGIONAL_RULES.md) and [Pricing](design/PRICING.md).

## 29. Do California rules require specific fare disclosure or receipt contents for riders?

Partly decided. Extra notices on the receipt are an operator setting. If the operator applies the California preset, the receipt includes the zero-tolerance notice and how to report, from General Order 157-E part 11.04. The NIST Handbook 44 section 5.60 field list is optional and off until the operator turns it on. Other fare-disclosure contents are still not decided. This is not legal advice.

The booking view is a core rule. Each option shows only the total fare, the car's make and model, and the time timeline. It does not show a driver line or an operator line. There is no setting to add that split. See [Rider flow](design/RIDER_FLOW.md) and [Pricing](design/PRICING.md).

A receipt is always available after the ride. It shows any return-hold release as a discount, and a cent-by-cent breakdown of the amount charged. Extra notices are an operator setting. The California preset adds the zero-tolerance notice. Do not put that notice on the booking view. Other contents the law might require are still not decided.

## 30. What data estimates the expected return-hold release for Best Match?

Not decided. A planned Best Match ranks ride options by the upfront total minus the expected portion of the return hold that will be released. One example is the likelihood and timing of the driver getting a next ride near the drop-off, from historical or aggregate demand. The source of that estimate is not chosen. The estimate is not an arbitrary number. It should come from measured demand, and it is a starting point. It is not a location trail of one rider. See [Rider flow](design/RIDER_FLOW.md) and [Return hold](design/RETURN_HOLD.md).

The price shown stays the total fare, the maximum that can be charged. The booking view is that total, the make and model, and the time timeline. Best Match changes order and selection only. Whether a small "likely lower" hint fits that view is also open.

## 31. Should Best Match be the default way a rider picks?

Not decided. Today a rider can use one-tap Best Match or the list. The planned rank in question 30 does not say which of those is the default. See [Rider flow](design/RIDER_FLOW.md).

## 32. Does offline standby count as the California waiting period for insurance?

Not decided. Offline standby can have the app open and the driver opted into demand notices, while the driver stays offline. The driver cannot be dispatched and cannot accept a request. The project's waiting period is while the app is on with no accepted ride, and after a ride until the next accept or log off. The design intends that standby is outside that period, because the driver is not available to receive or accept requests. The open point is whether California treats standby as logged on and available, and whether an insurer does. This note is not a coverage opinion. Counsel and the insurer have to confirm it. This is not legal advice. See [Driver flow](design/DRIVER_FLOW.md) and [Regional rules](design/REGIONAL_RULES.md).

## 33. How many standby drivers are notified, and in what order?

Not decided. During the rider's standby window, a standby driver is notified when that driver would be a top candidate if online, under the rider's settings and Best Match. The window defaults to 30 seconds. How many of those drivers are notified, and in what order, is not chosen. That is the fairness question. See [Driver flow](design/DRIVER_FLOW.md) and [Rider flow](design/RIDER_FLOW.md).

## 34. What is the default idle time before suggesting standby?

Not decided. The operator sets how long a driver is online with no requests before the app suggests offline standby. No default length is given. When a default is chosen, it comes from measured time online with no requests, and it is a starting point. The suggestion does not take the driver offline. See [Operator settings](OPERATOR_SETTINGS.md) and [Driver flow](design/DRIVER_FLOW.md).

## 35. May the booking list show a driver who is coming online?

Decided. The booking list does not show a driver who is still offline. There is no separate option for a driver who is coming online. After the rider sets the pickup and the drop-off, the rider waits a standby window. The default is 30 seconds, and the operator can change it. That length is question 36. During the window, standby drivers who would be top candidates are notified. One tap puts the driver online and shows that rider's request, with no extra screen. The driver then appears as a normal option: the total fare, the make and model, and the timeline. The time until pickup includes the time to come online. When the window ends, the rider chooses from whoever is available, or Best Match does. Nothing is booked by the window or the notice. The rider does not see an offline driver's name, car, or location. How many are notified, and in what order, is question 33. Whether the prompt is suggested only when online options are few or expensive is question 37. See [Rider flow](design/RIDER_FLOW.md) and [Driver flow](design/DRIVER_FLOW.md).

## 36. How long does an open rider request last?

Decided. The open request is a standby window. The default is 30 seconds, and that number is a starting point until measured data replaces it. The operator can set a different length. That setting is in [Operator settings](OPERATOR_SETTINGS.md). At the default, the prompt says "Wait 30 seconds for more drivers." During the window, standby drivers who would be top candidates are notified. There is no charge. When the window ends, the list shows whoever is available, and the rider picks or Best Match picks. Nothing books automatically. The rider can start another window of the same length, or cancel with no fee. See [Rider flow](design/RIDER_FLOW.md).

## 37. Should the offline-driver prompt be suggested only when online options are few or expensive?

Not decided. The standby window is shown with the list after the pickup and the drop-off are set. It can stand in place of the list when online options are missing or few. The default window is 30 seconds, and that number is a starting point. Whether the app should suggest that prompt only when the online options are few or expensive is open. See [Rider flow](design/RIDER_FLOW.md).

## 38. Should a mismatched fee unit block saving?

Decided. A percentage stays allowed when the bill itself is a percentage of a named base. Card processing names the total charged. A gross-receipts insurance component names that driver's trip fares as the insurer defines them. That insurance percentage is not a mismatch. A percentage on a cost the bill does not state as a percentage, such as a per-mile premium, is a mismatch. Saving is still allowed. The warning shows on the operator settings screen and on the public cost report, which is generated every period. Manual fee entry gets the same disclosure. The warning does not change the fee and does not block saving. See [Pricing](design/PRICING.md), [Cost engine](design/COST_ENGINE.md), and [Operator settings](OPERATOR_SETTINGS.md).

## 39. How fast do derived cost rates move from one period to the next?

Partly decided. Each period the cost engine compares what was collected in a category with the actual cost, and the next period's rate changes automatically. The move is capped. A true-up larger than what the cap allows in one period is spread over later periods on that driver's own fares. The change is forward only. No money moves between drivers, and a fare already charged is left as it was. The size of the cap, and how many periods a large true-up is spread across, are not chosen. That is question 57. See [Cost engine](design/COST_ENGINE.md).

## 40. Over how many rides is a one-time onboarding cost recovered?

Not decided. A one-time onboarding cost, such as a background check, is recovered on that driver's own first rides. Recovery is front-loaded, so the balance is paid down quickly and the window where the driver owes it stays short. Any part not collected on those rides is included in the carry-forward onto that driver's later rides. How many rides is not chosen. Each of those rides collects no more than the per-ride cap in question 53. The amount of that cap is not chosen. How much uncovered cost can roll forward is question 43. See [Cost engine](design/COST_ENGINE.md).

## 41. How much measured usage replaces a new operator's usage estimate?

Partly decided. Expected usage for a rate is a recency-weighted rolling average of actual usage of that same unit. Recent periods count more than older ones. A new operator enters a starting guess at setup. That guess is blended toward measured usage as periods accrue. A new driver starts from the network's average driver and is blended toward their own history. A stated ride count, when the driver enters one, takes the place of that average. The weights and the blend schedule are not chosen. That is question 57. See [Cost engine](design/COST_ENGINE.md).

## 42. How long with no rides before a driver is dormant?

Not decided. The operator sets the stretch with no rides after which a driver becomes dormant. No default length is given. Where the policy allows, a dormant driver is removed from per-driver costs such as an insurance roster or a per-driver premium. Reactivation is quick and may require insurance proof and the license. It is not a penalty and it does not require a minimum number of hours. Dormant is not standby. See [Driver flow](design/DRIVER_FLOW.md) and [Cost engine](design/COST_ENGINE.md).

## 43. What cap applies when a driver's uncovered cost rolls forward?

Not decided. A driver's attributed cost that was not collected in a period rolls onto that driver's later rides. The unpaid part of an onboarding cost is included. While the driver is still on the network, it does not move to another driver. No cap is given. See [Cost engine](design/COST_ENGINE.md).

## 44. Who absorbs a residual cost a driver does not cover?

Decided. Leaving with an unpaid balance is discouraged. The balance stays on the driver's verified identity, so a new account with the same identity still owes it. If the driver leaves with a balance anyway, that amount becomes an operator cost. A cost that cannot be attributed to a driver is the same kind of operator cost. The operator can apply that cost to rides through the cost engine as a labeled cost line. That line is a deliberate, bounded exception to no redistribution. There is still no fee to join, no fee to be online, and no direct bill to the driver. See [Cost engine](design/COST_ENGINE.md), [Driver flow](design/DRIVER_FLOW.md), and [Privacy](design/PRIVACY.md).

## 45. How do compliance modules work for an operator who covers more than one jurisdiction?

Not decided. Driver wage rules, insurance requirements, and background checks are modules. The selected region turns on the ones its law requires and does not fill wage or insurance amounts. The platform does not turn a module on from a GPS location. One set of values per operator is what the setup does today. Whether an operator who spans more than one place needs a separate copy of a module per region is open. See [Compliance modules](design/COMPLIANCE_MODULES.md).

## 46. What audit trail is kept when an operator changes a compliance module?

Not decided. Turning a module on asks the operator to acknowledge that they researched the rules for their place. That acknowledgement is stored with the setup. The insurance module does keep an append-only trail of verification, lapse, fallback, block, and re-verification. A record of later setting edits, such as who changed a floor, a limit, or a preset, and when, is not designed. See [Compliance modules](design/COMPLIANCE_MODULES.md).

## 47. May stacked policies meet a coverage requirement, and which one is primary to the insurer?

Not decided. This needs confirmation from counsel and from the insurer. The software treats a period as met when one verified policy, or a combination of verified policies, meets the operator's required types and minimum limits. It charges only the policy that is primary for each type, on that driver's fares. Whether a statute allows the limits to be added, and whether the insurer treats that same policy as primary, is not answered. A policy with an unknown verification status does not count. This is not a coverage opinion. See [Compliance modules](design/COMPLIANCE_MODULES.md) and [Regional rules](design/REGIONAL_RULES.md).

## 48. How often is a policy re-verified while it is still in force?

Not decided. A new upload and a lapse run verification again. A status that is unknown is treated as not covered. How often a policy that is still inside its effective and expiry dates must be re-checked, and what proof that check needs, is not chosen. See [Compliance modules](design/COMPLIANCE_MODULES.md).

## 49. How is unpaid engaged time paid on a cancel, a no-show, and the free wait when the wage module is on?

Not decided. This needs a lawyer. While the driver wage module is on, engaged time can include a cancel, a no-show drive, and the unpaid pickup grace. Question 25 decided the billed wait: minutes after the driver's grace are a rider-paid Pickup wait line, and a no-show bills none of that wait. The grace minutes are still unpaid engaged time for a human driver. How that unpaid time is handled under a wage floor is not chosen. The California figures are an example preset. They do not answer this. This is not legal advice. See [Cancellation](design/CANCELLATION.md) and [Regional rules](design/REGIONAL_RULES.md).

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

[Business and Professions Code sections 7448 through 7467](https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?lawCode=BPC&division=3.&title=&part=&chapter=10.5.&article=) are Proposition 22. [Section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) sets the floor for an earnings period. That period is a pay period the company sets, and it cannot be longer than 14 days. The section does not require a minimum on any one trip. If net earnings in the period are below the floor, the company adds the difference no later than the next earnings period.

[Section 7463(j)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7463) defines engaged time as the time from acceptance until the driver completes the request. Time after the customer cancels is not engaged time. Time after the driver abandons the trip is not engaged time. The drive to the pickup and the wait at the curb sit inside that span, so they count, unless the customer has already canceled. A rider no-show is not named. Whether that time counts is not settled.

For a pickup in the City of San Diego, section 7453(d)(1) uses 120 percent of the local minimum wage generally applicable to all industries, when that wage is higher than the state's. The [city page](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave) lists $17.75 an hour from January 1, 2026, for employees who work in the city. One hundred twenty percent of $17.75 is $21.30. The [State Treasurer](https://www.treasurer.ca.gov/prop-22) lists $0.37 per engaged mile for calendar year 2026. Whether the city employee rate is the applicable minimum wage for an app-based driver is part of this question.

On July 25, 2024, in Castellanos v. State of California, S279622, the [California Supreme Court](https://supreme.courts.ca.gov/sites/default/files/supremecourt/default/documents/m07252024%28th%29.pdf) affirmed that section 7451 does not conflict with article XIV, section 4 of the California Constitution. That conflict was the issue the court set for argument.

Seattle Municipal Code chapter 8.37, New York City's high-volume for-hire driver pay rules, and [Minnesota Statutes section 181C.03](https://www.revisor.mn.gov/statutes/cite/181C.03) are separate pay rules. This note does not restate them.

## 50. How does identity-key rotation work?

Not decided. The identity key is a keyed hash (HMAC). A secret key acts as the salt. A rotation keeps old key versions so the next login or lookup can re-hash the normalized license number, or look the fingerprint up under both the old key and the new key. Which of those the software does, and how long old keys are kept, is not chosen. See [Driver flow](design/DRIVER_FLOW.md) and [Privacy](design/PRIVACY.md).

## 51. How is a license number normalized before the identity hash?

Not decided. The hash input includes the license number and the state code. The number is put into one form before hashing, so the same license produces the same fingerprint. Uppercase, stripping spaces, and stripping punctuation are the parameters still open. The state code is included. The exact character set is not chosen. See [Driver flow](design/DRIVER_FLOW.md).

## 52. How is app-on or waiting-period per-minute insurance measured and charged?

Decided. An insurance bill for app-on time or waiting-period time, priced per minute or per hour, is converted into a per-engaged-mile rate and a per-engaged-minute rate. Those rates are collected on that driver's rides through the cost engine, and the true-up moves later rides. The software does not track online idle time. Engaged minutes, from accept through drop-off, stay recorded. This is a deliberate simplification of the cost-matching rule, so idle time is not stored. See [Cost engine](design/COST_ENGINE.md) and [Privacy](design/PRIVACY.md).

## 53. What should be done about the casual-driver price spiral from per-driver fixed costs?

Decided, except the cap amount. A per-driver fixed cost stays on that driver's own fares. The amount applied to any one ride is capped. The cap amount is an open parameter. The remainder carries forward onto that driver's later rides. The existing carry-forward and dormancy rules still apply. Front-loaded onboarding recovery uses the same per-ride cap. The rider sees the total and chooses. See [Cost engine](design/COST_ENGINE.md) and [Driver flow](design/DRIVER_FLOW.md).

## 54. May a transportation network company rely on a driver's own policy?

Not decided. While the insurance module is on, a driver covered through the operator's policy and a driver with their own verified policy can be on the same network. For each coverage type the chain is the driver's verified policy, then the operator's policy, then a block. Unknown verification counts as not covered. Whether the California Public Utilities Commission lets a permitted company rely on the driver's own policy, and what proof it requires, is not answered. The $1,000,000 ride-period case, and the words "specifically written to cover," are question 61. The California section 5433 text is an example preset. See [Insurance](design/INSURANCE.md), [Regional rules](design/REGIONAL_RULES.md), and [Driver records](design/DRIVER_DATA.md). This is not legal advice.

## 55. How long are driver documents and the deletion record kept under privacy and background-check law?

Not decided. This needs legal review. Account deletion keeps the identity fingerprint, one balance-carried entry, and the onboarding-cost record, and it deletes document files and the other ledger rows. Whether a CCPA or CPRA deletion exception covers that kept set is not answered. Whether the Fair Credit Reporting Act or the California Investigative Consumer Reporting Agencies Act requires a background-check report to be kept longer, or deleted on a set schedule, is not answered. Audit-log retention is part of the same review. This design does not assert a result. See [Driver records](design/DRIVER_DATA.md) and [Privacy](design/PRIVACY.md). This is not legal advice.

## 56. Is the driver's own premium a separate line or part of the driver's rates?

Decided. The driver's own insurance premium is not a separate fare line. The driver includes it in their own per-mile and per-minute rates. The driver line is those rates. The calculator can help the driver include the premium. When the driver's verified policy is primary for a type, the operator line carries no cost for that type for that driver. See [Regional rules](design/REGIONAL_RULES.md) and [Pricing](design/PRICING.md).

## 57. What are the weights, the cap, and the blend schedule for expected usage?

Not decided. The method is decided. Expected usage is a recency-weighted rolling average of the actual usage of that rate's own unit. A new operator's starting guess, and a new driver's network average, are blended toward actuals as periods accrue. The rate change from one period to the next is capped, and a large true-up is spread over more than one period on that driver's own fares. The weights, the cap, how the blend shifts, and how many periods a large true-up covers are not chosen. See [Cost engine](design/COST_ENGINE.md).

## 58. Is a driver's stated ride count weighted by past accuracy?

Not decided. At signup a driver may state how many rides they expect in a period. The field is optional. It seeds that driver's usage estimate in place of the network average. As actual rides accrue, the statement loses weight. Whether it is also weighted by how accurate that driver has been before is not chosen. A driver with no past rides has no accuracy to use. Overstating the count lowers early fares. The shortfall stays on that driver's later rides. See [Driver flow](design/DRIVER_FLOW.md).

## 59. If the operator holds rider funds and pays drivers itself, is that money transmission?

Not decided. This needs a lawyer. The design uses Stripe Connect. The operator's account is the platform account. Each driver is a connected account. The processor collects the rider's payment and pays the driver. Whether an operator who instead holds those funds and pays drivers from the operator's own account is a money transmitter, and whether that needs state licenses, is not answered. This design does not assert a result. This is not legal advice. See question 4.

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

[Financial Code section 2010(l)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=FIN&sectionNum=2010) exempts a transaction in which the recipient is an agent of the payee under a preexisting written contract, and delivery to that agent satisfies the payor's obligation to the payee. [Title 31 of the Code of Federal Regulations, section 1010.100(ff)(5)(ii)](https://www.ecfr.gov/current/title-31/section-1010.100), says a money transmitter does not include a person that only acts as a payment processor for a good or service through a clearance and settlement system by agreement with the creditor or seller, or that only accepts and transmits funds integral to selling goods or providing services, other than money transmission, by the person accepting and transmitting the funds. Both turn on the driver contract and on how the money moves. The higher-risk arrangements in this reading are a central platform that holds funds for several operators, and a rider wallet or credits that can be spent with more than one operator. Stripe Connect, with each operator as its own platform account, avoids those two. A lawyer should confirm the exact Connect setup. Other states have their own money-transmission statutes. This note does not survey them.

## 60. May drivers pay the occupational accident premium?

Not decided. This needs a lawyer. [Business and Professions Code section 7455](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7455) says the network company carries, provides, or otherwise makes available the occupational accident coverage. Whether a driver may pay that premium, or whether the operator has to pay it, is not answered. The recommended default is that the operator pays. See [Insurance](design/INSURANCE.md). This is not legal advice.

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

Section 7455 puts that duty on the network company. [Section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) compares net earnings the driver receives in the pay period with the floor. A premium charged to the driver would reduce those earnings. The recommended default is that the operator pays the premium and does not charge the driver. A lawyer should confirm. The question stays open.

## 61. Does the CPUC accept a verified driver policy at $1,000,000, and what does "specifically written to cover" mean?

Not decided. This needs a lawyer, and it needs the commission's own reading. Section 5433(b)(1) allows a driver policy, a company policy, or a mix for the $1,000,000 primary coverage from accept through the end of the ride. Section 5433(b)(4) says a driver policy counts only when the company verifies that it is maintained and is specifically written to cover the driver's use of a vehicle on the company's platform. What proof the commission accepts, and which policy forms meet those words, is not answered. See [Insurance](design/INSURANCE.md) and question 54. This is not legal advice.

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

[Section 5433(b)(1) and (b)(4)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433) are the verified-driver path for the $1,000,000 primary coverage in Periods 2 and 3. Section 5433(b)(2), as amended by SB 371 effective January 1, 2026, sets uninsured and underinsured motorist coverage at $60,000 per person and $300,000 per incident, and says that coverage is solely the company's obligation. Section 5433(c)(2) says the company maintains the $200,000 Period 1 excess. Section 5433(e) says that if a driver policy counted for this section lapses or ceases, the company provides the coverage from the first dollar of the claim. [General Order 115-G](https://docs.cpuc.ca.gov/PublishedDocs/SupDoc/K2211012/7825/545344341.pdf), in the text amended March 21, 2024, still lists $1,000,000 for uninsured and underinsured motorist coverage under section 5433(b)(2). A later revision of that order was not found in this check. A commission definition of "specifically written to cover" was not found. The proof the commission accepts was not found. Whether the order has been updated for SB 371 is open.

## 62. Is a risk retention group or a captive viable for a small transportation network company permit holder?

Not decided. This needs a lawyer and a broker. A captive is one way the cost note says a larger operation might insure later. Whether a risk retention group or a captive can be used by a small permit holder is not answered. This design does not assert a result. See [Insurance](design/INSURANCE.md). This is not legal advice.

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

[Title 15 of the United States Code, section 3901(a)(4)(G)](https://www.govinfo.gov/content/pkg/USCODE-2023-title15/html/USCODE-2023-title15-chap65-sec3901.htm), limits a risk retention group to liability insurance for its members, and to reinsurance of that liability for another risk retention group. Section 3901(a)(2) defines liability as legal liability for damages to other persons. The statute does not use the words uninsured motorist. That definition does not describe first-party coverage. A lawyer should confirm that an uninsured-motorist policy is outside it. Each state decides what satisfies its permit. [General Order 115-G](https://docs.cpuc.ca.gov/PublishedDocs/SupDoc/K2211012/7825/545344341.pdf), in the March 21, 2024 text, lists a licensed insurer, a non-admitted insurer under Insurance Code section 1763, a surety bond, a surplus-line broker, another plan the commission approves, self-insurance the commission approves, or a combination. It does not name a risk retention group or a captive. No commission decision accepting either for a transportation network company permit was found in this check. The [NAIC captive-insurance chart](https://content.naic.org/sites/default/files/model-law-chart-ca-80-captive-insurance-company-laws.pdf) lists California's citation as no provision, and the chart says it is not a legal opinion. [California Insurance Code sections 125 through 140](https://leginfo.legislature.ca.gov/faces/codes_displayText.xhtml?lawCode=INS&division=1.&title=&part=1.&chapter=1.5.&article=) are the Risk Retention Act, which is a different statute. This needs a broker and a lawyer.

## 63. What do two or three transportation network company brokers quote, for all periods and for Periods 2 and 3 only?

Not decided. This needs a broker. The next step is quotes from two or three brokers who write transportation network company coverage. One quote is for coverage of every period. The other is for Periods 2 and 3 only, with the driver holding a verified Period 1 endorsement. The figures in [Insurance](design/INSURANCE.md) stay estimates until those quotes exist. This is not legal advice.

## 64. Which service-animal definition binds a driver?

Not decided. This needs a lawyer. The Department of Justice rule defines a service animal as a trained dog and treats a miniature horse as a separate reasonable modification. The Department of Transportation rule, written for transit entities, includes any trained animal. California Civil Code section 54.2 names a guide dog, a signal dog, or a service dog, and people training those dogs. The CPUC fact sheet says drivers must not discriminate based on a bona fide service animal. Which of those texts binds a transportation network company driver, and whether an emotional support animal is included, is not answered. Until it is, the product accepts an animal the rider marks as a service animal, with no driver opt-out and no extra charge, and it treats an emotional support animal as a pet. This design does not assert a legal result. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md). This is not legal advice.

## 65. May a driver ask about a service animal, or refuse one that is out of control?

Not decided. This needs a lawyer. The Department of Justice rule allows two questions and allows removal when the animal is out of control or not housebroken. The app does not ask those questions and does not collect papers. It has no refusal button. Whether a driver may ask, and whether a refusal is allowed, is not answered. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md). This is not legal advice.

## 66. Must every vehicle carry a folding wheelchair?

Not decided. This needs a lawyer. The Access for All fee is described by the commission as support for people who need a wheelchair-accessible vehicle, not a folding wheelchair. The product gives the driver a flag for a folding wheelchair, defaulting to yes, and a separate flag for a wheelchair-accessible vehicle, defaulting to no. Whether the law requires every car to carry a folding wheelchair is not answered. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md). This is not legal advice.

## 67. Can a small operator meet Access for All by remitting the fee and partnering, without its own wheelchair-accessible fleet?

Not decided. This needs a lawyer. Section 5440.5 requires the per-trip fee, allows an offset for money spent on wheelchair-accessible service, and allows an exemption when the commission's service level is met. The Access Fund pays access providers. Whether remitting the fee and partnering with a local provider satisfies the company's own duty is not answered. The product, when the California example preset is applied, passes ten cents through on each completed trip, flags vehicles that are wheelchair accessible, and does not require the operator to buy a fleet. Whether the fee is still owed if the operator does not apply that preset is part of the same question. This design does not assert a legal result. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md). This is not legal advice.

## 68. Is the pet fee a flat amount?

Decided. The pet fee is a flat amount for the ride. The driver sets it. The default is 0. It is driver money, inside the quoted total, and it locks on booking. It is never charged for a service animal. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md).

## 69. How is a disputed pet cleaning charge handled?

Decided. The driver sets a per-ride cleaning cap. The default is unset, which means no cleaning charge can be applied. When a cap is set, the rider sees it before booking, next to the locked fare, and it locks with the booking. The most that pet ride can charge is the locked fare plus that cap. The charge, if the photos below are uploaded, is that cap. It cannot be higher than the amount the rider saw.

After dropoff, the charge is applied automatically when the driver uploads photos of a pet mess and those photos were taken within a short window after dropoff. The rider does not confirm the charge first. The length of that window is not set. Photos outside the window do not apply the charge. A ride with no photos does not apply the charge.

The charge is driver money, on the driver line, and it is a cleaning fee, so it stays out of the wage comparison. It is on the receipt. It is never applied for a service animal.

The rider can dispute the charge. The operator reviews the photos and the dispute and decides whether the charge stays. If the operator removes it, that amount goes back to the rider and does not stay with the driver. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md).

## 70. Should the app store Access for All response-time minutes?

Not decided. Decision 20-03-007 sets Level 1 and Level 2 response times by county, and later decisions changed the reporting. This note does not copy that table. The recommendation is to leave the minutes out of the software until a current commission table is copied on purpose. Filing the report stays the operator's own work for now. See [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md).

## 71. Is the driving-record check quarterly or annual?

Not decided. This needs a lawyer. General Order 157-E section 11.06 says the company obtains the driving record before the driver starts and quarterly after that. Section 11.17 also requires the DMV Employer Pull Notice program. The CPUC basics PDF says the record is obtained before service and annually after that. Which text the commission enforces is not answered. The recommendation is to follow the order: before service, quarterly, and the pull-notice enrollment. The operator cannot change the cadence. See [Driver onboarding](design/DRIVER_ONBOARDING.md). This is not legal advice.

## 72. Which background-check package meets section 5445.2 at the lowest published price?

Not decided. Checkr publishes starting prices of $29.99, $59.99, and $94.99 per report, plus pass-through fees, and $9.50 for an MVR before the state fee. Those prices do not say that a package includes a validated nationwide criminal search and a National Association of Professional Background Screeners accreditation. Other vendors' public package prices were not found. The 19-point inspection price was not found. The recommendation is not to name a vendor in the software until a package is matched to the statute. See [Driver onboarding](design/DRIVER_ONBOARDING.md).

## 73. May the operator add disqualifying offenses beyond section 5445.2?

Not decided. This needs a lawyer. Section 5445.2(a)(5) says the section does not stop a company from imposing additional standards. The product recommendation is that the California preset uses only the offenses in that section and in General Order 157-E section 11.03, and that the operator cannot add more. Extra standards would be an operator eligibility rule, and this project does not give the operator a way to narrow who may drive beyond the preset. See [Driver onboarding](design/DRIVER_ONBOARDING.md). This is not legal advice.

## 74. Does the permit require the vehicle registration card?

Not decided. This needs a lawyer. The order requires a street-legal personal vehicle. A sentence that names the registration card was not found. The recommendation is to collect the card so the operator can see the plate, the owner, and the expiration, and to drop it if counsel says it is not required. See [Driver onboarding](design/DRIVER_ONBOARDING.md). This is not legal advice.

## 75. What may the operator store from a background check and an inspection?

Not decided. This needs a lawyer. It is the same retention problem as question 55. The recommendation is to store pass or fail, the date, the vendor, and the statutory category on a failure, and to leave the narrative with the vendor. Section 4.06 says the inspection record is kept three years. Stripe's identity documents are not copied. See [Driver onboarding](design/DRIVER_ONBOARDING.md) and [Driver records](design/DRIVER_DATA.md). This is not legal advice.

## 76. Does each driver need a stored training certificate?

Not decided. Section 11.07 requires a training program filed with the permit application, and an annual count of drivers who finished it. It does not name a per-driver document. The recommendation is a completion flag on the driver, with no extra vendor and no fee to join. Whether the commission expects a certificate is not answered. See [Driver onboarding](design/DRIVER_ONBOARDING.md). This is not legal advice.

## 77. How does a rider see more than one operator?

Decided. A rider sees one operator at a time, in that operator's own white-label app. A public directory was rejected. A shared quote protocol was rejected. A driver may still be online for several operators. That is question 78. See [More than one operator](design/MULTI_OPERATOR.md).

## 78. May a driver be online for two operators at once?

Decided, except Period 1 coverage while the driver is online and waiting for more than one operator. That overlap needs a lawyer. It is [question 81](#81-whose-period-1-coverage-applies-when-a-driver-is-online-for-several-operators-at-once).

A driver may be online for several operators at the same time. Each operator is a separate deployment. There is no shared server. The driver app holds a session with each operator the driver is online for. The moment the driver accepts a ride on one operator, that app signals busy, or unavailable, to every other operator session. The driver stays busy on those other operators until the trip ends. The app then signals that the driver is available again. For that trip, only the operator that accepted the ride has Periods 2 and 3 and Proposition 22 engaged time. See [More than one operator](design/MULTI_OPERATOR.md). This is not legal advice on Period 1.

## 79. May a directory of operators charge a fee?

Decided. Moot. There is no directory, so there is no directory fee. See [question 77](#77-how-does-a-rider-see-more-than-one-operator).

## 80. Does a personal vehicle seat eight people including the driver, or seven including the driver?

Not decided. This needs a lawyer, or a reading from commission transportation network company staff. It is low priority. The preset stays at 8 seats including the driver, which is the driver plus up to 7 passengers. That is the number in `apps/web/src/domain/eligibility.ts`.

Research so far. The memo was checked on 2026-12-07. The sections below were read again on 2026-12-08. This is research, not legal advice. The memo is [here](https://cursor.com/canvas/store-392594b8-a9ec-4cf3-b7ec-b9d8254a8a33/ceb66ff7-4897-4fda-90f2-90449cd4a315).

[Public Utilities Code section 5431(b)(1)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5431) defines a personal vehicle as having a passenger capacity of eight persons or less, including the driver. [General Order 157-E](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf) section 2.14 repeats that sentence. Section 11.10 says a driver shall not transport more than 7 passengers on a ride. Those match. The [CPUC basics PDF](https://www.cpuc.ca.gov/-/media/cpuc-website/files/uploadedfiles/cpuc_public_website/content/licensing/transportation_network_companies/basicinformationfortncs.pdf) says the maximum seating capacity is seven passengers, including the driver. That sentence does not match the statute or the order. It reads as loose drafting. The preset is not changed.

## 81. Whose Period 1 coverage applies when a driver is online for several operators at once?

Not decided. This needs a lawyer. A driver may be online and waiting for several operators at the same time. Each of those operators can have the driver marked available. The product does not pick which policy applies during that wait. From acceptance until the trip ends, the driver is busy on every other operator, so that trip's Periods 2 and 3 and engaged time stay with the operator that accepted the ride. See [More than one operator](design/MULTI_OPERATOR.md) and [question 78](#78-may-a-driver-be-online-for-two-operators-at-once). This is not legal advice.

## 82. How long are raw driver GPS traces kept?

Decided. Raw traces are aggregated into road speeds and deleted within 7 days at most. A trace that has not been aggregated when 7 days pass is deleted and is not used as a speed. A route-filled segment is not a trace. The receipt keeps the miles, the minutes, and the trimmed route map. It does not keep the raw points. See [Routing](design/ROUTING.md) and [Privacy](design/PRIVACY.md).

## 83. How many distinct trips must contribute before a segment speed is used?

Decided. The count is an operator setting. The default is 5 distinct trips. A segment speed is used only after that many distinct trips contribute. The same count applies to a historical bucket and to a live speed. It is not the partial-pay exponent k. See [Routing](design/ROUTING.md) and [Operator settings](OPERATOR_SETTINGS.md).

## 84. How often does live traffic refresh?

Decided. Live speeds refresh every 5 minutes. A live speed is still used only when the trip count in question 83 is met. See [Routing](design/ROUTING.md).

## 85. Should the service accept third-party traffic data?

Decided. A third-party traffic feed is an optional operator plug-in. It is off by default. Driver data stays the base. When the plug-in is on, it may supply a speed only for a segment that does not yet have a driver speed, and only from a feed the operator has the rights to store. It does not replace a driver speed. See [Routing](design/ROUTING.md) and [Operator settings](OPERATOR_SETTINGS.md).

## 86. How do the CCPA and the CPRA treat driver GPS traces used for traffic?

Not decided. This needs a lawyer. It is not a product decision. This design does not assert a result. This is not legal advice. See the [lawyer questions](#lawyer-questions) list.

## 87. Does the receipt show a map of the route?

Decided. Yes. The receipt shows a map of the occupied trip. The exact start and the exact end are trimmed along the path. The trim distance is an operator setting. The default is 0.25 miles at the pickup and 0.25 miles at the dropoff. The distance cannot be 0. The miles and minutes are not trimmed. The drive to the pickup is not drawn. A trip shorter than twice the trim has no route line. The NIST Handbook 44 field list, which includes the start and end locations, stays off until the operator turns it on. What California requires on a receipt besides this map is question 29. See [Routing](design/ROUTING.md) and [Rider flow](design/RIDER_FLOW.md).

## 88. Does Proposition 22 engaged time include an autonomous trip, or a person who remote-assists one?

Not decided. This needs a lawyer. The code leaves a trip out of the engaged-time record when the vehicle kind is autonomous, and it passes human trips into the existing wage comparison unchanged. That is a product skip, not a reading of the statute. This design does not assert a legal result. This is not legal advice. See [Autonomous fleets](AV_FLEETS.md).

Research so far. The sections below were read on 2026-12-15. This is research, not legal advice.

[Business and Professions Code section 7463(a)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7463) defines an app-based driver as an individual who is a DNC courier, a TNC driver, or a TCP driver or permit holder. Section 7463(j) defines engaged time as the period from when an app-based driver accepts a request until that driver completes it. Section 7463(i) defines engaged miles as miles driven during engaged time in a passenger vehicle that is not owned, leased, or rented by the network company. A driverless car has no individual in the driver's seat. A remote assistant is a person, and a fleet-owned car may be owned by the company. Whether either of those facts changes the record is not answered here.

## 89. Which insurance covers a driverless trip on this network?

Not decided. This needs a lawyer and the insurer. California transportation network company periods in section 5433 are written for a driver who logs on. The CPUC autonomous-vehicle passenger programs are a different permit path. This gateway does not pick a policy, a period, or a limit for a driverless trip. This design does not assert a coverage result. This is not legal advice. See [Autonomous fleets](AV_FLEETS.md) and [Insurance](design/INSURANCE.md).

## 90. What does the rider pay if an autonomous vehicle faults before dropoff?

Decided. The rider pays nothing for that trip. The fleet pays for a replacement ride. Matching requests it from the breakdown location to the original destination and books the available offer, human or self-driving, with the shortest time until pickup. The rider's vehicle filter still applies. The replacement fare, in integer cents, is recorded against the fleet whose car broke down. A remote-assist event does not end the trip. See [Autonomous fleets](AV_FLEETS.md).

## 91. Who is rated, and who can cancel, when the vehicle has no driver?

Partly decided. A rating on a completed self-driving trip attaches to the fleet, not to a person. Who can cancel that trip, and whether an automatic 1-star still applies, is not decided. Human-driver rules are unchanged.

## 92. Does the California personal-vehicle seat cap apply to an autonomous vehicle?

Not decided. This needs a lawyer, or a reading from commission staff. Question 80 is the human personal-vehicle count, and it stays there. The gateway stores passenger seats and refuses a count outside 1 to 16. That range is a data check. It is not the 8-seat rule, and it is not a claim that an autonomous vehicle is a personal vehicle under Public Utilities Code section 5431. See [Autonomous fleets](AV_FLEETS.md).

## 93. Does the Access for All fee apply to a driverless trip?

Not decided. This needs a lawyer. The California example preset adds ten cents on a completed trip that originates in a California county. Whether that fee is owed on a driverless trip, and whether a fleet ramp counts toward the wheelchair-accessible service the commission measures, is not answered. The product still flags a verified ramp. This design does not assert a result. See [question 67](#67-can-a-small-operator-meet-access-for-all-by-remitting-the-fee-and-partnering-without-its-own-wheelchair-accessible-fleet) and [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md).

## 94. May one autonomous fleet be online for several operators at once?

Partly decided. A fleet can be online for several operators at once. A car booked on one operator is unavailable everywhere else. That is enforced at assignment. Which operator's permit and insurance cover a waiting car that is not booked is not decided. That part needs a lawyer. This is not legal advice. A human driver may also be online for several operators. That is [question 78](#78-may-a-driver-be-online-for-two-operators-at-once).

## 95. What expiry should the operator record when a DMV deployment permit prints none, and should the TCP number be stored too?

Not decided. The `us-ca` check stores two ids and two expiries: the CPUC driverless deployment permit, and the California DMV deployment permit for a driverless fleet. The software does not look them up. A missing or past expiry blocks the fleet.

Research so far. The pages below were read on 2026-12-15. This is research, not legal advice.

The CPUC [AV program application guidance](https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/consumer-protection-and-enforcement-division/documents/tlab/av-programs/av-program-applications--general-guidance-august-2024.pdf), last updated August 16, 2024, says a fare-charging driverless service needs TCP authority plus a Phase I Driverless Deployment permit, and a DMV Manufacturer's Deployment Permit already in good standing. The guidance lists a TCP renewal fee. The DMV [adopted Article 3.8 text](https://www.dmv.ca.gov/portal/file/adopted-regulatory-text-article-3-8-2025-0415-04-pdf/) describes suspension and revocation of a Deployment Permit, form OL 321A. A fixed expiry printed on that permit was not found in that text. What date the operator should type, and whether the TCP number is a third stored field, is not chosen. See [Autonomous fleets](AV_FLEETS.md).

## 96. How does a rider agree to a driverless trip before booking?

Not decided. The fare list shows an Autonomous badge and the fleet name. That is not a signature. The CPUC application guidance, section 5.4 of the August 16, 2024 PDF linked in question 95, says the passenger-facing material must state that the ride is in a driverless vehicle, include a photo of the vehicle, and obtain affirmative consent. No screen collects that consent yet. This is not legal advice.

## 97. Where does a deployment keep the webhook signing secret?

Not decided. The API key secret is stored only as a SHA-256 hash. A hash cannot sign a webhook, so the signing secret is a different value. The reference gateway keeps it in process memory and returns it once when the fleet is created. The draft schema stores a secret-manager name, not the secret. Which manager, how the operator rotates the secret, and how long a fleet must remember old event ids are not chosen. See [Autonomous fleets](AV_FLEETS.md).

## 98. How long may a fleet location point be kept, and who may see it?

Not decided. The gateway keeps the latest point for each vehicle and does not keep a trail. A human driver's live location is shared with the rider from booking until pickup, and raw GPS traces used for road speeds are deleted within 7 days. That trace rule is [question 82](#82-how-long-are-raw-driver-gps-traces-kept). A point the fleet posts on its own is not that trace. Whether the rider sees it on the same schedule, and whether it may be used as a road speed, is not chosen. See [Privacy](design/PRIVACY.md) and [Routing](design/ROUTING.md).
## 99. Should the rate assistant apply the Schedule SE net-earnings factor, the half deduction, the Social Security wage base, and Additional Medicare?

Not decided. The assistant grosses take-home profit up by the percentages the driver enters. The self-employment default is 15.3%, which is 12.4% Social Security plus 2.9% Medicare, on the whole hourly amount. Schedule SE multiplies net earnings by 92.35% before those rates, and it deducts half of the self-employment tax. The Social Security part stops at the wage base, $184,500 for 2026. Additional Medicare is 0.9% above the thresholds on Form 8959. Applying those steps would change the suggested per-minute rate. The current gross-up does not apply them. This is not tax advice. See [Pricing](design/PRICING.md).

## 100. What measured defaults should replace the planning estimates for loading, turnaround, and unbilled shares?

Not decided. Loading and unloading defaults to 2 minutes. Turnaround after a drop-off defaults to 2 minutes. Both are planning estimates, not measurements, and the driver can change them. The unbilled repositioning share and the unpaid waiting share default to 0%. That 0% is not an estimate of a city. A non-zero default needs a measured source. The free pickup grace defaults to 2 minutes. The driver sets it from 0 to 5. Minutes after that grace are billed as Pickup wait and are not in the minimum. Question 25 is decided. See [Pricing](design/PRICING.md).

## 101. What does "nearby" mean for a published-rate comparison, and how fresh must a rate be?

Not decided. The comparison uses the median and the 25th to 75th percentile of other drivers' published rates, and it stays hidden below 10 other drivers. The area those drivers belong to, and how recently a rate must have been published, are not set. The screen must not show an individual rate or a count small enough to reveal one. See [Pricing](design/PRICING.md) and [Privacy](design/PRIVACY.md).

## 102. How old may an online location be and still be offered?

Not decided. The default is 30 seconds, the same as the list refresh. It is a starting point. A standby location is a base point, not a live trail, so the 30 seconds do not apply to it. A driver whose pickup time comes from a known drop-off during chaining is not hidden for a stale fix on the way to that drop-off. See [Matching](design/MATCHING.md).

## 103. Does a chained accept count engaged time twice, and when does its no-show clock start?

Not decided. A chained human trip starts its own engaged-time interval at the booking. That interval is not merged with the trip already underway. The overlap is emitted as two intervals. An autonomous trip emits neither. The driver-no-show clock for a chain starts when the previous trip ends, not when the chain is booked. Whether the overlap should count twice, and whether that clock should start at the chain's accept instead, is open. See [Matching](design/MATCHING.md).

## 104. Does silence keep the ride for an autonomous fleet?

Decided. Silence keeps the ride for a human driver. A silent autonomous fleet does not. If the fleet sends no accept or decline before the 45-second window ends, that is a free decline. The rider goes back to the list. There is no charge and no penalty. The gateway calls `accept` or `decline`. See [Matching](design/MATCHING.md).

## 105. Should an operator cap the search by time or by radius?

Decided. Both settings stay. Both default to off. A maximum pickup distance is still deferred. The rider can still set a maximum pickup time on one request. See [Matching](design/MATCHING.md).

## 106. How many times may a decline auto-pick the next driver?

Decided. There is no extra cap. The filtered list is the limit. The rider's default after a decline is to return to the list, with the next option preselected. Auto-pick stays optional. It books the next option only when that option was already listed at the same price. A changed price waits for the rider. See [Matching](design/MATCHING.md).

## 107. How do fleets get paid?

Decided. A fleet is paid the same way as a human driver. The operator collects the fare from the rider, deducts the self-driving operator fee, and pays the rest to the fleet. The payout happens when the rider's payment succeeds, for a driver and for a fleet. The fleet dashboard can still sum completed trip totals. That sum is the fares riders paid. It is not a second payout. A replacement after a breakdown is recorded against the fleet and is not charged to the rider. That is [question 90](#90-what-does-the-rider-pay-if-an-autonomous-vehicle-faults-before-dropoff).

## 108. How is a chargeback or a refund handled after the payout?

Not decided. Drivers and fleets are paid when the rider's payment succeeds. What happens when that card payment is charged back, or when a refund is due after the payout has gone out, is not chosen.

## 109. Who pays the processor fee for paying out immediately?

Not decided. Paying out when the rider's payment succeeds can cost more than a batched payout. On Stripe's published platform-pricing schedule, a payout is 0.25% plus 25 cents, and that figure is not a quote. Whether that fee is passed to the rider, taken from the driver or the fleet, or left with the operator is not chosen.

## Lawyer questions

These are for a lawyer. They are not product decisions. This design does not assert a result. This is not legal advice. Questions that already say they need a lawyer stay at their own numbers.

### How do the CCPA and the CPRA treat driver GPS traces used for traffic?

Not decided. A raw trace is personal data. The software aggregates a trace into a road speed and deletes it within 7 days at most. Whether a deletion request, or another rule under the California Consumer Privacy Act or the California Privacy Rights Act, changes that window, or treats the aggregate segment speed as a different record, is not answered. Question 86 points here. See [Routing](design/ROUTING.md) and [Privacy](design/PRIVACY.md).

## Later

How a rider sees many operators is decided in [question 77](#77-how-does-a-rider-see-more-than-one-operator). Each operator ships its own app. Many local services are how prices stay low. See the [vision note](VISION.md).

## Future review responses

N/A on a cancel or no-show rating that a person wrote is treated like Decline for now. It does not count toward stars, and it does not count toward a star minimum. The review still shows both sides. Revisit whether N/A should work differently from Decline. An automatic 1-star review is different. Decline and N/A do not remove it. See [Reviews](design/REVIEWS.md).

## Future driver rate-setting

The driver sets a per-mile rate and a per-minute rate. The operator may set a floor on each. See [Pricing](design/PRICING.md). How that setting is designed is still ahead.

These parts of it are still open:

- Rider matching. The rider might pick the driver, the app might auto-pick, or auto-pick might come with an option to choose. The rider flow today is a list the rider picks from, plus Best Match. A planned rank by the expected cost after the return hold is questions 30 and 31. Whether rate-setting changes that is open.
- How often a driver can change rates. A driver can change rates at any time today, and a change waits 30 seconds. Whether a limit is needed so a driver cannot surge their own price, and what that limit would be, is open.
- A base fee. A driver may set an optional minimum fare. The rate assistant can suggest that minimum from unbilled per-ride costs. The suggestion is not a base fee, and there is no minimum trip distance. Whether the rate also has a base fee, and how that fee relates to the minimum fare, is open. Do not treat the minimum suggestion as that fee.

When that design is done, revisit the weighting of a return's distance part and time part. The rule for now weights those parts in proportion to the driver's own per-mile rate and per-minute rate. It is not a fixed 50/50. See [Return hold](design/RETURN_HOLD.md) and the [decisions log](DECISIONS.md).

## To work on later

Driver-facing demand information now points at offline standby. See [Driver flow](design/DRIVER_FLOW.md). That design covers this part of the parked idea: an opted-in offline driver is notified when a rider is looking and the driver would be a top candidate, and the app can send an aggregate notice that riders are looking nearby. A separate display of where and when riders request, beyond those notices, is not part of the design.

The same later entry still records two ideas that were raised and not adopted. One is a reliability badge a rider can see. The other is giving drivers a say in the operator's settings. Neither is part of the current design.

An incentive must not require a minimum number of hours, and it must not penalize a driver for going offline. Offline standby follows that constraint. It is a nudge. This follows Proposition 22. This is not legal advice.

See [Operator signals](design/OPERATOR_SIGNALS.md). The dashboard signals there are the operator's view. The driver notices are in driver flow.

Online drivers getting no rides is parked. The aim would be that a driver who is online is not left with zero rides, for example by balancing supply and demand, by the standby nudges, or by a fair distribution of rides. It is not designed now. It is not a minimum-hours rule.

The same kind of identity binding for riders is out of scope for now. See [Privacy](design/PRIVACY.md).
