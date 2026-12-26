'use strict';
/* Question maker (ADR-015, ADR-021): questions for the rounds, the lessons and the bank, made from a file's analysis without AI.

   question-facts.js finds the sentences and words of a file, question-language.js and question-reading.js read what they say, and
   question-kinds.js turns one sentence into a question. This file decides which of them make a good set: all four skills, every part of the
   file, and few that only copy a sentence. The same file always gives the same questions with the same ids, so making them again adds
   nothing. Main process only, pure: no I/O, no clock, no chance. */
const TPL = require('./question-templates');
const { list, squash, stem, words, shares, hash, mixed, COMMON } = require('./question-language');
const { clip, sentences, UNTOLD, usable, factsOf, definitionOf, meaningOf, termsOf, numberIn } = require('./question-facts');
const { readingOf } = require('./question-reading');
const KINDS = require('./question-kinds');

/* What a set of questions should be made of, so that a level can be measured: Proficient asks for recall and understanding. */
const SHARE = Object.freeze({ recognition: 0.2, recall: 0.33, understanding: 0.37, application: 0.1 });
const WORTH = Object.freeze({ who: 7.5, cause: 9, flip: 10, either: 9, measure: 10, range: 9, formula: 10, next: 8, whose: 8, prior: 6, cell: 7, lack: 6, fits: 7, told: 5, part: 5, word: 6, why: 9, effect: 9, differ: 9, case: 8, more: 7, brings: 8, does: 7, way: 7, says: 6, meaning: 6, match: 6, member: 5, gap: 5, truth: 4, about: 2 });
const MOST = 90;   // more than anybody answers about one topic
const TIMES = 3;   // a sentence is asked about this often at most
const PLAYED = 120; // a long part is asked about all over, but not in every sentence

/* The order to use them in: the skill that is furthest behind comes next, then the better kind, and a sentence and a part that were not
   asked yet. A question whose wrong answers nobody would pick (`weak`), or a third one about the same sentence, waits until there is nothing better.
   One in five is true or false, and few of those only copy the sentence. rows = [{ kind, q, from: [fact] }] */
function arranged(rows) {
  const left = [...rows]; const out = []; const skills = new Map(); const facts = new Map(); const parts = new Map(); const count = (map, key) => map.get(key) || 0; const add = (map, key) => map.set(key, count(map, key) + 1);
  const truths = Math.max(2, Math.ceil(rows.filter(r => r.kind !== 'truth' && !r.q.weak).length / 4)); const copies = Math.ceil(truths / 3);
  const times = r => Math.max(...r.from.map(f => count(facts, f.text)));
  const score = r => (SHARE[r.q.dimension] / (count(skills, r.q.dimension) + 1)) * 12 + (r.q.copy ? 0 : WORTH[r.kind]) * 0.3
    + (r.from[0].key ? 0.6 : 0) + (r.q.copy && kept(x => x.kind === 'truth' && !x.q.copy) > kept(x => x.q.copy) * 2 ? 5 : 0) // else "false" would nearly always be right
    - (times(r) > 1 ? 9 : times(r) * 3) - (r.q.weak ? 7 : 0) - count(parts, r.from[0].at) * 0.4 - (out.length && out[out.length - 1].kind === r.kind ? 0.8 : 0);
  const kept = test => out.filter(test).length; const ways = new Map(); for (const r of rows) for (const f of r.from) if (r.kind !== 'match') add(ways, f.text); const alone = r => count(ways, r.from[0].text) === 1; // better a true statement than nothing about a fact
  while (left.length && out.length < MOST) {
    let best = 0; let top = -Infinity; left.forEach((r, i) => { const v = score(r); if (v > top + 1e-9) { top = v; best = i; } });
    const [r] = left.splice(best, 1); const many = r.kind === 'match'; // it asks about several sentences at once and counts for none of them
    if (!many && times(r) >= TIMES || !alone(r) && (r.kind === 'truth' && kept(x => x.kind === 'truth') >= truths || r.q.copy && kept(x => x.q.copy) >= copies)) continue;
    out.push(r); add(skills, r.q.dimension); add(parts, r.from[0].at); if (!many) r.from.forEach(f => add(facts, f.text));
  }
  return out;
}

/* The word of the file a sentence starts with, the longest one: what the sentence is about. */
function startsWith(text, terms) {
  const t = ` ${words(text.replace(/^(an?|the)\s+/i, '')).slice(0, 6).map(stem).join(' ')} `; let best = '';
  for (const term of terms) if (term.length > best.length && t.startsWith(` ${words(term).map(stem).join(' ')} `)) best = term; return best;
}
/* The file as a whole, read once for all topics that belong to it. */
const readFiles = new WeakMap();
function readFile(file, all, facts) {
  const known = new Set(all.map(f => f.text)); const own = facts.every(f => known.has(f.text)); if (own && readFiles.has(file)) return readFiles.get(file);
  const seen = new Set(); const fresh = d => { const key = words(d.word).filter(w => !COMMON.has(w)).map(stem); if (key.some(k => seen.has(k))) return false; key.forEach(k => seen.add(k)); return true; };
  const read = {
    R: readingOf(own ? all : [...all, ...facts.filter(f => !known.has(f.text))], termsOf(file, all), list(file.keywords).map(squash)),
    defined: all.map(f => { const d = meaningOf(f); return d && { ...d, at: f.at }; }).filter(Boolean).filter(d => d.line || fresh(d)), firm: all.filter(f => !UNTOLD.test(f.text) && f.kind !== 'list' && f.kind !== 'row' && !f.half),
  };
  read.R.defined = read.defined; read.R.titles = file.sections.filter(s => s && s.title && !TPL.isGeneric(s.title)).map(s => TPL.cleanTitle(s.title)).filter(t => words(t).length <= 3);
  read.R.about = read.firm.map(f => ({ word: startsWith(f.text, read.R.terms), at: f.at })).filter(x => x.word);
  if (own) readFiles.set(file, read); return read;
}

