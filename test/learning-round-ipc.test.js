'use strict';
/* A learning round from start to end (src/learning-round-ipc.js, ADR-015), over a real in-memory workspace schema. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { WORKSPACE_MIGRATIONS } = require('../src/workspace');
const { createLearningStore } = require('../src/learning-store');
const { registerLearningIpc } = require('../src/learning-ipc');

const genetics = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'genetics-analysis.json'), 'utf8'));
const T = '2026-11-23T10:00:00.000Z'; const stamps = { created_at: T, updated_at: T };
const put = (db, table, values) => { const c = Object.keys(values); db.prepare(`INSERT INTO ${table} (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`).run(...Object.values(values)); };

function setup({ coach = null } = {}) {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON');
  for (const m of WORKSPACE_MIGRATIONS) m.up(db);
  for (const [id, user] of [['s1', 'u'], ['s2', 'u'], ['sv', 'v']]) put(db, 'subjects', { id, user_id: user, profile: 'study', name: id, ...stamps });
  put(db, 'subject_files', { id: 'f1', user_id: 'u', subject_id: 's1', name: 'a.pdf', stored_name: 'a', type: 'pdf', size: 1, created_at: T });
  put(db, 'subject_files', { id: 'f2', user_id: 'u', subject_id: 's1', name: 'scan.pdf', stored_name: 'b', type: 'pdf', size: 1, created_at: T });
  for (const [id, user, subject, file, n] of [['t1', 'u', 's1', 'f1', 0], ['t2', 'u', 's1', null, 1], ['t3', 'u', 's1', 'f2', 2], ['tv', 'v', 'sv', null, 0]]) put(db, 'subject_topics', { id, user_id: user, subject_id: subject, kind: 'topic', title: id === 't1' ? 'Genetics' : id, position: n, file_id: file, ...stamps });
  const store = createLearningStore(db); const handlers = new Map(); const clock = { now: Date.now() }; let user = 'u'; const file = { status: 'ready' };
  const workspace = { learningStore: () => store, getSubject: () => ({ name: 'Biology' }), listTopics: (u, s) => ({ rows: db.prepare('SELECT id, title, kind, file_id AS fileId FROM subject_topics WHERE user_id=? AND subject_id=? ORDER BY position').all(u, s) }) };
  registerLearningIpc({ handle: (c, f) => handlers.set(c, f), requireUser: () => ({ id: user }), workspace, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-round-')), coach, now: () => clock.now,
    analysisOf: (u, id) => (file.status !== 'ready' ? { status: file.status } : id === 'f1' ? genetics : { status: 'ready', sections: [], keywords: [], mainPoints: [], images: file.pictures }) });
  return { call: (c, a) => handlers.get(c)(a), store, db, clock, file, as: u => { user = u; } };
}
/* Answers an item right or wrong with the key the store holds. */
function reply(t, assessmentId, itemId, right) {
  const q = t.store.getAssessment('u', { assessmentId }).items.find(i => i.id === itemId).snapshot; const p = q.payload;
  const response = q.type === 'choice' ? { choice: [right ? p.correct[0] : p.options.find(o => !p.correct.includes(o.id)).id] } : q.type === 'truefalse' ? { value: right ? p.correct : !p.correct } : q.type === 'matching' ? { pairs: right ? p.pairs : p.pairs.map(([l], i) => [l, p.pairs[(i + 1) % p.pairs.length][1]]) } : { text: 'Two different alleles.' };
  t.call('assessment:saveAnswer', { itemId, response });
}
const play = (t, arg, right = () => true) => { const r = t.call('round:start', arg); r.assessment.items.forEach((i, n) => reply(t, r.assessment.id, i.id, right(n))); return t.call('round:finish', { assessmentId: r.assessment.id }); };

test('a first round needs nothing set up: questions are made from the file and the cycle starts by itself', () => {
  const t = setup(); assert.deepEqual(t.call('journey:list', { subjectId: 's1' }), []);
  const r = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' });
  assert.equal(r.assessment.items.length, 6); assert.equal(r.assessment.kind, 'practice'); assert.equal(r.assessment.status, 'in_progress'); assert.equal(r.title, 'Genetics');
  assert.ok(!JSON.stringify(r).includes('"correct"'), 'no answer key in an open round');
  assert.equal(t.call('journey:list', { subjectId: 's1' }).length, 1);
  const n = t.store.listQuestions('u', { subjectId: 's1' }).length; t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); assert.equal(t.store.listQuestions('u', { subjectId: 's1' }).length, n, 'nothing is made twice');
});

