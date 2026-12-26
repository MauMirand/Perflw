'use strict';
/* The lessons of a subject (src/lesson-ipc.js, ADR-018), with the rounds that ask about them, over a real in-memory workspace schema. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { WORKSPACE_MIGRATIONS } = require('../src/workspace');
const { createLearningStore } = require('../src/learning-store');
const { registerLearningIpc } = require('../src/learning-ipc');
const intel = require('../src/learning-intel');

const T = '2026-12-25T10:00:00.000Z'; const stamps = { created_at: T, updated_at: T };
const put = (db, table, values) => { const c = Object.keys(values); db.prepare(`INSERT INTO ${table} (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`).run(...Object.values(values)); };
const NAME = 'The Industrial Revolution.md';
async function setup({ coach = null, dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-lesson-')) } = {}) {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); for (const m of WORKSPACE_MIGRATIONS) m.up(db);
  for (const [id, user] of [['s1', 'u'], ['sv', 'v']]) put(db, 'subjects', { id, user_id: user, profile: 'study', name: id, ...stamps });
  for (const [id, name] of [['f1', NAME], ['f2', 'scan.pdf']]) put(db, 'subject_files', { id, user_id: 'u', subject_id: 's1', name, stored_name: id, type: 'md', size: 1, created_at: T });
  for (const [id, user, subject, file, title, n] of [['t1', 'u', 's1', 'f1', 'The Industrial Revolution', 0], ['t2', 'u', 's1', 'f2', 'Scan', 1], ['t3', 'u', 's1', null, 'No file', 2], ['tv', 'v', 'sv', null, 'Other', 0]]) put(db, 'subject_topics', { id, user_id: user, subject_id: subject, kind: 'topic', title, file_id: file, position: n, ...stamps });
  const analysis = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(__dirname, 'fixtures', 'learning-bench', NAME)), 'md'), { fileName: NAME, fileType: 'md' });
  const store = createLearningStore(db); const handlers = new Map(); let user = 'u'; const file = { status: 'ready' }; const gone = new Set();
  const workspace = { learningStore: () => store, getSubject: () => ({ name: 'History' }), listTopics: (u, s) => { if (gone.has(s) || !db.prepare('SELECT 1 FROM subjects WHERE id=? AND user_id=?').get(s, u)) throw new Error('Subject not found.'); return { rows: db.prepare('SELECT id, title, kind, file_id AS fileId FROM subject_topics WHERE user_id=? AND subject_id=? ORDER BY position').all(u, s), files: [] }; } };
  const analysisOf = (u, id) => (file.status !== 'ready' ? { status: file.status } : id === 'f1' ? { ...analysis, status: 'ready' } : { status: 'ready', sections: [], keywords: [], mainPoints: [] });
  registerLearningIpc({ handle: (c, f) => handlers.set(c, f), requireUser: () => ({ id: user }), workspace, dataDir, coach, now: () => Date.parse(T), analysisOf, textOf: (u, id) => { const a = analysisOf(u, id); return a.status === 'ready' ? { ...a, text: id === 'f1' ? intel.sectionText(analysis) : [] } : a; } });
  const pathOf = () => handlers.get('learning:pulse')({ subjectIds: ['s1'] }).subjects[0];
  return { call: (c, a) => handlers.get(c)(a), store, db, file, dataDir, gone, as: u => { user = u; }, topic: () => pathOf().topics.find(t => t.id === 't1'), next: () => pathOf().next };
}
const at = { subjectId: 's1', topicId: 't1' }; const kept = t => path.join(t.dataDir, 'learning-files', 'u', 'lessons', 's1.json');
const later = ms => new Promise(r => setTimeout(r, ms));

test('a new topic is learned first; its round asks about the part that was read', async () => {
  const t = await setup(); assert.equal(t.next().kind, 'learn'); assert.equal(t.next().topicId, 't1'); assert.equal(t.topic().learn, true);
  const one = t.call('lesson:open', at); assert.equal(one.parts.length, 2); assert.equal(one.part.n, 1); assert.equal(one.at, 0); assert.equal(one.parts[0].done, false);
  const end = t.call('lesson:done', { ...at, part: one.part.key }); assert.deepEqual([end.first, end.done, end.of], [true, 1, 2]); assert.equal(end.next.key, one.parts[1].key);
  assert.deepEqual(t.next(), { kind: 'topic', topicId: 't1', title: 'The Industrial Revolution', first: true, part: one.part.key }); assert.equal(t.topic().learn, false);
  const round = t.call('round:start', { subjectId: 's1', kind: 'topic', topicId: 't1', part: one.part.key }); const other = t.call('lesson:open', { ...at, part: one.parts[1].key });
  const own = JSON.stringify(one.part.pages).toLowerCase(); const text = JSON.stringify(other.part.pages).toLowerCase();
  for (const i of round.assessment.items) { const q = t.store.getAssessment('u', { assessmentId: round.assessment.id }).items.find(x => x.id === i.id).snapshot; const quote = q.source[0].quote.toLowerCase().slice(0, 40); assert.ok(own.includes(quote.slice(0, 20)) || !text.includes(quote.slice(0, 20)), `asked about the other part: ${quote}`); }
  for (const i of round.assessment.items) { const p = t.store.getAssessment('u', { assessmentId: round.assessment.id }).items.find(x => x.id === i.id).snapshot; t.call('assessment:saveAnswer', { itemId: i.id, response: p.type === 'choice' ? { choice: [p.payload.correct[0]] } : p.type === 'truefalse' ? { value: p.payload.correct } : p.type === 'matching' ? { pairs: p.payload.pairs } : { text: 'x' } }); }
  t.call('round:finish', { assessmentId: round.assessment.id }); const next = t.next(); assert.equal(next.kind, 'learn', 'after the round, the next part'); assert.equal(next.part, 2); assert.equal(next.of, 2);
  assert.equal(t.call('lesson:open', at).part.key, one.parts[1].key, 'it opens at the part that was not read');
});

test('reading is not an answer: no level, no day, no review', async () => {
  const t = await setup(); const l = t.call('lesson:open', at); t.call('lesson:done', { ...at, part: l.part.key }); assert.equal(t.topic().level, 'not_assessed'); assert.equal(t.call('learning:pulse', { subjectIds: ['s1'] }).streak, 0);
  assert.deepEqual(t.db.prepare('SELECT count(*) AS n FROM assessments').get().n, 0);
});

test('the place is kept over a restart, and a part that was read opens at its start', async () => {
  const t = await setup(); const l = t.call('lesson:open', at); t.call('lesson:seen', { ...at, part: l.part.key, at: 3 }); assert.equal(t.call('lesson:open', at).at, 3); assert.equal(fs.existsSync(kept(t)), false, 'turning pages does not write each time');
  await later(1000); assert.equal(JSON.parse(fs.readFileSync(kept(t), 'utf8')).topics.t1.at[l.part.key], 3);
  const again = await setup({ dataDir: t.dataDir }); assert.equal(again.call('lesson:open', at).at, 3); assert.equal(again.next().kind, 'learn');
  again.call('lesson:done', { ...at, part: l.part.key }); assert.equal(again.call('lesson:open', { ...at, part: l.part.key }).at, 0);
  fs.writeFileSync(kept(t), '{"topics": 5'); assert.equal((await setup({ dataDir: t.dataDir })).call('lesson:open', at).at, 0, 'a broken file is no reason to stop');
});

test('a file that is still being read waits, a scan says so, and other accounts see nothing', async () => {
  const t = await setup(); t.file.status = 'pending'; assert.deepEqual(t.call('lesson:open', at), { waiting: true, topicId: 't1' }); t.file.status = 'failed'; assert.throws(() => t.call('lesson:open', at), /could not be read/); t.file.status = 'ready';
  assert.deepEqual(t.call('lesson:open', { subjectId: 's1', topicId: 't2' }), { empty: true, topicId: 't2' }); assert.throws(() => t.call('lesson:open', { subjectId: 's1', topicId: 't3' }), /Add a file/);
  assert.throws(() => t.call('lesson:seen', { ...at, part: 'x', at: -1 }), /not in this lesson/); assert.throws(() => t.call('lesson:done', { ...at, part: 'x' }), /no longer in the file/);
  t.as('v'); assert.throws(() => t.call('lesson:open', at), /not found/); assert.throws(() => t.call('lesson:open', { subjectId: '../s1', topicId: 't1' }), /not found/);
});

test('a subject that is deleted while a page is saved leaves no file behind', async () => {
  const t = await setup(); const l = t.call('lesson:open', at); t.call('lesson:seen', { ...at, part: l.part.key, at: 2 }); t.gone.add('s1'); await later(1000); assert.equal(fs.existsSync(kept(t)), false);
});

test('plain words are asked for once and kept; a model that is of no use is not kept', async () => {
  let asked = 0; let lines = []; let reply = { plain: 'Machines took over the work of hands.', provenance: { model: 'm1' } };
  const t = await setup({ coach: { status: async () => ({}), plainWords: async (u, { text, talk }) => { asked += 1; lines = talk; assert.match(text, /\w/); return reply; } } });
  const l = t.call('lesson:open', at); const ideas = l.part.pages.filter(p => p.kind === 'idea').map(p => p.key);
  const both = await Promise.all([t.call('lesson:plain', { ...at, idea: ideas[0] }), t.call('lesson:plain', { ...at, idea: ideas[0] })]); assert.equal(asked, 1); assert.deepEqual(both[0], { plain: reply.plain, by: 'm1' }); assert.deepEqual(both[0], both[1]);
  assert.equal((await t.call('lesson:plain', { ...at, idea: ideas[0] })).by, 'm1'); assert.equal(asked, 1); assert.equal(t.call('lesson:open', at).plain[ideas[0]].plain, reply.plain);
  reply = null; assert.deepEqual(await t.call('lesson:plain', { ...at, idea: ideas[1] }), { none: true });
  /* A model that directs is told what is said, line by line, and its choices are kept with the page. */
  reply = { plain: 'Machines took over the work of hands.', direct: { moves: [{ ask: 'lean', tell: '' }] } }; const own = await t.call('lesson:plain', { ...at, idea: ideas[1] }); assert.deepEqual(own.direct, reply.direct); assert.ok(lines.length && lines.every(l => l.ask && l.tell)); assert.deepEqual(t.call('lesson:open', at).plain[ideas[1]].direct, reply.direct);
  await assert.rejects(async () => t.call('lesson:plain', { ...at, idea: 'nothing' }), /no longer in the file/);
});

