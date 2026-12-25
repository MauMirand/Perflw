'use strict';
/* What a file gives to ask about (ADR-015, ADR-021): its whole sentences, the words it defines, the names and phrases it uses, and the
   places in a sentence where a word or a number can be left out. question-kinds.js makes questions from it.
   Main process only. Pure: no I/O, no clock, no chance. */
const TPL = require('./question-templates');
const LANG = require('./question-language');
const { list, squash, safe, cap, stem, words, shares, COMMON } = LANG;

const clip = (text, max) => { const s = squash(text); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };

// ───────── sentences
const ABBR = /\b(e\.g|i\.e|etc|vs|fig|no|dr|mr|mrs|ms|st|prof|inc|ltd|approx|ca|cf|al)\.$/i;
function sentences(text) {
  const out = []; let cur = '';
  for (const piece of squash(text).split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u)) {
    cur = cur ? `${cur} ${piece}` : piece;
    if (ABBR.test(cur)) continue;
    out.push(cur); cur = '';
  }
  if (cur) out.push(cur);
  return out;
}
/* "2.1 Punnett squares" → "Punnett squares". Slides like to shout their headings. */
function cleanTitle(title) {
  const t = squash(title).replace(/^\s*(\d+(\.\d+)*|[ivxlc]+)[.):]?\s+(?=\S)/i, '');
  return /\s/.test(t) && t.length > 12 && t === t.toUpperCase() ? cap(t.toLowerCase()) : t;
}
/* A sentence that needs the one before it: "It is …", "Managers use them to …". */
const UNTOLD = new RegExp(String.raw`^(it|its|they|their|this|that|these|those|he|she|his|her|here|there|such|both|each|one|another)\b`
  + String.raw`|^\S+(\s\S+)?\s(it|they|them|this|these|those)\b`, 'i');
