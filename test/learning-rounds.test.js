'use strict';
/* What a round holds, what comes next on a path, and the days in a row (src/learning-rounds.js, ADR-015). */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/learning-rounds');

const q = (id, type = 'choice', topicId = 't1', quote = id) => ({ id, type, topicId, payload: {}, source: [{ quote }] });
const ids = rows => rows.map(x => x.id);

test('a topic round asks due ones first, then new ones, then missed ones, then the longest unseen', () => {
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'].map(x => q(x));
  const seen = new Map([['a', { at: '2026-01-03', right: true }], ['b', { at: '2026-01-01', right: true }], ['c', { at: '2026-01-04', right: false }], ['f', { at: '2026-01-05', right: true }]]);
  assert.deepEqual(ids(R.compose({ kind: 'topic', topicId: 't1', pool, seen, due: ['f'], size: 5, seed: 'x' })).slice(0, 1), ['f']);
  assert.deepEqual(new Set(ids(R.compose({ kind: 'topic', topicId: 't1', pool, seen, due: ['f'], size: 3, seed: 'x' }))), new Set(['f', 'd', 'e']));
  assert.deepEqual(ids(R.compose({ kind: 'topic', topicId: 't1', pool, seen, due: ['f'], size: 5, seed: 'x' })), ['f', ...ids(R.compose({ kind: 'topic', topicId: 't1', pool, seen, due: ['f'], size: 3, seed: 'x' })).slice(1), 'c', 'b']);
  assert.equal(R.compose({ kind: 'topic', topicId: 't9', pool, seen }).length, 0);
});

test('one sentence is asked once per round, pairs once and never first, and the kinds take turns', () => {
  const pool = [q('m1', 'matching'), q('a', 'choice', 't1', 'same'), q('b', 'truefalse', 't1', 'same'), q('c', 'choice'), q('d', 'truefalse'), q('m2', 'matching'), q('e', 'choice'), q('w', 'explain')];
  for (const seed of ['1', '2', '3', '4', '5']) {
    const round = R.compose({ kind: 'topic', topicId: 't1', pool, seed }); const got = ids(round);
    assert.equal(got.filter(x => x === 'a' || x === 'b').length, 1, got.join()); assert.equal(round.filter(x => x.type === 'matching').length, 1);
    assert.notEqual(round[0].type, 'matching'); assert.ok(!got.includes('w'), 'nothing to write in a tapped round');
  }
});

test('what a round leaves out: true drafts of the bank, several right answers, reasons to write', () => {
  assert.ok(!R.playable({ id: 'tpl-tf-1', type: 'truefalse', payload: {} })); assert.ok(R.playable({ id: 'mk-1', type: 'truefalse', payload: {} }));
  assert.ok(!R.playable({ id: '1', type: 'choice', payload: { multiple: true } })); assert.ok(!R.playable({ id: '1', type: 'truefalse', payload: { requireJustification: true } })); assert.ok(!R.playable({ id: '1', type: 'essay', payload: {} }));
});

test('reviews, missed ones, a mix with weak topics first, a sprint without pairs, and teaching', () => {
  const pool = [q('a'), q('b', 'truefalse'), q('c', 'choice', 't2'), q('d', 'truefalse', 't2'), q('p', 'matching'), q('w1', 'explain'), q('w2', 'explain', 't2')];
  assert.deepEqual(new Set(ids(R.compose({ kind: 'review', pool, due: ['a', 'd'] }))), new Set(['a', 'd']));
  assert.deepEqual(ids(R.compose({ kind: 'missed', pool, only: ['d', 'gone', 'a', 'w1'] })), ['d', 'a']);
  assert.equal(R.compose({ kind: 'mix', pool, size: 1, levels: new Map([['t1', 'mastered'], ['t2', 'emerging']]) })[0].topicId, 't2');
  assert.ok(R.compose({ kind: 'sprint', pool }).every(x => x.type !== 'matching')); assert.equal(R.compose({ kind: 'sprint', pool }).length, 4);
  assert.deepEqual(ids(R.compose({ kind: 'teach', topicId: 't2', pool })), ['w2']);
});

test('the way one level up follows the mastery rules', () => {
  const d = (recall, understanding) => ({ recall: { score: recall }, understanding: { score: understanding } });
  assert.equal(R.wayUp({ level: 'not_assessed' }), 'play'); assert.equal(R.wayUp({ level: 'emerging', dimensions: d(1, null) }), 'play');
  assert.equal(R.wayUp({ level: 'developing', dimensions: d(0.5, null), teachable: true }), 'play'); assert.equal(R.wayUp({ level: 'developing', dimensions: d(0.8, null), teachable: true }), 'teach');
  assert.equal(R.wayUp({ level: 'developing', dimensions: d(0.8, null) }), 'play'); assert.equal(R.wayUp({ level: 'proficient' }), 'exam'); assert.equal(R.wayUp({ level: 'mastered' }), 'keep');
});