test('Claude in the student\'s own chat gets every line of the topic, and its answer comes back as drafts with their place in the file', async () => {
  const { createLearningCoach } = require('../src/learning-coach'); const t = await setup({ coach: createLearningCoach({ ecosystem: null, agents: null }) });
  const { text } = t.call('questions:request', { ...at, count: 6 }); const lines = [...text.split('<file>')[1].split('</file>')[0].matchAll(/^(\d+)\. (.+)$/gm)]; const whole = intel.sectionText(intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(__dirname, 'fixtures', 'learning-bench', NAME)), 'md'), { fileName: NAME, fileType: 'md' })).flatMap(s => s.lines);
  assert.ok(lines.length >= whole.length * 0.95, `${lines.length} of ${whole.length} lines`); assert.match(text, /How many of each skill/);
  const line = lines.find(m => m[2].length > 60); const answer = { questions: [{ line: Number(line[1]), skill: 'understanding', question: 'Why did the first factories stand beside rivers?', right: 'The water turned their machines', wrong: ['The rivers carried away the smoke', 'The law asked for clean water', 'The workers lived on boats'], because: 'Water was the first power of the machines.' }] };
  const out = t.call('questions:paste', { ...at, text: JSON.stringify(answer) }); assert.equal(out.saved.length, 1, JSON.stringify(out.rejected)); assert.deepEqual([out.saved[0].review, out.saved[0].source[0].quote], ['unreviewed', line[2].trim()]);
  assert.equal(t.call('questions:paste', { ...at, text: JSON.stringify(answer) }).saved.length, 0, 'the same answer pasted twice adds nothing');
});
