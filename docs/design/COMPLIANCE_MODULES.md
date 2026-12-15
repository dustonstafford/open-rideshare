# Compliance modules

Three compliance tools are separate modules. A region turns on the ones its law requires. `us-ca` turns on driver wage, insurance, and background check. `none` turns on none. A region does not fill wage floors or insurance amounts. The operator enters those.

- Driver wage rules. A minimum earnings floor in the style of California Proposition 22: a per-engaged-minute floor, a per-engaged-mile floor, an averaging period, the pass-through exclusions, and the top-up checklist.
- Insurance requirements. Transportation network company coverage per period, the required limits, proof documents, and expiry monitoring.
- Background checks. A check before a driver can go online, when the selected region turns this module on.

A license check starts on in every region. The operator can turn it off. That is [question 10](../OPEN_QUESTIONS.md). There is no switch for a vehicle year, a vehicle age, a make, a model, a door count, or a driver age. No region can set a vehicle-age limit either.

The platform does not determine the legal requirements for a service. The operator researches the place where they carry passengers. This is not legal advice.

## Off when the region leaves them off

`none`, and any region that does not list a module, leaves that module off. An operator on `none` runs with all three off. No wage field, no policy upload, and no background-check field is required. Drivers are not blocked for a missing proof the region did not turn on. Expiry monitoring does not run. Rate floors are not applied. There is no earnings-period field and no top-up report.

The platform never turns a module on from the operator's GPS location, a driver's location, a pickup, a drop-off, or a ride that crosses a city line. It never fills a module's amounts from a map. The selected region is what turns a module on. That region does not fill wage floors or insurance amounts. There is no jurisdiction dataset and no automatic lookup.

Turning a module off again removes that module's required fields. The cost engine is separate. An operator who has an insurance bill can still enter that bill. Each driver's costs stay on that driver's own fares. The driver line and the operator line stay separate. See [Cost engine](COST_ENGINE.md) and [Pricing](PRICING.md).

## Turning a module on

When the selected region turns a module on, that module has its own guided setup. The setup asks only for the values that module uses. Modules the region leaves off stay off.

Every setup shows this note, in neutral words:

> This platform does not determine the legal requirements for your service. You are responsible for learning the rules where you operate.

The operator confirms they have researched those rules. The confirmation is an acknowledgement. It does not pick a place, a statute, or a number for them. The region has already turned the module on. The amounts stay unset until the operator finishes the setup.

An example preset is offered by name. The operator applies it only by choosing it. A preset is not a default. Leaving the preset unused means the operator types the values themselves.

Applying a preset copies that preset's figures into the module. The operator can change copied wage and insurance figures before saving. Driver age, driving history, vehicle type, seat count, and a vehicle inspection interval copied from a preset cannot be changed. The note above stays on screen. The acknowledgement is still required.

Each service area has its own region rules. That is [question 45](../OPEN_QUESTIONS.md). Every compliance module change goes into an append-only audit log. That is [question 46](../OPEN_QUESTIONS.md).

## Driver wage module

When this module is off, a driver may publish any per-minute rate and any per-mile rate. The engaged-time tracker still records minutes, miles, and earnings, because the cost engine uses those totals. It does not compare them with a wage floor, and it does not show a top-up.

When the selected region turns it on, the setup asks for:

- the per-engaged-minute floor
- the per-engaged-mile floor
- the averaging period, which is the earnings period for this check

A driver cannot publish a rate below a floor the operator set above 0. The checklist, the exclusions, and the top-up report are the module's behavior. They use the rules already written for this kind of floor. See [Regional rules](REGIONAL_RULES.md) and [Pricing](PRICING.md).

Pass-through exclusions, when the module is on: tips, tolls, airport fees, and cleaning fees are outside the comparison. The driver line is the driver's earnings. The operator line is excluded. An operator charge taken from the driver line would still be subtracted. The design has no such charge. The two fare lines stay separate.

The top-up report, when the module is on, compares net earnings over the averaging period with the floors the operator entered. A shortfall is the amount to add by the next period. The zero top-up checklist is the same checklist as before: floors at or above the amounts the operator entered, engaged time billed at no less than the floor, and pass-throughs kept on the operator line. An optional warning when a floor is below those amounts does not block saving and does not change the floor. Billed minutes after the driver's grace are a rider-paid Pickup wait line. That is [open question 25](../OPEN_QUESTIONS.md). How unpaid grace minutes are paid under the floor is still [open question 49](../OPEN_QUESTIONS.md).