test('questions made from half a sentence leave the bank and the rounds; one the student edits or brings back stays', () => {
  const t = setup(); t.call('round:stock', { subjectId: 's1', topicId: 't1' }); const [a, b, c, whole] = t.store.listQuestions('u', { subjectId: 's1' });
  for (const q of [a, b, c]) { const id = q.id.replace(/4(-\w+)$/, '2$1'); t.db.prepare('UPDATE question_items SET id=? WHERE id=?').run(id, q.id); q.id = id; } // made by an earlier version
  const half = 'are reports that summarize the position of a company.';
  for (const q of [a, b]) t.db.prepare('UPDATE question_items SET source=? WHERE id=?').run(JSON.stringify([{ ...q.source[0], quote: half }]), q.id);
  t.db.prepare('UPDATE question_items SET source=?, updated_at=? WHERE id=?').run(JSON.stringify([{ ...c.source[0], quote: half }]), '2099-01-01T00:00:00.000Z', c.id); // the student changed this one
  const now = () => Object.fromEntries(t.call('questions:list', { subjectId: 's1' }).map(q => [q.id, q.status]));
  let list = now(); assert.deepEqual([a, b, c, whole].map(q => list[q.id]), ['retired', 'retired', 'active', 'active']);
  t.clock.now += 5000; t.call('questions:save', { question: { ...t.store.getQuestion('u', { questionId: a.id }), status: 'active' } }); t.db.prepare('UPDATE question_items SET updated_at=? WHERE id=?').run('2099-01-01T00:00:00.000Z', a.id);
  t.call('round:stock', { subjectId: 's1' }); list = now(); assert.equal(list[a.id], 'active'); assert.equal(list[b.id], 'retired');
});

test('the end of a round: score, level, what was missed, the day, and what comes next', () => {
  const t = setup(); const end = play(t, { subjectId: 's1', kind: 'topic', topicId: 't1' }, n => n !== 1);
  assert.equal(end.total, 6); assert.equal(end.right, 5); assert.equal(end.missed.length, 1); assert.ok(end.missed[0].prompt && end.missed[0].correct); assert.equal(end.missed[0].source.fileId, 'f1');
  assert.equal(end.topics.length, 1); assert.equal(end.topics[0].before, 'not_assessed'); assert.notEqual(end.topics[0].after, 'not_assessed');
  assert.equal(end.streak, 1); assert.ok(end.firstToday); assert.ok(end.week.find(d => d.today).on);
  assert.equal(play(t, { subjectId: 's1', kind: 'topic', topicId: 't1' }).firstToday, false);
  assert.throws(() => t.call('round:finish', { assessmentId: end.id }), /has ended/);
});

test('leaving early keeps what was answered and never counts the rest as wrong; leaving at once leaves nothing', () => {
  const t = setup(); const r = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); reply(t, r.assessment.id, r.assessment.items[0].id, true);
  const end = t.call('round:finish', { assessmentId: r.assessment.id }); assert.equal(end.total, 1); assert.equal(end.right, 1); assert.deepEqual(end.missed, []);
  const again = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); assert.deepEqual(t.call('round:finish', { assessmentId: again.assessment.id }), { empty: true });
  assert.equal(t.call('assessment:get', { assessmentId: again.assessment.id }).status, 'abandoned');
});

test('a missed question asked again in the round counts half, and comes back another day', () => {
  const t = setup(); const r = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); const id = r.assessment.items[0].id;
  reply(t, r.assessment.id, id, false); assert.equal(t.call('assessment:check', { assessmentId: r.assessment.id, itemId: id }).score, 0);
  t.call('assessment:retry', { assessmentId: r.assessment.id, itemId: id }); reply(t, r.assessment.id, id, true);
  const end = t.call('round:finish', { assessmentId: r.assessment.id }); assert.equal(end.right, 0); assert.equal(end.later, 1); assert.equal(end.missed.length, 1);
  assert.equal(t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].due, 0);
  t.clock.now += 2 * 86400000; const due = t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0]; assert.equal(due.due, 1);
  const review = t.call('round:start', { subjectId: 's1', kind: 'review' }); assert.equal(review.assessment.items.length, 1);
});

