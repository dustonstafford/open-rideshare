# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. Rate floors are the exception: they follow the pickup point, from a dataset, and the operator can override an area. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values are for the operator to set, except the rate floors. Those are looked up from the pickup point. A place with no row in the jurisdiction dataset has floors of 0. A contributed place does not ship a number the contributor has not checked against the current law. Checked figures, such as the 2026 California examples below, belong in the dataset. They are not one default for every operator, and they are not a core rule.

## Rate floors by pickup

This supersedes one floor for the whole service. The operator does not pick a single per-minute floor and a single per-mile floor.

For each ride, the app finds the jurisdiction that contains the pickup point. That place's per-minute floor and per-mile floor apply to the whole ride. They apply to the drive to the pickup, which can start in another city. They apply to the rest of the engaged time. They do not change if the ride crosses into another city. The dropoff does not set the floor. The driver's location at accept does not set the floor.

The per-minute floor is 120 percent of the applicable minimum wage, divided by 60. The per-mile floor is that jurisdiction's per-mile rate. Where the dataset has no requirement, both floors are 0. That is the recommended default for a place with no legal minimum.

An operator override for the area replaces the dataset floor, including when the override is lower. On the quote, each of the driver's rates is raised to that effective floor when the driver's rate is lower. A floor of 0 leaves the driver's rate as set. See [Pricing](PRICING.md).

## The jurisdiction dataset

The floors come from a versioned dataset. Each place in it has a boundary, a minimum wage, and a per-mile rate. The app calculates the per-minute floor from the wage. It does not store a separate per-minute number that can drift from the wage.

The dataset is updated at least yearly, each January 1. A wage or per-mile rate that takes effect on another date is updated by that date.

Who maintains the dataset is open. One candidate is a community-maintained data file in this repository. How an operator is alerted when a value changes is open with it. See [open question 26](../OPEN_QUESTIONS.md). An operator can override any place. The override is the operator's own setting. It is not a change to the shared dataset.

The override screen shows this notice: the app sets the floors from the pickup, a place with no legal minimum stays at 0, and the operator can set an area lower. If the operator sets a floor below the legally required minimum for that area, the operator must compensate drivers for the difference. In California, that compensation includes Proposition 22 pay-period top-ups.

## California

California is the example. [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) is the earnings guarantee for app-based drivers.

Section 7453(d)(1) defines the applicable minimum wage. It is the state minimum wage for all industries. If the passenger is picked up inside a local government that has a higher minimum wage generally applicable to all industries, it is that local wage. The wage is determined at the pickup and applies to all engaged time spent completing that request. A wage that applies only to one industry, such as fast food, is not this wage.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered.

The per-minute floor is 120 percent of that applicable wage, divided by 60. The per-mile floor is the Treasurer's per-mile compensation for vehicle expenses. For 2026 that amount is $0.37 per engaged mile.

Examples for 2026, calculated from those rules. They are dataset rows, not a default for every pickup:

- A pickup in the City of San Diego uses the city wage of $17.75. At 120 percent that is $21.30 an hour, about 35.5 cents a minute, plus $0.37 a mile. Those floors cover the whole ride, including a drive to the pickup that started outside the city, and a dropoff outside the city.
- A pickup in California where no higher local wage applies uses the state wage of $16.90. At 120 percent that is $20.28 an hour, about 33.8 cents a minute, plus $0.37 a mile.
- A pickup in a place with no earnings requirement uses 0 and 0.

The guarantee is checked per earnings period, not as a separate invoice for each ride. Section 7453(d)(2) says the earnings period is a pay period the operator sets, not longer than 14 consecutive calendar days. Section 7453(e) says the floor may be calculated on an average basis over that period. One ride does not have to meet the floor by itself, as long as the driver's net earnings for the period meet the floor for that period. Section 7453(b) says that if net earnings are lower, the operator includes the difference in the driver's earnings no later than the next earnings period.

Section 7453(d)(3) defines net earnings. The amount does not include gratuities, tolls, cleaning fees, airport fees, or other customer pass-throughs. The amount may include incentives or other bonuses.

The per-ride floors above are how a quote stays at the pickup jurisdiction's rates. The period check still runs. A lower override, or engaged time the quote does not charge, can leave a gap that the period comparison has to pay.

Sources, checked 2026-12-07: [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453), the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), and the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave).

Other places are the same kind of dataset row. A contributor describes the duty and can add checked numbers. The operator can still override them.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the dataset, a per-area override, and the earnings period
- [Pricing](PRICING.md) — the driver's rates, raised to the pickup floors on a ride
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
