# Acceptance results

Verification date: 10 December 2026. Tests used the two preserved Bratislava–Bern schematics, an independently authored China–Europe display scenario, and browser-injected data fixtures for error and scale tests. No actual expedition route was calculated.

## Application and data

| Check | Observed result |
| --- | --- |
| Website loads over HTTPS | Passed. GitHub Pages returned HTTP 200 over HTTPS for the viewer. The Pages API confirmed HTTPS enforcement, branch `main` and root source `/`. |
| Vector basemaps and controls | Passed in Chromium and Linux WebKit. Vector tiles and attribution rendered. Pan, zoom, rotate, tilt, compass reset, scale, Mercator, globe and both fit actions worked. |
| Schematic rendering and alternatives | Passed in both engines. Both Bratislava–Bern alternatives rendered together. Clicking their shared line showed both matching sections. A scenario could be hidden independently. |
| Style switching and layer controls | Passed in both engines. Liberty, Positron and Dark retained scenario selection, route overlays and the current marker visibility. Route group and marker category toggles worked. |
| Feature details | Passed in both engines. A route click displayed routing status and supplied metadata fields. A Bratislava marker click displayed its name, category and description. |
| Statistics and missing values | Passed in both engines. The Bratislava–Bern cases displayed unavailable values. The numeric fixture showed 15,000 km, 250 h, 25 estimated driving days and 60 expedition days, with deltas of +3,000 km (+25%) and +50 h (+25%). |
| Invalid data | Passed in both engines. An invalid manifest showed a readable schema message. A LineString with longitude 185° showed a feature error while the valid alternative and basemap remained visible. |
| Data-driven catalog and revisions | Passed. The connector added a new live scenario through its GeoJSON and the manifest, then updated those two files alone to change the return geometry, add a waypoint and display revision 2. Browser fixtures also exercised custom labels for a new route group and category, archived state, and calculation date metadata. |
| Persistent links and reset | Passed in both engines. A scenario link opened the requested alternative. A comparison generated a link with repeated `scenario` parameters. An archived scenario opened by direct link and remained accessible in the archive section. Reset restored the default. |

## Publication

| Event | Observed result |
| --- | --- |
| Initial static viewer | Successful deployment from `b7f0477`. The expected site and its manifest loaded over HTTPS. [Initial Pages run](https://github.com/branojs/europe-2027-maps/actions/runs/48490108814) |
| Connector Contents API | The route-file commit `18e5bc0` and the manifest commit `2939eef` both triggered built-in Pages runs. The older route-only run stalled at deploy. Its superseding manifest run proceeded after cancellation of the older run and published revision 1. [Superseded run](https://github.com/branojs/europe-2027-maps/actions/runs/48490389884) · [Revision 1 run](https://github.com/branojs/europe-2027-maps/actions/runs/48490417536) |
| Connector Git Data API | A single fast-forward connector update at `ea18af5` changed both files and triggered automatic publication successfully. It required no manual build, approval, custom workflow or Pages reconfiguration. [Revision 2 run](https://github.com/branojs/europe-2027-maps/actions/runs/48491251982) |
| Stable URL, refresh and history | One Chromium browser tab showed revision 1 and then revision 2 on ordinary reload of the same URL. The deployed GeoJSON contained the added `return-waypoint` feature. Git retained the complete revision 1 files. [Live scenario](https://branojs.github.io/europe-2027-maps/?scenario=transcontinental-test) · [Data-only commit](https://github.com/branojs/europe-2027-maps/commit/ea18af5f396f303c997eb05ed5ad8fb52eb96aeb) |

## Compatibility and scale

A 1440 × 900 desktop viewport and emulated iPhone 13 portrait and landscape layouts passed in Chromium 156 and Playwright Linux WebKit 26. The phone layouts showed a collapsible bottom panel, kept the document within the viewport width, and closed the panel on **Fit selected**. These tests used desktop emulation. Physical iPhones, native Safari and physical-device safe-area behavior remain unverified. Browser automation trusted the Cloud test proxy separately from the HTTPS and certificate checks made with curl.

The published synthetic example covers China, Central Asia and Europe and shows a gap in the return geometry. A larger independent local fixture contained 50,005 line vertices across five line parts and about 1.5 MB of JSON. Its first route paint took about 3.2 seconds in Chromium and 4.5 seconds in Linux WebKit in the Cloud test environment. Both engines then zoomed and fitted the full extent successfully. These are smoke-test timings with software-rendered browser sessions, rather than performance guarantees for a specific device or connection.

## Cost

The viewer loaded public OpenFreeMap tiles without a key or account. MapLibre assets and scenario data are served by the public GitHub Pages site. Display and publication tests used no paid Mapbox service and required no new subscription.
