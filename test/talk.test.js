'use strict';
/* Practicing a talk (ADR-039): what is measured in a recording, the advice, what is kept, and who may use the microphone. */
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const T = require('../src/talk-model'); const { mayListen } = require('../src/microphone'); const { registerHands } = require('../src/hands-ipc');
/* [seconds, decibels] parts, with a little unrest as in a real room. */
const made = (...parts) => parts.flatMap(([s, db]) => Array.from({ length: Math.round(s / T.STEP) }, (_, i) => db + ((i * 7) % 5) - 2)); const near = (a, b, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`); const talk = { minutes: 1 };
test('time, pauses and the first word, in a quiet and in a loud room', () => {
  for (const room of [-75, -48]) { const m = T.measure(made([1, room], [10, -22], [3, room], [5, -24], [0.4, room], [5, -22], [1, room])); assert.ok(m.heard); near(m.seconds, 25.4); near(m.start, 1); assert.equal(m.pauses.length, 1, 'the short gap is no pause, and neither is the silence at the end'); near(m.longest, 3); near(m.spoken, 20.4); near(m.stretch, 10.4); assert.equal(T.longOnes(m).length, 1); }
  assert.equal(T.measure(made([10, -80])).heard, false); assert.equal(T.measure([]).heard, false); assert.ok(T.measure(made([10, -25])).heard, 'talking without any silence'); assert.equal(T.measure(made([5, -70], [0.05, -20], [5, -70])).heard, false, 'a click is no voice');
});
test('one piece of advice, the most important first', () => {
  const head = (...parts) => T.advice(T.measure(made(...parts)), talk).head; const words = (n, db = -22) => Array.from({ length: n }, () => [[9, db], [0.8, -70]]).flat();
  assert.equal(head([30, -80]), 'I heard no voice'); assert.equal(head([20, -22], [1, -70]), 'Say more'); assert.equal(head(...words(8)), 'Too long'); assert.equal(head([15, -22], [3, -70], [15, -22], [3, -70], [20, -22]), 'Find your next point faster'); assert.equal(head([55, -22], [1, -70]), 'Take a breath'); assert.equal(head([6, -70], ...words(5)), 'Start at once'); assert.equal(head(...words(2), ...words(2, -26), ...words(2, -32)), 'Stay loud until the end'); assert.equal(head(...words(6, -46)), 'Speak up'); assert.equal(head(...words(6)), 'Good pace');
  for (const s of T.STARTERS) { assert.ok(T.pointsOf(s.text).length >= 3); assert.ok(T.MINUTES.includes(s.minutes)); assert.doesNotMatch(s.title + s.text, /[·—]/); } assert.equal(T.clock(119.6), '2:00'); const bars = T.barsOf(made([5, -70], [5, -20])); assert.ok(bars.length === 150 && bars[0] < 0.1 && bars[149] > 0.9);
});
test('the class listens, nods, waits, leans in and looks at the clock', () => {
  const part = (db, s) => Array.from({ length: Math.round(s / T.STEP) }, (_, i) => db + (i % 5) - 2); const talk = { minutes: 1 }; const mood = (...parts) => T.moodOf(parts.flatMap(([db, s]) => part(db, s)), talk);
  assert.equal(mood(), 'listen'); assert.equal(mood([-70, 2]), 'listen', 'nobody has to speak at once'); assert.equal(mood([-75, 0.5], [-24, 8]), 'nod'); assert.equal(mood([-75, 0.5], [-24, 8], [-75, 1]), 'nod', 'a short pause is a good one'); assert.equal(mood([-75, 0.5], [-24, 8], [-75, 2.4]), 'wait');
  assert.equal(mood([-75, 0.5], [-48, 8]), 'lean', 'too quiet'); assert.equal(mood([-80, 8]), 'lean', 'nothing to hear'); assert.equal(mood([-75, 0.5], [-24, 74]), 'time'); assert.equal(mood([-75, 0.5], [-24, 74], [-75, 3]), 'wait');
});

test('talks are kept per account, without any sound', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-talk-')); const calls = {}; registerHands({ on: (name, keys, run) => { calls[name] = run; }, dataDir: dir, now: () => 1e12 });
  try {
    fs.mkdirSync(path.join(dir, 'learning-files', 'u1'), { recursive: true }); const take = { at: '2027-01-02T06:00:00.000Z', seconds: 61, spoken: 50, longest: 2.1, pauses: 4, said: 3, of: 4 }; const item = { id: 'talk-abcd', title: ' ', text: 'a\nb', minutes: 7, takes: [take, { at: 'x' }, { ...take, blob: 'sound' }] };
    assert.deepEqual(calls['hands:talk']('u1', { item }), { id: 'talk-abcd', title: 'My talk', text: 'a\nb', minutes: 2, takes: [take, take] }); assert.equal(calls['hands:get']('u1').talks.length, 1); assert.throws(() => calls['hands:talk']('u1', { item: { id: '../x', text: '' } }), /cannot be kept/); assert.deepEqual(calls['hands:talkRemove']('u1', { id: 'talk-abcd' }), { left: 0 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('only the page of Perflw itself gets the microphone, and never the camera', () => {
  const page = 'file:///C:/app/src/index.html'; const good = { isMainFrame: true, mediaTypes: ['audio'], requestingUrl: page }; assert.equal(mayListen('media', good, page), true);
  for (const [p, d] of [['geolocation', good], ['media', { ...good, isMainFrame: false }], ['media', { ...good, mediaTypes: ['video'] }], ['media', { ...good, mediaTypes: ['audio', 'video'] }], ['media', { ...good, mediaTypes: undefined }], ['media', { ...good, requestingUrl: 'perflw-sandbox://frame/' }], ['media', null]]) assert.equal(mayListen(p, d, page), false, JSON.stringify([p, d])); assert.equal(mayListen('media', { ...good, requestingUrl: '' }, ''), false);
  const rust = fs.readFileSync(path.join(__dirname, '..', 'src-tauri', 'app', 'src', 'system.rs'), 'utf8'); assert.match(rust, /PERMISSION_KIND_MICROPHONE/);
});
