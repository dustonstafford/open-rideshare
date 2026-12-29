# Pricing

Drivers set their own prices. They set a per-mile rate and a per-minute rate, and they may set a minimum fare. The software does not invent those rates. When a driver wants a higher base price, or a lower one, the driver changes their own rates. When riders with a live booking request outnumber drivers available to take a ride, the quote adds a high-demand adjustment. That adjustment follows the rider-to-driver ratio. The operator caps it. The default cap is 50% of the driver's fare before the adjustment. All of the adjustment is driver earnings. The receipt line is High-demand adjustment. A quote that is not booked yet falls as more drivers become available. The total locks on booking. Standby drivers are notified while the adjustment is on. A saved ride is not a live request and does not count. See [Driver flow](DRIVER_FLOW.md).

The driver sets the rates before going online, and can change them at any time. The app quotes each trip up front. The total locks on booking. A booked trip keeps that total. The driver is not asked to price that trip again. [Driver flow](DRIVER_FLOW.md) describes when a rate change shows up, and how the app checks the price when the rider taps.

## What the driver sets

- a per-mile rate
- a per-minute rate
- an optional minimum fare

The per-minute rate is there so a driver does not have to pad the per-mile rate for the worst traffic. A slow trip has more predicted minutes. A fast trip has fewer. The average fare is lower because the per-mile rate can stay at the cost of a mile.

The rate assistant suggests a per-mile rate and a per-minute rate from the driver's own costs, and it can suggest an optional minimum fare. The driver can use a suggestion or type a rate. A typed per-mile or per-minute rate still has to sit inside the operator floors and ceilings. True cost per mile, below, stays a per-mile figure. It does not suggest a per-minute rate, and it does not fold empty miles into the rate. The 2026-12-08 decision already has the assistant suggest both rates. The minimum suggestion is the 2026-12-14 decision. See [Rate assistant](#rate-assistant).

The driver wage module is on when the selected region turns it on. `us-ca` turns it on. `none` leaves it off. While it is off, there is no per-minute floor and no per-mile floor. The app does not look up a floor from the pickup point, and it does not turn the module on from a GPS location. The region does not fill the floors. When the module is on, the operator sets both floors in that module's setup. A driver cannot publish a rate below a floor that is above 0. The floors are operator settings, not core rules. The California Proposition 22 text is an example preset the operator may apply. It describes the duty, including that the pickup location's wage covers the drive to the pickup and the ride, even across a city line, and that an operator who sets the floors below that duty must compensate drivers for the difference. Engaged minutes and miles stay on for cost allocation. The shortfall report, and the service-area tag, run only while the wage module is on. The operator assigns service areas to that module. The app does not look up a jurisdiction. See [Compliance modules](COMPLIANCE_MODULES.md), [Operator settings](../OPERATOR_SETTINGS.md), and [Regional rules](REGIONAL_RULES.md).

When the module is on, the floors stay manual so the operator can set them high enough to avoid a top-up. The app does not set them.

Zero top-up checklist, inside the driver wage module:

1. Set the per-minute floor at or above 120 percent of the highest applicable minimum wage inside the pickup area, per engaged minute. Set the per-mile floor at or above the current per-engaged-mile rate. For 2026, $21.30 an hour in the City of San Diego is $0.355 a minute, and $20.28 an hour statewide is $0.338 a minute. The per-engaged-mile rate is $0.37. If no pickup area is set, use the highest applicable wage of the places where pickups happen. The operator enters these amounts.
2. Bill all engaged time at no less than the floor. That includes the drive to the pickup and the unpaid pickup grace. Minutes after the grace are a rider-paid Pickup wait line. Those billed minutes are not added again into the operator's engaged-minute scopes. If the grace stays unpaid, the per-minute floor on the other engaged time has to cover those minutes. How that unpaid time is handled is [question 49](../OPEN_QUESTIONS.md). The billed wait itself is decided in [question 25](../OPEN_QUESTIONS.md).
3. Keep cost pass-throughs on the operator line. They are not taken from the driver line. There is no driver subscription and no sign-up fee. A charge taken from the driver line would still reduce net earnings under the conservative reading, and the floors would have to be raised by that amount. The design has no such charge.

