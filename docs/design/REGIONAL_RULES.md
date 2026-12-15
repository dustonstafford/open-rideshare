# Regional rules

The software has to work anywhere. Matching, pricing, and booking do not assume a country.

Local law is a region the operator selects. It is not a rule hardcoded for every deployment, and it is not detected from a map. A region is a place an operator selects, such as a city, a state, or a country. Selecting a region turns on the compliance modules that region's law requires. It does not fill wage floors or insurance amounts. The operator enters those. Driver wage rules, insurance requirements, and background checks are the modules. `us-ca` turns on all three. `none` turns on none. The platform does not turn a module on from a GPS location, a pickup, or a drop-off. See [Compliance modules](COMPLIANCE_MODULES.md).

A place with no contributed rules has none. The software does not invent any. Where a place has none of these duties, the operator runs with the modules off and with no extra fields.

## Contributing a region

Anyone can contribute a region, the same way they can contribute any other part of the project. A contribution names the place, links the legal source, and lists the settings that place needs. The folder, the registry, and the checklist are in [Extending](../EXTENDING.md).

Numeric values are for the operator to set. A contributed region does not ship a number the contributor has not checked against the current law. While the driver wage module is off, the rate floors are 0. The 2026 California and San Diego figures below are the text of an example preset. They are not the default, and they are not a core rule. The operator applies that preset only by choosing it.

## California

California is the example preset for the driver wage module, not a default. [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453) is the earnings guarantee for app-based drivers. The text below is what that preset fills when the operator chooses to apply it. While the module is off, none of this comparison runs.

When the module is on, the operator sets a per-minute floor and a per-mile floor by hand. The app does not look up a city, and there is no jurisdiction dataset. A driver cannot publish a rate below a floor the operator set above 0. An operator who wants no top-up follows the zero top-up checklist. The floors stay manual. The top-up report runs only while the module is on. See [Operator settings](../OPERATOR_SETTINGS.md) and [Pricing](PRICING.md).

