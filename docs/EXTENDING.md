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

## Other extension points

These are the boundaries on `main` today. A parallel change is replacing the mocks with a backend. The notes below describe the interfaces that exist now, not that backend.

### Auth

`AuthService` in `apps/web/src/auth/types.ts` is `current`, `signInWithGoogle`, `signInWithEmail`, and `signOut`. `createAuthService` in `apps/web/src/auth/MockAuthService.ts` returns `MockAuthService`, which stores the session in the browser. `operator.auth` holds `supabaseUrl`, `supabaseAnonKey`, and `googleClientId` for the operator's own project. The factory does not switch on those values yet.

### Data

`RideService` in `apps/web/src/data/types.ts` is the rider app's data boundary: settings, search, routing, quotes, booking, the trip, history, and the receipt. Screens call this interface. `createRideService` in `apps/web/src/data/createRideService.ts` returns `MockRideService`. Quote math stays inside the mock so a pricing engine can replace it without changing the screens.

### Maps and geocoding

The booking map is `MapView` in `apps/web/src/components/MapView.tsx`. It uses MapLibre GL. The style URLs are `operator.map.lightStyleUrl` and `operator.map.darkStyleUrl`. The defaults are OpenFreeMap and need no key. Point them at a Protomaps style to self-host.

`Geocoder` in `apps/web/src/data/types.ts` is `search` and `reverse`. `MockGeocoder` searches the sample places. The design uses Photon, with Nominatim only as a separate process. See [Routing](design/ROUTING.md).

### Routing

`Router` in `apps/web/src/data/types.ts` is one method, `route(from, to)`, and it returns the path, the meters, and the minutes. `MockRouter` draws a stand-in path. The design integrates with Valhalla. An operator may run OSRM or GraphHopper instead. See [Routing](design/ROUTING.md).

### Payments

The code on main has no payment-provider interface. `operator.payments.provider` is `'stripe'`, and `operator.payments.stripePublishableKey` is the publishable key. `PaymentScreen` names that provider and does not charge a card. The design calls four operations: charge the rider, transfer the driver's share, pay out to the driver, and refund. Stripe Connect is the intended default. Another provider can implement the same four. See [Payments](design/PAYMENTS.md).

## See also

- [Regional rules](design/REGIONAL_RULES.md)
- [Compliance modules](design/COMPLIANCE_MODULES.md)
- [Operator app](OPERATOR_APP.md)
- [Self-hosting](design/SELF_HOSTING.md)
- [Decisions](DECISIONS.md)
