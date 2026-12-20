# Cost engine

The operator enters each cost the way the bill states it. The cost engine turns those amounts into the operator's fee lines. The operator does not work out which cost goes on which fee. This is the default path. It keeps the cost-matched fee rule, and it keeps price signals tied to real costs. See [Pricing](PRICING.md).

## What the operator enters

Each cost has a type, a billing basis, and an amount. The amount is the figure on the bill. There is no fee math on this screen.

The cost types are:

- insurance, by coverage period
- card processing
- servers and hosting
- background checks
- a regulator pass-through, its own type, billed per trip
- support
- other

The billing basis is how that bill is stated:

- per insured mile
- per online hour, or per engaged hour
- per transaction
- a percentage of the amount, plus a fixed amount per transaction
- flat monthly
- per driver per month
- one-time

None of these is a subscription, and none is a fee to be online. A bill stated per driver per month is collected on that driver's fares.

An operator insurance policy is one cost with as many billing components as the bill has. The operator can turn on any combination of the components below. Each component keeps its own amount and its own cost driver. The engine does not collapse them into one unit.

- Per mile. Optional period, such as on-trip miles only. The miles are that period's miles.
- Per minute, or per hour, for engaged time. An hourly amount is divided by 60. The minutes are engaged minutes. A bill for app-on time or waiting-period time is not charged by counting those minutes. It is converted into a per-engaged-mile rate and a per-engaged-minute rate. Online idle time is not tracked.
- Per trip.
- A flat premium for a month or a year. The operator marks it per policy, per vehicle, or per rostered driver.
- A percentage of a named base. For a gross-receipts insurance component, the base is that driver's trip fares as the bill defines them.
- A minimum premium. The operator can enter one. The California example preset uses this input when the bill has a minimum.
- A deposit premium, adjusted later when the audit or the actual bill arrives. The operator can enter one. The same preset uses this input when the bill is a deposit.
- A per-claim cost, such as a deductible the operator pays.
- A fixed fee or tax. The operator picks that component's cost driver from the list above.
- Other. The operator names it and picks its cost driver.

A per-mile component is charged on each mile where it applies. Each of those miles pays that component's rate. The miles are the miles in the coverage period or condition the component names, such as on-trip miles only. A mile outside that period or condition pays nothing for that component. Those miles are left out of the usage that sets the rate, so the rate is not averaged across miles the component does not cover. A per-minute component for engaged time follows the same rule. Each engaged minute pays that minute's rate. Minutes outside engaged time are left out of the charge and left out of the usage that sets the rate. An app-on or waiting-period bill is not charged by counting those minutes.

A per-trip component is a per-ride fee. A percentage uses the base the bill names. The operator records that base with the component. Card processing uses the total charged, so the percentage of the total charged matches the card bill. A gross-receipts insurance component uses that driver's trip fares as the insurer's bill defines them. A percentage is a match when the bill itself is a percentage of that named base. A flat component uses the per-driver fixed-cost recovery: a per-rostered-driver or per-vehicle amount stays on that driver, and a per-policy amount is split by the usage that matches the cost among the drivers that policy covers, then collected on each of those drivers' fares. It is not spread to a driver the policy does not cover.

A minimum premium is a floor under the other components for that policy. A shortfall is recovered the same way as a flat component, from the drivers that policy covers. A deposit is the amount used until the audit arrives. The difference moves the next rates forward. Money already collected is not moved. A per-claim cost is that driver's cost and is recovered on that driver's later rides. No component moves money from one driver to another.

A driver whose own policy is primary for a type does not also pay the operator's component for that type. See [Compliance modules](COMPLIANCE_MODULES.md).

Other cost types still use one billing basis: per insured mile, per engaged hour, per transaction, a percentage plus a fixed amount per transaction, flat monthly, per driver per month, or one-time. An app-on or waiting-period insurance bill is the conversion above, not a count of online minutes. A gap that belongs to one driver follows the per-driver split. Shared coverages that stay with the operator, including uninsured and underinsured motorist coverage and the waiting-period excess, stay shared. See [Regional rules](REGIONAL_RULES.md).

## How a bill becomes a fee

The engine picks the fee unit from the cost-matched rule.

A mileage-rated cost becomes a per-mile fee on each mile that incurs it. Ride-period insurance charges each mile from accept to drop-off. Those miles are the drive to the pickup plus the occupied ride. An insurance component that names a narrower period, such as on-trip miles only, charges each mile in that period. Miles outside it are not charged, and they are not used to average the rate.

A time-rated cost that names engaged time becomes a per-minute fee on each engaged minute. A minute outside that engaged time pays nothing for that component and is left out of the usage that sets the rate. A bill stated per hour is divided by 60. An insurance bill for app-on time or waiting-period time, per minute or per hour, is not charged by counting those minutes. It is converted into a per-engaged-mile rate and a per-engaged-minute rate on that driver's rides. The true-up moves later rides. The software does not track online idle time. That is a deliberate simplification of the cost-matching rule, for privacy.

