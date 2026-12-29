import test from 'node:test';
import assert from 'node:assert/strict';
import { nearest } from '../public/js/chart-tip.js';

const at = (...xs) => xs.map((x, i) => ({ x, i }));
test('takes the nearest point, also outside the graph', () => {
  assert.deepEqual(nearest(at(0, 50, 100), 70).map((p) => p.x), [50]);
  assert.deepEqual(nearest(at(0, 50, 100), 900).map((p) => p.x), [100]);
  assert.deepEqual(nearest(at(0, 50, 100), -9).map((p) => p.x), [0]);
});
test('takes both people on the same day, and nothing without points', () => {
  assert.deepEqual(nearest(at(0, 50, 50.2, 100), 52).map((p) => p.i), [1, 2]);
  assert.deepEqual(nearest([], 5), []);
});
