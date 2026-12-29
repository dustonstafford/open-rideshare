# Backend

Phase 1 stores accounts and personal data. With demo mode off and Supabase configured, live quotes and trips go through the `rides` Edge Function. Demo mode keeps the in-memory matching stand-in. Payments now have a ledger, a processor-agnostic provider, and a Stripe Connect adapter locked to test mode. The demo and the tests do not move real money. The public operator profile, fee disclosure, and driver busy lock are in `supabase/migrations/20261228120000_operator_competition.sql`. Anon may read the public directory. A driver may hold only their own busy lock. Quote requests are not stored. Online driver presence is one current point per driver in `supabase/migrations/20261230010000_driver_presence.sql`. The driver writes only their own row. Operators at `aal2` can read current points. Matching reads them through a service-role function. Going offline deletes the row. Reads ignore a row older than 2 minutes. Matching deletes stale rows, and an optional scheduler in [`supabase/examples/driver-presence-scheduler.sql`](../supabase/examples/driver-presence-scheduler.sql) can do the same. That example stays off by default and is not a migration. The table keeps no history.

Supabase is the default database and sign-in. The screens do not call it. They call the interfaces below, and a factory picks the Supabase implementation or the in-memory mock. Another backend replaces the Supabase folder and the factory branch. The screens stay as they are.

This change does not add a region system. Pickup eligibility in `apps/web/src/domain/eligibility.ts` is unchanged.

## Interface boundaries

| Boundary | Interface | What it owns now | Swap point |
| --- | --- | --- | --- |
| Sign-in | `AuthService` | Google OAuth for one operator, email magic link, session restore, role from `app_metadata` | `apps/web/src/auth/createAuthService.ts` |
| Personal data | `DataRepositories` | Profile, saved places, saved rides, receipts, driver profile, vehicle, rates, earnings, the drive application | `apps/web/src/data/createRepositories.ts` |
| Live trips | `RideService` | Demo mode keeps the in-memory stand-in. A configured Supabase project uses `SupabaseRideService`, which calls the `rides` function. History then comes from receipts | `apps/web/src/data/createRideService.ts` |
| Payments | `PaymentProvider` | A saved card label on the client. The ledger, holds, payouts, refunds, and disputes live in `packages/payments` and `supabase/migrations`. Clients cannot write balances or payouts, and they cannot execute the money functions. The `payments` Edge Function is the server path. Stripe webhooks call it without a Supabase JWT, so that function sets `verify_jwt = false` and checks the Stripe signature. Other actions require the server token. Outside demo mode the driver and operator screens read Supabase balances, payouts, and disputes. A fleet has no login identity, so only an operator reads a fleet balance. | `apps/web/src/data/createPorts.ts`, `apps/web/src/backend/supabase/payouts.ts`, and `packages/payments` |
| Geocoding | `Geocoder` | Photon by default, Pelias as the second adapter. An operator URL wins. `VITE_PUBLIC_OSM=true` opts the public demo or a labeled pilot into public Photon. Otherwise a blank URL keeps the in-memory stand-in, except a live backend, which fails search until a URL or the opt-in is set. | `createGeocoder()` in `apps/web/src/maps/create.ts` |
| Routing | `Router` | Valhalla by default, OSRM as the second adapter. An operator URL wins. `VITE_PUBLIC_OSM=true` opts the public demo or a labeled pilot into public Valhalla. A live Supabase backend with no routing URL fails the quote unless approximate pilot routing is on. | `createRouter()` in `apps/web/src/maps/create.ts` |

`AuthService` is `apps/web/src/auth/types.ts`. `DataRepositories` is `apps/web/src/data/repositories.ts`. `PaymentProvider`, `Geocoder`, and `Router` are `apps/web/src/data/ports.ts` and `apps/web/src/data/types.ts`.

The Supabase client is only imported from `apps/web/src/backend/supabase/`. `apps/web/backend-boundary.test.ts` fails if a screen or domain file imports `@supabase/supabase-js`.

`apps/web/src/backend/config.ts` chooses the implementation:

- `VITE_DEMO=true` uses the mocks. The GitHub Pages preview sets this, so that preview stays on fake trips.
- A missing `VITE_SUPABASE_URL` or a missing anon key uses the mocks.
- Otherwise the factories build the Supabase implementations.

Vite env values override `auth.supabaseUrl`, `auth.supabaseAnonKey`, and `auth.googleClientId` in `apps/web/operator.config.ts`. Leave those empty in the repo. The operator dashboard reads the same file for its own staff sign-in. See [Self-hosting](design/SELF_HOSTING.md).

## What the data means

Roles are `rider`, `pending_driver`, and `driver`. The app reads `app_metadata.app_role` on the JWT. It does not read `user_metadata`, and it does not read `profiles.role`. `profiles.role` is a mirror the database maintains. A rider cannot write it.

`apply_to_drive()` moves the signed-in rider to `pending_driver` and opens an approval row. It cannot grant `driver`. Approving the row, which staff do from the operator tables, sets `driver` and seeds an empty vehicle, driver profile, and zero rates. A stale rider token cannot apply twice, and it cannot move a driver back to pending.

A saved ride is a reminder and a demand count. Saving one does not book a trip and does not add a fare. Drivers can see a hotspot when an area has at least 5 distinct riders with a live request, or at least 5 distinct riders with a future saved ride. Five reminders from one person stay hidden. The live-request threshold stays 5, and that count is distinct riders, not request rows. The push that would send the reminder and delete the row is not scheduled in this phase, so the row stays and the app can still show it.

