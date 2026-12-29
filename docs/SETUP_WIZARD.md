# Setup wizard

The first time someone runs this repository, a local wizard walks them from an empty checkout to a launched rider site and operator site. It does not create a shared project account. Supabase, Stripe, hosting, and the app stores stay on the operator's own accounts.

```bash
npm run setup
```

That installs `apps/setup` if needed and opens `http://127.0.0.1:4179/`. The server listens on `127.0.0.1` only. Pass `--no-open` to skip the browser, and `--port 4180` to use another port.

Headless:

```bash
npm run setup -- --cli
npm run setup -- --cli --answers apps/setup/examples/answers.example.json
```

The interactive prompt does not ask for secrets. Put `SETUP_ADMIN_PASSWORD` in the environment when an answers file includes an admin email. An answers file that contains a password, a token, or a secret-looking value is refused.

Run the command again to resume. Each step can be skipped. A failed step stays on that step and shows the error with secrets removed.

## What it writes

| Location | Contents | Git |
| --- | --- | --- |
| `.env` | Access tokens, the service-role key, the database password, the Stripe secret, the admin password, host tokens | Ignored. Mode `0600`. |
| `.setup/state.json` | Which step you are on, project ref, account id, admin email. No passwords and no tokens | Ignored. |
| `.setup/totp.svg` | Authenticator QR until the code is confirmed, then deleted | Ignored. |
| `apps/web/operator.config.ts` | Public brand, region id, map provider ids, sign-in choices, Supabase URL, anon or publishable key, Google client id, `pk_test_` | Tracked. The writer refuses a secret, including a map API key. |
| `apps/web/public/brand/` | A replacement logo, if you upload one | Tracked image, not a key. |

`.env.example` lists the names and is safe to commit. It has no values.

The deploy child process keeps the host token and drops the admin password, the TOTP secret, the service-role key, the database password, the Supabase access token, the Stripe secret, OAuth client secrets, and map API keys so a static build cannot inline them.

## 1. Admin

Save the first operator email and a password of at least 12 characters. The password goes to `.env`. The wizard state keeps the email only.

Rider and driver sign-in can be Google, an email magic link, Apple, or a mix. At least one is required. If Google is on and Apple is off, the page warns that Sign in with Apple is required on iOS when another social login is offered. Email alone does not raise that warning. The web wizard does not block on it. The App Store checklist item stays blocked until Apple is on.

The authenticator is created on the operator's Supabase project after that project is connected. The wizard calls the Auth admin API with the service-role key, sets `app_metadata.operator_role` to `operator_admin`, enrolls TOTP, and checks a six-digit code locally before asking Supabase to verify it. There is no bypass code. If that email already exists, the password is not reset. If a verified authenticator already exists, it is kept. After a successful check, the password and the TOTP secret are removed from `.env`.

A lost authenticator is reset in the Supabase dashboard by someone who already has the service role. The wizard does not add a second recovery path.

## 2. Connect

Each service has its own Connect button. Connect at least one, or skip the step.

