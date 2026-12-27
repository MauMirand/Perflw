'use strict';
/* Questions from what is no sentence in a file (ADR-028): its lists, the order of steps, the rows of a table, and words that stand before a
   colon. Like question-kinds.js: one function per kind, null when the file does not carry it. A wrong answer is what the file says about
   something else in the same list or table, so it is wrong by the file and still worth a thought. Main process only, pure. */
const LANG = require('./question-language');
const { definitionOf, cleanTitle } = require('./question-facts');
const { ask, choice, GAP } = require('./question-frame');
const { squash, cap, bare, hash, mixed, words, shares } = LANG;

const calm = t => (/^\p{Lu}\p{Ll}/u.test(t) || /^\p{Lu}\s/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t); // "HTTP" stays
const same = (a, b) => squash(a).toLowerCase() === squash(b).toLowerCase();
const once = rows => { const seen = new Set(); return rows.filter(t => { const k = squash(t).toLowerCase(); return !seen.has(k) && seen.add(k); }); };
const pick = (rows, seed) => rows[hash(seed) % rows.length];
const NAMES = 90; // a longer item is a sentence, not an answer to choose

// ───────── lists
const COUNTED = /\b(two|three|four|five|six|seven|eight|nine|ten|\d)\b[^:]*$/i;
const OPENING = /\b(include|includes|including|are|is|as follows|following|consist of|consists of)$/i;
/* What else the file lists or names, for wrong answers: items of other lists first. */
function strangers(fact, R, count, seed) {
  const own = `${fact.lead} ${fact.items.join(' ')}`; const free = t => t && t.length <= NAMES && !shares(t, own);
  const lists = R.lists.filter(l => l.text !== fact.text && !l.long).flatMap(l => l.items).filter(free); const near = R.lists.filter(l => l.text !== fact.text && !l.long && Math.abs(l.at - fact.at) <= 1).flatMap(l => l.items).filter(free);
  return once([...mixed(near, seed), ...mixed(lists, seed), ...mixed(R.terms.filter(free), seed)]).reduce((out, t) => (out.length >= count || out.some(x => shares(x, t)) ? out : [...out, t]), []);
}
/* "Post the entries to the ledger" beside "Balance" and "Credit" gives itself away by its form. */
const unlike = (right, others) => { const long = t => words(t).length >= 3; return others.filter(t => long(t) === long(right)).length < 2; };
/* What to call a list: "The elements of the test" for "The elements of the test are", the title of its part for "Tools include". */
function nameOf(fact) {
  if (fact.titled || !OPENING.test(fact.lead)) return fact.lead; const name = fact.lead.replace(/\s(are|is|includes?|consists? of)$/i, '');
  return words(name).length >= 3 && !/\b(following|follows|including)\b/i.test(name) ? name : cleanTitle(fact.section.title);
}
/* "The small intestine has three parts. Which of these is one of them?" */
function part(fact, R) {
  if (fact.kind !== 'list' || fact.long) return null; const right = pick(fact.items, fact.text); if (right.length > NAMES) return null; const others = strangers(fact, R, 3, fact.text); if (others.length < 2) return null;
  const counted = !fact.titled && COUNTED.test(fact.lead) && !OPENING.test(fact.lead);
  const prompt = counted ? `${cap(fact.lead)}. Which of these is one of them?` : `Which of these does your file list under “${nameOf(fact)}”?`;
  return { ...ask('recognition', 1, prompt, choice(cap(right), others.map(cap), fact.text)), weak: unlike(right, others) };
}
/* One item left out: "The small intestine has three parts: duodenum, _____ and ileum." */
function lack(fact, R) {
  if (fact.kind !== 'list' || fact.long || fact.items.length < 3 || fact.items.some(t => t.length > 60)) return null; const at = 1 + (hash(`${fact.text}-`) % (fact.items.length - 1)); const right = fact.items[at];
  if (fact.items.some((t, i) => i !== at && shares(t, right)) || shares(fact.lead, right)) return null; const others = strangers(fact, R, 3, `${fact.text}-`); if (others.length < 2) return null;
  const rows = fact.items.map((t, i) => (i === at ? GAP : t)); return { ...ask('recall', 2, `${fact.lead}: ${rows.slice(0, -1).join(', ')} and ${rows[rows.length - 1]}.`, choice(cap(right), others.map(cap), fact.text)), weak: unlike(right, others) };
}
/* "Stages of mitosis: what comes right after prophase?" */
function step(fact, back) {
  if (fact.kind !== 'list' || !fact.order || fact.items.length < 3 || fact.items.some(t => t.length > 120)) return null; const { items } = fact; const from = hash(`${fact.text}${back}`) % (items.length - 1);
  const given = items[back ? from + 1 : from]; const right = items[back ? from : from + 1]; const others = mixed(items.filter(t => t !== right && t !== given), fact.text).slice(0, 3);
  if (others.length < 2 && items.length === 3) others.push(back ? 'Nothing, it comes first' : 'Nothing, it comes last');
  return others.length < 2 ? null : ask('understanding', 2, `${fact.lead}: what comes right ${back ? 'before' : 'after'} “${given}”?`, choice(cap(right), others.map(cap), `${fact.text}${back}`));
}
const next = fact => step(fact, false); const prior = fact => (fact.kind === 'list' && fact.items.length >= 4 ? step(fact, true) : null);

