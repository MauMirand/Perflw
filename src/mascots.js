'use strict';
/* The two characters of Learning (ADR-025): Rondo, a ring that always comes round again, asks and brings missed questions back in its
   hole; Strata, three slabs, explains and lifts the slabs apart to show the steps inside an idea. The owner chose them from the pairs
   that Claude Duet designed. They are shapes only: no files, no licenses.

   A character is drawn from channels, a few numbers that say how it stands at this moment. mascot-moves.js turns a movement and a time
   into channels, draw() turns channels into a small tree, svg() writes the tree as text and mascot-stage.js keeps one in the page up to
   date. "front" is always the side of the other character: Rondo stands on the left and Strata on the right.

     x y  shift                     r  lean towards the other   s  stretch (+) or squash (-)   h  tilt of the head
     front back  arms: 0 down, 1 out, 2 up      hold  0..1, how far a hand leaves its swing for `spot`: chin | ear | book | clap
     gx gy  look, -1..1             lid  0 open, 1 shut         wide  bigger eyes              brow  -1 worried, 1 sure
     eye  open | happy | shut       mouth  smile | flat | wobble | o       open  how far the mouth is open
     wob  a wobble in degrees       step  the feet walk         sig  0..1: the slabs of Strata lift apart
     fan  0..1: the slabs shift into stairs                     roll tuck  Rondo rolls: degrees, and 0..1 how far arms and feet are in
     thing  what comes with it: dots | marks | card | book | bits | drop, `show` its size, `k` its own time 0..1

   Colors are classes; learning-scenes.css gives them the tokens of the theme. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pictograms'));
  else root.PerflwMascots = factory(root.PerflwPictograms);
})(globalThis, function (PG) {
  const { sin, cos, PI, abs, max, min, round } = Math;
  const n = v => round(v * 100) / 100; const mix = (a, b, t) => a + (b - a) * t; const clamp = (v, a = 0, b = 1) => max(a, min(b, v)); const ease = v => { const x = clamp(v); return x * x * (3 - 2 * x); };
  const STAND = Object.freeze({ x: 0, y: 0, r: 0, s: 0, h: 0, front: 0.12, back: 0.12, gx: 0.6, gy: 0, lid: 0, wide: 0, brow: 0, open: 0, sig: 0.2, wob: 0, fan: 0, tuck: 0, roll: 0, step: 0, hold: 0, show: 0, k: 0, eye: 'open', mouth: 'smile', spot: '', thing: '' });

  // ───────── the tree and its pieces
  const h = (tag, at, ...kids) => ({ tag, at, kids: kids.flat(9).filter(Boolean) });
  const g = (cls, transform, ...kids) => h('g', { class: cls, transform: transform || 'translate(0 0)' }, kids);
  const P = (cls, d, more) => h('path', { class: cls, d, ...more });
  const L = (cls, d, w, more) => h('path', { class: `l ${cls}`, d, 'stroke-width': w, ...more });
  const O = (cls, cx, cy, rx, ry, more) => h('ellipse', { class: cls, cx: n(cx), cy: n(cy), rx: n(max(0, rx)), ry: n(max(0, ry)), ...more });
  const move = (x, y) => `translate(${n(x)} ${n(y)})`; const turn = (a, x, y) => `rotate(${n(a)} ${n(x)} ${n(y)})`;
  const scaleAt = (sx, sy, x, y) => `translate(${n(x)} ${n(y)}) scale(${n(sx)} ${n(sy)}) translate(${n(-x)} ${n(-y)})`;
  const text = v => `<${v.tag}${Object.entries(v.at).map(([k, x]) => ` ${k}="${x}"`).join('')}>${v.raw || ''}${v.kids.map(text).join('')}</${v.tag}>`;

  /* An arm from its shoulder: side -1 left or 1 right, a how far it is raised; `at`: the place the hand goes to instead, as far as hold says. */
  function arm(sx, sy, side, a, len, at, hold) {
    const deg = (72 - 74 * a) * PI / 180; let x = sx + side * len * cos(deg); let y = sy + len * sin(deg);
    let mx = (sx + x) / 2 + side * 0.22 * len * sin(deg); let my = (sy + y) / 2 + 0.2 * len * abs(cos(deg));
    if (at && hold) { x = mix(x, at[0], hold); y = mix(y, at[1], hold); mx = mix(mx, (sx + at[0]) / 2 + side * 17, hold); my = mix(my, (sy + at[1]) / 2 + (at[1] < sy - 50 ? 0 : 7), hold); }
    return { d: `M${n(sx)} ${n(sy)}Q${n(mx)} ${n(my)} ${n(x)} ${n(y)}`, x, y };
  }
  const BOTH = Object.freeze({ book: [34, 5], clap: [4, 0] }); // half the distance between two hands, and how far below the spot
  /* Both arms, from the shoulders [left x, right x, y] with a length: { front, back, both }. */
  function arms(f, [lx, rx, y, len], spots) {
    const spot = spots[f.spot]; const two = Boolean(spot) && Object.hasOwn(BOTH, f.spot); let left = null; let right = null;
    if (two) { const [dx, dy] = BOTH[f.spot]; const w = dx + (f.spot === 'clap' ? 22 * f.k : 0); left = [spot[0] - w, spot[1] + dy]; right = [spot[0] + w, spot[1] + dy]; } else if (spot) { if (f.dir > 0) right = spot; else left = spot; }
    const l = arm(lx, y, -1, f.dir > 0 ? f.back : f.front, len, left, f.hold); const r = arm(rx, y, 1, f.dir > 0 ? f.front : f.back, len, right, f.hold); return { front: f.dir > 0 ? r : l, back: f.dir > 0 ? l : r, both: two && f.hold > 0.3 };
  }
  function eye(x, y, rx, ry, f) {
    if (f.eye !== 'open') { const w = rx + 1.5; return g('eye', '', L('dark', f.eye === 'happy' ? `M${n(x - w)} ${n(y + ry * 0.45)}Q${n(x)} ${n(y - ry)} ${n(x + w)} ${n(y + ry * 0.45)}` : `M${n(x - w)} ${n(y - ry * 0.2)}Q${n(x)} ${n(y + ry * 0.7)} ${n(x + w)} ${n(y - ry * 0.2)}`, 4.5)); }
    const b = 1 + 0.16 * f.wide; const gx = f.gx * rx * 0.38; const gy = f.gy * ry * 0.3;
    return g('eye', scaleAt(b, b * max(0.09, 1 - f.lid), x, y), O('dark', x + gx, y + gy, rx, ry), O('white', x + gx + rx * 0.28, y + gy - ry * 0.34, rx * 0.32, rx * 0.32));
  }
  const brow = (x, y, side, v, w) => { const up = v > 0 ? -v * 5 : v * 2; const a = v > 0 ? -v * 2.5 : v * 6; return L('dark', `M${n(x - side * w)} ${n(y + up + a * 0.8)}L${n(x + side * w)} ${n(y + up - a * 0.5)}`, 3.8, { opacity: n(clamp(abs(v) * 1.6)) }); };
  function mouth(x, y, w, f, open) {
    const o = max(0, open);
    if (f.mouth === 'o') return O('dark', x, y + 4, 4.6 + 2 * o, 5.6 + 3 * o);
    if (f.mouth === 'wobble') return L('dark', `M${n(x - w)} ${n(y + 3)}q${n(w * 0.5)} -6 ${n(w)} 0t${n(w)} 0`, 4);
    if (f.mouth === 'flat' && o < 0.2) return L('dark', `M${n(x - w * 0.7)} ${n(y + 1)}Q${n(x)} ${n(y + 3)} ${n(x + w * 0.7)} ${n(y)}`, 4);
    if (o < 0.08) return L('dark', `M${n(x - w)} ${n(y)}Q${n(x)} ${n(y + w * 0.85)} ${n(x + w)} ${n(y)}`, 4);
    const low = n(y + 5 + 15 * o); return g('talk', '', P('dark', `M${n(x - w)} ${n(y - 1)}Q${n(x)} ${n(y + 2)} ${n(x + w)} ${n(y - 1)}Q${n(x + w * 0.8)} ${low} ${n(x)} ${low}Q${n(x - w * 0.8)} ${low} ${n(x - w)} ${n(y - 1)}Z`), O('white', x, y + 4 + 11 * o, w * 0.5, 3.6 * o));
  }
  const foot = (cls, x, y, rx, ry, lift) => g('foot', move(0, -max(0, lift)), O(cls, x, y, rx, ry));

  // ───────── Rondo: the hole carries whatever it brings back
  function rondo(f) {
    const spots = { chin: [100 + 18 * f.dir, 180], ear: [100 + 50 * f.dir, 98], book: [100, 190], clap: [100 + 6 * f.dir, 178] }; const out = 1 - f.tuck; const a = arms(f, [45, 155, 146, 32 * out], spots); const walk = f.step ? sin(f.step * PI) * 7 : 0; const limb = 9 * out; const show = out > 0.05;
    return { arms: a, spots, top: [100, 58], hole: [100, 108], body: [show ? [foot('r4', 80, 194 - 14 * f.tuck, 13 * out, 7, walk), foot('r4', 120, 194 - 14 * f.tuck, 13 * out, 7, -walk)] : null, show && !a.both ? L('r4 arm', a.back.d, n(limb)) : null,
      g('ring', turn(f.h * 0.7 + f.wob * 0.5 + f.roll, 100, 130), P('r2', 'M100 77A31 31 0 1 1 99.990 77ZM102.500 83A28.500 28.500 0 1 0 102.510 83Z', { 'fill-rule': 'evenodd' }), P('r1', 'M100 68A62 62 0 1 1 99.990 68ZM100 79A29 29 0 1 0 100.010 79Z', { 'fill-rule': 'evenodd' }),
        P('r2', 'M158 108A62 62 0 0 1 60 178A66 66 0 0 0 158 108Z'), L('r3', 'M48 116Q52 98 62 89', 5.5),
        g('face', move(f.gx * 5, f.gy * 3), eye(74, 151, 7.5, 10, f), eye(126, 151, 7.5, 10, f), brow(72, 135, -1, f.brow, 7), brow(128, 135, 1, f.brow, 7), mouth(100, 157, 10, f, f.open * 0.8))),
      show && a.both ? L('r4 arm', a.back.d, n(limb)) : null, show ? L('r4 arm', a.front.d, n(limb)) : null] };
  }

  // ───────── Strata: three slabs, the one on top has the face
  /* What Strata wears in a place of a lesson, drawn for a head whose top is at y = 0; the bow tie sits on the slab in the middle
     and is dark, because some subjects have the color of that slab. */
  const HAT = Object.freeze({
    class: [P('hat', 'M76-10V6c12 7 36 7 48 0v-16L100 0z'), P('hat', 'M100-36L50-18l50 18 50-18z'), L('hat', 'M143-16V2', 4), O('hat', 143, 4, 4, 4)],
    city: [P('hat', 'M66 3c0-24 14-37 34-37s34 13 34 37z'), L('hat', 'M56 3h88', 7), P('hat2', 'M93-33h14V-9H93z')],
    farm: [P('hat', 'M74 2c0-21 8-30 26-30s26 9 26 30z'), L('hat', 'M48 1c32 8 72 8 104 0', 7), L('hat2', 'M76-7h48', 6)],
    shop: [P('hat', 'M68 3c0-21 12-31 32-31s32 10 32 31z'), L('hat', 'M44 2h72', 7), O('hat2', 100, -28, 5, 3.5)],
    lab: [L('hat2', 'M53 2q47-9 94 0', 6), h('circle', { class: 'glasses', cx: 84, cy: -8, r: 11 }), h('circle', { class: 'glasses', cx: 116, cy: -8, r: 11 })],
    state: [P('dark', 'M100 16L79 5v22zM100 16l21-11v22z'), O('hat', 100, 16, 6, 6)],
  });
  const HATS = Object.freeze(Object.keys(HAT));
  function strata(f, { hat }) {
    const gap = 11 * ease((f.sig - 0.3) / 0.7); const stair = 13 * f.fan * f.dir; const top = 82 - gap * 2; const spots = { chin: [100 + 14 * f.dir, 134 - gap * 2], ear: [100 + 50 * f.dir, 98 - gap * 2], book: [100, 158], clap: [100 + 6 * f.dir, 152 - gap] };
    const a = arms(f, [56 + stair * 0.3, 144 + stair * 0.3, 120 - gap * 1.4, 34], spots); const walk = f.step ? sin(f.step * PI) * 6 : 0; const sway = f.h * 0.35; const own = Object.hasOwn(HAT, hat) ? HAT[hat] : null;
    const slab = (at, x, y, w, high, r, ...kids) => { const e = x + w; const b = y + high; return g('slab', turn(r, x + w / 2, b), h('rect', { class: `${at}1`, x: n(x), y: n(y), width: w, height: high, rx: 12 }), P(`${at}2`, `M${n(e - 16)} ${n(y)}H${n(e - 12)}Q${n(e)} ${n(y)} ${n(e)} ${n(y + 12)}V${n(b - 12)}Q${n(e)} ${n(b)} ${n(e - 12)} ${n(b)}H${n(e - 26)}Q${n(e - 14)} ${n(b - 4)} ${n(e - 16)} ${n(y)}Z`), ...kids); };
    return { arms: a, spots, top: [100 + stair, top - 14], body: [foot('l2', 76, 196, 12, 6, walk), foot('l2', 124, 196, 12, 6, -walk),
      slab('l', 36 - stair, 162, 128, 32, 0), slab('m', 44, 132 - gap, 112, 32, sway * 0.5 - f.wob * 0.35, own && hat === 'state' ? g('wear', move(0, 132 - gap), own) : null), a.both ? null : L('t2 arm', a.back.d, 8),
      slab('t', 52 + stair, top, 96, 52, sway * 1.5 + f.wob * 0.6, own && hat !== 'state' ? g('wear', move(stair, top), own) : null,
        g('face', move(f.gx * 4 + stair, f.gy * 2.5), eye(82, top + 23, 9, 7.5, f), eye(120, top + 23, 9, 7.5, f), brow(82, top + 11, -1, f.brow, 8), brow(120, top + 11, 1, f.brow, 8), mouth(101, top + 34, 7, f, f.open * 0.55))),
      a.both ? L('t2 arm', a.back.d, 8) : null, L('t2 arm', a.front.d, 8)] };
  }

  // ───────── what comes with a movement
  const THING = {
    dots: (f, { top: [x, y] }) => [0, 1, 2].map(i => O('a1', x + f.dir * (24 + i * 15), y - 4 - i * 5 - 5 * max(0, sin((f.k - i * 0.16) * 2 * PI)), 4.5 + i, 4.5 + i)),
    marks: (f, d) => g('marks', `${move(d.arms.front.x + f.dir * 10, d.arms.front.y - 2)} scale(${f.dir} 1)`, [-28, 0, 28].map(a => L('a1', `M${n(5 + 5 * f.k)} 0H${n(12 + 7 * f.k)}`, 4.5, { transform: turn(a, -6, 0), opacity: n(1 - f.k * 0.7) }))),
    card: (f, d) => g('card', `${move(...(d.hole || d.top))} rotate(${n(4 * f.k)}) scale(.92)`, h('rect', { class: 'sheet', x: -22, y: -27, width: 44, height: 54, rx: 7 }), L('a1', 'M-7 -8Q-7 -16 0 -16T8 -8Q8 -2 0 1V5', 5.5), O('a1', 0, 14.5, 3.4, 3.4)),
    book: (f, d) => { const k = clamp(f.k); const x = v => n(mix(v, -v, k)); const up = sin(k * PI); return g('book', move(...d.spots.book), P('sheet', 'M0 -12Q-16 -22 -36 -16V12Q-16 6 0 16Q16 6 36 12V-16Q16 -22 0 -12Z'), L('a1', 'M0 -12V14', 3.5), L('dim', 'M-27 -6Q-17 -8 -9 -4M-27 2Q-17 0 -9 4M9 -4Q17 -8 27 -6M9 4Q17 0 27 2', 2.5), P('sheet', `M0 -12Q${x(18)} ${n(-22 - 14 * up)} ${x(36)} ${n(-16 - 10 * up)}L${x(36)} ${n(12 - 10 * up)}Q${x(18)} ${n(4 - 12 * up)} 0 16Z`, { opacity: k > 0 && k < 1 ? 1 : 0 })); },
    bits: (f, { top: [x, y] }) => [...Array(9)].map((_, i) => { const a = (200 + i * 17.5) * PI / 180; const q = (f.k + (i % 3) * 0.1) % 1; const r = 40 + 52 * ease(q); return h('rect', { class: ['a1', 'a2', 'a3'][i % 3], x: -4, y: -4, width: i % 2 ? 8 : 5, height: i % 2 ? 8 : 13, rx: 2, opacity: n(1 - q * q), transform: `${move(x + r * 1.25 * cos(a), y + 42 + r * 1.1 * sin(a) + 26 * q * q)} rotate(${n(i * 40 + q * 200)})` }); }),
    drop: (f, { top: [x, y] }) => P('a4', 'M0 -10Q9 3 7 8A7.500 7.500 0 0 1 -7 8Q-9 3 0 -10Z', { transform: move(x - f.dir * 48, y + 24 + 12 * f.k), opacity: n(1 - f.k * f.k) }),
  };
  /* The whole picture as a tree. who: 'ask' (Rondo) or 'tell' (Strata). hat: what Strata wears; prop: a small picture (pictograms.js), in
     Rondo's hole or in Strata's front hand. turned: it stands on the other side, so it faces the other way. */
  function draw(who, channels = {}, { hat = '', prop = '', turned = false } = {}) {
    const own = who === 'tell' ? 'tell' : 'ask'; const dir = (own === 'ask') === Boolean(turned) ? -1 : 1; const c = { ...STAND, ...channels }; const flat = own === 'ask' ? 1 - c.tuck : 1; // a ring that rolls stays on the ground
    const f = { ...c, dir, x: c.x * dir, y: own === 'ask' ? c.y * flat + 9 * c.tuck : c.y, r: c.r * dir * flat, h: c.h * dir * flat, gx: c.gx * dir, wob: c.wob * dir, roll: c.roll * dir };
    const d = own === 'ask' ? rondo(f) : strata(f, { hat }); const air = clamp(-f.y / 60); const held = prop && PG ? PG.inner(prop) : '';
    const more = f.show > 0.02 && Object.hasOwn(THING, f.thing) ? g('thing', f.show < 0.99 ? scaleAt(f.show, f.show, ...(f.thing === 'card' && d.hole ? d.hole : d.spots[f.thing] || d.top)) : '', THING[f.thing](f, d)) : null;
    const hand = held ? { ...(d.hole ? g('prop', `${move(d.hole[0] - 25, d.hole[1] - 25)} scale(.52)`) : g('prop', `${move(d.arms.front.x - 32, d.arms.front.y - 62)} scale(.667)`)), raw: held } : null;
    return h('svg', { class: `mc ${own}`, viewBox: '0 -11 200 216', 'aria-hidden': 'true' }, O('shade', 100 + f.x, 201, 50 * (1 - air * 0.5), 5, { opacity: n(1 - air * 0.5) }), g('all', `${move(f.x, f.y)} ${turn(f.r, 100, 200)} ${scaleAt(1 - f.s * 0.7, 1 + f.s, 100, 200)}`, d.body, more, hand));
  }
  const svg = (who, channels, more) => text(draw(who, channels, more));
  return { STAND, HATS, draw, svg, mix, clamp, ease, THINGS: Object.freeze(Object.keys(THING)), NAMES: Object.freeze({ ask: 'Rondo', tell: 'Strata' }) };
});
