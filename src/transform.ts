/** PDF display coordinates are physical points (1/72 inch), x right, y down. */
export type Point = [number, number];
export type Notation = 'survey' | 'cad';
export type Crs = 5513 | 5514;
export interface Similarity { a: number; b: number; e: number; n: number }
export const METERS_PER_POINT = 0.0254 / 72;

export function finite(...values: number[]): void {
  if (!values.every(Number.isFinite)) throw new Error('All coordinates and parameters must be finite.');
}

/** The notation is independent of the output EPSG code; internal space is EN. */
export function toEN(first: number, second: number, notation: Notation): Point {
  finite(first, second);
  if (notation === 'survey') {
    if (first <= 0 || second <= 0) throw new Error('Survey X (south) and Y (west) must be positive.');
    return [-second, -first];
  }
  if (first >= 0 || second >= 0) throw new Error('CAD E (−Y) and N (−X) must be negative in S-JTSK.');
  return [first, second];
}

/** EPSG:5513 official order = southing X, westing Y; 5514 = easting, northing. */
export function enToCrs([e, n]: Point, crs: Crs): Point {
  finite(e, n);
  return crs === 5513 ? [-n, -e] : [e, n];
}

export function onePoint(source: Point, target: Point, scale: number, angle: number): Similarity {
  finite(...source, ...target, scale, angle);
  if (scale <= 0) throw new Error('Scale denominator must be positive.');
  const m = scale * METERS_PER_POINT;
  const theta = angle * Math.PI / 180;
  const a = m * Math.cos(theta), b = -m * Math.sin(theta);
  return { a, b, e: target[0] - a * source[0] - b * source[1],
    n: target[1] - b * source[0] + a * source[1] };
}

/** Similarity, no shear: two exact pairs determine scale and clockwise grid angle. */
export function twoPoints(p: Point, q: Point, pEN: Point, qEN: Point): Similarity {
  finite(...p, ...q, ...pEN, ...qEN);
  const dx = q[0] - p[0], dy = q[1] - p[1];
  const de = qEN[0] - pEN[0], dn = qEN[1] - pEN[1];
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-8 || Math.hypot(de, dn) < 1e-6) throw new Error('The two points must be distinct.');
  const a = (de * dx - dn * dy) / d2, b = (de * dy + dn * dx) / d2;
  return { a, b, e: pEN[0] - a * p[0] - b * p[1], n: pEN[1] - b * p[0] + a * p[1] };
}

export function apply(t: Similarity, [x, y]: Point): Point {
  return [t.e + t.a * x + t.b * y, t.n + t.b * x - t.a * y];
}

export function inverse(t: Similarity, [e, n]: Point): Point {
  const det = t.a * t.a + t.b * t.b;
  if (!(det > 0)) throw new Error('Degenerate transform.');
  return [(t.a * (e - t.e) + t.b * (n - t.n)) / det,
    (t.b * (e - t.e) - t.a * (n - t.n)) / det];
}

export function parameters(t: Similarity): { scale: number; angle: number } {
  return { scale: Math.hypot(t.a, t.b) / METERS_PER_POINT,
    angle: Math.atan2(-t.b, t.a) * 180 / Math.PI };
}

export function parseNumber(text: string): number {
  const trimmed = text.trim().replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    throw new Error('Enter a number (decimal comma or dot).');
  }
  const value = Number(trimmed);
  finite(value);
  return value;
}
