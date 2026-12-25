'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const CP = require('../src/cycle-phases.js');
const { JOURNEY_STAGES } = require('../src/learning-schema');

const box = (ctx, id) => CP.boxes(ctx).find(b => b.id === id);
const states = list => list.map(p => p.state).join(' ');

test('every stage belongs to exactly one phase and has a next step', () => {
  const all = CP.PHASES.flatMap(p => p.stages);
  assert.deepEqual([...all].sort(), [...JOURNEY_STAGES].sort(), 'the same 13 stages as the store, each once');
  for (const stage of all) { assert.ok(CP.nextStep(stage)); assert.ok(CP.phaseOf(stage).stages.includes(stage)); }
  assert.equal(CP.phaseOf('unknown').id, 'prepare');
});

test('phaseStates: done, now, todo; a finished cycle has all four done', () => {
  assert.equal(states(CP.phaseStates(null)), 'now todo todo todo');
  assert.equal(states(CP.phaseStates('practice')), 'done done now todo');
  assert.equal(states(CP.phaseStates('retention', true)), 'done done done done');
});

test('Prepare: files, then questions, then the pre-test', () => {
  assert.deepEqual(box({ stage: 'material' }, 'prepare').action, { id: 'upload', label: 'Add files' });
  assert.equal(box({ stage: 'material', topics: 2 }, 'prepare').action.id, 'bank');
  const ready = box({ stage: 'material', topics: 2, questions: 1 }, 'prepare');
  assert.equal(ready.text, '1 question ready'); assert.equal(ready.action.id, 'diagnostic'); assert.equal(ready.quiet, false);
  assert.deepEqual(box({ stage: 'pretest', topics: 2, questions: 9, open: { diagnostic: 'x' } }, 'prepare').action, { id: 'diagnostic', label: 'Resume' });
  assert.equal(box({ stage: 'practice', topics: 2, questions: 9 }, 'prepare').text, 'No pre-test taken');
});

test('Learn: make notes from the mistakes, read them, then study', () => {
  const pre = { correct: 7, total: 10 };
  assert.equal(box({ stage: 'diagnostic', pre }, 'prepare').text, 'Pre-test done, 7 of 10');
  const make = box({ stage: 'diagnostic', pre, mistakes: 3 }, 'learn');
  assert.equal(make.text, 'From the 3 you missed'); assert.equal(make.action.id, 'make-notes');
  assert.equal(box({ stage: 'diagnostic', pre, mistakes: 1 }, 'learn').text, 'From the one you missed');
  assert.equal(box({ stage: 'targeted_notes', pre, notes: 2 }, 'learn').action.id, 'notes');
  assert.equal(box({ stage: 'main_learning', pre, notes: 2 }, 'learn').action.id, 'study');
});

test('only the current phase has the main button; the next one may offer a quiet one', () => {
  const list = CP.boxes({ stage: 'targeted_notes', topics: 2, questions: 9, notes: 2, pre: { correct: 1, total: 2 } });
  assert.deepEqual(list.map(b => [b.id, !!b.action, b.quiet]), [['prepare', false, true], ['learn', true, false], ['practice', true, true], ['prove', false, true]]);
});

test('Prove opens after a Review session, or without a pre-test once practice starts', () => {
  const pre = { correct: 5, total: 10 };
  const closed = box({ stage: 'practice', questions: 9, pre }, 'prove');
  assert.equal(closed.text, 'Opens after a Review session'); assert.equal(closed.action.id, 'review');
  const open = CP.boxes({ stage: 'final_learning', questions: 9, pre, ready: true });
  assert.equal(states(open), 'done done done now'); assert.equal(open[3].action.id, 'final');
  assert.equal(box({ stage: 'practice', questions: 9 }, 'prove').text, 'The final exam is open');
  // The bank is too small for a real exam: Prove says so, as the Final exam box does.
  const short = box({ stage: 'final_learning', questions: 9, pre, ready: true, short: 41 }, 'prove');
  assert.equal(short.text, 'The exam needs 41 more questions'); assert.deepEqual(short.action, { id: 'final', label: 'Test final' });
  assert.equal(box({ stage: 'practice', questions: 49, short: 1 }, 'prove').text, 'The exam needs 1 more question');
  // After a test final the cycle is in its last stages, and the real exam still needs its Review session.
  assert.equal(box({ stage: 'report', questions: 9, pre }, 'prove').action.id, 'review');
  assert.equal(box({ stage: 'report', questions: 9, pre, ready: true }, 'prove').action.id, 'final');
});

test('Prove after the exam: result, report and the retention check', () => {
  const pre = { correct: 5, total: 10 };
  assert.deepEqual(box({ stage: 'final_exam', pre, final: { passed: false, percent: 61 } }, 'prove').action, { id: 'final-results', label: 'See result' });
  assert.equal(box({ stage: 'report', pre, final: { passed: true, percent: 88 }, retention: { eligible: false, on: 'Jan 2' } }, 'prove').text, 'Passed with 88%. Check again on Jan 2');
  assert.equal(box({ stage: 'report', pre, final: { passed: true, percent: 88 }, retention: { eligible: true } }, 'prove').action.id, 'retention');
  const done = CP.boxes({ stage: 'retention', finished: true, pre, final: { passed: null, percent: 88 } });
  assert.equal(states(done), 'done done done done'); assert.equal(done[3].text, 'Final exam done, 88%');
});
