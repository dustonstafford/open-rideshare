# Routing

Routes, distances, and the times a rider sees come from an OpenStreetMap routing engine that an operator runs. The driver navigates in Google Maps, Waze, or Apple Maps, opened with a deep link. When a time estimate takes traffic into account, the speeds should come from this service's own drivers.

Valhalla is the engine to design against. It is maintained, its license is MIT, and it already has a place for historical speeds and live speeds once this service has them. OSRM and GraphHopper are fit alternatives for an operator who wants one of those instead. The app's tech stack is still an [open question](../OPEN_QUESTIONS.md). This note does not choose it.

The pages below were read on 2026-12-07. Allowances and licenses change. Read the linked page before relying on a figure.

## OpenStreetMap

The road network is [OpenStreetMap](https://www.openstreetmap.org/copyright), under the Open Database License. You can copy, distribute, and adapt the data if you credit OpenStreetMap and its contributors. If you alter the data or build on it, you distribute the result only under the same license. A map or a route shown to a rider needs the attribution notice. [OSRM's quick start](https://github.com/Project-OSRM/osrm-backend/blob/v26.11.0/README.md) downloads a regional extract from [Geofabrik](https://download.geofabrik.de/).

OpenStreetMap stores a posted speed (`maxspeed`) and a road class. It does not store live traffic. The OpenStreetMap Foundation [does not offer](https://www.openstreetmap.org/copyright) a free map-tile API for other people's apps. Routing in production is a copy of the data on the operator's own machine.

The public demo servers are for trying the software. [OSRM's demo](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) is limited to reasonable non-commercial use, asks for no more than one request per second, and promises nothing about uptime. [Valhalla's demo](https://github.com/valhalla/valhalla/blob/3.9.3/README.md), hosted by FOSSGIS at [valhalla.openstreetmap.de](https://valhalla.openstreetmap.de), follows the same kind of fair-use policy and asks apps that ship to end users to identify themselves. A local service runs its own engine.

## Engines

All three projects below were active when this note was written. None of them ships a worldwide live-traffic feed. Each can route on OpenStreetMap speeds today, and each can accept speeds from somewhere else.

**OSRM** ([osrm-backend](https://github.com/Project-OSRM/osrm-backend)) is a C++ engine under the [BSD 2-Clause license](https://github.com/Project-OSRM/osrm-backend/blob/master/LICENSE.TXT). Release [v26.11.0](https://github.com/Project-OSRM/osrm-backend/releases/tag/v26.11.0) was published on 2026-11-01, and master had commits through at least 2026-11-29. The HTTP API returns a duration in seconds. That duration is whatever speed is loaded. Current [tool docs](https://github.com/Project-OSRM/osrm-backend/blob/v26.11.0/docs/tools.md) describe `osrm-customize` applying a CSV of speeds to a Multi-Level Dijkstra graph, and `osrm-datastore --only-metric` reloading those weights while the server stays up. The project [wiki](https://github.com/Project-OSRM/osrm-backend/wiki/Traffic) still introduces traffic updates as experimental support added in 4.9.0 and still documents the older contraction-hierarchy loop. Use the versioned tool docs for the current mechanism. The speeds themselves have to come from outside OSRM.

**Valhalla** ([valhalla](https://github.com/valhalla/valhalla)) is a C++ engine. The [COPYING](https://github.com/valhalla/valhalla/blob/3.9.3/COPYING) file is the MIT license. Release [3.9.3](https://github.com/valhalla/valhalla/releases/tag/3.9.3) was published on 2026-11-17, with commits on master through at least 2026-11-29. Its [speed document](https://github.com/valhalla/valhalla/blob/3.9.3/docs/docs/concepts/speeds.md) resolves an edge in this order: live traffic from a `traffic.tar` overlay, then predicted speeds for the week in five-minute buckets, then a daytime speed, then a nighttime speed, then the base speed from the OpenStreetMap import. The base speed is the `maxspeed` tag when it is present, otherwise a default for the kind of road. [Historical traffic](https://github.com/valhalla/valhalla/blob/3.9.3/docs/docs/concepts/historical-traffic.md) is a CSV the operator loads with `valhalla_add_predicted_traffic`. Live speeds are an external file in the format described by `valhalla/baldr/traffictile.h`. Valhalla does not download either file for you. The project also points at [OpenStreetMapSpeeds](https://github.com/OpenStreetMapSpeeds/), a default-speed table whose current JSON is from early 2022. That table improves the guess for a road with no posted speed. It is not live traffic.

**GraphHopper** ([graphhopper](https://github.com/graphhopper/graphhopper)) is a Java engine under the [Apache License 2.0](https://github.com/graphhopper/graphhopper/blob/11.1/README.md). Release [11.1](https://github.com/graphhopper/graphhopper/releases/tag/11.1) was published on 2026-09-29, and master had commits through at least 2026-12-04. The open-source engine routes on OpenStreetMap. Its readme says hybrid mode can change properties per request, including integrating traffic data the operator supplies. GraphHopper GmbH's hosted traffic product is separate: a [TomTom add-on](https://www.graphhopper.com/faq/do-you-also-provide-traffic-data/) for historic traffic and, since 2026, road closures and real-time traffic. The FAQ says to contact them. No public free allowance for that add-on was found. The public map at graphhopper.com is described as a free private planning demo, not as the API for a service someone else operates.

## Commercial traffic feeds

A free tier exists at TomTom, HERE, and Mapbox. Each one was checked against a zero budget and against a project anyone can deploy. Where the allowance is published, it is a monthly cap on one account, and storing the result is restricted. Past the cap, the operator stops getting answers or starts paying. A rideshare quote is one request per driver the rider might book.

### TomTom

The [pricing page](https://docs.tomtom.com/pricing) offers a free monthly allowance with no credit card. The figures it labels as free include:

- Routing API, described there as routes with traffic: 20,000 requests a month
- Matrix Routing API: 2,500 requests a month
- Traffic Incidents API: 2,500 requests a month
- Traffic Flow segment data: 20,000 requests a month

Traffic Stats and the intermediate bulk traffic download are listed as contact-sales. The page does not label a free allowance for them. Clause 8.5 of the [terms](https://docs.tomtom.com/legal/terms-and-conditions) says unused free limits do not carry forward and expire at the end of each month. The clause calls them daily limits. The pricing page states the allowances as monthly. On the free plan, requests past the allowance are blocked until it renews ([freemium FAQ](https://docs.tomtom.com/platform/documentation/my-tomtom/freemium-and-pay-as-you-grow-faqs)). Past the limit, the API returns 429 ([platform FAQ](https://docs.tomtom.com/platform/documentation/status-and-support/faqs)). That FAQ says default queries-per-second limits range from 5 to 50.

The license is a poor fit even inside the cap. Clause 2.2 of the terms grants a royalty-free license for Evaluation Use only, and Evaluation Use is defined as internal evaluation and testing. The platform FAQ says commercial applications are allowed on the free evaluation and points at those same terms. The two statements disagree. Clause 23.1 lets TomTom end evaluation access at any time without notice. One evaluation plan is allowed per account.

Caching is limited to the max-age in the cache-control header, and a cache must not be used to serve one result to many users (clause 11.4). Clause 11.6.1 forbids building a derivative or competing database from the results. The standard grant also excludes Navigation Functionality unless TomTom agrees in writing (clause 2.1). That term means turn-by-turn guidance from the user's current location. Attribution is required: leave a generated TomTom notice in place, and otherwise use the TomTom Copyright API (clause 17.3).

### HERE

HERE [retired the Limited Plan](https://www.here.com/developer/blog/august-2025-platform-release-notes) on 2025-08-31. New accounts use the [Base Plan](https://www.here.com/developer/blog/april-2025-platform-release-notes), which asks for a payment method at signup and includes free monthly transaction thresholds. The [pricing page](https://www.here.com/get-started/pricing) did not show those per-service counts in the text retrieved on 2026-12-07, so this note states no HERE free-tier number.

The [platform terms](https://assets.here.com/x7rx8ayph7ee/4zbYtdcDHM69wHXnSEWEcn/b650026a1c2528b35e102985c9192f26/HERE_PLATFORM_TERMS_11.14.2026.pdf) (v3.0, dated 2026-11-14) allow an app to layer other content with HERE results, and to combine other content with HERE results to produce a location response such as a route, if both sides are attributed. Results may be cached for the period in the HTTP cache headers. With no header, the limit is 30 days, except 24 hours for positioning results and no caching for satellite imagery. Keeping them longer is allowed only for audit and legal retention during the subscription.

The [Base Plan restrictions](https://www.here.com/get-started/pricing/base-plan-restrictions) exclude Asset Management. HERE defines that as locating, tracking, or displaying an asset on a map, or calculating a route for an asset, or deriving analytics from one. An asset includes the person using the application and a vehicle. A rideshare that tracks drivers and quotes their routes sits close to that exclusion. An operator who wants HERE should ask HERE whether the Base Plan covers it. This note does not assume that it does.

### Mapbox

The [Directions API pricing](https://www.mapbox.com/pricing) is 100,000 requests a month free, then $2.00 per 1,000 through 500,000, $1.60 per 1,000 through 1,000,000, and $1.20 per 1,000 through 5,000,000. The [`driving-traffic` profile](https://docs.mapbox.com/api/navigation/directions) uses current and historic traffic where Mapbox has it, and falls back to the ordinary driving profile where it does not. A request allows up to 25 coordinates, counts as one request however many stops it has, and is limited to 300 requests a minute.

The [Product Terms dated 2026-10-20](https://cdn.prod.website-files.com/609ed46055e27a02ffc0749b/6ad79764a359d21b46049ea4_Mapbox%20Product%20Terms%20(October%2020%2C%202026).pdf) say a customer shall not export, download, cache, or store results from any request to a Navigation API (clause 2.10.1). Mapbox documents and prices the Directions API as a navigation API. The default restrictions (clause 1.9) also limit queries to human actions and bar bulk or automated queries, and they bar caching results except where the terms expressly allow. Mapbox Traffic Data as a standalone dataset is for internal evaluation unless the customer has an order, and Mapbox may end that evaluation license without notice (clause 2.12.2).

A server that saved one Mapbox duration and showed it to many riders would be storing a navigation result. Several other Mapbox products must be shown on a Mapbox map. The Directions clauses read for this note do not say that in those words. They also do not grant a clear right to draw the returned route on an OpenStreetMap map and keep it. The safe reading for this project is to leave the response unused.

### Google, as an API

The Google **Maps URLs** used for deep links are not this API. The Directions API and the Routes API are. Their [service-specific terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) allow the content without a Google map on screen, and forbid using it together with a non-Google map. Latitude and longitude from those APIs may be cached for 30 consecutive days and then must be deleted. An OpenStreetMap base map plus a Google route or a Google arrival time is the combination those terms forbid.

## Public data sets

No free feed found in this pass covers live speeds on ordinary streets worldwide.

[movement.uber.com](https://movement.uber.com/) redirects to an Uber address named for decommissioning Uber Movement. The page body was not readable on 2026-12-07 (the request was refused). Uber Movement is not a source to plan on.

[Caltrans PeMS](https://pems.dot.ca.gov/) publishes 5-minute freeway speeds and flows for California districts. The site's own conditions of use say that information on the site is in the public domain unless marked otherwise. The full PeMS application asks for a free account. The download page, read during an upgrade, said it does not replace that application. The data is freeway detectors. It is not the street in front of a rider's house, and it is not a feed for any other state.

[Fintraffic Digitraffic](https://www.digitraffic.fi/en/road-traffic/) publishes traffic-measurement speeds for Finland. The documented update interval is one minute, and a websocket carries the live values. The [license is CC BY 4.0](https://www.digitraffic.fi/en/terms-of-service/), which allows commercial use if the attribution and the license link stay with the data. It covers Finland.

Cities publish their own sensor feeds. The license is different in each place. An operator who has the rights to one can load it for that region, the same way [regional rules](REGIONAL_RULES.md) are per place. None of those feeds is the default for the project.

## Speeds from this service's drivers

Drivers are already moving through the city with a phone. With their agreement, positions from a trip can be map-matched onto the road graph. OSRM and Valhalla both include map matching, and GraphHopper can snap a trace to the road. The matched points become a speed on a segment. That speed is this service's data. It has no monthly cap and no vendor map to draw it on.

Coverage is thin until many trips have been driven, and it is thickest on the roads the service actually uses. Until a segment has a speed of its own, the estimate uses the OpenStreetMap speed. Valhalla's documented order already does that: live speed if present, otherwise the predicted or base speed.

A raw GPS trail is personal data. The driver agrees before a trail is kept. What the routing engine needs is a speed on a road segment, not a trail that identifies a person. Where those aggregates live in a decentralized network is the same kind of problem as [how decentralized the network should be](../OPEN_QUESTIONS.md). This note does not settle the storage.

## Driver navigation

The app does not give turn-by-turn directions. The driver taps navigate, and the phone opens an app they already use. The link carries the destination. It does not call a routing API, and it does not return an arrival time.

**Google Maps.** The [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) directions link, last updated 2026-12-02:

`https://www.google.com/maps/dir/?api=1&destination=LAT,LNG&travelmode=driving&dir_action=navigate`

`api=1` is required. `dir_action=navigate` asks for turn-by-turn navigation when the origin is the driver's current location, and for a route preview otherwise. Building the link does not use an API key, a Cloud project, or a billing account, and opening it is not a Maps Platform charge. The link returns no data to the caller. Linking with a button does not need separate permission. The same page points at Google's trademark guidelines for icons and logos. The comma in a latitude,longitude pair is encoded as `%2C` in the real URL.

**Waze.** The [deep link](https://developers.google.com/waze/deeplinks), last updated 2026-06-01:

`https://waze.com/ul?ll=LAT,LNG&navigate=yes`

On a phone with Waze installed, the app opens. Otherwise the Waze website opens. The `waze://` scheme is only for the case where the app is known to be installed. Waze asks integrators to include a `utm_source`.

**Apple Maps.** [Unified Maps URLs](https://developer.apple.com/documentation/mapkit/unified-map-urls):

`https://maps.apple.com/directions?destination=LAT,LNG&mode=driving`

The destination can be a coordinate, an address, or a place name. These URLs are the current form on iOS 18.4, macOS 15.4, watchOS 11.4, and later.

The driver chooses which app. The project does not require an account with any of them.

## Estimated ride time

The [rider flow](RIDER_FLOW.md) shows two times.

Pickup time is the engine's duration from the driver to the rider. Dropoff time is that pickup time plus the engine's duration from the rider to the destination. The upfront quote uses these routes. The occupied trip is the route from pickup to dropoff. The pickup empty drive is the route from the driver to the pickup. A return empty drive is the extra distance past where the driver started, toward the nearest edge of the zone, or toward home when heading home is on. See [Pricing](PRICING.md).

With only OpenStreetMap speeds, both times are a free-flow estimate: the posted speed, or a default for the kind of road. When segment speeds from this service's drivers are loaded, or a public feed the operator has the rights to use, the same request is traffic-aware. On Valhalla that is the speed order above. On OSRM it is the speed file last applied with `osrm-customize`.

Best Match balances the fare against this pickup time. A planned rank uses the expected cost after the return hold settles. The price shown is still the upfront total. See [Rider flow](RIDER_FLOW.md).

The navigation app computes its own arrival time and does not send it back. The time on the rider's screen and the time on the driver's navigation screen can differ. The project does not scrape Google, Waze, or Apple to copy their number.

## Geocoding and tiles

Geocoding uses [Photon](https://github.com/komoot/photon). Map display uses [PMTiles](https://github.com/protomaps/PMTiles) from a [Protomaps](https://protomaps.com/) basemap. Both are built from OpenStreetMap, so the [Open Database License](https://www.openstreetmap.org/copyright) applies. A map or a search result shown to a rider credits OpenStreetMap and its contributors. The project does not use a non-commercial tile set.

Load a region, not the planet, unless the operator means to serve the planet. On the Photon download page checked 2026-12-08, the planet database dump for Photon 1.x was 63.5 GB compressed and the planet JSON dump was 27.2 GB. Continent and country extracts are on the same site, under each region: [https://download1.graphhopper.com/public/](https://download1.graphhopper.com/public/). A JSON extract imports with:

`zstd --stdout -d photon-dump-*.jsonl.zst | java -jar photon.jar import -import-file -`

A Protomaps planet basemap is roughly 120 GB, including zoom levels 0 through 15, as stated on the [basemap downloads](https://docs.protomaps.com/basemaps/downloads) page. Cut a region out of a daily build:

`pmtiles extract https://build.protomaps.com/BUILD.pmtiles area.pmtiles --bbox=WEST,SOUTH,EAST,NORTH`

`--maxzoom` keeps a smaller file. Each extra zoom level roughly doubles the size. Copy the extract to the operator's own storage. The basemap is an Open Database License produced work, so the OpenStreetMap credit stays on the map.

Nominatim is GPL. It may run only as a separate process the operator starts. It is not linked into the app. Photon is the geocoder this design uses.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the engine and an optional traffic feed
- [Pricing](PRICING.md) — the quote, and the pickup and return drives
- [Rider flow](RIDER_FLOW.md) — pickup time, dropoff time, and Best Match
- [Decisions](../DECISIONS.md)
- [Open questions](../OPEN_QUESTIONS.md) — the tech stack, and how decentralized storage should be
