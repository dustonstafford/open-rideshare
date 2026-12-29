# Autonomous fleets

A human driver and a self-driving car take the same kind of trip. The fleet sets its own per-mile rate and per-minute rate. The rider sees one total. The operator approves the fleet, and can suspend it. This note is for a fleet owner and for the operator who runs the network. It is not legal advice.

The code is [`packages/fleet-gateway`](../packages/fleet-gateway/README.md). It does not render a screen, and it does not talk to Supabase. A database sketch is at the end of this note. It is a draft. It is not applied.

## For a fleet owner

You can be a large robotaxi company or a person with a few self-driving cars. You can be online for several operators at once. Each operator has its own app and its own server. There is no shared dispatch across operators. A car booked on one operator is unavailable on every other operator. Assignment is what enforces that.

You register each vehicle. You say how many passenger seats it has, whether it has a ramp or lift, whether it takes pets, and the polygon where it will pick up and drop off. You publish a per-mile rate and a per-minute rate. Those are the same two rates a human driver publishes. The pricing engine checks them against the operator's floors and ceilings. You can type a different pair. A pair outside the bounds is refused.

You post when a vehicle is online, and you post its latest location. The network does not keep a trail of those points. It keeps the latest one.

When a rider's trip fits a vehicle, you get an offer. You accept or decline before the deadline. The default deadline is 45 seconds. The gateway still allows 5 to 120. If you do nothing, the offer expires. A decline has no penalty and no star. There is no acceptance rate. You do not auto-accept the way a human driver does, because a fleet may need a moment to see that the car is actually free. Silence does not keep the ride.

After you accept, you push the trip along: en route, arrived, in the trip, completed. You can also push a remote-assist event, which does not end the trip, or a vehicle fault, which does. On a fault the rider pays nothing. The network requests a replacement from the breakdown to the original destination and records that fare against your fleet. That is [question 90](OPEN_QUESTIONS.md).

A rider can send you a support message. You reply through the API. You can report a cleaning claim or a damage claim. A cleaning claim uses the cap the rider already saw, on a pet trip, with photos. A service animal is never charged. A damage claim is recorded for the operator. This gateway does not charge it.

## For an operator

You create the fleet record and hand the fleet an API key. The key is shown once. You store only a hash of the secret. You also hand over a webhook signing secret, once. A hash cannot sign a webhook, so that second secret is not stored as a hash. The reference server keeps it in memory. A real deployment should put it in a secret manager. The draft schema below stores the name of that secret, not the secret.

The fleet stays pending until you approve it. In the `us-ca` region you record two permits before approval will succeed. In the `none` region there is no permit field. Every region also needs proof of insurance and an uploaded signed dispatch agreement between the fleet and the operator. The agreement record stores a file reference, the signed date, and the two parties. The file itself is not stored. Approval does not turn a compliance module on, and it does not fill wage or insurance numbers. Each fleet is its own Stripe Connect connected account. The operator's account stays the platform account.

You can suspend a fleet. Suspension takes its vehicles offline and withdraws open offers. A trip that has already started can still be updated by the fleet. Reinstating the fleet does not put the cars back online. The fleet does that itself.

A wheelchair-accessible claim is not verified until you say so. A rider who asked for a ramp is matched only to a vehicle you have verified. That is the same rule as a human driver's ramp.

Every approval, suspension, rate change, offer, trip update, claim, and support message is an audit row on that fleet. The row names the actor: operator, fleet, or the system. The reference server keeps those rows in memory. The operator app has a fleet page for approval, suspension, insurance, the dispatch agreement, expiry warnings, incidents, and complaints.

## Onboarding

