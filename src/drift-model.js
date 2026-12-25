'use strict';
/* The floating shapes behind Learning (ADR-016): where they are, how they drift, and what a bump or a wave does to them.
   Pure: no DOM, no clock, no chance (the caller gives a seed and the time that went by). drift.js draws what this says.

   A shape has a cruising speed. A bump, a wave or a flow only adds speed; the shape comes back to its cruise by itself, like
   something light in space. `z` is how near it is: near shapes are bigger, faster and answer more. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwDriftModel = factory();
})(globalThis, function () {
  const KINDS = Object.freeze(['loop', 'disc', 'square', 'half', 'ring', 'tri', 'pill', 'blob']);
  const BACK = 1.1;      // seconds until most of an extra speed is gone
  const FASTEST = 720;   // px per second
  const WAVE = 1300;     // px per second a wave travels
  const LIVELY = 7;      // px per second above the cruise: from here on the motion is worth more frames

  function random(seed) { // mulberry32: the same seed gives the same field
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /* One shape for about every 130,000 px² of the window: 7 in the smallest, 13 at most. */
  const countFor = (w, h) => clamp(Math.round((w * h) / 130000), 7, 13);

  /* Shapes spread over a loose grid, so they neither pile up nor stand in rows. */
  function field(w, h, seed = 1, count = countFor(w, h)) {
    const next = random(seed); const cols = Math.max(1, Math.round(Math.sqrt((count * w) / Math.max(1, h)))); const rows = Math.ceil(count / cols); const out = [];
    for (let i = 0; i < count; i += 1) {
      const z = 0.35 + 0.65 * ((i * 0.618034 + next() * 0.2) % 1); const size = Math.round(46 + 190 * z * z + next() * 36);
      const angle = next() * Math.PI * 2; const cruise = 4 + 8 * z;
      const cx = Math.cos(angle) * cruise; const cy = Math.sin(angle) * cruise * 0.7; const cr = (next() < 0.5 ? -1 : 1) * (1.5 + next() * 3);
      out.push({ kind: KINDS[i % KINDS.length], size, z, x: ((i % cols) + 0.2 + next() * 0.6) * (w / cols), y: (Math.floor(i / cols) + 0.2 + next() * 0.6) * (h / rows), r: next() * 360, vx: cx, vy: cy, vr: cr, cx, cy, cr, due: [] });
    }
    return out;
  }

  function add(s, vx, vy, vr = 0) {
    s.vx += vx; s.vy += vy; s.vr = clamp(s.vr + vr, -240, 240); const v = Math.hypot(s.vx, s.vy);
    if (v > FASTEST) { s.vx *= FASTEST / v; s.vy *= FASTEST / v; }
  }
  /* Moves every shape by `dt` seconds. Out on one side is in again on the other. Returns true while something moves fast. */
  function step(shapes, dt, w, h) {
    const keep = Math.exp(-dt / BACK); let lively = false;
    for (const s of shapes) {
      if (s.due.length) { for (const d of s.due) d.in -= dt; for (const d of s.due.filter(d => d.in <= 0)) add(s, d.vx, d.vy, d.vr); s.due = s.due.filter(d => d.in > 0); }
      s.vx = s.cx + (s.vx - s.cx) * keep; s.vy = s.cy + (s.vy - s.cy) * keep; s.vr = s.cr + (s.vr - s.cr) * keep;
      s.x += s.vx * dt; s.y += s.vy * dt; s.r = (s.r + s.vr * dt) % 360;
      const out = s.size * 0.75; const wide = w + out * 2; const high = h + out * 2;
      if (s.x < -out) s.x += wide; else if (s.x > w + out) s.x -= wide;
      if (s.y < -out) s.y += high; else if (s.y > h + out) s.y -= high;
      if (s.due.length || Math.hypot(s.vx - s.cx, s.vy - s.cy) > LIVELY) lively = true;
    }
    return lively;
  }

  /* Away from a point: { ux, uy, d }. A shape right on the point goes up. */
  function from(s, x, y) { const dx = s.x - x; const dy = s.y - y; const d = Math.hypot(dx, dy); return d < 1 ? { ux: 0, uy: -1, d: 0 } : { ux: dx / d, uy: dy / d, d }; }

  /* A touch at a point pushes what is within `reach` away from it. Returns the shapes it met: [{ index, power }], power 0 to 1. */
  function bump(shapes, x, y, force = 150, reach = 340) {
    const met = [];
    shapes.forEach((s, index) => {
      const a = from(s, x, y); const near = Math.max(0, a.d - s.size / 2); if (near >= reach) return;
      const power = (1 - near / reach) ** 2; const f = force * power * (0.5 + s.z / 2); add(s, a.ux * f, a.uy * f, (a.ux >= 0 ? 1 : -1) * power * 50); met.push({ index, power });
    });
    return met;
  }
  /* The mouse moving past: what it comes close to gives way in the direction of the hand. */
  function brush(shapes, x, y, vx, vy) {
    let met = false; const v = Math.hypot(vx, vy); if (v < 40) return met;
    for (const s of shapes) {
      const a = from(s, x, y); const reach = s.size / 2 + 70; if (a.d >= reach) continue;
      const f = Math.min(v, 900) * 0.05 * (1 - a.d / reach); add(s, a.ux * f + (vx / v) * f, a.uy * f + (vy / v) * f, a.ux * f * 0.3); met = true;
    }
    return met;
  }
  /* A wave from a point through the whole field: every shape gets its push when the wave is there. Returns [{ index, wait, power }],
     wait in milliseconds. */
  function wave(shapes, x, y, force = 120) {
    return shapes.map((s, index) => {
      const a = from(s, x, y); const wait = a.d / WAVE; const power = clamp(1 - a.d / 1900, 0.35, 1); const f = force * power * (0.5 + s.z / 2);
      s.due.push({ in: wait, vx: a.ux * f, vy: a.uy * f, vr: (index % 2 ? 1 : -1) * 40 * power }); return { index, wait: Math.round(wait * 1000), power };
    });
  }
  /* Everything is carried along for a moment, near shapes more: the next question, one level deeper. */
  function flow(shapes, vx, vy = 0) { for (const s of shapes) add(s, vx * (0.4 + s.z * 0.9), vy * (0.4 + s.z * 0.9), vx * 0.06); }
  /* The window has another size: the shapes keep their places in proportion. */
  function fit(shapes, w, h, toW, toH) { if (w > 0 && h > 0) for (const s of shapes) { s.x *= toW / w; s.y *= toH / h; } }

  return { KINDS, WAVE, countFor, field, step, bump, brush, wave, flow, fit };
});