/* A file with its whole text (`text`: intel.sectionText, in the order of its sections) is asked about line by line. Without it, as for a file
   read by an older version, the description and the key points of each section have to do. */
const wholeFiles = new WeakMap();
function withLines(file) {
  const text = list(file.text); if (!text.length || text.length !== list(file.sections).length) return file;
  if (!wholeFiles.has(file)) wholeFiles.set(file, { ...file, sections: file.sections.map((s, i) => (list(text[i].lines).length ? { ...s, lines: text[i].lines } : s)) });
  return wholeFiles.get(file);
}

/* The statements of the whole file, the same for each of its topics. */
const everyFact = new WeakMap();
const allFacts = file => { if (!everyFact.has(file)) everyFact.set(file, factsOf(file.sections)); return everyFact.get(file); };

function sourceOf(fileId, fact) {
  const ref = { fileId, section: clip(fact.section.title, 200), quote: clip(fact.raw || fact.text, 300) };
  if (Number.isInteger(fact.section.page) && fact.section.page >= 1) ref.page = fact.section.page;
  return ref;
}

/* All questions one topic can give, in the order to use them; written answers stand at the end. */
function questionsFor({ subjectId, topic, file: given }) {
  if (!topic || topic.id == null || !topic.fileId || !given) return []; const file = withLines(given);
  const own = TPL.sectionsOf(topic, file).filter(s => s && s.title); let facts = own.length === file.sections.length ? allFacts(file) : factsOf(own);
  if (!facts.length) facts = factsOf([{ title: topic.title, keyPoints: list(file.mainPoints).map(p => squash(p).replace(/^[^:.]{2,60}:\s+/, '')) }]);
  const every = allFacts(file); const read = readFile(file, every.length ? every : facts, facts); const { R } = read;
  const told = facts.filter(f => !UNTOLD.test(f.text)); const good = told.length >= 3 ? told : facts; const step = Math.max(1, good.length / PLAYED);
  const played = good.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));

  const rows = []; const seen = new Set();
  const add = (kind, q, from) => { const key = q && `${kind}:${q.payload.statement || q.prompt}`; if (!q || seen.has(key)) return; seen.add(key); rows.push({ kind, q, from: q.facts || from }); };
  for (const f of played) for (const [kind, make] of Object.entries(KINDS.OF_A_SENTENCE)) add(kind, make(f, R, read), [f]);
  const pairs = KINDS.pairsOf(played, every.length ? every : facts, R); for (const p of pairs) add('differ', KINDS.differ(p, R));
  add('match', KINDS.match(played));
  const written = [...pairs.slice(0, 2).map(p => ['tell', KINDS.tell(p, R)]), ...KINDS.teach(topic, facts, R).map(q => ['teach', q])].map(([kind, q]) => ({ kind, q, from: q.facts }));

  return [...arranged(rows), ...written].map(({ kind, q: { facts: _facts, copy: _copy, weak: _weak, ...q }, from }) => ({
    ...q, id: `mk-${topic.id}-${kind}${VERSION}-${hash(from.map(f => f.text).join('|')).toString(36)}`, subjectId, topicId: topic.id, origin: 'template', review: 'approved',
    points: q.type === 'explain' ? q.payload.rubric.length : 1, source: from.slice(0, 5).map(f => sourceOf(topic.fileId, f)),
  }));
}

// ───────── questions of an earlier version (question-supply.js)
const VERSION = 4; // part of the ids; the first version (ADR-015) had none, the second (ADR-021) only read the notes of a PDF, not its lines, the third (ADR-028) had weaker wrong answers
const isOld = q => { const m = /^mk-.*-[a-z]+(\d?)-[0-9a-z]+$/.exec(String(q.id)); return Boolean(m) && m[1] !== String(VERSION); };
/* The ids the same question had in the versions before. */
const oldIds = id => { const m = /^(mk-.*-[a-z]+)(\d)(-[0-9a-z]+)$/.exec(String(id)); return m && m[2] === String(VERSION) ? [...Array.from({ length: VERSION - 2 }, (_, i) => `${m[1]}${VERSION - 1 - i}${m[3]}`), m[1] + m[3]] : []; };
/* An old question whose sentence would not be taken today: made before a rule above existed. */
const isBroken = q => isOld(q) && list(q.source).some(s => s.quote && !s.quote.endsWith('…') && (TPL.tidy(s.quote) !== s.quote || !usable(s.quote)));

module.exports = { GAP: KINDS.GAP, sentences, shares, usable, questionsFor, factsOf, definitionOf, termsOf, numberIn, isBroken, isOld, oldIds, hash, mixed };