Rates are stored as integer microcents, the unit `packages/engine` uses. One cent is `1_000_000` microcents. Receipt lines and earnings stay integer cents. Publishing a rate checks the engine's non-negative rule. The wage module is off, so that check does not apply a pay floor. The rate assistant on the screen still uses the in-app suggestion, then stores the result through the engine unit.

A driver can set the wheelchair-accessible claim and the folding-wheelchair flag. Folding defaults to yes. The claim defaults to off. `wav_verified` starts false. A driver cannot write it. Changing the claim clears it. An operator admin, signed in with an authenticator (`aal2`), calls `verify_wheelchair_access` to set it. Support cannot.

A rider sees another person only through `rider_trip_driver`, and only for a trip they booked: first name, photo, make, model, color, vehicle photo, and plate. That view has no email and no driver id. Live trip statuses use the same view. Training completion is a flag and a date on `driver_profiles`. There is no certificate. An operator admin at `aal2` records it with `record_driver_training`. A driver cannot. Collecting a registration card is optional. Staff at `aal2` can read receipts and `operator_driver_review` (name, car, plate, wheelchair flags). They cannot read the emergency phone or saved places. `booked_trips` has no client policies. Clients read trip state through the `rides` function and SECURITY DEFINER RPCs.

## Local project

Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and Docker. From the repo root:

```bash
supabase start
```

The CLI reads `supabase/config.toml`. The API is `http://127.0.0.1:54321`. The database is `127.0.0.1:54322`. Studio is `http://127.0.0.1:54323`. Mail is `http://127.0.0.1:54324`.

`supabase start` applies `supabase/migrations` and `supabase/seed.sql`. The seed is fake:

- `rider@example.com` — Alex Rivera, rider, saved place North Park
- `driver@example.com` — Sam, driver, gray 2016 Honda Civic, plate 7ABC123, folding wheelchair on, ramp claim off

Sign-in is the email magic link. Open the message in the same browser. Google is off until you set it up below. `skip_nonce_check` in the local config is for this CLI only.

Copy `apps/web/.env.example` to `apps/web/.env.local`. The example anon key is the local demo key `supabase start` prints. It is public and only matches the local demo JWT secret.

```bash
cd apps/web
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Leave the URL or the anon key blank, or set `VITE_DEMO=true`, and the app stays on the mocks.

Reset the local database after a migration change:

```bash
supabase db reset
supabase test db
```

`supabase test db` runs the pgTAP files in `supabase/tests` against the local database. Those tests create their own users and roll back.

## Hosted project

1. Create a free project at [supabase.com](https://supabase.com). The hosted free plan can pause after a week without traffic. That limit is Supabase's, and it is described in [Self-hosting](design/SELF_HOSTING.md).
2. Apply the SQL in `supabase/migrations`, in filename order. The CLI command against a linked project is `supabase db push`. The SQL editor works too.
3. In the rider app, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the build. The anon key is public. The service-role key stays in the operator's shell or the dashboard. Do not put it in `operator.config.ts`, a Vite env file that gets bundled, or git.
4. Set the same URL and anon key on `auth` in `operator.config.ts` for the staff site, or supply them the way that app already reads them.
5. Auth settings: site URL is the rider origin, for example `https://rides.example.com`. Add that origin to the redirect allow list. For the phone apps, also add `{urlScheme}://auth/callback`, for example `openrideshare://auth/callback`. Email magic links can stay on. Turn on confirmations if you want them. This repo's local config leaves confirmations off so the seed accounts can sign in immediately.
6. Google: create an OAuth client the operator owns. The authorized redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`. Enable the Google provider in the Supabase dashboard and paste the client id and secret there. Set `VITE_GOOGLE_CLIENT_ID` to that client id for the rider build. For local Google, export `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and set `[auth.external.google] enabled = true` in `supabase/config.toml`. Do not commit the secret.
7. A new account becomes a rider. Driver approval is an update of `driver_approvals` by an operator admin at `aal2`, or a service-role update of `raw_app_meta_data.app_role` for a one-off. Staff roles are `app_metadata.operator_role`, separate from `app_role`. See [Self-hosting](design/SELF_HOSTING.md).

Do not commit `.env`, `.env.local`, or `supabase/.temp`.

The `rides` function verifies the signed-in user itself. Gateway JWT verification is off so a hosted publishable key can call it. An unsettled ride can be retried by the server. That retry is optional and off by default. See [`supabase/examples/rides-settlement-scheduler.sql`](../supabase/examples/rides-settlement-scheduler.sql).

The payments `release` and `dispatch` actions can be called on a timer. That scheduler is optional and off by default. Store the function URL and `PAYMENTS_SERVER_TOKEN` in Supabase Vault, then run the example in [`supabase/examples/payments-scheduler.sql`](../supabase/examples/payments-scheduler.sql) by hand. Do not put that example in `supabase/migrations`. A release that omits `now` uses the function clock.

## See also

- [Self-hosting](design/SELF_HOSTING.md) — two sites, staff authenticator, Cloudflare Access
- [Driver records](design/DRIVER_DATA.md) — what sign-in attaches to
- [Payments](design/PAYMENTS.md) — the four payment operations
- [Mobile apps](MOBILE.md) — Capacitor wrap, deep links, and the OAuth return URL
- [Routing](design/ROUTING.md) — Valhalla
- [Maps](MAPS.md) — provider ids, keys, and license warnings
- [Pilot](PILOT.md) — hosted Supabase, a separate web app, and labeled pilot mode
- [Decisions](DECISIONS.md)
