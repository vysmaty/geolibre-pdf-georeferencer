import init, { CogBuilder } from 'geolibre-wasm';
import { fromWgs84, toWgs84, type MapDatumTransform } from './crs';
import { apply, inverse, type Similarity } from './transform';
import { planMercatorWarp, warpToMercator, type RgbaImage } from '../vendor/mercator-warp';
import { cogLayout } from './cog-layout';

/** A north-up float RGB grid in [0,1]. NaN is outside the PDF, never black ink. */
export function cogGrid(source: RgbaImage, displayWidth: number, displayHeight: number,
  transform: Similarity, datumTransform: MapDatumTransform) {
  const plan = planMercatorWarp(source.width, source.height, (x, y) => toWgs84(apply(transform,
    [x * displayWidth / source.width, y * displayHeight / source.height]), datumTransform), 2600);
  const warped = warpToMercator(source, plan, (lng, lat) => {
    const p = inverse(transform, fromWgs84([lng, lat], datumTransform));
    return [p[0] * source.width / displayWidth, p[1] * source.height / displayHeight];
  });
  const data = new Float32Array(plan.width * plan.height * 3).fill(NaN);
  for (let pixel = 0; pixel < plan.width * plan.height; pixel++) {
    if (warped.data[pixel * 4 + 3] === 0) continue;
    for (let band = 0; band < 3; band++) data[pixel * 3 + band] = warped.data[pixel * 4 + band] / 255;
  }
  const [minX, minY, maxX, maxY] = plan.extent;
  return { width: plan.width, height: plan.height, data,
    geoTransform: [minX, (maxX - minX) / plan.width, 0, maxY, 0, -(maxY - minY) / plan.height] };
}

export async function encodeCog(grid: ReturnType<typeof cogGrid>, wasmBytes: Uint8Array): Promise<Uint8Array> {
  await init({ module_or_path: wasmBytes });
  const builder = new CogBuilder(grid.width, grid.height, 3);
  try {
    builder.set_epsg(3857);
    builder.set_geo_transform(grid.geoTransform);
    builder.set_tile_size(512);
    builder.set_compression('deflate');
    builder.set_nodata(NaN);
    // Explicit levels keep the coarsest overview within a single 512px tile.
    const levels = [];
    for (let factor = 2; Math.max(grid.width, grid.height) / (factor / 2) > 512; factor *= 2) levels.push(factor);
    builder.set_overview_levels(levels);
    return cogLayout(builder.write_f32(grid.data));
  } finally { builder.free(); }
}
