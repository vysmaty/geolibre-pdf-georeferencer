import assert from 'node:assert/strict';
import { test } from 'node:test';
import proj4 from 'proj4';
import { KROVAK_WGS_REGIONAL, TOWGS84, datumLatLon, toWgs84, wkt } from '../src/crs';
import { exportGeoPdf } from '../src/geopdf';
import { onePoint } from '../src/transform';
import { applyUserToCrs, fitViewportTransform, readGeoPdfPages } from '../vendor/host/georef';
import { geoPdfCrsConverters as original } from '../vendor/host/crs-original';
import { geoPdfCrsConverters as patched } from '../vendor/host/crs-with-towgs84';
import { fixture } from './fixture';

const point: [number, number] = [-736550, -1043400];
const near = (actual: number[], expected: number[], tolerance = 1e-9) => {
  actual.forEach((n, i) => assert.ok(Math.abs(n - expected[i]) < tolerance, `${actual} != ${expected}`));
};
test('WKT embeds position-vector TOWGS84 for the selected operation and retains the CRS authority', () => {
  for (const crs of [5513, 5514] as const) for (const mode of ['czech', 'regional'] as const) {
    const text = wkt(crs, mode);
    assert.ok(text.includes(`TOWGS84[${TOWGS84[mode].join(',')}]`));
    assert.ok(text.endsWith(`AUTHORITY["EPSG","${crs}"]]`));
    assert.ok(!text.includes('"EPSG","5239"'));
    near(proj4(text, 'EPSG:4326').forward(point), toWgs84(point, mode));
  }
  // Independent PROJ reference already used by the map's regression test.
  near(proj4(wkt(5514), 'EPSG:4326').forward(point), [14.508657446123866, 50.09165682871063]);
});

test('GeoPDF stores the selected operation without changing GPTS or EPSG:5513/5514', async () => {
  const bytes = await fixture();
  const geometry = { box: [10, 20, 590, 820] as [number, number, number, number],
    pdfToDisplay: (x: number, y: number): [number, number] => [(x - 10) * 2, (820 - y) * 2] };
  for (const crs of [5513, 5514] as const) {
    const viewports = [];
    for (const mode of ['czech', 'regional'] as const) {
      const output = await exportGeoPdf(bytes, 0, geometry, onePoint([0, 0], point, 500, 17), crs,
        { mapDatumTransform: mode });
      const viewport = readGeoPdfPages(output)[0].viewports[0];
      assert.equal(viewport.crs.epsg, crs);
      assert.equal(viewport.crs.wkt, wkt(crs, mode));
      const converter = await patched(viewport.crs, async () => KROVAK_WGS_REGIONAL, proj4);
      assert.ok(converter);
      const fitted = fitViewportTransform(viewport, converter.latLonToCrs); assert.ok(fitted);
      near(converter.crsToWgs84(...applyUserToCrs(fitted, 10, 820)), toWgs84(point, mode));
      viewports.push(viewport);
    }
    assert.deepEqual(viewports[0].gpts, viewports[1].gpts);
  }
});

test('host patch honors embedded TOWGS84 before EPSG and preserves native-datum GPTS', async () => {
  for (const crs of [5513, 5514] as const) {
    const definition = { geographic: false, epsg: crs, wkt: wkt(crs) };
    const before = await original(definition, async () => KROVAK_WGS_REGIONAL, proj4);
    let lookups = 0;
    const after = await patched(definition, async () => { lookups++; return KROVAK_WGS_REGIONAL; }, proj4);
    assert.ok(before && after);
    assert.equal(lookups, 0);
    const [lat, lon] = datumLatLon(point);
    const native = after.latLonToCrs(lat, lon);
    near(native, point, 1e-6);
    near(after.crsToWgs84(...native), toWgs84(point));
    // The seven-parameter inverse is first order, as in the existing map test.
    near(after.wgs84ToCrs(...after.crsToWgs84(...native)), point, 0.005);
    const old = before.crsToWgs84(...native), corrected = after.crsToWgs84(...native);
    const shift = Math.hypot((old[0] - corrected[0]) * Math.cos(corrected[1] * Math.PI / 180), old[1] - corrected[1]) * 111320;
    assert.ok(shift > 9 && shift < 11, `${shift} m`);
  }
});

test('host patch retains EPSG defaults for plain WKT and falls back for invalid WKT or failed lookup', async () => {
  const crs = { geographic: false, epsg: 5514, wkt: wkt(5514).replace(/,TOWGS84\[[^\]]+\]/, '') };
  const plain = await patched(crs, async () => KROVAK_WGS_REGIONAL, proj4); assert.ok(plain);
  near(plain.crsToWgs84(...point), toWgs84(point, 'regional'));
  const malformed = await patched({ ...crs, wkt: 'PROJCS[broken,TOWGS84[1,2,3]]' }, async () => KROVAK_WGS_REGIONAL, proj4);
  assert.ok(malformed); near(malformed.crsToWgs84(...point), toWgs84(point, 'regional'));
  const fallback = await patched(crs, async () => { throw new Error('Unresolvable EPSG'); }, proj4);
  assert.ok(fallback);
  assert.equal(await patched({ geographic: false, epsg: null, wkt: null }, async () => null, proj4), null);
});
