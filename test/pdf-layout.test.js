'use strict';
/* Lines on a page → blocks (src/pdf-layout.js), with lines made by hand. The whole way with real PDFs: test/pdf-questions.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { linesOf, withoutRunning, blocksOf } = require('../src/pdf-layout');

/* A line of text at x and y; `cells`: the same with columns, [[x, text], …]. */
const piece = (text, x, y, more = {}) => ({ text, x, y, width: text.length * 5, size: 11, bold: false, last: true, ...more });
const lines = (rows, page = 1) => linesOf(rows.flatMap(([text, x, y, more]) => (Array.isArray(text) ? text.map(([at, t], i) => piece(t, at, y, { last: i === text.length - 1, ...x })) : [piece(text, x, y, more)])), page);
const LONG = 'This line of a paragraph goes on until it reaches the right side of the page and'; // a full line
const show = blocks => blocks.map(b => `${b.kind}: ${b.text}`);

test('a paragraph goes on over its lines and ends where the space is larger', () => {
  const got = show(blocksOf(lines([[LONG, 70, 700], ['then it ends here.', 70, 686], ['A second paragraph starts lower down.', 70, 650]])));
  assert.deepEqual(got, [`p: ${LONG} then it ends here.`, 'p: A second paragraph starts lower down.']);
});

test('what stands at the same place on every page is no text of the lesson', () => {
  const texts = ['Digestion begins in the mouth.', 'Bile breaks up large drops of fat.', 'Villi take up the food.'];
  const page = n => lines([['BIO 101 Lecture notes', 70, 780], [texts[n - 1], 70, 600], [`Page ${n}`, 280, 30]], n);
  const left = withoutRunning([1, 2, 3].flatMap(page), 3, new Map([[1, 800], [2, 800], [3, 800]])); assert.deepEqual(left.map(l => l.text), texts);
});

test('bullets, also the ones of Word, become items; a longer item keeps its second line', () => {
  const got = show(blocksOf(lines([['\uF0B7 Peristalsis moves the food through the tract and the muscles of the wall do', 80, 700], ['this work without a thought.', 92, 686], ['\uF0B7 Villi take up the food.', 80, 672]])));
  assert.deepEqual(got, ['li: Peristalsis moves the food through the tract and the muscles of the wall do this work without a thought.', 'li: Villi take up the food.']);
});

test('a table becomes one item for each row, with the heads of its columns', () => {
  const row = (y, cells, bold = false) => [cells.map((t, i) => [70 + i * 150, t]), { bold }, y];
  const got = show(blocksOf(lines([row(700, ['Form', 'Owners', 'Liability'], true), row(684, ['Partnership', 'Two or more', 'Unlimited']), row(668, ['Corporation', 'Shareholders', 'Limited']), row(652, ['Cooperative', 'Members', 'Limited'])])));
  assert.ok(got.includes('li: Corporation: Owners = Shareholders; Liability = Limited'), got.join('\n'));
});
