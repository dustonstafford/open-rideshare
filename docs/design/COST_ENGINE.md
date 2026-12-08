# Cost engine

The operator enters each cost the way the bill states it. The cost engine turns those amounts into the operator's fee lines. The operator does not work out which cost goes on which fee. This is the default path. It keeps the cost-matched fee rule, and it keeps price signals tied to real costs. See [Pricing](PRICING.md).

## What the operator enters

Each cost has a type, a billing basis, and an amount. The amount is the figure on the bill. There is no fee math on this screen.

The cost types are:

- insurance, by coverage period
- card processing
- servers and hosting
- background checks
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

An operator insurance policy is one cost with as many billing components as the bill has. The operator can turn on any combination of the components below. Each component keeps its own amount and its own cost driver. The engine does not collapse them into one unit.

- Per mile. Optional period, such as on-trip miles only. The miles are that period's miles.
- Per minute, or per hour, for engaged time. An hourly amount is divided by 60. The minutes are engaged minutes. A bill for app-on time or waiting-period time is not charged by counting those minutes. It is converted into a per-engaged-mile rate and a per-engaged-minute rate. Online idle time is not tracked.
- Per trip.
- A flat premium for a month or a year. The operator marks it per policy, per vehicle, or per rostered driver.
- A percentage of a named base. For a gross-receipts insurance component, the base is that driver's trip fares as the bill defines them.
- A minimum premium.
- A deposit premium, adjusted later when the audit or the actual bill arrives.
- A per-claim cost, such as a deductible the operator pays.
- A fixed fee or tax. The operator picks that component's cost driver from the list above.
- Other. The operator names it and picks its cost driver.

A per-mile component is charged on the miles it names. A per-minute component is charged on the minutes it names. A per-trip component is a per-ride fee. A percentage uses the base the bill names. The operator records that base with the component. Card processing uses the total charged, so the percentage of the total charged matches the card bill. A gross-receipts insurance component uses that driver's trip fares as the insurer's bill defines them. A percentage is a match when the bill itself is a percentage of that named base. A flat component uses the per-driver fixed-cost recovery: a per-rostered-driver or per-vehicle amount stays on that driver, and a per-policy amount is allocated by usage share among the drivers that policy covers, then collected on each of those drivers' fares. It is not spread to a driver the policy does not cover.

A minimum premium is a floor under the other components for that policy. A shortfall is recovered the same way as a flat component, from the drivers that policy covers. A deposit is the amount used until the audit arrives. The difference moves the next rates forward. Money already collected is not moved. A per-claim cost is that driver's cost and is recovered on that driver's later rides. No component moves money from one driver to another.

A driver whose own policy is primary for a type does not also pay the operator's component for that type. See [Compliance modules](COMPLIANCE_MODULES.md).

Other cost types still use one billing basis: per insured mile, per online or engaged hour, per transaction, a percentage plus a fixed amount per transaction, flat monthly, per driver per month, or one-time. A gap that belongs to one driver follows the per-driver split. Shared coverages that stay with the operator, including uninsured and underinsured motorist coverage and the waiting-period excess, stay shared. See [Regional rules](REGIONAL_RULES.md).

## How a bill becomes a fee

The engine picks the fee unit from the cost-matched rule.

A mileage-rated cost becomes a per-mile fee on the miles that incur it. Ride-period insurance uses the miles from accept to drop-off. Those miles are the drive to the pickup plus the occupied ride. An insurance component that names a narrower period, such as on-trip miles only, uses that period's miles instead.

A time-rated cost that names engaged time becomes a per-minute fee on engaged minutes. A bill stated per hour is divided by 60. An insurance bill for app-on time or waiting-period time, per minute or per hour, is not charged by counting those minutes. It is converted into a per-engaged-mile rate and a per-engaged-minute rate on that driver's rides. The true-up moves later rides. The software does not track online idle time. That is a deliberate simplification of the cost-matching rule, for privacy.

A per-transaction cost becomes a per-ride fee. The fixed part of card processing is this kind of cost.

