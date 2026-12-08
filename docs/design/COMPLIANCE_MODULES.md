# Compliance modules

Three compliance tools are separate modules. Each one is off until the operator turns it on.

- Driver wage rules. A minimum earnings floor in the style of California Proposition 22: a per-engaged-minute floor, a per-engaged-mile floor, an averaging period, the pass-through exclusions, and the top-up checklist.
- Insurance requirements. Transportation network company coverage per period, the required limits, proof documents, and expiry monitoring.
- Background checks. A check before a driver can go online, when the operator turns this module on.

License checks and vehicle checks stay their own switches. Their on or off default is still open. See [open question 10](../OPEN_QUESTIONS.md).

The platform does not determine the legal requirements for a service. The operator researches the place where they carry passengers. This is not legal advice.

## Off until the operator turns one on

Every module starts off. A new operator can run with all three off. No wage field, no policy upload, and no background-check field is required. Drivers are not blocked for a missing proof the operator did not ask for. Expiry monitoring does not run. Rate floors are not applied. There is no earnings-period field and no top-up report.

The platform never turns a module on by itself. It never turns one on from the operator's location, a driver's location, a pickup, a drop-off, or a ride that crosses a city line. It never fills a module from a map. Choosing a region does not turn a module on and does not fill its values. There is no jurisdiction dataset and no automatic lookup.

Turning a module off again removes that module's required fields. The cost engine is separate. An operator who has an insurance bill can still enter that bill. Each driver's costs stay on that driver's own fares. The driver line and the operator line stay separate. See [Cost engine](COST_ENGINE.md) and [Pricing](PRICING.md).

## Turning a module on

Each module has its own guided setup. The setup asks only for the values that module uses. Other modules stay off.

Every setup shows this note, in neutral words:

> This platform does not determine the legal requirements for your service. You are responsible for learning the rules where you operate.

The operator confirms they have researched those rules. The confirmation is an acknowledgement. It does not pick a place, a statute, or a number for them. The module stays off until they finish the setup.

An example preset is offered by name. The operator applies it only by choosing it. A preset is not a default. Leaving the preset unused means the operator types the values themselves.

Applying a preset copies that preset's figures into the module. The operator can change any copied figure before saving. The note above stays on screen. The acknowledgement is still required.

How an operator who covers more than one jurisdiction would use a module per region is [open question 45](../OPEN_QUESTIONS.md). A record of later module changes, beyond the acknowledgement at setup, is [open question 46](../OPEN_QUESTIONS.md).

## Driver wage module

When this module is off, a driver may publish any per-minute rate and any per-mile rate. The engaged-time tracker still records minutes, miles, and earnings, because the cost engine uses those totals. It does not compare them with a wage floor, and it does not show a top-up.

When the operator turns it on, the setup asks for:

- the per-engaged-minute floor
- the per-engaged-mile floor
- the averaging period, which is the earnings period for this check

A driver cannot publish a rate below a floor the operator set above 0. The checklist, the exclusions, and the top-up report are the module's behavior. They use the rules already written for this kind of floor. See [Regional rules](REGIONAL_RULES.md) and [Pricing](PRICING.md).

Pass-through exclusions, when the module is on: tips, tolls, airport fees, and cleaning fees are outside the comparison. The driver line is the driver's earnings. The operator line is excluded. An operator charge taken from the driver line would still be subtracted. The design has no such charge. The two fare lines stay separate.

The top-up report, when the module is on, compares net earnings over the averaging period with the floors the operator entered. A shortfall is the amount to add by the next period. The zero top-up checklist is the same checklist as before: floors at or above the amounts the operator entered, engaged time billed at no less than the floor, and pass-throughs kept on the operator line. An optional warning when a floor is below those amounts does not block saving and does not change the floor. How free wait is paid is still [open question 25](../OPEN_QUESTIONS.md).

The California Proposition 22 example is an optional preset. Its label says it is an example, not the operator's law. If the operator applies it, the module uses the figures already recorded for that statute: 120 percent of the applicable minimum wage for engaged time, $0.37 per engaged mile for 2026, an earnings period of at most 14 consecutive calendar days, and the exclusions above. The 2026 wage illustrations stay examples in that preset: about $0.338 a minute where the statewide wage applies, and about $0.355 a minute for a City of San Diego wage. The operator enters the wage amounts. The app does not look them up. The operator can edit every figure after applying the preset.

The engaged-time tracker does not start or stop with this module. Cost allocation keeps using it either way.

## Insurance requirements module

When this module is off, drivers do not upload a policy. An expired policy does not take a driver offline. The screen does not ask for coverage limits.

When the operator turns it on, the setup asks for the limits for each period they configure, and for each period whether to accept driver coverage, require it, or always provide it. Proof and expiry monitoring start with the module. The driver uploads the insurer, the policy number, the limits for each period, the transportation network company endorsement, and the expiry. The operator verifies the upload. An unverified upload does not count. The app tracks the expiry and reminds the driver and the operator before it.

The per-driver split is unchanged, and it runs only while this module is on. A period the driver's verified policy covers is driver-held when the operator accepts or requires driver coverage. A gap is operator-held when the operator accepts driver coverage, and the driver can stay online. A gap keeps the driver offline when the operator requires driver coverage. A period the operator always provides is operator-held for every driver. The operator's cost of a gap it covers is passed through to that driver at cost, on that driver's fares. A driver whose verified policy covers a period has an operator insurance line of zero for that period.

If a verified policy expires, the split is recalculated. The same lapse rules apply: operator-held and still online when the operator accepts driver coverage, or offline until renewal when the operator requires it. There is no money penalty and no star penalty.

The California Public Utilities Code section 5433 example is an optional preset, labeled as an example. If the operator applies it, the module fills the ride-period and waiting-period limits, the ride-period and waiting-period definitions, and the two operator-held coverages already written in [Regional rules](REGIONAL_RULES.md): the waiting-period excess of at least $200,000, and uninsured and underinsured motorist coverage of $60,000 per person and $300,000 per incident. The operator can change those amounts before saving. Applying the preset does not decide the per-period choice of accept, require, or always provide. The setup still asks for that choice.

Whether standby is logged on and available stays [open question 32](../OPEN_QUESTIONS.md). This page is not a coverage opinion.

## Background check module

When this module is off, a driver is not asked for a background check, and a missing check does not block going online.

When the operator turns it on, the setup asks for how long a completed check stays valid. No length is shipped. The driver provides the result. The operator records it. A driver whose check is missing or past the validity the operator set cannot go online. A check the onboarding record still marks valid is reused. It is not run again. See [Driver flow](DRIVER_FLOW.md).

The cost of a check the operator pays is still an onboarding cost on that driver's own rides, through the cost engine. The module does not add a fee to join.

## What does not change

Cost lines stay separate. Operator costs are recovered on each driver's own fares. There is no fee to join and no fee to be online. The booking view stays the total fare, the make and model, and the timeline.

Modules do not replace the operator's duty to follow the law where they carry passengers. Leaving a module off is not a finding that a place has no rule. The acknowledgement says the operator did their own research. The platform does not check that research.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the module switches and the values they ask for
- [Regional rules](REGIONAL_RULES.md) — the California wage and insurance text, used when an example preset is applied
- [Pricing](PRICING.md) — floors, the two fare lines, and the zero top-up checklist
- [Driver flow](DRIVER_FLOW.md) — what a driver is asked for before going online
- [Open questions](../OPEN_QUESTIONS.md) — modules across jurisdictions, and a change record
- [Decisions](../DECISIONS.md)
