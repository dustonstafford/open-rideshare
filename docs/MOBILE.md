# Mobile apps

The web app in `apps/web` stays the primary client. One Capacitor wrapper produces both the Android app and the iOS app from that same build. There is no separate native codebase. Question 6 is decided in the [decisions log](DECISIONS.md#capacitor-apps).

The wrap loads the local bundled web build from `apps/web/dist`. `capacitor.config.ts` does not set a remote `server.url`. Each operator sets `appIds`, `appName`, icons, `urlScheme`, and backend config in `operator.config.ts`, then publishes their own branded store apps.

## Generate and sync

From the repo root:

```bash
bash scripts/setup-native.sh
bash scripts/native-sync.sh
```

`scripts/setup-native.sh` creates the Android project if it is missing, creates the iOS project on macOS, writes the operator brand into those projects, and copies Fastlane files only when they are missing. It does not recreate a committed `android/` or `ios/` tree. It does not upload, and it does not write a keystore.

`scripts/native-sync.sh` runs setup, then `npm run native:sync` in `apps/web`. That command typechecks, builds with `CAPACITOR=true`, and copies `dist` into the native projects. The native build skips the PWA service worker so the wrap does not serve a stale cached shell. On a phone, any leftover service worker is unregistered.

iOS needs a Mac with Xcode. This repository can commit the `ios/` project generated on a Mac. Linux CI builds Android only.

Do not commit a keystore, `google-services.json`, `GoogleService-Info.plist`, an API key, or `.env`.

## Brand

Edit `apps/web/operator.config.ts`:

- `appName` and `shortName`
- `appIds.android` and `appIds.ios`
- `urlScheme` for OAuth and deep links
- files in `apps/web/public/brand/`, including `icon-512.png`
- `auth.supabaseUrl` and `auth.supabaseAnonKey` only. Never a service-role key
- `payments.stripePublishableKey` only. Never a Stripe secret key

Then run `bash scripts/native-sync.sh` again. `scripts/apply-native-brand.mjs` writes the app id, display name, URL scheme, location usage strings, and launcher icons into the native projects. Replace the generated launcher icons with store-ready artwork before you publish.

## Location

`src/platform` uses the browser Geolocation API on the web and `@capacitor/geolocation` in the apps.

Driver background location runs only while the driver is online. The apps use `@capacitor-community/background-geolocation` 1.3.2, MIT license. MIT is compatible with this project's Apache 2.0 license. Android needs `android.useLegacyBridge: true` so updates continue after the WebView is backgrounded, and it shows a foreground-service notice. iOS uses the location background mode. Going offline removes the watcher. The service stores one current point per online driver in `driver_presence`. Each upload overwrites that row. Going offline deletes it. While tracking, the app re-sends the latest point about every 45 seconds so a parked driver does not go stale. Reads ignore a row older than 2 minutes. That table is not a location trail. Existing privacy rules still apply: live sharing from booking until pickup, traces only for the pickup drive and the occupied trip, and deletion of raw traces within 7 days.

The app explains the permission before the system prompt. Continue opens that prompt. If location is denied, the driver stays offline. Preview: `/?screen=driver` or `/?screen=location-permission`.

## Push

Native push stays off until the operator sets:

```ts
push: {
  enabled: true,
  registerUrl: 'https://rides.example.com/push/register',
}
```

The device posts `{ token, platform, action }` to that HTTPS URL, with the signed-in user's access token in `Authorization`. `action` is `register` or `unregister`. The operator's server checks that token, then talks to APNs, FCM, or another provider. Provider keys stay on that server. This repository does not include those keys.

Ride offers and trip updates also appear in the app. If push is off, denied, or fails, that in-app notice is the fallback. Preview: `/?screen=notify-permission`.

## Sign-in, links, and the shell

Supabase Auth on mobile uses PKCE. The native return URL is `{urlScheme}://auth/callback`. Add that URL, and the site origin, to the Supabase redirect allow list. The native app exchanges a code only on that callback path. It ignores implicit access and refresh tokens. The web client leaves the return to `detectSessionInUrl`. The app accepts a deep link or OAuth return only when it matches the operator domain, the custom scheme, a local Capacitor origin, or `auth.redirectAllowlist`. Cleartext `http://localhost` is allowed only in a development build.

The wrap draws under the status bar and respects safe-area insets. The Android back button goes back in history, or minimizes the app at the root.

## Security

The app bundle may contain the Supabase anon key and a Stripe publishable key. It must never contain a service-role key, a Stripe secret key, or a webhook secret. `scripts/check-app-bundle-secrets.mjs` scans a build for those markers. CI runs that scan on the rider app builds and on the debug APK.

## Android

GitHub Actions builds an unsigned debug APK in `.github/workflows/android-apk.yml`. Locally, with a JDK and the Android SDK:

```bash
bash scripts/native-sync.sh
cd apps/web/android
./gradlew assembleDebug
```

The debug APK is `apps/web/android/app/build/outputs/apk/debug/app-debug.apk`. A Play upload needs the operator's keystore. See `.github/workflows/store-release.yml`.

## iOS and the stores

On a Mac:

```bash
bash scripts/setup-native.sh
bash scripts/native-sync.sh
npx cap open ios
```

In Xcode, set the operator's team, confirm the bundle id, and add the Push Notifications capability if push is on. Archive, then upload to App Store Connect. TestFlight is enough for the first review. The listing, privacy answers, and the Apple sign-in rule stay the operator's work. Apple Developer is $99 a year. Google Play Console is $25 once.

`.github/workflows/store-release.yml` is manual. It signs and uploads only after the operator adds their own CI secrets. It does not submit the listing. The first store review is still manual.

## See also

- [Operator app](OPERATOR_APP.md)
- [Self-hosting](design/SELF_HOSTING.md)
- [Routing](design/ROUTING.md)
- [Privacy](design/PRIVACY.md)
- [Backend](BACKEND.md)
