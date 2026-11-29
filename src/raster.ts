import { writeArrayBuffer } from 'geotiff';
import { strToU8, zipSync } from 'fflate';
import { TOWGS84, wkt, type MapDatumTransform } from './crs';
import { apply, enToCrs, finite, type Crs, type Similarity } from './transform';

/** Pixel edges, in the selected S-JTSK axes: x=C+A*col+B*row, y=F+D*col+E*row. */
export function rasterTransform(width: number, height: number, displayWidth: number, displayHeight: number,
  transform: Similarity, crs: Crs): [number, number, number, number, number, number] {
  finite(width, height, displayWidth, displayHeight);
  if (Math.min(width, height, displayWidth, displayHeight) <= 0) throw new Error('Invalid raster dimensions.');
  const origin = enToCrs(apply(transform, [0, 0]), crs);
  const right = enToCrs(apply(transform, [displayWidth / width, 0]), crs);
  const down = enToCrs(apply(transform, [0, displayHeight / height]), crs);
  return [origin[0], right[0] - origin[0], down[0] - origin[0], origin[1], right[1] - origin[1], down[1] - origin[1]];
}
export type RasterTransform = ReturnType<typeof rasterTransform>;

export function geoTiff(pixels: Uint8ClampedArray, width: number, height: number, gt: RasterTransform, crs: Crs,
  datumTransform: MapDatumTransform = 'czech'): Uint8Array {
  if (pixels.length !== width * height * 4) throw new Error('Invalid RGBA raster.');
  const [c, a, b, f, d, e] = gt;
  const metadata = {
    width, height, BitsPerSample: [8, 8, 8, 8], SamplesPerPixel: 4,
    PhotometricInterpretation: 2, ExtraSamples: [2],
    GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: crs,
    // GeoTIFF.js knows key 2062 but omits its writer value type. Supply the
    // standard directory explicitly so the seven DOUBLEs are not dropped.
    GeoKeyDirectory: [1, 1, 0, 4, 1024, 0, 1, 1, 1025, 0, 1, 1, 2062, 34736, 7, 0, 3072, 0, 1, crs],
    GeoDoubleParams: [...TOWGS84[datumTransform]],
    ModelTransformation: [a, b, 0, c, d, e, 0, f, 0, 0, 1, 0, 0, 0, 0, 1],
  };
  return new Uint8Array(writeArrayBuffer(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), metadata));
}

export function worldFile([c, a, b, f, d, e]: RasterTransform): string {
  // World files locate pixel centres; GeoTIFF's PixelIsArea locates edges.
  return [a, d, b, e, c + (a + b) / 2, f + (d + e) / 2].map(n => n.toPrecision(17)).join('\n') + '\n';
}
export function pngBundle(png: Uint8Array, basename: string, gt: RasterTransform, crs: Crs,
  datumTransform: MapDatumTransform = 'czech'): Uint8Array {
  const projection = wkt(crs, datumTransform);
  const xml = projection.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return zipSync({
    [`${basename}.png`]: [png, { level: 0 }],
    [`${basename}.pgw`]: strToU8(worldFile(gt)),
    [`${basename}.prj`]: strToU8(projection + '\n'),
    [`${basename}.png.aux.xml`]: strToU8(`<PAMDataset><SRS dataAxisToSRSAxisMapping="1,2">${xml}</SRS></PAMDataset>\n`),
  }, { level: 9 });
}
