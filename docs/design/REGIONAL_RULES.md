# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values are for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law. A checked suggestion, such as the California and San Diego rate floors below, is a reference the operator can keep, lower, or turn off. It is not a core rule.

## California

California is the example. Proposition 22 guarantees app-based drivers 120% of the local minimum wage for engaged time, plus a per-engaged-mile amount.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered. The guarantee is reconciled over a pay period, not on each trip by itself.

The operator sets that guarantee as two floors on the rates a driver chooses: a per-minute floor and a per-mile floor. A driver cannot publish a rate below the floor set for it. Either floor can be none. The floors are operator settings. They are not core rules, and the software does not hardcode them. See [Operator settings](../OPERATOR_SETTINGS.md).

A California and City of San Diego reference config suggests 35.5 cents per minute and 37 cents per mile. Those are suggestions for 2026, so an operator who keeps them does not owe a top-up:

- The California Treasurer's 2026 amount is $0.37 per engaged mile. The suggested per-mile floor is 37 cents.
- The statewide minimum wage of $16.90, at 120%, is $20.28 an hour, about 33.8 cents a minute.
- The City of San Diego minimum wage of $17.75, at 120%, is $21.30 an hour, about 35.5 cents a minute. The suggested per-minute floor uses this higher city rate.

An operator may set lower floors, or none. An operator who does is responsible for any Proposition 22 top-up. A different city's minimum wage can be higher than San Diego's. The reference config does not cover that city. The operator there sets the floors that match the local wage.

Sources, checked 2026-12-07: the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), and the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave).

Other places are the same kind of setting. A contributor describes the duty and can suggest numbers they have checked. The operator still sets the values.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the region, the two rate floors, and the other operator settings
- [Pricing](PRICING.md) — drivers set the rates; a floor can refuse a rate below the operator's number
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
