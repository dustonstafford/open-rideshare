# @open-rideshare/engine

Platform-agnostic pricing and cost library for Open Rideshare. It quotes a fare, settles a measured trip, turns operator bills into fee lines, and ranks drivers. It does not render UI, talk to Supabase, or move money.

The design docs on `main` are the spec. This package is the part of that spec that can be a pure function.

## Units and rounding

| Quantity | Unit |
| --- | --- |
| Receipt money | integer cents |
| Rates | microcents. 1 cent = 1,000,000 microcents |
| Fractions | parts per million. 1,000,000 = 100%. 29,000 = 2.9%. 50,000 = 5% |
| Distance | milli-miles (thousandths of a mile) |
| Time | whole seconds |

`roundDivHalfAway` divides integers and rounds a tie away from zero. Each receipt line is rounded once, from microcents to cents. The lines sum to the charged total. Nothing is added to force a round dollar amount.

Miles from meters use the international mile, 1,609.344 meters:

`milliMiles = round(meters * 1_000_000 / 1_609_344)`.

A card fee, and any other percentage of the charged total, is grossed up. The engine picks the smallest total `T` such that `T` minus the rounded percentage minus the fixed cents is at least the pre-fee amount. If splitting that fee across parts leaves a slack cent, it is added to the last part. `EXAMPLE_STRIPE_US_CARD_PROCESSING` is 2.9% + 30¢. It is an example. It is not the default, and it is not inside the formula. The default card schedule is `null`, so there is no card line until the operator enters a bill.

On a $10 fare before the fee, that example schedule charges $10.61. On a $25 fare it charges $26.06. On a $1 fare the 30¢ fixed fee is still passed through.

## Fare

`quoteFare` prices expected miles and minutes. The total locks. `settleFare` prices measured miles and minutes and caps each usage line at the locked quote. A shorter trip can cost less. It cannot cost more, except for a tip and the extra card fee that tip causes.

Line order:

1. Occupied distance and time, at the driver's own rates.
2. Pickup drive, one rounded line of miles plus minutes.
3. Stop wait, the driver's per-minute rate times the billed wait. There is no operator fee for a stop or a wait.
4. Minimum-fare lift, if the driver set a minimum and the trip plus empty drives are below it. The lift does not change the return hold.
5. Return hold. The time part is off unless `returnChargesPerMinute` is set.
6. High-demand adjustment. The whole line is driver earnings. The receipt label is `High-demand adjustment`.
7. Operator cost lines, including a percentage of that driver's fares.
8. Return-hold release, a negative discount, on settlement only.
9. Operator margin, only when it is above 0.
10. Card processing and any percentage of the charged total, grossed up together.
11. Tip, after the fare. 100% driver. On by default. The card fee covers the tip by default so the driver still receives the full tip.

The fare before the margin is the driver lines (including demand, stop wait, and the return still charged) plus the operator cost lines, after a return release, and before the margin, the card fee, and the tip. The margin is that amount times the operator's ppm. It is not taken from the driver line. The default is 0. A setting above 5% (`50_000` ppm) is refused.

A quote that is not booked yet uses the current premium, so it falls as more drivers become available. Booking stores `demandPremiumPpm` on the quote.

`settlementSplit` returns driver, operator, and processor cents. It does not call a processor. `PAYMENT_OPERATIONS` names the four operations a provider implements: charge, transfer, payout, and refund. Payout timing is `after_hold` by default, and the hold is 3 days. A fleet uses that same operator setting. The engine does not move money.

## High-demand adjustment

This is not a platform surge multiplier. `rawPremiumPpm` is 0 at or below the threshold (default ratio 1.0). Above it the premium rises linearly with the extra ratio, then stops at the operator cap. The default cap is 50% of the driver's fare before the adjustment. Zero available drivers and at least one live request uses the cap.

