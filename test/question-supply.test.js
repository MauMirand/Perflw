'use strict';
/* Keeping a question bank filled from its files (src/question-supply.js, ADR-021), over a real in-memory workspace. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { WORKSPACE_MIGRATIONS } = require('../src/workspace');
const { createLearningStore } = require('../src/learning-store');
const { createSupply } = require('../src/question-supply');
const maker = require('../src/question-maker');
const [statements, stakeholders] = require('./fixtures/question-files');

const T = '2026-12-01T10:00:00.000Z';
function setup() {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); for (const m of WORKSPACE_MIGRATIONS) m.up(db);
  const put = (table, v) => { const c = Object.keys(v); db.prepare(`INSERT INTO ${table} (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`).run(...Object.values(v)); };
  put('subjects', { id: 's1', user_id: 'u', profile: 'study', name: 'Business', created_at: T, updated_at: T });
  for (const id of ['f1', 'f2']) put('subject_files', { id, user_id: 'u', subject_id: 's1', name: `${id}.pdf`, stored_name: id, type: 'pdf', size: 1, created_at: T });
  for (const [id, title, file, i] of [['t1', statements.title, 'f1', 0], ['t2', 'Stakeholders', 'f2', 1], ['t3', 'No file', null, 2]]) put('subject_topics', { id, user_id: 'u', subject_id: 's1', kind: 'topic', title, position: i, file_id: file, created_at: T, updated_at: T });
  const files = { f1: { status: 'ready', ...statements }, f2: { status: 'ready', ...stakeholders } }; const store = createLearningStore(db);
  const workspace = { listTopics: (u, s) => ({ rows: db.prepare('SELECT id, title, kind, file_id AS fileId FROM subject_topics WHERE user_id=? AND subject_id=? ORDER BY position').all(u, s) }) };
  const supply = createSupply({ store: () => store, workspace, analysisOf: (u, id) => files[id] });
  return { supply, store, files, db, bank: (over = {}) => store.listQuestions('u', { subjectId: 's1', ...over }) };
}
const made = (file, id, fileId) => maker.questionsFor({ subjectId: 's1', topic: { id, title: file.title, fileId, whole: true }, file });
/* A question as the first version of the maker left it: no number in its id. */
const first = (q, over = {}) => ({ ...q, id: maker.oldIds(q.id)[1], ...over });
const second = q => ({ ...q, id: maker.oldIds(q.id)[0] });

test('fill: what the skills and the exam lack, saved ready to use, and what the files could not give', () => {
  const t = setup(); const out = t.supply.fill('u', { subjectId: 's1' }); const bank = t.bank();
  assert.equal(out.made.length, 50, 'enough for the final exam'); assert.equal(bank.length, 50); assert.ok(bank.every(q => q.review === 'approved' && q.origin === 'template'));
  for (const topicId of ['t1', 't2']) for (const [skill, least] of [['recognition', 2], ['recall', 4], ['understanding', 4], ['application', 2]]) assert.ok(bank.filter(q => q.topicId === topicId && q.dimension === skill).length >= least, `${topicId} ${skill}`);
  assert.deepEqual(out.left.map(x => [x.title, x.file, x.count]), [['No file', '', 12]]);
  const more = t.supply.fill('u', { subjectId: 's1', topicId: 't2' }); assert.ok(more.made.length > 0 && more.made.length <= 6, 'asked for one full topic: a few more of it'); assert.ok(t.bank().filter(q => more.made.includes(q.id)).every(q => q.topicId === 't2'));
});

test('fill: a file that is still being read is waited for, one that failed is named', () => {
  const t = setup(); t.files.f1 = { status: 'pending' }; t.files.f2 = null; const out = t.supply.fill('u', { subjectId: 's1' });
  assert.deepEqual([out.made.length, out.waiting], [0, 1]); assert.deepEqual(out.left.map(x => x.file), ['pending', 'failed', '']);
  const two = setup(); two.files.f1 = { status: 'pending' }; assert.equal(two.supply.fill('u', { subjectId: 's1' }).made.length, 12, 'the questions for the exam wait for it too');
});

