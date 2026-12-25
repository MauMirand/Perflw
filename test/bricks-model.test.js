'use strict';
// Brick by brick: the wall of learning days (src/bricks-model.js, ADR-017).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/bricks-model');

test('seven bricks make a row, and the newest lies beside or on the ones before', () => {
  assert.deepEqual(M.placeOf(1), { row: 0, col: 0 }); assert.deepEqual(M.placeOf(7), { row: 0, col: 6 }); assert.deepEqual(M.placeOf(8), { row: 1, col: 0 });
  const w = M.wall(12, 1440, 900); assert.equal(w.brick.n, 12); assert.equal(w.bricks.filter(b => b.state === 'new').length, 1); assert.equal(w.bricks.filter(b => b.state === 'laid').length, 11); assert.equal(w.bricks.filter(b => b.state === 'free').length, 2);
  const left = w.bricks.find(b => b.n === 11); assert.equal(left.y, w.brick.y); assert.ok(Math.abs(w.brick.x - left.x - w.bw - M.GAP) <= 1, 'one gap between them'); assert.equal(left.near, 1); assert.equal(w.full, false); assert.equal(M.wall(14, 1440, 900).full, true);
});

test('the wall crosses the window in every size, on the ground while it is low', () => {
  for (const [w, h] of [[960, 620], [1440, 900], [2560, 1300]]) for (const n of [1, 5, 8, 23, 365]) {
    const p = M.wall(n, w, h); const top = p.bricks.filter(b => b.down === 0); assert.ok(Math.min(...top.map(b => b.x)) <= M.GAP); assert.ok(Math.max(...top.map(b => b.x + p.bw)) >= w - M.GAP, `${n} in ${w}`);
    assert.ok(p.brick.y > h * 0.6 && p.brick.y + p.bh < h); assert.ok(p.bricks.length <= 48);
    if (n <= 7) assert.ok(p.floor > p.brick.y && p.floor < h); if (n === 365) assert.equal(p.floor, null);
  }
  for (let n = 1; n <= 30; n += 1) {
    const p = M.wall(n, 1440, 900); assert.ok(p.brick.x >= 0 && p.brick.x + p.bw <= 1440, `brick ${n} is whole`);
    for (const down of new Set(p.bricks.map(b => b.down))) { const row = p.bricks.filter(b => b.down === down); assert.ok(Math.min(...row.map(b => b.x)) <= M.GAP && Math.max(...row.map(b => b.x + p.bw)) >= 1440 - M.GAP, `row ${down} of ${n} reaches both sides`); }
  }
});

test('the words under it', () => {
  assert.equal(M.said(1, 1), 'The first brick is in place.'); assert.equal(M.said(12, 3), '12 days of learning, 3 in a row.'); assert.equal(M.said(12, 1), '12 days of learning.');
});
