# Rider flow

A rider has two ways to pick a driver.

**Best Match** is one tap when the price on screen is still current. It balances the fare and the wait. The result uses the same booking view as every other option.

A later Best Match is planned. It is not this rule yet. It ranks the ride options by the estimated cost after the return hold settles. See [Return hold](RETURN_HOLD.md). For each option, estimate the expected portion of the return hold that will be released. One example is the likelihood and timing of the driver getting a next ride near the drop-off, from historical or aggregate demand. Rank by the upfront total minus that expected release. The price on the list stays the total fare. That total is the maximum that can be charged. There is no surprise charge. Best Match changes the order and the selection only. The booking view stays the same. Whether a small hint such as "likely lower" fits that minimal view is open. What data the estimate uses is [question 30](../OPEN_QUESTIONS.md). Riders see the fare list first, with a one-tap Best Match button. That is [question 31](../OPEN_QUESTIONS.md).

**The list** is the other way. The rider's saved preferences are already applied. The rider can change the sort and the filter. The list auto-refreshes every 30 seconds or less.

The list and Best Match include drivers who are online. A driver on offline standby is not listed and cannot be booked until that driver comes online. See [Driver flow](DRIVER_FLOW.md).

After the rider sets the pickup and the drop-off, the rider sees a short prompt for a standby window. The default length is 30 seconds. The operator can set a different length. See [Operator settings](../OPERATOR_SETTINGS.md). The prompt sits with the list. When there are no online drivers, or only a few, the prompt can stand in place of the list. The prompt is plain. It has no price breakdown.

At the default, the prompt says:

> Wait 30 seconds for more drivers

The words use the length the operator set. During that window, standby drivers who would be top candidates for this request are notified. There is no separate button to send the request. There is no charge during the window.

The notice is one tap. Tapping it immediately puts that driver online and shows this rider's request. There is no extra screen. The driver then appears in the list like any other option: the total fare, the make and model, and the timeline. The time until pickup includes the time for that driver to come online. See [Driver flow](DRIVER_FLOW.md).

When the window ends, the list shows whoever is available: drivers who were already online, and drivers who came online from standby. The rider picks, or Best Match picks. Nothing books automatically.

Before a standby driver is online, the rider does not see that driver's name, car, or location. The rider sees an aggregate status, such as:

> Asked N nearby drivers

N is a count of nearby drivers who were asked. When an exact count would point at one driver, the count is shown as a bucket. See [Privacy](PRIVACY.md).

When the window ends, the rider can start another window of the same length, or cancel. Canceling before booking has no fee. The offline-driver option shows only when online options are few or expensive. No numeric cutoff is set for few or for expensive. That is [question 37](../OPEN_QUESTIONS.md). The top 3 standby drivers are notified at once. That is [question 33](../OPEN_QUESTIONS.md).

Tapping a driver, in Best Match or in the list, re-checks that driver's current price. If the price changed, the rider sees the new price before confirming, and the price locks on confirm. If the price did not change, the tap books the fare the rider was shown. See [Driver flow](DRIVER_FLOW.md) and [Pricing](PRICING.md).

## What each listing shows

The booking view is minimalist. This is a core rule. Each driver option, including Best Match, shows the fare, the car, and the timeline below. An autonomous vehicle adds the labels in the paragraph after the list. Those labels are not part of the price.

- The total fare. That is the only price. It is the maximum that can be charged.
- The car's make and model.
- A progress line, drawn as a timeline, in this order: the time until pickup, the pickup clock time, the ride length in time, and the drop-off clock time.

The total includes the operator line. Each quote shows the operator fee and the driver share, so the fee is not hidden. Compare operators shows the same split for each operator in range. The rider can sort that list by Best Match, Cheapest, or Fastest. The lowest price is badged Cheapest, and the shortest ETA is badged Fastest. Best Match prices one minute of ETA at 25 cents, counts only the first 15 minutes, and breaks a score within 3% toward the lower operator fee. See [Operator competition](OPERATOR_COMPETITION.md). The times come from the [routing](ROUTING.md) estimate, and the timeline shows them as estimates. Until the roads on that trip have speeds from this service, the estimate uses OpenStreetMap default speeds. Whether a small "likely lower" hint fits this view is open. See [open questions 30 and 31](../OPEN_QUESTIONS.md).

An autonomous vehicle adds two labels on that same list item. The badge text is Autonomous. Next to it is the fleet name. Those labels are not a price split. A rider can hide autonomous vehicles. The default is to show them. See [Autonomous fleets](../AV_FLEETS.md).

## Animals and wheelchairs

A service animal is accepted on every ride. The rider is not charged for it. The list is not filtered. A pet is offered only to a driver who accepts pets. A pet fee the driver set is inside the total. A wheelchair-accessible request shows only vehicles marked that way. A folding wheelchair shows drivers who can carry and help stow the rider's own chair. That flag is not required of every car. See [Accessibility and pets](ACCESSIBILITY_AND_PETS.md).

