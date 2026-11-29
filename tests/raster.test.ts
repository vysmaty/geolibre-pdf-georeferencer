import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromArrayBuffer } from 'geotiff';
import { strFromU8, unzipSync } from 'fflate';
import { geoTiff, pngBundle, rasterTransform, worldFile } from '../src/raster';
import { onePoint, twoPoints } from '../src/transform';
import { TOWGS84 } from '../src/crs';

test('rotated raster pixels retain colours, alpha, full affine matrix and both S-JTSK CRS codes', async () => {
  const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 255, 0, 17, 29, 53, 255]);
  for (const crs of [5513, 5514] as const) {
    const gt = rasterTransform(2, 2, 144, 144, onePoint([0, 0], [-742000, -1043000], 500, 30), crs);
    const bytes = geoTiff(pixels, 2, 2, gt, crs);
    const image = await (await fromArrayBuffer(bytes.buffer as ArrayBuffer)).getImage();
    const keys = image.getGeoKeys(); assert.ok(keys);
    assert.equal(keys.ProjectedCSTypeGeoKey, crs);
    assert.equal(keys.GTRasterTypeGeoKey, 1);
    assert.deepEqual(Array.from(keys.GeogTOWGS84GeoKey as Float64Array), [...TOWGS84.czech]);
    assert.deepEqual(Array.from(await image.readRasters({ interleave: true })), Array.from(pixels));
    const [c, a, b, f, d, e] = gt;
    assert.deepEqual(Array.from(image.fileDirectory.getValue('ModelTransformation') as number[]),
      [a, b, 0, c, d, e, 0, f, 0, 0, 1, 0, 0, 0, 0, 1]);
    assert.equal(image.fileDirectory.getValue('ModelPixelScale'), undefined);
    assert.equal(image.fileDirectory.getValue('ModelTiepoint'), undefined);
    assert.equal(keys.GeographicTypeGeoKey, undefined);
  }
});

test('pixel edges and centres follow the PDF point transform without half-pixel shifts', () => {
  const transform = twoPoints([100, 200], [172, 200], [-742000, -1043000], [-741987.3, -1043000]);
  const gt = rasterTransform(300, 400, 600, 800, transform, 5514);
  const at = (x: number, y: number) => [gt[0] + x * gt[1] + y * gt[2], gt[3] + x * gt[4] + y * gt[5]];
  assert.ok(Math.hypot(at(50, 100)[0] + 742000, at(50, 100)[1] + 1043000) < 1e-7);
  assert.ok(Math.hypot(at(86, 100)[0] + 741987.3, at(86, 100)[1] + 1043000) < 1e-7);
  const [a, d, b, e, c, f] = worldFile(gt).trim().split('\n').map(Number);
  assert.deepEqual([a, d, b, e], [gt[1], gt[4], gt[2], gt[5]]);
  assert.deepEqual([c, f], at(0.5, 0.5));
});

test('PNG ZIP contains original pixels, rotated world file and CRS readable without plugin state', () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  const gt = rasterTransform(2, 3, 4, 6, onePoint([0, 0], [-742000, -1043000], 500, 17), 5513);
  const files = unzipSync(pngBundle(png, 'výkres-p1-EPSG5513', gt, 5513));
  assert.equal(Object.keys(files).length, 4);
  assert.deepEqual(files['výkres-p1-EPSG5513.png'], png);
  assert.equal(strFromU8(files['výkres-p1-EPSG5513.pgw']), worldFile(gt));
  assert.match(strFromU8(files['výkres-p1-EPSG5513.prj']), /AUTHORITY\["EPSG","5513"\]/);
  assert.match(strFromU8(files['výkres-p1-EPSG5513.png.aux.xml']), /dataAxisToSRSAxisMapping="1,2"/);
  assert.throws(() => rasterTransform(0, 3, 4, 6, onePoint([0, 0], [-742000, -1043000], 500, 0), 5514));
});
