'use strict';
/* A file as short pages to learn from (src/lesson-maker.js, ADR-018). The pages are made from real files, read the way the app reads them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const intel = require('../src/learning-intel');
const maker = require('../src/lesson-maker');

const BILL = `# How a Bill Becomes Law
A bill is a proposed law that has not been approved yet. In the Philippines both houses of Congress must agree before the President can sign it.
## The path of a bill
1. A member files the bill on first reading
2. A committee studies the bill and holds hearings
3. The house debates the bill on second reading
4. The members vote on third reading
## The veto
A veto is the power of the President to refuse a bill. Congress can override a veto because the constitution lets two thirds of each house vote again.
Do not confuse a bill with a law.
## Lapsing into law
A bill becomes law without a signature if the President does not act within 30 days. For example, several laws in 2019 lapsed into law this way.
`;
async function learn(buffer, name) {
  const type = path.extname(name).slice(1); const analysis = intel.analyze(await intel.extractBlocks(buffer, type), { fileName: name, fileType: type });
  return maker.lessonFor({ topic: { id: 't1', title: path.basename(name, `.${type}`), fileId: 'f1' }, sections: intel.sectionText(analysis), file: analysis });
}
const fixture = (...p) => path.join(__dirname, 'fixtures', ...p);
const flat = t => (typeof t === 'string' ? t : t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join(''));
const kinds = part => part.pages.map(p => p.kind);

test('a small file becomes one part: a start, ideas with games between, say it back, an end', async () => {
  const lesson = await learn(Buffer.from(BILL), 'How a Bill Becomes Law.md'); assert.equal(lesson.parts.length, 1); const [part] = lesson.parts; const all = kinds(part);
  assert.equal(all[0], 'start'); assert.equal(all.at(-1), 'end'); assert.equal(all.at(-2), 'back'); assert.equal(all.filter(k => k === 'idea').length, 4);
  assert.deepEqual(part.pages[0].goals, ['Say what a bill is', 'Put the steps of the path of a bill in order', 'Say why congress can override a veto']);
  assert.deepEqual(lesson.words.map(w => w.word), ['Bill', 'Veto']);
  const blocks = part.pages.filter(p => p.kind === 'idea').flatMap(p => p.blocks); const of = kind => blocks.find(b => b.kind === kind);
  assert.equal(flat(of('steps').items[1]), 'A committee studies the bill and holds hearings'); assert.match(of('why').because, /^the constitution lets two thirds/); assert.equal(flat(of('watch').text), 'Do not confuse a bill with a law.'); assert.equal(flat(of('example').text), 'Several laws in 2019 lapsed into law this way.');
  const order = part.pages.find(p => p.kind === 'order'); assert.deepEqual(order.steps.length, 4); assert.equal(order.steps[0], 'A member files the bill on first reading');
});

test('a word is marked where it is explained and opens its meaning where it comes again', async () => {
  const lesson = await learn(Buffer.from(BILL), 'Bill.md'); const ideas = lesson.parts[0].pages.filter(p => p.kind === 'idea'); const lead = i => ideas[i].blocks[0].text;
  assert.ok(lead(0).some(x => x.k === 'bill')); const later = lead(2).find(x => x.t); assert.equal(later.t, 'bill'); assert.equal(lesson.words[later.w].word, 'Bill');
});

test('every sentence on a page is from the file, and a long file becomes parts of at most seven ideas', async () => {
  for (const name of ['Chemical Bonding.md', 'Supply and Demand.md', 'The Industrial Revolution.md']) {
    const buffer = fs.readFileSync(fixture('learning-bench', name)); const lesson = await learn(buffer, name); const norm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const file = norm(buffer.toString('utf8'));
    assert.ok(lesson.parts.length >= 1, name); assert.equal(new Set(lesson.parts.map(p => p.key)).size, lesson.parts.length);
    for (const part of lesson.parts) {
      const ideas = part.pages.filter(p => p.kind === 'idea'); assert.ok(ideas.length >= 1 && ideas.length <= 7, `${name}: ${ideas.length} ideas`);
      for (const idea of ideas) for (const b of idea.blocks) for (const t of [b.text, ...(b.items || [])].filter(Boolean)) { const said = Array.isArray(t) || typeof t === 'string' ? flat(t) : t.meaning; for (const s of said.split(/(?<=[.;])\s+/)) assert.ok(file.includes(norm(s)), `${name}: "${s}" is not in the file`); }
    }
  }
});

test('games have one right answer, and never two in a row', async () => {
  for (const [folder, name] of [['learning-bench', 'Chemical Bonding.md'], ['learning-bench', 'The Industrial Revolution.md'], ['learning', 'Cell Biology Lecture 1.docx'], ['learning', 'Photosynthesis.pptx']]) {
    const lesson = await learn(fs.readFileSync(fixture(folder, name)), name);
    for (const part of lesson.parts) {
      for (const p of part.pages) {
        if (p.kind === 'gap') { assert.equal(p.options.filter(o => o === p.answer).length, 1); assert.equal(new Set(p.options).size, p.options.length); }
        if (p.kind === 'pairs') { assert.equal(new Set(p.pairs.map(x => x.word)).size, p.pairs.length); assert.equal(new Set(p.pairs.map(x => x.meaning)).size, p.pairs.length); }
        if (p.kind === 'truth' && !p.correct) assert.notEqual(p.text, p.fixed);
        if (p.kind === 'sort') { assert.equal(p.bins.length, 2); assert.ok([0, 1].every(b => p.items.some(i => i.bin === b))); }
      }
      const quick = kinds(part).map(k => ['gap', 'truth', 'order', 'sort'].includes(k)); assert.ok(!quick.some((q, i) => q && quick[i + 1]), `${name}: ${kinds(part).join(' ')}`);
    }
  }
});

test('the same file gives the same lesson, so the place in it can be kept', async () => {
  const one = await learn(Buffer.from(BILL), 'Bill.md'); const two = await learn(Buffer.from(BILL), 'Bill.md'); assert.deepEqual(one, two);
});

test('a file without text gives no lesson, and hostile text stays text', async () => {
  assert.equal(maker.lessonFor({ topic: { id: 't', title: 'Scan' }, sections: [], file: {} }).parts.length, 0);
  const lesson = await learn(Buffer.from('# <img src=x onerror=alert(1)>\nA script is a <script>alert(1)</script> thing that runs on a page. It is not run here, it is only read by the student.\n'), 'x.md');
  for (const p of lesson.parts.flatMap(x => x.pages)) assert.equal(typeof (p.title || ''), 'string');
});

test('the text for the model is the text of the page', async () => {
  const lesson = await learn(Buffer.from(BILL), 'Bill.md'); const idea = lesson.parts[0].pages.filter(p => p.kind === 'idea')[2];
  assert.match(maker.plainText(idea), /^A veto is the power of the President to refuse a bill\./); assert.match(maker.plainText(idea), /two thirds of each house/);
});
