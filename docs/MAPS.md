# Maps, routing and address search

The operator chooses the map, the routing engine, and the address search. The software ships a small set of adapters. A community adapter follows [Extending](EXTENDING.md#maps-routing-and-address-search).

This is not legal advice. Provider terms change. The links below were read on 2026-12-15 unless a sentence names an older edition.

## The choice

Set the ids in `apps/web/operator.config.ts` and rebuild. The setup wizard writes these same strings. Do not rename them.

| What | Field | Ids | Default |
| --- | --- | --- | --- |
| Map tiles | `maps.tiles` | `openfreemap`, `protomaps`, `maptiler`, `stadia`, `style-url` | `openfreemap` |
| Routing | `maps.routing` | `valhalla`, `osrm` | `valhalla` |
| Address search | `maps.search` | `photon`, `pelias` | `photon` |

The setup wizard writes those three fields. An unknown id stops `npm run dev` and `npm run build`. The error lists the registered ids. There is no fallback id.

`protomaps`, `maptiler`, `stadia`, and `style-url` are one adapter. The wizard writes `protomaps`, `maptiler`, or `stadia`. `style-url` is the same adapter for a style the wizard does not name. There is no vendor field. OpenFreeMap and Protomaps are treated as OpenStreetMap. MapTiler and Stadia are not.

The GitHub Pages demo keeps `openfreemap`, `valhalla`, and `photon`. The Pages build sets `VITE_DEMO=true` and `VITE_PUBLIC_OSM=true`, so routing uses FOSSGIS Valhalla and address search uses komoot Photon. The map still loads the public OpenFreeMap styles:

- light: `https://tiles.openfreemap.org/styles/positron`
- dark: `https://tiles.openfreemap.org/styles/dark`

Leave the base URLs blank and leave `VITE_PUBLIC_OSM` off, and you get the in-memory stand-in locally. Set a URL to call your own service. That URL wins even when demo mode or the public-OSM opt-in is on. A live Supabase build with no routing URL fails the quote unless approximate pilot routing is on. A live build with no search URL fails address search unless the public-OSM opt-in is on.

## Public demo and a no-infrastructure pilot

`VITE_PUBLIC_OSM=true` is the explicit opt-in. It is set on the GitHub Pages demo. A labeled pilot with no Valhalla or Photon host may set the same flag. Production operators leave it off.

Checked 2026-12-29:

- FOSSGIS Valhalla, `https://valhalla1.openstreetmap.de`. The [FOSSGIS terms](https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) allow human-initiated use up to about 10 requests per minute across the whole application, require OpenStreetMap attribution, and say commercial use is allowed only when routing is not a substantial part of the offering. Browser calls from this app succeed with CORS, including `X-Client-Id`. The [Valhalla docs](https://valhalla.github.io/valhalla/start/introduction/) ask published apps to send `X-Client-Id`. There is no availability guarantee. A production rideshare operator should self-host.
- komoot Photon, `https://photon.komoot.io`. The [Photon terms](https://photon.komoot.io/) allow project use if it stays fair; extensive use is throttled. CORS is `Access-Control-Allow-Origin: *`. Search is biased to the rider with `lat` and `lon`.

The app caches recent search, reverse, and route answers and spaces public calls. The public demo shows OpenStreetMap attribution and a Fix the map link. Tests mock these services and do not call them. If the router fails, the rider sees an error and can retry. The map does not draw a straight line and call it the route.

A live quote asks the rides function for the trip route and a pickup route for each nearby driver. That can exceed the FOSSGIS average of 10 requests per minute once more than one rider is quoting. Use the public Valhalla only for the demo or a very small labeled pilot. A production operator self-hosts.

## What each adapter does

**openfreemap.** MapLibre styles from [OpenFreeMap](https://openfreemap.org). No key. The [terms](https://openfreemap.org/tos/), dated 2026-11-24 and read 2026-12-15, allow the public service, including commercial use, with no stated view cap. An offline download is at most 3,000 tiles and 50 MB, at most 4 parallel requests, and a User-Agent that names the app. Attribute OpenStreetMap. This app does not bulk-download tiles.

**protomaps, maptiler, stadia, and style-url.** One MapLibre style-URL adapter. Use `protomaps` for a self-hosted [Protomaps](https://protomaps.com/) or PMTiles archive (the style’s sources point at the archive; the PMTiles spec is public domain or CC0, and the reference code is BSD-3-Clause). Use `maptiler` or `stadia` for those keyed styles. Use `style-url` for any other style JSON URL. Put the URLs in `VITE_MAP_LIGHT_STYLE_URL` and `VITE_MAP_DARK_STYLE_URL`. Do not put them in `operator.config.ts`, because a style URL can contain a key.

The wizard stores `MAPTILER_API_KEY` or `STADIA_API_KEY` in the gitignored `.env`. The rider app does not read those names. MapLibre loads the style in the browser, so the style URL has to be in the Vite env. A Mapbox or Google style is not one of these ids.

**valhalla.** Self-hosted [Valhalla](https://github.com/valhalla/valhalla) (MIT). This is the engine the [routing note](design/ROUTING.md) designs against, because it stores speeds by time of day. Set `VITE_VALHALLA_URL` to the origin you host, such as `http://127.0.0.1:8002`. The adapter posts to `/route` with `units=kilometers` and `shape_format=polyline6`. Do not point production at the public demo. The public demo and a labeled pilot may opt in with `VITE_PUBLIC_OSM=true`.

**osrm.** Self-hosted [OSRM](https://github.com/Project-OSRM/osrm-backend) (BSD-2-Clause). It does not store Valhalla’s weekly speed profile. Set `VITE_OSRM_URL`. The adapter calls `/route/v1/driving/…?geometries=polyline6`. Do not point production at the public demo.

**photon.** Self-hosted [Photon](https://github.com/komoot/photon) (Apache-2.0). Set `VITE_PHOTON_URL`. Search is `/api` and reverse is `/reverse`. Search requests send the rider's location as `lat` and `lon` when it is known. The public demo and a labeled pilot may opt in with `VITE_PUBLIC_OSM=true`.

**pelias.** Self-hosted [Pelias](https://github.com/pelias/pelias) (MIT), or a hosted Pelias. Search is `/v1/search` and reverse is `/v1/reverse`. A self-hosted Pelias needs no key: set `VITE_PELIAS_URL`. A hosted key stays on the server. See Keys below.

Not registered, and not called by this build: Nominatim (`nominatim`, GPL, separate process only), GraphHopper (`graphhopper`), Stadia routing (`stadia` as `maps.routing`; Stadia tiles are registered), Google (`google`), and Mapbox (`mapbox`). The wizard can still record those ids. The next `npm run dev` or `npm run build` stops and lists the registered ids. The license table uses `google-routes`, `google-geocoding`, `mapbox-directions`, and `mapbox-geocoding` for the warnings. Those longer ids are not what the wizard writes.

## One route, one fare

Valhalla and OSRM both become a `RouteLeg`: integer meters, milli-miles, seconds, display minutes, and the polyline. The rounding rule is in [Extending](EXTENDING.md#the-route-contract). The quote, the gap fill in `measureTrack`, and the return hold all ask the configured router for that leg. They do not hardcode an engine. Two adapters that normalize the same fixture produce the same fare. Recorded fixtures live next to `apps/web/src/maps/contract.test.ts`.

## Self-host or a keyed service

| Approach | Money | What you take on |
| --- | --- | --- |
| OpenFreeMap public tiles | No key and no tile bill. Donations fund the public instance. | Their availability, their offline-download caps, and OpenStreetMap attribution. |
| Protomaps or PMTiles on your own disk | Your storage and bandwidth. No vendor key. | Cutting a regional extract and hosting the style. A planet basemap is about 120 GB. A city extract is much smaller. See the routing note. |
| MapTiler, Stadia, or another keyed style | Their plan. A publishable key is restricted by referrer or domain. | The key is in the browser, because the style URL is. Use a key that cannot change billing. |
| Valhalla or OSRM on a VPS | The VPS. A large region needs several GB of RAM. There is no price in this doc. | Loading an OpenStreetMap extract, updates, and not using the public demo as production. |
| Photon or Pelias on that same machine, or another | The machine. | The import size. Photon country extracts are smaller than the planet dump. |
| Hosted Pelias (for example Geocode Earth) | Their plan, and a secret key. | The key stays in `maps-proxy`. Follow that host’s terms. This doc does not quote a price. |
| Google or Mapbox | Their plans, and terms that do not fit the default OpenStreetMap map. | Not shipped. A later adapter has to pass the warnings below. |

Driver speeds, GPS gaps, and why Valhalla is the default engine stay in the [routing note](design/ROUTING.md). Those are properties of the service you run, not of the id switch.

## Keys

Never put a key in `operator.config.ts` or in git.

**Safe in the browser build** (`VITE_` names). The bundle can contain them.

- `VITE_VALHALLA_URL`, `VITE_OSRM_URL`, `VITE_PHOTON_URL`, `VITE_PELIAS_URL`: origins of services you host, with no key in the URL.
- `VITE_PUBLIC_OSM`: set to `true` only for the public demo or a labeled pilot that has no self-hosted Valhalla or Photon. An operator URL still wins. Production leaves this off.
- `VITE_MAP_LIGHT_STYLE_URL` and `VITE_MAP_DARK_STYLE_URL`: style JSON. A MapTiler or Stadia URL may include a key only when that vendor documents it as publishable and restricted by referrer. It is still visible to anyone who loads the app.
- `VITE_MAPS_PROXY` and `VITE_MAPS_PROXY_URL`: the address of your own proxy. Not a vendor secret.
- `VITE_SUPABASE_ANON_KEY`: already public. The browser sends it to your proxy so Supabase will accept the call. It is not sent to Valhalla, OSRM, Photon, or Pelias on a direct call.

**Server only.** No `VITE_` prefix. The web app does not read them. Set them with `supabase secrets set`.

- `VALHALLA_URL`, `OSRM_URL`, `PHOTON_URL`, `PELIAS_URL`: used when the browser talks to the proxy instead of the service.
- `PELIAS_API_KEY`: added by the proxy as `api_key`. A hosted Pelias key bills the operator. It must not appear in the bundle.
- A Google or Mapbox secret: do not add it. The proxy refuses those providers.

`apps/web/.env.example` lists the browser names. Copy it to `apps/web/.env.local`. That file is gitignored.

Turn on the proxy with `VITE_MAPS_PROXY=true` and `VITE_MAPS_PROXY_URL` set to the function URL. The stub is `supabase/functions/maps-proxy/index.ts`. Deploy it with `supabase functions deploy maps-proxy`. It forwards `valhalla`, `osrm`, `photon`, and `pelias`, adds the Pelias key on the server, and answers Google and Mapbox with a refusal. Every response is `Cache-Control: no-store`. `edge_runtime` in `supabase/config.toml` stays off until you deploy the function.

Leave the proxy off when the service is yours and has no secret. The browser then calls the base URL directly.

## License warnings

`apps/web/src/maps/licenses.ts` is the compatibility table. The build prints a warning when the selected ids would break a provider’s terms. The shipped defaults are OpenStreetMap data on an OpenStreetMap map, and the build stays quiet.

Checked 2026-12-15:

- [Google Maps Platform Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), section 20.2: do not use Routes API content with a non-Google map. Section 20.3: cache latitude and longitude for at most 30 consecutive days, then delete them. Section 6.2 and 6.3.1 say the same for the Geocoding API. The [general terms](https://cloud.google.com/maps-platform/terms) section 3.2.3(e) forbid using the Google Maps Core Services with a non-Google map.
- [Mapbox Product Terms](https://www.mapbox.com/legal/product-terms), edition dated 2026-10-20, clause 2.10.1, as read for [Routing](design/ROUTING.md) and still the edition linked from that page: do not export, download, cache, or store Navigation API results. [Mapbox pricing](https://www.mapbox.com/pricing), read 2026-12-15: temporary geocoding results cannot be stored. Those terms do not grant a clear right to draw a stored Mapbox route on a non-Mapbox map.
- [OpenFreeMap terms](https://openfreemap.org/tos/), dated 2026-11-24. Offline caps are above.
- OpenStreetMap [copyright and ODbL](https://www.openstreetmap.org/copyright) applies to Photon, Pelias, Valhalla, OSRM, OpenFreeMap, and a Protomaps basemap. Credit OpenStreetMap on a map or a search result a rider sees.

A warning is not a block, except that an unregistered id never builds. Google and Mapbox are unregistered, so the warning runs when someone registers an adapter and selects it. The table already contains the rows.

## See also

- [Extending](EXTENDING.md) — how to add an adapter, the contract, and the checklist
- [Routing](design/ROUTING.md) — speeds, gaps, and the engine comparison
- [Self-hosting](design/SELF_HOSTING.md) — Supabase, and where this proxy sits
- [Backend](BACKEND.md) — `Geocoder` and `Router`
