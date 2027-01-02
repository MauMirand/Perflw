'use strict';
// The sounds of the app as notes (src/sound-model.js, ADR-016).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/sound-model');
const pitch = name => M.notes(name).map(n => n.f);

test('every sound has notes that can be played, and none is long or loud', () => {
  for (const name of M.NAMES) {
    const notes = M.notes(name); assert.ok(notes.length, name);
    for (const n of notes) { assert.ok(n.f >= 40 && n.f < 6000 && n.to >= 40, `${name}: ${n.f} Hz`); assert.ok(n.dur >= 0.04 && n.at >= 0); assert.ok(n.gain > 0 && n.gain <= 0.8); assert.ok(['mallet', 'soft', 'tick', 'air', 'thud'].includes(n.voice)); }
    assert.ok(M.lengthOf(notes) <= 1.6, `${name} is short`); // sound.js has 1.6 s of noise for `air`
  }
  for (const name of ['tap', 'page', 'on', 'off', 'flow']) { assert.ok(M.lengthOf(M.notes(name)) <= 0.25, `${name} is over at once`); assert.ok(M.notes(name).every(n => n.gain <= (n.voice === 'tick' ? 0.42 : 0.2))); } // a fingertip is over before it is loud
  assert.deepEqual(M.notes('nothing'), []);
});

test('right goes up, wrong goes down, and answers in a row climb', () => {
  const [a, b] = pitch('right'); assert.ok(b > a); const [c, d] = pitch('wrong'); assert.ok(d < c && c < a);
  const first = [1, 2, 3, 4, 5, 6, 7, 40].map(row => M.notes('right', { row })[0].f); for (let i = 1; i < 6; i += 1) assert.ok(first[i] > first[i - 1]); assert.equal(first[6], first[5]); assert.equal(first[7], first[5]);
  const bars = [0, 1, 2, 3, 4, 5, 6, 7, 8, 30].map(row => M.notes('bar', { row })[0].f); for (let i = 2; i < 9; i += 1) assert.ok(bars[i] > bars[i - 1], 'a higher bar sounds higher'); assert.equal(bars[0], bars[1]); assert.equal(bars[9], bars[8]);
  const win = pitch('win'); assert.ok(win[3] > win[0]); assert.ok(M.notes('win', { level: true }).length > win.length); const lose = pitch('lose'); assert.ok(lose[2] < lose[0]);
});

test('everything that can be asked for has a take, and a take sounds like what was asked for', () => {
  const keys = M.TAKES.map(t => t.key); assert.equal(new Set(keys).size, keys.length);
  for (const [name, options] of [...M.NAMES.map(n => [n, undefined]), ...[0, 1, 2, 5, 6, 7, 40].flatMap(row => [['right', { row }], ['bar', { row }]]), ['win', { level: true }], ['win', { level: false }]]) {
    const take = M.TAKES.find(t => t.key === M.takeOf(name, options)); assert.ok(take, `${name} ${JSON.stringify(options)}`); assert.deepEqual(M.notes(take.name, take.options), M.notes(name, options));
  }
});

test('how a round went', () => {
  assert.equal(M.outcome(6, 6), 'win'); assert.equal(M.outcome(5, 6), 'win'); assert.equal(M.outcome(4, 6), 'done'); assert.equal(M.outcome(3, 6), 'done'); assert.equal(M.outcome(2, 6), 'lose'); assert.equal(M.outcome(0, 2), 'done'); assert.equal(M.outcome(2, 2), 'done');
  assert.equal(M.levelOf('off'), 0); assert.ok(M.levelOf('quiet') < M.levelOf('normal')); assert.equal(M.levelOf('?'), M.levelOf('normal'));
});
