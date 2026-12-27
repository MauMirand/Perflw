'use strict';
/* Which word is a wrong answer worth a thought (ADR-029). "Barter" beside "policy rate" is ruled out without knowing anything; "interest rate"
   is not. Two words are rivals when the file puts them side by side: in one list or table, defined in one part, or as the same kind of thing.
   Main process only, pure. */
const { stem, words, COMMON } = require('./question-lexicon');

const ENOUGH = 2.5; // from here on a word is a rival, below it only fills a place
const proper = t => /^\p{Lu}/u.test(t); const plural = w => /[^s]s$/i.test(w) && !/(ics|sis|us)$/i.test(w);
const keyOf = t => words(t).map(stem).join(' ');
/* "a sustained rise in the price level" → "rise": what kind of thing a meaning says the word is. */
function headOf(meaning) {
  const [first = ''] = String(meaning).replace(/^(an?|the|any|one|kind of|type of|set of)\s+/i, '').split(/\s(?:of|that|which|who|whose|used|made|from|in|on|at|for|to|where|when|by|with|and|or|between|without)\s|[,;(]/i);
  const all = words(first); const last = all[all.length - 1]; return !last || COMMON.has(last) || all.length > 5 ? '' : stem(last);
}
/* What the file says about where each of its words belongs. */
function placesOf(R) {
  if (R.places) return R.places; const places = new Map();
  const at = t => { const k = keyOf(t); if (!places.has(k)) places.set(k, { groups: new Set(), parts: new Set(), head: '', defined: false, told: false }); return places.get(k); };
  R.lists.forEach((l, i) => { if (!l.long) for (const t of l.items) at(t).groups.add(`l${i}`); });
  for (const r of R.rows) { at(r.name).groups.add(`t${r.at}`); for (const c of r.cells) at(c.head).groups.add(`h${r.at}`); }
  for (const d of R.defined || []) { const p = at(d.word); p.defined = true; p.parts.add(d.at); p.head = p.head || headOf(d.meaning); }
  /* What the sentences of a part are about belongs together ("the liver", "the gallbladder", "the pancreas"), and so do the titles of parts. */
  for (const f of R.about || []) { const p = at(f.word); p.told = true; p.parts.add(f.at); }
  for (const t of R.titles || []) at(t).groups.add('titles');
  for (const [word, head] of kindsIn(R.sentences || [])) if (places.has(keyOf(word)) || R.terms.some(t => keyOf(t) === keyOf(word))) { const p = at(word); p.head = p.head || head; }
  R.places = places; return places;
}
/* "contains amylase, an enzyme that …" and "the enzyme pepsin" say what kind of thing the word is. */
function kindsIn(sentences) {
  const out = [];
  for (const s of sentences) {
    for (const m of s.matchAll(/(?:^|\s)([\p{L}-]+),\s(?:an?|the)\s([\p{L}-]+)\s(?:that|which|found|of|in)\b/giu)) out.push([m[1], stem(m[2].toLowerCase())]);
    for (const m of s.matchAll(/\bthe\s(enzyme|bacterium|hormone|protein|virus|gas|metal|acid|organ|element|planet|river|city|process|theory|vitamin)\s([\p{L}]+(?:\s\p{Ll}+)?)/giu)) out.push([m[2], stem(m[1].toLowerCase())]);
  }
  return out;
}
const NONE = { groups: new Set(), parts: new Set(), head: '', defined: false, told: false }; const known = p => p.defined || p.told; const meet = (a, b) => [...a].some(x => b.has(x));
/* How much one word is a rival of the other. A name never stands in for a plain word. */
function near(a, b, R) {
  if (proper(a) !== proper(b)) return -9; const places = placesOf(R); const x = places.get(keyOf(a)) || NONE; const y = places.get(keyOf(b)) || NONE; const p = words(a); const q = words(b);
  return (meet(x.groups, y.groups) ? 4 : 0) + (meet(x.parts, y.parts) ? 3 : 0) + (known(x) && known(y) ? 1.5 : 0) + (x.head && x.head === y.head ? 3 : 0)
    + ((p.length > 1 || q.length > 1) && stem(p[p.length - 1]) === stem(q[q.length - 1]) ? 3 : 0) + (p.length === 1 && q.length === 1 && a.slice(-3) === b.slice(-3) ? 1 : 0)
    + (proper(a) ? 1 : 0) + (proper(a) && p.length === q.length ? 1.5 : 0) + (plural(a) === plural(b) ? 0.2 : -0.5);
}
const isRival = (a, b, R) => near(a, b, R) >= ENOUGH;

module.exports = { near, isRival, headOf, ENOUGH };
