'use strict';
/* Benchmarks: the words and numbers behind the subject page, the results page and the Benchmarks page. It turns the levels and
   skill scores of mastery-model.js into sentences ("Evolution is next. Its recall is 37% and needs 70%."). The limits come from
   that model, so a text can never disagree with a level. Pure logic: no DOM.
   Loaded by the renderer (script tag → window.PerflwBenchmarks) and by the tests (require).

   A topic is a row of `mastery:report`: { topicId, title, pre: { level, items, dimensions }, post: { level, items, dimensions } }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mastery-model'));
  else root.PerflwBenchmarks = factory(root.PerflwMasteryModel);
})(globalThis, function (mastery) {
  const CFG = mastery.DEFAULT_MASTERY_CONFIG;
  const LEVELS = Object.freeze({ not_assessed: 'Not assessed', emerging: 'Emerging', developing: 'Developing', proficient: 'Proficient', mastered: 'Mastered' });
  const ORDER = Object.freeze(Object.keys(LEVELS));
  const SKILLS = Object.freeze({ recognition: 'Recognition', recall: 'Recall', understanding: 'Understanding', application: 'Application' });
  const NEED = Object.freeze({ recall: CFG.proficient.recall, understanding: CFG.proficient.understanding }); // what Proficient asks for
  const rank = level => Math.max(0, ORDER.indexOf(level));
  const pct = score => (score == null ? null : Math.round(score * 100));
  const strong = level => rank(level) >= rank('proficient');
  // "A, B and C"; with a comma before the last "and" when a name has one of its own ("Cells and tissues, and Genetics").
  const and = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}${names.some(n => / and /.test(n)) ? ',' : ''} and ${names[names.length - 1]}`);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /* One skill of one topic: now, at the pre-test, what Proficient needs, and one line that says what the numbers mean. */
  function skill(name, now, before) {
    const need = NEED[name] == null ? null : NEED[name];
    const items = (now && now.items) || 0; const score = now ? now.score : null;
    let text = 'Not asked yet';
    if (score == null) { if (items) text = `${plural(items, 'answer')} so far, needs ${CFG.minDimensionItems} for a score`; }
    else if (need == null) text = 'No minimum for Proficient';
    else {
      const short = pct(need) - pct(score);
      text = score >= need ? 'High enough for Proficient' : short > 0 ? `${plural(short, 'point')} short of Proficient` : 'Just short of Proficient';
    }
    return { name, label: SKILLS[name], items, now: pct(score), before: before ? pct(before.score) : null, need: pct(need), text };
  }
  const skills = topic => Object.keys(SKILLS).map(k => skill(k, topic.post.dimensions[k], topic.pre && topic.pre.dimensions[k]));

  /* The distance to Proficient: missing points of recall and understanding (a skill without a score counts in full). */
  function gap(topic) {
    return Object.entries(NEED).map(([name, need]) => { const d = topic.post.dimensions[name]; return { name, need, score: d.score, short: Math.max(0, need - (d.score || 0)) }; })
      .sort((a, b) => b.short - a.short);
  }
  const distance = topic => gap(topic).reduce((sum, g) => sum + g.short, 0);

  /* The next thing to work on: the assessed topic closest to Proficient, then topics without a test. */
  function next(topics) {
    const open = topics.filter(t => !strong(t.post.level));
    const tested = open.filter(t => t.post.level !== 'not_assessed').sort((a, b) => distance(a) - distance(b));
    const topic = tested[0] || open.find(t => t.post.items > 0) || open[0];
    if (!topic) return topics.length ? { topic: null, skill: null, text: 'Every topic is Proficient or better.', action: '' } : { topic: null, skill: null, text: '', action: '' };
    const base = { topic, skill: null, action: `Practice ${topic.title}` };
    if (topic.post.level === 'not_assessed') {
      const n = topic.post.items;
      return { ...base, text: n ? `${topic.title} is next. It has ${plural(n, 'answer')} and needs ${CFG.minAssessedItems} for a level.` : `${topic.title} is next. It has no test yet.` };
    }
    const worst = gap(topic)[0];
    if (worst.short > 0) {
      const name = SKILLS[worst.name].toLowerCase();
      return { ...base, skill: worst.name, action: `Practice ${topic.title} ${name}`,
        text: worst.score == null ? `${topic.title} is next. Its ${name} has no score yet and needs ${pct(worst.need)}%.` : `${topic.title} is next. Its ${name} is ${pct(worst.score)}% and needs ${pct(worst.need)}%.` };
    }
    return { ...base, text: `${topic.title} is next. It needs ${plural(Math.max(1, CFG.proficient.minItems - topic.post.items), 'more answer')}.` };
  }

  function headline(topics) {
    const n = topics.filter(t => strong(t.post.level)).length;
    if (!topics.length) return 'No topics yet';
    if (!topics.some(t => t.post.items > 0)) return 'Nothing tested yet';
    return n ? `${n} of ${topics.length} topics ${n === 1 ? 'is' : 'are'} Proficient` : 'No topic is Proficient yet';
  }

  /* The line under the subject's name. `rows` = [{ title, level, items }]. */
  function standing(rows) {
    if (!rows.length) return 'Add your files to start.';
    if (!rows.some(r => r.items > 0)) return 'Take the pre-test to see where you stand.';
    const weak = rows.filter(r => r.level === 'emerging' || r.level === 'developing').sort((a, b) => rank(a.level) - rank(b.level));
    if (weak.length > 3) return `${weak.length} topics need work.`;
    if (weak.length) return `${and(weak.map(r => r.title))} need${weak.length === 1 ? 's' : ''} work.`;
    const open = rows.filter(r => r.level === 'not_assessed');
    if (open.length > 3) return `${open.length} topics have no level yet.`;
    if (open.length) return `${and(open.map(r => r.title))} ${open.length === 1 ? 'has' : 'have'} no level yet.`;
    return 'Every topic is Proficient or better.';
  }

  /* What one test changed. `before` and `after` = [{ topicId, title, level }] right before and right after it. */
  function moved(before, after) {
    const was = new Map((before || []).map(t => [String(t.topicId), t.level]));
    const out = (after || []).map(t => ({ title: t.title, from: was.get(String(t.topicId)) || 'not_assessed', to: t.level })).filter(t => t.from !== t.to);
    if (!out.length) return '';
    const say = t => (t.from === 'not_assessed' ? `${t.title} is now ${LEVELS[t.to]}` : `${t.title} moved from ${LEVELS[t.from]} to ${LEVELS[t.to]}`);
    if (out.length === 1) return `${say(out[0])}.`;
    if (out.length === 2) return `${say(out[0])}. ${say(out[1])}.`;
    const up = out.filter(t => rank(t.to) > rank(t.from)).length;
    return up === out.length ? `${up} topics moved up a level.` : `${out.length} topics changed level.`;
  }
  /* The levels before and after one assessment, read from a cycle of `learning:history`. */
  function around(cycle, assessmentId) {
    const list = ((cycle && cycle.assessments) || []).filter(a => !a.excluded && a.levels);
    const at = list.findIndex(a => String(a.id) === String(assessmentId));
    return at < 0 ? { before: [], after: [] } : { before: at ? list[at - 1].levels : [], after: list[at].levels };
  }

  /* "genetics.pptx, slide 4": where an answer comes from. A slide or page number when the file has one, else the section's name. */
  function place(source, file) {
    if (!source) return '';
    const name = file ? file.name : ''; const slides = file && file.type === 'pptx';
    const where = Number.isInteger(source.page) && source.page > 0 ? `${slides ? 'slide' : 'page'} ${source.page}` : String(source.section || '').trim();
    return [name, where.length > 60 ? `${where.slice(0, 59).trimEnd()}…` : where].filter(Boolean).join(', ');
  }

  return Object.freeze({ LEVELS, ORDER, SKILLS, NEED, rank, pct, skill, skills, next, headline, standing, moved, around, place, plural, and });
});
