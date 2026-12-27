'use strict';
/* From a PDF to questions, with the 22 small PDFs of test/fixtures/pdf-bench (ADR-028). `npm run bench:pdf` prints the same numbers for
   each file; here they may not get worse. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { measure } = require('./pdf-question-bench');

const names = fs.readdirSync(path.join(__dirname, 'fixtures', 'pdf-bench', 'pdf')).map(f => f.replace(/\.pdf$/, ''));
const results = Promise.all(names.map(measure)); const total = (rows, of) => rows.reduce((n, r) => n + of(r), 0);

test('reading: every marked fact arrives whole and every heading is found, in all eight kinds of layout', async () => {
  for (const r of await results) { assert.equal(r.readRight, r.facts, `${r.id}: facts read right`); assert.deepEqual([r.headsMissed, r.headsWrong], [[], []], r.id); }
});

test('questions: nearly every fact is asked about, and none comes from a broken sentence or from text that is no lesson', async () => {
  const all = await results; const facts = total(all, r => r.facts);
  assert.ok(total(all, r => r.asked) >= facts * 0.95, `${total(all, r => r.asked)} of ${facts} facts are asked about`);
  for (const r of all) { assert.ok(r.asked >= r.facts * 0.75, `${r.id}: ${r.asked} of ${r.facts}`); assert.equal(r.broken + r.junk + r.invalid, 0, r.id); assert.ok(r.longest <= Math.max(2, r.choices * 0.07), `${r.id}: the longest answer gives it away`); }
});

test('questions: a false statement is never something the file says', async () => {
  const plain = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const r of await results) {
    const said = new Set(r.rows.flatMap(({ q }) => q.source.map(s => plain(s.quote))));
    for (const { q } of r.rows) if (q.type === 'truefalse' && !q.payload.correct) assert.ok(!said.has(plain(q.payload.statement)), `${r.id}: ${q.payload.statement}`);
  }
});
