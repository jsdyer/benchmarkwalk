# Benchmark Walk

[Find a British Columbia survey monument](https://coolcode.ca/benchmarkwalk/) by its tablet marking, geodetic control monument (GCM) number, municipality label or a pair of decimal coordinates. By Jeffrey Dyer.

<!-- coolcode:guide -->
Try 88H4682 in Langley Township. The December 18, 2026 layer places GCM 41210 about 147 m southwest of GCM 415133. Compare the 500 m and 1 km circles, inspect a neighbour and save both records in your field list. Export the points as CSV or GPX before leaving the tab. A point in the catalogue does not establish its condition or public access.
<!-- /coolcode:guide -->

## Explore

- [Langley Township](https://coolcode.ca/benchmarkwalk/?gcm=415133&edition=2026-12-18), [Vancouver](https://coolcode.ca/benchmarkwalk/?gcm=813733&edition=2026-12-18) and [Victoria](https://coolcode.ca/benchmarkwalk/?gcm=682468&edition=2026-12-18) open specific GCMs. The illustrated brass disc shows the recorded lettering. The physical monument may look different. Some points have no marking, and the same marking can appear on many points.
- Search ignores capitalization, spaces, hyphens and periods. Select a municipality to filter the directory or narrow a text search. Enter **GCM 26** for an exact number. Enter **49.1856, -122.6753** for a new centre. Coordinate and device searches cover all labels, including Rural. The radius always covers all points regardless of municipality.
- Numbered points correspond to the visible page of the nearest list. Distinct GCMs can share a coordinate. Use the list when points overlap. **Centre here** moves the plot. The circle includes its centre. Larger radii may include many records. **Area CSV** exports the whole circle in distance order.
- The optional street map shows a separate circle of the chosen radius around the selected public record. The gold point is the selection. Changing the plot selection or radius closes the map. Zoom or pan for context. The map does not search the new area as you pan.
- Add records to the field list and print it, download a CSV or save GPX 1.1 waypoints. Keep tablet markings as text when importing a CSV so leading zeros survive. Potential formula prefixes in spreadsheet text get a protective apostrophe. GPX exports have no routes. Check safe public access independently. Leave markers untouched. These are approximate locations for exploring records, unsuitable for navigation, surveying or establishing boundaries.
- **Copy marker link** shares the selected GCM and edition. Open **BC record** for the current raw GeoJSON from the publisher. At [GeoNetBC](https://geonetbc.gov.bc.ca/geonetbc/search/basic) search for the GCM to look up the official details. **Nearby BC place names** prepares a 10 km lookup in the companion tool.

## Source and reproducibility

[Province of British Columbia, MASCOT Geodetic Control Monuments](https://catalogue.data.gov.bc.ca/dataset/mascot-geodetic-control-monuments) via the public BC Geographic Warehouse WFS layer `pub:WHSE_REFERENCE.MASCOT_GEODETIC_CONTROL`. [Federal catalogue mirror](https://open.canada.ca/data/en/dataset/33ab290a-5e0d-4c20-9772-78d5a81dc8f7). Contains information licensed under the [Open Government License – British Columbia](https://pub.data.gov.bc.ca/license/OGL-vbc2.0.pdf). This independent project is unaffiliated with the Province.

On December 18, 2026 between 06:18:07 and 06:18:27 UTC the service reported 63,473 matched features. We retained all 63,473 IDs, including coincident positions, in seven ascending pages. The [manifest](web/editions/2026-12-18/manifest.json) gives the page URLs, service timestamps, counts, hashes and ID ranges. The date describes the capture. Conditions may have changed and individual observations may be much older. The live service can change between requests. A current record may differ from the saved copy.

Each [packed row](web/editions/2026-12-18/marks.json) contains GCM_NUMBER, TABLET_MARKING, the index of MUNICIPALITY_NAME in manifest.places, latitude and longitude. Only padding is stripped from text. WFS 1.0.0 supplies Point geometry in EPSG:4326, with longitude first. We reverse that order for the directory and retain the supplied geometry precision. Decimal displays use six places for convenience. No precision or access guarantee is implied. Some points extend beyond the provincial boundary. Of 58 different published labels, one is RURAL, covering 37,164 records. Municipality labels do not delineate legal boundaries.

For example, [GCM 415133](https://openmaps.gov.bc.ca/geo/pub/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=pub:WHSE_REFERENCE.MASCOT_GEODETIC_CONTROL&outputFormat=json&srsName=EPSG:4326&CQL_FILTER=GCM_NUMBER=415133) has marking 88H4682 and coordinates (49.18560926, −122.67533479). The 500 m circle includes 415133, 41210, 379230 and 872291. A 1 km circle includes 29. To reproduce either count, evaluate the haversine distance between the centre and every point using mean Earth radius 6,371,008.8 m and include distances at or below the radius before rounding. The plot uses distance multiplied by the sine and cosine of the initial true bearing for east and north offsets. At the centre the bearing is undefined. These are straight-line comparisons. Walking distances can be very different.

The published Langley Township label occurs 1,364 times across the layer. Within 49.11–49.21° N and 122.56–122.69° W, filtering the returned positions gives 574 records, 457 carrying that label. The tool reads the full layer and checks actual point positions because service-side bounding-box searches can include positions beyond a requested rectangle.

## Privacy and map credits

The app requests the complete dated layer from CoolCode and searches locally. No API key is required. Search text, coordinate input and field list are never uploaded or placed into a shared link. No browser storage is used for the list. Reloading or switching editions clears it. The optional one-shot device request may use the browser's own location provider. The app does not send that reading to the map service. Standard CoolCode navigation and aggregate counting use the tool identity.

Opening a record or map link sends the public ID or public marker location to the destination. Only **Load street map** starts in-page tile requests. The visible area near the selected public monument and subsequent pans or zooms can disclose an approximate location to OpenStreetMap. Tile requests include the normal browser origin and IP address. Map failure leaves the local plot and records available.

Street map © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Use the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/). No bulk requests, prefetching, offline tile storage or cache bypass. [Leaflet 1.9.4](https://leafletjs.com/) is bundled under its [BSD 2-Clause licence](web/vendor/leaflet/LICENSE). [Distribution hashes](web/vendor/leaflet/PROVENANCE.json) are checked during tests.

## Expand or customize

Edit [web/config.json](web/config.json). The first edition opens by default. Add an example with a label and an existing numeric GCM, such as 938233 for Kelowna. The first available example is the starting record for that edition. Examples absent from an older capture are skipped. Set radii in metres and choose one as defaultRadius. pageSize controls the paged lists. The tiles setting can select a compatible authorized endpoint. For a different provider, also update the attribution, notices and tests.

The dated snapshot has no scheduled refresh or new credentials. To review a replacement, use a new, empty scratch path outside the project. Python's standard library is sufficient. The importer checks the coordinate order, returned and matched counts, IDs and page ordering, UTC dates and geometry. It refuses to overwrite an existing edition.

```sh
scratch=$(mktemp -d)
python3 scripts/capture.py "$scratch/raw"
python3 scripts/capture.py "$scratch/raw" --replay --output "$scratch/check"
```

Compare the two editions' manifest totals, municipalities, page ranges, sample records and geometry. Check against the publisher and investigate losses before release. Add the reviewed date at the beginning of config.editions. Keep older folders and configuration entries for pinned links. Update any affected examples, notes and tests. Only the packed files belong in the repository.

## Test and publish

Use Python 3.12 and Node 24. The build and unit tests are offline. Browser setup needs network access once. Browser tests block external requests including OSM, verify failure handling and use a simulated position.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Set GitHub Pages to GitHub Actions. Commit the reviewed source, manifests and records without dist or private files. Verify the outgoing Git author and committer identities, push to main and check the Pages workflow. Verify the published example, downloads and optional map at phone and desktop widths. Follow the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md) for the catalogue, guides, operations inventory, snapshot review, Worker and sitemap.
