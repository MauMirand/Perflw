'use strict';
/* The words of a file whose meaning a lesson can open (ADR-030): beside the plain definitions ("X is a …", question-facts.js) also the
   sentences that explain a word in another way, since most files do that for most of their words:

     "Decay theory claims that memories fade …"            → claims that memories fade …
     "Interference occurs when one memory disturbs …"      → when one memory disturbs …
     "At a transform boundary, two plates slide …"         → two plates slide …
     "… lies the asthenosphere, a hot layer that …"        → a hot layer that …
     "… the denser crust sinks. This process is called subduction."   → the sentence before it

   The meaning is always the file's own words. Only words the file itself treats as its words get one (termsOf in question-facts.js).
   Main process only. Pure: no I/O, no clock, no chance. */
const LANG = require('./question-language');
const { definitionOf, isMeaning } = require('./question-facts');
const { squash, cap, bare, stem, words, verbOf, COMMON, PALE } = LANG;

const ART = String.raw`(?:(?:an?|the|ang)\s+)?`; const NAME = String.raw`([\p{L}\p{N}][\p{L}\p{N}'’\-]*(?:\s[\p{L}\p{N}'’\-]+){0,3})`;
const SPLIT = /^(.{12,170}?),?\s+(?:whereas|while|samantalang)\s+(.{10,170})$/i;
const AND = /^(.{12,170}?),\s+(?:and|but)\s+(.{10,170})$/i;
const CALLED = new RegExp(String.raw`^(.{12,170}?),?\s(?:which\s(?:is|are)\s)?(?:called|known as|termed)\s${ART}${NAME}$`, 'iu');
const THIS_IS = new RegExp(String.raw`^this\s(?:[\p{L}-]+\s){0,2}is\s(?:called|known as|termed)\s${ART}${NAME}$`, 'iu');
const DEFINES = new RegExp(String.raw`\bdefines?\s${ART}${NAME}\sas\s(.{12,170})$`, 'iu');
const AT = new RegExp(String.raw`^(?:in|at|under|during|ayon sa)\s${ART}${NAME},\s(.{12,170})$`, 'iu');
const BESIDE = new RegExp(String.raw`(?:^|\s)${ART}${NAME},\s(an?\s[\p{L}\p{N}][^,;]{8,130})(?:,\s|$)`, 'iu');
const THE_WORD = new RegExp(String.raw`^the (?:word|term)\s[“"'‘]?${NAME}[”"'’]?\s(?:is|means|comes from)\s(.{8,170})$`, 'iu');
const WAS = new RegExp(String.raw`^${ART}${NAME}\s(?:was|were)\s((?:an?|the)\s.{12,170})$`, 'iu');
const ONE_HAS = new RegExp(String.raw`^(when\s.{12,170}),\s(?:an?|the)\s(?:person|patient)\s(?:has|feels|develops|gets)\s${NAME}$`, 'iu');
const MAY = new RegExp(String.raw`^may\s${NAME}\s(kapag\s.{12,170})$`, 'iu'); const AY = new RegExp(String.raw`^ang\s(?!mga\s)${NAME}\say\s(.{12,170})$`, 'iu');
const LATER = /^(when|after|before|if|because|although|as|since|once|while|until|during|in|on|at)\b/i; // "After surgeons removed it, a patient …": the comma ends a clause
const LEANS = /^(it|they|them|this|these|those|he|she)\b|\b(it|them)$/i;                               // says nothing without the sentence before it
const EMPTY = /^(include|includes|need|needs|help|helps|become|becomes|remain|remains|vary|varies|come|comes|differ|differs)\b/i;
const NO_OBJECT = /^(results? from|consists? of)\b/i;                                                    // these two explain although a preposition follows
const LOOSE = /^(before|after|into|only|from|in|on|to|at|with|by|for|(?:up|down|out)(?=\s(?:of|to|from|in|into|by|on|at)\b|$)|over|under|through|toward|towards|across|around|along|away|back|together|apart|onto|off|upward|downward|forward|backward|between|during|quickly|slowly|mostly|too|very|more|most|less|as|like|when|if|because)\b/i;

/* Verbs that explain and that question-lexicon.js does not count, and what comes behind a verb that is not on any list. */
const SAYS = /^(claims?|states?|uses?|results?|forwards?|buys?|sells?|places?|means?|shows?)$/i; const OBJECT = /^(an?|the|that|whether|how|what|only|all|every|no|one|its|their)$/i;

const keyOf = word => words(word).map(stem).join(' ');
const tidy = text => squash(text).replace(/\s*\((?:arts?|secs?|pp?)\.?\s[^)]*\)/gi, '').replace(/\.\s+(?:e\.g\.|i\.e\.).*$/i, '');
/* A name of two words and more ("decay theory", "penetration pricing") or in capitals ("TCP") is a word of the subject wherever a sentence is about it. */
const TECHNICAL = /^\p{L}{4,}(?:osers|ducers|sumers|cation|ation|osis|olysis|genesis|phase|ism)$/iu; // one word that only a subject has: "decomposers", "eutrophication"
const isName = word => { const own = words(word); return /^\p{Lu}[\p{Lu}\d-]+$/u.test(word) || own.length === 1 && TECHNICAL.test(word) && !COMMON.has(own[0]) && !PALE.has(own[0]) || own.length >= 2 && !/\d/.test(word) && !PALE.has(own[0]) && !/^(higher|lower|larger|smaller|bigger|greater|heavier|stronger|weaker|fewer)$/.test(own[0]) && own.every((w, i) => !COMMON.has(w) && !/(self|selves)$/.test(w) || i > 0 && i < own.length - 1 && /^(of|or|and|ng|sa|ni)$/.test(w))
  && !own.slice(1).some(w => (verbOf(w) || {}).form === 'past' || (verbOf(w) || {}).form === 's' && !LANG.NOUNISH.has(verbOf(w).base)); };
