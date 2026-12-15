# Operator app

The rider and driver shell in `apps/web` is a white-label kit. One operator builds and publishes their own app from this code. The operator dashboard in `apps/operator` is a separate desktop app and is not part of this shell.

## Rebrand

Edit `apps/web/operator.config.ts` and rebuild. The screens read that file. They do not hardcode a name, logo, color, or legal link.

Set:

- `appName`, `shortName`, `description`, `domain`, and `urlScheme`
- `logo` and `icons` (favicon, apple touch, 192, 512, maskable). Replace the files in `apps/web/public/brand/`
- `colors.accent`, `colors.onAccent`, and `colors.splash`
- `map.lightStyleUrl` and `map.darkStyleUrl`
- `support.enabled`, plus email, phone, and help URL. Help stays hidden while support is off
- `legal.termsUrl` and `legal.privacyUrl`. Empty values hide the links
- `service.standbyWindowSeconds`, `service.maxPickupMinutes`, `service.reviewsBeforeRated` (default 5), and `service.tipsEnabled`
- `auth.supabaseUrl`, `auth.supabaseAnonKey`, and `auth.googleClientId` when sign-in should use the operator's own Supabase project and Google client
- `payments.stripePublishableKey` when Stripe is connected. Leave it empty until then. Never put a Stripe secret key or a Supabase service-role key in this file
- `appIds.ios` and `appIds.android` for a native wrap
- `pwa.display`, `pwa.startUrl`, and `pwa.scope`

Do not add driver-age, vehicle-age, vehicle-year, make, or model limits to that file. Driver and vehicle eligibility comes from fixed state presets in `apps/web/src/domain/eligibility.ts`. The California preset requires a driver who is 21 or older with one year of driving history, a 19-point inspection before the first trip and every 12 months or 50,000 miles, and a street-legal personal vehicle with 8 or fewer seats including the driver. Taxis and limousines are excluded. There is no vehicle-age limit. A model year on the vehicle profile is display information and is not a gate.

The default name in that file is a neutral placeholder. Ship a different name and icon before publishing.

Map styles are MapLibre style JSON. The defaults are [OpenFreeMap](https://openfreemap.org) and need no API key. To self-host later, point the two style URLs at a Protomaps style.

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

Preview links can open a state directly, for example `/?screen=dropoff&theme=dark&freeze=1`. `screen` is one of `signin`, `home`, `pickup`, `dropoff`, `standby`, `match`, `booked`, `ontrip`, `sos`, `rating`, `tip`, `history`, `receipt`, `account`, `payment`, `help`, `onboarding`, `pending`, or `driver`.

## Deploy the PWA

Host `dist` on any static HTTPS host, on the operator's domain. Configure the host to serve `index.html` for unknown paths so the app loads on refresh. Use the operator's own accounts. Domain, hosting, and any later store fees are the operator's.

The operator dashboard is a second static app. It is built from `apps/operator` and is not inside the rider bundle. The default address is `https://ops.<domain>`. Set `ops.placement` to `path` in `operator.config.ts` to serve it at `/ops` on the rider domain instead. `scripts/deploy-static.ts` builds both apps and can publish them to Cloudflare Pages, Netlify, or GitHub Pages. An optional Cloudflare Access gate in front of the ops site is described in [Self-hosting](design/SELF_HOSTING.md).

## Optional store wrap

The app stays a PWA. An operator who wants the Apple App Store or Google Play can wrap the same build with Capacitor. No app code change is required. Geolocation, notifications, and incoming links already go through `src/platform`, which uses the browser on the web and Capacitor plugins when those packages are installed.

1. Install the Capacitor CLI and the native plugins the wrapper should use: `@capacitor/geolocation`, `@capacitor/app`, and `@capacitor/local-notifications` (or push notifications).
2. From `apps/web`, run `npx cap add ios` and `npx cap add android`.
3. `npm run build`, then `npx cap sync`.
4. Open the native projects in Xcode and Android Studio.
5. Publish with the operator's own Apple and Google accounts. Those stores' fees belong to the operator.

Riders and approved drivers share this app. A rider applies from Account with Drive with us and waits for approval. Approved drivers open `/drive`, which has its own navigation. Anyone else who opens `/drive` is sent back to the rider home. The operator dashboard is a separate app in `apps/operator`.
