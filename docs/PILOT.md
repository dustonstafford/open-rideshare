# Pilot

This is how to run a live ride between two browser sessions. Demo mode stays available for the public preview. A hosted pilot uses a Supabase project and a separately deployed web app.

This is not legal advice.

## What the live path does

With `VITE_DEMO` off and a Supabase URL plus anon key set:

1. An approved driver goes online and publishes one current point to `driver_presence`.
2. A signed-in rider picks a pickup and a dropoff. The `rides` Edge Function prices nearby online drivers with `packages/engine` and `packages/matching`, using each driver's stored rates and the operator fee. The fare list and Best Match come from that server result.
3. The rider requests a ride. The server locks the driver, creates the trip, and writes a `ride_offers` row. The driver sees the offer through Supabase Realtime, then accepts or declines inside the grace window. Silence keeps a human ride.
4. After the match, the rider reads first name, photo, make, model, vehicle photo, and plate through `rider_trip_driver`. Uploaded photos use short-lived signed URLs. A missing photo shows a placeholder. Live points are visible only to the parties on that trip, and only until the ride starts.
5. The driver marks arrived at the pickup. The ride starts only after arrival: the rider taps I'm in the car, or the driver starts with a fresh location at the pickup. Either party can cancel under the existing cancel rules. A driver completion needs a fresh point near the dropoff or the minimum trip time, unless labeled pilot mode is on. The final fare is computed on the server from the locked quote.
6. Completion calls the existing `payments` Edge Function and ledger. Stripe stays test-mode only. When Stripe is not configured, settlement runs on the ledger only if the operator turns on `ledger_only_settlement`. That switch is off by default.
7. Rider history and driver earnings read the live receipt and earnings rows.

Clients never set fares, trip states they do not control, or money.

## Local pilot

Install Docker and the Supabase CLI. From the repo root:

```bash
node scripts/bundle-rides-function.mjs
supabase start
```

Start the OSRM-compatible stub used when a full Valhalla or OSRM install is not running:

```bash
node scripts/osrm-stub.mjs
```

Point the Edge Functions at that stub and at a local payments token. Create `supabase/functions/.env` (gitignored). The default routing provider is Valhalla:

```bash
ROUTING_PROVIDER=valhalla
VALHALLA_URL=http://host.docker.internal:5000
PAYMENTS_SERVER_TOKEN=local-pilot-payments-token
```

On Linux, if `host.docker.internal` does not resolve inside the function container, use the Docker bridge address instead, often `http://172.17.0.1:5000`. Use `ROUTING_PROVIDER=osrm` and `OSRM_URL` when the operator config selects OSRM.

Restart the functions after writing that file:

```bash
supabase functions serve --env-file supabase/functions/.env
```

`supabase start` already serves functions when `[edge_runtime] enabled = true`. If the first start happened before the env file existed, run `supabase stop` and `supabase start` again.

Copy `apps/web/.env.example` to `apps/web/.env.local` and set:

```bash
VITE_DEMO=false
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<local anon key from supabase start>
VITE_VALHALLA_URL=http://127.0.0.1:5000
VITE_PHOTON_URL=http://127.0.0.1:5000
```

The default routing provider in `operator.config.ts` is Valhalla. Set `VITE_OSRM_URL` when that provider is selected. Set `VITE_PHOTON_URL` for address search. The local routing stub on port 5000 also answers Photon `/api` and `/reverse`, so a machine test can set both URLs to `http://127.0.0.1:5000`. The rides function uses `ROUTING_PROVIDER` and the matching server URL. A missing URL fails the quote with a clear error.

```bash
cd apps/web
npm install
npm run dev
```

Local seed accounts, magic link at `http://127.0.0.1:54324`:

- `rider@example.com` — Alex Rivera
- `driver@example.com` — Sam, gray 2016 Honda Civic, plate 7ABC123

Open two browser profiles, or one phone with two browsers. Sign in as the driver in one and the rider in the other. Allow location. Put the driver online near the pickup, then request the ride from the rider.

The local seed turns `ledger_only_settlement` on so a machine without Stripe can finish the ledger. `pilot_mode` stays off.

## Pilot test mode

`operator_ride_settings.pilot_mode` is off by default. An operator admin at `aal2` turns it on from the operator dashboard, on **Pilot settings**. The SQL editor has no admin JWT, so those switches are not set there. Each switch calls `set_operator_ride_settings` or `set_operator_ride_guards` and leaves the other switches unchanged. A local `psql` session as `postgres` can also update the row for a machine test.

When it is on, the driver desk shows a labeled control: **Pilot: simulate movement along the route**, including the trip leg. The `pilot_simulate_driver` function refuses the write when `pilot_mode is not true`. A later GPS upload does not overwrite a simulated point while the trip is open. Closing the trip, or the driver going offline, clears the simulated point. Production keeps the switch off. The control is not a hidden bypass.