test('what comes next: files, the first unfinished topic, reviews, higher levels, the final, then a mix', () => {
  const t = (id, level, more = {}) => ({ id, title: id, level, items: level === 'not_assessed' ? 0 : 5, questions: 9, ready: true, teachable: true, dimensions: { recall: { score: 0.9 }, understanding: { score: null } }, ...more });
  assert.equal(R.nextUp({ topics: [] }).kind, 'add'); assert.deepEqual(R.nextUp({ topics: [t('a', 'not_assessed', { ready: false, questions: 0 })] }), { kind: 'write', topicId: 'a', title: 'a' });
  assert.deepEqual(R.nextUp({ topics: [t('a', 'developing'), t('b', 'not_assessed')], due: 2 }), { kind: 'topic', topicId: 'b', title: 'b', first: true });
  assert.equal(R.nextUp({ topics: [t('a', 'not_assessed')], due: 5 }).kind, 'review'); assert.equal(R.nextUp({ topics: [t('a', 'developing')], due: 2 }).kind, 'review');
  assert.equal(R.nextUp({ topics: [t('a', 'developing')] }).kind, 'teach'); assert.equal(R.nextUp({ topics: [t('a', 'developing', { teachable: false })] }).kind, 'topic');
  const done = { file: false, teachable: false, items: 3, questions: 3, dimensions: { recognition: { score: 1, items: 3 } } }; // nothing new to ask there, so the path goes on
  assert.equal(R.nextUp({ topics: [t('a', 'emerging', done), t('b', 'not_assessed')] }).topicId, 'b'); assert.equal(R.nextUp({ topics: [t('a', 'emerging', done), t('b', 'developing')] }).topicId, 'b');
  assert.equal(R.nextUp({ topics: [t('a', 'emerging', done)] }).topicId, 'a'); assert.equal(R.nextUp({ topics: [t('a', 'emerging', { ...done, dimensions: { recognition: { score: 0.3, items: 3 } } }), t('b', 'not_assessed')] }).topicId, 'a');
  assert.equal(R.nextUp({ topics: [t('a', 'proficient')] }).kind, 'final'); assert.equal(R.nextUp({ topics: [t('a', 'mastered')], finalDone: true }).kind, 'mix');
});

test('a new topic is learned first, then a round asks about the part that was read, then the next part', () => {
  const t = (lesson, more = {}) => ({ id: 'a', title: 'a', level: 'not_assessed', items: 0, questions: 9, ready: true, teachable: true, dimensions: {}, lesson, ...more }); const next = x => R.nextUp({ topics: [{ ...x, learn: R.toLearn(x) }] });
  const fresh = { parts: 0, done: 0, ask: '', begun: false }; assert.deepEqual(next(t(fresh)), { kind: 'learn', topicId: 'a', title: 'a', part: 1, of: 1, first: true });
  assert.equal(next(t({ parts: 3, done: 0, ask: '', begun: true })).kind, 'learn'); assert.equal(next(t({ parts: 3, done: 1, ask: 'p1' })).part, 'p1'); assert.equal(next(t({ parts: 3, done: 1, ask: 'p1' })).kind, 'topic');
  const more = next(t({ parts: 3, done: 1, ask: '' }, { level: 'emerging', items: 6 })); assert.equal(more.kind, 'learn'); assert.equal(more.part, 2); assert.equal(more.of, 3); assert.equal(more.first, false);
  assert.notEqual(next(t({ parts: 3, done: 3, ask: '' }, { level: 'emerging', items: 6 })).kind, 'learn'); assert.equal(R.toLearn(t(fresh, { items: 4 })), false, 'a topic that was played before it had a lesson goes on as it was'); assert.equal(R.toLearn(t(null)), false, 'a scan has nothing to learn from');
});

test('days in a row: today may still be open, a gap ends the row, and the week starts on Monday', () => {
  assert.equal(R.streak(new Set(['2026-12-23', '2026-12-24']), '2026-12-25'), 2); assert.equal(R.streak(new Set(['2026-12-23', '2026-12-24', '2026-12-25']), '2026-12-25'), 3);
  assert.equal(R.streak(new Set(['2026-12-22', '2026-12-25']), '2026-12-25'), 1); assert.equal(R.streak(new Set(['2026-12-22']), '2026-12-25'), 0); assert.equal(R.streak(new Set(['2025-12-31', '2026-01-01']), '2026-01-01'), 2);
  const week = R.week(new Set(['2026-12-21']), '2026-12-25'); assert.equal(week.length, 7); assert.equal(week[0].day, '2026-12-21'); assert.ok(week[0].on); assert.ok(week[4].today); assert.ok(week[5].later);
});
