# Self-hosting

An operator runs their own service. Sign-in is Supabase Auth. Email and Google are the defaults. Google uses an OAuth client that operator owns. Phone SMS sign-in needs a paid SMS provider. It is not a default.

The database and auth go through the interfaces in [Backend](../BACKEND.md): `AuthService`, `DataRepositories`, and `RideService`, with `PaymentProvider`, `Geocoder`, and `Router`. Supabase is the default implementation for accounts. Its client code stays in `apps/web/src/backend/supabase`. Replacing Supabase means a new implementation of those interfaces, not a change to the screens. Local setup, env vars, Google OAuth, and the migrations are in that note.

Map tiles, routing, and address search are a separate choice. The defaults are OpenFreeMap, a self-hosted Valhalla, and a self-hosted Photon. OSRM, Pelias, and a style URL (`protomaps`, `maptiler`, `stadia`, or `style-url`) are the other registered adapters. Keys stay in the environment. A server-side key goes through `supabase/functions/maps-proxy`. See [Maps](../MAPS.md).

The database, auth, and storage are Supabase. The software an operator runs themselves has no license fee. Hosted Supabase is a separate bill. On the [pricing page](https://supabase.com/pricing), checked 2026-12-08, the hosted free plan includes a 500 MB database per project, and a free project can be paused after a week of inactivity. Hosted Pro starts at $25 a month. Those are hosted prices, not a claim that a hosted plan is free. The pausing note is also in the [free-project pausing guide](https://supabase.com/docs/guides/platform/free-project-pausing).

A scheduled ride reminder is a database job. On Supabase that job can be pg_cron. Another Postgres can use the same kind of scheduled job. The job sends a web push and then deletes the saved trip. It does not add a fare line. See [Rider flow](RIDER_FLOW.md).

The operator dashboard shows aggregates on most pages. The coverage page shows current online positions and does not keep a location trail. See [Operator signals](OPERATOR_SIGNALS.md).

Each operator white-labels the app, wraps it with Capacitor, and publishes their own store apps. The web app stays the primary client. One Capacitor wrapper produces both the Android and iOS apps from that same local build. The project does not publish one global app. In the phone apps, driver background location runs only while the driver is online. Where a build cannot read a background position, the route estimate fills the miles and minutes. See [Mobile apps](../MOBILE.md).

`npm run setup` is the first-run wizard. It writes public settings, including map, routing, and address-search ids, into `operator.config.ts`. Secrets, including map API keys, go in the gitignored `.env`. It then publishes with the script below. See [Setup wizard](../SETUP_WIZARD.md). A one-command Docker Compose deploy is still a roadmap goal. See [Roadmap](../ROADMAP.md).

## Two static sites

The rider and driver app and the operator dashboard are built separately. The dashboard code stays in `apps/operator`. It is not imported by `apps/web`.

`apps/web/operator.config.ts` sets where the dashboard is published:

- `ops.placement: 'subdomain'` is the default. The rider app is `https://<domain>`. The dashboard is `https://ops.<domain>`, from `ops.subdomain`.
- `ops.placement: 'path'` publishes the dashboard at `https://<domain>/ops/` on the same site. Change `ops.path` to use a different path.

One script builds both apps and can publish them:

```bash
node --experimental-strip-types scripts/deploy-static.ts
STATIC_HOST=cloudflare node --experimental-strip-types scripts/deploy-static.ts
STATIC_HOST=netlify node --experimental-strip-types scripts/deploy-static.ts
STATIC_HOST=github-pages node --experimental-strip-types scripts/deploy-static.ts
```

With no `STATIC_HOST`, the script writes `deploy/out` and stops. The host is free-tier static hosting. Supabase, a custom domain, and any later paid seat are separate.

Cloudflare Pages uses two projects when placement is subdomain: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and optional `CLOUDFLARE_RIDER_PROJECT` and `CLOUDFLARE_OPS_PROJECT`. Path placement uploads one project. Attach `domain` to the rider project and `ops.domain` to the ops project in the Cloudflare dashboard.

Netlify uses `NETLIFY_AUTH_TOKEN`, `NETLIFY_RIDER_SITE_ID`, and, for a subdomain, `NETLIFY_OPS_SITE_ID`. Path placement uploads the one rider site. The script writes a `_redirects` file so `/ops` is served by the operator app and other paths fall back to the rider app.

GitHub Pages serves one site per repository. Path placement fits that: the script writes one directory, and Pages must build with GitHub Actions. Do not choose "Deploy from a branch." Subdomain placement needs a second repository. Set `OPS_PAGES_REPO` to that repository and publish `deploy/out/ops` from it, or switch `ops.placement` to `path`. This repository's public preview is a separate case. It keeps the demo dashboard at `/operator/` on the one Pages site, with a fake authenticator step, so the preview does not move to `/ops`.

Staff sign in with the same Supabase project as riders. Set `auth.supabaseUrl` and `auth.supabaseAnonKey` in `operator.config.ts`. The anon key is public. The service-role key stays out of that file. An admin sets `app_metadata.operator_role` to `operator_admin` or `operator_support` with the service role. The first sign-in enrolls a TOTP authenticator. Policies in `supabase/migrations/20261208180000_operator_access.sql` require that claim and `aal2`. A lost authenticator is reset by an admin in the Supabase dashboard. There is no bypass code.

## Optional Cloudflare Access gate

Cloudflare Access can sit in front of the ops hostname. It is optional. It does not replace the Supabase role claim or the authenticator requirement. Leave the rider app off this gate so riders and drivers can open it.

On the [Zero Trust plans page](https://www.cloudflare.com/plans/zero-trust-services/), checked 2026-12-08, the Free plan is $0 and is described for teams under 50 users. Access, the Zero Trust network access product, is included on that plan. A person consumes a seat when they authenticate to an Access application. Past 50 users, the published Pay-as-you-go price on that page is $7 per user per month.

To add the gate:

1. Put the ops hostname on Cloudflare and proxy it.
2. In Zero Trust, create a self-hosted Access application for that hostname only.
3. Allow the staff email addresses. Everyone else stops at Cloudflare, before the operator app loads.
4. Keep Supabase MFA enrolled. Access is a second door, not the role check.

The rider hostname stays a normal public site.

## See also

- [Driver records](DRIVER_DATA.md) — the records sign-in attaches to
- [Payments](PAYMENTS.md) — the payment operations
- [Routing](ROUTING.md) — the map and geocoder the operator runs
- [Open questions](../OPEN_QUESTIONS.md) — question 7
- [Decisions](../DECISIONS.md)
