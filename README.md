# Europe 2027

An interactive map for exploring hypothetical overland expedition scenarios between China and Europe. The viewer displays route geometry and estimates supplied by external planning. Google Drive is authoritative for expedition decisions and management. GitHub hosts the public visualization.

**Published map** [Europe 2027 Route Explorer](https://branojs.github.io/europe-2027-maps/)

## Run locally

From the repository root, run `python3 -m http.server 3000` and open [localhost:3000](http://localhost:3000/). Use an HTTP server so the browser can fetch JSON and load JavaScript modules. Internet access and WebGL are required for the map. A browser with local developer tools can inspect network requests and console errors. The project has no build or package installation step.

## Repository

| Path | Role |
| --- | --- |
| `index.html`, `styles.css`, `app.js`, `data.js`, `places.js` | Static application and data validation |
| `scenarios.json` | Version 1 scenario catalog and labels |
| `routes/*.geojson` | Scenario geometry and feature metadata |
| `places.geojson` | Shared scenic catalogue with stable SC identifiers and optional verified access points, sources and photo credits |
| `workshops.js`, `workshops.geojson` | Optional workshop overlay shared across scenarios, with public shop information and source-linked locations |
| `routes/test.geojson` | Original Bratislava–Bern geometry preserved as a fixture |
| `assets/` | Vendored MapLibre GL JS and CSS, version 5.24.1, with license |
| `.nojekyll` | Static Pages publication marker |
| `AGENTS.md` | Data contract, examples and connector maintenance procedure |
| `ACCEPTANCE.md` | Verification evidence and limitations |

Vanilla HTML, CSS and JavaScript use MapLibre GL JS and OpenFreeMap public vector tiles. The built-in attribution control credits OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. Scenario geometry consists of independently authored schematic test data. There are no API keys, paid map calls or subscription requirements.

## Using the viewer

Select a route to see its details or check a second route to compare. Matching route sections are muted in a comparison. The default is the full working loop. Its route details contain the switch between conditional İpsala and the Kapıkule fallback. **More comparisons** contains previous route combinations and historical maps. **Fit route** frames the selected route, **Fit both** frames both displayed routes and **Reset** restores the default route and route layers.

**Places** opens the scenic list. Search by name or scenic ID, filter by access type or show places within about 25 km of the selected route as the crow flies. The distance filter uses the published road geometry and does not estimate driving detours. Map links use the researched parking point or trailhead when available. An indicative pin opens the general area. Scenic cards with a photo include a link to the source and licence. Matching overview stops open the same scenic card. Border crossings are purple with a white outline across all routes and basemaps.

**Workshops** toggles the separate repair-shop layer. The orange and brown squares show **D** for D-Max and pickup service, **I** for independent repair and **T** for Isuzu truck service. The key is under **Map layers**. A shop card shows available public contacts and the address. Approximate pins open a name or address search. Workshop locations derived from OpenStreetMap are credited on the map and in `workshops.geojson` under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).

The crosshair button is **My location**. If you grant permission, the dot and accuracy circle update on the map. Panning away lets you browse while the dot continues updating. Use the button to resume following or switch location tracking off. The viewer does not store, publish or include your coordinates in share links.

The **Map layers** controls affect all visible scenarios and keep their state while switching basemaps or projections. The route key shows the geometry conventions. Where routes overlap, broader and narrower strokes share the same geographic alignment. Click the overlap to inspect matching route sections. Shared paths with especially similar colors or many scenarios can still be hard to distinguish, so use the visibility controls for a closer comparison. Labels are reduced at continental zooms. Globe mode emphasizes overview and changes toward a planar view at local scales as MapLibre zooms in.

Copy the address bar to share a selection. For example, [compare both Bratislava–Bern variants](https://branojs.github.io/europe-2027-maps/?scenario=bratislava-bern-a&scenario=bratislava-bern-b). Repeat the `scenario` parameter for multiple IDs and use optional `selected` for the scenario whose statistics should open. Links preserve the selection, while map position and layer settings are session controls.

For a continental view, open the [synthetic transcontinental round trip](https://branojs.github.io/europe-2027-maps/?scenario=transcontinental-test). Its geography and statistics are display fixtures.

## Data and publishing

Follow [AGENTS.md](AGENTS.md) for the version 1 manifest and GeoJSON schemas, defaults, worked examples and exact GitHub connector sequence. Ordinary updates edit only `scenarios.json` and files under `routes/`. Commit authorized public data to `main`. GitHub Pages publishes directly from the repository root. Once the Pages deployment for that commit succeeds, refresh the same site and confirm the revision displayed in the scenario panel. Git history retains prior versions. The app revalidates the manifest on reload and uses the scenario revision in each geometry request.

### OSRM workflow and route downloads

In the Europe 2027 ChatGPT project, submit ordered WGS84 `[longitude, latitude]` waypoints to Pipeworx `osrm_route` with the car profile, full geometry and precision-5 polyline. Decode to GeoJSON longitude–latitude positions, then check waypoint snaps, route continuity, distance and drive time. Reuse unchanged approved route sections where practical. Codex can make manual direct FOSSGIS OSRM requests as a fallback under its fair-use and privacy terms. Publish the GeoJSON and its manifest revision together in one atomic GitHub commit. The viewer reads the published files. See the [operating instructions](AGENTS.md#calculate-a-route-in-the-planning-conversation).

Select a scenario and choose **Download GeoJSON** for the complete public file with its embedded credits. The map footer identifies route sources separately from OpenFreeMap basemap attribution and always offers **Fix the map**. The existing schematic fixtures are published under CC BY 4.0. Future OSRM-derived data carries OpenStreetMap contributor attribution, ODbL 1.0 and the applicable routing-provider credits. These are route-data terms. MapLibre's software license is in `assets/` and the viewer code is separate. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · [Fix the map](https://www.openstreetmap.org/fixthemap)

A blank map can indicate WebGL or a network failure. Look for the map notice, try a different basemap, check whether the browser can reach `tiles.openfreemap.org`, and check that hardware acceleration is enabled. Data errors contain the affected file or feature. Restore or repair the file and increment the scenario revision before republishing. If a revision remains stale, check **Settings → Pages** for `main` and `/(root)`, confirm the Pages build includes your commit, and compare the deployed `scenarios.json` against `main`.

The viewer never estimates distance or duration from coordinates. For very dense files use externally prepared, appropriately simplified display geometry. Use split lines at the antimeridian per RFC 7946. Automatic fitting is designed for the China–Europe extent and can include both world edges for data that spans the date line. OpenFreeMap availability determines basemap availability. Raster imagery, terrain, routing and offline use are outside the viewer’s scope.
