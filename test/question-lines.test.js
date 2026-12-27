'use strict';
/* The lines of a section → statements that can stand alone (src/question-lines.js), and the questions made from lists and tables
   (src/question-lists.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { statementsOf, termIn, named } = require('../src/question-lines');
const maker = require('../src/question-maker');

const li = (...texts) => texts.map(text => ({ kind: 'li', text })); const p = text => ({ kind: 'p', text }); const sub = text => ({ kind: 'sub', text });
const said = (lines, title = 'Digestion') => statementsOf(lines, title).map(s => s.text);
/* The questions of one section, as the app makes them from a file with its whole text. */
const ask = (title, lines, more = []) => {
  const sections = [[title, lines], ...more].map(([t, l], i) => ({ number: String(i + 1), title: t, page: 1, description: '', keyPoints: [], lines: l }));
  return maker.questionsFor({ subjectId: 's', topic: { id: 't', title, fileId: 'f', whole: true }, file: { status: 'ready', keywords: [], sections, text: sections } });
};
const right = q => q.payload.options.filter(o => q.payload.correct.includes(o.id)).map(o => o.text).join();
const others = q => q.payload.options.filter(o => !q.payload.correct.includes(o.id)).map(o => o.text);

test('words before a colon or a dash and their meaning', () => {
  assert.deepEqual(termIn('Validity – the degree to which a test measures what it claims'), { word: 'Validity', meaning: 'the degree to which a test measures what it claims' });
  for (const text of ['Note: read this first at home', 'It is known: the cell divides', 'Tools include:']) assert.equal(termIn(text), null, text);
});

test('half sentences on a slide get the title they belong to; where the title names no thing they are left out', () => {
  assert.deepEqual(said(li('Responsible for routing packets from one network to another'), 'Network Layer'), ['Network Layer: Responsible for routing packets from one network to another']);
  assert.deepEqual(said(li('Set of tools a company uses to sell its product'), 'What is the marketing mix?'), ['Marketing mix: Set of tools a company uses to sell its product.']);
  assert.deepEqual(said(li('Makes troubleshooting easier'), 'Why use layers?'), []);
});

test('"It" and "They" become the thing the sentence before was about, when one or many agree', () => {
  assert.equal(named('It is about 6 meters long in an adult.', 'The small intestine is the main site of digestion.'), 'The small intestine is about 6 meters long in an adult.');
  assert.equal(named('They are found in the wall of the intestine.', 'The small intestine is the main site of digestion.'), '');
});

test('lists: a line with a colon and its items, a title with short items, and "Its elements are:"', () => {
  assert.deepEqual(said([p('The small intestine has three parts:'), ...li('duodenum', 'jejunum', 'ileum')]), ['The small intestine has three parts: duodenum, jejunum and ileum.']);
  assert.deepEqual(said(li('1) Physical', '2) Data link', '3) Network'), 'The seven layers'), ['The seven layers: Physical, Data link and Network.']);
  assert.deepEqual(said([sub('The four-fold test shows who is an employee. Its elements are'), ...li('the power of dismissal;', 'the payment of wages; and', 'the power of control.')]),
    ['The four-fold test shows who is an employee.', 'The elements of the four-fold test are: the power of dismissal, the payment of wages and the power of control.']);
  assert.equal(statementsOf(li('Homozygous means two of the same allele.', 'Heterozygous means two different alleles.'), 'Genotype and phenotype').filter(s => s.kind === 'list').length, 0, 'sentences are no list');
});

test('steps keep their order, and are not asked as statements of their own', () => {
  const [steps, ...rest] = statementsOf([sub('Steps in setting up a corporation'), ...li('Reserve a company name.', 'Prepare the articles of incorporation.', 'Pay the registration fees.')], 'Corporation');
  assert.equal(steps.order, true); assert.deepEqual(steps.items, ['Reserve a company name', 'Prepare the articles of incorporation', 'Pay the registration fees']); assert.deepEqual(rest, []);
});

test('rows of a table, and three short pairs as a table with one column', () => {
  const [row] = statementsOf(li('Corporation: Owners = Shareholders; Liability = Limited to their shares'), 'Forms'); assert.equal(row.kind, 'row');
  assert.deepEqual(row.cells, [{ head: 'Owners', text: 'Shareholders' }, { head: 'Liability', text: 'Limited to their shares' }]);
  assert.deepEqual(statementsOf(li('Port 80: HTTP', 'Port 443: HTTPS', 'Port 25: SMTP'), 'Common port numbers').map(s => [s.kind, s.name, s.cells[0].text]), [['row', 'Port 80', 'HTTP'], ['row', 'Port 443', 'HTTPS'], ['row', 'Port 25', 'SMTP']]);
});

test('questions about a table: a wrong answer stands in the same table, and what fits two is not asked', () => {
  const made = ask('The main forms', li('Sole proprietorship: Owners = One person; Liability = Unlimited', 'Partnership: Owners = Two or more persons; Liability = Unlimited', 'Corporation: Owners = Shareholders; Liability = Limited to their shares', 'Cooperative: Owners = Members; Liability = Limited to their contributions'));
  const which = made.filter(q => /^Which one fits “.*”\?$/.test(q.prompt)); assert.ok(which.length >= 3); assert.ok(!which.some(q => q.prompt.includes('“Liability: unlimited.')), 'two forms are unlimited');
  const owner = which.find(q => q.prompt === 'Which one fits “Owners: shareholders”?'); if (owner) assert.equal(right(owner), 'Corporation');
  for (const q of which) for (const t of others(q)) assert.ok(['Sole proprietorship', 'Partnership', 'Corporation', 'Cooperative'].includes(t), t);
});

test('questions about an order: what comes right after, with the other steps as wrong answers', () => {
  const made = ask('Stages of mitosis', li('Prophase: the chromosomes condense and become visible', 'Metaphase: the chromosomes line up at the middle of the cell', 'Anaphase: the sister chromatids are pulled apart', 'Telophase: a new nucleus forms around each set'));
  const order = ['Prophase', 'Metaphase', 'Anaphase', 'Telophase']; const next = made.find(q => /what comes right after/.test(q.prompt)); const [, given] = /“(.+)”/.exec(next.prompt);
  assert.equal(right(next), order[order.indexOf(given) + 1]); assert.ok(others(next).every(t => order.includes(t) && t !== given));
  const line = made.find(q => /line up at the middle.*Which one is it/.test(q.prompt)); assert.equal(right(line), 'Metaphase');
});

test('wrong answers are nouns of the file, once each, and a name stays whole', () => {
  const made = ask('Astronomy', [p('Nicolaus Copernicus argued that the Earth moves around the Sun.'), p('Galileo Galilei improved the telescope and observed the moons of Jupiter.'), p('Johannes Kepler showed that the planets move in ellipses because the Sun attracts them.'), p('Isaac Newton explained the motion of the planets with the law of gravity.')]);
  for (const q of made.filter(x => x.type === 'choice')) { const texts = q.payload.options.map(o => o.text.toLowerCase()); assert.equal(new Set(texts).size, texts.length); assert.ok(!texts.some(t => ['because', 'copernicus', 'improved', 'explained'].includes(t)), texts.join(' | ')); }
  assert.ok(made.some(q => q.type === 'choice' && right(q) === 'Nicolaus Copernicus'));
});

test('Filipino: "Ang X ay isang …" is a word with its meaning', () => {
  assert.deepEqual(maker.definitionOf('Ang bugtong ay isang palaisipan na may sukat at tugma.'), { word: 'bugtong', meaning: 'Isang palaisipan na may sukat at tugma', plural: false });
});
