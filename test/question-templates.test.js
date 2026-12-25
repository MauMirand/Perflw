'use strict';
/* Which sections of a file a topic has, and which text of a slide is a sentence (src/question-templates.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { topicOf, sectionsOf, isGeneric, ideaOf, isWhole, tidy } = require('../src/question-templates');

const file = { sections: [{ number: '1', title: 'Ionic bonds' }, { number: '1.1', title: 'Lattices' }, { number: '2', title: 'Covalent bonds' }, { number: '10', title: 'Metals' }] };
const numbers = topic => sectionsOf(topic, file).map(s => s.number);

test('a topic that shares its file owns its section and the ones below it; without such a section it has all', () => {
  const rows = [{ id: 'a', title: 'Ionic bonds', fileId: 'f' }, { id: 'b', title: 'Everything', fileId: 'f' }];
  assert.deepEqual(numbers(topicOf(rows[0], rows)), ['1', '1.1'], '"10" is not below "1"'); assert.deepEqual(numbers(topicOf(rows[1], rows)), ['1', '1.1', '2', '10']);
  assert.deepEqual(sectionsOf({ title: 'x' }, null), []);
});

test('the only topic of a file has all of it, also when a slide has the same name', () => {
  const rows = [{ id: 'a', title: 'Ionic bonds', fileId: 'f' }, { id: 'b', title: 'Another file', fileId: 'g' }, { id: 'c', title: 'No file', fileId: null }];
  assert.deepEqual(numbers(topicOf(rows[0], rows)), ['1', '1.1', '2', '10']); assert.equal(topicOf(rows[2], rows).whole, false);
});

test('"Slide 19" names a place, so the idea itself is used', () => {
  for (const title of ['Slide 19', 'page 3', 'Section 2.1', 'Untitled', '4']) assert.ok(isGeneric(title), title);
  assert.equal(isGeneric('Decision making'), false);
  assert.equal(ideaOf({ title: 'Slide 19', description: 'This slide explains how managers decide. They compare options.' }), 'how managers decide'); assert.equal(ideaOf({ title: 'Lattices', description: 'x' }), 'Lattices');
});

test('half sentences and headings are told from sentences; bullets and shouted headings are cut off', () => {
  for (const text of ['are reports that summarize the position of a company.', 'Shows the balance of cash.', 'STATEMENT OF CHANGES IN EQUITY', 'Statement of Financial Position and Its Main Elements']) assert.equal(isWhole(text), false, text);
  for (const text of ['Assets are resources that a company controls.', 'mRNA carries the message.', 'Always the price moves first.']) assert.equal(isWhole(text), true, text);
  assert.equal(tidy('• Point   one'), 'Point one'); assert.equal(tidy('CHANGES IN EQUITY The statement shows it.'), 'The statement shows it.');
});
