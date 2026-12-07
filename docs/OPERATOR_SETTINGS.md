# Operator settings

A local operator configures a service with the settings below. The recommended default is the one the docs already give. Where the docs do not give a default, the cell says TBD. Those defaults are recorded in [Open questions](OPEN_QUESTIONS.md).

This is not legal advice. The operator follows the law where they carry passengers.

| Setting | Recommended default | Allowed values / range | Reason |
| --- | --- | --- | --- |
| Region | None | A contributed region, or none | A place with no contributed rules has none, and the operator selects the region they use. |
| Earnings floor | No number shipped | A number the operator enters | The operator sets the floor, as with California's Proposition 22 floor, and the project does not ship a dollar amount. |
| Routing engine | Valhalla | Valhalla, OSRM, GraphHopper, or another OpenStreetMap engine the operator runs | The routing note recommends Valhalla as the engine to design against, and names OSRM and GraphHopper as fit alternatives. |
| Traffic feed | None | A feed the operator has the rights to use, or none | No outside feed is the default, and an operator can load one for a region when they have the rights. |
| License check | TBD | On or off | Requirements differ by place, so the local operator switches this check on or off. |
| Insurance check | TBD | On or off | Requirements differ by place, so the local operator switches this check on or off. |
| Background check | TBD | On or off | Requirements differ by place, so the local operator switches this check on or off. |
| Vehicle checks | TBD | On or off | Requirements differ by place, so the local operator switches these checks on or off. |
| Other built-in driver checks | TBD | On or off, for each check | Requirements differ by place, so any further check built into the software is its own switch. |
| Decline grace window | 45 seconds | Any length of time the operator sets (no bounds stated) | The driver gets a short chance to decline a ride that auto-accepted. |
| Grace-window cancel penalty | No penalty (no ratings hit) | No penalty, or a penalty the operator adds | By default a cancel inside the window carries no penalty and no ratings hit, and the operator can add a penalty. |
| Automatic review when a driver cancels outside the grace window | On | On or off | The cancel goes on the driver's rating as an automatic 1-star review that states the reason, and the operator can turn that review off. |
| Automatic review when a rider cancels | On | On or off | The cancel goes on the rider's rating as an automatic 1-star review that states the reason, in the car or not, and the operator can turn that review off. |
| Starting minimum rating | TBD | A star minimum the rider sets for drivers, and a star minimum the driver sets for riders | Each person sets the lowest rating they will accept, and no starting value is given. |
| Accept new drivers | On | On or off, set by the rider | A new driver bypasses the rider's star minimum and is shown only when this is on, so a newcomer can get a first ride. |
| Accept new riders | On | On or off, set by the driver | A new rider bypasses the driver's star minimum and is auto-accepted only when this is on, so a newcomer can get a first ride. |
| Reviews before a user is no longer new | TBD | A number of reviews the operator sets (no bounds stated) | A user counts as new until they reach this count, and no count is given. |

For a region, the settings say which duties are on, and they hold the numbers the operator enters. With an earnings floor set, a driver cannot publish a fare below the number the operator entered. If the driver's own fare is already higher, that fare stands. An earnings floor in another place works the same way as California's Proposition 22 floor.

## Deferred

These are not settings yet. They wait until the pricing structure is settled. See [Driver flow](design/DRIVER_FLOW.md).

- Service areas
- A maximum pickup distance

## See also

- [Driver flow](design/DRIVER_FLOW.md) — checks, the grace window, and the penalty
- [Regional rules](design/REGIONAL_RULES.md) — the region and the earnings floor
- [Routing](design/ROUTING.md) — the engine and traffic feeds
- [Cancellation](design/CANCELLATION.md) — the rule outside the grace window, and the rider's fare
- [Reviews](design/REVIEWS.md) — the automatic 1-star reviews, and rider ratings
- [Open questions](OPEN_QUESTIONS.md) — defaults the table marks TBD
- [Decisions](DECISIONS.md)
