import assert from 'node:assert/strict';
import { test } from 'node:test';
import proj4 from 'proj4';
import { exportGeoPdf } from '../src/geopdf';
import { toWgs84, type MapDatumTransform } from '../src/crs';
import { apply, onePoint, twoPoints, type Point } from '../src/transform';
import { geoPdfCrsConverters } from '../vendor/host/upstream-crs';
import { resolveEpsgProjection } from '../vendor/host/upstream-epsg-proj4';
import { applyUserToCrs, fitViewportTransform, readGeoPdfPages } from '../vendor/host/upstream-georef';
import { fixture } from './fixture';

const anchor: Point = [-736550, -1043400];
const geometry = { box: [10, 20, 590, 820] as [number, number, number, number],
  pdfToDisplay: (x: number, y: number): Point => [(x - 10) * 2, (820 - y) * 2] };
const resolve = async (code: number) => (await resolveEpsgProjection(code))?.definition ?? null;
const metres = (a: Point, b: Point) => Math.hypot((a[0] - b[0]) * Math.cos(b[1] * Math.PI / 180), a[1] - b[1]) * 111320;

async function roundTrip(method: 'one' | 'two', mode: MapDatumTransform) {
  const reference = onePoint([0, 0], anchor, 500, 17);
  const transform = method === 'one' ? reference : twoPoints([0, 0], [600, 800], anchor, apply(reference, [600, 800]));
  const pdf = await exportGeoPdf(await fixture(), 0, geometry, transform, { mapDatumTransform: mode });
  const viewport = readGeoPdfPages(pdf)[0].viewports[0];
  assert.equal(viewport.crs.epsg, 5514);
  const converters = await geoPdfCrsConverters(viewport.crs, resolve, proj4); assert.ok(converters);
  const fitted = fitViewportTransform(viewport, converters.latLonToCrs); assert.ok(fitted);
  return { viewport, converters, fitted, transform };
}

test('GeoLibre PR 3763 / 3.12.0 matches the Czech preview for one/two-point GeoPDF in EPSG:5514', async () => {
  const projection = await resolveEpsgProjection(5514); assert.ok(projection);
  assert.match(projection.definition, /\+towgs84=572\.213,85\.334,461\.94,4\.9732,1\.529,5\.2484,3\.5378/);
  for (const method of ['one', 'two'] as const) {
    const { converters, fitted, transform } = await roundTrip(method, 'czech');
    for (const [x, y] of [[10, 820], [590, 20], [300, 420]]) {
      const expected = apply(transform, geometry.pdfToDisplay(x, y));
      const ground = applyUserToCrs(fitted, x, y);
      assert.ok(Math.hypot(ground[0] - expected[0], ground[1] - expected[1]) < 0.01);
      assert.ok(metres(converters.crsToWgs84(...ground), toWgs84(expected)) < 0.01);
    }
  }
});

test('GeoLibre 3.12.0 still selects its Czech EPSG definition over explicit regional WKT', async () => {
  for (const method of ['one', 'two'] as const) {
    const { viewport, converters, fitted } = await roundTrip(method, 'regional');
    assert.ok(viewport.crs.wkt?.includes('TOWGS84[589,76,480,0,0,0,0]'));
    const actual = converters.crsToWgs84(...applyUserToCrs(fitted, 10, 820));
    assert.ok(metres(actual, toWgs84(anchor)) < 0.01);
    const error = metres(actual, toWgs84(anchor, 'regional'));
    assert.ok(error > 9 && error < 11, `Known reader limitation: ${error} m`);
  }
});

test('the upstream WKT fallback respects both embedded datum operations without changing EPSG:5514', async () => {
  for (const mode of ['czech', 'regional'] as const) {
    const { viewport } = await roundTrip('one', mode);
    const converters = await geoPdfCrsConverters(viewport.crs, async () => null, proj4); assert.ok(converters);
    assert.ok(metres(converters.crsToWgs84(...anchor), toWgs84(anchor, mode)) < 0.01);
  }
});
