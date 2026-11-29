import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import initWhitebox from 'whitebox-wasm';
import initTiler from 'cog-tiler-wasm/wasm';
import { openCog } from 'cog-tiler-wasm';
const root = resolve(import.meta.dirname, '..'), bin = process.env.GDAL_BIN;
if (!bin) throw new Error('Set GDAL_BIN and run test:browser first.');
await initWhitebox({ module_or_path: await readFile(resolve(root, 'node_modules/whitebox-wasm/whitebox_wasm_bg.wasm')) });
await initTiler({ module_or_path: await readFile(resolve(root, 'node_modules/cog-tiler-wasm/cog_tiler_wasm_bg.wasm')) });
const results = [];
for (const c of JSON.parse(await readFile(resolve(root, 'test-results/cog-cases.json'), 'utf8'))) {
  const file = resolve(root, c.file), bytes = await readFile(file);
  const infoRun = spawnSync(join(bin, process.platform === 'win32' ? 'gdalinfo.exe' : 'gdalinfo'), ['-json', file], { encoding: 'utf8' });
  assert.equal(infoRun.status, 0, infoRun.stderr); assert.equal(infoRun.stderr.trim(), '');
  const info = JSON.parse(infoRun.stdout);
  assert.equal(info.stac['proj:epsg'], 3857);
  assert.equal(info.geoTransform[2], 0); assert.equal(info.geoTransform[4], 0);
  assert.ok(Math.max(...info.size) <= 2600);
  assert.deepEqual(info.bands.map(b => b.colorInterpretation), ['Red', 'Green', 'Blue']);
  assert.ok(info.bands.every(b => b.type === 'Float32' && b.overviews?.length > 0));
  const python = process.env.GDAL_PYTHON ?? resolve(bin, '../../python.exe');
  const validate = spawnSync(python, ['-c',
    'from osgeo import gdal; from osgeo_utils.samples.validate_cloud_optimized_geotiff import validate; import sys,json; gdal.UseExceptions(); w,e,d=validate(sys.argv[1],full_check=True); print(json.dumps({"warnings":w,"errors":e,"details":d}))', file], { encoding: 'utf8' });
  assert.equal(validate.status, 0, validate.stderr); assert.equal(validate.stderr.trim(), '');
  const validation = JSON.parse(validate.stdout);
  assert.deepEqual(validation.errors, []); assert.deepEqual(validation.warnings, []);
  const source = await openCog(new Uint8Array(bytes));
  assert.equal(source.mode, '3857'); assert.ok(source.levels.length > 1);
  const point = await source.point(...c.controlWgs84);
  assert.ok(!point.outside); assert.deepEqual(point.values, [0, 0, 0], 'The black PDF target did not land at its calibrated coordinates');
  const preview = await source.preview({ maxSize: 512 });
  let transparent = 0, opaque = 0;
  for (let i = 3; i < preview.rgba.length; i += 4) {
    if (preview.rgba[i] === 0) transparent++; else opaque++;
  }
  assert.ok(transparent > 0 && opaque > 0);
  results.push({ ...c, epsg: 3857, size: info.size, compression: source.info().compression,
    overviews: source.levels.length - 1, gdalCogValidation: validation, wasmControlValues: point.values,
    transparentPreviewPixels: transparent, opaquePreviewPixels: opaque });
}
assert.equal(results.length, 2);
await writeFile(resolve(root, 'docs/cog-check-result.json'), JSON.stringify({ time: new Date().toISOString(), results }, null, 2));
console.log('PASS: 2 COGs validated with full GDAL checks and actual WASM rendering, black control targets and transparent margins.');
