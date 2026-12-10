# Maintaining Europe 2027 scenario data

Work only in `branojs/europe-2027-maps` on `main`. Google Drive is authoritative for expedition decisions and management. This repository publishes hypothetical route visualizations. Use externally supplied geometry and statistics. Publish only data cleared for public redistribution and omit identifiers, private documents, vehicle registrations or IDs, home addresses, live locations, actual travel dates, private accommodation and credentials. Use independently authored schematic data for tests. Mapbox APIs are outside this project, and Mapbox-derived data requires confirmed storage and redistribution rights before publication.

Routine planning may edit `scenarios.json` and scenario files under `routes/`. Preserve `routes/test.geojson`, the legacy validation fixture. Application implementation includes `index.html`, `styles.css`, `app.js`, `data.js`, `assets/` and `.nojekyll`.

## Read, edit and publish

1. Use the GitHub connector to fetch `scenarios.json` with `repository_full_name: "branojs/europe-2027-maps"` and `ref: "main"`. Read the complete file and record its blob SHA. For an existing scenario, fetch its `geojson` path and record that blob SHA too. Also note the current branch head through the repository’s main branch or commit listing.
2. To add a scenario, choose a unique lowercase hyphenated ID and use a new path such as `routes/example.geojson`. Start revision at 1. Preserve existing manifest entries, the default, the reference and label dictionaries unless the planning decision explicitly changes them. To revise a scenario, keep its ID and path, increment `revision`, and set `updatedAt` to the data publication date. Update `calculatedAt` only when the statistics were actually calculated. Leave any unavailable statistic null or omit it.
3. Keep IDs stable for surviving route sections and locations. Edit their existing properties and coordinates. Add new IDs only for new features. Use a MultiLineString or separate features for disconnected parts. Give sections a `group` and locations a `category`. You can add readable labels in the manifest dictionaries. Archive a scenario by setting `status` to `archived` and retaining its ID, path and file. Move the default to an existing non-archived scenario if archiving the current default. The reference may be an archived scenario.
4. Parse both files as plain JSON. Validate against the fields below. Check longitude before latitude, coordinate ranges, feature counts, names, group/category labels and duplicates within the scenario. Inspect whether near-overlapping geometry is intentional and represents shared corridors. Resolve duplicate IDs, conflicting edits and broken references before publishing. For local validation, serve the site and open `?scenario=example` or adapt the Node command below.
5. Immediately before writing, reread the branch head and affected files. If they changed, inspect the diff, merge independent edits and resolve overlapping edits with the author or authoritative source. For an atomic update with GitHub Git Data API tools, use the latest commit’s root tree as `base_tree_sha`. Call `create_tree` with each changed file as an entry containing `path`, `mode: "100644"`, `type: "blob"` and UTF-8 `content`. Call `create_commit` with that tree SHA and the observed branch head as `parent_sha`. Call `update_ref` for `main` with the new commit SHA, the observed head as `expected_sha` and `force: false`. If the update is rejected, reread and reconcile before rebuilding the commit.
6. With the connector’s Contents tools, call `create_file` for new GeoJSON or `update_file` for existing GeoJSON with its latest fetched blob `sha`. Use `repository_full_name: "branojs/europe-2027-maps"`, `branch: "main"`, `path`, `content` and a descriptive `message`. After the route file succeeds, refetch `scenarios.json` on `main` and apply the manifest edit to that current version. Call `update_file` on it with its current blob SHA. This order avoids exposing a new manifest entry with a missing route. An existing route and its metadata can briefly publish in separate deployments with this method. Prefer an atomic commit when they must update together. If an existing file is missing unexpectedly, check Git history and the manifest before restoring or replacing it. A rejected SHA requires a fresh read and reconciliation.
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
