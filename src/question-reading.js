'use strict';
/* A whole file, read once for all topics that belong to it (ADR-021): what its sentences say (question-language.js), sorted by what a
   question can use it for. A wrong answer is taken from here too: it is what the file says about something else.
   Also how the file writes a word: with "the" or without, in the plural, with a capital. Main process only, pure. */
const LANG = require('./question-language');
const { UNTOLD, TIME, definitionOf } = require('./question-facts');
const { safe, cap, bare, stem, words, stems, shares, mixed, COMMON, remembered } = LANG;

const PLAINLY = /(ing|tion|sion|ment|ity|ness|ism|sis|ous|ic|ive|ogy|hood|ship|hold)$/; // endings a person's or a place's name does not have
const MANY = /^(villi|nuclei|bacteria|alveoli|fungi|stimuli|algae|larvae|vertebrae|criteria|phenomena|mitochondria|strata|ova|children|people|men|women|teeth|feet|mice|cacti|bronchi)$/i; // plurals without an s
const plural = remembered(word => /[^s]s$/i.test(word) && !/(ics|sis|us)$/i.test(word) || MANY.test(word.split(' ').pop()));
const proper = text => /^\p{Lu}/u.test(text);

/* facts: every sentence of the file; terms: its words (question-facts.js); keywords: as the analysis lists them. */
function readingOf(facts, terms, keywords) {
  const text = `\n${facts.map(f => f.text).join('\n')}`; const listed = `, ${keywords.join(' , ')} `;
  const rows = facts.map(f => (f.kind && f.kind !== 'sentence' || f.half ? { f } : { f, why: LANG.reasonIn(f.text), effect: LANG.effectIn(f.text), doing: LANG.doingIn(f.text), claim: LANG.claimIn(f.text), kase: LANG.caseIn(f.text) }));
  const get = key => rows.filter(r => r[key]).map(r => ({ ...r[key], f: r.f }));
  const read = new Map(rows.map(r => [r.f.text, r]));

  /* Short sentences as wrong answers, without the reason behind them. `still`: says what something is, not what happens. */
  const still = t => Boolean(definitionOf(t) || LANG.caseIn(t) || /^\S+(\s\S+){0,3}\s(is|are)\s(usually|often|always)?\s?(an?|one|the)\b/i.test(t));
  const told = new Set(facts.map(f => words(f.text).join(' '))); // what the file says is never a false statement
  const spoken = facts.filter(f => (!f.kind || f.kind === 'sentence') && !f.half);
  const clauses = spoken.filter(f => !UNTOLD.test(f.text) && LANG.plain(f.text) && f.text.length <= 100 && !/,/.test(f.text))
    .map(f => ({ text: bare(f.text).replace(/(?<=^.{24,}),? (because|since|so that)\s.*$/, ''), f, still: still(f.text) }));

  const asked = new Map(); const once = (key, find) => { if (!asked.has(key)) asked.set(key, find()); return asked.get(key); };
  /* Does the file write the word this way inside a sentence? */
  const inside = (w, from = text) => once(`in ${from === text} ${w}`, () => new RegExp(`(?<=[^\\n.!?] )${safe(w)}(?![\\p{L}-])`, 'u').test(from));
  /* The start of a sentence inside another one: "A demand curve" → "a demand curve", but "Rizal", "Emilio Aguinaldo" and "ATP" stay. */
  function lower(t) {
    const [w, next = ''] = t.split(' '); const small = w.toLowerCase(); const low = `${small}${t.slice(w.length)}`;
    if (w === small || /\p{Lu}.*[\p{Lu}\p{N}]/u.test(w) || LANG.PEOPLE.test(w) || TIME.test(w)) return t;
    if (COMMON.has(small) || inside(small) || LANG.UNCOUNTED.test(small)) return low;
    if (inside(w) || proper(next)) return t;
    return next || plural(w) || PLAINLY.test(w) || inside(small, listed) ? low : t;
  }
  /* "the Hong Kong" and "in Malolos Constitution": a name keeps to the way the file writes it. */
  const withThe = name => once(`the ${name}`, () => new RegExp(`\\bthe\\s+${safe(name)}`, 'i').test(text));
  /* Can there be two of it? "a demand curve" or "curves" somewhere in the file says yes; "oxygen" stays as it is. */
  const countable = word => once(`2 ${word}`, () => !LANG.UNCOUNTED.test(word) && facts.some(f => f.kind === 'term' && f.word.toLowerCase() === word.toLowerCase() && /^(an?|one)\s/i.test(f.meaning)) || !LANG.UNCOUNTED.test(word) && new RegExp(`(?<![\\p{L}-])(?:(?:an?|each|every|one)\\s+(?:[\\p{L}-]+\\s+)?${safe(word)}|${safe(word).replace(/y$/, '(?:y|ie)')}e?s)(?![\\p{L}-])`, 'iu').test(text));

  return { terms, read, reasons: get('why'), effects: get('effect'), doings: get('doing'), claims: get('claim'), cases: get('kase'), clauses, lower, withThe, countable, wrote: w => once(`wrote ${w}`, () => new RegExp(`(?<![\\p{L}-])${safe(w)}(?![\\p{L}-])`, 'iu').test(text)),
    lists: facts.filter(f => f.kind === 'list'), rows: facts.filter(f => f.kind === 'row'), said: facts.filter(f => f.kind === 'term'), sentences: spoken.map(f => f.text), told: t => told.has(words(t).join(' ')) };
}

