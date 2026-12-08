# Contributing

Open Rideshare is Apache 2.0. A contribution is licensed under that same license.

The design docs in `docs/` are the product. A change should match [Decisions](docs/DECISIONS.md). When a decision changes, add a new row. Leave the old row in place.

## Dependency licenses

Dependencies use permissive licenses, such as Apache 2.0, MIT, or BSD.

Do not add a dependency whose license limits commercial use. Do not add non-commercial map data or non-commercial tiles.

A GPL program, such as Nominatim, may run only as a separate process the operator starts. It is not linked into the app and it is not imported as a library.

OpenStreetMap data is under the Open Database License. Keep the OpenStreetMap attribution on any map or geocoder result. See [Routing](docs/design/ROUTING.md).

## See also

- [NOTICE](NOTICE)
- [License](LICENSE)