1. The operator creates the fleet and gives the fleet the API key and the webhook signing secret. Both are shown once.
2. The fleet sets an HTTPS webhook URL. The simulator may use http on 127.0.0.1 or localhost.
3. The fleet registers each vehicle: name, make, model, passenger seats, ramp claim, pet policy, pet fee, cleaning cap, and a GeoJSON polygon.
4. The fleet publishes per-mile and per-minute rates for each vehicle.
5. In `us-ca`, the operator records the CPUC driverless deployment permit id and expiry, and the California DMV driverless deployment permit id and expiry. The software does not look those ids up.
6. The operator records proof of insurance: a policy number and an expiry. Approval fails without it, in every region. The operator also uploads a signed dispatch agreement and records its file reference, signed date, and the fleet and operator parties. Approval fails without that record too. In `us-ca`, a missing or expired permit still fails first. Then the operator approves the fleet.
7. The operator verifies a ramp or lift where the fleet claimed one.
8. The fleet posts online and posts a location inside the polygon.
9. The operator's matching can then offer that vehicle. Until `packages/matching` is wired, the supply list is `listOnlineSupply` on the gateway. The hook is marked TODO in the code.

## API overview

The contract is [the OpenAPI file](../packages/fleet-gateway/openapi/fleet-gateway.openapi.yaml). It is OpenAPI 3.1. The fleet calls REST. The operator calls the fleet with webhooks.

Fleet calls, all with the API key:

- Register and update a vehicle
- Publish rates
- Go online or offline
- Post a location
- Set the webhook URL
- List open offers
- Accept or decline an offer
- Push trip status, a vehicle fault, or a remote-assist event
- Report a cleaning or damage claim
- Reply on a support thread
- List advisory repositioning recommendations
- Optionally mark a car as heading toward a recommended zone, or dismiss that advice

Webhooks the operator sends:

- `offer.created`
- `offer.expired`
- `support.message`
- `fleet.suspended`
- `vehicle.unlock`
- `vehicle.honk`
- `assistance.requested`
- `emergency.alert`
- `complaint.opened`
- `fleet.reposition_recommendations`

The operator may send advisory repositioning recommendations to an approved, active fleet. The webhook is signed the same way as an offer. The fleet can read the current list at `GET /v1/reposition-recommendations`. Marking a car as heading toward a zone, or dismissing the advice, is optional and has no penalty. A pending or suspended fleet does not receive the webhook and cannot read the list. A car is recommended only for a zone whose center sits inside that car's service-area polygon. Human drivers on the same operator are included in the shared anti-herding plan, so a fleet is not sent into a zone that already has enough incoming supply.

The reference HTTP handler is `FleetHttpServer`. The simulator runs it on localhost. A deployment puts that same handler behind its own server. Operator approval is a method on `FleetGateway`, not a route on the fleet key. Operator sign-in belongs to the operator app.

An offer's total comes from `quoteFare` in the pricing engine, using the vehicle's published rates. A pet fee, when the trip is a pet and not a service animal, is added after that quote. The pet fee is fleet money, the same way a human driver's pet fee is driver money.

## Security

Each fleet has one current API key. The token looks like `orsk.<keyId>.<secret>`. The key id is only a lookup handle. The secret is the credential. The server stores SHA-256 of the secret and compares it in constant time. Issuing a new key leaves the previous key working for 24 hours, then that key stops. A leaked key is a separate revoke: it stops at that instant, including a key still inside the 24-hour window. `inspect()` on the reference server returns the hash and never the secret. Tests check that the raw secret is absent from that snapshot.

Webhooks use a separate signing secret. The signed text is the Unix timestamp, the event id, and the raw JSON body, joined with dots. The header is `X-Open-Rideshare-Signature: v1=<hex>`. The fleet rejects a timestamp that is 300 seconds or more off, a bad signature, or an event id it has already seen. A captured delivery can still look fresh at the far side of that window, so the fleet remembers the event id for twice the window. That is the replay protection.

Mutating REST calls send `Idempotency-Key`. The same key and the same body replay the first response, including a refusal. The same key and a different body is a conflict. A rate-limit response is not stored, so a later try can succeed.

