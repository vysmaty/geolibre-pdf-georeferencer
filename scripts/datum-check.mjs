import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { fromArrayBuffer } from 'geotiff';
import { strFromU8, unzipSync } from 'fflate';
import proj4 from 'proj4';
const root = resolve(import.meta.dirname, '..');
if (!process.env.GDAL_BIN) throw new Error('Set GDAL_BIN and run examples, test:browser and test:gdal first.');
const parameters = {
  czech: [572.213, 85.334, 461.94, 4.9732, 1.529, 5.2484, 3.5378],
  regional: [589, 76, 480, 0, 0, 0, 0],
};
const krovak = '+proj=krovak +lat_0=49.5 +lon_0=24.8333333333333 +alpha=30.2881397527778 +k=0.9999 +ellps=bessel +units=m';
function run(command, args, input) {
  const r = spawnSync(join(process.env.GDAL_BIN, command + (process.platform === 'win32' ? '.exe' : '')), args,
    { cwd: root, input, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr.trim(), ''); return r.stdout;
}
const results = [];
function checkWkt(text, crs, mode) {
  assert.deepEqual(text.match(/TOWGS84\[([^\]]+)\]/)[1].split(',').map(Number), parameters[mode]);
  const sourcePoint = crs === 5513 ? [1043400, 736550] : [-736550, -1043400];
  const input = sourcePoint.join(' ') + '\n';
  // GDAL can strip TOWGS84 and replace an equivalent authority-coded CRS.
  // Test its documented explicit-definition mode; record defaults separately.
  const actual = run('gdaltransform', ['--config', 'OSR_STRIP_TOWGS84', 'NO', '--config', 'OGR_CT_PREFER_OFFICIAL_SRS_DEF', 'NO',
    '-s_srs', text, '-t_srs', 'EPSG:4326'], input).trim().split(/\s+/).slice(0, 2).map(Number);
  const automatic = run('gdaltransform', ['-s_srs', text, '-t_srs', 'EPSG:4326'], input).trim().split(/\s+/).slice(0, 2).map(Number);
  const expected = proj4(krovak + ' +towgs84=' + parameters[mode].join(','), 'EPSG:4326').forward([-736550, -1043400]);
  assert.ok(actual.every((value, i) => Math.abs(value - expected[i]) < 1e-8), `${crs}/${mode}: ${actual} != ${expected}`);
  if (mode === 'czech') assert.ok(Math.abs(actual[0] - 14.508657446123866) < 1e-8 && Math.abs(actual[1] - 50.09165682871063) < 1e-8);
  return { wgs84WithTowgs84Retained: actual, defaultWgs84: automatic,
    defaultMatchesRequestedOperation: automatic.every((value, i) => Math.abs(value - expected[i]) < 1e-8) };
}
for (const crs of [5513, 5514]) {
  const file = `examples/situace-test-${crs}.pdf`;
  const pdf = await PDFDocument.load(await readFile(resolve(root, file)));
  const gcs = pdf.getPage(0).node.lookup(PDFName.of('VP'), PDFArray).lookup(0, PDFDict)
    .lookup(PDFName.of('Measure'), PDFDict).lookup(PDFName.of('GCS'), PDFDict);
  assert.equal(gcs.lookup(PDFName.of('EPSG')).asNumber(), crs);
  const text = gcs.lookup(PDFName.of('WKT')).decodeText();
  const wgs84 = checkWkt(text, crs, 'czech');
  const info = JSON.parse(run('gdalinfo', ['-json', file]));
  results.push({ file, crs, mode: 'czech', wgs84FromEmbeddedWkt: wgs84,
    gdalDatasetRetainsOperation: /BOUNDCRS|TOWGS84/.test(info.coordinateSystem.wkt) });
}
for (const c of JSON.parse(await readFile(resolve(root, 'test-results/raster-cases.json'), 'utf8'))) {
  const bytes = await readFile(resolve(root, c.file));
  if (c.format === 'tif') {
    const image = await (await fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).getImage();
    assert.equal(image.getGeoKeys().ProjectedCSTypeGeoKey, c.crs);
    assert.deepEqual(Array.from(image.getGeoKeys().GeogTOWGS84GeoKey), parameters[c.datumTransform]);
    results.push({ file: c.file, crs: c.crs, mode: c.datumTransform, geogTowgs84Key: true });
  } else {
    const entries = unzipSync(bytes), name = Object.keys(entries).find(n => n.endsWith('.prj'));
    const text = strFromU8(entries[name]);
    const wgs84 = checkWkt(text, c.crs, c.datumTransform);
    assert.ok(strFromU8(entries[name.replace(/\.prj$/, '.png.aux.xml')]).includes(`TOWGS84[${parameters[c.datumTransform].join(',')}]`));
    results.push({ file: c.file, crs: c.crs, mode: c.datumTransform, wgs84FromEmbeddedWkt: wgs84 });
  }
}
assert.equal(results.length, 10);
await writeFile(resolve(root, 'docs/datum-check-result.json'), JSON.stringify({ time: new Date().toISOString(),
  epsg5239ProjDefinition: run('projinfo', ['-k', 'operation', 'EPSG:5239', '-o', 'PROJ']).trim(), results }, null, 2));
console.log('PASS: 10 embedded datum definitions, GDAL WKT transforms, unchanged CRS codes; PDF reader precedence recorded explicitly.');
