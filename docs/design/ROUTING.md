# Routing

The operator runs its own routing service on open-source mapping. Time estimates use speeds from this service's drivers. The web app is the primary client, and one Capacitor wrapper produces the Android and iOS apps from that same build. In the phone apps, driver background location runs only while the driver is online. The browser still stops GPS when the page is backgrounded. Turn-by-turn navigation is handed off to Google Maps, Waze, or Apple Maps. This note specifies the earlier choice of an OpenStreetMap engine and of speeds from drivers. See the [decisions log](../DECISIONS.md).

The commercial pages below were read on 2026-12-07. The historical-traffic page, the live-traffic discussion, and the map and geocoder license pages were read on 2026-12-08. Allowances and licenses change. Read the linked page before relying on a figure.

## What the estimates are for

The routing service supplies expected miles and expected minutes.

The quote is that estimate. It covers the occupied trip, the drive from the driver to the pickup, and a return when the trip leaves the driver farther from the zone than they started. See [Pricing](PRICING.md).

The booking timeline uses the same durations: the time until pickup, the pickup clock time, the ride length, and the drop-off clock time. The timeline shows them as estimates. See [Rider flow](RIDER_FLOW.md).

Matching uses those times. Best Match balances the fare against the expected wait. The list can sort by wait or by drop-off. When a driver is finishing another trip, the time until pickup includes the time left on that trip. See [Ride chaining](RIDE_CHAINING.md).

The return hold and the distance to the zone use this service. The booking distance is the route distance to the nearest edge of the zone, or to home when heading home is on. The predicted drive for the extra return is this service's duration. Those are route distances, not straight lines. See [Return hold](RETURN_HOLD.md). Clock-off uses the same kind of predicted drive from the dropoff to the driver's home. See [Driver flow](DRIVER_FLOW.md).

The final fare for the occupied trip and for the drive to the pickup uses measured miles and measured minutes where GPS recorded the drive. A gap with no GPS uses the route-filled distance and the route-filled time below. The quote's expected miles and minutes are not copied onto the receipt in place of a measurement. The quoted total remains the maximum that can be charged. The return charge stays the amount quoted. It is earned by progress from good fixes. It is not rebuilt from miles driven on the way back. See [Return hold](RETURN_HOLD.md).

The navigation app computes its own arrival time and does not send it back. The time on the rider's screen and the time on the driver's navigation screen can differ. The project does not scrape Google, Waze, or Apple to copy their number.

## The service the operator runs

The operator hosts this stack. The pieces are open source.

The road network is an OpenStreetMap extract for the operator's region. The operator loads it. The license and the attribution rule are under OpenStreetMap below.