An optional warning when a floor is below the checklist amounts the operator entered does not block saving and does not change the floor. This is not legal advice.

## The quote

The quote is built from the [route estimate](ROUTING.md): the expected miles, and the expected minutes. Those times are estimates.

The occupied trip on the quote is the per-mile rate times the expected miles from pickup to dropoff, plus the per-minute rate times the expected minutes of that same route. The final fare uses measured miles and measured minutes where GPS recorded the drive, and route-filled miles and minutes in the gaps. The quoted total remains the maximum that can be charged. See [Routing](ROUTING.md).

The pickup empty drive is added. The return empty drive is added when the trip leaves the driver farther from the target than they started. Both are described below.

If the driver set a minimum fare, and the sum of the trip and the empty drives is lower, the quoted total is the minimum fare. That lift does not change the return charge, which is still held on its own. The minimum fare is the driver's. It is optional, and it stays off until the driver sets it. It is separate from the operator's rate floors. There is no minimum trip distance. A driver cannot refuse a ride because the trip is short. Whether the rate also has a base fee, and how that fee relates to the minimum fare, is open. The suggested minimum is not a base fee. See [Regional rules](REGIONAL_RULES.md) and [open questions](../OPEN_QUESTIONS.md).

The booking view shows each option's total fare, the car's make and model, and the time timeline. The total fare is the maximum that can be charged, and it includes the operator line. Each quote also shows the operator fee and the driver share. The Compare operators view shows those shares for each operator. The total locks on booking. A stop change during the ride can replace that total, and only after the rider confirms the new price. Who is charged when a trip is cancelled is in [Cancellation](CANCELLATION.md).

## Stops

A rider can add stops. The quote uses the full route at that driver's per-mile rate and per-minute rate.

A round trip, such as a store and back to the start, shows two prices side by side.

- One ride. The driver waits at the stop. The wait is the driver's per-minute rate times the minutes waited. The billed wait cannot exceed the driver's max wait.
- Two rides. The rider books the going trip now. The return is a tap-to-book reminder, the same kind as a scheduled ride. If the rider ignores it, nothing is held and nothing is charged.

A driver who does not accept rides with stops is not offered one. There is no operator fee for a stop or for the wait. See [Rider flow](RIDER_FLOW.md) and [Driver flow](DRIVER_FLOW.md).

A later booking can take the return charge off a quote that already locked, or cut the return back to the progress the driver has made. The rest of the quote stays. See [Ride chaining](RIDE_CHAINING.md).

## No redistribution of costs

No redistribution of costs. That is a core rule. The operator's cost of covering a driver is passed straight through to that driver at cost. Drivers do not subsidize each other. An optional operator margin defaults to 0% and cannot exceed 5% of the fare before the margin. It is the operator's own line. It does not move money between drivers. See [Operator settings](../OPERATOR_SETTINGS.md).

That cost is the insurance for that driver's coverage gaps under the per-driver split. A driver whose verified, unexpired, transportation network company policy covers those periods owes nothing for them. A period the operator always provides is the operator's coverage for that driver. If that cost is per driver, it is passed through to that driver at cost. If it is a shared cost, it is allocated by usage share, and the published method says so. See [Regional rules](REGIONAL_RULES.md).

The same rule covers the operator's other costs, such as payment processing, support, and state fees. A cost that follows one driver is passed through to that driver. A shared cost is allocated by usage share. A pass-through is not marked up. The optional margin is the capped line above it.

Every operator cost is collected on fare lines, by usage. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. The operator does not choose another way to collect. There is no direct bill to the driver. See [Cost engine](COST_ENGINE.md).

