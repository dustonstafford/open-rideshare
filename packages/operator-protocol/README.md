# Operator protocol

Public directory and quote protocol for Open Rideshare. Each operator runs its own server. There is no shared dispatch and no peer-to-peer network.

```bash
cd packages/operator-protocol
npm install
npm test
npm run typecheck
npm run serve
```

## Public routes

- `GET /v1/public/operator` and `GET /.well-known/open-rideshare-operator` — signed discovery document
- `GET /v1/public/directory` — this operator and peer links, directory fee 0
- `GET /v1/public/quote` — signed quote for a coarse trip

A quote request may include protocol version, coarse pickup and dropoff, region, seats, and a wheelchair flag. It may not include a rider id, name, email, phone, account, payment, or exact address. Coordinates are rounded to 3 decimal places before the quote is priced. The exact pin is sent only after the rider picks an operator.

Every quote includes `priceCents`, `etaMinutes`, `operatorFeeCents`, `driverShareCents`, `operatorFeeBps`, and `driverShareBps`. Those cents add up. Responses are signed with the operator's Ed25519 key. The discovery document publishes the public key.

Anonymous traffic is rate-limited. See [Operator competition](../../docs/design/OPERATOR_COMPETITION.md).

Compare Best Match scores a quote as `priceCents + min(etaMinutes, 15) * 25`. Scores within 3% of the best score go to the lower operator fee. Cheapest sorts by price. Fastest sorts by ETA.
