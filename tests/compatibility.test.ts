import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import proj4 from 'proj4';
import { KROVAK } from '../src/crs';
import { exportGeoPdf } from '../src/geopdf';
import { apply, onePoint, type Point } from '../src/transform';
import { readGeoPdfPages, fitViewportTransform, applyUserToCrs } from '../vendor/host/georef';
import { bundleFromZipBytes } from '../vendor/host/plugin-archive-unpack';
import { fixture } from './fixture';

test('unmodified GeoLibre GeoPDF reader recovers all original ground coordinates', async () => {
  const t = onePoint([100, 200], [-742000, -1043000], 500, 17);
  const box: [number, number, number, number] = [10, 20, 590, 820];
  const pdfToDisplay = (x: number, y: number): Point => [(x - 10) * 2, (820 - y) * 2];
  const datumToEN = proj4('+proj=longlat +ellps=bessel', KROVAK);
  for (const crs of [5513, 5514] as const) {
    const output = await exportGeoPdf(await fixture(), 0, { box, pdfToDisplay }, t, crs);
    const pages = readGeoPdfPages(output);
    assert.equal(pages[0].viewports[0].crs.epsg, crs);
    const fitted = fitViewportTransform(pages[0].viewports[0], (lat, lon) => datumToEN.forward([lon, lat]) as Point)!;
    for (const [x, y] of [[10, 20], [300, 420], [590, 820]]) {
      const ground = apply(t, pdfToDisplay(x, y));
      const recovered = applyUserToCrs(fitted, x, y);
      assert.ok(Math.hypot(recovered[0] - ground[0], recovered[1] - ground[1]) < 0.0001);
    }
  }
});
test('release ZIP satisfies the unmodified GeoLibre ZIP loader', async () => {
  const { version } = JSON.parse(await readFile('plugin.json', 'utf8'));
  const filename = `pdf-georeferencer-${version}.zip`;
  const bytes = new Uint8Array(await readFile('../' + filename));
  const bundle = await bundleFromZipBytes(filename, bytes);
  assert.equal(bundle.manifest.id, 'pdf-georeferencer');
  assert.equal(bundle.manifest.entry, 'index.js');
  assert.ok(bundle.entrySource.length > 1000000);
  assert.ok(bundle.styleSource?.includes('.pg-workbench'));
  assert.deepEqual(bundle.manifest.engines, ['maplibre']);
});
