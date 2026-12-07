# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a setting for a region. It is not a rule hardcoded into the software. A region is a place an operator selects, such as a city, a state, or a country. The settings say which duties are on, and they hold the values an operator fills in. The core software reads those settings.

A place with no contributed rules has none. The software does not invent any.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs.

Numeric values stay blank for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law, and this project does not treat an unchecked number as the default.

## California

California is the example. That region enforces the Proposition 22 minimum earnings floor for app-based drivers.

The operator configures the floor. The software does not ship a dollar amount for it. With the region turned on, a driver cannot publish a fare below the floor the operator entered. The fare is the upfront quote for a trip. The driver sets a fare that meets it. If the driver's own fare is already higher, that fare stands.

Other places are the same kind of setting. A contributor describes the duty and leaves the values for the operator.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the region, the earnings floor, and the other operator settings
- [Pricing](PRICING.md) — drivers set the fare; a region can refuse one that falls short of a configured floor
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
