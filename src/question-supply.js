'use strict';
/* Keeps a subject's question bank filled from its files (ADR-015, ADR-021): makes questions when a topic runs low, fills what
   question-plan.js calls missing, and lets better questions take the place of unused ones an older version made.
   Used by the round and question handlers (learning-round-ipc.js, learning-ipc.js). No Electron import, so it runs in the tests. */
const maker = require('./question-maker');
const plans = require('./question-plan');
const rounds = require('./learning-rounds');
const TPL = require('./question-templates');
const { remember } = require('./remember');

const NEW_QUESTIONS = 12; // made at a time
const LOW = 8;            // fewer new ones than this left in a topic: make more

function createSupply({ store, workspace, analysisOf }) {
  /* A subject's topics; `topic` is each as the question maker takes it. */
  const topicsOf = (u, subjectId) => workspace.listTopics(u, subjectId).rows.filter(r => r.kind === 'topic').map((r, _, all) => ({ ...r, topic: TPL.topicOf(r, all) }));
  /* A file an older version read is being read again: questions wait for that, or they would come from the poorer reading. */
  const readFile = (u, fileId) => { try { const file = (fileId && analysisOf && analysisOf(u, fileId)) || null; return file && file.stale ? { ...file, status: 'pending' } : file; } catch { return null; } };
  const held = file => (file ? `${file.status} ${(file.sections || []).length} ${(file.images && file.images.read) || 0}` : '');
  /* Topics whose file was read and gives no questions (a scan without text): not offered as the next round until the file has something
     new, for example once the Image Reader has read its pictures. topicId → what the file held then. */
  const barren = new Map();
  const isBarren = (u, row) => { const id = String(row.id); if (barren.has(id) && barren.get(id) !== held(readFile(u, row.fileId))) barren.delete(id); return barren.has(id); };

  const untouched = q => q.createdAt === q.updatedAt;
  /* Questions made from half a sentence, before question-maker.js knew better ("are reports that summarize the _____"), leave the rounds.
     Retired, not deleted: tests keep their answers, and one the student edits or brings back is theirs and stays. */
  function retireBroken(u, subjectId) {
    for (const q of store().listQuestions(u, { subjectId, status: 'active' })) if (untouched(q) && maker.isBroken(q)) store().retireQuestion(u, { questionId: q.id });
  }
  /* What a topic's file can still give. A question that was thrown away stays away, also as the same question of a newer version. */
  const questionsFor = remember(maker.questionsFor);
  const draftsOf = (subjectId, row, file, known) => questionsFor({ subjectId, topic: row.topic, file }).filter(q => ![q.id, ...maker.oldIds(q.id)].some(id => known.has(String(id))));
  const idsOf = questions => new Set(questions.map(q => String(q.id)));

  /* Questions of an earlier version that nobody has met make room for better ones: as many again, first what the skills lack. */
  const stale = q => maker.isOld(q) && q.status === 'active' && !q.used && untouched(q);
  const tried = new Map(); // topicId → what the file held when it could not give enough
  function renew(u, subjectId) {
    const s = store(); const known = s.listQuestions(u, { subjectId }); const old = known.filter(stale); if (!old.length) return 0;
    let made = 0; const files = new Map();
    for (const row of topicsOf(u, subjectId)) {
      const own = old.filter(q => String(q.topicId) === String(row.id)); if (!own.length) continue;
      if (!files.has(row.fileId)) files.set(row.fileId, readFile(u, row.fileId)); const file = files.get(row.fileId);
      if (!file || file.status !== 'ready' || tried.get(String(row.id)) === held(file)) continue;
      const rest = known.filter(q => !own.includes(q)); const drafts = draftsOf(subjectId, row, file, idsOf(rest));
      const plan = plans.planOf({ topics: [row], questions: rest, examMin: 0 }); const first = plans.choose(plan, new Map([[String(row.id), drafts]])); const more = [...first, ...drafts.filter(q => !first.includes(q))].slice(0, Math.max(first.length, own.length));
      if (more.length < own.length) { tried.set(String(row.id), held(file)); continue; }
      for (const q of own) s.deleteQuestion(u, { questionId: q.id });
      s.saveQuestions(u, { questions: more }); made += more.length;
    }
    return made;
  }

  /* Before the bank is read: what an older version left goes. */
  const refresh = (u, subjectId) => { retireBroken(u, subjectId); return renew(u, subjectId); };

  /* `about`: a test for the questions of one part of a lesson; then it is that part that must not run low. */
  function stock(u, subjectId, rows, { all = false, about = null } = {}) {
    refresh(u, subjectId);
    const s = store(); const known = s.listQuestions(u, { subjectId }); const ids = idsOf(known); const seen = s.lastAnswers(u, { subjectId });
    const made = []; const files = new Map(); let waiting = 0; let failed = 0;
    for (const row of rows) {
      const own = known.filter(q => String(q.topicId) === String(row.id) && q.status === 'active' && q.review !== 'rejected' && (!about || about(q)));
      const asked = new Set(own.filter(q => seen.has(q.id)).map(rounds.factOf)); const fresh = own.filter(q => rounds.playable(q) && !seen.has(q.id) && !asked.has(rounds.factOf(q))).length; const written = own.filter(rounds.written).length;
      if (fresh >= LOW && written >= 2) continue;
      if (row.fileId && !files.has(row.fileId)) files.set(row.fileId, readFile(u, row.fileId));
      const file = files.get(row.fileId); if (!file) continue;
      if (file.status === 'pending') { waiting += 1; continue; }
      if (file.status !== 'ready') { failed += 1; continue; }
      const met = new Set(own.map(rounds.factOf)); const draft = draftsOf(subjectId, row, file, ids).filter(q => !about || about(q)).map((q, i) => ({ q, i, again: met.has(rounds.factOf(q)) ? 1 : 0 })).sort((a, b) => a.again - b.again || a.i - b.i).map(x => x.q); // what nobody was asked about yet comes first
      if (fresh < LOW) made.push(...draft.filter(rounds.playable).slice(0, all ? NEW_QUESTIONS * 2 : NEW_QUESTIONS));
      if (written < 2) made.push(...draft.filter(rounds.written));
      if (about) continue;
      if (draft.length || own.length) barren.delete(String(row.id)); else barren.set(String(row.id), held(file));
    }
    if (made.length) s.saveQuestions(u, { questions: made });
    return { made: made.length, waiting, failed };
  }

  /* The one button of the Question bank and Benchmarks: makes what is missing from the files, at once and without AI. Returns what the files
     could not give in `left`, which the AI writer may still try; `file` is '' for a topic without one, else 'ready', 'pending' or 'failed'. */
  function fill(u, { subjectId, topicId = null }) {
    refresh(u, subjectId);
    const rows = topicsOf(u, subjectId).filter(r => topicId == null || String(r.id) === String(topicId)); const s = store(); const known = s.listQuestions(u, { subjectId }); const ids = idsOf(known);
    const before = plans.planOf({ topics: rows, questions: known.filter(q => q.status === 'active'), examMin: topicId == null ? undefined : 0 });
    const files = new Map(); const drafts = new Map(); let waiting = 0;
    for (const row of rows) {
      if (row.fileId && !files.has(row.fileId)) files.set(row.fileId, readFile(u, row.fileId)); const file = files.get(row.fileId);
      if (file && file.status === 'pending') waiting += 1; if (file && file.status === 'ready') drafts.set(String(row.id), draftsOf(subjectId, row, file, ids));
    }
    const fileOf = id => { const row = rows.find(r => String(r.id) === id); return !row.fileId ? '' : files.get(row.fileId) ? files.get(row.fileId).status : 'failed'; };
    const goal = waiting ? { ...before, exam: { ...before.exam, missing: 0 } } : before; // the exam waits for that file, so that not all of it comes from the others
    const chosen = plans.choose(goal, drafts, { extra: before.toMake ? 0 : plans.MORE }); if (chosen.length) s.saveQuestions(u, { questions: chosen });
    const after = plans.planOf({ topics: rows, questions: s.listQuestions(u, { subjectId, status: 'active' }), examMin: topicId == null ? undefined : 0 });
    return { made: chosen.map(q => q.id), waiting, files: drafts.size, left: plans.leftFor(after).map(t => ({ ...t, file: fileOf(t.topicId) })) };
  }

  /* Everything the files can still give, for the student who wants to choose. */
  function drafts(u, subjectId) {
    const known = idsOf(store().listQuestions(u, { subjectId })); const rows = topicsOf(u, subjectId).filter(r => r.fileId); const files = new Map(rows.map(r => [r.fileId, null])); for (const id of files.keys()) files.set(id, readFile(u, id));
    const ready = id => files.get(id) && files.get(id).status === 'ready';
    return { drafts: rows.filter(r => ready(r.fileId)).flatMap(r => draftsOf(subjectId, r, files.get(r.fileId), known)), analysed: [...files.keys()].filter(ready).length, files: files.size };
  }

  /* What a topic's file gives is worked out before anybody asks for it (draftsOf keeps it). Nothing is written. */
  function ahead(u, subjectId, topicId) {
    const row = topicsOf(u, subjectId).find(r => String(r.id) === String(topicId)); const file = row && row.fileId && readFile(u, row.fileId);
    if (file && file.status === 'ready') questionsFor({ subjectId, topic: row.topic, file });
  }

  return { topicsOf, readFile, isBarren, refresh, stock, fill, drafts, ahead };
}

module.exports = { createSupply };