## Scheduled rides

A rider can save a time, a pickup, and a destination. That save is a reminder and a demand signal. It is not a booking.

At the saved time the rider gets a push notification. Tapping it opens a normal booking with the trip filled in. The price is the live price at that moment. If the rider ignores the notification, nothing happens. There is no charge, no hold, no card check, no guarantee, no driver claim, no fee, and no operator action.

Drivers do not see the saved rider. They see a grouped hotspot only when at least 5 distinct riders have a future saved ride in that group. Five reminders from one rider stay hidden. Saved rides do not count toward the high-demand adjustment. A saved trip is deleted after the reminder time passes. See [Driver flow](DRIVER_FLOW.md).

## Stops

A rider can add stops before booking. The quote uses the full route at the driver's per-mile rate and per-minute rate. A driver who does not accept stops is left off that list.

A round trip shows two prices side by side. One is a single ride where the driver waits, billed per minute at the driver's rate up to that driver's max wait. The other is two rides. The return is a tap-to-book reminder. Ignoring it holds nothing and charges nothing.

During the ride, a stop change shows a new price. The ride keeps the locked total until the rider confirms the new one. There is no operator fee for a stop or for the wait. See [Pricing](PRICING.md).

## Receipt

After the ride, a receipt is always available. This is a core rule. It is not on the booking view.

The receipt shows any return-hold release as a discount the rider received. It then shows where every cent of the amount charged went. The miles and the minutes are the ones measured on the trip where GPS recorded the drive, and the route-filled miles and minutes where it did not. The receipt marks the route-filled part. It also shows a map of the occupied trip. The drawn path stops 0.25 miles short of the pickup and 0.25 miles short of the dropoff, unless the operator set a different distance. The distance cannot be 0. The miles and minutes are not trimmed. The drive to the pickup is not drawn. A trip shorter than twice the trim has no route line. See [Routing](ROUTING.md). The driver lines are the driver's own parts, such as the per-minute part, the per-mile part, the pickup drive, and the return charge that was earned. A Pickup wait line appears when the rider waited past the driver's free grace and the ride was not a no-show. See [open question 25](../OPEN_QUESTIONS.md). The operator lines are each operator fee and each cost pass-through, labeled by cost type. Those lines add up to the amount charged, to the cent. Nothing is left over, and nothing is added to force a round number.

Which extra notices the receipt carries is an operator setting. The cent breakdown above is always on. If the operator applies the California preset, the receipt also includes the zero-tolerance notice and how to report. An optional list from NIST Handbook 44 section 5.60 stays off until the operator turns it on. Other fare-disclosure contents stay [open question 29](../OPEN_QUESTIONS.md). See [Regional rules](REGIONAL_RULES.md). This is not legal advice.

After a human match, the rider screen shows the driver's first name and photo, the vehicle's make, model, and photo, and the license plate. The list before booking does not show the photos or the plate. See [Public Utilities Code section 5445.1](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5445.1) and General Order 157-E section 11.11. This is research from a legal first pass, not legal advice.

## Pickup area

An operator may draw a pickup area. It is optional. When it is set, the booking map shows the area, and a ride can be picked up only inside it. See [Operator settings](../OPERATOR_SETTINGS.md).

The map shows this line:

> Pickups must be inside the highlighted area. Drop-offs can be anywhere.

If the rider's pickup pin is outside the area, the app does not offer a ride. It shows:

> This pickup is outside the service area. Move the pin inside the highlighted area. Drop-offs can be anywhere.

There is no operator drop-off area. The drop-off pin is not checked against an area. Drop-offs can be anywhere.

A driver's dropoff zone is a different setting. It is not drawn as a limit on the rider's drop-off. It only affects the return charge. See [Pricing](PRICING.md).

When the operator has not drawn a pickup area, pickups can be anywhere. The map does not show an area. Drop-offs can still be anywhere.

The fare is the upfront quote. It locks on booking. See [Pricing](PRICING.md).

If the driver has turned on ride chaining and is still finishing another trip, the pickup time includes the time left on that trip. See [Ride chaining](RIDE_CHAINING.md).

## Sort and filter

The rider can sort in either of these ways:

- cheapest fare, among drivers whose wait is within the maximum wait the rider will accept
- shortest wait
- earliest dropoff

The rider sets a minimum rating they will accept in a driver, such as 4 stars and up. The rider also has an accept-new-drivers toggle, separate from that minimum. It defaults to on. A driver who is still new bypasses the star minimum and is shown only when that toggle is on. A driver who is no longer new is included only when that driver meets the rider's minimum and the rider meets the driver's minimum. A rider who is still new sees a driver only when that driver accepts new riders. No default minimum is given. See [Reviews](REVIEWS.md).

