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

test('from close by the newest brick is big, in the middle, and has a neighbour to close up to', () => {
  for (const [w, h] of [[724, 620], [892, 620], [1204, 900], [2324, 1300], [3200, 1000]]) for (const n of [1, 2, 7, 8, 12, 14, 15, 365]) {
    const p = M.zoom(n, w, h); const at = `${n} in ${w} × ${h}`; assert.equal(p.brick.n, n); assert.equal(p.bricks.filter(b => b.state === 'new').length, 1);
    assert.ok(Math.abs(p.brick.x + p.bw / 2 - w / 2) <= 1, at); assert.ok(p.bw <= w * 0.45 + 1 && p.bw > Math.min(w * 0.45, h * 0.6) - 1, `${at}: ${p.bw}`); assert.ok(p.brick.y + p.bh < h * 0.95, at); assert.ok(p.bw / p.bh > 2.3 && p.bw / p.bh < 2.5);
    const left = p.bricks.find(b => b.down === 0 && b.near === 1 && b.x < p.brick.x); assert.equal(Boolean(left), n > 1, at); if (left) { assert.equal(left.state, 'laid'); assert.equal(p.brick.x - left.x - p.bw, p.gap); }
    assert.ok(p.bricks.filter(b => b.down === 0 && b.x > p.brick.x).every(b => b.state === 'free')); assert.equal(p.bricks.some(b => b.down === 1), n > 7 && p.brick.y + p.bh + p.gap < h);
    if (n <= 7) assert.ok(p.floor > p.brick.y + p.bh && p.floor < h, at); assert.ok(p.bricks.length <= 40);
  }
});

test('the words under it', () => {
  assert.equal(M.said(1, 1), 'The first brick is in place.'); assert.equal(M.said(12, 3), '12 days of learning, 3 in a row.'); assert.equal(M.said(12, 1), '12 days of learning.');
});
