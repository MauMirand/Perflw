'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MO = require('../src/motion.js');

/* Just enough of a page: a body with classes, and elements that record their style and animations. */
function page(...classes) {
  global.document = { body: { classList: { contains: name => classes.includes(name) } } };
  global.window = { matchMedia: () => ({ matches: false }) };
}
function bar(dataset) {
  const el = { dataset, style: { setProperty(name, value) { el.style[name] = value; } }, runs: [], animate(frames) { el.runs.push(frames); } };
  return el;
}
const scope = (...els) => ({ querySelectorAll: selector => els.filter(el => (selector === '[data-pct]' ? el.dataset.pct != null : selector === '[data-depth]' ? el.dataset.depth != null : false)) });
test.afterEach(() => { MO.forget(); delete global.document; delete global.window; });

test('percent keeps every value inside 0 to 100', () => {
  assert.deepEqual([62, '62', 0, -5, 140, 'x', undefined, NaN].map(MO.percent), [62, 62, 0, 0, 100, 0, 0, 0]);
});

test('a row slides only when it moved, and not from far away', () => {
  assert.deepEqual(MO.offset({ left: 10, top: 100 }, { left: 10, top: 40 }), { x: 0, y: 60 });
  assert.equal(MO.offset({ left: 10, top: 100 }, { left: 10, top: 100.4 }), null);
  assert.equal(MO.offset({ left: 0, top: 0 }, { left: 0, top: 5000 }), null);
  assert.equal(MO.offset(undefined, { left: 0, top: 0 }), null, 'a new row has nowhere to come from');
});

test('a named bar continues from its last value after a repaint', () => {
  page();
  const first = bar({ pct: '40', bar: 'routine' }); MO.fill(scope(first));
  assert.equal(first.style.width, '40%');
  assert.deepEqual(first.runs, [[{ width: '0%' }, { width: '40%' }]]);
  const next = bar({ pct: '80', bar: 'routine' }); MO.fill(scope(next));
  assert.deepEqual(next.runs, [[{ width: '40%' }, { width: '80%' }]]);
  const same = bar({ pct: '80', bar: 'routine' }); MO.fill(scope(same));
  assert.equal(same.style.width, '80%'); assert.deepEqual(same.runs, [], 'an unchanged bar stays still');
  const plain = bar({ pct: '25' }); MO.fill(scope(plain));
  assert.equal(plain.style.width, '25%'); assert.deepEqual(plain.runs, []);
  const row = bar({ depth: '3' }); MO.fill(scope(row));
  assert.equal(row.style['--depth'], '3');
});

test('reduced motion: values are set, nothing moves, and leaving is immediate', () => {
  page('motion-off');
  assert.equal(MO.reduced(), true);
  const el = bar({ pct: '55', bar: 'routine' }); MO.fill(scope(el));
  assert.equal(el.style.width, '55%'); assert.deepEqual(el.runs, []);
  assert.equal(MO.take(scope(el)).size, 0);
  let done = 0; MO.leave({ isConnected: true }, 'leaving', () => { done += 1; });
  assert.equal(done, 1);
});

test('the setting in Perflw wins over the system setting', () => {
  page('motion-on'); global.window.matchMedia = () => ({ matches: true });
  assert.equal(MO.reduced(), false);
  page(); global.window.matchMedia = () => ({ matches: true });
  assert.equal(MO.reduced(), true);
});

/* The page's CSP drops style="…" without an error the student or a developer would notice: the quiz bars and the
   score ring were always drawn full because of it. Markup carries data attributes instead (see src/motion.js). */
test('no page writes inline styles into markup', () => {
  const src = path.join(__dirname, '..', 'src');
  const files = fs.readdirSync(src, { recursive: true }).map(String).filter(name => /\.(js|html)$/.test(name) && !/vendor|node_modules/.test(name));
  assert.ok(files.length > 20, 'the source files were found');
  const found = files.filter(name => /<[a-z][^<>]*\sstyle=\\?["'$]/i.test(fs.readFileSync(path.join(src, name), 'utf8')));
  assert.deepEqual(found, []);
});

/* A page part for change(): it records its animations, and `end()` finishes them. */
function part(rect = { left: 0, top: 0, width: 800, height: 600 }) {
  const el = { id: 'main-panel', style: {}, isConnected: true, runs: [], getBoundingClientRect: () => rect, animate(frames, options) { const run = { frames, id: options.id, cancel: () => { run.stopped = true; if (run.oncancel) run.oncancel(); } }; el.runs.push(run); return run; } };
  return el;
}

test('moving between screens: the page changes in the same moment as the click, and then it moves', async () => {
  let runs = 0; const update = () => { runs += 1; }; const panel = part();
  page('motion-off'); global.document.querySelector = () => panel; global.document.startViewTransition = () => assert.fail('only a color theme needs both screens');
  MO.change(update, { kind: 'down' });
  assert.equal(runs, 1); assert.equal(panel.runs.length, 0, 'nothing moves without motion');
  page(); global.document.querySelector = () => panel; global.document.startViewTransition = () => assert.fail('only a color theme needs both screens');
  const done = MO.change(update, { kind: 'down' });
  assert.equal(runs, 2, 'the new screen is there before anything moves'); await done;
  assert.deepEqual(panel.runs.map(r => r.id), ['move-down', undefined]);
  assert.deepEqual(panel.runs[0].frames, [{ transform: 'translateY(44px)' }, { transform: 'none' }], 'a page further down comes up from below');
  MO.change(update, { kind: 'next' });
  assert.ok(panel.runs[0].stopped && panel.runs[1].stopped, 'the next move does not wait for the last one');
  assert.equal(panel.runs[2].id, 'move-next');
});

test('a zoom starts from the item that was opened', () => {
  const panel = part({ left: 200, top: 40, width: 800, height: 600 }); const card = { ...part({ left: 300, top: 140, width: 100, height: 60 }), id: 'card' };
  page(); global.document.querySelector = s => (s === '#card' ? card : panel);
  MO.change(() => {}, { kind: 'in', at: '#card' });
  assert.equal(panel.style.transformOrigin, '150px 130px'); assert.deepEqual(panel.runs[0].frames[0], { transform: 'scale(0.92)' });
  panel.runs[0].cancel(); assert.equal(panel.style.transformOrigin, '', 'nothing is left behind on the page');
});

test('another color theme goes through the browser when it can, and just changes when it cannot', async () => {
  let runs = 0; const update = () => { runs += 1; };
  page(); await MO.change(update, { kind: 'theme' });
  assert.equal(runs, 1);
});
