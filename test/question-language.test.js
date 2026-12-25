'use strict';
/* What the question maker reads in one sentence (src/question-language.js, ADR-021), and that it leaves a sentence alone when it is not sure. */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/question-language');

const none = (read, texts) => { for (const text of texts) assert.equal(read(text), null, text); };

test('why: "because", "so" and "so that"', () => {
  const slide = { what: 'metals are malleable', why: 'Layers of ions can slide' };
  assert.deepEqual(L.reasonIn('Layers of ions can slide, so metals are malleable.'), slide);
  assert.deepEqual(L.reasonIn('Metals are malleable because layers of ions can slide.'), { what: 'Metals are malleable', why: 'layers of ions can slide' });
  assert.equal(L.reasonIn('Leaves are thin so that light reaches every cell.').why, 'so that light reaches every cell');
  none(L.reasonIn, ['They fell because the price rose.', 'Prices fell because of the war.', 'Prices rose because it was cold in winter.', 'Prices fell partly because the harvest was good.', 'Metals are malleable.']);
});

test('what happens when: the condition can stand first or last', () => {
  assert.deepEqual(L.effectIn('When expenses are higher than revenue, the company reports a net loss.'), { joint: 'when', cause: 'expenses are higher than revenue', effect: 'the company reports a net loss', past: false });
  assert.equal(L.effectIn('A shortage happens when the price is below the equilibrium.').effect, 'A shortage happens');
  assert.equal(L.effectIn('When the Spanish discovered the Katipunan in August 1896, the fighting began.').past, true);
  none(L.effectIn, ['When heated, metals expand in every direction.', 'It falls when the price of a good rises.', 'Prices only rise if buyers want more of a good.', 'The gap is widest when it is cold.']);
});

test('what does it do: the verb must belong to the words before it', () => {
  const shift = L.doingIn('An improvement in technology usually shifts the supply curve to the right.'); assert.equal(shift.verb, 'shift'); assert.equal(shift.does, 'shifts the supply curve to the right'); assert.equal(shift.many, false);
  assert.equal(L.doingIn('Input costs, technology and taxes move the curve.').many, true);
  const rate = L.doingIn('The rate of reaction depends on temperature and light.'); assert.equal(rate.named, 'on'); assert.equal(rate.does, 'temperature and light');
  assert.equal(L.doingIn('High harvest shares paid as rent kept farmers poor.').verb, 'keep', 'not "shares"');
  none(L.doingIn, ['Leaves are green.', 'The oxygen released by plants fills the air.', 'You need two copies of a gene.', 'It carries the message to the ribosome.']);
});

test('a claim, and cases of an idea', () => {
  assert.deepEqual(L.claimIn('The law of demand states that buyers want less of a good when its price rises.'), { who: 'The law of demand', many: false, says: 'buyers want less of a good when its price rises' });
  none(L.claimIn, ['It shows that prices rise when goods are scarce.']);
  assert.deepEqual(L.caseIn('Taking a bank loan is an example of a financing activity.'), { idea: 'financing activity', cases: ['Taking a bank loan'], one: true });
  assert.deepEqual(L.caseIn('Internal stakeholders include employees, managers and owners.'), { idea: 'Internal stakeholders', cases: ['employees', 'managers', 'owners'], one: false });
  assert.deepEqual(L.caseIn('Mammals, such as whales and bats, feed their young with milk.').cases, ['whales', 'bats']);
  assert.deepEqual(L.caseIn('Homozygous means two of the same allele, such as BB or bb.'), { idea: 'Homozygous', cases: ['BB', 'bb'], one: true });
  none(L.caseIn, ['Expenses include what a company pays when it borrows.', 'Leaves are green.']);
});

test('a word with an opposite: only where the turned sentence is false for sure', () => {
  const turned = text => { const hit = L.oppositeIn(text); return hit && L.turned(text, hit); };
  assert.equal(turned('Dividends decrease equity.'), 'Dividends increase equity.'); assert.equal(turned('A higher price lowers the quantity demanded.'), 'A higher price raises the quantity demanded.');
  assert.equal(turned('This is an external cost.'), 'This is an internal cost.'); assert.equal(turned('It has an active part.'), 'It has a passive part.');
  none(turned, ['Prices may rise in winter.', 'The fall of Rome was slow.', 'Buyers and sellers meet in a market.', 'High school students learn this.', 'Imports give rise to debate.', 'Prices do not rise.']);
});

test('verbs and the names a file uses again and again', () => {
  assert.deepEqual(['slopes', 'carries', 'released', 'built', 'pushes', 'gave'].map(w => L.verbOf(w).base), ['slope', 'carry', 'release', 'build', 'push', 'give']); assert.equal(L.verbOf('curve'), null);
  assert.deepEqual(['carry', 'push', 'slope'].map(L.third), ['carries', 'pushes', 'slopes']);
  assert.deepEqual(L.phrasesOf(['The demand curve slopes down.', 'A shift of the demand curve follows.', 'The equilibrium price is where curves cross.', 'At the equilibrium price there is no shortage.', 'A shortage is the result.']), ['demand curve', 'equilibrium price', 'shortage']);
});