test('a question that was thrown away is not made again, also when the first version made it', () => {
  const t = setup(); const all = made(stakeholders, 't2', 'f2'); const [a, b, c] = all.filter(q => /-truth3-/.test(q.id));
  t.store.saveQuestions('u', { questions: [a, first(b), second(c)] }); for (const id of [a.id, first(b).id, second(c).id]) t.store.retireQuestion('u', { questionId: id });
  const left = t.supply.drafts('u', 's1').drafts.map(q => q.id); assert.ok(left.length > 20); assert.ok(![a, b, c].some(q => left.includes(q.id)));
  t.supply.fill('u', { subjectId: 's1', topicId: 't2' }); assert.ok(!t.bank().some(q => q.id === b.id));
});

test('unused questions of the first version make room for as many better ones; used, edited and retired ones stay', () => {
  const t = setup(); const old = made(stakeholders, 't2', 'f2').filter(q => q.type === 'truefalse').slice(0, 9).map(q => first(q)); assert.equal(old.length, 9);
  t.store.saveQuestions('u', { questions: old }); const [used, edited, retired] = old;
  t.store.createAssessment('u', { subjectId: 's1', kind: 'practice', title: 'Practice', questionIds: [used.id] });
  t.db.prepare("UPDATE question_items SET updated_at='2099-01-01T00:00:00.000Z' WHERE id=?").run(edited.id); t.store.retireQuestion('u', { questionId: retired.id });
  const n = t.supply.refresh('u', 's1'); const bank = t.bank(); const has = q => bank.some(x => x.id === q.id);
  assert.ok(n >= 6, String(n)); assert.ok(has(used) && has(edited) && has(retired)); assert.ok(old.slice(3).every(q => !has(q))); assert.equal(bank.length, 3 + n);
  const fresh = bank.filter(q => !maker.isOld(q)); assert.ok(fresh.some(q => q.dimension === 'understanding') && fresh.some(q => q.dimension === 'recall')); assert.equal(t.supply.refresh('u', 's1'), 0, 'once');
});

test('a file that is being read again is waited for: its questions stay, and no new ones come from the poorer reading', () => {
  const t = setup(); const old = made(stakeholders, 't2', 'f2').filter(q => q.type === 'truefalse').slice(0, 5).map(second); t.store.saveQuestions('u', { questions: old });
  t.files.f2.stale = true; assert.equal(t.supply.refresh('u', 's1'), 0); assert.equal(t.supply.fill('u', { subjectId: 's1', topicId: 't2' }).waiting, 1); assert.equal(t.bank().length, 5);
  t.files.f2.stale = false; assert.ok(t.supply.refresh('u', 's1') >= 5); assert.ok(!t.bank().some(maker.isOld));
});

test('the first version stays when its file cannot be read or gives too little', () => {
  const t = setup(); const old = made(stakeholders, 't2', 'f2').filter(q => q.type === 'truefalse').slice(0, 5).map(q => first(q)); t.store.saveQuestions('u', { questions: old });
  t.files.f2 = null; assert.equal(t.supply.refresh('u', 's1'), 0); t.files.f2 = { status: 'ready', sections: [] }; assert.equal(t.supply.refresh('u', 's1'), 0); assert.equal(t.bank().length, 5);
  t.files.f2 = { status: 'ready', ...stakeholders }; assert.ok(t.supply.refresh('u', 's1') >= 5, 'and is renewed once the file is there');
});

test('questions from half a sentence are retired, not deleted', () => {
  const t = setup(); const [q] = made(statements, 't1', 'f1'); t.store.saveQuestions('u', { questions: [{ ...q, id: 'mk-t1-gap-x', source: [{ ...q.source[0], quote: 'are reports that summarize the position of a company.' }] }] });
  t.supply.refresh('u', 's1'); assert.deepEqual(t.bank().map(x => [x.id, x.status]), [['mk-t1-gap-x', 'retired']]);
});
