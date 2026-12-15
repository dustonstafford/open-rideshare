# Vision

Open Rideshare is a working name for free software that other people deploy to run local rideshare services. This document records the founding goal, the theory behind it, the design principles, and the long-term picture.

Duston Stafford started the project. Running a service is for operators who choose to deploy the software.

## Founding goal

Make rideshare as cheap as possible for riders.

The aim is as close to 0% of ride revenue as possible. That aim is not a ban on a fee that covers a real cost. An optional operator margin defaults to 0% and cannot exceed 5% of the fare before the margin.

A trip already has real costs: a vehicle, a driver or an autonomous system, energy, insurance, and the work of running a lawful local service. There is no redistribution of costs, except a balance a driver leaves behind, which can be a labeled operator cost on rides. The operator passes each driver's own cost through to that driver at cost. Drivers do not subsidize each other. See [Pricing](design/PRICING.md).

Riders still pay for the ride. The booking view shows each option's total fare, the car, and the time timeline, and does not show the split. The receipt after the ride shows where the charge went. On the driver and operator side, the driver's charge and the operator's charge are separate lines, and neither is mixed into the other. There is no monthly subscription, no sign-up fee, and no other fee to join or to be on the network. Operator costs are collected on fare lines by usage.

## Design principles

**No redistribution of costs.** The fare should mostly be the cost of the ride. The operator passes each driver's own cost through to that driver at cost. Drivers do not subsidize each other. A balance a driver leaves behind can be a labeled operator cost on rides. That is a bounded exception. The optional margin is the operator's own capped line. It does not move money between drivers. The connecting software matches people and vehicles.

**Accurate price signals.** Prices and costs are not arbitrary. A driver's per-mile rate starts from the vehicle-cost calculator. An operator enters each cost as the bill states it, and the cost engine turns that amount into the fee line, in the unit that cost uses. A default that sets a price or a cost is a starting point, taken from measured data where that data exists. See [Pricing](design/PRICING.md) and [Cost engine](design/COST_ENGINE.md).

**Open, in whatever form works.** The project is open source. It may become an app, a program, a protocol, or a mix of those. The right form is whichever one lets a local service actually run. The license is Apache 2.0 so the largest number of people and businesses, including commercial operators, can build their own platforms on it.

**Many local services.** Prices come down when many local rideshare services compete. Uber and Lyft are examples of the large national platforms riders use today, and of how large a share of each fare a platform can take. Operators here pass costs through at cost. They compete by keeping those costs low. They do not add a markup. Competition is what protects riders. The license stays permissive so that competition can happen.

**Peer-to-peer, with a trust layer.** The architecture to explore is decentralized. Participants should be able to connect at low cost. Costs are passed through at cost, with no redistribution. Trust is part of the same network: verified identity, proof of insurance, and ratings. Licensed local operators and driver cooperatives should be able to plug into that layer and run a service on it.

**One protocol for people and autonomous vehicles.** A human driver and a self-driving car should be able to accept the same kind of trip. Launch with people. Autonomous vehicles join that protocol as laws and technology allow.

**Lawful operation.** Each operator follows the law where they carry passengers. The software should make it easier to handle permits, proof of insurance, and the other duties local rules impose. Those tools are compliance modules. A region turns on the modules its law requires. `none` leaves them off. The software does not turn a module on from a GPS location, and a region does not fill wage or insurance amounts. In California, a rideshare operator needs a permit from the California Public Utilities Commission (CPUC) and commercial insurance. Other places have their own rules. The California figures are an example an operator may apply. They are not a default. Helping anyone skip those duties is outside this project. This is not legal advice.

**Prices and supply are the feedback.** Rider and driver feedback reaches the operator primarily through price signals and through supply and demand. Direct feedback is secondary. The operator dashboard shows aggregate market signals, such as rates against floors, who is online, requests that were not booked, and who joins or leaves. Ratings, reports, and comments still exist. A safety report is always handled directly. The default flags it for the operator and leaves the account active. The California preset suspends the driver when a zero-tolerance complaint is filed. The signals are aggregates. The dashboard has no live network map. They are not an individual location trail. The exact measures are open. See [Operator signals](design/OPERATOR_SIGNALS.md).

**Self-sorting through user settings.** The platform does not pick who is a good match. Each rider and each driver sets their own filters: a minimum rating, whether to accept new users, how to sort, and others of that kind. The settings are a trade-off. A rider who wants the cheapest rides, and a driver who wants the most rides or the highest-paying rides, turns on the settings that aim at that. Stricter settings mean fewer matches. Where it is practical, a future feature should be a setting a user controls, rather than a rule the platform imposes on everyone.

**Settings in four groups.** An operator might misjudge what makes fares cheapest, or might want higher fares. Every setting is in one of four groups. Legal and local rules are the operator's, including driver checks, pay floors, and insurance. Personal choices are the rider's or the driver's: minimum ratings, accepting new users, rates, zones, chaining, and the chaining radius. Market tuning is a short list the operator may move only inside tight bounds around a tested default, to be tuned from the network's own data later. Core rules are fixed in the software. Every fare on the driver and operator side is two lines, the driver's charge and the operator's charge. The price locks on booking. After that it changes only when the rider confirms a new route. A price change or going offline waits 30 seconds. A tap re-checks the price. A return charge is paid only for real progress. An automatic review is clearly labeled as automatic. The settings an operator controls are published in the app. Riders and drivers can compare operators and switch. Competition between operators punishes a bad setting. See [Operator settings](OPERATOR_SETTINGS.md).

**Free tools, zero budget.** Build with free tools where they exist. Self-hosted Supabase has no license fee. A hosted plan is a bill. The project has no budget. See [Self-hosting](design/SELF_HOSTING.md).

## The long-term picture

In a city, several independent services run software from this project. Some are small companies. Some are driver cooperatives. A rider compares them and picks one. The fare is mostly the cost of the vehicle, the driver or the autonomous system, energy, insurance, and keeping the service running.

The rider requests a trip once. A person can take it. Where the law allows, an autonomous vehicle can take the same request. Identity, insurance, and ratings are already part of the network, so a new operator inherits a trust model that already exists.

The project remains software. The people who hold the permits and carry the insurance are the ones who operate. They compete on price and on service. That competition is the lasting check on what riders pay. A one-command deploy is the next cut in operator overhead. See [Roadmap](ROADMAP.md).

## See also

- [Decisions](DECISIONS.md) — the choices this vision rests on
- [Open questions](OPEN_QUESTIONS.md) — what is still unresolved
- [Operator settings](OPERATOR_SETTINGS.md) — the four groups of settings
- [Operator signals](design/OPERATOR_SIGNALS.md) — how the operator hears riders and drivers
- [Roadmap](ROADMAP.md) — a one-command operator deploy
- [Self-hosting](design/SELF_HOSTING.md) — sign-in and hosted prices
