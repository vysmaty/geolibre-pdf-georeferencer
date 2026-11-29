import proj4 from 'proj4';
import type { Point } from './transform';

// Explicit definitions avoid modifying the host's shared EPSG registry.
export const KROVAK = '+proj=krovak +lat_0=49.5 +lon_0=24.8333333333333 +alpha=30.2881397527778 +k=0.9999 +x_0=0 +y_0=0 +ellps=bessel +units=m +no_defs';
export type MapDatumTransform = 'czech' | 'regional';
// EPSG:5239 is coordinate-frame; proj4 towgs84 uses position-vector rotations.
// Negate the EPSG rotation signs, not the translation or scale parameters.
export const TOWGS84 = {
  czech: [572.213, 85.334, 461.94, 4.9732, 1.529, 5.2484, 3.5378],
  regional: [589, 76, 480, 0, 0, 0, 0],
} as const;
export const KROVAK_WGS = KROVAK + ' +towgs84=' + TOWGS84.czech.join(',');
export const KROVAK_WGS_REGIONAL = KROVAK + ' +towgs84=' + TOWGS84.regional.join(',');
const converters = { czech: proj4(KROVAK_WGS, 'EPSG:4326'), regional: proj4(KROVAK_WGS_REGIONAL, 'EPSG:4326') };
const toDatum = proj4(KROVAK, '+proj=longlat +ellps=bessel +no_defs');

export function toWgs84(en: Point, mode: MapDatumTransform = 'czech'): Point {
  const result = converters[mode].forward(en) as Point;
  if (!result.every(Number.isFinite) || Math.abs(result[0]) > 180 || Math.abs(result[1]) > 85) {
    throw new Error('Coordinates are outside the supported map area.');
  }
  if (mode === 'czech' && (result[0] < 12.09 || result[0] > 18.86 || result[1] < 48.58 || result[1] > 51.06)) {
    throw new Error('EPSG:5239 is limited to Czechia. Select the Czechia/Slovakia map transformation for this location.');
  }
  return result;
}
export function fromWgs84(ll: Point, mode: MapDatumTransform = 'czech'): Point { return converters[mode].inverse(ll) as Point; }
/** GeoPDF GPTS MUST be latitude/longitude on S-JTSK, without a WGS84 datum shift. */
export function datumLatLon(en: Point): Point {
  const [lon, lat] = toDatum.forward(en);
  return [lat, lon];
}

export function wkt(crs: 5513 | 5514, datumTransform: MapDatumTransform = 'czech'): string {
  return 'PROJCS["S-JTSK / Krovak' + (crs === 5514 ? ' East North' : '') + '",' +
    'GEOGCS["S-JTSK",DATUM["System_of_the_Unified_Trigonometrical_Cadastral_Network",' +
    'SPHEROID["Bessel 1841",6377397.155,299.1528128],TOWGS84[' + TOWGS84[datumTransform].join(',') + ']],PRIMEM["Greenwich",0],' +
    'UNIT["degree",0.0174532925199433],AUTHORITY["EPSG","4156"]],' +
    'PROJECTION["Krovak"],PARAMETER["latitude_of_center",49.5],' +
    'PARAMETER["longitude_of_center",24.8333333333333],PARAMETER["azimuth",30.2881397527778],' +
    'PARAMETER["pseudo_standard_parallel_1",78.5],PARAMETER["scale_factor",0.9999],' +
    'PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1],' +
    (crs === 5514 ? 'AXIS["Easting",EAST],AXIS["Northing",NORTH],' : 'AXIS["Southing",SOUTH],AXIS["Westing",WEST],') +
    'AUTHORITY["EPSG","' + crs + '"]]';
}
