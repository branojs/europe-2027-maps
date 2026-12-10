# Maintaining Europe 2027 scenario data

Work only in `branojs/europe-2027-maps` on `main`. Google Drive is authoritative for expedition decisions and management. This repository publishes hypothetical route visualizations. Use externally supplied geometry and statistics. Publish only data cleared for public redistribution and omit identifiers, private documents, vehicle registrations or IDs, home addresses, live locations, actual travel dates, private accommodation and credentials. Use independently authored schematic data for tests. Mapbox APIs are outside this project, and Mapbox-derived data requires confirmed storage and redistribution rights before publication.

Routine planning may edit `scenarios.json` and scenario files under `routes/`. Preserve the feature content of `routes/test.geojson`, the legacy validation fixture. Application implementation includes `index.html`, `styles.css`, `app.js`, `data.js`, `assets/` and `.nojekyll`.

## Read, edit and publish

1. Use the GitHub connector to fetch `scenarios.json` with `repository_full_name: "branojs/europe-2027-maps"` and `ref: "main"`. Read the complete file and record its blob SHA. For an existing scenario, fetch its `geojson` path and record that blob SHA too. Also note the current branch head through the repository’s main branch or commit listing.
2. To add a scenario, choose a unique lowercase hyphenated ID and use a new path such as `routes/example.geojson`. Start revision at 1. Preserve existing manifest entries, the default, the reference and label dictionaries unless the planning decision explicitly changes them. To revise a scenario, keep its ID and path, increment `revision`, and set `updatedAt` to the data publication date. Update `calculatedAt` only when the statistics were actually calculated. Leave any unavailable statistic null or omit it.
3. Keep IDs stable for surviving route sections and locations. Edit their existing properties and coordinates. Add new IDs only for new features. Use a MultiLineString or separate features for disconnected parts. Give sections a `group` and locations a `category`. You can add readable labels in the manifest dictionaries. Archive a scenario by setting `status` to `archived` and retaining its ID, path and file. Move the default to an existing non-archived scenario if archiving the current default. The reference may be an archived scenario.
4. Parse both files as plain JSON. Validate against the fields below. Check longitude before latitude, coordinate ranges, feature counts, names, group/category labels and duplicates within the scenario. Inspect whether near-overlapping geometry is intentional and represents shared corridors. Resolve duplicate IDs, conflicting edits and broken references before publishing. For local validation, serve the site and open `?scenario=example` or adapt the Node command below.
5. Immediately before writing, reread the branch head and affected files. If they changed, inspect the diff, merge independent edits and resolve overlapping edits with the author or authoritative source. For an atomic update with GitHub Git Data API tools, use the latest commit’s root tree as `base_tree_sha`. Call `create_tree` with each changed file as an entry containing `path`, `mode: "100644"`, `type: "blob"` and UTF-8 `content`. Call `create_commit` with that tree SHA and the observed branch head as `parent_sha`. Call `update_ref` for `main` with the new commit SHA, the observed head as `expected_sha` and `force: false`. If the update is rejected, reread and reconcile before rebuilding the commit.
6. For a GeoJSON and manifest update, publish both in the single Git Data commit above. To look up the head and root tree without a checkout, read `GET /repos/branojs/europe-2027-maps/git/ref/heads/main` for `object.sha`, then `GET /repos/branojs/europe-2027-maps/git/commits/<sha>` for `tree.sha`. If an existing file is missing unexpectedly, check history before restoring it.
7. Check the Pages deployment for the final commit via the repository’s Actions or Pages build status. Wait for a successful deployment. Open the scenario at [the published site](https://branojs.github.io/europe-2027-maps/) with `?scenario=example`, refresh and confirm the expected visible revision, geometry and metadata. For an archived scenario, expand **Archived scenarios** or use its direct link. If published data reports an error, read the named file from the deployed site, compare it with the intended commit, and correct it with a data-only commit or restore the known good data as a new revision. Preserve earlier commits and avoid force pushes.

Local validator command using a current Node.js release that supports ES modules:

```sh
node --input-type=module -e '
  import { readFileSync } from "node:fs";
  import { validateManifest, validateGeoJSON } from "./data.js";
  const read = path => JSON.parse(readFileSync(path, "utf8"));
  for (const item of validateManifest(read("scenarios.json")).scenarios) {
    console.log(item.id, validateGeoJSON(read(item.geojson)).length, "features");
  }
'
```

## Calculate a route in the planning conversation

1. List public waypoints in exact traversal order as WGS84 longitude–latitude pairs `[lon, lat]`. Keep sensitive coordinates and actual travel dates out of requests and public files. Name the intended crossing, access road, ferry terminal or other decision point before routing. A route provider may log requested coordinates.
2. In the Europe 2027 ChatGPT project, use Pipeworx's `osrm_route` with those ordered points. Select the car/driving profile, full overview geometry (`overview=full`) and precision-5 encoded polyline (`geometries=polyline`) using the installed tool's argument schema. Keep the response's ordered waypoints, route geometry, leg breakdown, distance and duration. Record Pipeworx as the provider. Record FOSSGIS as well only when the upstream is confirmed. [Pipeworx OSRM](https://pipeworx.io/packs/osrm/) · [OSRM API](https://project-osrm.org/docs/v5.24.0/api/)
3. Decode the complete encoded polyline at precision 5. Decode the signed variable-length latitude delta followed by longitude delta for each vertex, accumulate each axis separately and divide by 100,000. Emit GeoJSON positions as `[longitude, latitude]`. A library or decoder returning `[latitude, longitude]` needs the axes reversed exactly once. Never decode a `polyline6` response as precision 5 or decode an array of GeoJSON coordinates as an encoded string.
4. Require a successful route and a valid geometry with at least two positions. Compare the ordered snapped waypoints and each snap distance against the intended locations and inspect the first and last decoded vertices against the snapped endpoints. Investigate snaps onto the wrong road, bank, side of a border, or terminal, and any unexpectedly large snap. Inspect the trace for jumps, unwanted ferries or detours, missing legs and wrong crossings. Check adjacent section endpoints before joining them. Keep genuine gaps as separate features or MultiLineString parts. Mark uncertain or schematic sections accordingly. A car-profile result supplies a planning estimate and still needs independent access, ferry and border checks.
5. Convert OSRM metres to kilometres by dividing by 1,000 and seconds to hours by dividing by 3,600. Check route distance and duration against the returned leg totals, allowing for rounding. Sum each travelled section once and distinguish overall expedition days from driving estimates. Leave unknown or unsupported totals null and explain partial coverage. Keep existing stable IDs and reuse unchanged geometry, statistics and provenance across scenarios when the route direction, waypoints and assumptions match. Reuse the approved feature data in each scenario file so each download remains self-contained.
6. Apply the source and licence notices below, validate the GeoJSON and manifest, then follow the atomic publication procedure above. Inspect the live route, statistics, source credits, **Fix the map** link and downloaded GeoJSON after Pages succeeds.

### Fallback from Codex

If Pipeworx is unavailable or cannot produce the required result, make a manual HTTPS request from Codex to the FOSSGIS car endpoint. Use semicolon-separated ordered `lon,lat` pairs for `<coordinates>` in the request below. Apply the same response, snapping, geometry and statistics checks.

```text
https://routing.openstreetmap.de/routed-car/route/v1/driving/<coordinates>?overview=full&geometries=polyline&steps=false
```

Identify the application with a valid HTTP User-Agent, such as `Europe2027-RoutePlanner/1.0`, and use the correct HTTP Referer where applicable. Make sequential requests at no more than one per second, with one connection for scripts. Avoid bulk requests, scraping and heavy use. Review the applicable provider terms before either route method. FOSSGIS also calls for an easily identifiable and reachable operator email for applicable websites. Confirm the project operator’s approved public contact before using that fallback for published routes. The service may log coordinates. The published viewer never makes routing requests. [FOSSGIS terms](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) · [FOSSGIS routing policy](https://routing.openstreetmap.de/about.html) · [Pipeworx terms](https://pipeworx.io/terms)

### Route data provenance and licensing

Every published route file carries a top-level GeoJSON foreign member named `routeData`. Include `sources`, a list of the sources actually represented by the file, `attribution`, a plain-text credit, and `licenses`, an array of objects with a license `id` and canonical `url`. For OSRM-derived data add `links` with linked data, provider and map correction credits as shown below. These notices travel with the full, freely downloadable GeoJSON. The viewer uses the declared source IDs for its visible credits.

- Use `schematic` for the existing independently authored fixtures, attributed to Europe 2027 contributors under CC BY 4.0. Use `pipeworx-osrm` for Pipeworx results and `fossgis-osrm` for direct requests to FOSSGIS or a verified FOSSGIS upstream. List both when both apply. Existing files without source metadata can still display schematic and unverified geometry. Calculated geometry requires an OSRM source ID.
- Credit OpenStreetMap contributors, link ODbL 1.0, credit OSRM and the provider used, and include the clickable **Fix the map** URL. Record separately licensed schematic components separately when a file mixes sources. Preserve ODbL notices and any applicable share-alike and access obligations, including access to the derivative database or alterations when required. Never transfer the route data’s terms to the viewer code, vendored MapLibre assets or basemap graphics. [OSM attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- Validate that any new source allows publication and redistribution. Keep the public files and repository history free of identification details, home addresses, private locations, live tracks, actual travel dates, and credentials.

Example metadata for a future Pipeworx result. Add the FOSSGIS source ID and link only when it applies.

```json
{
  "sources": ["pipeworx-osrm"],
  "attribution": "Road data © OpenStreetMap contributors. Routing by OSRM via Pipeworx.",
  "licenses": [{"id": "ODbL-1.0", "url": "https://opendatacommons.org/licenses/odbl/1-0/"}],
  "links": [
    {"label": "OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright"},
    {"label": "OSRM", "url": "https://project-osrm.org/"},
    {"label": "Pipeworx", "url": "https://pipeworx.io/packs/osrm/"},
    {"label": "Fix the map", "url": "https://www.openstreetmap.org/fixthemap"}
  ]
}
```

## Version 1 manifest

Top-level fields

| Field | Requirements |
| --- | --- |
| `schemaVersion` | Required integer `1` |
| `defaultScenarioId` | Required ID of a non-archived scenario |
| `referenceScenarioId` | Optional ID of the comparison reference, defaults to the default scenario |
| `routeGroups` | Optional object mapping route group IDs to labels |
| `locationCategories` | Optional object mapping marker category IDs to labels |
| `scenarios` | Required nonempty array of scenario records |

Scenario records

| Field | Requirements |
| --- | --- |
| `id`, `name` | Required stable unique ID and nonempty display name |
| `status` | Required `working`, `candidate`, `selected`, `archived` or `test`. Informational |
| `geojson` | Required relative `routes/*.geojson` path. Nested directories are supported. Use letters, digits, hyphens or underscores in path segments |
| `revision` | Required positive integer |
| `updatedAt`, `calculatedAt` | Optional calendar dates in `YYYY-MM-DD` format |
| `color` | Optional `#RRGGBB` route color. The viewer assigns a fallback palette color by manifest order |
| `description`, `notes` | Optional plain text |
| `statistics` | Optional object with nonnegative numbers or null for `distanceKm` (km), `drivingHours` (h), `drivingDays` (days) and `durationDays` (overall expedition days). Missing values display as unavailable |

Stable IDs use lowercase ASCII letters and digits separated by single hyphens. Unknown optional fields are ignored. Provide distinct scenario colors when comparing alternatives. Percentage differences are relative to the designated reference. With a zero reference value, only the absolute difference is available.

## GeoJSON

Use an RFC 7946 FeatureCollection with at least one Feature. Positions are WGS84 `[longitude, latitude]` with optional altitude in metres. Longitude must be within ±180 and latitude within ±90. Each LineString has at least two positions. Every feature needs a stable `properties.id` unique in its file, a nonempty `name`, and `kind` set to `route` or `location`. Unknown optional properties are ignored.

| Kind | Geometry and properties |
| --- | --- |
| `route` | LineString or MultiLineString. `group` is a stable ID, defaults to `route`. `transport` is `road`, `ferry` or `other`, defaults to `road`. `geometryStatus` is `calculated`, `schematic` or `unverified`, defaults to `unverified`. Ferries use their own dotted pattern regardless of status. Optional `distanceKm` and `drivingHours` accept nonnegative numbers or null |
| `location` | Point. Optional `category` defaults to `waypoint`. Built-in labels cover `mandatory`, `optional`, `border`, `ferry`, `scenic` and `waypoint`. Optional `description` is plain text |

Any valid group or category ID is usable. The viewer uses its dictionary label, built-in label if available, or a readable label based on the ID. Connected vertices depict the geometry as provided. Represent gaps using separate line parts and assign routing status to each feature. Do not put a single estimated road distance or time on each individual part when the estimate applies only to the whole route.

## Complete minimal example

This standalone manifest can be used in a local validation copy. For production, merge its scenario and labels into the existing manifest.

```json
{
  "schemaVersion": 1,
  "defaultScenarioId": "example",
  "referenceScenarioId": "example",
  "routeGroups": {"test-leg": "Test leg"},
  "locationCategories": {"test-stop": "Test stops"},
  "scenarios": [
    {
      "id": "example",
      "name": "Schematic example",
      "status": "test",
      "geojson": "routes/example.geojson",
      "revision": 1,
      "updatedAt": "2026-12-10",
      "calculatedAt": null,
      "color": "#71539e",
      "statistics": {"distanceKm": null, "drivingHours": null, "drivingDays": null, "durationDays": null}
    }
  ]
}
```

`routes/example.geojson`

```json
{
  "type": "FeatureCollection",
  "routeData": {
    "sources": ["schematic"],
    "attribution": "Independently authored schematic geometry © Europe 2027 contributors.",
    "licenses": [{"id": "CC-BY-4.0", "url": "https://creativecommons.org/licenses/by/4.0/"}]
  },
  "features": [
    {
      "type": "Feature",
      "properties": {
        "id": "leg-01",
        "name": "Schematic leg",
        "kind": "route",
        "group": "test-leg",
        "transport": "road",
        "geometryStatus": "schematic",
        "distanceKm": null,
        "drivingHours": null
      },
      "geometry": {"type": "LineString", "coordinates": [[17.11, 48.15], [7.45, 46.95]]}
    },
    {
      "type": "Feature",
      "properties": {
        "id": "stop-01",
        "name": "Bern",
        "kind": "location",
        "category": "test-stop",
        "description": "Synthetic endpoint."
      },
      "geometry": {"type": "Point", "coordinates": [7.45, 46.95]}
    }
  ]
}
```