The California Proposition 22 example is an optional preset. Its label says it is an example, not the operator's law. If the operator applies it, the module uses the figures already recorded for that statute: 120 percent of the applicable minimum wage for engaged time, $0.37 per engaged mile for 2026, an earnings period of at most 14 consecutive calendar days, and the exclusions above. The 2026 wage illustrations stay examples in that preset: about $0.338 a minute where the statewide wage applies, and about $0.355 a minute for a City of San Diego wage. The operator enters the wage amounts. The app does not look them up. The operator can edit every figure after applying the preset.

The engaged-time tracker does not start or stop with this module. Cost allocation keeps using it either way.

## Insurance requirements module

The module does not ship a fixed list of policy types. The operator defines each policy by its attributes, and defines what each period requires. The California Public Utilities Code section 5433 text is one example preset. It is not the list.

When this module is off, nothing is asked. Drivers do not upload a policy, and the operator is not asked for policy details or bills. An expired policy does not take a driver offline.

### A policy

Each policy has:

- Holder. Operator or driver.
- Periods it covers. The operator names the periods. Examples they can start from are app-on and waiting, en route, and on trip. They can add their own period names.
- Coverage types and limits for each of those periods. The type is the operator's words, such as liability or uninsured motorist. A type does not have to come from a built-in list. The limit is the amount they enter for that type.
- Deductible.
- Effective date and expiry date.

What must be on file depends on the holder.

A driver-held policy counts for the coverage gate only after three things are done. The driver uploads the policy document. The structured details are saved: the periods, the limits, and the dates. The operator verifies it. Until then it is unknown, and unknown is not covered. A pending upload, a failed check, and a missing document are unknown.

An operator-held policy counts from its structured details. The operator also enters the bill components the cost engine uses. Uploading the policy document is optional. It is recommended for a claim or an audit. A missing document does not by itself keep the policy out of the gate. See [Cost engine](COST_ENGINE.md) for how those bill components become fare lines.

### What a period requires

For each period, the operator sets the coverage types that period requires and the minimum limit for each type. The operator also sets which actions need that period: being online, accepting a trip, or both.

A period's requirement is met when one verified policy, or a combination of verified policies, meets every required type at or above its minimum limit. Whether a statute or an insurer allows limits to be added across policies is [open question 47](../OPEN_QUESTIONS.md). This page is not a coverage opinion.

The driver can be online only when every period required for being online is met. The driver can accept a trip only when every period required for accepting is met. A period that is not met is blocked. The driver sees the reason: the period name, the type or limit that is short, and that a verified driver policy or an operator policy covering it would clear the block. There is no money penalty and no star penalty.

### Fallback

For each required coverage type on a period, the chain is:

1. The driver's own verified policy, when it meets that type's minimum limit.
2. The operator's policy, when the operator has one that meets that type's minimum limit for that period.
3. Otherwise the type is unmet, and the period is blocked.

When both policies meet the type, the driver's policy is primary unless the operator marked the operator policy primary for that type. Only the primary policy's cost for that type is charged, and it is charged on that driver's fares. The backup policy is not charged for that type. That keeps the same coverage from being billed twice.

The older three choices are shortcuts for this chain. Accept driver coverage uses the chain as written. Require driver coverage means the operator attaches no operator policy for that period, so a gap blocks it. Always provide means the operator policy is marked primary. The California example preset does not pick the shortcut. The setup still asks.

If the driver's policy lapses, the chain runs again. The operator policy becomes primary for a type it still meets. A type neither policy meets is blocked, with the reason. A replacement proof starts as unknown, so it does not cover the type until the operator verifies it again.

The operator's cost of a type its policy covers as primary is passed through to that driver at cost. One operator policy can carry several billing components at once. Each component is charged by its own cost driver, on that driver's fares. A type the driver's policy covers as primary does not add an operator insurance charge for that type. A worked example is in [Cost engine](COST_ENGINE.md).

### Monitoring

The operator sets how far ahead of expiry the warning is sent. No lead time is shipped. The warning goes to the driver and the operator. On the expiry date the chain runs as a lapse.

Each verification, lapse, fallback, block, and re-verification is an append-only audit entry: who acted, when, which policy, which period, and the reason. A later change to the module's settings, such as editing a limit, goes into that same append-only log. That is [question 46](../OPEN_QUESTIONS.md).

A policy that is still in force is re-verified only at expiry, plus a new upload and a lapse. That is [question 48](../OPEN_QUESTIONS.md).

