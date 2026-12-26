'use strict';
/* Learning rounds (ADR-015): which questions a short round holds, what to play next on a subject's path, and the days in a row.
   Pure: no DOM, no database, no clock, no chance (the caller gives a seed and the day). Used by the main process
   (learning-round-ipc.js) and by the pages (script tag, window.PerflwLearningRounds).

   Kinds of round:
   - topic: a few questions of one topic: due ones first, then new ones, then missed ones, then the ones not seen for longest;
   - review: the questions that are due, of the whole subject;
   - missed: exactly the questions given;
   - mix: a few questions of every topic already begun, weak topics first;
   - sprint: quick questions for sixty seconds;
   - teach: explain it in your own words. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mastery-model'));
  else root.PerflwLearningRounds = factory(root.PerflwMasteryModel);
})(globalThis, function (mastery) {
  const KINDS = Object.freeze(['topic', 'review', 'missed', 'mix', 'sprint', 'teach']);
  const SIZE = Object.freeze({ topic: 6, review: 8, missed: 10, mix: 8, sprint: 30, teach: 2 });
  const SPRINT = Object.freeze({ seconds: 60, min: 8 });
  const LEVELS = Object.freeze(['not_assessed', 'emerging', 'developing', 'proficient', 'mastered']);
  const NEED = mastery ? mastery.DEFAULT_MASTERY_CONFIG.proficient : { recall: 0.7, understanding: 0.6, minItems: 6 };
  const WIDE = 4; // sentences nobody was asked about: worth a round of their own
  const at = level => Math.max(0, LEVELS.indexOf(level));
  const list = v => (Array.isArray(v) ? v : []);

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const mixed = (rows, seed) => rows.map(row => ({ row, k: hash(`${seed}:${row.id}`) })).sort((a, b) => a.k - b.k).map(x => x.row);

  /* A round is tapped, not typed. A file sentence that is always true (a draft of the Question bank) tells nothing here. */
  const playable = q => (q.type === 'choice' && !(q.payload && q.payload.multiple)) || q.type === 'matching' || (q.type === 'truefalse' && !(q.payload && q.payload.requireJustification) && !String(q.id).startsWith('tpl-tf-'));
  const quick = q => playable(q) && q.type !== 'matching';
  const written = q => q.type === 'explain';
  const factOf = q => { const s = list(q.source)[0]; return s && s.quote ? s.quote.toLowerCase() : ''; };

  /* Two questions about one sentence give each other away, so the first one keeps its place. One matching question is enough. */
  function distinct(rows, size) {
    const facts = new Set(); const out = []; let pairs = 0;
    for (const q of rows) {
      if (out.length >= size) break;
      const fact = q.type === 'matching' ? '' : factOf(q);
      if ((fact && facts.has(fact)) || (q.type === 'matching' && pairs)) continue;
      if (fact) facts.add(fact); if (q.type === 'matching') pairs += 1;
      out.push(q);
    }
    return out;
  }
  /* The kinds take turns, and the pairs never open a round. */
  function arranged(rows) {
    const left = [...rows]; const out = []; let before = '';
    while (left.length) {
      let i = left.findIndex(q => q.type !== before && !(q.type === 'matching' && out.length < 2)); if (i < 0) i = left.findIndex(q => q.type !== 'matching'); if (i < 0) i = 0;
      before = left[i].type; out.push(left.splice(i, 1)[0]);
    }
    return out;
  }
  /* due, new, missed, then the longest unseen. `seen` = Map(question id → { at, right }), `due` = Set of ids. Of the new ones, those about
     something that was never asked come first: a second question about a known fact can wait until every fact had its turn. */
  function ranked(rows, { due, seen, seed }) {
    const rank = q => { const s = seen.get(String(q.id)); return due.has(String(q.id)) ? 0 : !s ? 1 : s.right ? 3 : 2; };
    const met = new Set(rows.filter(q => seen.has(String(q.id))).map(factOf)); const fresh = q => (!String(q.id).startsWith('mk-') ? 0 : met.has(factOf(q)) ? 2 : 1); // the student's own questions come before the made ones
    return mixed(rows, seed).map(q => ({ q, r: rank(q), at: (seen.get(String(q.id)) || {}).at || '' }))
      .sort((a, b) => a.r - b.r || (a.r === 1 ? fresh(a.q) - fresh(b.q) || (fresh(a.q) ? rows.indexOf(a.q) - rows.indexOf(b.q) : 0) : a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map(x => x.q);
  }
  /* → the questions of a round, in order. */
  function compose({ kind = 'topic', pool = [], topicId = null, only = null, due = [], seen = new Map(), levels = new Map(), seed = '', size = null }) {
    const n = Math.max(1, size || SIZE[kind] || SIZE.topic); const ctx = { due: new Set(list(due).map(String)), seen, seed };
    const own = q => topicId == null || String(q.topicId) === String(topicId);
    if (kind === 'missed') { const ids = list(only).map(String); return ids.map(id => pool.find(q => String(q.id) === id)).filter(q => q && playable(q)).slice(0, n); }
    if (kind === 'teach') return ranked(pool.filter(q => written(q) && own(q)), ctx).slice(0, n);
    if (kind === 'review') return arranged(distinct(ranked(pool.filter(q => playable(q) && ctx.due.has(String(q.id))), ctx), n));
    if (kind === 'sprint') return distinct(ranked(pool.filter(q => quick(q) && own(q)), { ...ctx, due: new Set() }), n);
    if (kind === 'mix') {
      const lanes = new Map(); for (const q of ranked(pool.filter(playable), ctx)) { const k = String(q.topicId); lanes.set(k, [...(lanes.get(k) || []), q]); }
      const order = [...lanes.keys()].sort((a, b) => at(levels.get(a)) - at(levels.get(b))); const rows = [];
      for (let i = 0; rows.length < n * 2 && order.some(k => lanes.get(k)[i]); i += 1) for (const k of order) if (lanes.get(k)[i]) rows.push(lanes.get(k)[i]);
      return arranged(distinct(rows, n));
    }
    return arranged(distinct(ranked(pool.filter(q => playable(q) && own(q)), ctx), n));
  }

  /* What brings a topic one level up: play, teach (explain it in your own words), exam, or keep (nothing left but not to forget).
     `t` = { level, items, dimensions, teachable }. The numbers are those of the mastery model. */
  function wayUp(t) {
    const level = at(t.level); const d = t.dimensions || {}; const score = k => (d[k] && typeof d[k].score === 'number' ? d[k].score : null);
    if (level >= 4) return 'keep';
    if (level === 3) return 'exam';
    if (level < 2 || score('recall') == null || score('recall') < NEED.recall) return 'play';
    if (score('understanding') == null || score('understanding') < NEED.understanding) return t.teachable ? 'teach' : 'play';
    return 'play';
  }
  /* Every question a topic has was answered well, and there is no file for new ones: another round there changes nothing. */
  const spent = t => t.file === false && !t.teachable && t.items > 0 && t.items >= t.questions && Object.values(t.dimensions || {}).every(d => !d || typeof d.score !== 'number' || d.score >= NEED.recall);
  /* Learn first, then play (ADR-018): a new topic with a file begins with its lesson, and a long file goes on with its next part once a
     round asked about the last one. `lesson` = { parts, done, ask, begun }; parts is 0 until the lesson was opened once. A topic that was
     played before it had a lesson is left alone; its lesson can still be opened. */
  function toLearn(t) {
    const l = t.lesson; if (!l || l.ask) return false;
    return l.parts > 0 && (l.done > 0 || l.begun) ? l.done < l.parts : !t.items;
  }
  /* The next thing on a path. `topics` in path order: { id, title, level, items, dimensions, questions, teachable, ready, learn, lesson }.
     ready = the topic has questions or a file they can be made from. `due`: reviews a round can ask; `retell`: a topic with something to explain again.
     `open`: sentences
     of a topic that have a question and were never asked about. `taught`: it was explained today, and explaining it a second time on one day tires more than it helps. */
  function nextUp({ topics = [], due = 0, retell = null, finalDone = false }) {
    const rows = list(topics); const can = rows.filter(t => t.ready || t.questions > 0);
    if (!rows.length) return { kind: 'add' };
    if (!can.length) return { kind: 'write', topicId: rows[0].id, title: rows[0].title };
    if (due >= 5) return { kind: 'review', due };
    const first = test => can.find(t => test(t) && !spent(t)) || can.find(test); const open = can.some(t => at(t.level) < 3 && !spent(t));
    const begin = can.find(t => t.learn || (at(t.level) < 2 && !spent(t))) || first(t => at(t.level) < 2 && !(open && spent(t)));
    if (begin && begin.learn) return { kind: 'learn', topicId: begin.id, title: begin.title, part: begin.lesson.done + 1, of: Math.max(1, begin.lesson.parts), first: !begin.lesson.done };
    if (begin) return { kind: 'topic', topicId: begin.id, title: begin.title, first: !begin.items, ...(begin.lesson && begin.lesson.ask ? { part: begin.lesson.ask } : {}) };
    if (due > 0) return { kind: 'review', due };
    if (retell) return { kind: 'teach', topicId: retell.id, title: retell.title, first: false };
    const wide = can.filter(t => t.open >= WIDE).sort((a, b) => b.open - a.open)[0]; if (wide) return { kind: 'topic', topicId: wide.id, title: wide.title, first: false }; // every sentence once, before a few of them again and in depth
    const climb = first(t => at(t.level) < 3);
    if (climb) return { kind: wayUp(climb) === 'teach' && !climb.taught ? 'teach' : 'topic', topicId: climb.id, title: climb.title, first: false };
    return finalDone ? { kind: 'mix' } : { kind: 'final' };
  }

  // ───────── days
  const dayAt = (day, shift) => { const [y, m, d] = String(day).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + shift)).toISOString().slice(0, 10); };
  /* Days in a row up to today; a day that has not been used yet does not end the row before it is over. */
  function streak(days, today) {
    const on = new Set(days); let day = on.has(today) ? today : dayAt(today, -1); let n = 0;
    while (on.has(day)) { n += 1; day = dayAt(day, -1); }
    return n;
  }
  function week(days, today) {
    const on = new Set(days); const [y, m, d] = today.split('-').map(Number); const back = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => { const day = dayAt(today, i - back); return { letter, day, on: on.has(day), today: day === today, later: day > today }; });
  }

  return Object.freeze({ KINDS, SIZE, SPRINT, LEVELS, playable, quick, written, factOf, compose, wayUp, toLearn, nextUp, spent, streak, week, step: at });
});
