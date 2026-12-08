# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. The rate floors are two of those values. The operator sets them. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values are for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law. The rate floors default to 0. The 2026 California and San Diego figures below are reference examples in the operator notice. They are not the default, and they are not a core rule.

## California

California is the example. [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) is the earnings guarantee for app-based drivers.

The operator sets a per-minute floor and a per-mile floor by hand. The recommended default for each is 0, which means no floor. The app does not look up a city, and there is no jurisdiction dataset. A driver cannot publish a rate below a floor the operator set above 0. A California operator who wants no top-up follows the zero top-up checklist. The floors stay manual. The top-up report stays as a safety net. See [Operator settings](../OPERATOR_SETTINGS.md) and [Pricing](PRICING.md).

The floor screen describes the legal duty. These Proposition 22 requirements apply only to rides picked up in California. An operator elsewhere should check that place's own state and local driver pay laws. Where Proposition 22 applies, drivers must earn at least 120 percent of the applicable minimum wage of the pickup location for all engaged time. That time is both the drive to the pickup and the ride itself. The pickup location's wage applies to the whole ride, even when the ride crosses a city line. Only the wage part varies by city. The per-mile amount is $0.37 per engaged mile for 2026, and it is the same statewide across all of California. The [California State Treasurer](https://www.treasurer.ca.gov/prop-22) adjusts that amount yearly for inflation. If the operator sets the floors below this requirement, the operator must compensate drivers for the difference.

Section 7453(d)(1) defines the applicable minimum wage. It is the state minimum wage for all industries. If the passenger is picked up inside a local government that has a higher minimum wage generally applicable to all industries, it is that local wage. The wage is determined at the pickup and applies to all engaged time spent completing that request. A wage that applies only to one industry, such as fast food, is not this wage.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered.

Reference figures for 2026. They are examples for the notice. They are not the default floors:

- California, where no higher local wage applies: minimum wage $16.90, which is $20.28 an hour at 120 percent, about 33.8 cents a minute, plus $0.37 per engaged mile.
- A pickup in the City of San Diego: minimum wage $17.75, which is $21.30 an hour at 120 percent, about 35.5 cents a minute. The mileage amount stays $0.37 per engaged mile. That San Diego wage covers the whole ride, including a drive to the pickup that started outside the city, and a dropoff outside the city.

The guarantee is checked per earnings period. Section 7453(d)(2) says the earnings period is a pay period the operator sets, not longer than 14 consecutive calendar days. Section 7453(e) says the floor may be calculated on an average basis over that period. Section 7453(b) says that if net earnings are lower, the operator includes the difference in the driver's earnings no later than the next earnings period.

Section 7453(d)(3) defines net earnings as all earnings received by an app-based driver in an earnings period. Tips, tolls, cleaning fees, airport fees, and other customer pass-throughs do not count. Section 7453(d)(3)(A) is the exclusion. The amount may include incentives or other bonuses. Section 7453(a) says the net earnings floor cannot be reduced. The statute does not say how a fee the network charges the driver is treated. The tracker's conservative default is below.

## Engaged-time tracker

The software keeps an engaged-time and engaged-mile tracker. It is always on. An operator cannot turn it off. Operators rely on it when the rate floors are 0, or below the legal minimum. It also runs when the floors are higher.

For each driver, and for each earnings period, the tracker records each ride as aggregates:

- engaged minutes, from acceptance through drop-off, including the drive to the pickup, any wait at the pickup, and the ride
- engaged miles over that same span
- the pickup jurisdiction, as a tag for which minimum wage applies, not a street address
- net earnings for that ride, excluding tips, tolls, airport fees, and cleaning fees. Other customer pass-throughs are excluded. Incentives or other bonuses may be included. The driver line is these earnings. The operator line is excluded. It is not added, and it is not taken out of the driver line.

Idle time while the driver is online, with no accepted ride, is not engaged time and is not recorded here. The period total is the sum of those ride records. The record does not keep a route or any other location history. See [Privacy](PRIVACY.md).

The operator has a reference view for the period. For rides picked up in California, it computes a floor for each pickup location: 120 percent of that location's applicable minimum wage times the engaged hours there, plus $0.37 times the engaged miles there. Engaged hours are the recorded minutes divided by 60. For 2026, $0.37 is the statewide amount. The [California State Treasurer](https://www.treasurer.ca.gov/prop-22) adjusts it yearly for inflation. Only the wage part changes with the city. The driver's floor is the sum of those location floors. Rides picked up outside California are not part of that sum. Before the comparison, the view subtracts any operator charge taken from the driver line. The design takes none. Operator costs are on the operator line. If the earnings that remain are lower than the floor, it shows the shortfall. That is the amount to add to the driver's earnings by the next earnings period. The view does not change the rate floors the operator set.

The driver line is the driver's earnings. The operator line is excluded, as section 7453(d)(3)(A) leaves out customer pass-throughs. There is no monthly subscription to subtract. For California pickups, an operator charge taken from the driver line would still be subtracted before the floor comparison. The design has no such charge. Operator costs are rider-paid fare lines. The earnings period is at most 14 consecutive calendar days. The operator line is not subtracted from the driver line.

In California, a charge taken from a driver whose earnings are at or below the floor recovers nothing. The top-up rises by the same amount. The operator line does not reduce those earnings. This is a conservative reading, not legal advice. Operators should confirm it with counsel. Outside California, no Proposition 22 adjustment applies. See [question 28](../OPEN_QUESTIONS.md).

The operator supplies the applicable minimum wage for each California pickup place in that view. The 2026 reference figures above are $16.90 where no higher local wage applies, and $17.75 for a pickup in the City of San Diego. Those wage entries are for this reference report only. They do not change the rate floors, and they are not an automatic jurisdiction dataset.

A driver can see their own totals for the period: engaged minutes, engaged miles, net earnings, and, for their California pickups, the reference floor and any shortfall. The shortfall is after the driver-side charges above are subtracted. A driver does not see another driver's totals.

## Transportation network company insurance

California Public Utilities Code section 5433, as amended by SB 371, effective January 1, 2026, is the insurance rule for a transportation network company. The settings screen shows these amounts as the requirement for rides picked up in California. The text is at [section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433).

Most US states have their own transportation network company insurance laws. The operator must check the law where they operate. Operating without adequate coverage exposes the operator and the drivers to personal liability. This is not legal advice.

For a place where the California requirements do not apply, the operator can turn the insurance requirements off or set custom amounts. No recommended default is set. When the requirements are off, drivers do not upload a policy, and an expired policy does not take a driver offline. Custom amounts replace the California figures for that service. The per-driver split below still applies to custom amounts, and to any other coverage period the operator configures.

The split is not one choice for every driver. When the requirements are on, the operator chooses, for each configurable period, whether to accept driver coverage, require it, or always provide it. The configurable periods are the waiting-period primary, the ride-period primary, and any other period the operator adds. No recommended default is set for those choices.

The app then computes an effective split for each driver from that driver's verified, unexpired policies that are written for transportation network company use.

- A period the driver's verified policy covers is driver-held, when the operator accepts or requires driver coverage for that period.
- A gap is operator-held when the operator accepts driver coverage for that period. The driver can still go online.
- A gap keeps the driver offline when the operator requires driver coverage for that period. The driver cannot go online until a verified policy covers it.
- A period the operator always provides is operator-held for every driver. The driver's policy does not change it.

The ride period runs from accept until the ride is complete, or until the transaction on the app is complete, whichever is later. Primary coverage for that period is $1,000,000 for death, personal injury, and property damage.

The waiting period has two slices. The first is from log on until the driver accepts a ride. The second is from the end of the ride period until the driver accepts another ride or logs off. Primary coverage for that period is at least $50,000 per person and $100,000 per incident for death and personal injury, and at least $30,000 for property damage.

Offline standby is a different state. The app may be open, and the driver may have opted into demand notices, but the driver is offline. The driver cannot be dispatched and cannot accept a request. The design intends that standby is not this waiting period, because the driver is not available to receive or accept requests. Whether California, or an insurer, treats standby as logged on and available is open. This paragraph is not a coverage opinion. See [open question 32](../OPEN_QUESTIONS.md) and [Driver flow](DRIVER_FLOW.md). This is not legal advice.

California transportation network company coverage applies when the driver is logged on and available, or when the driver is on a ride. A driver who is registered and offline is outside that requirement. The design reads that as no transportation network company coverage for that offline driver under this statute. Some policies still charge per rostered driver, or charge a minimum premium. That is why a dormant driver is removed from the roster where the policy allows. Whether standby counts as logged on and available stays open, above. This paragraph is not a coverage opinion. See [Driver flow](DRIVER_FLOW.md). This is not legal advice.

When the operator uses the California amounts, two coverages stay with the operator for every driver. The per-period choice cannot move them. A custom setting can use different amounts. Off does not apply these California figures.

- Excess coverage of at least $200,000 per occurrence for the waiting period. It insures the operator and the driver for liability above the waiting-period primary limits.
- Uninsured and underinsured motorist coverage of $60,000 per person and $300,000 per incident. It runs while a passenger is in the vehicle, from entry until the passenger exits. It is primary over any other uninsured or underinsured motorist coverage.

A driver policy counts toward a period only when the operator verifies two things. The policy is maintained. It is written to cover the driver's use of the vehicle on the operator's platform. A personal auto policy does not qualify. Coverage under the transportation network company policy does not wait on a personal auto policy denying the claim.

If a driver policy that was counted toward this section lapses or ceases, the operator provides the coverage this section requires, beginning with the first dollar of a claim. An operator who accepts driver coverage still needs backup coverage for the gaps.

When the requirements are on, the driver may upload proof: the insurer, the policy number, the coverage limits for each period, the transportation network company endorsement, and the expiry. The operator verifies the upload. An unverified upload does not count. The app tracks the expiry and reminds the driver and the operator before it.

Each driver sees their effective split: which periods they hold, and which the operator holds. They also see which added coverage would change that split, and that covering a gap themselves removes the cost of that gap. The operator sees a breakdown of drivers by coverage tier. A tier is the set of periods that driver's verified policy covers.

The operator's cost of the gaps it covers for a driver is passed through to that driver at cost. There is no markup. A driver whose verified policy covers every gap owes nothing for that coverage. A period the operator always provides is the operator's coverage for that driver. If that cost is per driver, it is passed through the same way. If it is a shared cost, it is allocated by usage share. The two operator-only coverages above are not gaps. They are shared costs, allocated by each driver's usage share, along with other shared fixed costs such as servers. See [Pricing](PRICING.md).

When a verified policy expires, the app recalculates that driver's split immediately, and it recalculates that driver's pass-through with it. A period that policy no longer covers becomes operator-held when the operator accepts driver coverage, and the driver stays online. That same period takes the driver offline when the operator requires it, until a renewal is verified. There is no money penalty and no star penalty. A period the operator always provides does not change. When the requirements are off, that upload is not required and expiry does not take the driver offline. See [Operator settings](../OPERATOR_SETTINGS.md).

What those operator policies cost, and whether per-mile or usage-based options exist for small operators, is open. See [open question 26](../OPEN_QUESTIONS.md).

Sources, checked 2026-12-07: [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453), the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave), and [Public Utilities Code section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433).

Other places are the same kind of setting. A contributor describes the duty and leaves the values for the operator.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

A receipt is always available after the ride. It is the place for any California fare disclosure. Whether the California Public Utilities Commission, or another California rule, requires specific contents is open. That disclosure is not on the booking view. See [open question 29](../OPEN_QUESTIONS.md).

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the rate floors, the earnings period, the tracker, and the insurance split
- [Open questions](../OPEN_QUESTIONS.md) — the cost of operator transportation network company policies
- [Privacy](PRIVACY.md) — the tracker stores ride and period aggregates, not a location trail
- [Driver flow](DRIVER_FLOW.md) — offline standby, which the design keeps outside the waiting period until that is confirmed
- [Pricing](PRICING.md) — drivers set the rates; a floor can refuse a rate below the operator's number
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