There is no acceptance-rate filter. An acceptance rate is not shown. See [Driver flow](DRIVER_FLOW.md).

There is no luxury class. The listing states the make and model. The software does not check that the car is the one stated. A driver who misrepresents it gets bad reviews. See [Reviews](REVIEWS.md).

## Live location

From booking until pickup, the rider sees the driver's live location, and the driver sees the rider's live location. Sharing stops once the rider is picked up. Sharing also stops the moment the ride is canceled. Once the rider is picked up, the rider's phone stops sharing its location. The driver's GPS covers the trip. The emergency button is a separate share. Live location is the most sensitive data this software handles. It must be minimized. See [Privacy](PRIVACY.md).

The driver sees the rider's pickup pin and the rider's live location, and chooses which one to drive to. See [Driver flow](DRIVER_FLOW.md).

## When the driver does not come

If the booked driver has not started toward the pickup, the rider pays nothing. The rider gets a one-tap rebook with the next best driver. The driver is not paid. See [Driver flow](DRIVER_FLOW.md) and [Cancellation](CANCELLATION.md).

## When the rider is not at the pickup

The driver can tap Arrived only when GPS shows them at the point they chose, the pin or the rider's live location. That starts a free wait. The default is 5 minutes. The rider is pinged. During the wait, the driver must stay at that pickup. If the driver leaves the pickup area before the wait ends, the driver cannot mark a no-show, and the rider pays nothing. If the driver stays, then after the wait the driver can mark a no-show. The rider pays only the empty drive to the pickup: the driver's per-mile rate times the miles, plus the driver's per-minute rate times the predicted minutes. The operator's no-show wait has no fee, and Pickup wait is not charged on a no-show. The driver's free grace is separate and is decided in [open question 25](../OPEN_QUESTIONS.md). Unpaid grace under a wage floor is [open question 49](../OPEN_QUESTIONS.md). The rider receives an automatic 1-star review. The reason is: wasn't at pickup. See [Cancellation](CANCELLATION.md).

## Cancel together

Either person can propose canceling together, before pickup or during the ride. It happens only when the other person accepts. There is no review. Before pickup, nobody pays. During the ride, the rider pays the distance and time driven so far, at the driver's rates, and there is no return charge. See [Cancellation](CANCELLATION.md).

After a cancel outside the grace window, or a no-show, the affected person can leave a star rating and a reason. A decline inside the grace window has no rating. See [Reviews](REVIEWS.md).

## Names and contact

After booking, the rider sees the driver's first name and photo, the vehicle's make, model, and photo, and the plate. The driver sees the rider's first name. A last name is not shown. Calls and chat stay in the app, and the numbers are masked. A direct phone number is not shown. The booking list stays the total fare, the make and model, and the timeline. It does not show the photos or the plate. See [Cancellation](CANCELLATION.md) and [Public Utilities Code section 5445.1](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5445.1). This is research from a legal first pass, not legal advice.

## Safety report and emergency

A safety problem uses a safety report, not a star rating. The network default flags the report for the operator and leaves the account active. The person who was reported can appeal, and the operator reviews the appeal. See [Operator signals](OPERATOR_SIGNALS.md).

If the operator applied the California preset, a zero-tolerance complaint suspends the driver when it is filed, pending the operator's investigation. That complaint is drugs or alcohol during the ride. [Decision 13-09-045](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M077/K192/77192335.PDF), Safety Requirement D, part 3, and [General Order 157-E, part 11.04](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf), require the company to suspend the driver promptly for further investigation. The orders use the word promptly. This preset suspends at filing, before the investigation. This is not legal advice.

During a trip, an emergency button calls 911 and shares the live trip with a contact the rider chose. The share is the live location, the pickup and drop-off, and the driver and vehicle already on that trip. It lasts while the emergency is open. With no contact saved, the button still calls 911.

## License plate

The license plate is shown after booking, when the rider is meeting the car. It is not on the booking list. It is a safety suggestion so the rider gets in the right car. It is not a check that the plate is real, and it is not a verification of the make or model.

## See also

- [Driver flow](DRIVER_FLOW.md) — the list refresh, the price check when the rider taps, and a driver who does not come
- [Privacy](PRIVACY.md) — live location until pickup, and the aggregate count of drivers asked
- [Cancellation](CANCELLATION.md) — a rider no-show, and what that charges
- [Pricing](PRICING.md) — the upfront quote, and a driver's dropoff zone
- [Operator settings](../OPERATOR_SETTINGS.md) — the optional pickup area
- [Ride chaining](RIDE_CHAINING.md) — pickup time while the driver finishes another trip
- [Reviews](REVIEWS.md) — a rating after a cancel or a no-show
- [Routing](ROUTING.md)
- [Decisions](../DECISIONS.md)
