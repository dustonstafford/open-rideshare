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

A per-transaction cost stays a per-ride fee.

For California pickups, these fare lines are the operator line. They are not taken from the driver line. There is no subscription to subtract from the Proposition 22 comparison. An operator charge taken from the driver line would still be subtracted. The design has none. See [question 28](../OPEN_QUESTIONS.md). This is not legal advice.

## The rate

A rate per unit is the cost divided by the measured usage of that unit.

The operator sees the derived rate and the reason. A monthly insurance bill divided by insured miles is shown as:

> $X insurance per month ÷ Y insured miles = $Z per mile

X, Y, and Z are that period's figures. The same shape is used for the other units. An hourly bill shows the conversion into a per-minute amount.

A new operator has no history. That operator enters an expected usage. The rate uses that figure and is labeled an estimate. How much measured usage is required before the rate stops using the estimate is [open question 41](../OPEN_QUESTIONS.md).

Each period, the engine compares what was collected in each category with the actual cost. The next period's rate changes automatically from that comparison. How far the rate moves in one period is [open question 39](../OPEN_QUESTIONS.md). The change is forward only. Money already collected is not moved from one driver to another.

A one-time cost is recorded as the amount on the bill. The engine does not spread it across periods until an amortization period is chosen. That period is [open question 40](../OPEN_QUESTIONS.md).

## Manual fee entry

Manual fee entry is an advanced override. It is off by default. When it is off, the engine's lines are the fees.

When it is on, the operator types the fee amounts. The span choices for per-mile and per-minute amounts apply only in that override. The engine still shows the rates it would have derived. A unit mismatch still shows a warning in operator settings and in the published cost report. The warning does not block saving and does not change the typed amount. Whether a mismatch should block saving is [open question 38](../OPEN_QUESTIONS.md).

## What riders and drivers see

The driver line and the operator line stay separate. The booking view stays the total fare, the make and model, and the timeline. It does not show these lines.

The receipt still lists every cent. Each operator line is labeled with its cost type, such as ride-period insurance or card processing. The lines still add up to the amount charged, to the cent.

## See also

- [Pricing](PRICING.md) — cost-matched fees, and the driver's cost calculator
- [Operator settings](../OPERATOR_SETTINGS.md) — collection method, the override, and the core rules
- [Regional rules](REGIONAL_RULES.md) — coverage periods and the per-driver split
- [Operator signals](OPERATOR_SIGNALS.md) — price signals from these fees
- [Open questions](../OPEN_QUESTIONS.md) — smoothing, one-time costs, and the estimate threshold
- [Decisions](../DECISIONS.md)
