import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractSnapPoints, nearestSnap } from '../src/snap';
const ops = { save: 10, restore: 11, transform: 12, constructPath: 91, paintFormXObjectBegin: 74,
  paintFormXObjectEnd: 75, beginGroup: 76, endGroup: 77, beginMarkedContent: 69, beginMarkedContentProps: 70, endMarkedContent: 71 };
const path = (values: number[]) => [20, [new Float32Array(values)], [0, 0, 100, 100]];
test('DrawOPS endpoints, midpoints, curve endpoints; cubic controls are not snap candidates', () => {
  const points = extractSnapPoints({ fnArray: [91], argsArray: [path([0, 0, 0, 1, 100, 0, 2, 110, 20, 120, 30, 100, 100, 4])] }, ops, (x, y) => [x, y]);
  assert.ok(points.some(p => p[0] === 50 && p[1] === 0));
  assert.ok(points.some(p => p[0] === 100 && p[1] === 100));
  assert.ok(!points.some(p => p[0] === 110 && p[1] === 20));
  assert.deepEqual(nearestSnap([49.5, 0], points, 1), [50, 0]);
  assert.equal(nearestSnap([70, 30], points, 1), null);
});
test('nested PDF form matrices, save/restore and hidden optional content', () => {
  const points = extractSnapPoints({ fnArray: [74, 91, 75, 70, 91, 71, 91], argsArray: [
    [[2, 0, 0, 2, 100, 200]], path([0, 0, 0, 1, 10, 0]), [], ['OC', false],
    path([0, 999, 999]), [], path([0, 1, 2]),
  ] }, ops, (x, y) => [x, y], data => Boolean(data));
  assert.deepEqual(points, [[100, 200], [110, 200], [120, 200], [1, 2]]);
});
