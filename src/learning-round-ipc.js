'use strict';
/* IPC handlers of the learning rounds (ADR-015). A round is an ordinary practice assessment, so its answers, reviews and levels
   are the ones every other test uses (ADR-005, ADR-006). What is new is only around it: the learning cycle starts by itself, the
   questions a topic lacks are made from its file (question-maker.js), learning-rounds.js chooses which ones to ask, and an early
   end keeps what was answered.

   Registered by learning-ipc.js, which passes its own helpers. No Electron import, so it runs in the tests. */
const { randomBytes } = require('node:crypto');
const maker = require('./question-maker');
const rounds = require('./learning-rounds');

const fail = message => { throw new Error(message); };
const NEW_QUESTIONS = 12; // made at a time
const LOW = 8;            // fewer new ones than this left in a topic: make more
const TITLE = { topic: 'Round', review: 'Reviews', missed: 'Missed ones', mix: 'Mixed round', sprint: 'Sprint', teach: 'Teach it' };

/* Questions made from half a sentence, before question-maker.js knew better ("are reports that summarize the _____"), leave the rounds.
   Retired, not deleted: tests keep their answers, and one the student edits or brings back is theirs and stays. */
function retireBroken(store, u, subjectId) {
  for (const q of store.listQuestions(u, { subjectId, status: 'active' })) if (q.createdAt === q.updatedAt && maker.isBroken(q)) store.retireQuestion(u, { questionId: q.id });
}