test('teaching: the student ticks what the answer covered, and two of them make a topic Proficient', () => {
  const t = setup(); for (let i = 0; i < 2; i += 1) play(t, { subjectId: 's1', kind: 'topic', topicId: 't1' });
  let row = t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].topics[0]; assert.equal(row.level, 'developing'); assert.equal(row.way, 'teach');
  const r = t.call('round:start', { subjectId: 's1', kind: 'teach', topicId: 't1' }); assert.equal(r.assessment.items.length, 2); const verdicts = {};
  for (const i of r.assessment.items) { reply(t, r.assessment.id, i.id, true); const c = t.call('assessment:check', { assessmentId: r.assessment.id, itemId: i.id }); assert.ok(c.key.rubric.length >= 2); verdicts[i.id] = Object.fromEntries(c.key.rubric.map(x => [x.id, 'met'])); }
  const end = t.call('round:finish', { assessmentId: r.assessment.id, verdicts }); assert.equal(end.right, 2); assert.deepEqual(end.topics.map(x => [x.before, x.after]), [['developing', 'proficient']]);
  row = t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].topics[0]; assert.equal(row.way, 'exam');
});

test('sprint: many quick questions, the best one is kept to beat', () => {
  const t = setup(); const first = t.call('round:start', { subjectId: 's1', kind: 'sprint' }); assert.equal(first.seconds, 60); assert.ok(first.assessment.items.length >= 8); assert.ok(first.assessment.items.every(i => i.question.type !== 'matching'));
  for (const i of first.assessment.items.slice(0, 4)) reply(t, first.assessment.id, i.id, true);
  const end = t.call('round:finish', { assessmentId: first.assessment.id }); assert.equal(end.total, 4); assert.equal(end.best, 0);
  assert.equal(play(t, { subjectId: 's1', kind: 'sprint' }).best, 4);
});

test('a round the app was closed in: what was answered counts when the next one starts', () => {
  const t = setup(); const r = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); reply(t, r.assessment.id, r.assessment.items[0].id, true);
  t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); const old = t.store.getAssessment('u', { assessmentId: r.assessment.id }); assert.equal(old.status, 'graded'); assert.equal(old.items.length, 1);
  t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); const all = t.store.listAssessments('u', { subjectId: 's1' }); assert.deepEqual(all.map(a => a.status).sort(), ['abandoned', 'graded', 'in_progress'], 'an empty one leaves no result');
});

test('the history tells rounds from tests, and a planned session is part of what comes next', () => {
  const t = setup(); const end = play(t, { subjectId: 's1', kind: 'topic', topicId: 't1' }); const [cycle] = t.call('learning:history', { subjectId: 's1' });
  assert.deepEqual(cycle.assessments.map(a => [a.id, a.round, a.excluded, a.levels]), [[end.id, 'topic', false, null]]); assert.equal(t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].soon, null);
});

test('plain words when a round cannot start', () => {
  const t = setup(); assert.throws(() => t.call('round:start', { subjectId: 's2' }), /Add a file first/); assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic' }), /Choose a topic/);
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't2' }), /no questions here yet/); assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'review' }), /Nothing is due/);
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'x' }), /Round must be/); assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 'tv' }), /Topic not found/);
  t.file.status = 'failed'; assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }), /could not be read/);
});

test('a file that is still being read: the round waits for it and is no error', () => {
  const t = setup(); t.file.status = 'pending'; const start = arg => t.call('round:start', { subjectId: 's1', ...arg });
  assert.deepEqual(start({ kind: 'topic', topicId: 't1' }), { waiting: true, topicId: 't1' }); assert.deepEqual(start({ kind: 'sprint' }), { waiting: true, topicId: null });
  assert.equal(t.store.listAssessments('u', { subjectId: 's1' }).length, 0); assert.equal(t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].topics[0].ready, true);
  t.file.status = 'ready'; const r = start({ kind: 'topic', topicId: 't1' }); assert.equal(r.waiting, undefined); assert.equal(r.assessment.items.length, 6);
  t.file.status = 'pending'; assert.ok(start({ kind: 'topic', topicId: 't1' }).assessment, 'questions that are there are played while the file is read again');
});

test('a scan is offered again once its pictures were read', () => {
  const t = setup(); const row = () => t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].topics[2];
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't3' }), /no questions here yet/); assert.equal(row().ready, false);
  t.file.pictures = { read: 2 }; assert.equal(row().ready, true);
});