// ───────── words that stand in for the right one
/* Adjectives by their ending, without the nouns that share it. */
const describes = text => /(ic|al|ent|ous|ive|ble|(?<!pl)ant)$/i.test(text)
  && !/(met|materi|princip|capit|mamm|anim|miner|sign|go|arriv|surviv|paym|governm|investm|elem|environm|stud|ag|ev|parliam|par|fabr|top|traff|publ|mus)(al|ent|ic)$/i.test(text);
/* How well another word stands in for the right one: the same kind of word is harder to rule out. */
function likeness(word, other) {
  const a = word.toLowerCase(); const b = other.toLowerCase();
  return (words(a).length === words(b).length ? 2 : 0) + (plural(a) === plural(b) ? 2 : 0) + (a.slice(-3) === b.slice(-3) ? 3 : a.slice(-2) === b.slice(-2) ? 1 : 0)
    + (/^[aeiou]/.test(a) === /^[aeiou]/.test(b) ? 1 : 0) - (proper(other) !== proper(word) ? 5 : 0) - Math.min(3, Math.abs(a.length - b.length) / 4);
}
/* The form that fits the place: plural like the right answer, a capital where the sentence starts. */
function shaped(word, like, R, first) {
  let w = word; const noun = /\p{L}$/u.test(w) && !/(ic|al|ive|ous|ing|ed|ness|ism|sis|ics|us|[aiou])$/i.test(w);
  if (!proper(w) && plural(like) && !plural(w) && noun && R.countable(w)) w = /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/i.test(w) ? `${w}es` : `${w}s`;
  else if (!proper(w) && !plural(like) && plural(w) && /[^aiou]s$/i.test(w)) w = /ies$/i.test(w) ? `${w.slice(0, -3)}y` : w.replace(/(?<=ss|sh|ch|x|z|[^aeiou]o)es$|s$/i, '');
  return first ? cap(w) : w;
}
/* Words of the file that could stand where `word` stood. `plain` is how the file writes the word when it does not start the sentence,
   `before` the text in front of it; `same`: only words of as many parts and the same kind, `only`: a test for them. */
function standIns(word, sentence, R, seed, count, { plain = word, before = '', same = false, only = null, rank = () => 0 } = {}) {
  const used = stems(sentence); const the = /\bthe\s+$/i.test(before); const first = proper(word) && !proper(plain);
  const all = R.terms.filter(t => (!only || only(t)) && !shares(t, word) && !words(t).some(w => used.has(stem(w)) && !COMMON.has(w)) && (!proper(t) || R.withThe(t) === the)
    && (!same || words(t).length === words(plain).length));
  const alike = all.filter(t => proper(t) || describes(t) === describes(plain)); // "covalent" does not stand where "molecule" stood
  const kin = alike.filter(t => proper(t) === proper(plain)); // nor "South America" where "slab pull" stood
  const formed = t => { const s = shaped(t, word, R, first); return !same || (cap(s) === cap(t) || R.wrote(s)) && plural(s) === plural(word) ? s : ''; }; // "Nutrient begins …": the file only has "nutrients"
  const ranked = mixed(same || kin.length >= count ? kin : alike.length >= count ? alike : all, seed).map(formed).filter(Boolean)
    .map(t => ({ t, n: Math.max(0, rank(t)) * 3 + likeness(plain, t) - (proper(t) || plural(t) === plural(word) ? 0 : 4) })).sort((a, b) => b.n - a.n).map(x => x.t);
  const low = ranked.map(t => t.toLowerCase());
  return ranked.filter((t, i) => low[i] !== word.toLowerCase() && low.indexOf(low[i]) === i).slice(0, count);
}

module.exports = { readingOf, standIns, likeness, plural, proper };