One case is a bounded exception. A balance a driver leaves behind, or a cost that cannot be attributed to a driver, becomes an operator cost. The operator can apply that cost to rides as a labeled line. While the driver is still on the network, that driver's costs stay on that driver's rides. See [open question 44](../OPEN_QUESTIONS.md).

On the default path, the cost engine builds the fare lines from the bills. The operator enters each cost as it is billed and does not pick the fee unit. Manual entry of the amounts below is an advanced override. It is off by default.

When the pass-through is built into the fare, the lines are:

- a per-mile amount
- a per-minute amount
- a flat amount per ride
- a percentage of the driver's fare

Each component above 0 is charged to the rider. Together they are the operator line. The driver line is the driver's charge from the driver's own rates, at or above the floors. On the driver app, in earnings and trip details, and on the operator dashboard and reports, those two lines are always separate. Operator money is never taken from the driver line or added into it. Driver money is never in the operator line. That split is a core rule. The percentage is a percentage of the driver's fare, added on the operator line for the rider to pay. It is not part of the driver's net earnings.

The booking view shows the list of options, and for each one the total fare, the make and model, the timeline, the operator fee, and the driver share. The total the rider sees locks when the rider books. A later change applies to a new quote. A booked trip keeps the total it locked, unless the rider confirms a stop change. That confirmation replaces the locked total.

After the ride, the receipt is always available. It shows any return-hold release as a discount. It shows the driver lines and the operator lines for the amount charged. Each operator line is labeled with its cost type. Those lines add up to the amount charged, to the cent, with no rounding slack. The breakdown is only on the receipt. The receipt also shows a map of the occupied trip, with the exact start and end trimmed. See [Routing](ROUTING.md). Extra notices on the receipt are an operator setting. The California preset adds the zero-tolerance notice. The NIST Handbook 44 field list stays off until the operator turns it on. Other fare-disclosure contents stay [open question 29](../OPEN_QUESTIONS.md). This is not legal advice.

On the default path, the cost engine counts the miles or minutes that incur the cost. Ride-period insurance uses the miles from accept to drop-off. Waiting-period insurance uses the time in the waiting period. The older span choice, from accept to drop-off or through the billed return, applies only when manual fee entry is on. See [question 27](../OPEN_QUESTIONS.md) and [Cost engine](COST_ENGINE.md).

Usage-based insurance costs go through those fare lines, on the trips of the driver the cost belongs to. A flat monthly cost is allocated by usage share and then collected as per-mile and per-minute rates that together equal that driver's share. A per-transaction cost is a per-ride rate. The next period true-up moves the rates forward. A flat amount split evenly across drivers is not allowed. Part-time drivers would then subsidize full-time drivers, and that breaks this rule. Nothing is collected as a monthly charge to the driver.

A usage-rated cost is allocated by each driver's engaged miles and engaged minutes. Those totals come from the engaged-time tracker. The allocation is trued up each earnings period.

Shared fixed costs that are not per driver are split by the usage that matches what the cost covers. Uninsured-motorist coverage and other passenger coverage use on-trip miles and minutes, from passenger pickup through drop-off. A waiting-period or app-on insurance bill that is per minute or per hour is converted into a per-engaged-mile rate and a per-engaged-minute rate on that driver's rides. Online idle time is not tracked. Servers use rides. There is no blanket split by engaged miles and engaged minutes. Each driver's share stays on that driver's own fares. The operator documents the allocation method and publishes it. The California amounts are an example preset. They are not the default.

## Cost-matched fees

Cost-matched fees are a core rule. Prices and costs are not arbitrary. Every operator fee is tagged with the real cost it recovers, and the unit of the fee matches how that cost scales.

The fees collected are the per-mile amount, the per-minute amount, the per-ride amount, the percentage of the fare, and each per-driver pass-through on the fare. A bill that is a fixed monthly amount is still tagged as that fixed cost. It is not collected as a monthly fee.

