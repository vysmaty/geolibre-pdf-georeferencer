import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';
const root = resolve(import.meta.dirname, '..');
if (!process.env.GDAL_BIN) throw new Error('Set GDAL_BIN and run test:browser first.');
const cases = JSON.parse(await readFile(resolve(root, 'test-results/raster-cases.json'), 'utf8'));
const results = [];
const checksums = new Map();
for (const c of cases) {
  let file = resolve(root, c.file);
  if (c.format === 'png') {
    const dir = resolve(root, `test-results/raster-${c.method}-${c.crs}`);
    await mkdir(dir, { recursive: true });
    for (const [name, bytes] of Object.entries(unzipSync(await readFile(file)))) {
      assert.ok(!/[\\/]/.test(name));
      await writeFile(join(dir, name), bytes);
      if (name.endsWith('.png')) file = join(dir, name);
    }
  }
  const command = join(process.env.GDAL_BIN, process.platform === 'win32' ? 'gdalinfo.exe' : 'gdalinfo');
  const result = spawnSync(command, ['-json', '-checksum', file], { encoding: 'utf8', timeout: 60000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr.trim(), '');
  const info = JSON.parse(result.stdout);
  assert.equal(info.stac['proj:epsg'], c.crs);
  assert.deepEqual(info.size, [c.width, c.height]);
  // Chromium's PNG encoder omits alpha when every pixel is opaque. RGB then
  // has exactly the same appearance as RGBA with alpha=255 in the GeoTIFF.
  assert.ok(info.bands.length === 4 || (c.format === 'png' && info.bands.length === 3));
  if (info.bands.length === 4) assert.equal(info.bands[3].colorInterpretation, 'Alpha');
  // Independent control-point arithmetic, never the plugin's raster helpers.
  const a = c.method === 'one' ? 500 * 0.0254 / 72 * Math.cos(17 * Math.PI / 180) : 125 / 600;
  const b = c.method === 'one' ? -500 * 0.0254 / 72 * Math.sin(17 * Math.PI / 180) : -25 / 600;
  let maxErrorMeters = 0;
  for (const [u, v] of [[0, 0], [100, 200], [400, 500], [c.displayWidth, c.displayHeight], [c.displayWidth / 2, c.displayHeight / 2]]) {
    const e = -742000 + a * (u - 100) + b * (v - 200);
    const n = -1043000 + b * (u - 100) - a * (v - 200);
    const expected = c.crs === 5514 ? [e, n] : [-n, -e];
    const col = u / c.displayWidth * c.width, row = v / c.displayHeight * c.height, gt = info.geoTransform;
    const actual = [gt[0] + col * gt[1] + row * gt[2], gt[3] + col * gt[4] + row * gt[5]];
    const error = Math.hypot(actual[0] - expected[0], actual[1] - expected[1]);
    assert.ok(error < 0.001, `${c.file}: ${error} m`);
    maxErrorMeters = Math.max(maxErrorMeters, error);
  }
  const sum = info.bands.slice(0, 3).map(band => band.checksum);
  const key = `${c.method}-${c.crs}`;
  if (checksums.has(key)) assert.deepEqual(sum, checksums.get(key), 'PNG and GeoTIFF pixels differ');
  else checksums.set(key, sum);
  results.push({ ...c, maxErrorMeters, pixelChecksums: sum, epsg: info.stac['proj:epsg'] });
}
assert.equal(results.length, 8);
await writeFile(resolve(root, 'docs/raster-check-result.json'), JSON.stringify({ time: new Date().toISOString(), results }, null, 2));
console.log(`PASS: ${results.length} independent GDAL raster checks (CRS, rotation, control points, pixel colours and alpha).`);