`smoothPremiumPpm` moves the previous premium toward the new target. Elapsed time of 0 keeps the previous value. A long gap settles on the new target, including 0 when supply has caught up.

`liveDemandCell` takes a saved-ride count and drops it. Only `liveOpenRequests` become `openRequests`. Saved rides cannot change the ratio.

`demandSignals` also says which cells should notify standby drivers and about how many drivers would bring the ratio back to the threshold. A cell with fewer than 5 distinct riders (operator setting) is suppressed: premium 0, no notice, no driver count. `demandHotspots` uses the same minimum and returns counts only.

## Stops and reminders

`compareRoundTrip` prices two options at the driver's rates.

- One ride. The full route, plus a wait at the driver's per-minute rate, limited to the driver's max wait. If the driver has not set a max, no wait minutes are billed. A driver who does not accept stops is not offered this option.
- Two rides. The outbound trip is a normal quote. The return is `scheduledRideReminder()`: no fare, no hold, no card check, and it does not count toward demand. `quoteIfBookedLater` is what a later booking would cost. It is not charged now.

`confirmStopChange` keeps the locked total until the rider confirms the repriced route.

`savedRideHotspots` shows a group only at 5 or more saved rides. The input is a count, not a rider.

## Cost engine

`deriveRateCard` turns bills into `RateLine`s.

- A per-mile rate is charged only on the miles in its scope (`on_trip`, `engaged`, or `engaged_and_return`).
- A per-hour bill is divided by 60.
- An app-on or waiting-period time bill is converted onto engaged miles and engaged minutes. The default split is 50/50 of the bill, using the operator's guess of app-on exposure. Idle minutes are not read from a trace.
- A percentage is a match only when the bill itself states a percentage of that base. A percentage of the driver's trip fares, and a percentage of the charged total, stay allowed. A mismatch still saves. `matched` is false and the public cost report lists it. `applyManualFees` does the same for a typed amount, including a unit that does not match the derived line.
- `publicCostReport` is produced every period. It includes collected versus actual, the derived rate, mismatches, and the operator margin.
- A shared bill is split by the usage that matches it (`splitSharedCost`). Miles and minutes each take half when both are present, so the bill is collected once. An equal split per driver is not the API.
- `collectFixedCost` carries the rest on that driver. A null cap, the default, does not limit one ride. A number still caps that ride. Front-loaded onboarding uses the same rule. The default window is 5 rides.
- `nextPeriodRate` true-up stays on that driver. The default relative cap is 25%, spread over 3 periods. A previous rate of 0 does not bind the relative cap. Two drivers' calls do not see each other's balances.
- Expected usage blends a starting guess toward a recency-weighted average. Default weights are 8, 4, 2, 1. After `n` periods the measured history has weight `1 - 1/2^n`.

## Insurance and wages

`resolveCoverage` is driver policy, then operator policy, then a block. Only `verified` covers a type. Pending, rejected, and unknown do not. Limits are not added across policies. When the driver's policy is primary, the operator component for that type is omitted. The driver's own premium is inside the driver's rates, not a separate line. While the insurance module is off, nothing is blocked and bills still price.

`wageComparison` returns null while the wage module is off. Floors are ignored in that state. There is no latitude or longitude argument. Net earnings exclude tips, tolls, airport fees, and cleaning fees. The operator line is not subtracted. `referenceFloor` uses wages the operator typed. 120% is the caller's ppm. `engagedForWageFloor` counts a chained overlap once. The earlier span keeps the overlapping minutes and miles. Pass those seconds and miles into `wageComparison`.

## Rates, matching, cancellation