const isPerson = word => /^\p{Lu}[\p{Ll}’'-]+(?:\s\p{Lu}[\p{L}’'.-]*)+$/u.test(word);

/* One sentence → the words it explains: [{ word, meaning, rank }], the lowest rank being the best explanation. */
function told(text, before, known) {
  const out = []; const t = bare(tidy(text)); const own = word => known.has(keyOf(word));
  const add = (word, meaning, rank) => { const w = squash(word); const m = squash(meaning); if (words(w).every(x => COMMON.has(x) || PALE.has(x)) || words(m).length < 3 || m.length > 180 || LEANS.test(m) || /:|\s(is|are|was|were|also|often|sometimes)$/i.test(m)) return; for (const name of / or /i.test(w) ? [w.split(/ or /i).pop()] : [w]) out.push({ word: name, meaning: cap(m), rank }); };
  const that = THIS_IS.exec(t); if (that) { if (before) add(that[1], bare(before), 1); return out; }
  const called = CALLED.exec(t); if (called) add(called[2], called[1], 1); const defines = DEFINES.exec(t); if (defines) { add(defines[1], defines[2], 1); return out; }
  const word = THE_WORD.exec(t); if (word) { add(word[1], word[2], 1); return out; } const was = WAS.exec(t); if (was && isMeaning(was[2]) && (own(was[1]) || isName(was[1]) || isPerson(was[1]))) { add(was[1], was[2], 1); return out; }
  const has = ONE_HAS.exec(t); if (has) { add(has[2], has[1], 2); return out; } const may = MAY.exec(t); if (may) { add(may[1], may[2], 2); return out; }
  const beside = !/:/.test(t) && !LATER.test(t) && BESIDE.exec(t); if (beside && isMeaning(beside[2])) { let w = beside[1]; while (w && !own(w)) w = w.replace(/^\S+\s?/, ''); const last = beside[1].split(' ').pop(); if (!w && /^\p{Ll}{5,}$/u.test(last) && !verbOf(last)) w = last; if (w) add(w, beside[2], 2); }
  const joint = SPLIT.exec(t) || AND.exec(t); const rows = joint && [joint[1], joint[2]].map(c => told(c, '', known)); // "Static friction keeps …, and kinetic friction slows …": two words
  if (rows && rows[1].length) return [...out, ...rows.flat()];
  const at = AT.exec(t); if (at) { if ((own(at[1]) || isName(at[1])) && !LATER.test(at[2])) add(at[1], at[2], 3); return out; }
  const ay = AY.exec(t); if (ay) { add(ay[1], ay[2], 4); return out; }
  const general = /^an?\s/i.test(t); const parts = t.replace(/^(an?|the)\s+/i, '').split(' ');
  for (let i = 1; i <= Math.min(4, parts.length - 3); i += 1) {
    const word = parts.slice(0, i).join(' '); const rest = parts.slice(i).join(' '); const name = isName(word) || /\sor\s\p{Ll}+$/u.test(word); if (!own(word) && !name && !(general && i === 1)) continue;
    if (name && /^(is|are|cannot|can)\s/i.test(rest)) { const what = rest.replace(/^(is|are)\s/i, ''); if (!/^(an?|the|not|also|very|often|one|called|known)\s/i.test(what)) add(word, what, 5); break; } // "Void contracts have …", "Rescissible contracts are valid until …"
    const verb = /^(has|have)$/i.test(parts[i]) && name ? { form: /has/i.test(parts[i]) ? 's' : 'base' } : SAYS.test(parts[i]) || name && /[^su]s$/.test(parts[i]) && OBJECT.test(parts[i + 1]) ? { form: /s$/.test(parts[i]) ? 's' : 'base' } : verbOf(parts[i]);
    if (isPerson(word) && /[a-z]ed$/.test(parts[i])) { add(word, rest, 6); break; }
    if (!verb || !['s', 'base'].includes(verb.form) || (verb.form === 'base') !== /[^su]s$/i.test(word) && !(name && verb.form === 's')) continue;
    const when = /^(?:occurs?|happens?|exists?|arises?|develops?)\s((?:when|if|because)\s.*)$/i.exec(rest); if (when) { add(word, when[1], 2); break; }
    if (!EMPTY.test(rest) && (NO_OBJECT.test(rest) || SAYS.test(parts[i]) || !LOOSE.test(parts.slice(name && /^only$/i.test(parts[i + 1]) ? i + 2 : i + 1).join(' ')))) add(word, rest, 4); break;
  }
  return out;
}

/* facts: factsOf(sections) of question-facts.js, terms: termsOf(file, facts). → [{ word, meaning, said }] in the order of the file, each word once. */
function meaningsIn(facts, terms) {
  const known = new Set(terms.map(keyOf)); const found = new Map(); let before = null;
  facts.forEach((f, at) => {
    const same = before && before.section === f.section ? before.text : ''; before = f; if (f.kind === 'list' || f.kind === 'row') return;
    const plain = f.kind === 'term' ? { word: f.word, meaning: bare(f.meaning) } : definitionOf(f.text, { told: true });
    for (const w of plain ? [{ ...plain, meaning: bare(tidy(plain.meaning)), rank: 0 }] : told(f.text, same, known)) { const k = keyOf(w.word); const old = found.get(k); if (k && (!old || w.rank < old.rank)) found.set(k, { word: cap(w.word), meaning: cap(w.meaning), said: f.raw, rank: w.rank, at: old ? old.at : at }); }
  });
  return [...found.values()].filter(w => !words(w.word).every(x => COMMON.has(x))).sort((a, b) => a.at - b.at);
}
module.exports = { meaningsIn, keyOf };