A phone browser stops GPS when the page is backgrounded. The driver heartbeat republishes the latest point every 30 seconds. A point stays fresh for 90 seconds, so a parked driver can still be booked, marked arrived, and started. Outside pilot mode, a driver point older than 2 minutes expires. While pilot mode is on, that expiry is 30 minutes so a one-phone test can switch browsers. Turn pilot mode off after the test. The longer window is not a production setting.

Turn pilot mode off from the same Pilot settings panel after the test.

## Hosted Supabase and a separate web app

1. Create a Supabase project. Apply `supabase/migrations` in filename order with `supabase db push` or the SQL editor.
2. Create the first operator admin. In the SQL editor, with the service role, set the staff claim on the account that will approve drivers:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"operator_role":"operator_admin"}'::jsonb
where email = 'admin@example.com';
```

That person signs in on the operator dashboard and enrolls an authenticator. Approval writes require `aal2`. There is no bypass code.

3. The driver applies in the rider app, which creates a `pending_driver` approval. The admin approves that row in `driver_approvals`. Approval sets `app_role` to `driver`. The driver then saves a car, including seats, and publishes rates. A driver with no stored seat count is left off the live fare list.

4. Deploy the Edge Functions:

```bash
node scripts/bundle-rides-function.mjs
supabase functions deploy rides
supabase functions deploy payments
```

5. Set function secrets. Do not put these in the web app:

```bash
supabase secrets set PAYMENTS_SERVER_TOKEN=... ROUTING_PROVIDER=valhalla VALHALLA_URL=https://valhalla.example
```

Use `ROUTING_PROVIDER=osrm` and `OSRM_URL` when that is the configured provider. Add `STRIPE_SECRET_KEY=sk_test_...` and `STRIPE_WEBHOOK_SECRET` only for Stripe test mode. Live Stripe keys are refused.

A free pilot can run without a self-hosted router in either of two labeled ways. Approximate pilot routing stays the straight-line fallback: turn on pilot mode, then approximate pilot routing, and set `VITE_APPROXIMATE_PILOT_ROUTING=true`. The fare screen says the times and fares are straight-line estimates. The other labeled path is `VITE_PUBLIC_OSM=true`, with the rides function pointed at the public FOSSGIS Valhalla (`VALHALLA_URL=https://valhalla1.openstreetmap.de`) and the web app using public Photon. That opt-in uses a real road route for the fare and the drawn line. FOSSGIS limits commercial use and request volume, and a live quote can use several routing calls, so a production operator self-hosts. Leave both opt-ins off when a real Valhalla or OSRM URL is available. A missing routing URL still fails the quote when neither opt-in is on.

6. Build the web app with the hosted URL and anon key, demo off, and the public routing URL:

```bash
VITE_DEMO=false
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_VALHALLA_URL=https://valhalla.example
VITE_PHOTON_URL=https://photon.example
```

Deploy that static build to a pilot origin, for example `https://pilot.example.com`. Do not replace the public preview host. Add the pilot origin to the Supabase Auth site URL and redirect allow list. The GitHub Pages preview stays on `VITE_DEMO=true`.

7. Have the approved driver go online with location allowed.
8. Leave `pilot_mode` off unless this is a labeled test. Leave `ledger_only_settlement` off when Stripe test mode is configured. Turn ledger-only on from Pilot settings only for a pilot that has no Stripe keys. Turning one switch on does not turn another off.

## Stored quote fields

Live quotes use stored seats, ratings, pet acceptance, stop acceptance, rider-rating minimum, and the new-rider toggle. The driver desk saves those filters on `driver_profiles`. The rates screen saves the seat count on `vehicles`. A missing seat count leaves that driver off the list. A driver cannot write `rating_milli` or `review_count`. Those stay at the stored values until a later review writer updates them. The current rating screen does not write them yet, so a new driver stays new. Operator background-check and inspection results are not stored yet, so the fare list shows those checks as not on file. Rider ratings are not stored yet, so a live quote treats the rider as new and applies each driver's new-rider toggle.

Uploaded match photos live in the private `match-photos` bucket under `{driver_user_id}/...`. The matched rider receives a signed URL that expires in 2 minutes. A missing or foreign path shows a placeholder. The pilot app does not yet include the photo upload form.

## Card collection

The rider payment screen still stores a card label. Charging a saved Stripe test card needs a PaymentMethod id on settle. That Elements setup is not in this pilot path. A ledger-only pilot does not charge a card. Document any later Elements work before taking a real test charge.

## Demo preview

`VITE_DEMO=true`, or a missing Supabase URL or anon key, keeps the in-memory ride stand-in. The GitHub Pages preview uses that path for rides and payments. It sets `VITE_PUBLIC_OSM=true`, so address search and the drawn route use the public OpenStreetMap services named in [Maps](MAPS.md). Demo drivers cover the sample San Diego area, including downtown and San Carlos, so a rider using a real San Diego location still sees fares.