test('a file without text is not offered again, and a question thrown away stays away', () => {
  const t = setup(); const path3 = () => t.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].topics[2]; assert.equal(path3().ready, true);
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't3' }), /no questions here yet/); assert.equal(path3().ready, false);
  t.call('round:stock', { subjectId: 's1', topicId: 't1' }); const q = t.store.listQuestions('u', { subjectId: 's1' })[0]; assert.ok(t.call('questions:delete', { questionId: q.id }).deleted);
  t.call('round:stock', { subjectId: 's1', topicId: 't1' }); assert.equal(t.store.getQuestion('u', { questionId: q.id }).status, 'retired');
});

test('the pulse of several subjects; another person sees nothing of it', () => {
  const t = setup(); play(t, { subjectId: 's1', kind: 'topic', topicId: 't1' });
  const p = t.call('learning:pulse', { subjectIds: ['s1', 's2', 'gone'] }); assert.deepEqual(p.subjects.map(s => [s.subjectId, s.next.kind]), [['s1', 'topic'], ['s2', 'add']]); assert.equal(p.streak, 1); assert.equal(p.week.length, 7);
  t.as('v'); const other = t.call('learning:pulse', { subjectIds: ['s1', 'sv'] }); assert.equal(other.streak, 0); assert.deepEqual(other.subjects.map(s => s.subjectId), ['sv']);
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }));
});

test('the AI helpers read one answered question of an open round and store nothing', async () => {
  const seen = []; const coach = { status: async () => ({ available: true }), gradeOpenAnswer: async (u, a) => { seen.push(a); return { verdicts: a.question.payload.rubric.map((c, i) => ({ id: c.id, verdict: i ? 'missing' : 'met', reason: 'Said so.' })), provenance: { model: 'm' } }; }, explainMistakes: async (u, a) => { seen.push(a); return { text: 'Because.', provenance: { model: 'm' } }; } };
  const t = setup({ coach }); const r = t.call('round:start', { subjectId: 's1', kind: 'teach', topicId: 't1' }); const id = r.assessment.items[0].id;
  await assert.rejects(t.call('round:explain', { itemId: id }), /Answer the question first/); reply(t, r.assessment.id, id, true);
  const g = await t.call('round:grade', { itemId: id }); assert.equal(g.verdicts[0].verdict, 'met'); assert.equal(g.by, 'm'); assert.equal(seen[0].answerText, 'Two different alleles.'); assert.ok(seen[0].sections.length);
  assert.equal((await t.call('round:explain', { itemId: id })).text, 'Because.'); assert.match(seen[1].missed[0], /right answer:/); assert.equal(t.store.getAssessment('u', { assessmentId: r.assessment.id }).items[0].answer.score, null);
  t.call('round:finish', { assessmentId: r.assessment.id }); await assert.rejects(t.call('round:grade', { itemId: id }), /round has ended/);
});

test('a round begins and ends as one step: a failure on the way leaves nothing half done', () => {
  const t = setup(); const start = t.store.startAssessment; const count = () => [t.store.listJourneys('u', { subjectId: 's1' }).length, t.store.listAssessments('u', { subjectId: 's1' }).length, t.store.listQuestions('u', { subjectId: 's1' }).length];
  const before = count(); t.store.startAssessment = () => { throw new Error('disk full'); };
  assert.throws(() => t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }), /disk full/); assert.deepEqual(count(), before);
  t.store.startAssessment = start; const r = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1' }); reply(t, r.assessment.id, r.assessment.items[0].id, true);
  const record = t.store.recordReview; t.store.recordReview = () => { throw new Error('gone'); }; // told to nobody: the round still ends
  assert.equal(t.call('round:finish', { assessmentId: r.assessment.id }).total, 1); t.store.recordReview = record;
  assert.equal(t.store.getAssessment('u', { assessmentId: r.assessment.id }).status, 'graded');
});

test('a step that fails inside a larger one takes back only itself', () => {
  const t = setup(); const made = title => t.store.createJourney('u', { subjectId: 's1', title }); const titles = () => t.store.listJourneys('u', { subjectId: 's1' }).map(j => j.title);
  t.store.together(() => { made('One'); assert.throws(() => t.store.together(() => { made('Two'); throw new Error('no'); }), /no/); made('Three'); });
  assert.deepEqual(titles().sort(), ['One', 'Three']);
  assert.throws(() => t.store.together(() => { made('Four'); throw new Error('no'); }), /no/); assert.deepEqual(titles().sort(), ['One', 'Three']);
});
