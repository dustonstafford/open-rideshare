# Operator app

The rider and driver shell in `apps/web` is a white-label kit. One operator builds and publishes their own app from this code. The operator dashboard in `apps/operator` is a separate desktop app and is not part of this shell. The Coverage page shows current positions of online human and self-driving cars, demand zones, supply-demand balance, and optional positioning advice. It does not keep a location trail.

## Rebrand

Edit `apps/web/operator.config.ts` and rebuild, or let `npm run setup` write the same fields. Hand edits still work. The screens read that file. They do not hardcode a name, logo, color, or legal link. The wizard steps are in [Setup wizard](SETUP_WIZARD.md).

Set:

- `appName`, `shortName`, `description`, `domain`, and `urlScheme`
- `logo` and `icons` (favicon, apple touch, 192, 512, maskable). Replace the files in `apps/web/public/brand/`
- `colors.accent`, `colors.onAccent`, and `colors.splash`
- `maps.tiles`, `maps.routing`, and `maps.search`. Defaults are `openfreemap`, `valhalla`, and `photon`. The wizard writes those ids. See [Maps](MAPS.md)
- `support.enabled`, plus email, phone, and help URL. Help stays hidden while support is off
- `legal.termsUrl` and `legal.privacyUrl`. Empty values hide the links
- `service.standbyWindowSeconds`, `service.maxPickupMinutes`, `service.reviewsBeforeRated` (default 5), and `service.tipsEnabled`
- `auth.supabaseUrl`, `auth.supabaseAnonKey`, and `auth.googleClientId` when sign-in should use the operator's own Supabase project and Google client
- `auth.providers.google`, `auth.providers.emailMagicLink`, and `auth.providers.apple` for rider and driver sign-in. Sign in with Apple is required on iOS when another social login is offered
- `auth.redirectAllowlist` for extra OAuth and magic-link return URLs. The site origin, the custom URL scheme, and local Capacitor origins are already allowed
- `push.enabled` and `push.registerUrl` for native push. Leave push off until the operator hosts an HTTPS register endpoint. Provider keys stay on that server
- `region` (a registered id such as `us-ca` or `none`) and `serviceArea` (a name, a note, and a timezone, not a drawn polygon)
- `payments.stripePublishableKey` when Stripe is connected. Leave it empty until then. A test key starts with `pk_test_`. Never put a Stripe secret key or a Supabase service-role key in this file
- `appIds.ios` and `appIds.android` for a native wrap
- `pwa.display`, `pwa.startUrl`, and `pwa.scope`

Set `region` to a registered region id. This repository uses `us-ca` so the GitHub Pages demo keeps today's California behavior. `us-ca` turns on driver wage, insurance, and background check. `none` has no eligibility rules and turns every legal module off. Do not add driver-age, vehicle-age, vehicle-year, make, or model limits to that file. No region can set a vehicle-age limit either. See [Extending](EXTENDING.md).

The default name in that file is a neutral placeholder. Ship a different name and icon before publishing.

Map tiles, routing, and address search are the ids in `maps`. The defaults are [OpenFreeMap](https://openfreemap.org), Valhalla, and Photon, and they need no API key. Protomaps, MapTiler, Stadia, and `style-url` share one style-URL adapter. Those URLs stay in the environment. See [Maps](MAPS.md).

`apps/web/capacitor.config.ts` reads the same file for the app id and name.

## Run

```bash
cd apps/web
npm install
npm run dev
npm test
npm run lint
npm run build
```

`npm run build` writes a static site to `apps/web/dist`, including the web app manifest and a service worker. The service worker precaches the shell and does not cache map tiles.

Preview links can open a state directly, for example `/?screen=dropoff&theme=dark&freeze=1`. `screen` is one of `signin`, `home`, `pickup`, `dropoff`, `standby`, `match`, `booked`, `ontrip`, `sos`, `rating`, `tip`, `history`, `receipt`, `account`, `payment`, `help`, `onboarding`, `pending`, `driver`, `location-permission`, or `notify-permission`.

## Deploy the PWA

Host `dist` on any static HTTPS host, on the operator's domain. Configure the host to serve `index.html` for unknown paths so the app loads on refresh. Use the operator's own accounts. Domain, hosting, and any later store fees are the operator's.

The operator dashboard is a second static app. It is built from `apps/operator` and is not inside the rider bundle. The default address is `https://ops.<domain>`. Set `ops.placement` to `path` in `operator.config.ts` to serve it at `/ops` on the rider domain instead. `scripts/deploy-static.ts` builds both apps and can publish them to Cloudflare Pages, Netlify, or GitHub Pages. An optional Cloudflare Access gate in front of the ops site is described in [Self-hosting](design/SELF_HOSTING.md).

## Store wrap

The web app stays the primary client. One Capacitor wrapper produces both the Android and iOS apps from the same build. There is no separate native codebase. The wrap bundles the local `dist` folder. It does not load a remote server URL by default.

```bash
bash scripts/setup-native.sh
bash scripts/native-sync.sh
```

`setup-native.sh` adds the Android project, adds the iOS project on macOS, applies the operator app id, display name, URL scheme, and icons, and copies Fastlane from `apps/setup/templates`. `native-sync.sh` runs `npm run native:sync` in `apps/web`, which builds with `CAPACITOR=true` and copies that local build into the native projects. Change `operator.config.ts`, then run those commands again.

Geolocation, notifications, and incoming links go through `src/platform`. The browser uses web APIs. The phone apps use native location, push, and deep links. Driver background location runs only while the driver is online. Details, iOS build steps, and store publishing are in [Mobile apps](MOBILE.md).

Publish with the operator's own Apple and Google accounts. Apple Developer is $99 a year. Google Play Console is $25 once. Those fees belong to the operator. `.github/workflows/store-release.yml` builds, signs, and uploads only after those credentials are added as CI secrets, and only when someone starts the workflow by hand. The first store review is still manual. `.github/workflows/android-apk.yml` builds an unsigned debug APK on pull requests.

Riders and approved drivers share this app. A rider applies from Account with Drive with us and waits for approval. Approved drivers open `/drive`, which has its own navigation. Anyone else who opens `/drive` is sent back to the rider home. The operator dashboard is a separate app in `apps/operator`.
