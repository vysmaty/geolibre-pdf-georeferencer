This bundle contains open source components:

- GeoLibre API types and Mercator warp: opengeos/GeoLibre commit 79cc463af70049184fb8b686a673dfc9814aba96, MIT. Full license: vendor/GeoLibre-LICENSE in the source archive and GeoLibre-LICENSE in the plugin archive.
- Development-only compatibility snapshots of the GeoLibre 3.12.0 GeoPDF CRS converter/parser, EPSG resolver and datum table: MIT, full license vendor/GeoLibre-LICENSE. Exact source paths and hashes: vendor/SOURCES.json. These test sources are not bundled in the installed plugin.
- PDF.js / pdfjs-dist 6.5.438: Apache-2.0. The worker, standard fonts, packed CMaps and WASM decoders are bundled locally. License and notices are included in licenses/pdfjs-dist/.
- pdf-lib 1.17.1: MIT; licenses/pdf-lib/LICENSE.md.
- Proj4js 2.23.0: MIT; licenses/proj4/LICENSE.md.
- GeoTIFF.js 3.0.5: MIT; licenses/geotiff/LICENSE. Its GeoTIFF writer is bundled locally.
- fflate 0.8.3: MIT; licenses/fflate/LICENSE. Used for portable PNG ZIP bundles.
- geolibre-wasm 1.8.4: MIT; licenses/geolibre-wasm/LICENSE and THIRD-PARTY-NOTICES.txt. The main COG encoder WASM is embedded locally; its separate CLI WASM is not bundled.
- Transitive dependency license texts are included in licenses/.

The main module includes esbuild's retained legal comments. See package-lock.json in the source archive for exact dependency versions.
