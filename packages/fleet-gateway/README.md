# @open-rideshare/fleet-gateway

A fleet of autonomous vehicles joins an operator's network through this package. It registers cars, posts availability and location, publishes the same per-mile and per-minute rates a human driver publishes, and accepts or declines a ride offer. An approved fleet can also receive advisory repositioning recommendations as the HMAC-signed `fleet.reposition_recommendations` webhook and through `GET /v1/reposition-recommendations`. Following, ignoring, or dismissing that advice has no penalty. It does not render UI, talk to Supabase, or move money.

The plain-language note is [Autonomous fleets](../../docs/AV_FLEETS.md). The HTTP contract is [openapi/fleet-gateway.openapi.yaml](openapi/fleet-gateway.openapi.yaml).

Fares use `@open-rideshare/engine`. `checkPublishedRates` accepts or rejects a rate card. `quoteFare` prices an offer. `wageComparison` is unchanged. Autonomous trips are removed before that comparison runs.

## Extension points

The core is small. A deployment replaces one of these and leaves the rest.

1. `FleetProvider` is the fleet-side adapter. `ExampleRobotaxiFleet` in `src/simulator.ts` is the example. It receives an offer, a support message, and a suspension.
2. `FleetGateway` is the operator-side server. `InMemoryFleetGateway` is the reference implementation. It keeps state in memory. The SQL in the autonomous-fleets note is a draft and is not applied.
3. `WebhookTransport` delivers signed webhooks. `RecordingTransport` stores them. A deployment can POST them with its own HTTP client. The signature helper is `signWebhook` and `verifyWebhook`.
4. `RegionAutonomousCheckpoint` is the regional eligibility hook. `regionCheckpoint('us-ca')` and `regionCheckpoint('none')` are the two reference checks.
5. `MatchingProviderHook` is the local stand-in for `packages/matching`. `toMatchingSupply` sets `vehicleKind: 'autonomous'` and `providerId` to the fleet id.

`packages/matching` and the region plug-ins were not on main when this package was written. Each file that would call them is marked `TODO`. When those packages land, call them from those marked spots.

## Scripts

```bash
npm test
npm run typecheck
npm run simulate
```

`npm run simulate` registers five fictional robotaxis, takes them online, and completes trips against the reference gateway over localhost HTTP.