**Supabase.** Paste a personal access token from the [account tokens page](https://supabase.com/dashboard/account/tokens), or use an OAuth app you registered yourself. This repository does not ship a shared OAuth client. The token lists organizations. Creating a project sends `organization_slug`, `db_pass`, and a smart region group (`americas`, `emea`, or `apac`) to the Management API. The database password is shown once and stored in `.env`. You can also type an existing project ref. "Run migrations" waits until the project is `ACTIVE_HEALTHY`, writes the URL and the anon or publishable key into `operator.config.ts`, writes the service-role or secret key only to `.env`, and applies each file in `supabase/migrations` in filename order. One click checks readiness once. If the project is still starting, the error says so and the step can be run again.

**Stripe.** Test mode only. The wizard calls `GET /v1/account` with `sk_test_`. It refuses `sk_live_`, `rk_live_`, a publishable key pasted as the secret, and an account whose `livemode` is true. The publishable key must be `pk_test_`. No charge is created, and this step does not add payment code.

**Static host.** Cloudflare Pages, Netlify, or GitHub Pages. A Cloudflare token is checked with the token-verify API, then the account list. If several accounts come back, pick one and submit again. Netlify checks the user and creates the rider site, plus an ops site when placement is a subdomain, so `scripts/deploy-static.ts` has site ids. GitHub Pages can be selected with no token. Publish still goes through `scripts/deploy-static.ts`. The wizard does not reimplement the Cloudflare upload.

**Google.** Creating the OAuth client stays in Google Cloud. The page links the credentials screen and the Supabase Google guide, shows the redirect URI once a project ref exists, and checks that a pasted client id ends in `.apps.googleusercontent.com`. The client secret belongs in the Supabase dashboard, not in `operator.config.ts`.

## 3. Brand and rules

App name, short name, description, domain, colors, an optional logo, a service-area name and note, a timezone, and a region. The phone preview updates as you type. Save writes `operator.config.ts`. Hand edits of that file still work. The writer only replaces the fields it is allowed to change, and it keeps the comments.

The service area is a name, a note, and a timezone. It is not a drawn polygon and it is not a drop-off limit.

The region list is the registry in `apps/web/src/regions`, read through `loadRegionRegistry()`. This repository registers `us-ca` and `none`. `us-ca` turns on driver wage, insurance, and background check. `none` turns on none. The wizard writes the id only. It does not fill wage or insurance amounts, and it does not edit the region folders.

## 4. Maps and routing

The operator chooses three ids:

- Map tiles. The default is OpenFreeMap. The other choices are self-hosted Protomaps, MapTiler, Stadia, and Mapbox.
- Routing. The default is self-hosted Valhalla. The other choices are self-hosted OSRM, self-hosted GraphHopper, Stadia, Mapbox, and Google.
- Address search. The default is Photon. Nominatim is the other OpenStreetMap option. Pelias, Mapbox, and Google are the rest. Nominatim is GPL and runs only as a separate process.

Save writes `maps.tiles`, `maps.routing`, and `maps.search` in `operator.config.ts`. It does not call a map service. The rider app registers a subset of those ids and calls that adapter. Registered tiles are `openfreemap`, `protomaps`, `maptiler`, `stadia`, and `style-url`. Registered routing is `valhalla` and `osrm`. Registered search is `photon` and `pelias`. Mapbox, Google, GraphHopper, Nominatim, and Stadia routing fail the build and the error names the registered ids. `loadMapsRegistry()` in `apps/setup/src/lib/maps.ts` stays the wizard's list. The adapter registry is `apps/web/src/maps/registry.ts`. See [Maps](MAPS.md).

A MapTiler, Stadia, Mapbox, or Google choice asks for that vendor's key. The key is stored in `.env` (`MAPTILER_API_KEY`, `STADIA_API_KEY`, `MAPBOX_ACCESS_TOKEN`, or `GOOGLE_MAPS_API_KEY`). One Mapbox token covers tiles, routing, and search. The field is left blank on a later visit if the key is already in `.env`. The value is not shown again and is not written to `operator.config.ts`.

Google routing or Google search always warns: those results cannot be shown on a non-Google map, and this step has no Google tiles. Mapbox routing or Mapbox search warns unless the tiles are Mapbox too. The warning does not block the save. This is not legal advice. The details are in the [routing note](design/ROUTING.md).

## 5. Launch

Deploy builds both apps and publishes them with `node --experimental-strip-types scripts/deploy-static.ts`. The ops site defaults to `https://ops.<domain>`. Path placement serves it on the rider site. GitHub Pages serves one site per repository, so a subdomain needs `OPS_PAGES_REPO` or path placement. See [Self-hosting](design/SELF_HOSTING.md).

Store upload is not performed. `scripts/setup-native.sh` adds the Capacitor iOS project on macOS and the Android project, applies the operator brand, and copies Fastlane from `apps/setup/templates`. `scripts/native-sync.sh` builds the local web app and copies it into those projects. `.github/workflows/store-release.yml` is `workflow_dispatch` only. After the operator adds their own CI secrets, that workflow builds, signs, and uploads to TestFlight or the Play internal track. It does not submit the listing. The launch page lists the store checklist, including the $99/year Apple Developer Program, the $25 Google Play Console fee, the listing and Data safety forms, the Apple sign-in rule, and the first manual review. A reviewer needs a way in, and an authenticator makes a shared demo login harder. Plan that before you submit. See [Mobile apps](MOBILE.md).

The wizard does not change `appIds.ios` or `appIds.android`.

## Tests

From `apps/setup`:

```bash
npm test
npm run lint
npm run typecheck
```

The tests patch `operator.config.ts` in memory, move step state forward and back, and in a temporary git repo prove that a sentinel secret written to `.env` is absent from every file `git add -A` would track.
