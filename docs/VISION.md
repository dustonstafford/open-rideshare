# Vision

Open Rideshare is a working name for free software that other people deploy to run local rideshare services. This document records the founding goal, the theory behind it, the design principles, and the long-term picture.

Duston Stafford started the project. Running a service is for operators who choose to deploy the software.

## Founding goal

Make rideshare as cheap as possible for riders.

A trip already has real costs: a vehicle, a driver or an autonomous system, energy, insurance, and the work of running a lawful local service. Operator fees only cover costs. The operator needs revenue for insurance, payment processing, servers, support, and state fees, and needs to at least break even. The only fees are a per-mile fee and a flat per-ride fee, both charged to the rider, and either may be 0. See [Pricing](design/PRICING.md).

Riders still pay for the ride, including those fees on their own labeled lines. The fees are not taken from the driver's fare. A percentage of the fare, and a fee charged to a driver to be online, are not allowed.

## Design principles

**Operator fees only cover costs.** The fare should mostly be the cost of the ride. The operator's per-mile fee and per-ride fee cover the cost of running the service, and they at least break even. The connecting software matches people and vehicles.

**Open, in whatever form works.** The project is open source. It may become an app, a program, a protocol, or a mix of those. The right form is whichever one lets a local service actually run. The license is Apache 2.0 so the largest number of people and businesses, including commercial operators, can build their own platforms on it.

**Many local services.** Prices come down when many local rideshare services compete. Uber and Lyft are examples of the large national platforms riders use today, and of how large a share of each fare a platform can take. This software does not allow a percentage of the fare. Operators compete by keeping the two allowed fees at the cost of running the service. Competition is what protects riders. The license stays permissive so that competition can happen.

**Peer-to-peer, with a trust layer.** The architecture to explore is decentralized. Participants should be able to connect at low cost. Operator fees only cover costs. There is no percentage of the fare. Trust is part of the same network: verified identity, proof of insurance, and ratings. Licensed local operators and driver cooperatives should be able to plug into that layer and run a service on it.

**One protocol for people and autonomous vehicles.** A human driver and a self-driving car should be able to accept the same kind of trip. Launch with people. Autonomous vehicles join that protocol as laws and technology allow.

**Lawful operation.** Each operator follows the law where they carry passengers. The software should make it easier to handle permits, proof of insurance, and the other duties local rules impose. In California, a rideshare operator needs a permit from the California Public Utilities Commission (CPUC) and commercial insurance. Other places have their own rules. Helping anyone skip those duties is outside this project. This is not legal advice.

**Self-sorting through user settings.** The platform does not pick who is a good match. Each rider and each driver sets their own filters: a minimum rating, whether to accept new users, how to sort, and others of that kind. The settings are a trade-off. A rider who wants the cheapest rides, and a driver who wants the most rides or the highest-paying rides, turns on the settings that aim at that. Stricter settings mean fewer matches. Where it is practical, a future feature should be a setting a user controls, rather than a rule the platform imposes on everyone.

**Settings in four groups.** An operator might misjudge what makes fares cheapest, or might want higher fares. Every setting is in one of four groups. Legal and local rules are the operator's, including driver checks, pay floors, and insurance. Personal choices are the rider's or the driver's: minimum ratings, accepting new users, rates, zones, chaining, and the chaining radius. Market tuning is a short list the operator may move only inside tight bounds around a tested default, to be tuned from the network's own data later. Core rules are fixed in the software. The price locks on booking. A price change or going offline waits 30 seconds. A tap re-checks the price. A return charge is paid only for real progress. An automatic review is clearly labeled as automatic. The settings an operator controls are published in the app. Riders and drivers can compare operators and switch. Competition between operators punishes a bad setting. See [Operator settings](OPERATOR_SETTINGS.md).

**Free tools, zero budget.** Build with free tools and free tiers. The project has no budget.

## The long-term picture

In a city, several independent services run software from this project. Some are small companies. Some are driver cooperatives. A rider compares them and picks one. The fare is mostly the cost of the vehicle, the driver or the autonomous system, energy, insurance, and keeping the service running.

The rider requests a trip once. A person can take it. Where the law allows, an autonomous vehicle can take the same request. Identity, insurance, and ratings are already part of the network, so a new operator inherits a trust model that already exists.

The project remains software. The people who hold the permits and carry the insurance are the ones who operate. They compete on price and on service. That competition is the lasting check on what riders pay.

## See also

- [Decisions](DECISIONS.md) — the choices this vision rests on
- [Open questions](OPEN_QUESTIONS.md) — what is still unresolved
- [Operator settings](OPERATOR_SETTINGS.md) — the four groups of settings