function usable(text) {
  const n = words(text).length; if (!TPL.isWhole(text)) return false;
  return !/^(how|why|what|who|which)\b/i.test(text) && !/^(when|where)\b[^,]*$/i.test(text) && text.length >= 24 && text.length <= 230 && n >= 5 && n <= 38
    && !/\?\s*$/.test(text) && !/https?:|www\.|@|…$/.test(text) && !/^(see|refer|click|note|source|references?|copyright)\b/i.test(text)
    && (text.match(/[^\p{L}\p{N}\s.,;:'’"“”()%-]/gu) || []).length <= 4;
}
/* The sentences of a file that can carry a question, each with its section: [{ text, section, at }]. */
function factsOf(sections) {
  const out = []; const seen = new Set();
  list(sections).forEach((section, at) => {
    if (!section) return;
    for (const text of [...sentences(section.description), ...list(section.keyPoints).flatMap(sentences)]) {
      const clean = TPL.tidy(text); const key = words(clean).join(' ');
      if (!usable(clean) || seen.has(key)) continue;
      seen.add(key); out.push({ text: clean, section, at });
    }
  });
  return out;
}

// ───────── "X is Y": the word and its meaning
/* A pronoun or a whole clause as X is not a word to learn. */
const NOT_A_WORD = new RegExp(String.raw`^(it|this|that|these|those|they|there|here|he|she|we|you|i|one|what|which|who|when|where|if|as|in|on|at|for|with|by|from`
  + String.raw`|because|although|while|since|each|every|all|some|many|most|both|only|another|such|its|their|his|her|our|your|my|no|not)\b`, 'i');
/* After a bare "is" or "are" a meaning names a thing: "a …", "the …", "two of …", or "folds of …", "proteins that …". */
const NAMING = new RegExp(String.raw`^(an?|the|any|one|two|three|all|every|each|part|what|when|how|where|anything|something)\b`
  + String.raw`|^(?![\p{L}-]*(able|ible|ous|ful|less|ed|ing|ic|ical|ive|er|est|ant|ent)\s)[\p{L}-]+(\s[\p{L}-]+){0,3}\s(of|that|which|who|whose|where|made|used|with|for|in|between|from)\b`, 'iu');
const IS = new RegExp(String.raw`^(?:(?:an?|the)\s+)?([\p{L}\p{N}][\p{L}\p{N}'’\- ]{1,48}?)\s+`
  + String.raw`(is defined as|are defined as|is known as|are known as|is called|are called|refers to|means|is|are)\s+(.{12,170})$`, 'iu');
function definitionOf(text, { told = false } = {}) { // told: for reading, where a meaning may use the word itself
  const m = IS.exec(text.replace(/[.!]+$/, '')); if (!m) return null;
  const word = squash(m[1]); const meaning = squash(m[3]);
  if (NOT_A_WORD.test(word) || words(word).length > 4 || words(word).every(w => COMMON.has(w)) || words(meaning).length < 3) return null;
  if (/^(an?|one|some) (good |common )?examples?\b/i.test(meaning)) return null;
  if (/^(not|also|very|often|usually|always|never|only|called|used|found|made|known|enough|important)\b/i.test(meaning)) return null;
  if (!told && shares(word, meaning)) return null; // the meaning would give the word away
  if (/^(is|are)$/i.test(m[2]) && !NAMING.test(meaning)) return null; // "Metals are malleable because …" says something about metals, not what they are
  return { word, meaning: cap(meaning), plural: /^are/i.test(m[2]) };
}

// ───────── the words of a file
/* A name inside a sentence: one to three words with a capital ("Pugad Lawin", "Treaty of Paris"). Months and days are no names to learn. */
const NAME = /(?<=[\p{Ll},;:] |^The )(\p{Lu}[\p{L}'’-]{2,}(?:(?: of)? \p{Lu}[\p{L}'’-]{2,}){0,2})/gu;
const TIME = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
/* Finds a term, also in the plural. */
const finders = new Map();
function finder(term) {
  if (finders.size > 4000) finders.clear();
  if (!finders.has(term)) {
    const parts = term.split(/\s+/).map(w => safe(w.replace(/(?<=\p{L}{3})s$/iu, '')));
    finders.set(term, new RegExp(`(?<![\\p{L}\\p{N}-])${parts.join('s?\\s+')}(?:e?s)?(?![\\p{L}\\p{N}-])`, 'giu'));
  }
  return finders.get(term);
}
/* The words a gap may ask for: every word the file defines, the names of its parts, its keywords, the names in it and the phrases it
   repeats, each written as the file writes it inside a sentence ("Britain", "NADPH", "allele"). */
function termsOf(file, facts) {
  const all = `\n${facts.map(f => f.text).join('\n')}`; const found = new Map(); const out = new Map();
  const hits = term => {
    if (!found.has(term)) found.set(term, [...all.matchAll(finder(term))].map(m => ({ first: all[m.index - 1] === '\n', text: m[0] })));
    return found.get(term);
  };
  const add = raw => {
    const t = squash(raw).replace(/^(an?|the)\s+/i, ''); const parts = words(t);
    if (!t || t.length < 3 || t.length > 40 || parts.length > 3 || !/\p{L}/u.test(t)) return;
    if (parts.every(w => COMMON.has(w) || COMMON.has(stem(w)) || w.length < 3)) return;
    const key = parts.map(stem).join(' '); if (!out.has(key)) out.set(key, t);
  };
  for (const f of facts) { const d = definitionOf(f.text); if (d) add(d.word); }
  for (const s of list(file.sections)) {
    if (!s || !s.title || TPL.isGeneric(s.title)) continue; const t = cleanTitle(s.title);
    if (words(t).length <= 3 && !/^overview$/i.test(t)) add(t);
    if (/\sand\s/i.test(t)) t.split(/\s+and\s+/i).forEach(add);
  }
  for (const k of list(file.keywords)) add(k);
  for (const f of facts) for (const m of f.text.matchAll(NAME)) if (!TIME.test(m[1])) add(m[1]);
  const named = new Set(out.keys());
  for (const p of LANG.phrasesOf(facts.map(f => f.text))) if (p.includes(' ') || !LANG.verbOf(p)) add(p);

  const keys = [...out.keys()]; const inside = (k, test) => keys.filter(x => x !== k && out.has(x) && x.includes(' ') && test(x));
  for (const k of keys) {
    const n = hits(out.get(k)).length; if (!n) { out.delete(k); continue; } // a word the sentences never use teaches nothing
    if (k.includes(' ')) continue;
    // "punnett" is no word of its own when it only stands in "Punnett square", and "curve" says too little beside "demand curve" and "supply curve".
    if (inside(k, x => x.split(' ').includes(k) && hits(out.get(x)).length >= n).length || !named.has(k) && inside(k, x => x.endsWith(` ${k}`)).length > 1) out.delete(k);
  }
  const written = t => {
    const within = hits(t).filter(h => !h.first).map(h => h.text);
    return within.find(x => /^\p{Ll}/u.test(x)) || within[0] || (/^\p{Lu}{2,}/u.test(t) ? t : t.toLowerCase());
  };
  return [...new Map([...out.values()].map(written).map(t => [t.toLowerCase(), t])).values()];
}

// ───────── what can be left out of a sentence
/* The number that can be asked for: a year, a percentage or a count of two digits and more. → { at, text, others } */
const NUMBER = /(?<![\p{L}\p{N}.,/:-])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(%|\s?percent)?(?![\p{L}\p{N}/:-]|[.,]\d)/giu;
function numberIn(text) {
  const all = [...text.matchAll(NUMBER)]; if (all.length !== 1) return null;
  const [whole, digits, unit] = all[0]; const value = Number(digits.replace(/,/g, ''));
  const year = !unit && /^\d{4}$/.test(digits) && value >= 1000 && value <= 2100;
  if (!year && !unit && value < 10) return null;
  const near = year ? [value - 10, value + 4, value + 12, value - 3, value + 25]
    : unit ? [value / 2, value * 2, 100 - value, value + 10, value - 10] : [value * 2, value / 2, value + 10, value * 10, value - 5];
  const write = n => `${digits.includes(',') ? n.toLocaleString('en-US') : String(n)}${unit || ''}`;
  const round = n => (Number.isInteger(value) ? Math.round(n) : Math.round(n * 10) / 10);
  const others = [...new Set(near.map(round))].filter(n => n > 0 && n !== value && (!unit || n <= 100) && (!year || n <= 2100)).slice(0, 3).map(write);
  return others.length >= 2 ? { at: all[0].index, text: whole, others } : null;
}
/* A word can only be taken out, or exchanged, where a name ends: "equilibrium" in "equilibrium price" is half a name. */
function isSlot(text, at, found) {
  const [, next, after = ''] = /^[^\S\n]+([\p{L}\p{N}'’-]+)(?:\s+([\p{L}\p{N}'’-]+))?/u.exec(text.slice(at + found.length)) || [];
  if (!next || COMMON.has(next.toLowerCase()) || /ly$/.test(next)) return true;
  const verb = LANG.verbOf(next); if (!verb) return /^\p{Lu}/u.test(found) && !/^\p{Lu}/u.test(next);
  // "shares" in "harvest shares paid as rent" is no verb, "shifts" in "the curve shifts to the right" is one.
  return !LANG.NOUNISH.has(verb.base) || COMMON.has(after.toLowerCase()) && !/^(is|are|was|were|of|and|or)$/i.test(after);
}
/* The place a gap goes to: the longest word of the file in the sentence that stands there once. → { at, text, plain } */
function gapIn(text, terms) {
  let best = null;
  for (const term of terms) {
    const hits = [...text.matchAll(finder(term))]; if (hits.length !== 1) continue;
    const at = hits[0].index; const [found] = hits[0];
    if (!isSlot(text, at, found) || shares(found, text.slice(0, at) + text.slice(at + found.length))) continue;
    const score = words(found).length * 10 + found.length - (at === 0 ? 4 : 0);
    if (!best || score > best.score) best = { at, text: found, plain: at === 0 ? term : found, score };
  }
  return best;
}

module.exports = { clip, sentences, cleanTitle, UNTOLD, usable, factsOf, definitionOf, TIME, finder, termsOf, numberIn, gapIn };
