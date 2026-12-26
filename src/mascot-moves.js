'use strict';
/* How the two characters move (ADR-019, ADR-025). Pure: a movement turns a time in seconds into the channels of mascots.js. The stage
   (mascot-stage.js) glides into it from where the character stands, and out of it into rest(), which is also what the page shows when
   motion is reduced.

   A movement: { ms, still, f(t), rest }. still: the moment that says it best as a picture; rest: what is different once it stands still.
   At rest both feet are on the ground, nothing is squeezed and only what a hand holds stays.

   Who may do what is in FOR; a model that directs a scene chooses from these names and can do nothing else. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mascots'));
  else root.PerflwMoves = factory(root.PerflwMascots);
})(globalThis, function (MC) {
  const { STAND, mix, clamp, ease } = MC;
  const wave = (t, period, shift = 0) => Math.sin((t / period + shift) * 2 * Math.PI); const hop = (t, period) => Math.abs(Math.sin(t / period * Math.PI));
  const pulse = (t, a, b) => (t < a || t > b ? 0 : Math.sin((t - a) / (b - a) * Math.PI)); const ramp = (t, a, b) => ease((t - a) / (b - a)); const loop = (t, period) => (t / period) % 1;
  const talk = (t, a = 0.12, b = 0.42) => a + b * Math.abs(wave(t, 0.62) * wave(t, 1.7, 0.1));

  const MOVES = Object.freeze({
    // ───────── the one who asks
    wonder: { ms: 1400, still: 0.7, f: t => ({ r: 4 + 2 * wave(t, 1.4), h: 9, front: 1.1 + 0.2 * wave(t, 0.7), gx: 0.8, gy: -0.15, wide: 0.35, brow: 0.35, open: talk(t), sig: 0.95, y: -4 * hop(t, 0.7) }), rest: { front: 0.95, open: 0, r: 4 } },
    think: { ms: 2000, still: 1.2, f: t => ({ h: -7 + 2.5 * wave(t, 2), gx: 0.55, gy: -0.9, mouth: 'flat', brow: 0.25, sig: 0.45, hold: 1, spot: 'chin', thing: 'dots', show: 1, k: loop(t, 1.3) }) },
    scratch: { ms: 1600, still: 0.8, f: t => ({ h: 7 + 3 * wave(t, 0.34) * (1 - ramp(t, 1, 1.4)), r: 3, gx: mix(-0.7, 0.6, ramp(t, 0.7, 1.1)), gy: -0.3, brow: -0.55, mouth: 'wobble', sig: 0.15 + 0.12 * wave(t, 0.34), hold: 1, spot: 'ear' }), rest: { h: 6, sig: 0.15 } },
    look: { ms: 1600, still: 1.5, f: t => { const gx = mix(-0.95, 0.95, ramp(t, 0.55, 1.05)); return { gx, gy: -0.6 * pulse(t, 0.4, 1.2), h: 7 * gx, wide: 0.2, sig: 0.3 + 0.3 * ramp(t, 0.6, 1.1) }; }, rest: { h: 4 } },
    lean: { ms: 1300, still: 0.7, f: t => ({ r: 9 + 1.5 * wave(t, 1.3), x: 6, h: 9, gx: 0.9, gy: -0.1, wide: 0.35, brow: 0.35, sig: 1, hold: 1, spot: 'ear' }), rest: { r: 5, x: 3 } },
    aha: { ms: 1500, still: 0.5, f: t => { const up = pulse(t, 0.2, 0.66); const again = pulse(t, 0.76, 1.08); return { y: -34 * up - 12 * again, s: -0.13 * pulse(t, 0, 0.26) + 0.09 * up - 0.1 * pulse(t, 0.62, 0.82) - 0.06 * pulse(t, 1.04, 1.24), front: mix(0.4, 1.85, ramp(t, 0.12, 0.32)), back: mix(0.4, 1.7, ramp(t, 0.12, 0.32)), eye: t < 0.14 ? 'open' : 'happy', wide: 0.6, open: mix(0.2, 0.95, ramp(t, 0.1, 0.3)), sig: 1, gy: -0.4, wob: 6 * wave(t, 0.5) * (1 - ramp(t, 0.7, 1.4)) }; }, rest: { front: 1.6, back: 0.5, open: 0.45, wob: 0 } },
    surprise: { ms: 1000, still: 0.4, f: t => ({ x: -9 * ramp(t, 0, 0.25), y: -14 * pulse(t, 0, 0.34), s: 0.09 * pulse(t, 0, 0.34) - 0.06 * pulse(t, 0.32, 0.55), front: 1.4, back: 1.4, wide: 1, brow: 0.9, mouth: 'o', gx: 0.7, sig: 1 }), rest: { front: 0.9, back: 0.9, x: -4 } },
    fetch: { ms: 1650, still: 0.55, f: t => ({ y: -11 * hop(t, 0.55), x: 5 * wave(t, 2.2), s: 0.05 * (hop(t, 0.55) - 0.4), step: t / 0.55, front: 1.35 + 0.15 * wave(t, 0.55), back: 1.1, gx: 0.6, open: 0.4, wide: 0.2, brow: 0.2, thing: 'card', show: 1, k: wave(t, 1.1) }), rest: { open: 0, k: 0, front: 0.9, back: 0.3 } },
    // ───────── the one who answers
    explain: { ms: 1900, still: 0.24, f: t => ({ front: 1 + 0.36 * wave(t, 0.95), back: 0.45 + 0.25 * wave(t, 0.95, 0.5), r: 2 * wave(t, 1.9), h: 3 * wave(t, 0.95), y: -3 * hop(t, 0.475), gx: 0.85, brow: 0.3, open: talk(t), sig: 0.5 + 0.5 * pulse(t, 0.2, 0.9), wob: 4 * wave(t, 0.95) }), rest: { front: 0.95, back: 0.2, open: 0, sig: 0.4, wob: 0, h: 2 } },
    point: { ms: 1500, still: 0.35, f: t => ({ x: 5, r: 4 + wave(t, 1.5), front: 1.22 + 0.09 * wave(t, 0.75), back: 0.2, gx: 1, open: talk(t, 0.12, 0.3), brow: 0.6, sig: 0.5, fan: 1, thing: 'marks', show: 1, k: loop(t, 0.75) }), rest: { x: 2, r: 3, open: 0, brow: 0.3 } },
    show: { ms: 1300, still: 1, f: t => ({ s: -0.1 * pulse(t, 0, 0.36) + 0.07 * pulse(t, 0.3, 0.66), y: -9 * pulse(t, 0.3, 0.7), front: mix(0.3, 1.6, ramp(t, 0.2, 0.5)), back: mix(0.12, 0.7, ramp(t, 0.2, 0.5)), gx: 0.7, gy: -0.7, eye: t > 0.35 && t < 0.95 ? 'happy' : 'open', open: 0.5 * pulse(t, 0.3, 1.2), brow: 0.3, sig: mix(0.3, 1, ramp(t, 0.25, 0.45)), wob: 5 * wave(t, 0.5) * (1 - ramp(t, 0.5, 1.2)) }), rest: { wob: 0, sig: 0.5, open: 0 } },
    count: { ms: 1800, still: 0.3, f: t => ({ front: 1.25 + 0.5 * hop(t, 0.6), y: -4 * hop(t, 0.6), h: 4 * wave(t, 1.2), gx: 0.7, gy: -0.2, open: 0.1 + 0.35 * hop(t, 0.6), brow: 0.3, fan: 1, sig: 0.45 + 0.5 * hop(t, 0.6) }), rest: { front: 1.6, open: 0, h: 2, sig: 0.5 } },
    stop: { ms: 1300, still: 0.8, f: t => ({ r: -5, x: -3, front: 1.2 + 0.12 * wave(t, 0.24) * (1 - ramp(t, 0.4, 0.8)), back: 0.3, gx: 0.9, brow: 0.9, mouth: 'flat', wide: 0.2, sig: 0.3, wob: 5 * wave(t, 0.4) * (1 - ramp(t, 0.2, 0.9)) }), rest: { r: -2, x: 0, wob: 0 } },
    wait: { ms: 1800, still: 0, f: t => ({ r: 3 * wave(t, 1.8), h: 4 * wave(t, 1.8, -0.1), gx: 0.8, gy: 0.1, s: 0.02 * wave(t, 0.9), wob: 3 * wave(t, 1.8, 0.2), lid: 0.12 }), rest: { wob: 0, h: 0, lid: 0 } },
    // ───────── both
    nod: { ms: 1100, still: 0.9, f: t => ({ y: 3 * hop(t, 0.5) * (1 - ramp(t, 0.9, 1.1)), s: -0.07 * hop(t, 0.5) * (1 - ramp(t, 0.9, 1.1)), gx: 0.7, gy: 0.5 * hop(t, 0.5), eye: t > 0.2 && t < 0.95 ? 'happy' : 'open', brow: 0.3, sig: 0.55, back: 0.2 }), rest: { gy: 0, sig: 0.4, brow: 0, eye: 'open' } },
    shake: { ms: 1500, still: 0.6, f: t => ({ x: 3 * wave(t, 0.16) * (1 - ramp(t, 0.1, 0.7)), s: -0.08 * (1 - ramp(t, 0.7, 1.2)), h: mix(-4, 6, ramp(t, 0.7, 1.2)), front: mix(1.45, 0.5, ramp(t, 0.6, 1.1)), back: mix(1.45, 0.3, ramp(t, 0.6, 1.1)), gx: 0.6, wide: 0.3, brow: mix(-1, -0.45, ramp(t, 0.7, 1.2)), mouth: t < 0.9 ? 'wobble' : 'flat', sig: 0.05, thing: 'drop', show: 1 - ramp(t, 0.9, 1.2), k: clamp(t / 1.1), wob: 6 * wave(t, 0.32) * (1 - ramp(t, 0.2, 0.9)) }), rest: { front: 0.5, back: 0.3, h: 5, brow: -0.4, mouth: 'smile', wide: 0, wob: 0 } }, // glad to try again: never a scolding
    shrug: { ms: 1200, still: 0.6, f: t => { const up = ramp(t, 0.05, 0.3); return { front: mix(0.3, 1.12, up), back: mix(0.3, 1.12, up), s: 0.05 * pulse(t, 0.1, 0.8), h: 8 * wave(t, 1.2), gx: 0.5, gy: -0.5 * pulse(t, 0.1, 1), brow: -0.45, mouth: 'flat', sig: 0.3 }; }, rest: { front: 0.9, back: 0.9, h: 4, gy: 0 } },
    wave: { ms: 1700, still: 0.12, f: t => ({ r: 3 * wave(t, 1.7), front: 1.7 + 0.28 * wave(t, 0.48), back: 0.2, h: 5, gx: 0.4, eye: 'happy', open: 0.5, sig: 0.85, s: 0.02 * wave(t, 0.8), wob: 5 * wave(t, 0.96) }), rest: { eye: 'open', open: 0, r: 2, front: 1.6, sig: 0.6, wob: 0 } },
    cheer: { ms: 1860, still: 0.31, f: t => ({ y: -24 * hop(t, 0.62), s: 0.1 * (hop(t, 0.62) - 0.35), r: 5 * wave(t, 1.24), front: 1.85 + 0.12 * wave(t, 0.31), back: 1.85 - 0.12 * wave(t, 0.31), eye: 'happy', open: 0.95, sig: 1, roll: 360 * ramp(t, 0.62, 1.24), step: t / 0.62, thing: 'bits', show: 1, k: loop(t, 1.86), wob: 7 * wave(t, 0.62) }), rest: { front: 1.65, back: 1.65, open: 0.6, r: 0, wob: 0 } },
    clap: { ms: 1500, still: 0.1, f: t => ({ hold: 1, spot: 'clap', k: hop(t, 0.3), y: -4 * hop(t, 0.3), eye: 'happy', open: 0.45, gx: 0.5, h: 3 * wave(t, 1.5), sig: 0.8 }), rest: { k: 0.5, open: 0.3, h: 2 } },
    sway: { ms: 2000, still: 0.25, f: t => ({ r: 8 * wave(t, 1), x: 5 * wave(t, 1), y: -6 * hop(t, 0.5), front: 1.35 + 0.5 * wave(t, 1), back: 1.35 - 0.5 * wave(t, 1), step: t / 0.5, eye: 'happy', open: 0.6, sig: 0.9, wob: -6 * wave(t, 1, 0.1) }), rest: { r: 0, front: 1.65, back: 1.2, wob: 0 } },
    read: { ms: 1900, still: 0.2, f: t => ({ h: 3, gx: 0.7 * wave(t, 1.9), gy: 0.9, lid: 0.2, mouth: 'flat', sig: 0.3, hold: 1, spot: 'book', thing: 'book', show: 1, k: ramp(t, 1.1, 1.6) }), rest: { k: 0, gx: 0.2, mouth: 'smile' } },
    enter: { ms: 1400, still: 1.4, cut: true, f: t => { const go = 1 - ramp(t, 1, 1.2); const far = 2 - 2 * ease(0.5 + clamp(t / 1.05) / 2); return { x: -190 * far, roll: -176 * far, tuck: 1 - ramp(t, 1.02, 1.24), y: -8 * hop(t, 0.23) * go - 10 * pulse(t, 1.04, 1.3), r: 5 * go, step: t / 0.23, front: 0.45 + 0.4 * wave(t, 0.46) * go, back: 0.45 - 0.4 * wave(t, 0.46) * go, gx: 0.9, sig: 0.3 + 0.5 * hop(t, 0.23) * go, wob: 7 * wave(t, 0.46) * go }; }, rest: { front: 0.12, back: 0.12, wob: 0, r: 0, gx: 0.6, tuck: 0, roll: 0 } }, // Rondo rolls in, Strata hops in; both come from outside, so nothing glides in from a stand
  });
  const NAMES = Object.freeze(Object.keys(MOVES)); const moveOf = name => MOVES[Object.hasOwn(MOVES, name) ? name : 'nod'];
  /* The movements that fit a role in a talk. The first ones are the plainest. */
  const FOR = Object.freeze({
    ask: Object.freeze(['wonder', 'think', 'look', 'lean', 'scratch', 'nod', 'shrug', 'aha', 'surprise', 'shake', 'cheer', 'clap', 'wave', 'fetch', 'read']),
    tell: Object.freeze(['explain', 'point', 'show', 'count', 'stop', 'nod', 'shake', 'shrug', 'wait', 'cheer', 'clap', 'wave', 'read']),
  });
  /* What a movement says, for the model that directs. The ones without a line here belong to the start, the end and the games
     (a cheer, a wave), or say that something is wrong, which a small model did where nothing was. The model
     knows the two as Round and Tall, the words its instructions were tried with; the student never sees them. */
  const MEANS = Object.freeze({
    ask: Object.freeze({ wonder: 'asks something new', think: 'a hard question', look: 'looks from one thing to the other', lean: 'curious, wants to hear more', scratch: 'confused', nod: 'understands', shrug: 'does not know', aha: 'suddenly gets it', surprise: 'did not expect that' }),
    tell: Object.freeze({ explain: 'explains an idea', point: 'points at the picture', show: 'gives an example', count: 'counts steps or numbers', stop: 'warns of a mistake', nod: 'says yes', wait: 'lets Round think' }),
  });

  const at = (name, t) => ({ ...STAND, ...moveOf(name).f(t) });
  const KEPT = Object.freeze(['card', 'book']); // what a hand holds stays, everything else is gone at rest
  /* How it stands after a movement. */
  function rest(name) { const m = moveOf(name); const f = { ...at(name, m.still), y: 0, s: 0, x: 0, step: 0, ...m.rest }; return KEPT.includes(f.thing) ? f : { ...f, thing: '', show: 0 }; }

  const NUMBERS = Object.freeze(Object.keys(STAND).filter(k => typeof STAND[k] === 'number' && !['step', 'k', 'roll'].includes(k)));
  /* From one stand into another, m 0..1: numbers glide, faces and things change on the way. A hand that lets go keeps its spot until it
     is down, a thing that goes away gets small first. */
  function blend(from, to, m) {
    if (m >= 1) return to; const e = ease(m); const f = { ...to }; for (const k of NUMBERS) f[k] = mix(from[k] || 0, to[k] || 0, e); if (e < 0.45) { f.eye = from.eye; f.mouth = from.mouth; }
    const way = ((from.roll % 360) + 540) % 360 - 180; if (!to.roll) f.roll = way * (1 - e); // upright again the short way
    if (!to.spot) f.spot = from.spot; else if (from.spot && from.spot !== to.spot) { f.spot = e < 0.5 ? from.spot : to.spot; f.hold = Math.abs(1 - 2 * e); } else if (from.spot === 'clap' && to.spot === 'clap') f.k = mix(from.k, to.k, e);
    if (!to.thing) { f.thing = from.thing; f.k = from.k; } else if (from.thing && from.thing !== to.thing) { f.thing = e < 0.5 ? from.thing : to.thing; f.show = Math.abs(1 - 2 * e); } return f;
  }
  const IN = 0.26; const OUT = 0.34;
  /* A movement as a whole: play(name, from) gives { ms, f(t) } from the stand `from` through the movement to rest(name). */
  function play(name, from = STAND) {
    const m = moveOf(name); const end = rest(name); const long = m.ms / 1000;
    return { ms: m.ms, end, f: t => { if (t >= long) return end; const now = at(name, t); const f = m.cut || t >= IN ? now : blend(from, now, t / IN); return t > long - OUT ? blend(f, end, (t - long + OUT) / OUT) : f; } };
  }
  /* A walk of `ms`, for a character that the page itself carries along; way: 1 towards the other one, -1 away. Rondo rolls whole turns,
     so it arrives the right way up. */
  function stride(ms, way = 1, from = STAND) {
    const long = ms / 1000; const end = rest('nod'); const beat = long / Math.max(2, Math.round(long / 0.26)); const turns = Math.max(1, Math.round(long / 0.62));
    const f = t => ({ ...STAND, y: -8 * hop(t, beat), r: 5 * way, step: t / beat, gx: 0.9 * way, front: 0.45 + 0.42 * wave(t, beat * 2), back: 0.45 - 0.42 * wave(t, beat * 2), sig: 0.3 + 0.5 * hop(t, beat), wob: 7 * wave(t, beat * 2), tuck: Math.min(ramp(t, 0, 0.12), 1 - ramp(t, long - 0.16, long)), roll: 360 * turns * way * (t / long) });
    return { ms, end, f: t => { if (t >= long) return end; const now = f(t); const m = blend(t < 0.12 ? from : now, t > long - 0.16 ? end : now, t < 0.12 ? t / 0.12 : t > long - 0.16 ? (t - long + 0.16) / 0.16 : 1); return { ...m, roll: now.roll, tuck: now.tuck }; } };
  }
  /* The small things it does while nothing happens. */
  const IDLE = Object.freeze({
    blink: { ms: 170, f: (from, u) => ({ ...from, lid: Math.max(from.lid, Math.sin(u * Math.PI)) }) },
    glance: { ms: 1300, f: (from, u) => { const p = ease(Math.sin(u * Math.PI) * 1.5); return { ...from, gx: mix(from.gx, -0.7, p), h: from.h - 5 * p, sig: from.sig + 0.12 * p }; } },
    breath: { ms: 1500, f: (from, u) => { const p = Math.sin(u * Math.PI); return { ...from, s: from.s + 0.03 * p, sig: from.sig + 0.25 * p, wob: 3 * Math.sin(u * 4 * Math.PI) * p }; } },
  });
  const idle = (kind, from) => { const m = IDLE[kind] || IDLE.blink; return { ms: m.ms, end: from, f: t => (t * 1000 >= m.ms ? from : m.f(from, t * 1000 / m.ms)) }; };
  return { MOVES, NAMES, FOR, MEANS, IDLES: Object.freeze(Object.keys(IDLE)), at, rest, blend, play, stride, idle, has: (who, name) => (FOR[who] || []).includes(name) };
});