- A per-mile amount is for a cost rated by miles, such as insurance rated per insured mile.
- A per-minute amount is for a cost rated by time, such as insurance rated by online time or by engaged time.
- A per-ride amount is for a cost that is truly once per transaction, such as the fixed part of card processing.
- A percentage is for a cost the bill states as a percentage of a named base. Card processing names the total charged. A gross-receipts insurance component names that driver's trip fares, as the insurer defines them.
- A fixed monthly bill is tagged as a fixed monthly cost, then collected on fares by usage. It is not a monthly fee to the driver.

A mismatch is a fee whose unit does not match the cost it is tagged to. A percentage on a cost the bill does not state as a percentage, such as a per-mile premium, is a mismatch. A percentage insurance component is a match when the bill itself is a percentage and the base is named. Percentage-of-fare fees stay allowed on that rule. The operator settings screen shows a warning. The public cost report shows the same warning. Saving is still allowed. The warning does not change the fee. Manual fee entry uses the same disclosure. See [open question 38](../OPEN_QUESTIONS.md).

The project's aim is as close to 0% of ride revenue as possible. Cost-recovery fees stay. An optional operator margin defaults to 0% and cannot exceed 5% of the fare before the margin. The public cost report shows the margin. The receipt shows it on its own line when it is above 0. It sits on the operator line. It is not taken from the driver line.

The card fee is passed to the rider, including when a short ride makes it a larger share of the fare. See [Payments](PAYMENTS.md).

Each earnings period, and each cost-report period, the cost engine compares what was collected in each category with the actual cost of that category. The next period's rate changes automatically from that comparison. How far the rate moves in one period is [open question 39](../OPEN_QUESTIONS.md). Money collected above the cost, or below it, is corrected on later fees. It is not corrected by moving money from one driver to another. That would break no redistribution of costs. The published cost report shows the comparison, the derived rate, and the reason for it.

The cost report is generated every period and published. It is not optional. The report's period is not set.

A default that sets a price or a cost is a starting point. Where measured data exists, the default comes from that data, and the docs say it is a starting point. Examples are the expected release of a return hold, the 30-second rider standby window, and the idle time before a standby suggestion. The 30 seconds is the default until measured data replaces it. The idle-time default is not set. The data behind a return-hold estimate is still open. See [question 30](../OPEN_QUESTIONS.md), [question 34](../OPEN_QUESTIONS.md), and [question 36](../OPEN_QUESTIONS.md).

The cost report is generated every period and published. Riders and drivers use it to see that the pass-through matches the costs. The period of that report is not set. It shows the comparison and the forward rate change above, any unit mismatch, and the operator margin. The engine's rate change does not wait on a separate choice to publish.

While the driver wage module is on, the driver line is the driver's earnings. The operator line is excluded. It is not added to earnings, and it is not taken out of the driver line. There is no monthly subscription to subtract. An operator charge taken from the driver line would still be subtracted before the comparison with the Proposition 22 floor. The design has no such charge. The earnings period is at most 14 consecutive calendar days.

Under that reading, a charge taken from a driver whose earnings are at or below the floor recovers nothing. The top-up rises by the same amount. The operator line does not reduce the driver's earnings. This is a conservative reading of Business and Professions Code section 7453, not legal advice. Operators should confirm it with counsel. The comparison runs only while the driver wage module is on. While it is off, there is no wage adjustment. See [question 28](../OPEN_QUESTIONS.md).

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

The calculator can help the driver include their own transportation network company premium in those per-mile and per-minute rates. That premium is not a separate fare line. The driver line is the driver's own rates. Registration, loan interest, and a personal auto policy stay in the calculator. The operator's premium for a driver the operator insures is an operator line. It is not entered here. When the driver's verified policy is primary for a type, the operator line carries no cost for that type. See [open question 56](../OPEN_QUESTIONS.md) and [Regional rules](REGIONAL_RULES.md).

Empty miles are not part of this rate. The pickup drive and the return drive are charged on the trip, on their own. Putting them into the per-mile rate as well would count them twice.

## Pickup empty drive

The rider pays for the driver's drive from the driver's location to the pickup.