Rate limits are per fleet, in separate buckets. The reference defaults are a burst of 20 location posts with a refill of 20 per second, a burst of 30 other mutations with a refill of 1 per second, and a burst of 60 reads with a refill of 2 per second. Unknown keys share a smaller anonymous bucket. The five-car simulator raises these so a script can register every car in one run. The defaults above are the ones a deployment starts from. They are a starting point, not a measured limit.

The reference server does not log the Authorization header. Do not put the API key or the webhook secret in a fare, an audit summary, or a support message.

## Regulations

Checked on 2026-12-15. This is research for the permit fields. It is not a determination that a fleet is legal, and it is not legal advice. The software does not call the CPUC or the DMV. An operator who types an id is asserting that they hold it. The software only checks that both ids are present and that the expiry the operator typed has not passed.

Regions are plug-in modules. A parallel change adds `us-ca` and `none`. That API was not on main when this was written, so the gateway carries a stub checkpoint with those two ids. The file is `packages/fleet-gateway/src/region.ts`, and it is marked TODO for the real module.

### us-ca

A fleet is not approved, and cannot go online, until the operator records both of these, each with an id and an expiry:

- the fleet's CPUC driverless deployment permit
- the fleet's California DMV driverless deployment permit

A date-only expiry lasts through the end of that UTC day. When a permit passes its expiry, the next check takes online vehicles offline. They are not approved back onto the road until the operator records a later expiry.

What those names refer to, in the official sources read for this note:

