import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, enToCrs, inverse, METERS_PER_POINT, onePoint, parameters, parseNumber, toEN, twoPoints } from '../src/transform';
import { datumLatLon, fromWgs84, toWgs84 } from '../src/crs';

const near = (a: number[], b: number[], tolerance = 1e-8) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < tolerance, `${a} != ${b}`));
test('survey and CAD represent the same point; EPSG:5513 official axes are X south/Y west', () => {
  const en = toEN(1043000, 742000, 'survey');
  near(en, toEN(-742000, -1043000, 'cad'));
  near(enToCrs(en, 5513), [1043000, 742000]);
  near(enToCrs(en, 5514), [-742000, -1043000]);
  assert.throws(() => toEN(-1043000, 742000, 'survey'));
  assert.throws(() => toEN(742000, -1043000, 'cad'));
});
test('one point anchors exactly and uses 72 physical points per inch', () => {
  const t = onePoint([100, 150], [-742000, -1043000], 500, 0);
  near(apply(t, [100, 150]), [-742000, -1043000]);
  near(apply(t, [172, 150]), [-742000 + 12.7, -1043000]);
  near(apply(t, [100, 78]), [-742000, -1043000 + 12.7]);
});
test('clockwise orientation is measured from S-JTSK grid north', () => {
  const t = onePoint([0, 0], [-742000, -1043000], 1000, 90);
  near(apply(t, [0, -72]), [-742000 + 25.4, -1043000]);
  near(apply(t, [72, 0]), [-742000, -1043000 - 25.4]);
});
test('two oblique point pairs recover scale/rotation and inverse over the whole sheet', () => {
  const original = onePoint([43, 51], [-742000, -1043000], 725, -37);
  const t = twoPoints([43, 51], [412, 731], apply(original, [43, 51]), apply(original, [412, 731]));
  near([parameters(t).scale, parameters(t).angle], [725, -37]);
  for (const point of [[0, 0], [842, 595], [43, 51]] as [number, number][]) {
    near(apply(t, point), apply(original, point));
    near(inverse(t, apply(t, point)), point);
  }
});
test('rejects empty, malformed, infinite and degenerate input', () => {
  for (const s of ['', ' ', '12,4.3', '1e999', 'NaN', '1m']) assert.throws(() => parseNumber(s));
  assert.equal(parseNumber('1 043 000,125'), 1043000.125);
  assert.equal(parseNumber('-7.42e5'), -742000);
  assert.throws(() => onePoint([0, 0], [0, 0], 0, 0));
  assert.throws(() => twoPoints([0, 0], [0, 0], [1, 1], [2, 2]));
  assert.throws(() => twoPoints([0, 0], [1, 0], [1, 1], [1, 1]));
  assert.throws(() => onePoint([NaN, 0], [0, 0], 500, 0));
  assert.equal(METERS_PER_POINT * 72, 0.0254);
});
test('WGS84 round trip and native-datum GPTS differ from WGS84', () => {
  const en: [number, number] = [-742000, -1043000];
  const ll = toWgs84(en);
  // Independent PROJ 9 / pyproj result using EPSG:5239.
  near(ll, [14.432438165449302, 50.08857182845803], 1e-8);
  assert.ok(ll[0] > 14 && ll[0] < 15 && ll[1] > 50 && ll[1] < 51);
  // Seven-parameter inverse is first-order; allow millimetres, far below its 1 m accuracy.
  near(fromWgs84(ll), en, 0.005);
  const [lat, lon] = datumLatLon(en);
  assert.ok(Math.hypot(lon - ll[0], lat - ll[1]) > 0.0001);
});
test('Czech map preview defaults to EPSG:5239 at the reported reference point', () => {
  // Independent PROJ EPSG:5239 result, including the coordinate-frame sign convention.
  near(toWgs84([-736628.616, -1043350.289]), [14.507474900648903, 50.09200413555422], 1e-8);
  near(toWgs84([-736545.492, -1043345.458]), [14.508616836132973, 50.09214820112802], 1e-8);
});
test('regional operation remains explicit and Czech-only operation rejects points outside its area', () => {
  near(toWgs84([-742000, -1043000], 'regional'), [14.432509941699898, 50.088647499910394], 1e-8);
  assert.throws(() => toWgs84([-200000, -1200000]), /limited to Czechia/);
  assert.doesNotThrow(() => toWgs84([-200000, -1200000], 'regional'));
});