The charge is the driver's per-mile rate times the miles of that drive, plus the driver's per-minute rate times the predicted minutes of that drive. Both are the driver's own rates. There is no separate pickup rate.

A far driver costs more, so the cheapest options are usually the closest drivers. Across the network, that cuts driving with no rider in the car.

The return drive is also charged per minute, for the extra time only. That is [question 16](../OPEN_QUESTIONS.md).

## Return empty drive

The driver sets a dropoff/idle geofence. It is a personal setting. It only affects the return charge. It is not an operator limit on where a rider may be dropped off. See [Operator settings](../OPERATOR_SETTINGS.md). The usual target is the nearest edge of that zone, not the center.

At booking, record the driver's route distance to that edge. That is the booking distance. A driver who is already inside the zone has a booking distance of 0.

At the dropoff, measure the route distance to the nearest edge again. That is the dropoff distance.

The rider pays the return only for the dropoff distance minus the booking distance. That result is never below zero. A ride that ends closer to the zone, or at the same distance, has no return charge.

Example: the driver starts 8 miles out, and the dropoff is 10 miles out. The rider pays for 2 miles back, not 10.

A driver who started inside the zone is unchanged. The booking distance is 0, so a dropoff outside the zone is the whole drive back to the nearest edge. A dropoff inside the zone has no return charge.

The return is charged per mile and per minute. Both use the driver's own rates. The time part uses this same extra-only rule. The predicted time is for the extra distance, the drive from the dropoff back to the booking distance, not the full drive to the zone. See [question 16](../OPEN_QUESTIONS.md).

[Return hold](RETURN_HOLD.md) uses that time part, so partial pay has a minute side to measure.

Heading home is a driver switch. When it is on, the target is the driver's saved home address instead of the zone. The same extra-distance rule is measured to home. See [Driver flow](DRIVER_FLOW.md).

Whatever the empty-drive charge is, it locks with the rest of the quote. The return charge is held as pending. What the driver earns is in the return-hold note. Which per-mile rate applies, when the charge uses one, is [open question 14](../OPEN_QUESTIONS.md).

An optional operator pickup area can limit where a ride is picked up. It does not limit drop-offs. There is no operator drop-off area. See [Rider flow](RIDER_FLOW.md). A maximum pickup distance is still not part of this. It remains deferred in [Driver flow](DRIVER_FLOW.md).

## Rate assistant

The rate assistant is the screen where a driver sets rates. It suggests a per-mile rate, a per-minute rate, and an optional minimum fare. Use suggestion copies the per-mile and per-minute amounts. It does not turn the minimum on. A separate control accepts the minimum. Until then the minimum stays unset. A typed pair is checked against the floors and ceilings. The check rejects a pair outside the bounds. It does not change the numbers. The suggestion itself is clamped into those bounds. Floors apply only while the wage module is on.

Each cost is shown per mile and per minute, and the lines add up to the unclamped rates. Riders do not see this sheet. They see the quote.

### Costs that are already billed

The pickup drive, the occupied trip's miles and minutes, a stop wait, and a billed return are their own driver lines. The card fee and the operator's insurance are on the operator line. None of those go into the suggested rates as a second copy, and none of them go into the minimum.

Two shares cover costs no rider is billed for. Both default to 0%. That 0% is not an estimate of a city. The driver can change either share.

- Unbilled repositioning is miles no rider pays for. It is not a pickup and not a billed return. When the share is above 0, fuel, maintenance, and depreciation are grossed up by 1 divided by 1 minus that share. A monthly bill is not grossed up. Those dollars are already spread across the engaged miles and hours the driver expects.
- Unpaid waiting is online time between rides when no one has requested one. It is not the drive to a pickup. When the share is above 0, the profit per minute, after the tax gross-up, is grossed up the same way. The fixed monthly amount on the minute is not grossed up.

### Fuel, depreciation, and monthly costs

Fuel can be typed per mile. The helper can also divide a price per gallon by miles per gallon, or a price per kilowatt-hour by miles per kilowatt-hour. The helper only fills the per-mile number.

