'use strict';
/* Question maker (ADR-015, ADR-021): questions for the rounds, the lessons and the bank, made from a file's analysis without AI.

   question-facts.js finds the sentences and words of a file, question-language.js and question-reading.js read what they say, and
   question-kinds.js turns one sentence into a question. This file decides which of them make a good set: all four skills, every part of the
   file, and few that only copy a sentence. The same file always gives the same questions with the same ids, so making them again adds
   nothing. Main process only, pure: no I/O, no clock, no chance. */
const TPL = require('./question-templates');
const { list, squash, stem, words, shares, hash, mixed, COMMON } = require('./question-language');
const { clip, sentences, UNTOLD, usable, factsOf, definitionOf, termsOf, numberIn } = require('./question-facts');
const { readingOf } = require('./question-reading');
const KINDS = require('./question-kinds');

/* What a set of questions should be made of, so that a level can be measured: Proficient asks for recall and understanding. */
const SHARE = Object.freeze({ recognition: 0.2, recall: 0.33, understanding: 0.37, application: 0.1 });
const WORTH = Object.freeze({ why: 9, effect: 9, differ: 9, case: 8, more: 7, brings: 8, does: 7, way: 7, says: 6, meaning: 6, match: 6, member: 5, gap: 5, truth: 4, about: 2 });
const MOST = 90;   // more than anybody answers about one topic
const TIMES = 3;   // a sentence is asked about this often at most
const PLAYED = 120; // a long part is asked about all over, but not in every sentence

/* The order to use them in: the skill that is furthest behind comes next, then the better kind, and a sentence and a part that were not
   asked yet. One in four is true or false, and few of those only copy the sentence. rows = [{ kind, q, from: [fact] }] */
function arranged(rows) {
  const left = [...rows]; const out = []; const skills = new Map(); const facts = new Map(); const parts = new Map(); const count = (map, key) => map.get(key) || 0; const add = (map, key) => map.set(key, count(map, key) + 1);
  const truths = Math.max(2, Math.ceil(rows.filter(r => r.kind !== 'truth').length / 3)); const copies = Math.ceil(truths / 3);
  const times = r => Math.max(...r.from.map(f => count(facts, f.text)));
  const score = r => (SHARE[r.q.dimension] / (count(skills, r.q.dimension) + 1)) * 12 + (r.q.copy ? 0 : WORTH[r.kind]) * 0.3
    - times(r) * 3 - count(parts, r.from[0].at) * 0.4 - (out.length && out[out.length - 1].kind === r.kind ? 0.8 : 0);
  const kept = test => out.filter(test).length;
  while (left.length && out.length < MOST) {
    let best = 0; let top = -Infinity; left.forEach((r, i) => { const v = score(r); if (v > top + 1e-9) { top = v; best = i; } });
    const [r] = left.splice(best, 1); const many = r.kind === 'match'; // it asks about several sentences at once and counts for none of them
    if (!many && times(r) >= TIMES || r.kind === 'truth' && kept(x => x.kind === 'truth') >= truths || r.q.copy && kept(x => x.q.copy) >= copies) continue;
    out.push(r); add(skills, r.q.dimension); add(parts, r.from[0].at); if (!many) r.from.forEach(f => add(facts, f.text));
  }
  return out;
}

/* The file as a whole, read once for all topics that belong to it. */
const readFiles = new WeakMap();
function readFile(file, all, facts) {
  const known = new Set(all.map(f => f.text)); const own = facts.every(f => known.has(f.text)); if (own && readFiles.has(file)) return readFiles.get(file);
  const seen = new Set(); const fresh = d => { const key = words(d.word).filter(w => !COMMON.has(w)).map(stem); if (key.some(k => seen.has(k))) return false; key.forEach(k => seen.add(k)); return true; };
  const read = {
    R: readingOf(own ? all : [...all, ...facts.filter(f => !known.has(f.text))], termsOf(file, all), list(file.keywords).map(squash)),
    defined: all.map(f => definitionOf(f.text)).filter(Boolean).filter(fresh), firm: all.filter(f => !UNTOLD.test(f.text)),
  };
  if (own) readFiles.set(file, read); return read;
}

function sourceOf(fileId, fact) {
  const ref = { fileId, section: clip(fact.section.title, 200), quote: clip(fact.text, 300) };
  if (Number.isInteger(fact.section.page) && fact.section.page >= 1) ref.page = fact.section.page;
  return ref;
}

/* All questions one topic can give, in the order to use them; written answers stand at the end. */
function questionsFor({ subjectId, topic, file }) {
  if (!topic || topic.id == null || !topic.fileId || !file) return [];
  let facts = factsOf(TPL.sectionsOf(topic, file).filter(s => s && s.title));
  if (!facts.length) facts = factsOf([{ title: topic.title, keyPoints: list(file.mainPoints).map(p => squash(p).replace(/^[^:.]{2,60}:\s+/, '')) }]);
  const every = factsOf(file.sections); const read = readFile(file, every.length ? every : facts, facts); const { R } = read;
  const told = facts.filter(f => !UNTOLD.test(f.text)); const good = told.length >= 3 ? told : facts; const step = Math.max(1, good.length / PLAYED);
  const played = good.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));

  const rows = []; const seen = new Set();
  const add = (kind, q, from) => { const key = q && `${kind}:${q.payload.statement || q.prompt}`; if (!q || seen.has(key)) return; seen.add(key); rows.push({ kind, q, from: q.facts || from }); };
  for (const f of played) for (const [kind, make] of Object.entries(KINDS.OF_A_SENTENCE)) add(kind, make(f, R, read), [f]);
  const pairs = KINDS.pairsOf(played, every.length ? every : facts); for (const p of pairs) add('differ', KINDS.differ(p, R));
  add('match', KINDS.match(played));
  const written = [...pairs.slice(0, 2).map(p => ['tell', KINDS.tell(p, R)]), ...KINDS.teach(topic, facts, R).map(q => ['teach', q])].map(([kind, q]) => ({ kind, q, from: q.facts }));

  return [...arranged(rows), ...written].map(({ kind, q: { facts: _facts, copy: _copy, ...q }, from }) => ({
    ...q, id: `mk-${topic.id}-${kind}${VERSION}-${hash(from.map(f => f.text).join('|')).toString(36)}`, subjectId, topicId: topic.id, origin: 'template', review: 'approved',
    points: q.type === 'explain' ? q.payload.rubric.length : 1, source: from.slice(0, 5).map(f => sourceOf(topic.fileId, f)),
  }));
}

// ───────── questions of an earlier version (question-supply.js)
const VERSION = 2; // part of the ids; the first version (ADR-015) had none
const isOld = q => /^mk-.*-(gap|truth|meaning|about|match|teach)-[0-9a-z]+$/.test(String(q.id))
  || /^mk-.*-does2-/.test(String(q.id)) && q.dimension === 'understanding' && /^What do(es)?\s/.test(q.prompt); // for one day "does" had wrong answers that could be true; "brings" took its place
/* The id the same question had in the first version. */
const oldId = id => String(id).replace(/^(mk-.*-[a-z]+)2(-[0-9a-z]+)$/, '$1$2');
/* A question of this module whose sentence would not be taken today: made before a rule above existed. */
const isBroken = q => String(q.id).startsWith('mk-') && list(q.source).some(s => s.quote && !s.quote.endsWith('…') && (TPL.tidy(s.quote) !== s.quote || !usable(s.quote)));

module.exports = { GAP: KINDS.GAP, sentences, shares, usable, questionsFor, factsOf, definitionOf, termsOf, numberIn, isBroken, isOld, oldId, hash, mixed };