A percentage cost uses the base the bill names. Card processing names the total charged. The engine sets that fee so the percentage of the total charged matches the bill. A percentage added only to the amount before the fee would collect less than the card bill. A gross-receipts insurance component names that driver's trip fares, as the insurer defines them. That insurance percentage is not a mismatch. A percentage on a cost the bill does not state as a percentage is a mismatch.

Every operator cost is collected on fare lines, by usage. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. That is a core rule. The operator does not choose a collection method.

A shared cost is split by the usage that matches what the cost covers. It is not split as an equal amount per driver, and it is not split by one blanket pool of engaged miles and engaged minutes. Uninsured-motorist coverage and other passenger coverage use on-trip miles and minutes, from passenger pickup through drop-off. A waiting-period or app-on insurance bill that is per minute or per hour is converted into a per-engaged-mile rate and a per-engaged-minute rate on that driver's rides. Online idle time is not tracked. See [open question 52](../OPEN_QUESTIONS.md). Servers use rides. The operator names the usage when a shared cost is none of those. Each driver's share is collected on that driver's fares in the unit of that usage. A share in miles is a per-mile rate on those miles. A share in minutes is a per-minute rate on those minutes. A share in rides is a per-ride rate. The rates collect the share once. The screen shows the split. After the period, the true-up moves the next rates forward so later fares collect the share. No money moves between drivers.

A cost billed per driver per month, including a driver-attributable insurance gap, belongs to that driver. It is not spread across other drivers. It is collected on that driver's fares by that driver's usage, in the unit the cost uses: per mile, per minute, or per ride when the cost is per transaction. It is not a monthly charge to the driver.

A per-driver fixed cost works the same way. A driver who takes very few rides, such as one ride in a month, still carries that driver's own fixed cost. The amount applied to any one ride is capped. The cap amount is an open parameter. See [open question 53](../OPEN_QUESTIONS.md). The remainder carries forward onto that driver's later rides. Front-loaded onboarding recovery uses the same cap. The rider sees the total fare and chooses. The booking view does not add a breakdown. The receipt still labels the operator lines by cost type.

Prefer a usage-rated policy when one is available. That keeps the per-driver fixed cost small. A per-driver premium is still that driver's cost when the policy charges one.

While the insurance module is on, a driver covered through the operator's policy and a driver with their own verified policy can be on the network at the same time. For each type the chain is the driver's verified policy, then the operator's policy, then a block. Unknown verification is not covered. When the driver's policy is primary for a type, the operator's line for that type is zero. The driver's own premium is not a separate fare line. The driver includes it in their own per-mile and per-minute rates. A per-rostered-driver charge is attributed only to drivers on that roster. A minimum premium is split by the usage that matches the cost, among those drivers only. Shared operator-only coverages are split by the usage that matches them. A worked example is in [Regional rules](REGIONAL_RULES.md).

A per-transaction cost stays a per-ride fee.

While the driver wage module is on, these fare lines are the operator line. They are not taken from the driver line. There is no subscription to subtract from the wage comparison. An operator charge taken from the driver line would still be subtracted. The design has none. The comparison uses the service area the operator assigned to the wage module. The app does not look up a jurisdiction. A California wage floor is an example preset. It is not a module that turns itself on. While the wage module is off, there is no wage comparison. See [question 28](../OPEN_QUESTIONS.md). This is not legal advice.

## The rate

A rate per unit is the cost divided by the measured usage of that unit.

The operator sees the derived rate and the reason. A monthly insurance bill divided by insured miles is shown as:

> $X insurance per month ÷ Y insured miles = $Z per mile

X, Y, and Z are that period's figures. The same shape is used for the other units. An hourly bill shows the conversion into a per-minute amount.

A new operator has no history. That operator enters an expected usage. The rate uses that figure and is labeled an estimate. How much measured usage is required before the rate stops using the estimate is [open question 41](../OPEN_QUESTIONS.md).

Each period, the engine compares what was collected in each category with the actual cost. The next period's rate changes automatically from that comparison. How far the rate moves in one period is [open question 39](../OPEN_QUESTIONS.md). The change is forward only. Money already collected is not moved from one driver to another.

