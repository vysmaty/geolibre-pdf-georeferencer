import type { Point } from './transform';
type Matrix = [number, number, number, number, number, number];
const identity = (): Matrix => [1, 0, 0, 1, 0, 0];
function multiply(m: Matrix, t: number[]): Matrix {
  return [m[0] * t[0] + m[2] * t[1], m[1] * t[0] + m[3] * t[1],
    m[0] * t[2] + m[2] * t[3], m[1] * t[2] + m[3] * t[3],
    m[0] * t[4] + m[2] * t[5] + m[4], m[1] * t[4] + m[3] * t[5] + m[5]];
}
type Codes = Record<'save' | 'restore' | 'transform' | 'constructPath' | 'paintFormXObjectBegin' |
  'paintFormXObjectEnd' | 'beginGroup' | 'endGroup' | 'beginMarkedContent' | 'beginMarkedContentProps' | 'endMarkedContent', number>;

/** PDF.js 6.5.438 DrawOPS buffer: M=0, L=1, cubic=2, quadratic=3, Z=4.
 * Derived from the pinned worker source, not the obsolete OPS.moveTo buffer format.
 * Endpoints and straight segment midpoints only. No raster/text/intersection snapping.
 */
export function extractSnapPoints(list: { fnArray: number[]; argsArray: unknown[][] }, ops: Codes,
  toDisplay: (x: number, y: number) => Point, isVisible: (data: unknown) => boolean = () => true): Point[] {
  let matrix = identity();
  const stack: Matrix[] = [];
  const visible = [true];
  const points: Point[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number) => {
    const point = toDisplay(matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]);
    const key = point.map(v => v.toFixed(4)).join(',');
    if (point.every(Number.isFinite) && !seen.has(key)) { seen.add(key); points.push(point); }
  };
  for (let k = 0; k < list.fnArray.length; k++) {
    const fn = list.fnArray[k], args = list.argsArray[k];
    if (fn === ops.beginMarkedContent || fn === ops.beginMarkedContentProps) {
      visible.push(visible.at(-1)! && (fn !== ops.beginMarkedContentProps || args[0] !== 'OC' || isVisible(args[1])));
    } else if (fn === ops.endMarkedContent) { if (visible.length > 1) visible.pop(); }
    else if (fn === ops.save || fn === ops.paintFormXObjectBegin || fn === ops.beginGroup) {
      stack.push([...matrix]);
      const transform = fn === ops.beginGroup ? (args[0] as { matrix?: number[] })?.matrix :
        fn === ops.paintFormXObjectBegin ? args[0] as number[] : null;
      if (transform?.length === 6) matrix = multiply(matrix, Array.from(transform));
    } else if (fn === ops.restore || fn === ops.paintFormXObjectEnd || fn === ops.endGroup) matrix = stack.pop() ?? identity();
    else if (fn === ops.transform) matrix = multiply(matrix, args as number[]);
    else if (fn === ops.constructPath && visible.at(-1)) {
      const data = (args[1] as [Float32Array | null])?.[0];
      if (!data) continue;
      let start: Point | undefined, previous: Point | undefined;
      const line = (next: Point) => {
        if (previous) add((previous[0] + next[0]) / 2, (previous[1] + next[1]) / 2);
        add(...next); previous = next;
      };
      for (let i = 0; i < data.length;) {
        const op = data[i++];
        if (op === 0) { start = previous = [data[i++], data[i++]]; add(...start); }
        else if (op === 1) line([data[i++], data[i++]]);
        else if (op === 2 || op === 3) {
          i += op === 2 ? 4 : 2;
          previous = [data[i++], data[i++]]; add(...previous);
        } else if (op === 4 && start) line(start);
        else throw new Error('Unsupported PDF path buffer; OSNAP disabled.');
      }
    }
    // ponytail: bound the index for huge engineering drawings; spatial indexing can lift this cap.
    if (points.length > 200000) throw new Error('OSNAP exceeds 200,000 candidates; use manual point selection.');
  }
  return points;
}
export function nearestSnap(point: Point, candidates: Point[], tolerance: number): Point | null {
  let best: Point | null = null, distance = tolerance;
  for (const p of candidates) {
    const d = Math.hypot(p[0] - point[0], p[1] - point[1]);
    if (d <= distance) { best = p; distance = d; }
  }
  return best;
}