function registerRounds({ on, store, workspace, sectionsFor, analysisOf, lessons = null, coach, topicLevels, updateReviews, moveTo, present, now, today, lines }) {
  const topicsOf = (u, subjectId) => workspace.listTopics(u, subjectId).rows.filter(r => r.kind === 'topic');
  const readFile = (u, fileId) => { try { return (fileId && analysisOf && analysisOf(u, fileId)) || null; } catch { return null; } };
  /* Topics whose file was read and gives no questions (a scan without text): not offered as the next round until the file has something
     new, for example once the Image Reader has read its pictures. topicId → what the file held then. */
  const barren = new Map();
  const held = file => (file ? `${file.status} ${(file.sections || []).length} ${(file.images && file.images.read) || 0}` : '');
  const isBarren = (u, row) => { const id = String(row.id); if (barren.has(id) && barren.get(id) !== held(readFile(u, row.fileId))) barren.delete(id); return barren.has(id); };

  // ───────── the cycle a round belongs to: made on the first round, and every new topic joins it
  function cycleOf(u, subjectId, { make = false } = {}) {
    const s = store(); const journey = s.listJourneys(u, { subjectId }).filter(j => j.status !== 'archived').pop() || null;
    if (!make) return journey;
    if (!journey) return s.createJourney(u, { subjectId });
    const own = new Set(journey.topicIds.map(String)); const late = topicsOf(u, subjectId).map(r => String(r.id)).filter(id => !own.has(id));
    return late.length && journey.status === 'active' ? s.updateJourney(u, { journeyId: journey.id, topicIds: [...own, ...late] }) : journey;
  }

  // ───────── questions from the file, made when a topic runs low
  /* `about`: a test for the questions of one part of a lesson; then it is that part that must not run low. */
  function stock(u, subjectId, rows, { all = false, about = null } = {}) {
    const s = store(); retireBroken(s, u, subjectId); const known = s.listQuestions(u, { subjectId }); const ids = new Set(known.map(q => String(q.id))); const seen = s.lastAnswers(u, { subjectId });
    const made = []; const files = new Map(); let waiting = 0; let failed = 0;
    for (const row of rows) {
      const own = known.filter(q => String(q.topicId) === String(row.id) && q.status === 'active' && q.review !== 'rejected' && (!about || about(q)));
      const fresh = own.filter(q => rounds.playable(q) && !seen.has(q.id)).length; const written = own.filter(rounds.written).length;
      if (fresh >= LOW && written >= 2) continue;
      if (row.fileId && !files.has(row.fileId)) files.set(row.fileId, readFile(u, row.fileId));
      const file = files.get(row.fileId); if (!file) continue;
      if (file.status === 'pending') { waiting += 1; continue; }
      if (file.status !== 'ready') { failed += 1; continue; }
      const draft = maker.questionsFor({ subjectId, topic: { id: row.id, title: row.title, fileId: row.fileId }, file }).filter(q => !ids.has(q.id) && (!about || about(q)));
      if (fresh < LOW) made.push(...draft.filter(rounds.playable).slice(0, all ? NEW_QUESTIONS * 2 : NEW_QUESTIONS));
      if (written < 2) made.push(...draft.filter(rounds.written));
      if (about) continue;
      if (draft.length || own.length) barren.delete(String(row.id)); else barren.set(String(row.id), held(file));
    }
    if (made.length) s.saveQuestions(u, { questions: made });
    return { made: made.length, waiting, failed };
  }
  on('round:stock', ['subjectId', 'topicId'], (u, a) => {
    const rows = topicsOf(u, a.subjectId).filter(r => a.topicId == null || String(r.id) === String(a.topicId));
    return stock(u, a.subjectId, rows, { all: a.topicId != null });
  });

  // ───────── a round
  on('round:start', ['subjectId', 'kind', 'topicId', 'only', 'size', 'part'], (u, a) => {
    const kind = a.kind || 'topic'; if (!rounds.KINDS.includes(kind)) fail(`Round must be one of: ${rounds.KINDS.join(', ')}.`);
    const rows = topicsOf(u, a.subjectId); if (!rows.length) fail('Add a file first. It becomes a topic you can play.');
    const topic = a.topicId == null ? null : rows.find(r => String(r.id) === String(a.topicId)) || fail('Topic not found.');
    if (kind === 'topic' && !topic) fail('Choose a topic.');
    const s = store(); const journey = cycleOf(u, a.subjectId, { make: true });
    // A round the app was closed in: what was answered there counts, then the new one starts.
    for (const x of s.listAssessments(u, { subjectId: a.subjectId, kind: 'practice' })) if (x.status === 'in_progress' && x.config && x.config.round) closeRound(u, x.id);
    const about = kind === 'topic' && a.part && lessons ? lessons.asksAbout(u, a.subjectId, topic.id, a.part) : null; // the round after a part of a lesson asks about that part
    if (about) stock(u, a.subjectId, [topic], { about });
    const kept = ['topic', 'teach', 'sprint'].includes(kind) ? stock(u, a.subjectId, topic ? [topic] : rows) : { waiting: 0, failed: 0 };
    const levels = new Map(topicLevels(u, journey).map(t => [String(t.topicId), t.level]));
    const pool = s.listQuestions(u, { subjectId: a.subjectId, status: 'active' }).filter(q => q.review !== 'rejected');
    const from = questions => rounds.compose({
      kind, topicId: topic && topic.id, only: a.only, size: Number.isInteger(a.size) && a.size > 0 ? Math.min(a.size, 40) : null, levels, seed: randomBytes(6).toString('hex'),
      pool: questions, due: s.dueReviews(u, { subjectId: a.subjectId, today: today() }).map(r => r.questionId), seen: s.lastAnswers(u, { subjectId: a.subjectId }),
    });
    const own = about ? from(pool.filter(about)) : []; const chosen = own.length >= 3 ? own : from(pool); // a part with too few sentences to ask about: the whole topic
    // The file is still being read: the page says so and asks again until there is something to play.
    if (kept.waiting && chosen.length < (kind === 'sprint' ? rounds.SPRINT.min : 1)) return { waiting: true, topicId: topic ? topic.id : null };
    if (!chosen.length && kept.failed) fail('This file could not be read. Open it to try again, or add another one.');
    if (!chosen.length) fail(kind === 'review' ? 'Nothing is due today.' : kind === 'teach' ? 'There is nothing to explain here yet. It needs a file with a few full sentences.' : 'There are no questions here yet. Add a file or write one.');
    if (kind === 'sprint' && chosen.length < rounds.SPRINT.min) fail(`A sprint needs ${rounds.SPRINT.min} questions. Add another file first.`);
    const title = `${TITLE[kind]}${topic ? `: ${topic.title}` : ''}`.slice(0, 120);
    const made = s.createAssessment(u, { subjectId: a.subjectId, journeyId: journey.id, kind: 'practice', title, config: { round: kind, count: chosen.length, ...(topic ? { topicIds: [topic.id] } : {}), seed: randomBytes(6).toString('hex') }, questionIds: chosen.map(q => q.id) });
    return { kind, topicId: topic ? topic.id : null, title: topic ? topic.title : '', seconds: kind === 'sprint' ? rounds.SPRINT.seconds : null, assessment: present(s.startAssessment(u, { assessmentId: made.id })) };
  });

  /* The AI reads a written answer while the round is open. It suggests; the student ticks what counts (ADR-007). */
  const roundItem = (u, itemId) => {
    const owner = store().assessmentOfItem(u, { itemId }); if (owner.kind !== 'practice' || owner.status !== 'in_progress') fail('This round has ended.');
    return { owner, item: store().getAssessment(u, { assessmentId: owner.id }).items.find(i => i.id === itemId) };
  };
  on('round:grade', ['itemId'], async (u, a) => {
    if (!coach) fail('AI is not available in this build.');
    const { owner, item } = roundItem(u, a.itemId); const text = String((item.answer && item.answer.response && item.answer.response.text) || '').trim();
    const out = await coach.gradeOpenAnswer(u, { question: item.snapshot, answerText: text, sections: sectionsFor(u, owner.subjectId, item.topicId).sections });
    return { verdicts: out.verdicts.map(v => ({ id: v.id, verdict: v.verdict, reason: v.reason || '' })), by: out.provenance && out.provenance.model };
  });
  /* Why an answer is what it is, from the student's own file. Only for a question that was answered. */
  on('round:explain', ['itemId'], async (u, a) => {
    if (!coach) fail('AI is not available in this build.');
    const { owner, item } = roundItem(u, a.itemId); if (!item.answer) fail('Answer the question first.');
    const { row, sections } = sectionsFor(u, owner.subjectId, item.topicId);
    const out = await coach.explainMistakes(u, { topicTitle: (row && row.title) || 'Topic', missed: [`${lines.prompt(item.snapshot)} (right answer: ${lines.correct(item.snapshot)})`], sections });
    if (!out) fail('Your file does not say more about this.');
    return { text: out.text, by: out.provenance && out.provenance.model };
  });

  /* Hands a round in: what was answered counts, the rest leaves it. Nothing answered: the round is dropped, and there is no result. */
  function closeRound(u, id, verdicts = null) {
    const s = store(); const open = s.getAssessment(u, { assessmentId: id });
    if (!open.items.some(i => i.answer)) { s.abandonAssessment(u, { assessmentId: open.id }); return null; }
    s.dropUnanswered(u, { assessmentId: open.id });
    for (const i of s.submitAssessment(u, { assessmentId: open.id }).items) {
      if (!i.answer || i.answer.gradeStatus !== 'pending') continue;
      const given = (verdicts && verdicts[i.id]) || {}; const rubric = (i.snapshot.payload && i.snapshot.payload.rubric) || [];
      s.gradeOpenAnswer(u, { itemId: i.id, grader: 'self', verdicts: rubric.map(c => ({ id: c.id, verdict: ['met', 'partly', 'missing'].includes(given[c.id]) ? given[c.id] : 'missing' })) });
    }
    const done = s.getAssessment(u, { assessmentId: open.id }); updateReviews(u, done); return done;
  }
  /* The end of a round: what was answered counts, the rest leaves. `verdicts` = { itemId: { criterionId: 'met'|'partly'|'missing' } } for written answers. */
  on('round:finish', ['assessmentId', 'verdicts'], (u, a) => {
    const s = store(); const open = s.getAssessment(u, { assessmentId: a.assessmentId });
    if (open.kind !== 'practice' || open.status !== 'in_progress') fail('This round has ended.');
    const journey = open.journeyId ? s.getJourney(u, { journeyId: open.journeyId }) : null; const kind = (open.config && open.config.round) || 'topic';
    const before = journey ? topicLevels(u, journey) : [];
    const best = kind === 'sprint' ? bestSprint(u, open.subjectId) : null; const daysBefore = daysOf(u);
    const done = closeRound(u, open.id, a.verdicts); if (!done) return { empty: true };
    if (journey) moveTo(u, journey.id, 'practice');
    if (lessons && kind === 'topic') for (const id of (open.config && open.config.topicIds) || []) lessons.asked(u, done.subjectId, id);
    const after = journey ? topicLevels(u, journey) : []; const touched = new Set(done.items.map(i => String(i.topicId)));
    const score = i => (i.answer && i.answer.score) || 0; const second = i => i.answer && i.answer.attempt === 2;
    const right = i => (i.snapshot.type === 'explain' ? score(i) >= i.maxScore / 2 : score(i) >= i.maxScore * (second(i) ? 0.5 : 1));
    const count = done.items.filter(i => right(i) && !second(i)).length; const days = daysOf(u); const day = localDay(now());
    return {
      id: done.id, subjectId: done.subjectId, kind, total: done.items.length, right: count, later: done.items.filter(i => right(i) && second(i)).length,
      topics: after.filter(t => touched.has(String(t.topicId))).map(t => ({ topicId: t.topicId, title: t.title, before: (before.find(b => b.topicId === t.topicId) || {}).level || 'not_assessed', after: t.level })),
      missed: done.items.filter(i => !right(i) || second(i)).map(i => ({ questionId: i.questionId, prompt: lines.prompt(i.snapshot), type: i.snapshot.type, answer: lines.answer(i.snapshot, i.answer && i.answer.response), correct: lines.correct(i.snapshot), source: (i.snapshot.source || [])[0] || null })),
      best, days: days.size, streak: rounds.streak(days, day), week: rounds.week(days, day), firstToday: !daysBefore.has(day), next: pathOf(u, done.subjectId).next,
    };
  });
  const bestSprint = (u, subjectId) => store().listAssessments(u, { subjectId, kind: 'practice' }).filter(x => x.config && x.config.round === 'sprint' && x.status === 'graded').slice(-40)
    .reduce((m, x) => Math.max(m, store().getAssessment(u, { assessmentId: x.id }).items.filter(i => i.answer && i.answer.score >= i.maxScore).length), 0);

  // ───────── the days in a row and what comes next
  const localDay = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const daysOf = u => new Set(store().learnedAt(u, { since: new Date(now() - 3660 * 86400000).toISOString() }).map(t => localDay(Date.parse(t))));

  function pathOf(u, subjectId) {
    const s = store(); const rows = topicsOf(u, subjectId); const journey = cycleOf(u, subjectId); const levels = new Map((journey ? topicLevels(u, journey) : []).map(t => [String(t.topicId), t]));
    const counts = new Map(); for (const c of s.countQuestions(u, { subjectId })) { const k = String(c.topicId); const row = counts.get(k) || { play: 0, teach: 0 }; if (['choice', 'truefalse', 'matching'].includes(c.type)) row.play += c.n; else if (c.type === 'explain') row.teach += c.n; counts.set(k, row); }
    const topics = rows.map(r => {
      const l = levels.get(String(r.id)) || { level: 'not_assessed', items: 0, dimensions: {} }; const n = counts.get(String(r.id)) || { play: 0, teach: 0 }; const file = Boolean(r.fileId) && !isBarren(u, r);
      const t = { id: r.id, title: r.title, level: l.level, items: l.items, dimensions: l.dimensions, questions: n.play, teachable: n.teach > 0 || file, ready: n.play > 0 || file, file: Boolean(r.fileId), lesson: file && lessons ? lessons.stateOf(u, subjectId, r) : null };
      return { ...t, way: rounds.wayUp(t), learn: rounds.toLearn(t) };
    });
    const due = s.dueReviews(u, { subjectId, today: today() }).length;
    const finalDone = Boolean(journey && s.listAssessments(u, { subjectId, journeyId: journey.id, kind: 'final' }).some(x => ['submitted', 'graded'].includes(x.status)));
    const soon = s.listSchedule(u, { subjectId }).find(x => Date.parse(x.startsAt) >= now() - 3600e3) || null;
    return { subjectId, topics, due, finalDone, soon: soon ? { kind: soon.kind, startsAt: soon.startsAt } : null, next: rounds.nextUp({ topics, due, finalDone }) };
  }
  on('learning:pulse', ['subjectIds'], (u, a) => {
    const days = daysOf(u); const day = localDay(now()); const subjects = [];
    for (const id of (Array.isArray(a.subjectIds) ? a.subjectIds : []).slice(0, 60)) { try { subjects.push(pathOf(u, id)); } catch { /* a subject that is gone has no path */ } }
    return { days: days.size, streak: rounds.streak(days, day), week: rounds.week(days, day), today: days.has(day), subjects };
  });
}

module.exports = { registerRounds, retireBroken };