A one-time onboarding cost, such as a background check, is recovered on that driver's own first rides. Recovery is front-loaded over those rides, so the balance is paid down quickly and the window where the driver owes it stays short. Any part not collected on those rides is included in the carry-forward. How many rides is [open question 40](../OPEN_QUESTIONS.md). The cost stays with that driver.

If a period ends with part of a driver's attributed cost uncollected, that amount rolls onto that driver's later rides. The onboarding remainder is included. The cap on the carry-forward is [open question 43](../OPEN_QUESTIONS.md). While the driver is still on the network, it does not move to another driver.

Leaving with an unpaid balance is discouraged. The balance stays attached to that driver's verified identity, so a new account does not clear it. See [Driver flow](DRIVER_FLOW.md). If the driver leaves with a balance anyway, that amount becomes an operator cost. A cost that cannot be attributed to a driver is the same kind of operator cost. The operator can apply it to rides through this engine as its own labeled cost line. That line is a deliberate, bounded exception to no redistribution. There is still no fee to join, no fee to be online, and no direct bill to the driver. See [open question 44](../OPEN_QUESTIONS.md).

## Dormant drivers

After a stretch with no rides, a driver becomes dormant. The operator sets the stretch. No default length is given. See [open question 42](../OPEN_QUESTIONS.md) and [Driver flow](DRIVER_FLOW.md).

Where the operator's policy allows it, a dormant driver is taken off per-driver costs, such as an insurance roster or a per-driver premium. If the policy does not allow that, the cost stays attributed to that driver. Dormant is not standby. Standby is the opt-in offline state for demand notices.

Coming back is a quick reactivation. It may ask again for insurance proof and for the license. It is not a penalty. It does not require a minimum number of hours. An uncovered balance from before dormancy still rolls onto that driver's later rides.

## Manual fee entry

Manual fee entry is an advanced override. It is off by default. When it is off, the engine's lines are the fees.

When it is on, the operator types the fee amounts. The span choices for per-mile and per-minute amounts apply only in that override. The engine still shows the rates it would have derived. A unit mismatch still shows a warning in operator settings and in the published cost report. The warning does not block saving and does not change the typed amount. Whether a mismatch should block saving is [open question 38](../OPEN_QUESTIONS.md).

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

The $0.40 line is a bill priced per app-on minute. The software does not count those minutes and does not track online idle time. It converts that bill into a per-engaged-mile rate and a per-engaged-minute rate. This trip's share of both rates together is $0.40. The true-up moves later rides for this driver. Not storing idle time is a deliberate simplification of the cost-matching rule. The percentage line is $0.10 because this illustration's bill names the total charged as its base, and 1% of $10.00 is $0.10. A bill that names a narrower base uses that base instead. The booking list shows $10.00, the car, and the timeline. The lines are the receipt.

A minimum premium is not a seventh line on this trip. If the month's usage components collect less than the minimum the operator entered, the shortfall is added to later fares of the drivers that policy covers. A deposit works the same way as any other true-up: when the audit arrives, the next rates move by the difference. A deductible the operator pays on driver A's claim is recovered on driver A's later rides. None of those amounts is charged to another driver.

## See also

- [Pricing](PRICING.md) — cost-matched fees, and the driver's cost calculator
- [Operator settings](../OPERATOR_SETTINGS.md) — collection method, the override, and the core rules
- [Regional rules](REGIONAL_RULES.md) — coverage periods and the per-driver split
- [Operator signals](OPERATOR_SIGNALS.md) — price signals from these fees
- [Driver flow](DRIVER_FLOW.md) — dormant status, separate from standby
- [Driver records](DRIVER_DATA.md) — the append-only ledger and the identity fingerprint
- [Privacy](PRIVACY.md) — the identity key kept after account deletion
- [Open questions](../OPEN_QUESTIONS.md) — smoothing, how many first rides, the estimate threshold, the dormant stretch, and the carry-forward cap
- [Decisions](../DECISIONS.md)