// ───────── tables
/* What a table compares stands either above its columns ("Mitosis | Meiosis") or in front of its rows ("Corporation"): the side the rest of the
   file talks about. → { thing, side, value, rows: [{ thing, side, value }] } for one cell */
const TRAIT = /^(number|size|cost|price|type|kind|location|place|where|when|who|how|what|examples?|definition|meaning|functions?|structure|duration|length|speed|owners?|ownership|liability|purpose|roles?|uses?|colou?r|shape|date|year|causes?|effects?|advantages?|disadvantages?|features?|focus|goals?|tools?|sources?|strengths?|weakness(es)?|symptoms?|treatment|formula|unit|taxes|capital|management|control|products?|result)\b/i;
const share = names => names.filter(t => TRAIT.test(t)).length / Math.max(1, names.length); // "Number of divisions", "Owners": what is compared, not the things
function cellsOf(fact, R) {
  if (!R.grids) {
    R.grids = new Map(); const tables = new Map(); for (const f of R.rows) { const key = `${f.at}|${f.cells.map(c => c.head).join('|')}`; if (!tables.has(key)) tables.set(key, []); tables.get(key).push(f); }
    for (const rows of tables.values()) {
      const said = names => names.reduce((n, t) => n + Math.min(4, R.sentences.filter(s => shares(s, t)).length), 0) / Math.max(1, names.length); const heads = rows[0].cells.map(c => c.head); const names = rows.map(r => r.name);
      const by = said(heads) - said(names) || share(names) - share(heads); const above = heads.length > 1 && by > 0;
      const cells = rows.flatMap(r => r.cells.map(c => (above ? { f: r, thing: c.head, side: r.name, value: c.text } : { f: r, thing: r.name, side: c.head, value: c.text }))); for (const r of rows) R.grids.set(r.text, cells);
    }
  }
  const all = R.grids.get(fact.text) || []; const own = all.filter(c => c.f.text === fact.text); return { all, own };
}
/* "Meiosis: what does your file list under “Chromosome number”?" */
function cell(fact, R) {
  if (fact.kind !== 'row') return null; const { all, own } = cellsOf(fact, R); if (!own.length) return null; const it = pick(own, fact.text);
  const row = all.filter(c => c.side === it.side && !same(c.value, it.value)).map(c => c.value); const rest = mixed(all.filter(c => c.side !== it.side && !same(c.value, it.value)).map(c => c.value), fact.text); const others = once([...mixed(row, fact.text), ...rest]).slice(0, 3);
  return others.length < 2 ? null : ask('recall', 2, `${cap(it.thing)}: what does your file list under “${cap(it.side)}”?`, choice(cap(it.value), others.map(cap), fact.text));
}
/* "Unlimited for general partners" holds "unlimited" and would be right as well. */
const holds = (long, part) => { const have = words(long); return words(part).every(w => have.includes(w)); };
/* "Which one fits “Number of daughter cells: four”?" */
function whose(fact, R) {
  if (fact.kind !== 'row') return null; const { all, own } = cellsOf(fact, R); const alone = own.filter(c => !all.some(x => x !== c && x.side === c.side && same(x.value, c.value))); if (!alone.length) return null; const it = pick(alone, `${fact.text}?`);
  const others = once(mixed(all.filter(c => c.side === it.side && c.thing !== it.thing && !holds(c.value, it.value)).map(c => c.thing), fact.text)).slice(0, 3); if (others.length === 1 && new Set(all.map(c => c.thing)).size === 2) others.push('Both of them');
  return others.length < 2 ? null : ask('understanding', 2, `Which one fits “${cap(it.side)}: ${calm(bare(it.value))}”?`, choice(cap(it.thing), others.map(cap), `${fact.text}?`));
}

// ───────── words before a colon that say what happens, not what the word means: "Growth: sales rise quickly"
const happens = f => f.kind === 'term' && !definitionOf(f.text);
const siblings = (fact, R) => { const all = R.said.filter(f => f.text !== fact.text && !shares(f.meaning, fact.word) && !same(f.word, fact.word)); return [...mixed(all.filter(f => f.at === fact.at), fact.text), ...mixed(all.filter(f => f.at !== fact.at), fact.text)]; };
/* "Sales rise quickly and competitors enter the market. Which one is it?" */
function fits(fact, R) {
  if (!happens(fact) || shares(fact.word, fact.meaning)) return null; const others = once(siblings(fact, R).map(f => f.word)).slice(0, 3);
  return others.length < 2 ? null : ask('recall', 2, `${cap(bare(fact.meaning))}. Which one is it?`, choice(cap(fact.word), others.map(cap), fact.text));
}
/* "What does your file say about “Growth”?" */
function told(fact, R) {
  if (!happens(fact)) return null; const others = once(siblings(fact, R).map(f => f.meaning)).slice(0, 3);
  return others.length < 2 || words(fact.meaning).length < 2 ? null : ask('recognition', 2, `What does your file say about “${cap(fact.word)}”?`, choice(cap(bare(fact.meaning)), others.map(t => cap(bare(t))), fact.text));
}

module.exports = { OF_A_LINE: { part, lack, next, prior, cell, whose, fits, told }, happens };