Depreciation is optional and separate from the car payment. It is the value now, minus the expected value later, divided by the miles between those values. A loan payment pays the car down. Entering the full payment and the full drop counts that drop twice, unless the payment is interest only. The screen says so when both are set. Both amounts are still counted. The driver chooses which one to leave out.

Monthly costs each have their own line: car payment, personal insurance, phone and data, registration and fees, washes and cleaning, a wheelchair-accessible or pet setup, and any other named monthly cost. When both engaged miles and engaged hours are set, half of each monthly amount goes to miles and half to minutes. That is the existing fixed-cost split. The rates are the sum of the lines. Rounding each line on its own can differ by a microcent from rounding the sum once.

### Take-home profit and tax

The hourly amount the driver enters is take-home. It is grossed up with Schedule SE before it is divided by 60. That is [question 99](../OPEN_QUESTIONS.md).

Net profit is multiplied by 92.35%. Social Security is 12.4% of that net amount, only up to the wage base that W-2 Social Security wages have not already filled. Medicare is 2.9% of the whole net amount. Additional Medicare is 0.9% of the amount by which net earnings plus Medicare wages exceed the threshold. Half of the Social Security and Medicare tax, not Additional Medicare, is deducted before income tax. Income tax is the percentage the driver types. The default is 0%. The assistant does not estimate it. An income-tax rate of 100% or more is rejected, and so is a rate that leaves no take-home after self-employment tax.

For 2026 the Social Security wage base is $184,500. The default Additional Medicare threshold is $200,000, for single, head of household, and qualifying surviving spouse. Married filing jointly is $250,000. Married filing separately is $125,000. Net earnings under $400 are not taxed when the amount is a tax year. One hour is not treated as a year under $400. When the driver enters the online hours they expect this year, the wage base and Additional Medicare apply to that year. When they leave it blank, the suggestion assumes the year stays under the wage base and under the $200,000 threshold. Passing a self-employment rate of 0 skips self-employment tax. Any other rate is not a flat percentage. The assistant uses Schedule SE.

