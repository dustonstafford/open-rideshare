# Pilot

This is how to run a live ride between two browser sessions. Demo mode stays available for the public preview. A hosted pilot uses a Supabase project and a separately deployed web app.

This is not legal advice.

## What the live path does

With `VITE_DEMO` off and a Supabase URL plus anon key set:

1. An approved driver goes online and publishes one current point to `driver_presence`.
2. A signed-in rider picks a pickup and a dropoff. The `rides` Edge Function prices nearby online drivers with `packages/engine` and `packages/matching`, using each driver's stored rates and the operator fee. The fare list and Best Match come from that server result.
3. The rider requests a ride. The server locks the driver, creates the trip, and writes a `ride_offers` row. The driver sees the offer through Supabase Realtime, then accepts or declines inside the grace window. Silence keeps a human ride.
4. After the match, the rider reads first name, photo, make, model, vehicle photo, and plate through `rider_trip_driver`. Live points are visible only to the parties on that active trip, and only until pickup for the rider phone.
5. The driver marks arrived at the pickup, either party can start, either party can cancel under the existing cancel rules, and the driver or rider can complete. The final fare is computed on the server from the locked quote.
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
```

The default routing provider in `operator.config.ts` is Valhalla. Set `VITE_OSRM_URL` when that provider is selected. The rides function uses `ROUTING_PROVIDER` and the matching server URL. A missing URL fails the quote with a clear error.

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

`operator_ride_settings.pilot_mode` is off by default. An operator admin at `aal2` can turn it on:

```sql
select public.set_operator_ride_settings(true, false);
```

The function refuses the change unless the caller is an operator admin at `aal2`. A local `psql` session as `postgres` can also update the row for a machine test.

When it is on, the driver desk shows a labeled control: **Pilot: simulate movement along the route**. The `pilot_simulate_driver` function refuses the write when `pilot_mode is not true`. Production keeps the switch off. The control is not a hidden bypass.

Turn it off after the test:

```sql
select public.set_operator_ride_settings(false, false);
```

## Hosted Supabase and a separate web app

1. Create a Supabase project. Apply `supabase/migrations` in filename order with `supabase db push` or the SQL editor.
2. Deploy the Edge Functions:

```bash
node scripts/bundle-rides-function.mjs
supabase functions deploy rides
supabase functions deploy payments
```

3. Set function secrets. Do not put these in the web app:

```bash
supabase secrets set PAYMENTS_SERVER_TOKEN=... ROUTING_PROVIDER=valhalla VALHALLA_URL=https://valhalla.example
```

Use `ROUTING_PROVIDER=osrm` and `OSRM_URL` when that is the configured provider. Add `STRIPE_SECRET_KEY=sk_test_...` and `STRIPE_WEBHOOK_SECRET` only for Stripe test mode. Live Stripe keys are refused.

4. Build the web app with the hosted URL and anon key, demo off, and the public routing URL:

```bash
VITE_DEMO=false
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_VALHALLA_URL=https://valhalla.example
```

Deploy that static build to the rider origin. Set the Supabase Auth site URL and redirect allow list to that origin.

5. Approve at least one driver, publish rates, and have that driver go online with location allowed.
6. Leave `pilot_mode` off unless this is a labeled test. Leave `ledger_only_settlement` off when Stripe test mode is configured. Turn ledger-only on only for a pilot that has no Stripe keys.

## Card collection

The rider payment screen still stores a card label. Charging a saved Stripe test card needs a PaymentMethod id on settle. That Elements setup is not in this pilot path. A ledger-only pilot does not charge a card. Document any later Elements work before taking a real test charge.

## Demo preview

`VITE_DEMO=true`, or a missing Supabase URL or anon key, keeps the in-memory ride stand-in. The GitHub Pages preview uses that path.