The preset describes the duty in these words. These Proposition 22 requirements apply only to rides picked up in California. An operator elsewhere should check that place's own state and local driver pay laws. Where Proposition 22 applies, drivers must earn at least 120 percent of the applicable minimum wage of the pickup location for all engaged time. That time is both the drive to the pickup and the ride itself. The pickup location's wage applies to the whole ride, even when the ride crosses a city line. Only the wage part varies by city. The per-mile amount is $0.37 per engaged mile for 2026, and it is the same statewide across all of California. The [California State Treasurer](https://www.treasurer.ca.gov/prop-22) adjusts that amount yearly for inflation. If the operator sets the floors below this requirement, the operator must compensate drivers for the difference.

Section 7453(d)(1) defines the applicable minimum wage. It is the state minimum wage for all industries. If the passenger is picked up inside a local government that has a higher minimum wage generally applicable to all industries, it is that local wage. The wage is determined at the pickup and applies to all engaged time spent completing that request. A wage that applies only to one industry, such as fast food, is not this wage.

Engaged time runs from accept to drop-off. It includes the drive to the pickup. It includes time the driver is waiting at the pickup after accept. Idle time while the driver is online, with no accepted ride, is not covered.

Reference figures for 2026. They are examples for the notice. They are not the default floors:

- California, where no higher local wage applies: minimum wage $16.90, which is $20.28 an hour at 120 percent, about 33.8 cents a minute, plus $0.37 per engaged mile.
- A pickup in the City of San Diego: minimum wage $17.75, which is $21.30 an hour at 120 percent, about 35.5 cents a minute. The mileage amount stays $0.37 per engaged mile. That San Diego wage covers the whole ride, including a drive to the pickup that started outside the city, and a dropoff outside the city.

The guarantee is checked per earnings period. Section 7453(d)(2) says the earnings period is a pay period the operator sets, not longer than 14 consecutive calendar days. Section 7453(e) says the floor may be calculated on an average basis over that period. Section 7453(b) says that if net earnings are lower, the operator includes the difference in the driver's earnings no later than the next earnings period.

Section 7453(d)(3) defines net earnings as all earnings received by an app-based driver in an earnings period. Tips, tolls, cleaning fees, airport fees, and other customer pass-throughs do not count. Section 7453(d)(3)(A) is the exclusion. The amount may include incentives or other bonuses. Section 7453(a) says the net earnings floor cannot be reduced. The statute does not say how a fee the network charges the driver is treated. The tracker's conservative default is below.

## Access for All

The California example preset includes the TNC Access for All fee. The operator applies the preset only by choosing it. The fee is ten cents on each completed trip that originates in a California county. It is not editable. The sources, the offset, the exemption, and the wheelchair-accessible flag are in [Accessibility and pets](ACCESSIBILITY_AND_PETS.md). This is not legal advice.

## Driver onboarding

The California example preset's documents and checks are in [Driver onboarding](DRIVER_ONBOARDING.md). The operator cannot add a driver-age or vehicle limit on top of them. The numbers the software checks are the California region in `apps/web/src/regions/us-ca/`.

## Driver and vehicle eligibility

The California region includes these eligibility limits. The operator applies them by selecting `us-ca`. They are not a default, and a map location does not turn them on. The limits below are not operator settings. The operator cannot raise them, lower them, or replace them with a vehicle year, a vehicle age, a make, a model, or a door count. With `none` selected, the software does not apply them.

The text is General Order 157-E, sections 4.05, 11.08, 11.09, and 11.10, and the Commission's [basic information for transportation network companies](https://www.cpuc.ca.gov/-/media/cpuc-website/files/uploadedfiles/cpuc_public_website/content/licensing/transportation_network_companies/basicinformationfortncs.pdf). The order is at [General Order 157-E](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf). This is not legal advice.

A driver is at least 21, with at least one year of driving history, before providing service. Section 11.08 also requires a valid California driver license, or, for a nonresident active military member or that member's nonresident dependent, a valid license from the other United States state or territory where the person resides. The basics PDF states the same age and the same year of driving history.

The vehicle is a street-legal personal vehicle. Section 11.09 allows a coupe, a sedan, a hatchback, a convertible, a van, a minivan, a sport utility vehicle, or a pickup. It does not allow a taxi or a limousine. The basics PDF says a transportation network company may not operate as a taxi. Section 11.12 says a vehicle cannot be modified from factory specifications, and it gives a stretch vehicle as the example.

The vehicle has 8 or fewer seats, including the driver. That is the driver plus at most 7 passengers. Section 11.10 prohibits transporting more than 7 passengers on a ride. The basics PDF says the maximum seating capacity is seven passengers, including the driver. The preset stays at 8 seats including the driver. That PDF sentence is not used. That is [question 80](../OPEN_QUESTIONS.md). This is research from a legal first pass, not legal advice.

Before the vehicle is first used, and every 12 months or 50,000 miles, whichever comes first, it passes the 19-point inspection in section 4.05 at a facility licensed by the California Bureau of Automotive Repair. The basics PDF states the same inspection. The checklist is the 19 items in section 4.05. The operator does not substitute a different list.

General Order 157-E and the basics PDF do not set a vehicle age or a model year. No region can set a vehicle-age limit, and an operator cannot either. The region interface has no vehicle-age field. Model year stays on the vehicle profile for display. A company's own rule, such as Lyft requiring a 2013 or newer vehicle, is that company's rule. It is not the Commission's, and it is not a setting in this software.

An insurer may still require an age or a vehicle limit. That requirement stays with the insurer. It is not an operator setting.

## Engaged-time tracker

The software keeps an engaged-time and engaged-mile record. The cost engine uses the minutes and miles whether or not the driver wage module is on. The operator cannot turn that record off. The wage comparison below, and the service-area tag, run only while the wage module is on.

For each driver, and for each earnings period, the record stores each ride as aggregates:

- engaged minutes, from acceptance through drop-off, including the drive to the pickup, any wait at the pickup, and the ride
- engaged miles over that same span
- while the wage module is on, the service area the operator assigned to that pickup. The operator defines service areas and assigns them to the wage module. The app does not look up a jurisdiction. The tag is the name the operator entered. It is not a street address
- net earnings for that ride, excluding tips, tolls, airport fees, and cleaning fees. Other customer pass-throughs are excluded. Incentives or other bonuses may be included. The driver line is these earnings. The operator line is excluded. It is not added, and it is not taken out of the driver line. While the wage module is off, net earnings for a wage comparison are not stored

A trip carried by an autonomous vehicle is not part of this record. Human-driver trips stay on the same rules. See [Autonomous fleets](../AV_FLEETS.md).

Idle time while the driver is online, with no accepted ride, is not engaged time and is not recorded here. The period total is the sum of those ride records after a chained overlap has been counted once. The earlier trip keeps the overlapping minutes and miles. The record does not keep a route or any other location history. See [Privacy](PRIVACY.md) and [question 103](../OPEN_QUESTIONS.md).

While the driver wage module is on, the operator has a reference view for the averaging period. The places in that view are the service areas the operator defined and assigned to the module. If the operator applied the California example and entered wages for those areas, the view computes a floor for each area: 120 percent of that location's applicable minimum wage times the engaged hours there, plus $0.37 times the engaged miles there. Engaged hours are the recorded minutes divided by 60. For 2026, $0.37 is the statewide amount. The [California State Treasurer](https://www.treasurer.ca.gov/prop-22) adjusts it yearly for inflation. Only the wage part changes with the city. The driver's floor is the sum of those location floors. Rides picked up outside California are not part of that sum. Before the comparison, the view subtracts any operator charge taken from the driver line. The design takes none. Operator costs are on the operator line. If the earnings that remain are lower than the floor, it shows the shortfall. That is the amount to add to the driver's earnings by the next earnings period. The view does not change the rate floors the operator set.

The driver line is the driver's earnings. The operator line is excluded, as section 7453(d)(3)(A) leaves out customer pass-throughs. There is no monthly subscription to subtract. While the wage module is on, an operator charge taken from the driver line would still be subtracted before the floor comparison. The design has no such charge. Operator costs are rider-paid fare lines. The earnings period is at most 14 consecutive calendar days. The operator line is not subtracted from the driver line.

Under that conservative reading, a charge taken from a driver whose earnings are at or below the floor recovers nothing. The top-up rises by the same amount. The operator line does not reduce those earnings. This is not legal advice. Operators should confirm it with counsel. The comparison runs only while the driver wage module is on. While it is off, there is no wage adjustment. See [question 28](../OPEN_QUESTIONS.md).

When the operator uses the California example, they supply the applicable minimum wage for each pickup place in that view. The 2026 reference figures above are $16.90 where no higher local wage applies, and $17.75 for a pickup in the City of San Diego. Those wage entries are for this reference report only. They do not change the rate floors, and they are not an automatic jurisdiction dataset. The app does not look them up.

A driver can see their own totals for the period: engaged minutes, engaged miles, and net earnings. While the wage module is on, they also see the reference floor and any shortfall for the rules the operator turned on. The shortfall is after the driver-side charges above are subtracted. A driver does not see another driver's totals.

## Transportation network company insurance

The insurance requirements module is on when the selected region turns it on. `us-ca` turns it on. `none` leaves it off. The region does not fill the amounts. While it is off, drivers do not upload a policy, and an expired policy does not take a driver offline. The screen does not ask for limits.

California Public Utilities Code section 5433, as amended by SB 371, effective January 1, 2026, is the text of an example preset. The operator applies it only by choosing it. It is not a default. The text is at [section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433). The periods, the recommended arrangement, and the cost estimates are in [Insurance](INSURANCE.md).

Most US states have their own transportation network company insurance laws. The operator must check the law where they operate. Operating without adequate coverage exposes the operator and the drivers to personal liability. This is not legal advice. The platform does not decide which insurance rule applies.

When the module is on, the operator defines policies and period requirements. A policy is not chosen from a fixed list. It has a holder, the periods it covers, coverage types and limits for each period, a deductible, a proof document, and effective and expiry dates. Coverage types are the operator's own words. See [Compliance modules](COMPLIANCE_MODULES.md).

For each required type on a period, a verified driver policy that meets the minimum limit is primary. If it does not, a verified operator policy that meets the limit is the fallback. If neither does, that period is blocked for the actions the operator attached to it, and the driver sees the reason. When both meet the limit, the driver policy stays primary unless the operator marked the operator policy primary. Only the primary policy's cost for that type is charged, on that driver's fares.

A policy whose verification status is unknown does not count. A combination of verified policies can meet a period's required types. Whether a statute or an insurer allows those limits to be added is [open question 47](../OPEN_QUESTIONS.md). This is not a coverage opinion.

The older choice to accept driver coverage, require it, or always provide it is a shortcut for that chain. Accept uses the chain. Require means no operator policy is attached, so a gap blocks the period. Always provide marks the operator policy primary. No recommended default is set for that shortcut.

The paragraphs below are the California example preset's insurance periods and amounts, using the period names in [section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433) as amended by SB 371, effective January 1, 2026. They are filled only when the operator applies that preset. The operator can edit these insurance amounts before saving. The eligibility minimums in this preset cannot be edited. Those are a driver at least 21 with at least one year of driving history, the 19-point inspection, and 8 seats including the driver. The commission's summary is at [Insurance Requirements for TNCs](https://www.cpuc.ca.gov/tncinsurance).

Period 1 is from log on until the driver accepts a ride, and from the end of the ride until the driver accepts another ride or logs off. Primary coverage is at least $50,000 per person and $100,000 per incident for death and personal injury, and at least $30,000 for property damage. Excess coverage of at least $200,000 per occurrence stays with the operator in this preset.

Periods 2 and 3 are the accepted ride. Period 2 runs from accept until the passenger enters. Period 3 runs while the passenger is in the vehicle, and the $1,000,000 primary continues until the ride is complete or the transaction on the app is complete, whichever is later. Primary coverage for periods 2 and 3 is $1,000,000 for death, personal injury, and property damage. A driver-held policy counts toward that primary only when the operator verifies that the policy is maintained and is written to cover use on the platform. That limit is section 5433(b)(4). A personal auto policy does not qualify.

Offline standby is a different state. The app may be open, and the driver may have opted into demand notices, but the driver is offline. The driver cannot be dispatched and cannot accept a request. The design intends that standby is not this waiting period, because the driver is not available to receive or accept requests. Whether California, or an insurer, treats standby as logged on and available is open. This paragraph is not a coverage opinion. See [open question 32](../OPEN_QUESTIONS.md) and [Driver flow](DRIVER_FLOW.md). This is not legal advice.

California transportation network company coverage applies when the driver is logged on and available, or when the driver is on a ride. A driver who is registered and offline is outside that requirement. The design reads that as no transportation network company coverage for that offline driver under this statute. Some policies still charge per rostered driver, or charge a minimum premium. That is why a dormant driver is removed from the roster where the policy allows. Whether standby counts as logged on and available stays open, above. This paragraph is not a coverage opinion. See [Driver flow](DRIVER_FLOW.md). This is not legal advice.

When the operator applies the California example preset, the excess coverage above stays with the operator unless the operator edits the preset. Uninsured and underinsured motorist coverage of $60,000 per person and $300,000 per incident is the period 3 amount. It runs while a passenger is in the vehicle, from entry until the passenger exits. Section 5433(b)(2) makes that coverage the transportation network company's obligation, and this preset keeps it on the operator. It is primary over any other uninsured or underinsured motorist coverage. While the module is off, these figures are not applied.

A driver policy counts toward a period only when the operator verifies two things. The policy is maintained. It is written to cover the driver's use of the vehicle on the operator's platform. A personal auto policy does not qualify. Coverage under the transportation network company policy does not wait on a personal auto policy denying the claim.

If a driver policy that was counted toward this section lapses or ceases, the fallback chain runs again. Where the California example's own wording says the operator provides the coverage from the first dollar, that wording is part of the preset, and it is not a coverage opinion for every other policy the operator defines. An operator who wants a backup still adds an operator policy that meets the period.

While the insurance module is off, nothing is asked. No document, no structured details, and no bill.

When the module is on, a driver-held policy counts only after the driver uploads the policy document, the structured details are saved, and the operator verifies them. The details are the periods, the limits, and the dates. Until that verification, the policy is unknown, and unknown is not covered.

An operator-held policy counts from its structured details. The operator also enters the bill components for the cost engine. Uploading the operator's policy document is optional. It is recommended for a claim or an audit. A missing document does not by itself block that policy. See [Cost engine](COST_ENGINE.md).

The app warns the driver and the operator ahead of expiry. The operator sets how far ahead. No lead time is shipped. Each verification, lapse, fallback, block, and re-verification is kept in an append-only audit entry.

Each driver sees the chain for each required type: their verified policy, the operator's policy, or a block. They also see which added coverage would change that result, and that covering a type themselves removes the operator's cost for that type. Unknown verification is a block.

The operator's cost of a type its policy covers as primary is passed through to that driver at cost. There is no markup. A driver whose verified policy is primary for every required type owes nothing for those types. A shared cost, including the example preset's period 1 excess and uninsured-motorist coverage, is split by the usage that matches it. See [Pricing](PRICING.md).

When a verified policy expires, the chain runs immediately, and that driver's pass-through is recalculated with it. A type the operator policy still meets becomes operator-primary, and the driver can keep the actions that type supports. A type neither policy meets blocks those actions until a renewal is verified. There is no money penalty and no star penalty. While the insurance module is off, that upload is not required and expiry does not take the driver offline. See [Operator settings](../OPERATOR_SETTINGS.md).

## Both kinds of coverage on one network

This section applies only while the insurance module is on. While it is off, the software does not ask for a policy and does not store coverage.

Drivers covered through the operator's policy, and drivers who carry their own verified policy, can be on the network at the same time. For each coverage type the chain is the driver's verified policy, then the operator's policy, then a block. Unknown verification counts as not covered. Each driver's insurance cost is collected on that driver's own fares.

When the driver's policy is primary for a type, the operator's line for that type is zero. The driver's own premium is not a separate fare line. The driver includes it in their own per-mile and per-minute rates. A type neither policy meets is blocked. The driver sees the period, the type, and the reason.

The operator's cost for a type its policy covers as primary comes from that policy's bill components and is charged on that driver's fares. A charge billed per rostered driver is attributed only to the drivers on that roster. A minimum premium is split by the usage that matches the cost, among those same drivers. A driver whose own policy is primary for the type is not in that share.

Shared coverages that stay with the operator, such as uninsured-motorist coverage, are split by the usage that matches them. Passenger coverage uses on-trip miles and minutes from passenger pickup through drop-off. They are not removed because a driver has their own policy for another type.

The policy records are in [Driver records](DRIVER_DATA.md). Whether the California Public Utilities Commission lets a permitted company rely on the driver's own policy, and what proof it requires, is [open question 54](../OPEN_QUESTIONS.md). The California section 5433 text is an example preset. This is not legal advice. The booking view is unchanged: the total fare, the make and model, and the timeline.

### Worked example

The figures are an illustration, not a quote and not a real premium. The trip is the same for both drivers: 10 miles from accept to drop-off, and 20 engaged minutes. Each driver's own rates are $1.00 per mile and $0.30 per minute. The driver distance charge is $10.00. The driver time charge is $6.00.

Driver A's operator policy is primary for the ride-period type. The cost engine has derived $0.20 per insured mile for that component, and $0.05 per mile for A's own per-driver roster charge. A's share of the operator-only uninsured-motorist coverage on this trip is $0.10. That share uses on-trip miles from passenger pickup through drop-off.

| Line | Who receives it | Amount |
| --- | --- | --- |
| Driver per mile | Driver A | $10.00 |
| Driver per minute | Driver A | $6.00 |
| Operator ride-period insurance | Operator | $2.00 |
| Operator per-driver roster charge | Operator | $0.50 |
| Operator uninsured-motorist share | Operator | $0.10 |
| Total the rider sees | | $18.60 |

Driver B's verified policy is primary for the ride-period type and the waiting-period type. The operator's ride-period line for B is $0. B is not on the operator's roster, so the roster charge is $0. B still pays the $0.10 share of the operator-only uninsured-motorist coverage. B's own premium is inside the $1.00 per mile and the $0.30 per minute. It is not a separate line. The calculator can help B include that premium in those rates. The driver line is those rates.

| Line | Who receives it | Amount |
| --- | --- | --- |
| Driver per mile | Driver B | $10.00 |
| Driver per minute | Driver B | $6.00 |
| Operator ride-period insurance | Operator | $0.00 |
| Operator per-driver roster charge | Operator | $0.00 |
| Operator uninsured-motorist share | Operator | $0.10 |
| Total the rider sees | | $16.10 |

The booking list shows $18.60 for A and $16.10 for B, each with the car and the timeline. The lines above are the receipt. They add up to the amount charged, to the cent. While the wage module is off, there is no wage comparison.

If B's policy did not cover the waiting-period type, the chain would use the operator policy for that type, or block it. An operator cost for that type would be charged on B's fares only.

A monthly minimum on the operator's policy is split by the matching usage among drivers the operator insures, such as A. B does not pay that minimum.

What those operator policies cost, and whether per-mile or usage-based options exist for small operators, is open. See [open question 26](../OPEN_QUESTIONS.md).

Sources, checked 2026-12-08: [Business and Professions Code section 7453](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453), [section 7458](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7458), the [California Treasurer's per-mile table](https://www.treasurer.ca.gov/prop-22), the [state minimum wage](https://www.dir.ca.gov/dlse/Minimum_Wage.htm), the [City of San Diego minimum wage schedule](https://www.sandiego.gov/olse/minimum-wage/earned-sick-leave), [Public Utilities Code section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433), [section 5445.1](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5445.1), [General Order 157-E](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf), [Decision 17-11-010](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M199/K073/199073743.pdf), [Decision 19-06-033](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M309/K524/309524812.PDF), [Decision 24-12-004](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M549/K477/549477126.PDF), [Decision 13-09-045](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M077/K192/77192335.PDF), the commission's [PUCTRA page](https://www.cpuc.ca.gov/puctra), [NIST Handbook 44 section 5.60](https://www.nist.gov/system/files/documents/2024/01/14/NIST%20HB%2044%202024%20Section%205.60%20Transportation%20Network%20Measurement%20Systems%20%E2%80%93%20Tentative%20Code.pdf), and the [basics PDF](https://www.cpuc.ca.gov/-/media/cpuc-website/files/uploadedfiles/cpuc_public_website/content/licensing/transportation_network_companies/basicinformationfortncs.pdf).

Other places are the same kind of setting. A contributor describes the duty and leaves the values for the operator.

This is not legal advice. Each operator is still responsible for following the law where they carry passengers. The software should make those duties easier to meet. It is not a way around them.

A receipt is always available after the ride. Which extra notices it carries is an operator setting. The booking view does not carry them. If the operator applies the California preset, the receipt includes the zero-tolerance notice and how to report a driver the rider reasonably suspects was under the influence, which [General Order 157-E, part 11.04](https://docs.cpuc.ca.gov/PublishedDocs/SupDoc/I2112001/6012/508069584.pdf) requires on the receipt. The same part names the commission's passenger contacts, 1-800-894-9444 and CIU_intake@cpuc.ca.gov. The operator can also turn on the tentative receipt fields in [NIST Handbook 44, section 5.60](https://www.nist.gov/system/files/documents/2024/01/14/NIST%20HB%2044%202024%20Section%205.60%20Transportation%20Network%20Measurement%20Systems%20%E2%80%93%20Tentative%20Code.pdf). The [2026 handbook](https://www.nist.gov/pml/owm/nist-handbook-44-current-edition) still marks that section tentative, and the code says it is not intended to be enforced. The list in S.1.10 is the trip start date, a transaction id, the start and end times and the total time, any time-off, the distance, the fare, itemized other charges, the total charge, the start and end locations, a map of the route, and a way to reach rider assistance. The locations and the route map are location data, so that list stays off until the operator turns it on. Other fare-disclosure contents stay [open question 29](../OPEN_QUESTIONS.md). This is not legal advice.

When the rider is matched and the California preset is on, the match screen shows the driver's first name and photo, an image of the vehicle's make and model, and the license plate. That is [Public Utilities Code section 5445.1](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5445.1). The list before the rider books stays the total fare, the make and model, and the timeline.

The same preset overrides the network default for a zero-tolerance complaint. The default flags a safety report for the operator and leaves the account active. A complaint that the driver was under the influence of drugs or alcohol suspends the driver when it is filed, pending the operator's investigation. [Decision 13-09-045](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M077/K192/77192335.PDF), Safety Requirement D, part 3, and part 11.04 of General Order 157-E both say: promptly after a zero-tolerance complaint is filed, suspend the driver for further investigation. The orders use promptly. This preset suspends at the moment of filing, before the investigation. Other safety reports stay on the network default. The commission's passenger page is [TNC Zero Tolerance Policy Information](https://www.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/transportation-network-companies/tnc-zero-tolerance-policy-information). This is not legal advice.

## See also

- [Insurance](INSURANCE.md) — California periods, the recommended fleet arrangement, and cost estimates
- [Compliance modules](COMPLIANCE_MODULES.md) — a region turns on the modules its law requires; `none` leaves them off
- [Operator settings](../OPERATOR_SETTINGS.md) — the rate floors, the earnings period, the tracker, and the insurance split
- [Open questions](../OPEN_QUESTIONS.md) — the cost of operator transportation network company policies
- [Privacy](PRIVACY.md) — the tracker stores ride and period aggregates, not a location trail
- [Driver flow](DRIVER_FLOW.md) — offline standby, which the design keeps outside the waiting period until that is confirmed
- [Driver records](DRIVER_DATA.md) — policy proof fields, expiry, and who can read the file
- [Cost engine](COST_ENGINE.md) — operator insurance bills on the driver's own fares
- [Pricing](PRICING.md) — drivers set the rates; a floor can refuse a rate below the operator's number
- [Cancellation](CANCELLATION.md) — who is charged when a rider or a driver cancels
- [Decisions](../DECISIONS.md)