A per-transaction cost becomes a per-ride fee. The fixed part of card processing is this kind of cost.

A percentage cost uses the base the bill names. Card processing names the total charged. The engine sets that fee so the percentage of the total charged matches the bill. A percentage added only to the amount before the fee would collect less than the card bill. A gross-receipts insurance component names that driver's trip fares, as the insurer defines them. That insurance percentage is not a mismatch. A percentage on a cost the bill does not state as a percentage is a mismatch.

Every operator cost is collected on fare lines, by usage. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. That is a core rule. The operator does not choose a collection method.

A shared cost is split by the usage that matches what the cost covers. It is not split as an equal amount per driver, and it is not split by one blanket pool of engaged miles and engaged minutes. Uninsured-motorist coverage and other passenger coverage use on-trip miles and minutes, from passenger pickup through drop-off. A waiting-period or app-on insurance bill that is per minute or per hour is converted into a per-engaged-mile rate and a per-engaged-minute rate on that driver's rides. Online idle time is not tracked. See [open question 52](../OPEN_QUESTIONS.md). Servers use rides. The operator names the usage when a shared cost is none of those. Each driver's share is collected on that driver's fares in the unit of that usage. A share in miles is a per-mile rate on those miles. A share in minutes is a per-minute rate on those minutes. A share in rides is a per-ride rate. The rates collect the share once. The screen shows the split. After the period, the true-up moves the next rates forward so later fares collect the share. No money moves between drivers.

A cost billed per driver per month, including a driver-attributable insurance gap, belongs to that driver. It is not spread across other drivers. It is collected on that driver's fares by that driver's usage, in the unit the cost uses: per mile, per minute, or per ride when the cost is per transaction. It is not a monthly charge to the driver.

A per-driver fixed cost works the same way. A driver who takes very few rides, such as one ride in a month, still carries that driver's own fixed cost. There is no cap on how much of that cost one ride can collect. See [question 53](../OPEN_QUESTIONS.md). The remainder carries forward onto that driver's later rides. A one-time onboarding cost is recovered over the first 5 rides, and that slice is not capped either. The rider sees the total fare and chooses. The booking view does not add a breakdown. The receipt still labels the operator lines by cost type.

Prefer a usage-rated policy when one is available. That keeps the per-driver fixed cost small. A per-driver premium is still that driver's cost when the policy charges one.

While the insurance module is on, a driver covered through the operator's policy and a driver with their own verified policy can be on the network at the same time. For each type the chain is the driver's verified policy, then the operator's policy, then a block. Unknown verification is not covered. When the driver's policy is primary for a type, the operator's line for that type is zero. The driver's own premium is not a separate fare line. The driver includes it in their own per-mile and per-minute rates. A per-rostered-driver charge is attributed only to drivers on that roster. A minimum premium is split by the usage that matches the cost, among those drivers only. Shared operator-only coverages are split by the usage that matches them. A worked example is in [Regional rules](REGIONAL_RULES.md).

A per-transaction cost stays a per-ride fee.

While the driver wage module is on, these fare lines are the operator line. They are not taken from the driver line. There is no subscription to subtract from the wage comparison. An operator charge taken from the driver line would still be subtracted. The design has none. The comparison uses the service area the operator assigned to the wage module. The app does not look up a jurisdiction. A California wage floor is an example preset. It is not a module that turns itself on. While the wage module is off, there is no wage comparison. See [question 28](../OPEN_QUESTIONS.md). This is not legal advice.

## The rate

A rate per unit is the cost divided by the usage of that unit. The unit is only the miles or minutes that component charges. When the rate is still an estimate, the divisor is the expected usage of that same unit.

The operator sees the derived rate and the reason. A monthly insurance bill divided by insured miles is shown as:

> $X insurance per month ÷ Y insured miles = $Z per mile

X, Y, and Z are that period's figures. The same shape is used for the other units. An hourly bill shows the conversion into a per-minute amount.

## Expected usage

Each rate's expected usage is a recency-weighted rolling average of the actual usage of that same unit over recent periods. Recent periods count more than older ones. A per-mile rate that applies only on trip uses on-trip miles. A per-minute rate uses the minutes of its own period. Usage outside that period is not part of the average.

A new operator has no history. At setup that operator enters a starting guess. The rate uses that guess and is labeled an estimate. As periods accrue, the guess is blended toward the measured usage. Each new period gives the measured usage a larger share of the blend.

