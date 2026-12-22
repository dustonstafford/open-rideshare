# @open-rideshare/matching

Ride matching for Open Rideshare. It builds the rider's list, books a driver, and walks the trip from that booking to the end. It also tracks online cars and runs the advisory anti-herding positioning optimizer in `src/positioning.ts`. It does not render UI, open a socket, or read the clock.

The design note is [Matching](../../docs/design/MATCHING.md). Prices come from [`@open-rideshare/engine`](../engine/README.md).

Time, ids, routes, and storage are passed in. A fleet gateway calls `accept` or `decline` on the session. This package does not call the fleet.

## Units

Same as the pricing engine. Money is integer cents. Rates are microcents. Time is whole seconds. Distance inside a quote is milli-miles.

## Run

```bash
cd packages/matching
npm install
npm test
npm run typecheck
```

The tests include a fixed run of 20 drivers and 50 requests. Nothing in that run is random.
