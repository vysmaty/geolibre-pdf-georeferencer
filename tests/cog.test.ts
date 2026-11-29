import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { fromArrayBuffer } from 'geotiff';
import initWhitebox from 'whitebox-wasm';
import initTiler from 'cog-tiler-wasm/wasm';
import { openCog } from 'cog-tiler-wasm';
import { cogGrid, encodeCog } from '../src/cog';
import { apply, onePoint } from '../src/transform';
import { toWgs84 } from '../src/crs';

test('north-up COG reopens in the actual WASM reader, retains black ink, transparent margins and overviews', async () => {
  await initWhitebox({ module_or_path: await readFile('node_modules/whitebox-wasm/whitebox_wasm_bg.wasm') });
  await initTiler({ module_or_path: await readFile('node_modules/cog-tiler-wasm/cog_tiler_wasm_bg.wasm') });
  const width = 620, height = 420;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  // A wide black control target at the source centre must never become NoData.
  for (let y = 190; y < 230; y++) for (let x = 290; x < 330; x++) {
    const i = (y * width + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0;
  }
  for (let y = 190; y < 230; y++) for (let x = 210; x < 250; x++) {
    const i = (y * width + x) * 4; data[i] = 240; data[i + 1] = 180; data[i + 2] = 50;
  }
  const transform = onePoint([310, 210], [-736550, -1043400], 500, 37);
  const grid = cogGrid({ width, height, data }, width, height,
    transform, 'czech');
  assert.equal(grid.geoTransform[2], 0); assert.equal(grid.geoTransform[4], 0);
  assert.ok(grid.geoTransform[1] > 0 && grid.geoTransform[5] < 0);
  assert.ok(grid.data.some(Number.isNaN));
  const bytes = await encodeCog(grid, await readFile('node_modules/geolibre-wasm/geolibre_wasm_bg.wasm'));
  const tiff = await fromArrayBuffer(bytes.buffer as ArrayBuffer), image = await tiff.getImage();
  assert.equal(image.getGeoKeys()?.ProjectedCSTypeGeoKey, 3857);
  assert.ok(image.isTiled); assert.ok(await tiff.getImageCount() > 1);
  assert.equal(image.fileDirectory.getValue('Compression'), 8);
  for (let i = 0; i < await tiff.getImageCount(); i++) {
    assert.equal((await tiff.getImage(i)).fileDirectory.getValue('PhotometricInterpretation'), 2);
  }
  const source = await openCog(bytes);
  assert.equal(source.mode, '3857'); assert.ok(source.levels.length > 1);
  const control = await source.point(...toWgs84([-736550, -1043400]));
  assert.ok(!control.outside); assert.deepEqual(control.values, [0, 0, 0]);
  const colour = await source.point(...toWgs84(apply(transform, [230, 210])));
  assert.ok(colour.values.every((v, i) => Math.abs(v - [240, 180, 50][i] / 255) < 1e-6));
  const rendered = await source.preview({ maxSize: 620 });
  let transparent = 0, black = 0;
  for (let i = 0; i < rendered.rgba.length; i += 4) {
    if (rendered.rgba[i + 3] === 0) transparent++;
    else if (rendered.rgba[i] === 0 && rendered.rgba[i + 1] === 0 && rendered.rgba[i + 2] === 0) black++;
  }
  assert.ok(transparent > 0); assert.ok(black > 0);
});