A new driver starts from the average driver on that operator's network, for the same unit. That average is blended toward the driver's own history as the driver takes rides. When the network has no other drivers yet, the driver uses the operator's starting guess. A driver who states an expected ride count at signup uses that count in place of the network average. See [Driver flow](DRIVER_FLOW.md).

Each period, the engine compares what was collected in each category with the actual cost. The next period's rate changes from that comparison, and the change is capped. A true-up larger than what the cap allows in one period is spread over the following periods. The difference stays on that driver's own fares. An estimate that was high or low shifts cost between periods for that driver. It does not move money onto another driver, and it does not change a fare already charged.

The recency weights, the cap, the blend schedule, and how many periods a large true-up is spread across are open. Those numbers are set from measured data later. The current starting values stay. See [open question 39](../OPEN_QUESTIONS.md), [open question 41](../OPEN_QUESTIONS.md), and [open question 57](../OPEN_QUESTIONS.md).

A one-time onboarding cost, such as a background check, is recovered over that driver's first 5 rides. Recovery is front-loaded over those rides, so the balance is paid down quickly and the window where the driver owes it stays short. Any part not collected on those rides is included in the carry-forward. That is [question 40](../OPEN_QUESTIONS.md). The cost stays with that driver.

A regulator pass-through is its own cost type. It is a per-trip amount on the trip the rule names, and it is its own line on the receipt. It is an operator line. It is not driver earnings. The California example preset, if the operator applies it, fills a $0.10 Access for All fee on each completed trip. The commission required that fee in [Decision 19-06-033](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M309/K524/309524812.PDF), under [Public Utilities Code section 5440.5](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5440.5). The preset does not turn itself on.

