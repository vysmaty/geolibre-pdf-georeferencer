# Changelog

## 0.3.0 — 2026-11-29

First public GitHub release, including the previous local versions.

- Georeference PDF pages with one point, scale and orientation, or two points.
- EPSG:5514 / 5513, survey and CAD coordinate entry, basic vector OSNAP.
- Temporary map preview and permanent image layers saved with the GeoLibre project.
- Vector-preserving geospatial PDF export; original S-JTSK GeoTIFF and PNG/PGW/PRJ/PAM ZIP export.
- Default COG export for GeoLibre: EPSG:3857, north-up reprojection, tiles, overviews and lossless DEFLATE compression.
- Czech EPSG:5239 and optional regional EPSG:15965 datum operation; transformation metadata in the original S-JTSK exports.
- Czech and English interface; embedded PDF/WASM resources for local processing.
- Explicit modified-copy export for PDFs containing populated signature data.

Verification: 28 unit/export tests, 10 browser scenarios, independent GDAL/Poppler checks, and installation plus COG round trip in the public GeoLibre web application. See [verification evidence](docs/OVERENI.md) for the tested scope and limitations.

The separate GeoLibre GeoPDF importer patch in `docs/` is provided as source material. Installing this plugin does not apply it to GeoLibre.
