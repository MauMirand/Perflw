'use strict';
/* How the filling of a question bank is drawn (src/question-shelf.js, ADR-021): a slot for every question a skill asks for. */
const test = require('node:test');
const assert = require('node:assert/strict');
const QS = require('../src/question-shelf');
const QP = require('../src/question-plan');

const marks = html => [...html.matchAll(/<i class="([^"]*)">/g)].map(m => m[1]);
const skill = (have, waiting = 0, want = 4) => ({ name: 'recall', have, waiting, want });

test('a slot is filled, waits for the check, or is empty; more than enough stays a full row', () => {
  assert.deepEqual(marks(QS.slots(skill(2, 1))), ['on', 'on', 'wait', '']); assert.deepEqual(marks(QS.slots(skill(9, 3))), ['on', 'on', 'on', 'on']);
  assert.deepEqual(marks(QS.slots(skill(3), 1)), ['on', 'on', 'on fresh', ''], 'the new one drops in'); assert.deepEqual(marks(QS.slots(skill(3), 9)), ['on fresh', 'on fresh', 'on fresh', '']);
});

test('the same is said in words', () => {
  assert.equal(QS.said(skill(2, 1)), '2 of 4 questions, 1 to check'); assert.equal(QS.said(skill(5)), '5 questions'); assert.equal(QS.said(skill(1, 0, 1)), '1 question');
});

test('the panel: a field per topic and skill, open while something is missing, safe with odd titles', () => {
  const plan = QP.planOf({ topics: [{ id: 't1', title: 'Cells <b>' }, { id: 't2', title: 'Genes' }], questions: [] }); const html = QS.panel(plan, { topicId: 't2', skill: 'recall' });
  assert.equal((html.match(/data-qz="bank-cell"/g) || []).length, 8); assert.match(html, /<details class="qs-panel" data-qs-panel open>/); assert.doesNotMatch(html, /<b>|style=/);
  assert.match(html, /data-id="t2" data-skill="recall" aria-pressed="true" aria-label="Genes, recall: 0 of 4 questions"/); assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
  assert.doesNotMatch(QS.panel(plan, { open: false }), /data-qs-panel open/); assert.equal(QS.panel(QP.planOf({ topics: [], questions: [] })), '');
});