`suggestDriverRates` suggests a per-mile rate, a per-minute rate, and an optional minimum fare. Pickup miles and a billed return are not inputs. Unbilled repositioning and unpaid waiting default to 0%. Take-home profit is grossed up with Schedule SE, plus an income-tax percentage. A self-employment rate of 0 skips that tax. The minimum uses the driver's free pickup grace, loading, and turnaround minutes, plus per-ride cash, and rounds up to the next $0.25. Spreading those minutes into the per-minute rate leaves them out of the minimum. `checkPublishedRates` rejects an out-of-bounds override. It does not silently clamp. `compareWithAreaRates` hides a sample under 10 and returns no percentiles in that case. `trueCostPerMile` is the per-mile calculator. It does not suggest a per-minute rate. A $20,000 car over 200,000 miles, with resale omitted, is $0.10 per mile. The IRS page addresses for the tax note live in `docs/design/PRICING.md`, not in this package.

`matchDrivers` keeps a driver only when both sides' filters pass. Modes are `cheapest`, `fastest_pickup`, `earliest_dropoff`, and `best_match`. Ties break on driver id. Best match adds 1 cent per second of pickup wait and 50 cents per full star below 5. A New person is not scored on stars. A trip that requires stops drops drivers who do not accept them. A wheelchair-accessible vehicle and a pet are separate flags. The caller applies those before this list. They are not make, model, or vehicle-class filters. A pet fee, a pet cleaning charge, and the Access for All ten cents are driver or regulator lines the caller passes in. A service animal adds neither a pet fee nor a cleaning charge.

`settleCancellation` keeps the fare rules: rider before pickup is $0; rider in the car pays the locked fare; driver cancel or driver no-show is $0 and the driver is not paid; mutual before pickup is $0; mutual during the ride is distance and time so far at the driver's rates, with no return; rider no-show is the pickup drive; rider no-show after the driver left is $0. The optional off-app fee defaults to off. When set, it applies only if the caller flags an off-app pattern, never inside the driver grace window, and never in place of those fare rules. The fee line is `Cancellation fee` on the operator side. The engine does not inspect a GPS trace.

## Measurement

`measureTrack` uses haversine for a normal segment. A gap longer than 30 seconds, or faster than 45 m/s, is filled with the distance along the route polyline. If the route has fewer than two points, the straight-line distance is the fallback. Time is the clock delta, including the gap, unless the caller passes `plannedSeconds`. Then an on-route gap uses that duration scaled by distance. `routedGaps` is a detour already filled by the operator's router: the engine stores those meters and seconds and does not choose a routing provider. This is the route estimate filling miles where a background position is missing.

## Defaults

`DEFAULT_ENGINE_CONFIG` holds the defaults above. `validateConfig` rejects a wage period over 14 days, a return exponent outside 1.25–4, a floor above a ceiling, a demand cap outside its range, a card percentage of 100% or more, and an operator margin above 5%.

## Open questions

These are chosen readings where the design docs left a number or a base unset. They are not silent changes to a rule the docs already stated.

- The locked quote is a ceiling for the lines known at booking. Settlement of those lines can be lower. Pickup wait is measured after arrival and can raise the total. A tip, and the extra card fee on that tip, can too.
- The fare before the margin excludes the margin, the card fee, and the tip, as defined above.
- A percentage of the charged total shares the card gross-up. It includes the tip only when the card fee applies to the tip.
- The return time part defaults to on. It charges extra return time only.
- App-on conversion splits the bill 50/50 onto engaged miles and minutes.
- The per-ride fixed-cost cap defaults to none. There is no lifetime cap. A caller can still pass a cent cap.
- Onboarding front-load defaults to 5 rides. True-up uses a 25% relative cap, 3 periods, weights 8/4/2/1, and the blend above. A stated ride count is not weighted by past accuracy.
- The traffic cushion defaults to 0. It changes a return deadline only.
- GPS gap defaults are 30 seconds and 45 m/s.
- Best-match weights are 1 cent per second of wait and 50 cents per star below 5.
- A billed stop wait has its own receipt line. Minutes after the driver's free pickup grace are a Pickup wait line. A no-show does not bill that line.
- A driver with no max wait bills no stop-wait minutes.

## Scripts

```bash
npm test
npm run typecheck
```
