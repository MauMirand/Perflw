'use strict';
/* Which reviews are needed and what was never asked (src/review-queue.js, ADR-030). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReviews, needed } = require('../src/review-queue');
const R = require('../src/learning-rounds');

const q = (id, quote, more = {}) => ({ id, topicId: 't1', type: 'choice', source: quote ? [{ quote }] : [], payload: {}, playable: true, ...more });
const seen = rows => new Map(rows.map(([id, at, right]) => [id, { at: `2026-12-${at}`, right }]));
const due = (...ids) => new Set(ids);

test('of two questions about one sentence, the one that was right waits while a later one was right too', () => {
  const rows = [q('a', 'Same fact.'), q('b', 'Same fact.'), q('c', 'Other fact.')];
  assert.deepEqual(needed(due('a', 'c'), rows, seen([['a', '10', true], ['b', '12', true], ['c', '10', true]])).map(x => x.id), ['c']);
  assert.deepEqual(needed(due('a'), rows, seen([['a', '10', false], ['b', '12', true]])).map(x => x.id), ['a'], 'a missed one always comes back');
  assert.deepEqual(needed(due('a'), rows, seen([['a', '10', true], ['b', '12', false]])).map(x => x.id), ['a'], 'the later one was wrong, so the sentence is not known');
  assert.deepEqual(needed(due('a', 'b'), rows, seen([['a', '10', true], ['b', '12', true]])).map(x => x.id), ['b'], 'one of two is enough');
  assert.deepEqual(needed(due('x', 'y'), [q('x'), q('y')], seen([['x', '10', true], ['y', '12', true]])).map(x => x.id), ['x', 'y'], 'questions of the student without a sentence stand for themselves');
});

test('written questions are due as something to explain, never as a review a round cannot play', () => {
  const bank = [q('a', 'One.'), q('w', 'Two.', { type: 'explain' }), q('m', 'Three.', { payload: { multiple: true } })];
  const store = { dueReviews: () => ['w', 'm', 'a'].map(questionId => ({ questionId })), lastAnswers: () => seen([['a', '10', false], ['w', '10', false], ['m', '10', false]]), listFacts: () => bank.map(({ playable: _p, ...x }) => x) };
  const out = createReviews({ store: () => store, today: () => '2026-12-20' }).dueOf('u', 's'); assert.deepEqual([out.play, out.teach, out.all], [['a'], ['w'], ['w', 'm', 'a']]);
  const topics = [{ id: 't1', title: 'T', level: 'proficient', items: 9, questions: 9, dimensions: {}, ready: true, open: 0 }];
  assert.equal(R.nextUp({ topics, due: 0, retell: topics[0] }).kind, 'teach'); assert.equal(R.nextUp({ topics, due: 1, retell: topics[0] }).kind, 'review'); assert.equal(R.nextUp({ topics, due: 0 }).kind, 'final');
});

test('sentences nobody was asked about are counted for each topic, and get their round before the depth', () => {
  const bank = [q('a', 'One.'), q('b', 'One.'), q('c', 'Two.'), q('d', 'Three.', { topicId: 't2' }), q('w', 'Four.', { type: 'explain' })]; const store = { dueReviews: () => [], lastAnswers: () => seen([['a', '10', true]]), listFacts: () => bank };
  assert.deepEqual([...createReviews({ store: () => store, today: () => '2026-12-20' }).unasked('u', 's')], [['t1', 1], ['t2', 1]]);
  const t = (id, open, more = {}) => ({ id, title: id, level: 'developing', items: 6, questions: 12, dimensions: { recall: { score: 0.9 }, understanding: { score: null } }, teachable: true, ready: true, open, ...more });
  assert.deepEqual([R.nextUp({ topics: [t('t1', 0), t('t2', 7)] }).kind, R.nextUp({ topics: [t('t1', 0), t('t2', 7)] }).topicId], ['topic', 't2']);
  assert.equal(R.nextUp({ topics: [t('t1', 0)] }).kind, 'teach'); assert.equal(R.nextUp({ topics: [t('t1', 0, { taught: true })] }).kind, 'topic', 'explaining the same topic once a day is enough');
});

test('new questions about sentences that were never asked come before a second one about a known sentence', () => {
  const pool = [q('mk-a', 'One.'), q('mk-b', 'One.'), q('mk-c', 'Two.'), q('mk-d', 'Three.')];
  assert.deepEqual(new Set(R.compose({ kind: 'topic', topicId: 't1', pool, seen: seen([['mk-a', '10', true]]), size: 2, seed: 'x' }).map(x => x.id)), new Set(['mk-c', 'mk-d']));
});