The routing engine is Valhalla. It was chosen because it stores historical speeds by time of day and day of week, and because live speeds can be updated without rebuilding the graph. The historical profile is a speed for each five-minute slice of the week, loaded with `valhalla_add_predicted_traffic`. The [historical traffic](https://github.com/valhalla/valhalla/blob/3.9.3/docs/docs/concepts/historical-traffic.md) page at release 3.9.3 describes that file. Live speeds sit in a `traffic.tar` overlay. [Valhalla issue 3414](https://github.com/valhalla/valhalla/issues/3414) records the update: the server memory-maps that file, and another process writes new speeds into the same map. The graph is not rebuilt to pick up a change.

OSRM and GraphHopper were considered. OSRM can apply a CSV of speeds with `osrm-customize` and reload them while the server stays up. That CSV is one speed per segment, and each update rebuilds the metric. It is not a stored profile across the week. GraphHopper's open-source engine can take traffic the operator supplies. A [custom model](https://docs.graphhopper.com/guides/custom-model) changes speeds by rules. It does not store a speed for each segment at each time of day. GraphHopper's hosted historical and live traffic is a separate commercial product. The engine notes below have the licenses and the dates.

Map display is [MapLibre GL](https://github.com/maplibre/maplibre-gl-js), under the [BSD 3-Clause license](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt). Tiles are files the operator can host. Protomaps PMTiles is one such file. The PMTiles specification is public domain, or CC0 where that applies, and the reference code is [BSD 3-Clause](https://github.com/protomaps/PMTiles/blob/main/LICENSE). A map shown to a rider still credits OpenStreetMap. The booking map uses this display.

Geocoding uses Photon. It is [Apache 2.0](https://github.com/komoot/photon/blob/master/LICENSE). Nominatim's Python source is GPL-3.0 or later, as its [readme](https://github.com/osm-search/Nominatim) states, so it may run only as a separate process the operator starts. It is not linked into the app. A public demo geocoder is not the production service, for the same reason a public routing demo is not. The sizes and the import commands are under Geocoding and tiles below.

A large region needs a server with several GB of RAM. The routing service may need a cheap VPS rather than a free tier. This note states no RAM figure and no price.

The app is a progressive web app. Its backend is Supabase. Routing does not run inside Supabase, and it does not run in the browser. The operator runs it as its own service. The app asks that service for a route. An example of driver-record fields uses Firebase. That example is not this backend. How the network is run is decided in [question 2](../OPEN_QUESTIONS.md).

## Speeds from drivers

By default, the service map-matches GPS from two periods only: the drive to the pickup, and the trip itself. Online time with no ride is not part of this. That matches the choice not to track online idle time. The return drive is not a traffic trace. Riders' locations are not used for these speeds. Once the rider is picked up, the rider's phone stops sharing its location. From then on, the driver's GPS is the location record for the trip.

Valhalla map-matches the trace onto the road graph. The matched points are aggregated into a speed per road segment, in time-of-day and day-of-week buckets, for Valhalla's historical profiles. Live speeds from drivers who are on a ride now are written into Valhalla's live traffic every 5 minutes.

A segment speed is used only after enough distinct trips contribute. That count is an operator setting. The default is 5. It is not the partial-pay exponent k. The same count applies to a historical bucket and to a live speed. A live speed below that count is not written. The segment keeps its historical speed, or the OpenStreetMap speed when no historical speed is in use. There is no per-driver speed profile. See [Operator settings](../OPERATOR_SETTINGS.md).

Raw traces are aggregated into those speeds and deleted within 7 days at most. A trace that has not been aggregated when 7 days pass is deleted and is not used as a speed. A receipt or a dispute does not keep the raw trace longer. The receipt keeps the miles, the minutes, and the trimmed map below. Drivers are told this in onboarding, before they go online.

An operator may allow probes while a driver is online and idle. That setting is off by default. When it is on, the driver can opt in. The driver's own switch stays off until the driver turns it on. Those probes follow the same deletion, the same trip count, and the same ban on a per-driver profile. The cost engine still does not record idle minutes. See [Operator settings](../OPERATOR_SETTINGS.md).

A route-filled gap, described below, is not a trace. It is left out of this aggregation.

Until a driver speed is in use, the estimate uses the OpenStreetMap speed. Valhalla's order for those driver speeds is a live speed if one is present, otherwise the historical speed, otherwise the base speed. There is no live driver speed on a segment until the trip count is met. Early estimates fall back to OpenStreetMap default speeds, and the timeline shows them as estimates. A small or sparse network stays on those defaults for most roads. That is a limitation of using this service's own drives.

A third-party traffic feed is an optional plug-in. It is off by default. Driver speeds stay the base. When the plug-in is on, it may supply a speed only where a driver speed is not yet in use, in place of the OpenStreetMap speed, and only from a feed the operator has the rights to store. It does not replace a driver speed. See [Operator settings](../OPERATOR_SETTINGS.md).

A raw trace is personal data. How the California Consumer Privacy Act or the California Privacy Rights Act treats that trace, or the aggregate speed, is not a product decision. It is [open question 86](../OPEN_QUESTIONS.md), on the [lawyer questions](../OPEN_QUESTIONS.md#lawyer-questions) list. The 7-day deletion is what the software does. This note does not assert what the law requires. This is not legal advice. See [Privacy](PRIVACY.md).

## When the app is in the background

A backgrounded web page does not keep a location watch. GPS runs while the driver has that page open. It stops when the page is backgrounded. The Capacitor Android and iOS apps keep driver location while the driver is online, including when the app is in the background. Android uses a foreground service. Going offline stops that watch. The service keeps one current point per online driver and overwrites it. Going offline deletes that point. It does not store a new trail. Where a build cannot read a background position, the gap is filled as described below.

This app does not draw turn-by-turn directions. The driver opens Google Maps or Apple Maps with a free URL scheme. The links are under Driver navigation below. Opening one backgrounds this app. In the browser, GPS then stops. In the phone apps, location continues while the driver stays online. Waze, from the earlier navigation choice, uses the same kind of link. None of those apps send a route or an arrival time back.

Ride state lives on the server. The server holds the status, the planned route, the last good fix, and the segments already closed as measured or route-filled. When the driver opens the app again, it reads that state and resumes. A fix recorded while the app is open is a good fix.

A gap is a stretch with no good fix. Between the last good fix and the next one, the gap is filled with the planned Valhalla route's distance and time between those fixes, and the segment is marked route-filled. For the occupied trip and the drive to the pickup, the fare uses measured distance and measured time on the stretches the good fixes recorded, and the route-filled distance and route-filled time in the gap. The engaged miles and engaged minutes for the trip use those same figures. The engaged-time record still does not store the path. The receipt marks the route-filled part and shows the map in the next section. The NIST Handbook 44 field list, which includes the start and end locations, stays off until the operator turns it on. The quoted total remains the maximum that can be charged.

A route-filled segment is not fed into the speeds above. The clock time across a gap is not turned into a speed either.

A long gap uses that same fill. There is no separate cutoff. The minutes charged for that segment are the planned duration, not the time the app stayed in the background. More of the fare then rests on the plan, and the receipt still marks those miles and minutes as route-filled.

A detour is a next fix that does not lie on the planned route. The fill is then a Valhalla route from the last good fix to that fix, marked route-filled. The original plan is not used for a stretch the fixes show the driver left. That new route is still not a measured trace, and it is still left out of the speeds.

If the driver never comes back to the app before the dropoff, the maps app does not end the trip. The server keeps the ride in progress. Silence is not arrival. When the driver opens the app, the new fix closes the gap under the rules above. If the trip is ended with no new fix, the remainder from the last good fix to the dropoff is filled from the planned route and marked route-filled.

Opening the maps app is stored with the ride state. A GPS gap after that handoff is not, by itself, a driver no-show. The rider can rebook after 3 minutes without movement, or when the predicted arrival is 10 minutes or more past the quoted pickup. That is [question 19](../OPEN_QUESTIONS.md).

On a return, progress uses good fixes. A route-filled gap does not count as a closer point the driver reached. See [Return hold](RETURN_HOLD.md).

## Receipt map

The receipt shows a map of the occupied trip, from pickup to dropoff. The drive to the pickup is not on that map. It stays a mile and minute figure, so the map does not show where the driver was before the rider got in.

The exact start and the exact end are trimmed. The drawn path stops short of the pickup and short of the dropoff, measured along the path. The default distance is 0.25 miles at each end. The operator sets that distance. It cannot be 0. A quarter mile keeps the line off the door, and a longer trip still shows a path. The pins for the pickup and the dropoff are not drawn.

The path uses measured geometry where GPS recorded the drive, and the route-filled geometry in a gap. When the trip ends with no later fix, the end of the path is the planned route, and the trim still cuts the dropoff off the drawing. The map marks the route-filled part. The trim is only the drawing. The fare still uses the full measured miles and minutes and the full route-filled miles and minutes.

If the occupied trip is shorter than twice the trim, the receipt has no route line. The miles and minutes are still shown.

The map stored with the receipt is that trimmed path. It is not the raw GPS trace. The raw trace is still deleted within 7 days. A map shown to a rider credits OpenStreetMap. This map is not the NIST Handbook 44 field list. That list includes the start and end locations, and it stays off until the operator turns it on. See [Operator settings](../OPERATOR_SETTINGS.md) and [Rider flow](RIDER_FLOW.md).

## OpenStreetMap

The road network is [OpenStreetMap](https://www.openstreetmap.org/copyright), under the Open Database License. You can copy, distribute, and adapt the data if you credit OpenStreetMap and its contributors. If you alter the data or build on it, you distribute the result only under the same license. A map or a route shown to a rider needs the attribution notice. [OSRM's quick start](https://github.com/Project-OSRM/osrm-backend/blob/v26.11.0/README.md) downloads a regional extract from [Geofabrik](https://download.geofabrik.de/).

OpenStreetMap stores a posted speed (`maxspeed`) and a road class. It does not store live traffic. The OpenStreetMap Foundation [does not offer](https://www.openstreetmap.org/copyright) a free map-tile API for other people's apps. Routing in production is a copy of the data on the operator's own machine.

The public demo servers are for trying the software. [OSRM's demo](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) is limited to reasonable non-commercial use, asks for no more than one request per second, and promises nothing about uptime. [Valhalla's demo](https://github.com/valhalla/valhalla/blob/3.9.3/README.md), hosted by FOSSGIS at [valhalla.openstreetmap.de](https://valhalla.openstreetmap.de), follows the same kind of fair-use policy and asks apps that ship to end users to identify themselves. A local service runs its own engine.

## Engines

Valhalla is the engine this software integrates with. An operator may still run OSRM or GraphHopper. Those engines do not store the weekly historical profile this design uses. All three projects below were active when this note was written. None of them ships a worldwide live-traffic feed. Each can route on OpenStreetMap speeds today, and each can accept speeds from somewhere else.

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

Cities publish their own sensor feeds. The license is different in each place. None of those feeds is on by default. An operator may turn the third-party plug-in on and load a feed they are allowed to store. Driver speeds stay the base. The speeds used by default are this service's own drivers, and OpenStreetMap speeds until a segment meets the trip count.

## Driver navigation

The app does not give turn-by-turn directions. The driver taps navigate, and the phone opens Google Maps or Apple Maps with a free URL scheme. Waze remains available from the earlier choice, by the same kind of link. The link carries the destination. It does not call a routing API, and it does not return an arrival time. Opening the link backgrounds the progressive web app, and GPS stops. See [When the app is in the background](#when-the-app-is-in-the-background).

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

## Geocoding and tiles

Geocoding uses [Photon](https://github.com/komoot/photon). Map display uses [MapLibre GL](https://github.com/maplibre/maplibre-gl-js) with [PMTiles](https://github.com/protomaps/PMTiles) from a [Protomaps](https://protomaps.com/) basemap. Both the geocoder and the tiles are built from OpenStreetMap, so the [Open Database License](https://www.openstreetmap.org/copyright) applies. A map or a search result shown to a rider credits OpenStreetMap and its contributors. The project does not use a non-commercial tile set.

Load a region, not the planet, unless the operator means to serve the planet. On the Photon download page checked 2026-12-08, the planet database dump for Photon 1.x was 63.5 GB compressed and the planet JSON dump was 27.2 GB. Continent and country extracts are on the same site, under each region: [https://download1.graphhopper.com/public/](https://download1.graphhopper.com/public/). A JSON extract imports with:

`zstd --stdout -d photon-dump-*.jsonl.zst | java -jar photon.jar import -import-file -`

A Protomaps planet basemap is roughly 120 GB, including zoom levels 0 through 15, as stated on the [basemap downloads](https://docs.protomaps.com/basemaps/downloads) page. Cut a region out of a daily build:

`pmtiles extract https://build.protomaps.com/BUILD.pmtiles area.pmtiles --bbox=WEST,SOUTH,EAST,NORTH`

`--maxzoom` keeps a smaller file. Each extra zoom level roughly doubles the size. Copy the extract to the operator's own storage. The basemap is an Open Database License produced work, so the OpenStreetMap credit stays on the map.

Nominatim is GPL. It may run only as a separate process the operator starts. It is not linked into the app. Photon is the geocoder this design uses.

## Choosing a provider

The setup wizard records three ids: map tiles, routing, and address search. The defaults stay OpenFreeMap, self-hosted Valhalla, and Photon. Tiles can also be self-hosted Protomaps, MapTiler, Stadia, or Mapbox. Routing can also be self-hosted OSRM, self-hosted GraphHopper, Stadia, Mapbox, or Google. Address search can also be Nominatim, Pelias, Mapbox, or Google. API keys stay in the operator's `.env`. The wizard does not call those services, and the adapters are not wired yet. Google routing or a Google address result cannot be shown on a non-Google map. Mapbox routing or search stays on a Mapbox map. See [Setup wizard](../SETUP_WIZARD.md). This is not legal advice.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — Valhalla, the trip count, the traffic plug-in, and the receipt trim
- [Pricing](PRICING.md) — the quote, and the measured fare
- [Rider flow](RIDER_FLOW.md) — the timeline, shown as estimates, and the receipt
- [Driver flow](DRIVER_FLOW.md) — onboarding, and the navigation handoff
- [Return hold](RETURN_HOLD.md) — booking distance, and progress from good fixes
- [Privacy](PRIVACY.md) — traces, and what is deleted
- [Decisions](../DECISIONS.md)
- [Open questions](../OPEN_QUESTIONS.md) — the lawyer question on how the CCPA and the CPRA treat traces
