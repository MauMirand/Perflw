'use strict';
/* What a question bank still needs (ADR-021). A level is only as good as the questions behind it: without an understanding question a topic
   can never be Proficient (mastery-model.js), and the final exam starts at 50 approved questions (exam-model.js). This module counts what is
   there per topic and skill, says what is missing, and picks from a file's drafts the ones that close the gap.
   Pure logic: no DOM, no I/O. Loaded by the renderer (script tag → window.PerflwQuestionPlan), the main process and the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./benchmarks'));
  else root.PerflwQuestionPlan = factory(root.PerflwBenchmarks);
})(globalThis, function (BM) {
  /* Per topic. Two answers give a skill its score, so four questions of the two skills Proficient asks for can be asked twice without
     repeating one. */
  const WANT = Object.freeze({ recognition: 2, recall: 4, understanding: 4, application: 2 });
  const SKILLS = Object.freeze(Object.keys(WANT));
  const EXAM_MIN = 50;
  const MORE = 6; // per topic, when nothing is missing and the student asks for more
  const list = v => (Array.isArray(v) ? v : []);
  const inUse = q => q.status === 'active' && q.review === 'approved'; const waits = q => q.status === 'active' && q.review === 'unreviewed';

  /* topics = [{ id, title }], questions = rows of the bank. */
  function planOf({ topics, questions, examMin = EXAM_MIN }) {
    const rows = list(topics).map(t => {
      const own = list(questions).filter(q => String(q.topicId) === String(t.id) && q.status === 'active');
      const skills = SKILLS.map(name => {
        const mine = own.filter(q => q.dimension === name); const have = mine.filter(inUse).length; const waiting = mine.filter(waits).length; // written by AI, not yet checked
        return { name, have, waiting, want: WANT[name], missing: Math.max(0, WANT[name] - have - waiting) };
      });
      return { topicId: String(t.id), title: t.title || '', skills, have: own.filter(inUse).length, missing: skills.reduce((n, s) => n + s.missing, 0) };
    });
    const approved = list(questions).filter(inUse).length; const waiting = list(questions).filter(waits).length; const missing = rows.reduce((n, r) => n + r.missing, 0);
    const exam = { approved, waiting, min: examMin, missing: Math.max(0, examMin - approved - waiting) };
    return { topics: rows, exam, missing, toMake: Math.max(missing, exam.missing), skills: SKILLS.map(name => ({ name, missing: rows.reduce((n, r) => n + r.skills.find(s => s.name === name).missing, 0) })) };
  }

  /* Which drafts to keep. `drafts` = Map(topic id → questions, the best first). First what each skill of each topic lacks, then as many as
     the exam needs, the topics taking turns. `extra`: that many more per topic, whatever is missing. */
  function choose(plan, drafts, { extra = 0 } = {}) {
    const out = []; const taken = new Set(); const take = q => { taken.add(q); out.push(q); };
    for (const row of plan.topics) for (const s of row.skills) for (const q of list(drafts.get(row.topicId)).filter(x => x.dimension === s.name).slice(0, s.missing)) take(q);
    const lanes = plan.topics.map(row => list(drafts.get(row.topicId)).filter(q => !taken.has(q)));
    const goal = Math.max(plan.exam.missing, out.length) + extra * plan.topics.length;
    for (let i = 0; out.length < goal && lanes.some(l => l.length > i); i += 1) for (const lane of lanes) if (lane[i] && out.length < goal) take(lane[i]);
    return out;
  }

  /* What the file could not give, for the AI writer: [{ topicId, title, count, skills: [{ name, count }] }]. */
  const leftFor = plan => plan.topics.filter(r => r.missing).map(r => ({ topicId: r.topicId, title: r.title, count: r.missing, skills: r.skills.filter(s => s.missing).map(s => ({ name: s.name, count: s.missing })) }));

  /* One sentence about the whole bank, or about one topic. */
  const lacks = skills => skills.filter(s => s.missing).map(s => `${s.missing} ${s.name}`);
  function say(plan, topicId = null) {
    const row = topicId == null ? null : plan.topics.find(r => r.topicId === String(topicId)); const gaps = lacks(row ? row.skills : plan.skills); const n = row ? row.missing : plan.missing; const name = row ? row.title : '';
    if (row) return n ? `${name} still needs ${BM.and(gaps)} question${n === 1 ? '' : 's'}.` : `${name} has enough questions for every skill.`;
    if (!plan.exam.approved && !plan.exam.waiting) return 'No questions yet. Perflw can make them from your files.';
    if (n) return `Your topics still need ${BM.and(gaps)} question${n === 1 ? '' : 's'}.`;
    return plan.exam.missing ? `Every skill has enough questions. The final exam needs ${plan.exam.missing} more.` : 'Every skill has enough questions, and so has the final exam.';
  }

  return Object.freeze({ WANT, SKILLS, EXAM_MIN, MORE, planOf, choose, leftFor, say });
});
