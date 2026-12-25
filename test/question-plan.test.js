'use strict';
/* What a question bank still needs, and which drafts close the gap (src/question-plan.js, ADR-021). */
const test = require('node:test');
const assert = require('node:assert/strict');
const QP = require('../src/question-plan');

let n = 0;
const q = (topicId, dimension, over = {}) => ({ id: `q${n += 1}`, topicId, dimension, status: 'active', review: 'approved', ...over });
const many = (count, ...args) => Array.from({ length: count }, () => q(...args));
const topics = [{ id: 1, title: 'Cells' }, { id: '2', title: 'Genes' }];
const gaps = row => Object.fromEntries(row.skills.map(s => [s.name, s.missing]));

test('counts per topic and skill: approved ones are there, unchecked ones wait, retired and rejected ones are not', () => {
  const plan = QP.planOf({ topics, questions: [...many(3, '1', 'recall'), q('1', 'recall', { review: 'unreviewed' }), q('1', 'understanding', { status: 'retired' }), q('1', 'application', { review: 'rejected' }), ...many(5, '2', 'recognition')] });
  assert.deepEqual(gaps(plan.topics[0]), { recognition: 2, recall: 0, understanding: 4, application: 2 }); assert.equal(plan.topics[0].skills[1].waiting, 1);
  assert.deepEqual(gaps(plan.topics[1]), { recognition: 0, recall: 4, understanding: 4, application: 2 });
  assert.equal(plan.missing, 18); assert.deepEqual(plan.exam, { approved: 8, waiting: 1, min: 50, missing: 41 }); assert.equal(plan.toMake, 41);
});

test('chooses first what each skill lacks, then turns between topics for the exam, never one draft twice', () => {
  const plan = QP.planOf({ topics, questions: [], examMin: 30 }); const drafts = new Map([['1', [...many(9, '1', 'recall'), ...many(6, '1', 'understanding')]], ['2', many(20, '2', 'recognition')]]);
  const got = QP.choose(plan, drafts); assert.equal(new Set(got).size, got.length); assert.equal(got.length, 30);
  assert.deepEqual(got.slice(0, 10).map(x => `${x.topicId} ${x.dimension}`), [...Array(4).fill('1 recall'), ...Array(4).fill('1 understanding'), ...Array(2).fill('2 recognition')]);
  assert.deepEqual(got.slice(10, 14).map(x => x.topicId), ['1', '2', '1', '2']);
});

test('with nothing missing, "more" gives a few per topic; an empty file gives nothing', () => {
  const full = topics.flatMap(t => QP.SKILLS.flatMap(s => many(QP.WANT[s], String(t.id), s))); const plan = QP.planOf({ topics, questions: full, examMin: 0 }); assert.equal(plan.toMake, 0);
  const drafts = new Map([['1', many(20, '1', 'recall')], ['2', []]]); assert.deepEqual(QP.choose(plan, drafts), []); assert.equal(QP.choose(plan, drafts, { extra: QP.MORE }).length, 12);
  assert.deepEqual(QP.choose(plan, new Map(), { extra: 6 }), []);
});

test('says it in words: what is missing, for one topic and for all', () => {
  const some = QP.planOf({ topics, questions: [...many(2, '1', 'recognition'), ...many(4, '1', 'recall'), ...many(4, '1', 'understanding'), ...many(1, '1', 'application')] });
  assert.equal(QP.say(some, 1), 'Cells still needs 1 application question.'); assert.match(QP.say(some), /^Your topics still need 2 recognition, 4 recall, 4 understanding and 3 application questions\.$/);
  assert.deepEqual(QP.leftFor(some).map(t => [t.title, t.skills.map(s => `${s.count} ${s.name}`).join(), t.count]), [['Cells', '1 application', 1], ['Genes', '2 recognition,4 recall,4 understanding,2 application', 12]]);
  assert.match(QP.say(QP.planOf({ topics, questions: [] })), /^No questions yet/);
  const full = topics.flatMap(t => QP.SKILLS.flatMap(s => many(QP.WANT[s], String(t.id), s))); assert.equal(QP.say(QP.planOf({ topics, questions: full }), '2'), 'Genes has enough questions for every skill.');
  assert.equal(QP.say(QP.planOf({ topics, questions: full })), 'Every skill has enough questions. The final exam needs 26 more.'); assert.match(QP.say(QP.planOf({ topics, questions: full, examMin: 10 })), /and so has the final exam\.$/);
});
