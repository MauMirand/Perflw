'use strict';
/* The question bank as cards (src/question-cards.js, ADR-020): what a card asks, what stands in its pocket, and which cards show. */
const test = require('node:test');
const assert = require('node:assert/strict');
const QC = require('../src/question-cards');

const q = (over = {}) => ({ id: 'q1', topicId: 't1', type: 'choice', prompt: 'Which bond is ionic?', dimension: 'recall', difficulty: 2, status: 'active', review: 'approved', used: false, payload: { options: [{ id: 'a', text: 'NaCl' }, { id: 'b', text: 'O2 <x>' }], correct: ['a'] }, ...over });
const pocket = html => html.slice(html.indexOf('qp-pocket')); const face = html => html.slice(0, html.indexOf('qp-pocket'));

test('the right answer stands in the pocket, in words, for every type', () => {
  assert.deepEqual(QC.answerOf(q()).lines, ['NaCl']);
  assert.deepEqual(QC.answerOf(q({ type: 'truefalse', payload: { statement: 'Salt is ionic.', correct: false } })).lines, ['False']);
  const match = QC.answerOf(q({ type: 'matching', payload: { left: [{ id: 'l0', text: 'A' }, { id: 'l1', text: 'B' }, { id: 'l2', text: 'C' }], right: [{ id: 'r0', text: 'one' }, { id: 'r1', text: 'two' }, { id: 'r2', text: 'three' }], pairs: [['l0', 'r0'], ['l1', 'r1'], ['l2', 'r2']] } }));
  assert.deepEqual(match.lines, ['A: one', 'B: two']); assert.equal(match.more, 1);
  assert.deepEqual(QC.answerOf(q({ type: 'explain', payload: { rubric: [{ criterion: 'Says why' }] } })).lines, ['Says why']);
  const html = QC.card(q()); assert.match(pocket(html), /class="qz-q-key">NaCl</); assert.match(face(html), /O2 &lt;x&gt;/); assert.doesNotMatch(html, /style=/);
});

test('a true or false card asks its statement, not "True or false?"', () => {
  const made = q({ type: 'truefalse', prompt: 'True or false, going by your file?', payload: { statement: 'Salt is ionic.', correct: true } });
  assert.equal(QC.asks(made), 'Salt is ionic.'); assert.equal(QC.asks({ ...made, prompt: 'Is salt ionic?' }), 'Is salt ionic?'); assert.equal(QC.asks(q()), 'Which bond is ionic?');
  assert.match(QC.card(q({ prompt: 'A gene is made of _____.' })), /made of <i class="qp-blank" role="img" aria-label="blank"><\/i>\./);
});

test('the pocket carries the buttons that fit the question', () => {
  const has = (html, action) => html.includes(`data-qz="${action}"`);
  const plain = QC.card(q()); for (const a of ['edit', 'retire', 'delete', 'q-peek']) assert.ok(has(plain, a), a); assert.ok(!has(plain, 'restore'));
  assert.ok(!has(QC.card(q({ used: true })), 'delete'), 'a question of a past test is retired, not deleted');
  const waits = QC.card(q({ review: 'unreviewed' })); for (const a of ['q-approve', 'q-reject', 'edit']) assert.ok(has(waits, a), a); assert.ok(!has(waits, 'retire'));
  const out = QC.card(q({ status: 'retired' })); assert.ok(has(out, 'restore')); assert.match(out, /Retired/);
  const sure = QC.card(q(), { confirm: true }); assert.ok(has(sure, 'delete-yes') && has(sure, 'delete-no') && !has(sure, 'edit'));
  const draft = QC.card(q(), { draft: true }); assert.ok(has(draft, 'tpl-accept') && has(draft, 'tpl-skip') && !has(draft, 'edit'));
});

test('which cards show, and under which topic', () => {
  const list = [q(), q({ id: 'q2', topicId: 't2', type: 'truefalse', review: 'unreviewed' }), q({ id: 'q3', status: 'retired' }), q({ id: 'q4', review: 'rejected' }), q({ id: 'q5', topicId: 'gone' })]; const ids = f => QC.pick(list, f).map(x => x.id);
  assert.deepEqual(ids(), ['q1', 'q2', 'q5']); assert.deepEqual(ids({ show: 'review' }), ['q2']); assert.deepEqual(ids({ show: 'retired' }), ['q3', 'q4']); assert.deepEqual(ids({ topicId: 't1' }), ['q1']); assert.deepEqual(ids({ type: 'truefalse' }), ['q2']); assert.deepEqual(ids({ topicId: 't1', skill: 'recall' }), ['q1']); assert.deepEqual(ids({ skill: 'application' }), []);
  assert.deepEqual(QC.groups(QC.pick(list), [{ id: 't2', title: 'Two' }, { id: 't1', title: 'One' }]).map(g => [g.title, g.questions.length]), [['Two', 1], ['One', 1], ['No topic', 1]]);
});
