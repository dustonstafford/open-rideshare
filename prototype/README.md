# Throwaway mockup

This folder is a disposable design mockup. It is not the foundation of the app. The current client is the web app in `apps/web`. An operator can wrap that build with Capacitor. Routing is a separate service. See [Routing](../docs/design/ROUTING.md). This folder is not that app.

Nothing in the rest of the repository depends on this folder. The only file outside it is the GitHub Pages workflow, and that workflow only publishes this folder. Do not import these scripts into a real client.

It is a static page. There is no backend, no Firebase, no accounts, and no payments. Drivers, riders, and the clock are simulated in the browser. Sample names and plates are fake. State can sit in memory, and a few of your switches are kept in `localStorage` under `open-rideshare-throwaway-mockup`.

Distances are straight-line miles standing in for a routing engine. The map is Leaflet with OpenStreetMap tiles, centered on San Diego. Tile use here is light. A real operator would host their own tiles. Map data is © OpenStreetMap contributors.

## Open it on this computer

From the repository root:

```bash
cd prototype
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). A phone on the same network can use this computer's address on port 8000.

The page needs a network connection for the map library and the map tiles. The fare screens still run if the map does not load.

## Open it on GitHub Pages

The site is published only after this folder is on `main` and Pages is set to build with GitHub Actions.

In the repository on GitHub, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. Do not choose "Deploy from a branch."

The workflow file is `.github/workflows/prototype-pages.yml`. After the setting is on, a push to `main` that touches `prototype/` publishes the site. Until that setting is on, the workflow fails and the rest of the repo is unchanged.

The public URL is:

[https://dustonstafford.github.io/open-rideshare/](https://dustonstafford.github.io/open-rideshare/)

If the repository is private, GitHub Pages may require a plan that allows a private site. This project is public, so the mockup is public too.

## What you can click

The switch at the top is Rider, Driver, or Operator. The clock buttons are 1×, 10×, and 60×. A grace window pauses the clock so Decline does not flash past.

The rider list, the driver's rates and holds, and the operator's four groups follow the notes in `docs/`. Where a rule is still open, the control is marked **open question** and the number is a placeholder.

A click-through list is in [TESTING.md](TESTING.md).
