# Open questions

These questions are unresolved. They are written down so contributors know where thinking is still needed. Please read the [decisions log](DECISIONS.md) before proposing an answer. A proposal should fit the choices already made.

Practical experience is welcome, whether you have run a local service, organized a driver cooperative, or worked from the published rules of a city or state.

## 1. How do operators fund their costs?

The connecting software aims to take as close to 0% of ride revenue as possible. Operators still pay for permits, insurance, vehicles, and day-to-day work. How they recover those costs is open. A flat fee, a per-ride fee, and a subscription are all candidates. Other models are welcome.

## 2. How decentralized should the network be?

The direction is peer-to-peer, so the service stays cheap to run and no central platform takes a cut. How far that goes is still open. A fully decentralized design, and a design with a lightweight server that each operator runs, are both on the table.

## 3. How do peers discover each other?

Phones have to find each other to match a trip. Mobile operating systems limit what an app can do in the background. Discovery has to work inside those limits. No approach is chosen yet.

## 4. How do payments work?

No payment approach is chosen yet. Still open: who pays whom, when money moves, and which tools move it. Any answer needs room for operators to fund their own costs, and for a connecting layer that takes as close to 0% as possible. The [cancellation note](design/CANCELLATION.md) settles who is charged when a rider or a driver cancels. A driver who cancels inside the auto-accept grace window is covered in [Driver flow](design/DRIVER_FLOW.md). A return charge is held as pending until the driver earns it. What is earned, and what is released to the rider, is settled in [Return hold](design/RETURN_HOLD.md). None of these notes settles how the money moves.

## 5. How do trust and safety work on a decentralized network?

Verified identity, proof of insurance, and ratings are already in scope, as recorded in the [decisions log](DECISIONS.md). Who may write a review of a driver after a trip is settled in [Reviews](design/REVIEWS.md): only a rider who finished a trip with that driver. A cancellation can also leave an automatic 1-star review, marked as automatic. Riders have ratings, built the same way as driver ratings. Drivers do not browse them. Each side sets a minimum, and that minimum does the matching. See [Reviews](design/REVIEWS.md). Whether riders get a cancel grace window is question 11. Someone who is still new bypasses the star minimum and is allowed or excluded by a separate accept-new toggle, which defaults to on. How many reviews end that new period is question 12. No starting minimum is recorded. That is question 13. Whether the software requires a license check, an insurance check, a background check, or a vehicle check is a switch the operator sets. See [Driver flow](design/DRIVER_FLOW.md). Which way each switch starts is question 10. Still open is how background checks, bans, and incident response work when no single company runs the network. Licensed local operators and driver cooperatives need a way to take part in that trust layer. Where reviews are stored, and who moderates them, is question 9.

## 6. Which platform comes first?

iOS, Android, and the web are all candidates. The first platform is undecided.

## 7. What is the tech stack?

The tech stack is undecided. This repository has no application dependencies yet. The founder has explored Firebase and Firestore, including authentication, while looking at free tiers. That exploration is background for the zero-budget constraint. The stack is still an open question.

## 8. What is the final name?

Open Rideshare is a working name. The permanent name is undecided.

## 9. Where are reviews stored, and who moderates them?

A rating or a written review of a driver can come from a rider who completed a trip with that driver. A rider's rating is the same kind of record: reviews from drivers after a completed trip, plus automatic reviews. A cancellation can also leave an automatic 1-star review, marked as automatic. That is decided in [Reviews](design/REVIEWS.md). What is still open is where those reviews are kept when the network is decentralized, and who can take one down. A proposal has to fit the peer-to-peer direction in the [decisions log](DECISIONS.md).

## 10. What is the recommended default for each driver check?

License, insurance, background check, vehicle checks, and any other driver check are built into the software. Each one is optional. The local operator switches it on or off, because requirements differ by place. See [Driver flow](design/DRIVER_FLOW.md).

No on or off default is recorded for those switches. They are legal and local settings. [Operator settings](OPERATOR_SETTINGS.md) marks each one TBD.

## 11. Do riders get a cancel grace window?

A driver has a decline grace window. See [Driver flow](design/DRIVER_FLOW.md). A rider who cancels is charged the fare only when they are already in the car, and receives an automatic 1-star review either way. See [Cancellation](design/CANCELLATION.md). Whether the rider also gets a grace window is undecided.

## 12. How many reviews end the new-user period?

A rider or a driver counts as new until they reach a number of reviews. While they are new, the other side's accept-new toggle decides the match, and the star minimum does not. See [Reviews](design/REVIEWS.md).

That number is a market-tuning setting. The operator may adjust it only inside tight bounds around a default. No count is recorded, and no bounds are recorded. [Operator settings](OPERATOR_SETTINGS.md) marks both TBD. Tuning this from network data later is question 15.

## 13. What is the starting minimum rating?

Each person sets the lowest rating they will accept. That minimum is their own setting, not an operator setting. Four stars is an example someone might choose. It is not a default. No starting value is recorded. [Operator settings](OPERATOR_SETTINGS.md) marks it TBD under personal choices.

## 14. Do empty drives use a separate per-mile rate?

The rider pays for the drive from the driver to the pickup, per mile. The rider pays for the drive back when the dropoff is outside the driver's zone, and that return has a per-mile part and a per-minute part. See [Pricing](design/PRICING.md).

Whether the driver sets a separate per-mile rate for the pickup drive and a separate per-mile rate for the return drive, or both drives use the driver's normal per-mile rate, is not decided. The return's per-minute part uses the driver's per-minute rate.

## 15. How will market-tuning settings be auto-tuned?

Some settings shape the market: the partial-pay exponent k, the traffic cushion on a return hold, the decline grace window, and the number of reviews that ends the new-user period. An operator may adjust them only inside tight bounds around a tested default. Where a default or a bound is not decided, [Operator settings](OPERATOR_SETTINGS.md) says TBD.

The later step is to tune these from the network's own data, so an operator's guess is not what sets the fare. That design is in progress. No method is chosen yet.
