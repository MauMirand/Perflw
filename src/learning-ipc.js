'use strict';
/* IPC handlers for the Learning System: journeys, questions, assessments, exams, mastery (LS-007, LS-023, LS-034, ADR-005).

   Thin on purpose: every handler checks the signed-in user, keeps only the keys it knows from ONE object argument, and calls
   the store (`workspace.learningStore()`), which owns all SQL and the ownership checks. No Electron import, so the module loads
   in tests with a fake `handle`.

   Answer keys never reach the renderer while an assessment is open: `studentAssessment` strips them and shuffles the options
   with the assessment seed (HO-019 §4.6). After submit the full snapshot is returned. Timed finals are enforced here: a save
   after the deadline (plus the grace period) submits what was saved instead (spec §4.9). */
const { randomBytes } = require('node:crypto');
const model = require('./assessment-model');
const mastery = require('./mastery-model');
const exam = require('./exam-model');
const insight = require('./learning-insight');
const templates = require('./question-templates');
const { definitionOf } = require('./question-facts');
const { registerRounds } = require('./learning-round-ipc');
const { createSupply } = require('./question-supply');
const { createReviews } = require('./review-queue');
const { registerLessons } = require('./lesson-ipc');
const { registerLab } = require('./lab-ipc');
const { registerHands } = require('./hands-ipc');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { writeFileAtomic } = require('./safe-file');

const fail = message => { throw new Error(message); };
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/* One object argument; unknown keys dropped. `keys` lists the keys this channel accepts. */
function pick(arg, keys, channel) {
  if (!isObj(arg)) fail(`${channel} needs one object argument.`);
  const out = {};
  for (const k of keys) if (arg[k] !== undefined) out[k] = arg[k];
  return out;
}
function needText(value, field, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(`${field} is required (text of 1–${max} characters).`);
  return value;
}

const OPEN = ['draft', 'in_progress'];

/* The renderer's view of an assessment. While it is open: no answer key, no scores, shuffled options. */
function studentAssessment(assessment, secondsLeft = null) {
  if (!assessment || !OPEN.includes(assessment.status)) return assessment;
  const seed = String((assessment.config && assessment.config.seed) || assessment.id);
  const { seed: _seed, ...config } = assessment.config || {};
  const items = assessment.items.map(item => {
    const snapshot = model.stripAnswerKey(item.snapshot);
    const payload = snapshot.payload || {};
    if (snapshot.type === 'choice') payload.options = model.shuffle(payload.options || [], `${seed}:${item.id}`);
    if (snapshot.type === 'matching') payload.right = model.shuffle(payload.right || [], `${seed}:${item.id}`);
    const a = item.answer;
    return {
      id: item.id, position: item.position, topicId: item.topicId, dimension: item.dimension, maxScore: item.maxScore,
      question: snapshot,
      answer: a ? { response: a.response, confidence: a.confidence, dontKnow: a.dontKnow, savedAt: a.savedAt } : null,
    };
  });
  return { ...assessment, config, items, secondsLeft };
}

const totals = assessment => assessment.items.reduce((t, i) => ({
  score: t.score + ((i.answer && i.answer.score) || 0), max: t.max + i.maxScore,
  pending: t.pending + (i.answer && i.answer.gradeStatus === 'pending' ? 1 : 0),
}), { score: 0, max: 0, pending: 0 });