The CPUC's [application guidance for AV programs](https://www.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/autonomous-vehicle-programs/application-requirements-for-autonomous-vehicle-programs), last updated August 16, 2024, is the [PDF](https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/consumer-protection-and-enforcement-division/documents/tlab/av-programs/av-program-applications--general-guidance-august-2024.pdf). Section 2.2 says a service with no safety driver that charges a fare needs TCP authority plus a Phase I Driverless Deployment permit. The same guidance says that path rests on Decision 18-05-043 and Decision 20-11-046, as modified by Decision 21-05-017. Section 2.4 says the DMV permit that must already be in good standing, for no safety driver and for compensation, is the Manufacturer's Deployment Permit. The driverless testing permit is a different DMV permit, for testing without a fare. The program index is the [CPUC autonomous vehicle programs page](https://www.cpuc.ca.gov/regulatory-services/licensing/transportation-licensing-and-analysis-branch/autonomous-vehicle-programs).

The DMV authority to deploy on public roads is [Vehicle Code section 38750](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=VEH&sectionNum=38750). The department's regulations page is [California Autonomous Vehicle Regulations](https://www.dmv.ca.gov/portal/vehicle-industry-services/autonomous-vehicles/california-autonomous-vehicle-regulations/). The adopted Article 3.8 text linked there defines a Deployment Permit as form OL 321A and the application as form OL 321. The application PDF is [OL 321](https://www.dmv.ca.gov/portal/file/application-for-permit-to-deploy-autonomous-vehicles-on-public-streets-ol-321-pdf/). A [DMV news release on April 28, 2026](https://www.dmv.ca.gov/portal/news-and-media/new-autonomous-vehicle-regulations-strengthen-oversight-and-enforcement-authorize-trucks-and-transit/) says a manufacturer tests with a safety driver, then tests without a driver, before applying for commercial deployment. Those sources do not use the title "driverless deployment permit" for a DMV form. The field in this software is the deployment permit for a fleet whose vehicles do not need a person in the driver's seat. That is the DMV deployment authority the CPUC table points at for a fare-charging driverless service.

The CPUC guidance also requires TCP authority, and it describes a passenger notice that says the ride is driverless and asks the passenger to consent. This build stores the TCP number. The consent screen is separate from the fare-list badge. See [Decisions](DECISIONS.md#dmv-review) and [Decisions](DECISIONS.md#driverless-consent).

A legal first pass found that a paid self-driving ride needs the fleet's own CPUC carrier permit with deployment authority, plus a DMV deployment permit. That reading points at Decision 20-11-046. Dispatching another carrier's vehicles likely needs a written agreement. That reading points at General Order 157-E, section 3.04. This software stores the agreement the operator uploads: a file reference, the signed date, and the parties. It does not store the file, and it does not decide whether a permit or an agreement meets those orders. This is research, not legal advice.

A fixed end date on the DMV deployment permit was not found in the Article 3.8 text read for this note. The department can suspend or revoke the permit. When the permit prints no expiry, the operator enters a review date at most one year out. That date is the expiry for the 30-day warning and the auto-pause. A printed expiry is used when the permit has one.

### none

`none` means the operator selected a place with no contributed permit rule. The fleet can be approved without permit ids. The rider list can show this label, and only this label:

> Autonomous vehicle. This network does not check a regional permit.

The label does not block the ride. It does not claim the ride is legal. An operator in a place that requires a permit should not select `none` to skip it.

## Riders, and Proposition 22

A fare-list item for an autonomous vehicle carries the badge `Self-driving` and the fleet name. The price on that row is still one total. Human drivers and fleets are listed together and sorted the same way. Neither kind is placed ahead of the other. The rider filter is Any, Human only, or Self-driving only. The default is Any. See [Rider flow](design/RIDER_FLOW.md).

Proposition 22 engaged time is for an app-based driver, and an app-based driver is a person. The tracker drops a trip whose vehicle kind is autonomous before it runs the existing wage comparison. Human trips are passed through to that comparison unchanged. The engine function is not modified. The skip is `ridesForProposition22` in this package, and `tripsForProposition22` in the web domain. Whether a remote assistant is still an app-based driver is [question 88](OPEN_QUESTIONS.md). This is not legal advice.

## Extension points

Build on the core. Do not fork the offer rules for each fleet.

- Implement `FleetProvider` to decide accept or decline, and to receive support messages. `ExampleRobotaxiFleet` is the example. `npm run simulate` runs about five fictional cars named Northline through the reference gateway.
- Replace `InMemoryFleetGateway` when you persist. Keep the `FleetGateway` methods. The SQL below is the sketch, not a migration.
- Replace `WebhookTransport` to POST the signed body. Keep `signWebhook` and `verifyWebhook` so the signature does not drift.
- A region module implements `RegionAutonomousCheckpoint`. `us-ca` and `none` are the two examples. Selecting a region still does not turn on a wage module or an insurance module.
- Matching should read `vehicleKind: 'human' | 'autonomous'` and `providerId`. `toMatchingSupply` is the local stand-in. The TODO in `src/matching.ts` is the place to call `packages/matching` when that package is on main. This package does not rank human drivers.

## Choices in this build

These are the choices the code makes so a fleet can run. The settled batch is also in the [decisions log](DECISIONS.md).

1. A fleet accepts or declines. It does not auto-accept. The default accept timeout is 45 seconds, and the gateway allows 5 to 120. Expiry is a decline with no penalty. Silence does not keep the ride.
2. Rates are per vehicle. `checkPublishedRates` and `quoteFare` are the human-driver functions. The offer total locks from that quote. A pet fee is added after the quote, and only for a pet, never for a service animal.
3. Pickup and dropoff both have to sit inside the vehicle polygon. A posted location does too. The gateway keeps the latest point and no trail.
4. A vehicle fault ends the trip. The rider pays nothing. Matching requests a replacement from the breakdown to the original destination, books the soonest pickup that matches the rider's vehicle filter, and records that fare against the fleet. A remote-assist event does not end the trip.
5. A cleaning claim must equal the locked cap, after a completed pet trip, with at least one photo. A damage claim is stored and not charged.
6. Proposition 22 tracking skips `vehicleKind: 'autonomous'`. Human rides use the existing wage comparison with the same inputs.
7. The rider filter is Any, Human only, or Self-driving only. The default is Any. The badge text is `Self-driving`, plus the fleet name. A rating on a completed self-driving trip attaches to the fleet, not to a person.
8. `us-ca` blocks approval and going online until both permit ids, a TCP number, and a future expiry are recorded. When the DMV deployment permit prints no expiry, the operator enters a review date at most one year out, and that date is the expiry. `none` has no permit field. Every region requires a policy number and an unexpired insurance expiry before approval, and an uploaded signed dispatch agreement. The agreement record is a file reference, the signed date, and the fleet and operator parties. The file is not stored. Approval is blocked without it. A date-only expiry lasts through the end of that UTC day. The operator is warned 30 days before a permit, a review date, or the insurance expires. On that date's end, an approved fleet is paused and its cars go offline.
9. API keys are stored as SHA-256 hashes. The webhook signing secret is separate. It is stored in Supabase Vault and the fleet row stores the vault name. Rotation keeps the previous secret valid for 24 hours, the same window as an API key.
10. Seats are passenger seats, from 1 to 16. That range is a data check. It is not the California personal-vehicle cap. See [question 92](OPEN_QUESTIONS.md).
11. One current API key per fleet. Issuing another leaves the previous key working for 24 hours. Revoke cuts a key off immediately. A webhook secret uses that same 24-hour window. The old secret keeps verifying until its own window ends.
12. Operator approve, suspend, reinstate, permit entry, insurance entry, dispatch-agreement entry, and ramp verification are methods on the server. They are not routes on the fleet API key. Unlock, honk, remote assistance, and an emergency alert are also operator webhooks, signed the same way as an offer.
13. A fleet can be online for several operators. A car booked on one operator is unavailable everywhere else. Matching holds the car at assignment. One database also refuses a second row for the same car key.
14. Fleets set their own rates and appear in the same fare list as human drivers. Matching does not prefer a person or a fleet.
15. The operator fee for a self-driving trip is its own integer-cent setting. When it is unset, the trip uses the human-trip operator fee. Zero adds no line.
16. A rider complaint about a self-driving trip starts with the fleet. The operator can take it over.
17. A fleet reports a crash or other incident to the operator within 24 hours. The operator fleet page lists incidents and flags a report that is later than that.
18. The fleet dashboard shows cars online, active trips, completed trip totals, incidents, ratings, and the same hot areas a driver sees once 5 or more riders are there. The operator collects the rider's fare, deducts the self-driving operator fee, and pays the rest to the fleet on the same payout timing setting as a human driver. A human driver is paid the rest after the human-trip fee, on that same setting. A breakdown replacement is recorded against the fleet. `none` still sets the informational label and does not call an agency.
19. Before the first driverless ride, the rider sees a screen that says the vehicle is driverless, shows a photo, and requires an agree tap. The time of that tap is stored. Booking a self-driving car is blocked until then. One agreement covers later driverless trips.
20. A rider cancels a driverless trip under the same rules as a human trip. A fleet cancel after accept is one automatic star on the fleet. A decline inside the accept window is not.
21. Approval on the operator fleet page requires an uploaded signed dispatch agreement between the fleet and the operator, in addition to permits and insurance. The stored record is the file reference, the signed date, and the parties. Each fleet is its own Stripe Connect connected account. The operator account remains the platform account.

## Open questions

Which operator's permit and insurance cover a waiting, unbooked car stays [question 94](OPEN_QUESTIONS.md). How long a fleet location point is kept, and who may see it, stays [question 98](OPEN_QUESTIONS.md). A chargeback or a refund after the payout is decided in [question 108](OPEN_QUESTIONS.md). Who pays the processor fee on a payout is decided in [question 109](OPEN_QUESTIONS.md).

## Draft schema

This SQL is a sketch for a later migration. It is not in `supabase/`. Do not run it as the operator schema until the backend that owns those tables adopts it. API-key secrets and webhook signing secrets do not appear as columns. The key table stores a hash. The applied fleet migration stores the Supabase Vault name for the webhook secret. The secret value is not a column. The dispatch-agreement table stores a file reference, the signed date, and the two parties. The uploaded file is not a column.

```sql
-- Draft only. Not applied. Fleet gateway persistence sketch.

create table fleet (
  id text primary key,
  name text not null,
  status text not null check (status in ('pending', 'approved', 'suspended')),
  webhook_url text,
  webhook_secret_ref text,
  created_at timestamptz not null
);

create table fleet_api_key (
  key_id text primary key,
  fleet_id text not null references fleet (id),
  secret_hash text not null,
  revoked_at timestamptz,
  retires_at timestamptz
);

create table fleet_permit (
  fleet_id text not null references fleet (id),
  kind text not null check (kind in ('cpuc_driverless_deployment', 'ca_dmv_driverless_deployment')),
  permit_id text not null,
  expires_on timestamptz not null,
  primary key (fleet_id, kind)
);

create table fleet_vehicle (
  id text primary key,
  fleet_id text not null references fleet (id),
  name text not null,
  make text not null,
  model text not null,
  seats integer not null check (seats between 1 and 16),
  wheelchair_accessible boolean not null,
  wav_verified boolean not null default false,
  pet_policy text not null check (pet_policy in ('no_pets', 'pets_allowed')),
  pet_fee_cents integer not null default 0,
  cleaning_cap_cents integer,
  service_area jsonb not null,
  per_mile_microcents bigint,
  per_minute_microcents bigint,
  minimum_fare_cents integer,
  online boolean not null default false,
  busy boolean not null default false
);

-- Latest point only. Do not append a trail in this table.
create table fleet_vehicle_location (
  vehicle_id text primary key references fleet_vehicle (id),
  lng double precision not null,
  lat double precision not null,
  recorded_at timestamptz not null
);

create table fleet_offer (
  id text primary key,
  fleet_id text not null references fleet (id),
  vehicle_id text not null references fleet_vehicle (id),
  status text not null,
  rider_id text not null,
  quote_total_cents integer not null,
  pet_fee_cents integer not null,
  total_cents integer not null,
  offered_at timestamptz not null,
  deadline_at timestamptz not null,
  resolved_at timestamptz
);

create table fleet_trip (
  id text primary key,
  offer_id text not null references fleet_offer (id),
  fleet_id text not null references fleet (id),
  vehicle_id text not null references fleet_vehicle (id),
  phase text not null,
  updated_at timestamptz not null
);

create table fleet_trip_event (
  id text primary key,
  trip_id text not null references fleet_trip (id),
  kind text not null,
  phase text not null,
  note text,
  at timestamptz not null
);

create table fleet_claim (
  id text primary key,
  trip_id text not null references fleet_trip (id),
  fleet_id text not null references fleet (id),
  kind text not null check (kind in ('cleaning', 'damage')),
  amount_cents integer not null,
  note text not null,
  photo_count integer not null,
  status text not null default 'recorded',
  at timestamptz not null
);

create table fleet_support_thread (
  id text primary key,
  fleet_id text not null references fleet (id),
  rider_id text not null,
  trip_id text references fleet_trip (id)
);

create table fleet_support_message (
  id text primary key,
  thread_id text not null references fleet_support_thread (id),
  from_party text not null check (from_party in ('rider', 'fleet')),
  body text not null,
  at timestamptz not null
);

create table fleet_audit_event (
  id text primary key,
  fleet_id text not null references fleet (id),
  at timestamptz not null,
  actor text not null check (actor in ('operator', 'fleet', 'system')),
  kind text not null,
  summary text not null
);

create table fleet_idempotency (
  fleet_id text not null references fleet (id),
  request_key text not null,
  body_hash text not null,
  status_code integer not null,
  response jsonb not null,
  primary key (fleet_id, request_key)
);
```

## See also

- [Vision](VISION.md) — one protocol for people and autonomous vehicles
- [Pricing](design/PRICING.md) — the per-mile and per-minute rates
- [Regional rules](design/REGIONAL_RULES.md) — the engaged-time record, and the California example
- [Rider flow](design/RIDER_FLOW.md) — the fare list
- [Accessibility and pets](design/ACCESSIBILITY_AND_PETS.md) — service animals, pets, and ramps
- [Open questions](OPEN_QUESTIONS.md) — questions 88 through 98
- [Decisions](DECISIONS.md)
