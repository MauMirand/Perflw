'use strict';
// The floating shapes behind Learning (src/drift-model.js, ADR-016).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/drift-model');
const speed = s => Math.hypot(s.vx - s.cx, s.vy - s.cy);
const run = (f, seconds, w = 1440, h = 900) => { let lively = false; for (let t = 0; t < seconds; t += 0.05) lively = M.step(f, 0.05, w, h); return lively; };

test('the same seed gives the same field; its size follows the window', () => {
  assert.deepEqual(M.field(1440, 900, 11), M.field(1440, 900, 11)); assert.notDeepEqual(M.field(1440, 900, 11), M.field(1440, 900, 12));
  assert.equal(M.countFor(960, 620), 7); assert.equal(M.countFor(1440, 900), 10); assert.equal(M.countFor(3840, 2160), 13);
  for (const s of M.field(960, 620, 11)) { assert.ok(M.KINDS.includes(s.kind)); assert.ok(s.x >= 0 && s.x <= 960 && s.y >= 0 && s.y <= 620, 'starts inside'); assert.ok(s.size >= 46 && s.size <= 272); }
});

test('left alone they float slowly for hours and stay in the window', () => {
  const f = M.field(1440, 900, 11); const at = f.map(s => s.x); assert.equal(run(f, 10), false, 'nothing lively'); f.forEach((s, i) => assert.ok(Math.abs(s.x - at[i]) < 130 || Math.abs(s.x - at[i]) > 1400));
  run(f, 3600); for (const s of f) { const out = s.size * 0.75 + 1; assert.ok(s.x >= -out && s.x <= 1440 + out && s.y >= -out && s.y <= 900 + out); assert.ok(speed(s) < 0.01); }
});

test('a touch pushes what is near away, the rest does not notice, and it calms down', () => {
  const f = M.field(1440, 900, 11); const s = f[4]; const far = f.map((x, i) => [Math.hypot(x.x - s.x, x.y - s.y) - x.size / 2, i]); const met = M.bump(f, s.x - 30, s.y);
  assert.ok(met.find(m => m.index === 4).power > 0.9); assert.ok(s.vx - s.cx > 60, 'to the right, away from the point');
  for (const [d, i] of far) if (d > 380) { assert.ok(!met.some(m => m.index === i)); assert.equal(speed(f[i]), 0); }
  assert.equal(M.step(f, 0.016, 1440, 900), true, 'lively'); assert.equal(run(f, 6), false, 'calm again');
});

test('a wave reaches near shapes first and all of them within two seconds', () => {
  const f = M.field(1440, 900, 11); const hits = M.wave(f, 200, 450); assert.equal(hits.length, f.length);
  const byWay = hits.map(m => [Math.hypot(f[m.index].x - 200, f[m.index].y - 450), m.wait]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < byWay.length; i += 1) assert.ok(byWay[i][1] >= byWay[i - 1][1]);
  assert.ok(hits.every(m => m.wait < 2000 && m.power >= 0.35 && m.power <= 1)); assert.ok(f.every(s => speed(s) === 0), 'nothing before it arrives'); run(f, 2); assert.ok(f.every(s => s.due.length === 0 && speed(s) > 3));
});

test('the mouse, the way to the next question, and a new window size', () => {
  const f = M.field(1440, 900, 11); const s = f[2]; assert.equal(M.brush(f, s.x, s.y + 10, 5, 5), false, 'a resting hand does nothing'); assert.equal(M.brush(f, s.x, s.y + 10, 600, 0), true); assert.ok(speed(s) > 5);
  const g = M.field(1440, 900, 11); M.flow(g, -150); assert.ok(g.every(x => x.vx - x.cx < -60)); const near = g.reduce((a, b) => (a.z > b.z ? a : b)); const away = g.reduce((a, b) => (a.z < b.z ? a : b)); assert.ok(near.vx - near.cx < away.vx - away.cx, 'near ones go faster');
  for (let i = 0; i < 40; i += 1) M.flow(g, -300); assert.ok(g.every(x => Math.hypot(x.vx, x.vy) <= 721), 'there is a fastest speed');
  const k = M.field(1000, 500, 3); const was = k.map(x => [x.x, x.y]); M.fit(k, 1000, 500, 2000, 250); k.forEach((x, i) => { assert.equal(x.x, was[i][0] * 2); assert.equal(x.y, was[i][1] / 2); });
});