The California section 5433 example is an optional preset, labeled as an example. If the operator applies it, the module fills three periods from [Senate Bill 371](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB371), effective January 1, 2026. Period 1 is the app-on wait: at least $50,000 per person and $100,000 per incident for death and personal injury, $30,000 for property damage, and $200,000 excess per occurrence. Periods 2 and 3 are the accepted ride: $1,000,000 primary for death, personal injury, and property damage. Period 3 also includes uninsured and underinsured motorist coverage of $60,000 per person and $300,000 per incident while a passenger is in the vehicle. The statute's own names and the amounts are written in [Regional rules](REGIONAL_RULES.md). A driver-held policy counts for the $1,000,000 primary only when the operator verifies that it is maintained and written for use on the platform, which is [section 5433(b)(4)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433). The operator's bill for a policy in this preset can include a minimum premium and a deposit premium. Those inputs are in [Cost engine](COST_ENGINE.md). The operator can rename insurance periods, add coverage types, and change these insurance amounts before saving. The eligibility minimums cannot be edited. Those are driver age, driving history, the 19-point inspection, and 8 seats including the driver. The period map, the recommended fleet arrangement, and the cost estimates are in [Insurance](INSURANCE.md).

Whether standby is logged on and available stays [open question 32](../OPEN_QUESTIONS.md). This page is not a coverage opinion.

## Background check module

When this module is off, a driver is not asked for a background check, and a missing check does not block going online.

When the selected region turns it on, the setup asks for how long a completed check stays valid. No length is shipped. The driver provides the result. The operator records it. A driver whose check is missing or past the validity the operator set cannot go online. A check the onboarding record still marks valid is reused. It is not run again. See [Driver flow](DRIVER_FLOW.md).

The cost of a check the operator pays is still an onboarding cost on that driver's own rides, through the cost engine. The module does not add a fee to join.

The California schedule for this module applies when the operator selects `us-ca`. A map location does not apply it. The region turns the module on and does not fill how long a check stays valid. The operator enters that. On `us-ca`, the record stores a last-check date and a due date for each required check. The criminal screen is repeated at least once a year for as long as the driver is authorized, by a screener accredited by the National Association of Professional Background Screeners, or by the operator if the operator is accredited. That duty is [Decision 17-11-010](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M199/K073/199073743.pdf) and [General Order 157-E, part 11.03](https://docs.cpuc.ca.gov/PublishedDocs/SupDoc/I2112001/6012/508069584.pdf). A driving record is pulled before the driver begins service and quarterly after that, under part 11.06 of the same order. The operator cannot change that cadence. The CPUC basics PDF says annually. This preset follows the order. The operator enrolls in the Department of Motor Vehicles Employer Pull Notice program under [Public Utilities Code section 5444](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5444) and part 11.17. That is [question 71](../OPEN_QUESTIONS.md). This is research from a legal first pass, not legal advice. The department's published commercial fees are $5 for each enrolled driver and $1 for each annual report and each activity report, on the [Employer Pull Notice page](https://www.dmv.ca.gov/portal/vehicle-industry-services/motor-carrier-services-mcs/employer-pull-notice-epn-program/commercial-employers/). Those costs continue while the driver is authorized, including while the driver is dormant. They are that driver's per-driver costs. Continuous monitoring after the first consent is allowed by [Business and Professions Code section 7458](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7458) and is off unless the operator turns it on. A Live Scan fingerprint check through TrustLine is not part of this ordinary preset. [Decision 24-12-004](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M549/K477/549477126.PDF) requires that fingerprint check, which TrustLine takes at a Live Scan site, only for a driver who will transport an unaccompanied minor, and the operator pays it. This is not legal advice.

## What does not change

Cost lines stay separate. Operator costs are recovered on each driver's own fares. There is no fee to join and no fee to be online. The booking view stays the total fare, the make and model, and the timeline.

Modules do not replace the operator's duty to follow the law where they carry passengers. Leaving a module off is not a finding that a place has no rule. The acknowledgement says the operator did their own research. The platform does not check that research.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the module switches and the values they ask for
- [Regional rules](REGIONAL_RULES.md) — the California wage and insurance text, used when an example preset is applied
- [Insurance](INSURANCE.md) — California periods, the recommended fleet arrangement, and cost estimates
- [Cost engine](COST_ENGINE.md) — billing components on one operator policy, and the worked example
- [Pricing](PRICING.md) — floors, the two fare lines, and the zero top-up checklist
- [Driver flow](DRIVER_FLOW.md) — what a driver is asked for before going online
- [Open questions](../OPEN_QUESTIONS.md) — modules across jurisdictions, and a change record
- [Decisions](../DECISIONS.md)
