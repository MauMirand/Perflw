'use strict';
/* The study page (ADR-023): what the guide says (src/study-guide.js), where a sentence ends (src/sentence-ends.js), and headings that
   do not shout (calmTitle in src/learning-intel.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const SG = require('../src/study-guide');
const { goesOn, isWholeThought } = require('../src/sentence-ends');
const { calmTitle } = require('../src/learning-intel');

const ready = (over = {}) => ({ status: 'ready', sections: [{ number: '1', keyPoints: [{ text: 'A gene is DNA.' }] }], ...over });
const missed = [{ kind: 'final', type: 'choice', prompt: 'Which law came first?', answer: 'PD 27', correctAnswer: 'RA 3844' }, { kind: 'practice', type: 'cloze', prompt: 'A gene is made of _____.', answer: '', correctAnswer: 'DNA' }];

test('the guide says one thing at a time: a missed question before everything else', () => {
  const first = SG.pick({ analysis: ready({ enrichment: { overview: 'Short.' } }), missed });
  assert.equal(first.kind, 'missed'); assert.equal(first.title, 'You missed this in your final exam'); assert.equal(first.of, 2); assert.equal(first.q, missed[0]);
  assert.equal(SG.pick({ analysis: ready(), missed, at: 1 }).text, 'A gene is made of …', 'the gap is not a row of lines');
  assert.equal(SG.pick({ analysis: ready(), missed, at: 2 }).i, 0, 'after the last comes the first');
  assert.equal(SG.pick({ analysis: ready(), missed, closed: true }).kind, 'tip', 'put aside');
  assert.equal(SG.pick({ analysis: ready(), missed, won: true }).kind, 'won');
});

test('without a missed question it tells how the file is doing, then the file in short', () => {
  assert.equal(SG.pick({ hasFile: false }), null);
  assert.equal(SG.pick({}).kind, 'busy'); assert.equal(SG.pick({ analysis: { status: 'pending' } }).kind, 'busy');
  assert.equal(SG.pick({ analysis: { status: 'failed', error: 'The file is locked.' } }).text, 'The file is locked.');
  assert.match(SG.pick({ analysis: ready({ images: { total: 4, read: 1, reading: { done: 1, total: 4 } } }) }).text, /^Picture 2 of 4\./);
  assert.equal(SG.pick({ analysis: { status: 'ready', empty: true, sections: [], images: { total: 3, read: 0 } } }).title, 'The text is in the pictures');
  assert.equal(SG.pick({ analysis: { status: 'ready', empty: true, sections: [] } }).title, 'I found no text here');
  const short = SG.pick({ analysis: ready({ enrichment: { overview: ' Genes  carry traits. ' } }) });
  assert.deepEqual([short.kind, short.who, short.text, short.ai], ['overview', 'tell', 'Genes carry traits.', true]);
});

test('an answer card has no empty half', () => {
  assert.deepEqual(SG.answers(missed[0]), { mine: { label: 'You answered', text: 'PD 27' }, right: { label: 'Correct', text: 'RA 3844' } });
  assert.deepEqual(SG.answers({ type: 'explain', answer: 'asd', correctAnswer: '' }), { mine: { label: 'You wrote', text: 'asd' }, right: null });
  assert.equal(SG.answers({ type: 'essay', answer: 'x', correctAnswer: 'Land goes to farmers.' }).right.label, 'What belongs in it');
  assert.equal(SG.answers({ type: 'choice', dontKnow: true, correctAnswer: 'B' }).mine.label, 'You did not know');
  assert.equal(SG.answers({ type: 'choice', answer: '', correctAnswer: 'B' }).mine.label, 'You left it open');
  assert.deepEqual(SG.answers({ type: 'choice', answer: 'B', correctAnswer: 'B' }).mine, { label: 'Right on the second try', text: '' });
});

test('a point with a short name in front is shown in two parts', () => {
  assert.deepEqual(SG.pointParts('Marcos Era: Presidential Decree No. 27 freed tenants.'), { name: 'Marcos Era', text: 'Presidential Decree No. 27 freed tenants.' });
  assert.deepEqual(SG.pointParts('S: The DNA is copied'), { name: 'S', text: 'The DNA is copied' });
  assert.deepEqual(SG.pointParts('Partnership: Owners = Two or more persons; Liability = Unlimited'), { name: 'Partnership', text: 'Owners: Two or more persons. Liability: Unlimited' }, 'a row of a table');
  assert.equal(SG.said('Partnership: Owners = Two or more persons; Liability = Unlimited'), 'Partnership. Owners: Two or more persons. Liability: Unlimited');
  for (const same of ['Newton found that force: F = m a.', 'Cells divide.', 'Port 80: HTTP']) assert.equal(SG.said(same), same);
  for (const whole of ['Cells divide.', 'The cell has three parts, and each of them does one job for it: energy, walls and a plan.', 'At 10:30 the class begins with a test.']) assert.equal(SG.pointParts(whole).name, '', whole);
});

test('an abbreviation does not end a sentence', () => {
  for (const [text, next] of [['as stated in Article II, Sec.', '21 of the Constitution'], ['The Land Registration Act No.', '496 came first.'], ['signed by Pres.', 'Aquino in 1988.'], ['signed by Pres. C.', 'Aquino'], ['some crops, e.g.', 'Rice'], ['See Art.', 'XIII']]) assert.ok(goesOn(text, next), `${text} | ${next}`);
  for (const [text, next] of [['Oranges hold vitamin C.', 'The body cannot store it.'], ['The answer is no.', 'Farmers kept the land.'], ['Farmers got land.', 'It was 1988.']]) assert.ok(!goesOn(text, next), `${text} | ${next}`);
});

test('a lead-in or a broken end is no key point', () => {
  for (const bad of ['The laws of this time include:', 'The state follows Article II, Sec.', 'Land was given to the', 'First,', '']) assert.ok(!isWholeThought(bad), bad);
  for (const good of ['The state follows Article II, Sec. 21.', 'Farmers own the land they till.', 'Rice, corn and sugar']) assert.ok(isWholeThought(good), good);
});

test('a heading in capitals is shown calmly, short names keep theirs', () => {
  assert.equal(calmTitle('AMERICAN ERA'), 'American Era');
  assert.equal(calmTitle('Cell Biology'), 'Cell Biology');
  assert.match(calmTitle('HISTORY OF CARP', new Set(['CARP'])), /CARP$/);
});

test('the outline, a bare title page and the references are no key points', () => {
  const only = [{ number: '1', title: 'Unit A' }, { number: '2', title: 'Unit B' }]; assert.equal(SG.worth(only).length, 2, 'where every section is a bare heading, the first is no title page');
  const part = (number, title, ...keyPoints) => ({ number, title, keyPoints, description: '' }); const titles = list => SG.worth(list).map(s => s.title);
  assert.deepEqual(titles([part('1', 'The OSI Model'), part('2', 'Outline', 'Why layers?'), part('3', 'What is a Network?', 'Devices that share data'), part('4', 'Questions?')]), ['What is a Network?']);
  assert.deepEqual(titles([part('1', 'The cell'), part('1.1', 'The nucleus', 'It holds the DNA'), part('2', 'VI. References', 'Reyes, 2018')]), ['The cell', 'The nucleus'], 'a heading over other headings stays');
  assert.deepEqual(titles([part('1', 'Outline', 'Read this')]), ['Outline'], 'a file with nothing else keeps it');
});
