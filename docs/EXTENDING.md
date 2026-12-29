# Extending

The core stays small: matching, pricing, and booking. A contributed place, a sign-in provider, or a routing engine plugs in behind an interface. Add a folder and register it. Leave the core screens alone.

Two regions ship as the working examples. `us-ca` is California. `none` is a place with no contributed rules.

## Add a region

A region is one folder:

```text
apps/web/src/regions/<id>/index.ts
```

The id is lowercase words separated by hyphens, such as `us-ca`. The folder exports one object that matches `RegionModule` in `apps/web/src/regions/types.ts`.

That object declares:

- Eligibility rules for drivers and vehicles, or `null` when the place has none. Null fields inside the rules are not limits. `us-ca` requires a driver who is 21 or older with one year of driving history, a 19-point inspection before the first trip and every 12 months or 50,000 miles, and a street-legal personal vehicle with 8 or fewer seats including the driver. There is no vehicle-age field. No region can add one. Make, model, and door count are never eligibility rules. The become-a-driver Inspection step is shown only when the region defines an inspection rule. `none` hides it.
- Which compliance modules it turns on. The modules are `driverWage` (a Proposition 22 style earnings floor), `insurance`, and `backgroundCheck`. A region turns on the modules its law requires. An empty list means every legal module is off. `us-ca` turns all three on. `none` turns on none. The region does not fill wage floors or insurance amounts. The operator enters those. This app does not ask for them yet. The flags are what those flows will read.
- Rider-facing and driver-facing copy. `us-ca` keeps the California onboarding lines and does not add a line to the fare list. `none` has no eligibility lines. On the fare list and on the driver details, `none` shows whether the operator has a background check on file and whether the vehicle was inspected. That sentence is informational. It does not block a driver. The wording is "Background check on file. Vehicle inspected." and the three other combinations.

Register the folder with one entry in `apps/web/src/regions/registry.ts`:

```ts
import { nyRegion } from './us-ny'

export const regions = [usCaRegion, noneRegion, nyRegion] as const
```

Screens read the registry. They do not import a region folder, and they do not assume California.

The operator chooses the region in `apps/web/operator.config.ts`:

```ts
region: 'us-ca',
```

