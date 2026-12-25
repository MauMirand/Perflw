'use strict';
// Color themes: every theme sets the same names, the colors reach WCAG AA, and pages take their colors only from those names.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const TONES = require('../src/tones').COUNT;
const TH = require('../src/theme.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = bare(read('styles.css')); const themes = bare(read('themes.css'));
/* { name: value } of the rule with exactly this selector. */
function names(css, selector) {
  const at = css.indexOf(`${selector} {`); assert.ok(at >= 0, `rule ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)).replace(/url\("[^"]*"\)/g, 'url()');
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
}
const base = names(styles, ':root, [data-theme="black"]');
const colorsOf = id => (id === 'black' ? base : { ...base, ...names(themes, `[data-theme="${id}"]`) });
const LIGHT = { 'data-mode': '[data-mode="light"] ' };
const toneOf = (mode, n) => names(mode === 'light' ? themes : styles, `${mode === 'light' ? LIGHT['data-mode'] : ''}[data-tone="${n}"]`);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = hex => { const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('an unknown or missing choice is the Black theme', () => {
  assert.equal(TH.clean('daylight'), 'daylight'); assert.equal(TH.clean('neon'), 'black'); assert.equal(TH.clean(undefined), 'black');
  const store = value => ({ getItem: () => value });
  assert.equal(TH.saved(store('{"theme":"paper"}')), 'paper');
  assert.equal(TH.saved(store(null)), 'black'); assert.equal(TH.saved(store('not json')), 'black');
  assert.equal(TH.saved({ getItem() { throw new Error('storage unavailable'); } }), 'black');
  const el = { dataset: {} }; TH.apply('paper', el); assert.deepEqual(el.dataset, { theme: 'paper', mode: 'light' });
});

test('every theme sets the same colors', () => {
  const [first, ...rest] = TH.LIST.filter(t => t.id !== 'black').map(t => [t.id, Object.keys(names(themes, `[data-theme="${t.id}"]`)).filter(n => !n.startsWith('shade')).sort()]);
  for (const [id, list] of rest) assert.deepEqual(list, first[1], `${id} and ${first[0]}`);
  for (const name of first[1]) assert.ok(name in base, `--${name} is a color of the Black theme too`);
  for (const t of TH.LIST) if (t.mode === 'light') assert.match(themes, new RegExp(`\\[data-theme="${t.id}"\\] \\{\\s*color-scheme: light;`));
});

test('text, buttons and answers are readable in every theme', () => {
  const pairs = [];
  for (const text of ['text', 'text-2', 'muted', 'dim']) for (const under of ['main', 'card', 'band', 'float', 'raised', 'rail', 'deep']) pairs.push([text, under]);
  pairs.push(['ink', 'text'], ['ink', 'now'], ['ink', 'strong'], ['ink', 'right'], ['ink', 'wrong'], ['text', 'chip'], ['text-2', 'chip'], ['text', 'now-bg'], ['now', 'main'], ['now', 'now-bg'], ['now', 'raised'], ['live-ink', 'live'],
    ['right', 'right-bg'], ['wrong', 'wrong-bg'], ['muted', 'right-bg'], ['muted', 'wrong-bg'], ['right', 'main'], ['wrong', 'main'], ['bad', 'main'], ['bad', 'card'], ['bad', 'float'], ['ok', 'main'], ['ok', 'card'], ['warn', 'main'], ['warn', 'card'], ['warn-fg', 'warn-bg'], ['info', 'deep']);
  const low = [];
  for (const t of TH.LIST) { const c = colorsOf(t.id); for (const [a, b] of pairs) { const r = contrast(c[a], c[b]); if (r < 4.5) low.push(`${t.id}: --${a} on --${b} is ${r.toFixed(2)}`); } }
  assert.deepEqual(low, []);
});

test('subject colors are readable on dark and on light pages', () => {
  const low = [];
  for (const t of TH.LIST) for (let n = 1; n <= TONES; n++) {
    const tone = toneOf(t.mode, n); const c = colorsOf(t.id);
    for (const [what, r, need] of [['text on its fill', contrast(tone['tone-fg'], tone['tone-bg']), 4.5], ['running', contrast(c['live-ink'], tone['tone-live']), 4.5], ['dot on the page', contrast(tone.tone, c.main), 3], ['dot in the menu', contrast(tone.tone, c.rail), 3]]) if (r < need) low.push(`${t.id}, tone ${n}, ${what}: ${r.toFixed(2)}`);
  }
  assert.deepEqual(low, []);
});

test('text stays readable where a floating shape lies behind it', () => {
  // The strongest shape is a line of .05 + .07 × 1 (drift.css); two that overlap are the worst case for a moment, one is the usual one.
  const over = (top, under, a) => `#${rgb(top).map((v, i) => Math.round(v * a + rgb(under)[i] * (1 - a)).toString(16).padStart(2, '0')).join('')}`;
  const low = [];
  for (const t of TH.LIST) for (let n = 1; n <= TONES; n++) {
    const c = colorsOf(t.id); const tone = toneOf(t.mode, n); const one = over(tone.tone, c.main, 0.12); const two = over(tone.tone, one, 0.085);
    for (const [text, under, need] of [['text', two, 4.5], ['text-2', two, 4.5], ['muted', one, 4.5]]) { const r = contrast(c[text], under); if (r < need) low.push(`${t.id}, tone ${n}: --${text} is ${r.toFixed(2)}`); }
  }
  assert.deepEqual(low, []);
});

test('pages name their colors instead of writing them out', () => {
  // These keep their own colors in every theme: gradients and photos, the white paper of a study file with its marks, and buttons that are always red.
  const own = /\.cover\b|\.cover-btn|\.swatch|\.pj-cover|\.proj-art|\.proj-x|\.ln-pdfv|\.ln-reader|\.ann-(note|comment|select|btn\.sm|quote)|\.ls-q-quote|\.ln-image-icon|\.sb-(cover|heading|tool)|\.has-img|\.profile-avatar-scrim|\.btn-danger|\.tm-stop|\.chat-switch|\.pj-(tab-dot|save|prio)|^\d+%|^from|^to/;
  const left = [];
  for (const file of ['styles.css', 'projects.css', 'project-page.css', 'schedule-blocks.css', 'calendar.css', 'learning.css', 'learning-cycle.css', 'learning-path.css', 'learning-round.css', 'learning-lesson.css', 'learning-scenes.css', 'question-cards.css', 'benchmarks.css', 'drift.css', 'bricks.css']) {
    for (const [, selector, body] of bare(read(file)).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const s = selector.trim(); if (own.test(s) || s.includes('data-theme="black"') || s.startsWith('[data-tone') || /^\s*--series-1:/.test(body)) continue;
      const found = body.replace(/url\("[^"]*"\)/g, '').match(/#[0-9a-f]{3,8}\b|rgba?\((?!from)(?!var)[^)]*\)/gi);
      if (found) left.push(`${file}: ${s.slice(0, 60)} ${found.join(' ')}`);
    }
  }
  assert.deepEqual(left, []);
});

test('the logo is the same drawing in the app and in its icon, in the colors of the theme', () => {
  const outlines = text => [...text.matchAll(/<path class="logo-(now|ink)"[^>]*\bd="([^"]+)"/g)].map(m => `${m[1]} ${m[2]}`);
  const page = outlines(read('index.html'));
  assert.equal(page.length, 2); assert.deepEqual(page, outlines(read('../assets/brand/perflw-loop.svg')));
  assert.match(styles, /\.logo-now \{ fill: var\(--now\); \}\s*\.logo-ink \{ fill: var\(--text\); \}/);
});