function registerLearningIpc({ handle, requireUser, workspace, dataDir = null, analysisOf = null, textOf = null, coach = null, warm = 0, now = () => Date.now() }) {
  const store = () => workspace.learningStore();
  const supply = createSupply({ store, workspace, analysisOf: textOf || analysisOf }); // the questions come from the whole text
  const on = (channel, keys, work) => handle(channel, arg => {
    const user = requireUser();
    return work(user.id, pick(arg, keys, channel));
  });
  const topicTitles = (u, subjectId) => {
    const titles = new Map();
    try { for (const t of workspace.listTopics(u, subjectId).rows) titles.set(String(t.id), t.title); } catch { /* titles are optional */ }
    return titles;
  };

  /* A timed assessment past its deadline is submitted with what was saved. Returns the (possibly submitted) assessment. */
  function enforceDeadline(u, assessment) {
    if (assessment.status !== 'in_progress' || !assessment.config || assessment.config.timeLimitSeconds == null) return assessment;
    if (!exam.expired({ config: assessment.config, startedAt: assessment.startedAt }, now())) return assessment;
    return store().submitAssessment(u, { assessmentId: assessment.id });
  }
  const left = assessment => exam.secondsLeft({ config: assessment.config, startedAt: assessment.startedAt }, now());
  const present = assessment => studentAssessment(assessment, assessment.status === 'in_progress' ? left(assessment) : null);

  // ───────── journeys
  on('journey:list', ['subjectId'], (u, a) => store().listJourneys(u, a));
  on('journey:create', ['subjectId', 'title', 'topicIds', 'targetDate', 'parentId'], (u, a) => store().createJourney(u, a));
  on('journey:get', ['journeyId'], (u, a) => store().getJourney(u, a));
  on('journey:update', ['journeyId', 'stage', 'title', 'topicIds', 'targetDate', 'status'], (u, a) => store().updateJourney(u, a));

  // ───────── questions
  /* Repair of older template questions named after a place in the file ("Explain Slide 19 in your own words.", "True or false: Slide 19"):
     the idea comes from the question's own explanation (the section's description). Idempotent; past tests keep their snapshots. */
  const PLACE = String.raw`((slide|page|section|part|chapter|sheet|figure|item)\s*#?\s*[\d.]+[a-z]?|(the )?(overview|introduction|summary|conclusion|background|contents|references|objectives))`;
  const OLD_EXPLAIN = new RegExp(`^Explain ${PLACE} in your own words\.?$`, 'i'); const OLD_TF = new RegExp(`^True or false: ${PLACE}$`, 'i');
  function betterPrompt(q) { // null: the question says what it asks about
    if (q.type === 'truefalse' && OLD_TF.test(q.prompt)) return 'True or false?';
    if (q.type !== 'explain' || !OLD_EXPLAIN.test(q.prompt)) return null;
    const idea = String(q.explanation || '').split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, '').trim(); if (idea.length < 8) return null;
    const what = definitionOf(idea, { told: true }); if (what) return `Explain in your own words what ${what.word.replace(/^\p{Lu}(?=\p{Ll}+(\s\p{Ll}|$))/u, c => c.toLowerCase())} ${what.plural ? 'are' : 'is'}.`;
    return `Explain in your own words: ${idea.length > 90 ? `${idea.slice(0, 89).replace(/\s+\S*$/, '')}…` : `${idea}.`}`;
  }
  function repairPlaceNames(u, list) {
    return list.map(q => {
      const prompt = betterPrompt(q);
      if (!prompt) return q;
      try { return store().saveQuestion(u, { question: { ...q, prompt } }); } catch { return q; }
    });
  }
  on('questions:list', ['subjectId', 'topicId', 'status', 'review'], (u, a) => { supply.refresh(u, a.subjectId); return repairPlaceNames(u, store().listQuestions(u, a)); });
  on('questions:save', ['question'], (u, a) => store().saveQuestion(u, a));
  on('questions:retire', ['questionId'], (u, a) => store().retireQuestion(u, a));
  /* A question made from a file (ADR-015) is retired instead of deleted; otherwise the next round would make it again. */
  on('questions:delete', ['questionId'], (u, a) => (String(a.questionId).startsWith('mk-') ? { ...store().retireQuestion(u, a), deleted: true } : store().deleteQuestion(u, a)));
  /* What the files can still give (question-maker.js). Nothing is stored; the student accepts the ones they want. */
  on('questions:templates', ['subjectId'], (u, a) => supply.drafts(u, a.subjectId));
  /* The one button of the bank: makes what the topics' skills and the final exam still lack (question-supply.js, ADR-021). */
  on('questions:fill', ['subjectId', 'topicId'], (u, a) => {
    const out = supply.fill(u, a); // the AI writer can also work from the student's notes on a topic
    return { ...out, left: out.left.map(t => ({ ...t, notes: noteSections(u, a.subjectId, t.topicId).length > 0 })) };
  });

  // ───────── choosing the questions of an assessment (shared by create and the exam preview)
  function select(u, a) {
    needText(a.subjectId, 'Subject');
    const kind = a.kind;
    if (!model.KINDS.includes(kind)) fail(`Kind must be one of: ${model.KINDS.join(', ')}.`);
    const c = isObj(a.config) ? a.config : {};
    const s = store();
    /* Topic scope (owner, 2026-11-26): every question carries its topic; a test may be limited to chosen topics (one, several,
       or a whole period such as Prelim). Inside a journey the choice is narrowed to the journey's topics. */
    const picked = Array.isArray(c.topicIds) && c.topicIds.length ? c.topicIds.map(String) : null;
    let topics = picked || undefined;
    if (a.journeyId != null) {
      const own = s.getJourney(u, { journeyId: a.journeyId }).topicIds.map(String);
      topics = picked ? picked.filter(id => own.includes(id)) : own;
      if (picked && !topics.length) fail('None of the chosen topics belong to this cycle.');
    }
    let dimensions = c.dimensions;
    if (kind === 'retention') {
      // Spec §5.1: recall and understanding items only, on topics that reached Proficient (a short check of what should be known).
      if (a.journeyId == null) fail('A retention check belongs to a journey.');
      gateRetention(u, a.journeyId, c.test === true);
      const strong = topicLevels(u, s.getJourney(u, { journeyId: a.journeyId })).filter(x => ['proficient', 'mastered'].includes(x.level)).map(x => x.topicId);
      if (!strong.length && c.test !== true) fail('No topic is Proficient yet, so there is nothing to check. Study and practice first.');
      if (strong.length) topics = strong;
      dimensions = ['recall', 'understanding'];
    }
    // A final never repeats a question of this journey's diagnostics (spec §4.1, parallel items); a retake prefers questions
    // no earlier final used.
    const used = kindFilter => {
      let ids = [];
      if (a.journeyId == null) return ids;
      for (const x of s.listAssessments(u, { subjectId: a.subjectId, journeyId: a.journeyId, kind: kindFilter })) {
        if (x.status === 'abandoned') continue;
        ids = ids.concat(s.getAssessment(u, { assessmentId: x.id }).items.map(i => i.questionId).filter(Boolean));
      }
      return ids;
    };
    const exclude = kind === 'final' ? used('diagnostic') : [];
    const seed = typeof c.seed === 'string' && c.seed ? c.seed.slice(0, 60) : randomBytes(8).toString('hex');
    const pool = s.listQuestions(u, { subjectId: a.subjectId, status: 'active' });
    // Practice (spec §4.7): mistakes that are due come first, weak topics count double, and a mistake list can be practised exactly.
    let questions = pool; let due; let weakTopics;
    if (Array.isArray(c.only) && c.only.length) questions = pool.filter(q => c.only.includes(q.id));
    if (kind === 'practice') {
      due = reviews.dueOf(u, a.subjectId).all;
      if (a.journeyId != null) weakTopics = topicLevels(u, s.getJourney(u, { journeyId: a.journeyId })).filter(t => insight.WEAK_LEVELS.includes(t.level)).map(t => t.topicId);
    }
    const base = { questions, topics, types: c.types, dimensions, seed, kind, due, weakTopics };
    const fresh = kind === 'final' && a.retakeOf != null ? exclude.concat(used('final')) : exclude;
    const available = model.selectItems({ ...base, exclude }).length;
    if (!available) fail('No questions are available yet. Add questions in the Question bank.');
    const requested = Number.isInteger(c.count) && c.count > 0 ? Math.min(c.count, 100) : available;
    let chosen = model.selectItems({ ...base, exclude: fresh, count: requested });
    if (chosen.length < requested && fresh !== exclude) chosen = model.selectItems({ ...base, exclude, count: requested }); // not enough new ones: reuse
    return { kind, c, topics, seed, requested, available, chosen };
  }
  const examOptions = c => ({ multiplier: c.timeMultiplier == null ? 1 : c.timeMultiplier, test: c.test === true });

  /* D13: after a failed final, every topic below the pass mark must be reviewed before a retake: each section of its file opened in a
     review session started after the attempt, and each of its targeted notes opened. Read from the sessions' `visited` records. */
  function retakeStatus(u, assessmentId) {
    const s = store(); const a = s.getAssessment(u, { assessmentId });
    if (a.kind !== 'final' || !['submitted', 'graded'].includes(a.status)) fail('Assessment not found.');
    const t = totals(a); const result = exam.examResult(a, t.score, t.max);
    if (result.passed !== false) return { failed: false, ready: false, topics: [] };
    const mark = a.config.passMark;
    const byTopic = new Map();
    for (const i of a.items) { const r = byTopic.get(String(i.topicId)) || { score: 0, max: 0 }; r.score += (i.answer && i.answer.score) || 0; r.max += i.maxScore; byTopic.set(String(i.topicId), r); }
    const sessions = s.listSessions(u, { subjectId: a.subjectId, kind: 'review', since: a.submittedAt });
    const sections = new Set(); const materials = new Set();
    for (const x of sessions) { for (const v of x.visited.sections) sections.add(`${v.fileId}\u0000${String(v.section).toLowerCase()}`); for (const m of x.visited.materials) materials.add(m); }
    const rows = workspace.listTopics(u, a.subjectId).rows; const out = [];
    for (const [topicId, r] of byTopic) {
      if (!r.max || r.score / r.max >= mark) continue;
      const row = rows.find(x => String(x.id) === topicId) || {};
      let missingSections = [];
      if (row.fileId && analysisOf) {
        try { const analysis = analysisOf(u, row.fileId); if (analysis && analysis.status === 'ready') missingSections = templates.sectionsOf(templates.topicOf(row, rows), analysis).map(x => x.title).filter(title => !sections.has(`${row.fileId}\u0000${String(title).toLowerCase()}`)); } catch { /* an unreadable file adds no requirement */ }
      }
      const notes = a.journeyId ? s.listMaterials(u, { journeyId: a.journeyId, topicId, kind: 'targeted_note' }) : [];
      out.push({ topicId, title: row.title || '', percent: Math.round((r.score / r.max) * 1000) / 10, missingSections, missingNotes: notes.filter(n => !materials.has(n.id)).map(n => ({ id: n.id, title: n.title })) });
    }
    return { failed: true, passMarkPercent: Math.round(mark * 1000) / 10, topics: out, ready: out.every(x => !x.missingSections.length && !x.missingNotes.length) };
  }
  on('assessment:retakeStatus', ['assessmentId'], (u, a) => retakeStatus(u, a.assessmentId));

  /* A real final needs the final-learning stage first (D9): a review session ended after the pre-test. */
  function gateFinalLearning(u, journeyId, test) {
    if (test) return;
    const s = store(); const journey = s.getJourney(u, { journeyId });
    const diag = s.listAssessments(u, { subjectId: journey.subjectId, journeyId, kind: 'diagnostic' }).filter(x => ['submitted', 'graded'].includes(x.status));
    if (!diag.length) return; // no pre-test: nothing to review against
    const since = diag[diag.length - 1].submittedAt;
    const done = s.listSessions(u, { subjectId: journey.subjectId, kind: 'review', since }).filter(x => x.endedAt && x.journeyId === journeyId);
    if (!done.length) fail('Final learning first: look at your evaluation, then finish a Review study session. After that the final exam opens.');
  }
  /* The retention check is for 7+ days after the final (spec §4.1, §5.1). */
  function retentionStatus(u, journeyId) {
    const s = store(); const journey = s.getJourney(u, { journeyId });
    const finals = s.listAssessments(u, { subjectId: journey.subjectId, journeyId, kind: 'final' }).filter(x => ['submitted', 'graded'].includes(x.status) && !x.config.test);
    const last = finals[finals.length - 1];
    if (!last) return { eligible: false, eligibleOn: null, reason: 'Take a final exam first.' };
    const eligibleOn = new Date(Date.parse(last.submittedAt) + 7 * 86400000).toISOString();
    return { eligible: now() >= Date.parse(eligibleOn), eligibleOn, reason: now() >= Date.parse(eligibleOn) ? '' : `A retention check opens 7 days after the final (${eligibleOn.slice(0, 10)}).` };
  }
  function gateRetention(u, journeyId, test) {
    if (test) return;
    const st = retentionStatus(u, journeyId);
    if (!st.eligible) fail(st.reason);
  }
  on('retention:status', ['journeyId'], (u, a) => retentionStatus(u, a.journeyId));

  /* Final learning (D9, spec §5.6): the cycle's evidence, computed. Viewing it moves the journey to the final-learning stage. */
  on('journey:evaluation', ['journeyId', 'peek'], (u, a) => {
    const s = store(); const journey = s.getJourney(u, { journeyId: a.journeyId });
    const levels = topicLevels(u, journey);
    const rows = s.journeyEvidence(u, { journeyId: journey.id });
    const sessions = s.listSessions(u, { subjectId: journey.subjectId }).filter(x => x.journeyId === journey.id && x.endedAt);
    const minutes = sessions.reduce((t, x) => t + Math.max(0, Math.round((Date.parse(x.endedAt) - Date.parse(x.startedAt)) / 60000)), 0);
    const notes = s.listMaterials(u, { journeyId: journey.id });
    const answers = rows.filter(r => r.score !== null).map(r => ({ topicId: String(r.topicId), category: r.mistakeCategory || (r.dontKnow ? 'not_known' : r.score < r.max ? 'incorrect' : null), pending: false }));
    const weak = insight.rankWeakTopics({ topics: levels.map((l, position) => ({ id: String(l.topicId), position, level: l.level })), answers })
      .map(w => ({ topicId: w.topicId, title: (levels.find(l => String(l.topicId) === String(w.topicId)) || {}).title || '', level: w.level, score: w.score }));
    // Looking at the evaluation is the final-learning step; `peek` reads it for the always-visible Cycle status card without that.
    if (a.peek !== true && ['diagnostic', 'main_learning'].includes(journey.stage)) s.updateJourney(u, { journeyId: journey.id, stage: 'final_learning' });
    const byKind = {}; for (const r of rows) byKind[r.kind] = (byKind[r.kind] || 0) + 1;
    return { journeyId: journey.id, cycle: journey.cycle, topics: levels, weak, evidenceByKind: byKind, studySessions: sessions.length, studyMinutes: minutes, notes: notes.length,
      below: levels.filter(l => ['not_assessed', 'emerging', 'developing'].includes(l.level)).map(l => l.topicId), ready: sessions.some(x => x.kind === 'review') };
  });

  /* Journey history (spec §3.7, D11): every assessment with its date, kind, score and the levels right after it; abandoned ones are
     shown but excluded; earlier cycles sit beside the current one. */
  on('learning:history', ['subjectId'], (u, a) => {
    const s = store(); const titles = topicTitles(u, a.subjectId);
    return s.listJourneys(u, { subjectId: a.subjectId }).map(journey => {
      const list = s.listAssessments(u, { subjectId: a.subjectId, journeyId: journey.id }).filter(x => x.status !== 'draft');
      const rows = s.journeyEvidence(u, { journeyId: journey.id });
      const kept = new Set(); const assessments = [];
      for (const x of list) {
        const excluded = x.status === 'abandoned' || !['submitted', 'graded'].includes(x.status);
        const round = (x.config && x.config.round) || null; // a round is played many times a day, so it carries no picture of the levels
        let score = null; let max = null; let levels = null;
        if (!excluded) {
          const full = s.getAssessment(u, { assessmentId: x.id }); const t = totals(full); score = t.score; max = t.max;
          kept.add(x.id);
          const upto = round ? null : rows.filter(r => kept.has(r.assessmentId));
          if (upto) levels = journey.topicIds.map(topicId => ({ topicId, title: titles.get(String(topicId)) || '', level: mastery.topicLevel({ items: evidenceItems(upto, topicId), now: now() }).level }));
        }
        assessments.push({ id: x.id, kind: x.kind, attempt: x.attempt, title: x.title, status: x.status, submittedAt: x.submittedAt, startedAt: x.startedAt, score, max, percent: max ? Math.round((score / max) * 1000) / 10 : null, excluded, round, levels });
      }
      return { id: journey.id, title: journey.title, cycle: journey.cycle, stage: journey.stage, status: journey.status, parentId: journey.parentId, assessments };
    });
  });

  // ───────── assessments
  on('assessment:create', ['subjectId', 'journeyId', 'kind', 'title', 'config', 'retakeOf'], (u, a) => {
    const picked = select(u, a);
    const { kind, c, topics, seed, requested, available, chosen } = picked;
    let config = { count: requested, types: c.types, dimensions: c.dimensions, topicIds: topics, seed };
    if (kind === 'final') {
      if (a.journeyId != null && a.retakeOf == null) gateFinalLearning(u, a.journeyId, c.test === true);
      if (a.retakeOf != null) {
        const previous = store().getAssessment(u, { assessmentId: a.retakeOf });
        if (!['submitted', 'graded'].includes(previous.status) || previous.kind !== 'final') fail('Assessment not found.');
        const result = exam.examResult(previous, totals(previous).score, totals(previous).max);
        if (result.passed !== false) fail('A retake is only for a final exam that was not passed.');
        const gate = retakeStatus(u, a.retakeOf);
        if (!gate.ready) {
          const todo = gate.topics.filter(x => x.missingSections.length || x.missingNotes.length).map(x => `${x.title || 'a topic'} (${x.missingSections.length} section${x.missingSections.length === 1 ? '' : 's'}, ${x.missingNotes.length} note${x.missingNotes.length === 1 ? '' : 's'} left)`);
          fail(`Review first: open every section and every targeted note of the topics below the pass mark in a review session. Still to do: ${todo.join('; ')}.`);
        }
      }
      config = { ...config, ...exam.examConfigFor(chosen, examOptions(c)) };
    }
    const created = store().createAssessment(u, {
      subjectId: a.subjectId, journeyId: a.journeyId, kind, title: a.title, config, retakeOf: a.retakeOf, questionIds: chosen.map(q => q.id),
    });
    if (kind === 'retention' && a.journeyId != null) { try { store().updateJourney(u, { journeyId: a.journeyId, stage: 'retention' }); } catch { /* informational */ } }
    return { assessment: present(created), requested, available };
  });
  /* What a final would be, before it is created: how many questions are free, its time limit and pass mark. */
  on('exam:preview', ['subjectId', 'journeyId', 'config', 'retakeOf'], (u, a) => {
    const { c, requested, available, chosen } = select(u, { ...a, kind: 'final' });
    const test = c.test === true;
    const out = { requested, available, count: chosen.length, test, min: exam.DEFAULT_EXAM_CONFIG.items.min, max: exam.DEFAULT_EXAM_CONFIG.items.max };
    try {
      Object.assign(out, exam.examConfigFor(chosen, examOptions(c)), { ok: true });
      if (a.journeyId != null && a.retakeOf == null) gateFinalLearning(u, a.journeyId, test);
    } catch (error) { out.ok = false; out.problem = error.message; }
    return out;
  });
  on('assessment:start', ['assessmentId'], (u, a) => present(store().startAssessment(u, a)));
  on('assessment:list', ['subjectId', 'journeyId', 'kind', 'status'], (u, a) => store().listAssessments(u, a));
  on('assessment:get', ['assessmentId'], (u, a) => present(enforceDeadline(u, store().getAssessment(u, a))));
  on('assessment:saveAnswer', ['itemId', 'response'], (u, a) => {
    const owner = store().assessmentOfItem(u, { itemId: a.itemId });
    if (owner.status === 'in_progress' && enforceDeadline(u, owner) !== owner) fail('Time is up. Your saved answers were submitted.');
    return { savedAt: store().saveAnswer(u, a).savedAt };
  });
  /* The journey moves on when a pre-test or a final is submitted (spec §2.2). Never backwards. */
  const ORDER = ['material', 'pretest_setup', 'pretest', 'diagnostic', 'targeted_notes', 'main_learning', 'practice', 'mistake_analysis', 'supplementary', 'final_learning', 'final_exam', 'report', 'retention'];
  function moveTo(u, journeyId, target) {
    try {
      const journey = store().getJourney(u, { journeyId });
      if (ORDER.indexOf(journey.stage) < ORDER.indexOf(target)) store().updateJourney(u, { journeyId, stage: target });
    } catch { /* the stage is informational */ }
  }
  function advanceStage(u, assessment) {
    if (!assessment.journeyId) return;
    const target = assessment.kind === 'diagnostic' ? 'diagnostic' : assessment.kind === 'final' ? 'report' : assessment.kind === 'practice' ? 'practice' : null;
    if (target) moveTo(u, assessment.journeyId, target);
  }
  on('assessment:submit', ['assessmentId'], (u, a) => {
    const submitted = store().submitAssessment(u, a);
    if (submitted.status === 'graded') updateReviews(u, submitted);
    advanceStage(u, submitted);
    return submitted;
  });
  on('assessment:abandon', ['assessmentId'], (u, a) => present(store().abandonAssessment(u, a)));
  on('assessment:grade', ['itemId', 'verdicts', 'grader'], (u, a) => {
    const grader = a.grader == null ? 'self' : a.grader;
    if (!['self', 'manual'].includes(grader)) fail('Grader must be self or manual.');
    const graded = store().gradeOpenAnswer(u, { itemId: a.itemId, verdicts: a.verdicts, grader });
    const owner = store().assessmentOfItem(u, { itemId: a.itemId });
    if (owner.status === 'graded') updateReviews(u, store().getAssessment(u, { assessmentId: owner.id })); // the last written answer was graded
    return graded;
  });
  /* Practice feedback (spec §4.5): grade one saved answer now and reveal its key. Nothing is stored here, and the key of
     the other questions stays hidden. */
  on('assessment:check', ['assessmentId', 'itemId'], (u, a) => {
    const assessment = store().getAssessment(u, { assessmentId: a.assessmentId });
    if (assessment.kind !== 'practice' || assessment.status !== 'in_progress') fail('Feedback after each question is only available in a practice set that is in progress.');
    const item = assessment.items.find(i => String(i.id) === String(a.itemId));
    if (!item) fail('Item not found.');
    const response = (item.answer && item.answer.response) || {};
    const g = model.grade(item.snapshot, { ...response, questionId: item.snapshot.id });
    const p = item.snapshot.payload || {};
    const attempt = (item.answer && item.answer.attempt) || 1;
    if (attempt === 2 && g.status === 'graded') g.score = Math.round(g.score * 50) / 100; // a second try counts half
    const retryable = attempt === 1 && g.status === 'graded' && g.score < g.max && ['choice', 'truefalse', 'matching'].includes(item.snapshot.type) && !(response && response.dontKnow);
    return {
      itemId: item.id, score: g.score, max: g.max, status: g.status, category: g.category || null, attempt, retryable,
      explanation: item.snapshot.explanation || '', source: item.snapshot.source || [],
      key: item.snapshot.type === 'choice' ? { correct: p.correct } : item.snapshot.type === 'truefalse' ? { correct: p.correct }
        : item.snapshot.type === 'matching' ? { pairs: p.pairs } : { modelAnswer: p.modelAnswer || '', rubric: p.rubric || [] },
    };
  });
  on('assessment:retry', ['assessmentId', 'itemId'], (u, a) => {
    const owner = store().assessmentOfItem(u, { itemId: a.itemId });
    if (String(owner.id) !== String(a.assessmentId)) fail('Item not found.');
    const item = store().getAssessment(u, { assessmentId: owner.id }).items.find(i => i.id === a.itemId);
    if (!['choice', 'truefalse', 'matching'].includes(item.snapshot.type)) fail('A second try is only for choice, true/false and matching questions.');
    const answer = item.answer;
    if (!answer || model.grade(item.snapshot, { ...answer.response, questionId: item.snapshot.id }).score >= item.maxScore) fail('A second try is only for a wrong answer.');
    return { attempt: store().setAnswerAttempt(u, { itemId: a.itemId }).attempt };
  });
  on('assessment:results', ['assessmentId'], (u, a) => {
    const assessment = store().getAssessment(u, a);
    if (!['submitted', 'graded'].includes(assessment.status)) fail('Submit the assessment to see results.');
    const t = totals(assessment);
    const out = { ...assessment, totals: t };
    if (assessment.kind === 'final') out.exam = { ...exam.examResult(assessment, t.score, t.max), provisional: t.pending > 0 };
    return out;
  });

  // ───────── exam attempts, side by side (spec §4.9 comparison)
  on('exam:attempts', ['subjectId', 'journeyId'], (u, a) => {
    const s = store(); const titles = topicTitles(u, a.subjectId);
    return s.listAssessments(u, { subjectId: a.subjectId, journeyId: a.journeyId, kind: 'final' })
      .filter(x => ['submitted', 'graded'].includes(x.status))
      .map(x => {
        const full = s.getAssessment(u, { assessmentId: x.id }); const t = totals(full);
        const byTopic = new Map();
        for (const i of full.items) {
          const row = byTopic.get(String(i.topicId)) || { score: 0, max: 0 };
          row.score += (i.answer && i.answer.score) || 0; row.max += i.maxScore; byTopic.set(String(i.topicId), row);
        }
        return {
          id: x.id, attempt: x.attempt, retakeOf: x.retakeOf, status: x.status, submittedAt: x.submittedAt,
          result: { ...exam.examResult(full, t.score, t.max), provisional: t.pending > 0 },
          topics: [...byTopic].map(([topicId, r]) => ({ topicId, title: titles.get(topicId) || '', percent: r.max ? Math.round((r.score / r.max) * 1000) / 10 : null })),
        };
      });
  });

  // ───────── AI helpers (optional, ADR-007): questions drafted from the student's own file, and provisional grades of written answers
  const needCoach = () => coach || fail('AI is not available in this build.');
  const sectionsFor = (u, subjectId, topicId) => {
    const { rows } = workspace.listTopics(u, subjectId); const row = rows.find(r => String(r.id) === String(topicId));
    if (!row || !row.fileId || !analysisOf) return { row, sections: [] };
    try { const analysis = analysisOf(u, row.fileId); const ready = analysis && analysis.status === 'ready'; return { row, sections: ready ? templates.sectionsOf(templates.topicOf(row, rows), analysis) : [], file: ready ? analysis : null, topic: templates.topicOf(row, rows) }; } catch { return { row, sections: [] }; }
  };
  const asking = new Map(); // several parts of a page ask at the same time: one look answers them all
  on('ai:status', [], async u => {
    if (!coach) return { available: false, reason: 'AI is not available in this build.' };
    if (!asking.has(u)) asking.set(u, Promise.resolve(coach.status(u)).finally(() => asking.delete(u)));
    return asking.get(u);
  });
  const fruitless = new Map(); // topic and skills → sentences that gave the writer no question since the app started: the next request takes others
  const writing = new Map(); // account → what stops the writer
  on('questions:stop', [], u => { const now = writing.get(u); if (now) now.abort(); return { stopped: Boolean(now) }; });
  on('questions:generate', ['subjectId', 'topicId', 'types', 'dimensions', 'count'], async (u, a) => {
    needCoach(); store().listQuestions(u, { subjectId: a.subjectId }); // ownership
    const { row, sections: fileSections, file, topic } = sectionsFor(u, a.subjectId, a.topicId);
    if (!row) fail('Topic not found.');
    // Besides the file's sections and key points, the writer reads the student's own notes on the topic (owner, 2026-11-27).
    const notes = noteSections(u, a.subjectId, row.id); const sections = [...(fileSections || []), ...notes];
    const texts = file && Array.isArray(file.text) && file.text.length ? [...templates.sectionsOf(topic, { sections: file.text }), ...notes] : null; // every sentence, not only the key points
    const types = (Array.isArray(a.types) && a.types.length ? a.types : ['choice', 'truefalse']).filter(x => ['choice', 'truefalse', 'explain'].includes(x));
    const dimensions = (Array.isArray(a.dimensions) && a.dimensions.length ? a.dimensions : ['recognition', 'recall']).filter(x => model.DIMENSIONS.includes(x));
    const count = Math.min(25, Math.max(1, Number.isInteger(a.count) ? a.count : 5));
    // Facts already behind a question on this topic are skipped, so pressing Generate again finds new ones (owner, 2026-11-27).
    // The ones question-maker.js wrote do not count: they cover every fact, and the writer asks about them in its own way.
    // An application question tells a case and does not use up its fact; its case only must not come again.
    const written = store().listQuestions(u, { subjectId: a.subjectId }).filter(q => String(q.topicId) === String(row.id) && q.status !== 'retired' && !String(q.id).startsWith('mk-')); const quotes = q => (q.source || []).map(x => x && x.quote).filter(Boolean);
    const key = `${u} ${row.id} ${dimensions}`; const exclude = [...written.filter(q => q.dimension !== 'application').flatMap(quotes), ...(fruitless.get(key) || [])]; const before = written.filter(q => q.dimension === 'application').map(q => ({ prompt: q.prompt, quotes: quotes(q) }));
    const stop = new AbortController(); writing.set(u, stop); let out;
    try { out = await coach.generateQuestions(u, { subjectId: a.subjectId, topic: { id: row.id, title: row.title }, fileId: row.fileId, file, sections, texts, types, dimensions, count, exclude, before, signal: stop.signal }); }
    finally { if (writing.get(u) === stop) writing.delete(u); }
    if (out.tried && out.tried.length) fruitless.set(key, [...(fruitless.get(key) || []), ...out.tried].slice(-200));
    const saved = out.questions.map(q => store().saveQuestion(u, { question: q })); // saved as 'unreviewed': practice only until a person approves (D3)
    return { saved, rejected: out.rejected, requested: count, exhausted: Boolean(out.exhausted), provenance: out.provenance };
  });
  /* Notes as excerpts: targeted notes (minus the "You answered" lines, which may hold a wrong answer) and side notes, as Markdown text. */
  function noteSections(u, subjectId, topicId) {
    if (!dataDir) return [];
    let notes = []; try { notes = store().topicNotes(u, { subjectId, topicId }); } catch { return []; }
    return notes.map((m, i) => {
      const folder = m.journeyId ? path.join(dataDir, 'learning-files', String(u), 'journeys', String(m.journeyId)) : path.join(dataDir, 'learning-files', String(u), 'side-notes', String(m.subjectId));
      let text = ''; try { text = fs.readFileSync(path.join(folder, m.bodyFile), 'utf8'); } catch { text = ''; }
      text = text.split(/\r?\n/).filter(line => !/^\s*[-*>]?\s*(\*\*)?you answered/i.test(line)).join(' ').replace(/[#*_`>]+/g, ' ').replace(/\s+/g, ' ').trim();
      return text.length >= 40 ? { number: `N${i + 1}`, title: m.kind === 'targeted_note' ? 'Your targeted note' : 'Your study note', description: text.slice(0, 600), keyPoints: [] } : null;
    }).filter(Boolean);
  }
  on('questions:review', ['questionId', 'review'], (u, a) => store().setReview(u, a));
  const answerText = r => String((r && r.text) || '').trim();
  on('assessment:aiGrade', ['itemId'], async (u, a) => {
    needCoach();
    const owner = store().assessmentOfItem(u, { itemId: a.itemId });
    const item = store().getAssessment(u, { assessmentId: owner.id }).items.find(i => i.id === a.itemId);
    const q = item.snapshot;
    const justification = q.type === 'truefalse' ? String((item.answer && item.answer.response && item.answer.response.justification) || '').trim() : '';
    const text = q.type === 'truefalse' ? justification : answerText(item.answer && item.answer.response);
    const { sections } = sectionsFor(u, owner.subjectId, item.topicId);
    const out = await coach.gradeOpenAnswer(u, { question: q, answerText: text, sections });
    const graded = store().setAiGrade(u, { itemId: a.itemId, verdicts: out.verdicts, confidence: out.confidence, provenance: out.provenance });
    const after = store().assessmentOfItem(u, { itemId: a.itemId });
    if (after.status === 'graded') updateReviews(u, store().getAssessment(u, { assessmentId: after.id }));
    return { answer: graded, reasons: Object.fromEntries(out.verdicts.map(v => [v.id, v.reason])) };
  });
  on('assessment:acceptGrade', ['itemId'], (u, a) => store().acceptAiGrade(u, a));

  // ───────── scheduled learning: an ordinary calendar event plus a link (ADR-008, spec §7)
  const KIND_TITLE = { session: 'Study session', practice: 'Practice', retention: 'Retention check', final: 'Final exam' };
  on('schedule:create', ['journeyId', 'kind', 'startsAt', 'endsAt', 'topicIds'], (u, a) => {
    const journey = store().getJourney(u, { journeyId: a.journeyId });
    const subject = workspace.getSubject(u, journey.subjectId);
    if (!KIND_TITLE[a.kind]) fail('Kind must be one of: session, practice, retention, final.');
    return store().createSchedule(u, { journeyId: journey.id, kind: a.kind, topicIds: a.topicIds, makeEvent: () => workspace.createEvent(u, `${KIND_TITLE[a.kind]}: ${subject.name}`.slice(0, 180), a.startsAt, a.endsAt, null, null, 'light-blue', 'Event', '', 'Scheduled from Learning.') });
  });
  on('schedule:update', ['scheduleId', 'kind', 'startsAt', 'endsAt'], (u, a) => {
    if (!KIND_TITLE[a.kind]) fail('Kind must be one of: session, practice, retention, final.');
    const row = store().getSchedule(u, a);
    const subject = workspace.getSubject(u, store().getJourney(u, { journeyId: row.journeyId }).subjectId);
    return store().updateSchedule(u, { scheduleId: row.id, kind: a.kind, updateEvent: eventId => workspace.updateEvent(u, eventId, { title: `${KIND_TITLE[a.kind]}: ${subject.name}`.slice(0, 180), startsAt: a.startsAt, endsAt: a.endsAt }) });
  });
  on('schedule:list', ['subjectId'], (u, a) => store().listSchedule(u, a));
  /* Cancelling deletes the calendar event; the link goes with it (cascade) and nothing else is touched. */
  on('schedule:cancel', ['scheduleId'], (u, a) => { const row = store().getSchedule(u, a); workspace.deleteEvent(u, row.eventId); return { id: row.id, cancelled: true }; });

  // ───────── review queue (Leitner): practice results move questions between boxes; mistakes anywhere enter box 1
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const reviews = createReviews({ store, today }); // review-queue.js
  function updateReviews(u, assessment) {
    const s = store();
    for (const item of assessment.items) {
      const ans = item.answer; if (!item.questionId || !ans || ans.gradeStatus !== 'final' || ans.score == null) continue;
      const correct = ans.score >= item.maxScore;
      if (assessment.kind !== 'practice' && correct) continue; // only practice promotes; a mistake anywhere is queued
      try {
        const before = s.getReview(u, { questionId: item.questionId });
        const next = insight.nextReview(before ? before.box : 1, correct, today());
        s.recordReview(u, { questionId: item.questionId, box: next.box, dueOn: next.dueOn, lastResult: correct ? 'correct' : 'wrong' });
      } catch { /* a deleted question has no review row */ }
    }
  }
  on('review:due', ['subjectId'], (u, a) => { const own = new Set(reviews.dueOf(u, a.subjectId).all); const items = store().dueReviews(u, { subjectId: a.subjectId, today: today() }).filter(r => own.has(r.questionId)); return { count: items.length, items }; });

  // ───────── analysis of a submitted assessment: mistake categories, weak topics (spec §5.2, §5.3)
  const answerLine = (q, r) => {
    const p = q.payload || {}; r = r || {};
    if (q.type === 'choice') return (r.choice || []).map(id => (p.options.find(o => o.id === id) || {}).text).filter(Boolean).join(', ');
    if (q.type === 'truefalse') return typeof r.value === 'boolean' ? (r.value ? 'True' : 'False') : '';
    if (q.type === 'matching') return (r.pairs || []).map(([l, x]) => `${(p.left.find(i => i.id === l) || {}).text} → ${(p.right.find(i => i.id === x) || {}).text}`).join('; ');
    return (r.text || '').trim();
  };
  const promptLine = q => (q.type === 'truefalse' && q.payload && q.payload.statement ? q.payload.statement : betterPrompt(q) || q.prompt); // "True or false?" and "Explain Overview" alone say nothing
  const correctLine = q => {
    const p = q.payload || {};
    if (q.type === 'choice') return (p.correct || []).map(id => (p.options.find(o => o.id === id) || {}).text).join(', ');
    if (q.type === 'truefalse') return p.correct ? 'True' : 'False';
    if (q.type === 'matching') return (p.pairs || []).map(([l, x]) => `${(p.left.find(i => i.id === l) || {}).text} → ${(p.right.find(i => i.id === x) || {}).text}`).join('; ');
    return p.modelAnswer || (p.rubric || []).map(c => String(c.criterion || '').trim()).filter(Boolean).join(' ') || q.explanation || ''; // a written answer: what belongs in it
  };
  function analyze(u, assessment) {
    const entries = assessment.items.map(i => {
      const ans = i.answer || {};
      const response = { ...(ans.response || {}), confidence: ans.confidence || (ans.response || {}).confidence, dontKnow: ans.dontKnow || (ans.response || {}).dontKnow };
      return { item: i, a: { question: i.snapshot, response, result: { score: ans.score == null ? 0 : ans.score, max: i.maxScore, status: ans.gradeStatus === 'pending' ? 'pending' : 'graded', category: ans.mistakeCategory || undefined }, topicId: i.topicId } };
    });
    const answers = entries.map(e => e.a); const siblings = answers.map(a => a.question);
    const items = entries.map(({ item, a }) => ({
      itemId: item.id, questionId: item.questionId, topicId: item.topicId, prompt: item.snapshot.prompt, type: item.snapshot.type, dimension: item.dimension,
      category: insight.categorize(a, { kind: assessment.kind, answers, siblings }), score: a.result.score, max: a.result.max, pending: a.result.status === 'pending',
    }));
    const levels = assessment.journeyId ? new Map(topicLevels(u, store().getJourney(u, { journeyId: assessment.journeyId })).map(t => [String(t.topicId), t])) : new Map();
    const titles = topicTitles(u, assessment.subjectId);
    const topicIds = [...new Set(items.map(i => String(i.topicId)))];
    const weak = insight.rankWeakTopics({ topics: topicIds.map((id, position) => ({ id, position, level: (levels.get(id) || {}).level })), answers: items.map(i => ({ topicId: String(i.topicId), category: i.category, pending: i.pending })) })
      .map(w => ({ topicId: w.topicId, title: titles.get(String(w.topicId)) || '', score: w.score, items: w.items, misconceptions: w.misconceptions, wrong: w.wrong, notKnown: w.notKnown, level: w.level, reasons: w.reasons }));
    const byCategory = {};
    for (const i of items) if (i.category && i.category !== 'guess') byCategory[i.category] = (byCategory[i.category] || 0) + 1;
    return {
      assessmentId: assessment.id, kind: assessment.kind, items: items.map(i => ({ ...i, label: insight.CATEGORY_LABELS[i.category] || '', topicTitle: titles.get(String(i.topicId)) || '' })),
      byCategory, labels: insight.CATEGORY_LABELS, weak,
      topics: topicIds.map(id => ({ topicId: id, title: titles.get(id) || '', level: (levels.get(id) || {}).level || 'not_assessed', items: items.filter(i => String(i.topicId) === id).length, mistakes: items.filter(i => String(i.topicId) === id && i.category && i.category !== 'guess').length })),
    };
  }
  const finished = (u, assessmentId) => {
    const assessment = store().getAssessment(u, { assessmentId });
    if (!['submitted', 'graded'].includes(assessment.status)) fail('Submit the assessment to see its analysis.');
    return assessment;
  };
  on('assessment:analysis', ['assessmentId'], (u, a) => analyze(u, finished(u, a.assessmentId)));

  // ───────── targeted notes (spec §5.3, deterministic, no AI): one Markdown file per weak topic
  const folderFor = (u, journeyId) => path.join(dataDir, 'learning-files', String(u), 'journeys', String(journeyId));
  on('notes:targeted', ['journeyId', 'assessmentId', 'topicIds', 'useAi'], async (u, a) => {
    if (!dataDir) fail('Notes cannot be saved here.');
    const s = store(); const journey = s.getJourney(u, { journeyId: a.journeyId });
    let assessment;
    if (a.assessmentId) assessment = finished(u, a.assessmentId);
    else {
      const list = s.listAssessments(u, { subjectId: journey.subjectId, journeyId: journey.id }).filter(x => ['submitted', 'graded'].includes(x.status));
      if (!list.length) fail('Take a pre-test first; the notes are built from your mistakes.');
      assessment = s.getAssessment(u, { assessmentId: list[list.length - 1].id });
    }
    const analysis = analyze(u, assessment);
    moveTo(u, journey.id, 'targeted_notes');
    const wanted = Array.isArray(a.topicIds) && a.topicIds.length ? new Set(a.topicIds.map(String)) : null;
    const weak = analysis.weak.filter(w => !wanted || wanted.has(String(w.topicId)));
    if (!weak.length) fail('No weak topics: nothing to write notes about.');
    fs.mkdirSync(folderFor(u, journey.id), { recursive: true, mode: 0o700 });
    const made = [];
    for (const w of weak) {
      const missed = assessment.items.filter(i => String(i.topicId) === String(w.topicId)).map(i => ({ i, row: analysis.items.find(x => x.itemId === i.id) }))
        .filter(({ row }) => row.category && row.category !== 'guess').map(({ i, row }) => ({
          prompt: promptLine(i.snapshot), answer: answerLine(i.snapshot, i.answer && i.answer.response), correctAnswer: correctLine(i.snapshot), category: row.category,
          explanation: i.snapshot.explanation, source: (i.snapshot.source || []).filter(x => x && x.quote),
        }));
      const { sections } = sectionsFor(u, journey.subjectId, w.topicId);
      let markdown = insight.targetedNote({ topic: { title: w.title || 'Topic' }, analysisSection: insight.coverOf(sections, missed), missed });
      if (a.useAi === true && coach) { // optional, labelled, from the file's excerpts only; the note works without it
        try {
          const explained = await coach.explainMistakes(u, { topicTitle: w.title || 'Topic', missed: missed.map(m => m.prompt), sections });
          if (explained) markdown += `\n## Explanation (AI · ${insight.escapeMarkdown(explained.provenance.model)})\n\n${insight.escapeMarkdown(explained.text)}\n`;
        } catch { /* AI off or failed: the deterministic note stands */ }
      }
      const bodyFile = `${randomUUID()}.md`; const file = path.join(folderFor(u, journey.id), bodyFile);
      writeFileAtomic(file, markdown, { mode: 0o600 });
      try {
        const material = s.addMaterial(u, { subjectId: journey.subjectId, journeyId: journey.id, topicId: w.topicId, kind: 'targeted_note', title: `Targeted note: ${w.title || 'Topic'}`.slice(0, 180), bodyFile, origin: 'manual' });
        made.push({ ...material, text: markdown });
      } catch (error) { try { fs.unlinkSync(file); } catch { /* nothing to remove */ } throw error; }
    }
    return made;
  });
  on('notes:list', ['journeyId', 'kind'], (u, a) => {
    const s = store(); const journey = s.getJourney(u, { journeyId: a.journeyId });
    return s.listMaterials(u, { journeyId: journey.id, kind: a.kind }).map(m => {
      let text = '';
      try { text = fs.readFileSync(path.join(folderFor(u, journey.id), m.bodyFile), 'utf8'); } catch { /* missing file reads as empty */ }
      return { ...m, text };
    });
  });

  // ───────── mastery (one cycle only, D11)
  const evidenceItems = (rows, topicId, onlyKinds) => rows
    .filter(r => String(r.topicId) === String(topicId) && (!onlyKinds || onlyKinds.includes(r.kind)))
    .map(r => ({ dimension: r.dimension, kind: r.kind, score: r.score, max: r.max, gradeStatus: r.gradeStatus, grader: r.grader,
      confidence: r.confidence || undefined, aiConfidence: r.aiConfidence, answeredAt: r.answeredAt, abandoned: r.assessmentStatus === 'abandoned' }))
    .filter(r => r.score !== null && r.score !== undefined);
  const latestFinalOnly = rows => {
    const latest = rows.filter(r => r.kind === 'final').reduce((m, r) => Math.max(m, r.attempt || 1), 0);
    return rows.filter(r => !(r.kind === 'final' && (r.attempt || 1) !== latest));
  };
  function topicLevels(u, journey) { // (hoisted: also used when choosing practice questions)
    const rows = latestFinalOnly(store().journeyEvidence(u, { journeyId: journey.id }));
    const titles = topicTitles(u, journey.subjectId);
    return journey.topicIds.map(topicId => {
      const result = mastery.topicLevel({ items: evidenceItems(rows, topicId), now: now() });
      return { topicId, title: titles.get(String(topicId)) || '', level: result.level, items: result.items, dimensions: result.dimensions, finalScore: result.finalScore };
    });
  }
  const lessons = dataDir && textOf ? registerLessons({ on, workspace, textOf, coach, dataDir, now }) : null;
  if (dataDir) registerLab({ on, dataDir, now });
  if (dataDir) registerHands({ on, dataDir, now });
  /* A subject's page is open: what its next step needs is worked out in the quiet moment after, so that a lesson or a round opens at
     once. In two steps, so that nothing else has to wait long. Off (0) unless the app asks for it. */
  let soon = null; const later = (work, ms) => { clearTimeout(soon); soon = setTimeout(() => { try { work(); } catch { /* it is told when the student opens it */ } }, ms); if (soon.unref) soon.unref(); };
  const ahead = warm ? (u, { subjectId, next }) => { if (next && next.topicId) later(() => { if (lessons) lessons.ahead(u, subjectId, next.topicId); later(() => supply.ahead(u, subjectId, next.topicId), warm / 4); }, warm); } : null;
  registerRounds({ ahead, on, store, workspace, sectionsFor, supply, lessons, coach, topicLevels, reviews, updateReviews, moveTo, present, now, lines: { prompt: promptLine, answer: answerLine, correct: correctLine } });
  on('mastery:journey', ['journeyId'], (u, a) => {
    const journey = store().getJourney(u, a);
    return { journeyId: journey.id, cycle: journey.cycle, topics: topicLevels(u, journey) };
  });
  /* ADR-006 / D2: "n of m topics Proficient or better" from evidence, and study time from the sessions' focus entries. Never an average. */
  on('learning:summary', ['subjectId'], (u, a) => {
    const s = store(); const journeys = s.listJourneys(u, { subjectId: a.subjectId }).filter(j => j.status !== 'archived');
    const levels = journeys.length ? topicLevels(u, journeys[journeys.length - 1]) : [];
    return {
      hasEvidence: levels.some(l => l.items > 0), total: levels.length, proficientPlus: levels.filter(l => ['proficient', 'mastered'].includes(l.level)).length,
      assessed: levels.filter(l => l.level !== 'not_assessed').length, studySeconds: s.studySeconds(u, { subjectId: a.subjectId }),
    };
  });
  /* Home "Learn" card (LS-027): for each given subject with a journey: its stage, the reviews due and the next scheduled session. */
  on('learning:home', ['subjectIds'], (u, a) => {
    if (!Array.isArray(a.subjectIds)) fail('subjectIds must be a list.');
    const s = store(); const rows = [];
    for (const subjectId of a.subjectIds.slice(0, 12)) {
      let journeys; try { journeys = s.listJourneys(u, { subjectId }).filter(j => j.status !== 'archived'); } catch { continue; }
      if (!journeys.length) continue;
      const journey = journeys[journeys.length - 1];
      const next = s.listSchedule(u, { subjectId }).find(x => Date.parse(x.startsAt) >= now() - 3600e3) || null;
      rows.push({ subjectId, journeyId: journey.id, stage: journey.stage, cycle: journey.cycle, due: reviews.dueOf(u, subjectId).all.length, next: next ? { kind: next.kind, startsAt: next.startsAt } : null });
    }
    return rows;
  });
  on('mastery:subject', ['subjectId'], (u, a) => {
    const journeys = store().listJourneys(u, a).filter(j => j.status !== 'archived');
    if (!journeys.length) return [];
    const journey = journeys[journeys.length - 1];
    return topicLevels(u, journey).map(t => ({ ...t, journeyId: journey.id, cycle: journey.cycle }));
  });
  /* The questions still missed in the running cycle, per topic: the newest graded answer to each question decides, so a
     question answered right in a later practice leaves the list. Only submitted assessments are read (answer keys of an open
     one stay hidden). Counts and questions only; levels come from mastery:subject. */
  on('learning:mistakes', ['subjectId'], (u, a) => {
    const s = store(); const journeys = s.listJourneys(u, { subjectId: a.subjectId }).filter(j => j.status !== 'archived');
    const journey = journeys[journeys.length - 1]; if (!journey) return { journeyId: null, topics: [] };
    const latest = new Map(); // question → its newest graded answer
    for (const x of s.listAssessments(u, { subjectId: a.subjectId, journeyId: journey.id })) {
      if (!['submitted', 'graded'].includes(x.status)) continue;
      for (const item of s.getAssessment(u, { assessmentId: x.id }).items) {
        const ans = item.answer;
        if (ans && (ans.gradeStatus === 'pending' || ans.score == null)) continue;
        latest.set(String(item.questionId || item.id), { item, ans, kind: x.kind, at: x.submittedAt });
      }
    }
    const byTopic = new Map(journey.topicIds.map(id => [String(id), { topicId: id, answered: 0, correct: 0, missed: [] }]));
    for (const { item, ans, kind, at } of latest.values()) {
      const topic = byTopic.get(String(item.topicId)); if (!topic) continue;
      const q = item.snapshot; topic.answered += 1;
      if (ans && ans.score >= item.maxScore) { topic.correct += 1; continue; }
      topic.missed.push({
        questionId: item.questionId, type: q.type, prompt: promptLine(q), dimension: item.dimension,
        answer: ans && !ans.dontKnow ? answerLine(q, ans.response) : '', dontKnow: Boolean(ans && ans.dontKnow), correctAnswer: correctLine(q),
        explanation: q.explanation || '', source: (q.source || [])[0] || null, kind, at,
      });
    }
    return { journeyId: journey.id, topics: [...byTopic.values()] };
  });
  /* Pre-test vs final per topic and dimension (spec §3.7, §5.4 rule 6). `pre` = diagnostic answers only; `post` = the whole
     cycle with the latest final attempt. `provisional` while a counted open answer is not final. */
  on('mastery:report', ['journeyId'], (u, a) => {
    const journey = store().getJourney(u, a);
    const rows = latestFinalOnly(store().journeyEvidence(u, { journeyId: journey.id }));
    const titles = topicTitles(u, journey.subjectId);
    const at = now();
    const topics = journey.topicIds.map(topicId => {
      const pre = mastery.topicLevel({ items: evidenceItems(rows, topicId, ['diagnostic']), now: at });
      const post = mastery.topicLevel({ items: evidenceItems(rows, topicId), now: at });
      return {
        topicId, title: titles.get(String(topicId)) || '', pre: { level: pre.level, items: pre.items, dimensions: pre.dimensions }, post: { level: post.level, items: post.items, dimensions: post.dimensions },
        improvement: mastery.improvement({ items: evidenceItems(rows, topicId), now: at }).dimensions,
      };
    });
    return { journeyId: journey.id, cycle: journey.cycle, topics, provisional: rows.some(r => r.gradeStatus === 'provisional') };
  });
}

module.exports = { registerLearningIpc, studentAssessment };
