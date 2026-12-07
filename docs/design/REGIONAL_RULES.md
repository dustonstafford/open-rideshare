# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. The rate floors are two of those values. The operator sets them. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values are for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law. The rate floors default to 0. The 2026 California and San Diego figures below are reference examples in the operator notice. They are not the default, and they are not a core rule.

## California

California is the example. [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) is the earnings guarantee for app-based drivers.

The operator sets a per-minute floor and a per-mile floor by hand. The recommended default for each is 0, which means no floor. The app does not look up a city, and there is no jurisdiction dataset. A driver cannot publish a rate below a floor the operator set above 0. See [Operator settings](../OPERATOR_SETTINGS.md) and [Pricing](PRICING.md).

The floor screen describes the legal duty. Where Proposition 22 applies, drivers must earn at least 120 percent of the applicable minimum wage of the pickup location for all engaged time. That time is both the drive to the pickup and the ride itself. The pickup location's rate applies to the whole ride, even when the ride crosses a city line. Drivers must also earn the required amount per engaged mile. In 2026 that amount is $0.37. If the operator sets the floors below this requirement, the operator must compensate drivers for the difference.

Section 7453(d)(1) defines the applicable minimum wage. It is the state minimum wage for all industries. If the passenger is picked up inside a local government that has a higher minimum wage generally applicable to all industries, it is that local wage. The wage is determined at the pickup and applies to all engaged time spent completing that request. A wage that applies only to one industry, such as fast food, is not this wage.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered.

Reference figures for 2026. They are examples for the notice. They are not the default floors:

- California, where no higher local wage applies: minimum wage $16.90, which is $20.28 an hour at 120 percent, about 33.8 cents a minute, plus $0.37 a mile.
- A pickup in the City of San Diego: minimum wage $17.75, which is $21.30 an hour at 120 percent, about 35.5 cents a minute, plus $0.37 a mile. That San Diego rate covers the whole ride, including a drive to the pickup that started outside the city, and a dropoff outside the city.

The guarantee is checked per earnings period. Section 7453(d)(2) says the earnings period is a pay period the operator sets, not longer than 14 consecutive calendar days. Section 7453(e) says the floor may be calculated on an average basis over that period. Section 7453(b) says that if net earnings are lower, the operator includes the difference in the driver's earnings no later than the next earnings period.

Section 7453(d)(3) defines net earnings. Tips, tolls, and airport fees do not count. The section also excludes cleaning fees and other customer pass-throughs. The amount may include incentives or other bonuses.

Sources, checked 2026-12-07: [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453), the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), and the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave).

Other places are the same kind of setting. A contributor describes the duty and leaves the values for the operator.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the two rate floors, the notice, and the earnings period
- [Pricing](PRICING.md) — drivers set the rates; a floor can refuse a rate below the operator's number
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
