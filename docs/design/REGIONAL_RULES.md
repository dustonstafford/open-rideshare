# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values are for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law. The rate floors default to 0. A notice can show checked examples, such as the 2026 California and San Diego figures below. Those examples are not the default, and they are not a core rule.

## California

California is the example. Proposition 22 guarantees app-based drivers 120% of the local minimum wage for engaged time, plus a per-engaged-mile amount.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered. The guarantee is reconciled over a pay period, not on each trip by itself.

The operator sets that guarantee as two floors on the rates a driver chooses: a per-minute floor and a per-mile floor. A driver cannot publish a rate below a floor that is above 0. The recommended default for each floor is 0, which means no floor. The floors are operator settings. They are not core rules, and the software does not hardcode a required amount. See [Operator settings](../OPERATOR_SETTINGS.md).

The operator screen shows 0, and this notice: some jurisdictions legally require a minimum, California Proposition 22 is one example, and an operator in those places should set the floors to that requirement. If an operator sets the floors below the legally required minimum in their jurisdiction, including leaving them at 0, the operator must compensate drivers for the difference. In California, that compensation includes Proposition 22 pay-period top-ups.

The notice uses these 2026 figures as examples. They are not the default:

- The California Treasurer's amount is $0.37 per engaged mile.
- The statewide minimum wage of $16.90, at 120%, is $20.28 an hour, about 33.8 cents a minute.
- The City of San Diego minimum wage of $17.75, at 120%, is $21.30 an hour, about 35.5 cents a minute.

A different city's minimum wage can be higher than San Diego's. These examples do not cover that city. The operator there sets the floors that match the local wage.

Sources, checked 2026-12-07: the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), and the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave).

Other places are the same kind of setting. A contributor describes the duty and can suggest numbers they have checked. The operator still sets the values.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the region, the two rate floors, and the other operator settings
- [Pricing](PRICING.md) — drivers set the rates; a floor can refuse a rate below the operator's number
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
