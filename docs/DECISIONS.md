# Decisions

Choices that later design and code should follow. When a decision changes, add a new row and leave the old row in place.

Questions that are still open live in [Open questions](OPEN_QUESTIONS.md).

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-12-07 | The goal is to make rideshare as cheap as possible for riders. | If the platform that connects the two sides of a trip takes as close to 0% of ride revenue as possible, transportation gets cheaper. |
| 2026-12-07 | The project is open source software, in whatever form fits the work: an app, a program, a protocol, or a mix. The founder will not operate a rideshare service. | People and businesses with capital deploy and run it locally. They take on permits, insurance, and operating costs. |
| 2026-12-07 | The project is licensed under the Apache License 2.0. | Apache 2.0 gives the most room for people and businesses to build their own local platforms, including commercial operators. Many local services competing with each other drive prices down. Uber and Lyft are examples of large national platforms that take a substantial share of each fare today. The license leaves business models alone on purpose. If a fork takes a large cut, another operator can run the software and charge less. Competition is what protects riders on price. |
| 2026-12-07 | The architecture to explore is peer-to-peer and decentralized, with a trust layer for verified identity, proof of insurance, and ratings. Licensed local operators and driver cooperatives can plug into that layer. | The network should be cheap to run, and it should leave no place in the middle for someone to take a cut of the fare. |
| 2026-12-07 | Human drivers and autonomous vehicles use the same protocol. | The service can launch with people now. Self-driving cars can join as laws and technology allow. |
| 2026-12-07 | The project will be built with free tools and free tiers. | The project budget is zero. |
| 2026-12-07 | Each operator is responsible for following local law. The software should make compliance easier. It is not a tool for evading the law. In California, a rideshare operator needs a permit from the California Public Utilities Commission (CPUC) and commercial insurance. This is not legal advice. | A local service has to be lawful to be real. The project should help operators meet permit, insurance, and similar duties. |

This log is a record of project choices. It is not legal advice. Operators follow the laws that apply where they carry passengers.
