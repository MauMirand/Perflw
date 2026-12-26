'use strict';
/* Drawings for a topic that the pictures know nothing about (ADR-027): boxes, dots and a line with the sentence's own words, and pictures
   that only come when the file is about their subject. */
const test = require('node:test'); const assert = require('node:assert/strict');
const W = require('../src/word-drawings'); const D = require('../src/concept-drawings'); const { pictureOf, fieldsOf } = require('../src/picture-words');
const section = (number, title, ...keyPoints) => ({ number, title, description: '', keyPoints });
const three = text => { const c = W.clauseOf(text); return c && [c.who, c.verb, c.rest]; };

test('a sentence in three: who, the verb with its small words, the rest whole', () => {
  assert.deepEqual(three('An array stores items next to each other in memory.'), ['Array', 'stores', 'items next to each other in memory']);
  assert.deepEqual(three('A suspension bridge hangs from cables.'), ['Suspension bridge', 'hangs from', 'cables']);
  assert.deepEqual(three('The crust is broken into plates that move slowly.'), ['Crust', 'is broken into', 'plates that move slowly']);
  assert.deepEqual(three('Correlation does not prove causation.'), ['Correlation', 'does not prove', 'causation'], 'a "not" is never lost');
  assert.deepEqual(three('Ang wika ay salamin ng kultura ng isang bansa.'), ['Wika', 'ay', 'salamin ng kultura ng isang bansa']);
  for (const no of ['It stores items in memory.', 'A node points at them.', 'When magma cools, igneous rock forms.', 'Input costs, technology and taxes.', 'Harvest shares reduce income.',
    'The mean is the sum of all of the values in the whole data set divided by how many of them there are.', 'Stack', '']) assert.equal(W.clauseOf(no), null, no);
});

test('numbers: so many of something, and from here to there', () => {
  assert.deepEqual(W.countIn('The OSI model has seven layers.', ''), { n: 7, text: 'Seven layers', noun: 'layers', whole: 'OSI model' });
  assert.deepEqual(W.countIn('Each node of a binary tree has at most two children.', ''), { n: 2, text: 'At most two children', noun: 'children', whole: 'Each node of a binary tree' }, '"at most" stays');
  assert.deepEqual(W.countIn('Eight planets orbit the Sun.', 'The Solar System'), { n: 8, text: 'Eight planets', noun: 'planets', whole: 'Solar System' });
  for (const no of ['The lecture has two hours.', 'The city has 3 million people.', 'The tank holds 12 liters.', 'The model has layers.', 'It has two parts.']) assert.equal(W.countIn(no, ''), null, no);
  assert.deepEqual(W.rangeIn('A normal adult pulse is 60 to 100 beats per minute.'), { from: '60', to: '100', unit: 'beats per minute', whole: 'Normal adult pulse' });
  for (const no of ['The war lasted from 1914 to 1918.', 'The pulse is 100 to 60 beats.', 'The score is 3 to 4.']) assert.equal(W.rangeIn(no), null, no);
});

test('two things next to each other only when they are two sides of one thing', () => {
  assert.deepEqual(W.versusOf(['A stack removes the last item that was added.', 'A queue removes the first item that was added.'], 'Stacks and Queues').items.map(i => i.text), ['Stack', 'Queue']);
  assert.deepEqual(W.versusIn('Rationalists trust reason, while empiricists trust the senses.').items, [{ text: 'Rationalists', said: 'Trust reason' }, { text: 'Empiricists', said: 'Trust the senses' }]);
  assert.equal(W.versusOf(['A limit is the value a function approaches.', 'A function is continuous when its limit equals its value.'], 'Limits'), null);
  assert.equal(W.versusOf(['The derivative is the slope of the tangent line.', 'The derivative of position is velocity.'], 'Derivatives'), null);
  assert.equal(W.versusIn('Willingness alone is not enough; a buyer must also have the money to pay.'), null);
});

test('a word only brings its picture into a file about its subject', () => {
  assert.equal(pictureOf('An array stores items in memory.'), ''); assert.equal(pictureOf('Shops and stores sell goods.', { title: 'Stores' }), 'market');
  assert.equal(pictureOf('A muscle contracts.'), ''); assert.equal(pictureOf('Harmony supports the melody.'), 'music'); assert.notEqual(pictureOf('A binary tree has nodes.'), 'tree');
  const shop = fieldsOf('Prices rise when customers buy more goods.'); assert.ok(shop.has('money')); assert.equal(pictureOf('The stores open early.', { fields: shop }), 'market'); assert.equal(pictureOf('The stores open early.', { fields: new Set() }), '');
  assert.equal(pictureOf('Ang magsasaka ay nagtatanim ng palay.'), 'farm');
});

test('a topic of any subject gets drawings, and never a word that is not in the file', () => {
  const topic = [section('1', 'Arrays', 'An array stores items next to each other in memory.'), section('2', 'Stacks and Queues', 'A stack removes the last item that was added.', 'A queue removes the first item that was added.'),
    section('3', 'Binary Trees', 'Each node of a binary tree has at most two children.'), section('4', 'Instruments', 'The strings include the violin, viola, cello and double bass.'), section('5', 'Pang-uri', 'Ang pang-uri ay salitang naglalarawan ng pangngalan.')];
  const rows = D.drawingsFor(topic); assert.deepEqual(rows.map(r => r.art.kind), ['link', 'versus', 'count', 'parts', 'link']);
  const file = topic.flatMap(s => [s.title, ...s.keyPoints]).join(' ').toLowerCase();
  const texts = x => (x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['text', 'said', 'whole', 'verb'].includes(k) && typeof v === 'string' ? [v] : texts(v))) : []);
  for (const t of rows.flatMap(r => texts(r.art))) assert.ok(file.includes(t.toLowerCase()), t);
  assert.ok(rows.every(r => !JSON.stringify(r.art).match(/"pic":"[a-z]/)), 'no picture knows this subject');
});

test('a lesson shows the words themselves only where it has no picture that tells something', () => {
  const { scenesFor } = require('../src/lesson-scenes'); const beat = (title, text) => scenesFor([{ kind: 'idea', title, more: false, blocks: [{ kind: 'text', text }] }])[0].beats[0];
  assert.equal(beat('Tragedy', 'A tragic hero falls because of a flaw.').draw.kind, 'link', 'no arrow down for a hero who falls'); assert.equal(beat('Arrays', 'Reading an item by its index takes constant time.').draw.kind, 'link', 'no book for reading an item');
  const heart = beat('The Heart', 'The left ventricle pumps blood to the body.'); assert.deepEqual([heart.pic, heart.draw], ['heart', undefined], 'a picture that fits stays');
  assert.equal(pictureOf('Insulin lowers blood sugar.'), 'sugar'); assert.equal(pictureOf('A melody is a row of notes.'), 'music'); assert.equal(pictureOf('A protagonist is the main character.'), '');
  assert.equal(D.linkFor('An array stores items in memory.').kind, 'link'); assert.equal(D.linkFor('An array stores items next to each other in memory and more.'), null, 'too long to stand between the two');
});
