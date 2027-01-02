'use strict';
/* Reading a lesson aloud (ADR-040): sentences with their places on the screen, and only voices of this computer. */
const test = require('node:test'); const assert = require('node:assert/strict'); const M = require('../src/listen-model');

test('sentences keep their place in the text, whatever spaces stand there', () => {
  const text = '  Oxygen is released.\n  Animals need it,\u00a0as Dr. Cruz says.  '; const all = M.sentencesIn(text);
  assert.deepEqual(all.map(s => s.text), ['Oxygen is released.', 'Animals need it, as Dr. Cruz says.']); assert.deepEqual(all.map(s => text.slice(s.from, s.to)), ['Oxygen is released.', 'Animals need it,\u00a0as Dr. Cruz says.']);
  assert.deepEqual(M.sentencesIn(' . \u00a0 '), []); assert.deepEqual(M.sentencesIn(null), []);
});
test('a very long sentence is cut at a comma, and nothing is lost', () => {
  const text = `${'The market moves, and the price follows it, '.repeat(12)}until it rests.`; const all = M.sentencesIn(text); assert.ok(all.length > 1 && all.every(s => s.text.length <= 261)); assert.equal(all.map(s => s.text).join(' '), text); for (const s of all) assert.equal(text.slice(s.from, s.to), s.text);
});
test('a voice that sends the text to a server is never used', () => {
  const online = { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: true }; const david = { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true }; const other = { name: 'Microsoft Hedda - German (Germany)', lang: 'de-DE', localService: true };
  assert.equal(M.voiceFor([online, other, david], online.name), david); assert.equal(M.voiceFor([online], ''), null); assert.equal(M.voiceFor([online, other], ''), other); assert.equal(M.voiceFor(null, ''), null); assert.equal(M.shortName(david.name), 'David'); assert.equal(M.speedOf('nonsense'), 1);
  const pablo = { name: 'Microsoft Pablo - Spanish (Spain)', lang: 'es-ES', localService: true, default: true }; assert.deepEqual(M.voicesOf([pablo, online, david]).map(v => v.name), [david.name, pablo.name], 'English comes first, the others can be chosen');
  assert.equal(M.voiceFor([pablo, david], ''), david, 'the lessons speak English'); assert.equal(M.voiceFor([pablo, david], pablo.name), pablo); assert.equal(M.labelOf(david), 'David'); assert.equal(M.labelOf(pablo), 'Pablo, Spanish'); assert.equal(M.labelOf({ name: 'Microsoft X - Y', lang: '??' }), 'X');
});