The same preset also enters two operator costs that are not per driver. A new transportation network company permit is $1,000, a renewal is $100, and the term is three years. Those figures are on the commission's [Basic Information for Transportation Network Companies](https://www.cpuc.ca.gov/-/media/cpuc-website/files/uploadedfiles/cpuc_public_website/content/licensing/transportation_network_companies/basicinformationfortncs.pdf). They are a flat periodic operator cost. The Public Utilities Commission Transportation Reimbursement Account fee is 0.1 percent of gross intrastate revenue, with a minimum of $10 a quarter or $25 a year, effective January 1, 2026. The source is the commission's [PUCTRA page](https://www.cpuc.ca.gov/puctra), citing Resolution M-4878. The percentage names that revenue as its base. This is not legal advice.

A check that the California preset keeps while a driver is still authorized stays on that driver when the driver is dormant. That includes the annual criminal screen, the quarterly driving-record pull, and the Employer Pull Notice fees. Dormancy can still take the driver off an insurance roster where the policy allows. It does not stop these authorization costs. They are that driver's per-driver costs. There is no per-ride cap. See [Compliance modules](COMPLIANCE_MODULES.md).

If a period ends with part of a driver's attributed cost uncollected, that amount rolls onto that driver's later rides. The onboarding remainder is included. There is no cap on how much of that balance one ride can collect. That is [question 43](../OPEN_QUESTIONS.md). While the driver is still on the network, it does not move to another driver.

Leaving with an unpaid balance is discouraged. The balance stays attached to that driver's verified identity, so a new account does not clear it. See [Driver flow](DRIVER_FLOW.md). If the driver leaves with a balance anyway, that amount becomes an operator cost. A cost that cannot be attributed to a driver is the same kind of operator cost. The operator can apply it to rides through this engine as its own labeled cost line. That line is a deliberate, bounded exception to no redistribution. There is still no fee to join, no fee to be online, and no direct bill to the driver. See [open question 44](../OPEN_QUESTIONS.md).

## Dormant drivers

A driver becomes dormant after 60 days with no rides. The operator can set a different stretch. See [question 42](../OPEN_QUESTIONS.md) and [Driver flow](DRIVER_FLOW.md).

Where the operator's policy allows it, a dormant driver is taken off per-driver insurance costs, such as an insurance roster or a per-driver premium. If the policy does not allow that, the cost stays attributed to that driver. An authorization check the California preset keeps, including the annual criminal screen, the quarterly driving-record pull, and the Employer Pull Notice fees, stays on that driver while the driver is authorized. Dormant is not standby. Standby is the opt-in offline state for demand notices.

Coming back is a quick reactivation. It may ask again for insurance proof and for the license. It is not a penalty. It does not require a minimum number of hours. An uncovered balance from before dormancy still rolls onto that driver's later rides.

## Ride-count nudge

A driver can see how many more rides in the current period would spread that driver's per-driver fixed costs enough to lower the per-ride cost by a stated amount. The line reads like: N more rides this month lowers your fare by about $X. The period name follows the bill. Month is the wording when the fixed cost is monthly.

The line is information. It does not change the fare by itself. It does not require the rides. There is no penalty for ignoring it, and no penalty for going offline. It is the same kind of notice as the standby suggestion. N and X come from that driver's own fixed costs and that driver's own rides. The booking view stays the total fare, the make and model, and the timeline. See [Driver flow](DRIVER_FLOW.md).

## Wind-down notice

A driver who plans to stop can give notice and state how many more rides they intend, to cover the remaining balance. The app shows how many more rides would collect that balance at the recovery already on that driver's fares. The notice asks the operator to set a date when that driver's per-driver costs stop accruing, such as removal from a per-rostered-driver insurance roster or a per-seat service. On that date those costs stop. Any balance still uncollected becomes an operator cost and can be applied to rides as a labeled line. The driver owes nothing for stopping sooner. There is no penalty and no bill to the driver. The fields and the statuses are in [Driver flow](DRIVER_FLOW.md).

## Manual fee entry

Manual fee entry is an advanced override. It is off by default. When it is off, the engine's lines are the fees.

When it is on, the operator types the fee amounts. The span choices for per-mile and per-minute amounts apply only in that override. The engine still shows the rates it would have derived. A unit mismatch still shows a warning in operator settings and on the public cost report. The warning does not block saving and does not change the typed amount. Saving a mismatch is allowed. The report is generated every period and published, so the mismatch is public either way. See [open question 38](../OPEN_QUESTIONS.md).

An optional operator margin is separate from these costs. It defaults to 0%. It cannot exceed 5% of the fare before the margin. The public cost report shows it. The receipt shows it on its own line when it is above 0. It is operator money. It is not taken from the driver line. The project's aim is as close to 0% of ride revenue as possible. Cost-recovery fees stay. The margin is the only profit, and it is capped.

Card processing is passed to the rider, including on a short ride. See [Payments](PAYMENTS.md).

## What riders and drivers see

The driver line and the operator line stay separate. The booking view stays the total fare, the make and model, and the timeline. It does not show these lines.

The receipt still lists every cent. Each operator line is labeled with its cost type, such as ride-period insurance, card processing, or a residual operator cost. Each billing component on a policy is its own line. The lines still add up to the amount charged, to the cent. The booking view does not show that label.

### Worked example

The figures are an illustration. They are not a premium, not a quote, and not a market price. No insurer is named.

One operator policy covers driver A. This trip has 10 on-trip miles and 20 engaged minutes. The policy's bill has six components. The engine has already turned the flat premium into this trip's share.

| Line | Amount |
| --- | --- |
| Driver distance and time | $8.00 |
| Insurance, per on-trip mile, $0.10 × 10 | $1.00 |
| Insurance, app-on bill converted to engaged miles and engaged minutes | $0.40 |
| Insurance, per trip | $0.20 |
| Insurance, this trip's share of the roster premium | $0.20 |
| Insurance, policy fee | $0.10 |
| Insurance, 1% of the total charged | $0.10 |
| Total the rider sees | $10.00 |

The $0.40 line is a bill priced per app-on minute. The software does not count those minutes and does not track online idle time. It converts that bill into a per-engaged-mile rate and a per-engaged-minute rate. This trip's share of both rates together is $0.40. The true-up moves later rides for this driver. Not storing idle time is a deliberate simplification of the cost-matching rule. The percentage line is $0.10 because this illustration's bill names the total charged as its base, and 1% of $10.00 is $0.10. A bill that names a narrower base uses that base instead. The on-trip line is $0.10 on each of the 10 on-trip miles. Miles outside that period, such as the drive to the pickup, add nothing to that line, and they are not used to average the $0.10 down. The booking list shows $10.00, the car, and the timeline. The lines are the receipt.

A minimum premium is not a seventh line on this trip. If the month's usage components collect less than the minimum the operator entered, the shortfall is added to later fares of the drivers that policy covers. A deposit works the same way as any other true-up: when the audit arrives, the next rates move by the difference. A deductible the operator pays on driver A's claim is recovered on driver A's later rides. None of those amounts is charged to another driver.

## See also

- [Pricing](PRICING.md) — cost-matched fees, and the driver's cost calculator
- [Payments](PAYMENTS.md) — Stripe's published card and payout fees
- [Operator settings](../OPERATOR_SETTINGS.md) — collection method, the override, and the core rules
- [Regional rules](REGIONAL_RULES.md) — coverage periods and the per-driver split
- [Operator signals](OPERATOR_SIGNALS.md) — price signals from these fees
- [Driver flow](DRIVER_FLOW.md) — the ride-count nudge, the signup ride estimate, the wind-down notice, and dormant status
- [Driver records](DRIVER_DATA.md) — the append-only ledger and the identity fingerprint
- [Privacy](PRIVACY.md) — the identity key kept after account deletion
- [Open questions](../OPEN_QUESTIONS.md) — the rate cap and the usage blend
- [Decisions](../DECISIONS.md)