The IRS page "Self-employment tax (Social Security and Medicare taxes)" was reviewed November 27, 2026: [https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes](https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes). Schedule SE is [https://www.irs.gov/pub/irs-pdf/f1040sse.pdf](https://www.irs.gov/pub/irs-pdf/f1040sse.pdf). Additional Medicare is Form 8959, [https://www.irs.gov/pub/irs-pdf/f8959.pdf](https://www.irs.gov/pub/irs-pdf/f8959.pdf). The deductible half of the self-employment tax, not including Additional Medicare, is on Schedule 1 (Form 1040), [https://www.irs.gov/pub/irs-pdf/f1040s1.pdf](https://www.irs.gov/pub/irs-pdf/f1040s1.pdf). This is not tax advice.

The IRS business standard mileage rate is shown on the screen and is not used in the math. It is a deduction on a tax return. From January 1 through June 30, 2026 the business rate was 72.5 cents a mile (Notice 2026-10). From July 1 through December 31, 2026 it is 76 cents a mile (Announcement 2026-11, Internal Revenue Bulletin 2026-29). The rate page is [https://www.irs.gov/tax-professionals/standard-mileage-rates](https://www.irs.gov/tax-professionals/standard-mileage-rates). The bulletin is [https://www.irs.gov/irb/2026-29_IRB](https://www.irs.gov/irb/2026-29_IRB). This is not tax advice.

### Minimum fare

The suggested minimum uses only per-ride costs that are not already billed.

1. Free pickup grace, in minutes. Unpaid. The driver's own setting. The default is 2, and the range is 0 to 5. Minutes after it are the Pickup wait line and are not in this minimum. [Question 25](../OPEN_QUESTIONS.md) is decided.
2. Loading and unloading minutes that the route time does not include. The editable default is 2. That is a planning estimate, not a measurement.
3. Turnaround minutes after a drop-off: pulling over, finishing up, and getting ready for the next request. The editable default is 2. That is a planning estimate, not a measurement.
4. Cleaning and supplies per ride. The driver can type it per ride, or type a monthly amount that is divided by the rides they expect. That monthly amount is not also added to the washes line.
5. Any other named per-ride cash cost.

Suggested minimum = (minutes 1 + 2 + 3) × the all-in per-minute amount + the cash costs (4 + 5). The all-in per-minute amount is the fixed time cost plus the tax-grossed profit, including the unpaid-waiting gross-up. It is taken before this spread and before the operator clamp. The total is rounded up to the next $0.25. An amount already on a $0.25 step stays there. A suggestion of $0 leaves the minimum off.

The minimum only lifts a short ride. On a long ride these minutes are not charged unless the driver also spreads them into the rates. The control is "Also spread per-ride time into my rates". It defaults to off. When it is on, the per-ride minutes are priced at the all-in per-minute amount, multiplied by the rides expected that month, and spread across the engaged hours. They go on the per-minute rate only, not on the 50/50 mile split, because they are a time cost. They are left out of the minimum, so a short ride does not pay them twice. The cash costs stay on the minimum. The spread needs an expected ride count and expected engaged hours.

A per-ride base fee is still an open question. This suggestion is not that fee, and the screen does not build one.

### Nearby published rates

The assistant can compare the suggestion with other drivers' published rates in the same area. The comparison uses aggregates only: the median and the 25th to 75th percentile, for the per-mile rate and for the per-minute rate. The requesting driver is excluded. Below 10 other drivers the comparison is hidden. The hidden result has no sample size and no rates, because a smaller group could reveal one driver's rate. The engine does not query a database. Demo mode supplies a mock behind the same shape. The backend query should return one row and no driver id:

```sql
select
  count(*)::int as sample_size,
  case when count(*) >= 10 then percentile_cont(0.25) within group (order by per_mile_microcents) end as per_mile_p25,
  case when count(*) >= 10 then percentile_cont(0.50) within group (order by per_mile_microcents) end as per_mile_median,
  case when count(*) >= 10 then percentile_cont(0.75) within group (order by per_mile_microcents) end as per_mile_p75,
  case when count(*) >= 10 then percentile_cont(0.25) within group (order by per_minute_microcents) end as per_minute_p25,
  case when count(*) >= 10 then percentile_cont(0.50) within group (order by per_minute_microcents) end as per_minute_median,
  case when count(*) >= 10 then percentile_cont(0.75) within group (order by per_minute_microcents) end as per_minute_p75
from published_rates
where area_id = $1
  and driver_id <> $2
  and distance_miles <= 25
  and published_at >= now() - interval '90 days';
```

Nearby means other drivers within 25 miles. Only a rate published in the last 90 days counts. That is [question 101](../OPEN_QUESTIONS.md). The screen still hides a sample under 10 even if a query returned the percentiles.

## Showing the cost

The breakdown, the suggested per-mile rate, the suggested per-minute rate, and the suggested minimum are shown on the same screen where the driver sets the rates, in the same view, before they confirm. The point is that underpricing is obvious. Riders do not see this cost. They see the quote.

## See also

- [Return hold](RETURN_HOLD.md) — the pending return charge, and partial pay
- [Ride chaining](RIDE_CHAINING.md) — when a later booking changes the return
- [Driver flow](DRIVER_FLOW.md) — changing a rate, and the price a booked ride keeps
- [Rider flow](RIDER_FLOW.md) — the fare the rider sees, and the check when the rider taps
- [Routing](ROUTING.md) — the miles and the predicted minutes
- [Payments](PAYMENTS.md) — the card fee on a short ride
- [Regional rules](REGIONAL_RULES.md) — operator floors on the driver's rates, and the Proposition 22 description
- [Cancellation](CANCELLATION.md) — who is charged when a trip is cancelled
- [Open questions](../OPEN_QUESTIONS.md) — whether the return uses a separate rate
- [Decisions](../DECISIONS.md)
