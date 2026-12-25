'use strict';
/* The places where a lesson is acted out (ADR-019), drawn for Perflw. A place is only a hint behind the two characters: flat shapes a
   little off the color of the page, like the floating shapes, with the middle left free for the picture of the scene.

   Field: 860 × 250, the floor at the bottom. a = a touch of the subject's color, b = a touch of the text's color, c = the page itself. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwPlaces = factory();
})(globalThis, function () {
  const r = (cls, x, y, w, h, rx = 0) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/>`;
  const c = (cls, x, y, q) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${q}"/>`;
  const d = (cls, path) => `<path class="${cls}" d="${path}"/>`;
  const row = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('');
  const tree = (x, k = 1) => r('b', x - 5 * k, 250 - 60 * k, 10 * k, 60 * k) + c('a', x, 250 - 84 * k, 36 * k) + c('a', x - 24 * k, 250 - 62 * k, 24 * k) + c('a', x + 24 * k, 250 - 62 * k, 24 * k);
  const cloud = (x, y, k = 1) => d('b', `M${x} ${y}a${18 * k} ${18 * k} 0 0 1 4-${35 * k} ${28 * k} ${28 * k} 0 0 1 ${54 * k}-4 ${20 * k} ${20 * k} 0 0 1 ${6 * k} ${39 * k}z`);
  const house = (x, w, h, cols, rows) => r('a', x, 250 - h, w, h, 4) + row(cols * rows, i => r('c', x + 12 + (i % cols) * ((w - 24 - 12) / Math.max(1, cols - 1)), 250 - h + 16 + Math.floor(i / cols) * 28, 12, 15, 2));
  const flask = (x, y, k = 1) => d('a', `M${x} ${y}h${14 * k}v${16 * k}l${16 * k} ${28 * k}a6 6 0 0 1-5 9h${-36 * k}a6 6 0 0 1-5-9l${16 * k}-${28 * k}z`);

  const DRAW = {
    class: () => r('a', 210, 26, 440, 150, 10) + r('c', 222, 38, 416, 126, 5) + r('b', 210, 178, 440, 9, 4) + r('b', 30, 66, 120, 8, 3) + row(6, i => r(i % 2 ? 'b' : 'a', 40 + i * 16, 66 - [44, 36, 48, 40, 46, 34][i], 12, [44, 36, 48, 40, 46, 34][i], 2)) + r('b', 30, 142, 120, 8, 3) + c('a', 124, 122, 20) + c('b', 756, 72, 36) + c('c', 756, 72, 27) + d('b', 'M752 50h8v20l14 10-5 6-17-12z'),
    lab: () => r('b', 24, 86, 210, 9, 4) + flask(56, 33) + r('a', 118, 32, 16, 54, 8) + r('b', 142, 44, 16, 42, 8) + r('a', 166, 26, 16, 60, 8) + r('b', 626, 86, 210, 9, 4) + r('a', 652, 26, 44, 60, 6) + flask(728, 33) + r('b', 780, 38, 34, 48, 5) + r('b', 24, 168, 230, 12, 4) + r('b', 40, 180, 10, 70) + r('b', 228, 180, 10, 70) + r('b', 606, 168, 230, 12, 4) + r('b', 622, 180, 10, 70) + r('b', 810, 180, 10, 70) + c('a', 330, 40, 12) + c('a', 366, 64, 8) + c('a', 524, 44, 10) + c('a', 490, 70, 6),
    shop: () => [0, 1].map(k => { const x = k ? 580 : 20; return row(6, i => d(i % 2 ? 'b' : 'a', `M${x + i * 43} 44h43v26a21.5 21.5 0 0 1-43 0z`)) + r('b', x + 6, 88, 9, 162) + r('b', x + 243, 88, 9, 162) + r('b', x + 18, 176, 222, 74, 4) + row(5, i => c('a', x + 44 + i * 42, 166, 16)); }).join('') + r('a', 350, 30, 160, 44, 10) + r('b', 372, 0, 6, 30) + r('b', 482, 0, 6, 30),
    city: () => house(20, 88, 176, 3, 5) + r('b', 118, 250 - 116, 78, 116, 4) + house(206, 74, 204, 2, 6) + r('b', 290, 250 - 84, 70, 84, 4) + r('b', 500, 250 - 96, 76, 96, 4) + house(586, 90, 190, 3, 5) + r('b', 686, 250 - 130, 62, 130, 4) + d('a', 'M756 250V150l32 24v-24l32 24v-70h20v146z') + cloud(390, 56),
    farm: () => c('a', 700, 58, 34) + cloud(140, 70, 1.1) + cloud(480, 52, 0.8) + d('b', 'M0 250v-62c130-60 250-56 380-6 150-52 310-50 480 8v60z') + d('a', 'M0 250v-24c220-50 420-30 860-12v36z') + tree(70, 1.35) + tree(796, 1.2) + tree(258, 0.8),
    state: () => d('a', 'M430 10L180 84h500z') + r('a', 180, 90, 500, 16, 3) + row(8, i => r('b', 206 + i * 60, 112, 28, 116, 4)) + r('a', 168, 230, 524, 20, 3) + [62, 790].map((x, i) => r('b', x, 30, 7, 220, 3) + d('a', i ? `M${x} 34c-26-12-46 12-74 0v52c28 12 48-12 74 0z` : `M${x + 7} 34c26-12 46 12 74 0v52c-28 12-48-12-74 0z`)).join(''),
    home: () => r('a', 60, 30, 150, 130, 8) + r('c', 72, 42, 58, 106, 3) + r('c', 140, 42, 58, 106, 3) + r('b', 48, 160, 174, 9, 4) + r('b', 330, 34, 74, 58, 5) + r('c', 340, 44, 54, 38, 3) + r('a', 424, 48, 48, 60, 5) + r('c', 433, 57, 30, 42, 3) + d('a', 'M600 176a18 18 0 0 1 36 0v18h150v-18a18 18 0 0 1 36 0v66H600z') + r('b', 630, 128, 162, 66, 18) + r('b', 546, 112, 7, 138, 3) + d('a', 'M528 60h44l18 54h-80z'),
    world: () => c('a', 160, 62, 32) + cloud(560, 62) + d('b', 'M0 214L120 96l70 74 60-52 110 96z') + d('b', 'M600 214l90-84 64 58 40-34 66 60z') + d('a', 'M0 250v-40c36-18 72-18 108 0s72 18 108 0 72-18 108 0 72 18 108 0 72-18 108 0 72 18 108 0 72-18 108 0 68 16 104 2v38z') + r('b', 402, 92, 6, 82) + d('a', 'M414 96c30 14 44 40 44 72h-44z') + d('b', 'M360 178h112l-18 26h-76z'),
  };
  const NAMES = Object.freeze(Object.keys(DRAW));
  const svg = name => (Object.hasOwn(DRAW, name) ? `<svg class="sc-place" viewBox="0 0 860 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${DRAW[name]()}</svg>` : '');
  return { NAMES, svg };
});
