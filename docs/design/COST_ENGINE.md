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

Insurance is entered for each coverage period the operator pays for. The ride period and the waiting period stay the periods already defined. A gap that belongs to one driver follows the per-driver split. A driver whose verified policy covers that period owes nothing for it. Shared coverages that stay with the operator, including uninsured and underinsured motorist coverage and the waiting-period excess, stay shared. See [Regional rules](REGIONAL_RULES.md).

## How a bill becomes a fee

The engine picks the fee unit from the cost-matched rule.

A mileage-rated cost becomes a per-mile fee on the miles that incur it. Ride-period insurance uses the miles from accept to drop-off. Those miles are the drive to the pickup plus the occupied ride.

A time-rated cost becomes a per-minute fee. Waiting-period insurance uses the time in the waiting period. A bill stated per hour is charged per minute. The per-minute amount is the hourly amount divided by 60. The minutes are the online minutes or the engaged minutes, whichever the bill names.

A per-transaction cost becomes a per-ride fee. The fixed part of card processing is this kind of cost.

A percentage cost is a percentage of the amount charged. Card processing is the example. The engine sets the fee so that percentage of the total charged matches the percentage on the bill. A percentage added only to the amount before the fee would collect less than the bill.

Every operator cost is collected on fare lines, by usage. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. That is a core rule. The operator does not choose a collection method.

A flat monthly cost is shared. It is allocated by each driver's usage share from the engaged-time tracker. That share uses the same engaged miles and engaged minutes already used for shared costs. It is not split as an equal amount per driver. The driver's share is then collected on that driver's fares as a per-mile rate and a per-minute rate. Those two rates together collect the share once. The screen shows the split. After the period, the true-up moves the next rates forward so later fares collect the share. No money moves between drivers.

A cost billed per driver per month, including a driver-attributable insurance gap, belongs to that driver. It is not spread across other drivers. It is collected on that driver's fares by that driver's usage, in the unit the cost uses: per mile, per minute, or per ride when the cost is per transaction. It is not a monthly charge to the driver.

A per-driver fixed cost works the same way. A driver who takes very few rides, such as one ride in a month, still carries that driver's own fixed cost. Each of those rides costs more. The rider sees the total fare and chooses. The booking view does not add a breakdown. The receipt still labels the operator lines by cost type.

Prefer a usage-rated policy when one is available. That keeps the per-driver fixed cost small. A per-driver premium is still that driver's cost when the policy charges one.

A per-transaction cost stays a per-ride fee.

For California pickups, these fare lines are the operator line. They are not taken from the driver line. There is no subscription to subtract from the Proposition 22 comparison. An operator charge taken from the driver line would still be subtracted. The design has none. See [question 28](../OPEN_QUESTIONS.md). This is not legal advice.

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

The receipt still lists every cent. Each operator line is labeled with its cost type, such as ride-period insurance, card processing, or a residual operator cost. The lines still add up to the amount charged, to the cent. The booking view does not show that label.

## See also

- [Pricing](PRICING.md) — cost-matched fees, and the driver's cost calculator
- [Operator settings](../OPERATOR_SETTINGS.md) — collection method, the override, and the core rules
- [Regional rules](REGIONAL_RULES.md) — coverage periods and the per-driver split
- [Operator signals](OPERATOR_SIGNALS.md) — price signals from these fees
- [Driver flow](DRIVER_FLOW.md) — dormant status, separate from standby
- [Privacy](PRIVACY.md) — the identity key kept after account deletion
- [Open questions](../OPEN_QUESTIONS.md) — smoothing, how many first rides, the estimate threshold, the dormant stretch, and the carry-forward cap
- [Decisions](../DECISIONS.md)