This repository sets `us-ca`, so the [GitHub Pages demo](https://dustonstafford.github.io/open-rideshare/) behaves as it does today. There is no default. If `region` is missing or is not a registered id, `npm run dev` and `npm run build` stop. The error names the registered ids.

An operator cannot add a driver age, a vehicle age, a model year, a make, a model, or a door count. Those are not fields on the operator config. A region may set an eligibility number only when the law it cites has that number. Vehicle age is the exception: no region can set one, even when a statute names a model year. `us-ca` does not, and the interface has no field for it.

A region is the switch for compliance modules. Selecting `us-ca` turns on driver wage, insurance, and background check. Selecting `none` leaves them off. The platform does not turn a module on from a map. See [Regional rules](design/REGIONAL_RULES.md) and [Compliance modules](design/COMPLIANCE_MODULES.md).

### Checklist for a new region

- Name the place and pick an id such as `us-ny`.
- Add `apps/web/src/regions/<id>/index.ts` and register it in `apps/web/src/regions/registry.ts`.
- Cite every legal source with a title and an `https` link. A region that turns on eligibility rules or a compliance module and cites nothing fails at startup.
- Do not ship a wage, insurance, or fee number you have not checked against the current law. Leave those amounts for the operator.
- Do not add a vehicle-age field. No region can set one, and operators cannot either.
- Do not add operator settings for driver age, vehicle age, vehicle year, make, model, or door count.
- Say which of `driverWage`, `insurance`, and `backgroundCheck` the region turns on.
- Write the driver copy, and any rider copy, in the region folder.
- Add a test for the rules and the copy.
- Leave `none` as the empty region.

## Maps, routing and address search

The operator chooses three provider ids in `apps/web/operator.config.ts`. The setup wizard writes the same strings. Do not rename a registered id.

| Family | Config field | Registered ids | Default |
| --- | --- | --- | --- |
| Map tiles | `maps.tiles` | `openfreemap`, `protomaps`, `maptiler`, `stadia`, `style-url` | `openfreemap` |
| Routing | `maps.routing` | `valhalla`, `osrm` | `valhalla` |
| Address search | `maps.search` | `photon`, `pelias` | `photon` |

The setup wizard writes `maps.tiles`, `maps.routing`, and `maps.search`. Do not rename those fields. `protomaps`, `maptiler`, `stadia`, and `style-url` are one style-URL adapter. The wizard writes the first three. `style-url` is the same adapter when you edit the file by hand. An unknown id fails `npm run dev` and `npm run build`. The error lists the registered ids. There is no silent default.

These ids are not registered. Selecting one fails the build until you add the adapter. The wizard writes `nominatim`, `graphhopper`, `google`, and `mapbox`. The license table also names `google-routes`, `google-geocoding`, `mapbox-directions`, and `mapbox-geocoding`. Google and Mapbox stay community extensions. This repository does not ship those adapters. Stadia routing is not registered. Stadia tiles are.

### The route contract

Every router returns a `RouteLeg` from `apps/web/src/maps/contract.ts`:

- `meters`, integer, half away from zero. Valhalla's length is converted from kilometers, or from miles when the response says so, and rounded once. OSRM's `distance` is already meters.
- `milliMiles`, the engine's thousandths of an international mile: `round(meters * 1_000_000 / 1_609_344)`, half away from zero. One mile is 1,609.344 meters.
- `seconds`, integer, half away from zero.
- `minutes`, those seconds divided by 60, half away from zero. This is the display minute. The fare uses `seconds`. Ninety seconds is two display minutes and one and a half billed minutes.
- `polyline`, longitude then latitude, decoded from a precision-6 polyline, including the start and the end.

`quoteTrip`, `fillMeasuredFare`, and `quoteReturnDrive` in `apps/web/src/maps/trip.ts` take the operator's router. They do not name Valhalla or OSRM. `measureTrack` in `packages/engine` stays free of network calls. A detour passes `routedGaps` from that same router. An on-route gap can pass `plannedSeconds` so the filled time is the planned duration scaled by distance, not the clock.

The in-memory ride stand-in in `quoteMath.ts` still draws sample fares for the GitHub Pages demo. It is not the operator quote.

### Add an adapter

1. Pick a stable id, lowercase words separated by hyphens, such as `nominatim`.
2. Add a folder under `apps/web/src/maps/` and normalize the response into `RouteLeg`, or into `Place` for address search.
3. Register the id in `apps/web/src/maps/registry.ts`.
4. Add a row to `licenseRows` in `apps/web/src/maps/licenses.ts`, with an `https` terms link, whether results may be stored, and which map may show them.
5. Read any key from the environment. A browser-safe URL uses a `VITE_` name. A secret does not, and it is added only in `supabase/functions/maps-proxy`. Never put a key in `operator.config.ts`.
6. Record a fixture response and run it through the parser in `apps/web/src/maps/contract.test.ts`. The pricing test must still show one fixture route producing one fare.
7. Point `createRouter` or `createGeocoder` at the adapter.

### Checklist

- The id is stable and registered. An unknown id fails the build and names the registered ids.
- The adapter returns the shared units. It does not round to minutes before the fare.
- Quote, route fill, and return hold call the router they are given.
- The license row cites the current terms. A forbidden combination warns at build time.
- Keys stay out of git and out of `operator.config.ts`. A server key goes through the proxy stub.
- The GitHub Pages defaults stay `openfreemap`, `valhalla`, and `photon`, with `VITE_DEMO=true` so the preview does not call a private server. The Pages build also sets `VITE_PUBLIC_OSM=true` for the public OpenStreetMap demo services named in [Maps](MAPS.md).
- Do not ship a Google or Mapbox client in this repository. Document the warning and leave the adapter to the community.

Costs, self-host versus a keyed service, and which keys are safe in a browser build are in [Maps, routing and address search](MAPS.md).

## Other extension points

These are the boundaries on `main` today. A parallel change is replacing the mocks with a backend. The notes below describe the interfaces that exist now, not that backend.

### Auth

`AuthService` in `apps/web/src/auth/types.ts` is `current`, `signInWithGoogle`, `signInWithEmail`, and `signOut`. `createAuthService` in `apps/web/src/auth/MockAuthService.ts` returns `MockAuthService`, which stores the session in the browser. `operator.auth` holds `supabaseUrl`, `supabaseAnonKey`, and `googleClientId` for the operator's own project. The factory does not switch on those values yet.

### Data

`RideService` in `apps/web/src/data/types.ts` is the rider app's data boundary: settings, search, routing, quotes, booking, the trip, history, and the receipt. Screens call this interface. `createRideService` in `apps/web/src/data/createRideService.ts` returns `MockRideService`. Quote math stays inside the mock so a pricing engine can replace it without changing the screens.

### Maps, routing, and address search

See [Maps, routing and address search](#maps-routing-and-address-search) above, and the operator guide [Maps](MAPS.md). The booking map is still `MapView`. It reads the provider id, not a style URL in `operator.config.ts`.

### Payments

The code on main has no payment-provider interface. `operator.payments.provider` is `'stripe'`, and `operator.payments.stripePublishableKey` is the publishable key. `PaymentScreen` names that provider and does not charge a card. The design calls four operations: charge the rider, transfer the driver's share, pay out to the driver, and refund. Stripe Connect is the intended default. Another provider can implement the same four. See [Payments](design/PAYMENTS.md).

## See also

- [Regional rules](design/REGIONAL_RULES.md)
- [Compliance modules](design/COMPLIANCE_MODULES.md)
- [Operator app](OPERATOR_APP.md)
- [Self-hosting](design/SELF_HOSTING.md)
- [Decisions](DECISIONS.md)
