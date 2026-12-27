'use strict';
/* What a file gives to ask about (ADR-015, ADR-021): its whole sentences, the words it defines, the names and phrases it uses, and the
   places in a sentence where a word or a number can be left out. question-kinds.js makes questions from it.
   Main process only. Pure: no I/O, no clock, no chance. */
const TPL = require('./question-templates');
const LANG = require('./question-language');
const { statementsOf, termIn, isThing } = require('./question-lines');
const { isTalk } = require('./learning-intel');
const { sentencesOf: sentences } = require('./sentence-ends');
const { list, squash, safe, cap, stem, words, shares, COMMON } = LANG;

const clip = (text, max) => { const s = squash(text); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };

// ───────── sentences
/* "2.1 Punnett squares" → "Punnett squares". Slides like to shout their headings. */
function cleanTitle(title) {
  const t = TPL.cleanTitle(title); return (/\s/.test(t) ? t.length > 12 : t.length > 7) && t === t.toUpperCase() ? cap(t.toLowerCase()) : t;
}
/* A sentence that needs the one before it: "It is …", "Managers use them to …". */
const UNTOLD = new RegExp(String.raw`^(it|its|they|their|this|that|these|those|he|she|his|her|here|there|such|both|each|one|another)\b`
  + String.raw`|^\S+(\s\S+)?\s(it|they|them|this|these|those)\b`
  + String.raw`|\b(this|these|that|those)\s(work|way|reason|process|idea|theory|case|problem|method|example|forces?|kinds?|types?)\b`, 'i');
function usable(text) {
  const n = words(text).length; if (!TPL.isWhole(text)) return false;
  return !/^(how|why|what|who|which|imagine|suppose|consider|think of|remember|recall|notice|let us|let's|ask yourself|bring|submit)\b/i.test(text) && !/^(when|where)\b[^,]*$/i.test(text) && text.length >= 24 && text.length <= 230 && n >= 5 && n <= 38
    && !/\?\s*$/.test(text) && !/https?:|www\.|@|…$/.test(text) && !/^(see|refer|click|note|source|references?|copyright)\b/i.test(text)
    && (text.match(/[^\p{L}\p{N}\s.,;:'’"“”()%-]/gu) || []).length <= 4;
}
/* A word with its meaning, a list and a row of a table are short on purpose. */
const usableOf = f => (f.kind === 'sentence' ? usable(f.half && !/[.!?]$/.test(f.text) ? `${f.text}.` : f.text) : f.text.length >= 8 && f.text.length <= 260 && !/https?:|www\.|@/.test(f.text));
/* Does the notes panel show it too? Those sentences are asked about first. */
const pointsOf = section => [section.description, ...list(section.keyPoints)].filter(Boolean).map(p => squash(p).replace(/…$/, ''));
const isKey = (points, raw) => points.some(p => p.includes(raw) || raw.length > 40 && raw.includes(p));
/* The statements of a file that can carry a question, each with its section: [{ text, raw, kind, section, at, key, … }] (question-lines.js).
   A section with its whole text (`lines`) gives all of them, one without gives its description and key points. */
function factsOf(sections) {
  const out = []; const seen = new Set();
  list(sections).forEach((section, at) => {
    if (!section || TPL.isAside(section.title)) return; const whole = list(section.lines).length > 0; const points = pointsOf(section);
    const lines = whole ? section.lines : [{ kind: 'p', text: section.description }, ...list(section.keyPoints).map(text => ({ kind: 'li', text }))].filter(l => l.text).flatMap(l => sentences(l.text).map(text => ({ kind: l.kind, text })));
    const rows = statementsOf(lines.map(l => ({ ...l, text: TPL.tidy(l.text) })), section.title);
    for (const f of rows) {
      const key = words(f.text).join(' '); if (!usableOf(f) || isTalk(f.text) || seen.has(key)) continue;
      seen.add(key); out.push({ ...f, section, at, key: !whole || (f.items || [f.raw]).some(t => isKey(points, t)) });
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
  + String.raw`|^(?![\p{L}-]*(able|ible|ous|ful|less|ed|ing|ic|ical|ive|er|est|ant|ent)\s|(?:paid|given|taken|held|found|done|known|sold|bought|built|kept|left|sent|set|put|born|written|drawn|shown|seen|made|used)\s)[\p{L}-]+(\s[\p{L}-]+){0,3}\s(of|that|which|who|whose|where|made|used|with|for|in|between|from)\b`, 'iu');
/* "Ang bugtong ay isang palaisipan …": the same in Filipino. */
const AY = /^ang\s(?!mga\s)([\p{L}\p{N}][\p{L}\p{N}'’\- ]{1,40}?)\say\s((?:isang|uri|ang|anumang|mga|mahabang|maikling|maiksing)\s.{12,170})$/iu;
const IS = new RegExp(String.raw`^(?:(?:an?|the)\s+)?([\p{L}\p{N}][\p{L}\p{N}'’\- ]{1,48}?)\s+`
  + String.raw`(is defined as|are defined as|is known as|are known as|is called|are called|refers to|means|is|are)\s+(.{12,170})$`, 'iu');
/* Behind a colon or a dash: "the degree to which …", "collects numbers …", "heating a liquid …" say what a word means, "sales fall" what happens. */
function isMeaning(text) {
  if (/^\p{L}+ing\s/u.test(text) || /^\p{L}+s\s(the|an?|all|its|their|how|what|one)\s/iu.test(text) && !/^(this|its)\s/i.test(text) || (LANG.verbOf(text.split(' ')[0]) || {}).form === 's') return true;
  const m = /^(an?|the|any|every|one|two or more|part|parts|how|where|when|what|anything|something)\s(.+)$/i.exec(text); if (!m) return isThing(text) || NAMING.test(text);
  if (/^(how|where|when|what)$/i.test(m[1])) return true;
  const start = words(m[2].split(/[,;(]|\s(?:of|that|which|who|whose|where|for|in|on|at|from|with|by|to|as|into|between|among|used|made|sold)\s/i)[0]); // up to where the thing is named; a verb in it makes a sentence of it
  return !start.slice(1).some((w, i) => /^(is|are|was|were|has|have|can|will|may|must)$/.test(w) || LANG.verbOf(w) && !LANG.NOUNISH.has(LANG.verbOf(w).base) || /[^su]s$/.test(start[i]) && !/^(and|or)$/.test(w) && !/(ics|is)$/.test(start[i]) || LANG.verbOf(w) && LANG.verbOf(w).form === 's' && !/s$/.test(start[i]));
}
const bareEnd = text => text.replace(/[.!]+$/, '');
/* The same for a statement: a list and a row of a table give no meaning. */
const meaningOf = (fact, how) => (fact.kind === 'list' || fact.kind === 'row' ? null : definitionOf(fact.text, how));
function definitionOf(text, { told = false } = {}) { // told: for reading, where a meaning may use the word itself
  const line = termIn(text); if (line) return isMeaning(line.meaning) && (told || !shares(line.word, line.meaning) || /\s/.test(line.word)) ? { word: line.word, meaning: cap(line.meaning), plural: false, line: true } : null;
  const ay = AY.exec(bareEnd(text)); if (ay) return words(ay[1]).length <= 3 && (told || !shares(ay[1], ay[2])) ? { word: squash(ay[1]), meaning: cap(squash(ay[2])), plural: false } : null;
  const m = IS.exec(bareEnd(text)); if (!m) return null;
  const word = squash(m[1]); const meaning = squash(m[3]).replace(/^that (?=\S+ \S+ \S+)/i, '').replace(/,\s+(whereas|while|but)\s.*$/i, '').replace(/,\s+and\s+(?:the|an?|its)\s[^,]{3,80}?\s(?:is|are|was|were)\s.*$/i, ''); if (/\s(between|with|in|on|at|from|when|than)\s/i.test(word)) return null; // "disagreements between partners"
  if (NOT_A_WORD.test(word) || words(word).length > 4 || words(word).every(w => COMMON.has(w)) || words(meaning).length < 3) return null;
  if (/^(an?|one|some) (good |common )?examples?\b/i.test(meaning)) return null;
  if (/^(not|also|very|often|usually|always|never|only|called|used|found|made|known|enough|important)\b/i.test(meaning)) return null;
  if (!told && shares(word, meaning)) return null; // the meaning would give the word away
  if (/^(is|are)$/i.test(m[2]) && !NAMING.test(meaning)) return null; // "Metals are malleable because …" says something about metals, not what they are
  return { word, meaning: cap(meaning), plural: /^are/i.test(m[2]) };
}

// ───────── the words of a file
/* A name inside a sentence: one to three words with a capital ("Pugad Lawin", "Treaty of Paris"). Months and days are no names to learn. */
const NAME = /(?<=[\p{Ll},;:] |^The )((?:(?:El|La|Le|Al|Mt\.|St\.) )?\p{Lu}[\p{L}'’-]{2,}(?:(?: \p{Lu}\.)?(?: of| del?| la| ng)? \p{Lu}[\p{L}'’-]+){0,3})/gu;
/* "Nicolaus Copernicus argued …": two capitals at the start are a name as well. */
const OPENS = /^(\p{Lu}[\p{Ll}'’-]+(?: (?:\p{Lu}\.|da|de|del|dela|van|von|ng))*(?: \p{Lu}[\p{Ll}'’-]+){1,3})(?=\s\p{Ll})/u; const START_WORD = /^(around|today|later|during|under|until|since|near|through|throughout|within|despite|most|early|late|former|president|king|queen|saint)\b/i;
/* "the German scientist", "Art. 1305" and a common word in capitals name nothing to learn. */
const NO_NAME = (name, after) => /^(art|arts|sec|no|nos|fig|table|figure|chapter|page|part|act|phase|type)$/i.test(name) || COMMON.has(name.toLowerCase()) || LANG.PALE.has(name.toLowerCase())
  || /(man|ish|ese|ian|ican|vic|nic|rdic|ench|utch|reek|pino)$/.test(name.replace(/s$/, '')) && (/s$/.test(name) || /^\s\p{Ll}/u.test(after) && !COMMON.has(words(after)[0]) && !LANG.verbOf(words(after)[0]));
const TIME = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
/* Finds a term, also in the plural. */
const finders = new Map();
function finder(term) {
  if (finders.size > 4000) finders.clear();
  if (!finders.has(term)) {
    const parts = term.split(/\s+/).map(w => safe(w.replace(/(?<=\p{L}{3}[^aeiou]o)es$|(?<=\p{L}{3})s$/iu, '')));
    finders.set(term, new RegExp(`(?<![\\p{L}\\p{N}-])${parts.join('s?\\s+')}(?:e?s)?(?![\\p{L}\\p{N}-])`, 'giu'));
  }
  return finders.get(term);
}
/* Does the text use the word as the name of something? "sells", "because" and "long-term" would be silly answers beside "customers". */
const BEFORE_NOUN = String.raw`(?:an?|the|of|in|into|by|with|from|per|for|on|each|every|their|its|his|her|our|your|this|these|that|those|no|any|some|many|most|more|two|three|four|five|between|and|or|called)`;
function nounIn(term, all) {
  const last = term.split(' ').pop(); const alone = !term.includes(' '); if (alone && (LANG.PEOPLE.test(last) || LANG.PALE.has(last.toLowerCase()) || COMMON.has(last.toLowerCase()))) return false; const verb = LANG.verbOf(last); if (!verb && !alone) return true;
  const hits = alone && /(al|ent|ous|ive|ble|ic|er|ary)$/i.test(last) ? [...all.matchAll(finder(last))] : []; if (hits.length && hits.filter(m => isSlot(all, m.index, m[0])).length < hits.length * 0.6) return false; // "independent"
  const own = new RegExp(String.raw`(?<![\p{L}-])${verb ? BEFORE_NOUN.replace('|and|or|called', '').replace('|that', '') : BEFORE_NOUN}\s+(?:${verb ? '' : String.raw`[\p{L}-]+\s+`})?(${finder(last).source})`, 'giu');
  return [...all.matchAll(own)].some(m => isSlot(all, m.index + m[0].length - m[1].length, m[1])) || !verb && plainNoun(last);
}
const plainNoun = word => /(tion|sion|ment|ity|ness|ism|sis|ance|ence|ogy|ics|ship|hood|ist)s?$/i.test(word);
/* Short items of lists and words before a colon. They begin with a capital because their line does: where the file writes one of them small
   inside a sentence ("the duodenum"), the others of its list are no names either. */
function listed(facts, all) {
  const small = t => t.charAt(0).toLowerCase() + t.slice(1); const inside = t => new RegExp(`(?<=[^\\n.!?:,] )${safe(small(t))}(?![\\p{L}-])`, 'u').test(all);
  const groups = facts.filter(f => f.kind === 'list' && !f.long).map(f => f.items); const at = new Map(); for (const f of facts) if (f.kind === 'term') { if (!at.has(f.at)) at.set(f.at, []); at.get(f.at).push(f.word); }
  return [...groups, ...at.values()].flatMap(g => { const low = g.some(t => /^\p{Lu}\p{Ll}/u.test(t) && inside(t)) || g.some(t => /^\p{Lu}\p{Ll}+\s\p{Ll}/u.test(t)); return g.map(t => (low && !/^\p{Lu}(\p{Lu}|\d|$)/u.test(t) ? small(t) : t)); }).filter(t => words(t).length <= 3 && !LANG.verbOf(t.split(' ')[0]));
}
/* The words a gap may ask for: every word the file defines, the names of its parts, its keywords, the names in it and the phrases it
   repeats, each written as the file writes it inside a sentence ("Britain", "NADPH", "allele"). */
function termsOf(file, facts) {
  const plainly = f => f.kind !== 'list' && f.kind !== 'row'; const prose = `\n${facts.filter(plainly).map(f => f.text).join('\n')}`;
  const all = `${prose}\n${facts.filter(f => !plainly(f)).map(f => f.text).join('\n')}`; const found = new Map(); const out = new Map();
  const hits = term => {
    if (!found.has(term)) found.set(term, [...all.matchAll(finder(term))].map(m => ({ first: all[m.index - 1] === '\n' || m.index > prose.length, text: m[0] })));
    return found.get(term);
  };
  const add = (raw, most = 3) => {
    const t = squash(raw).replace(/^(an?|the)\s+/i, '').replace(/^(two|three|four|five|six|seven|eight|nine|ten)\s+/i, ''); const parts = words(t);
    if (!t || t.length < 3 || t.length > 40 || parts.length > most || !/\p{L}/u.test(t)) return;
    if (parts.every(w => COMMON.has(w) || COMMON.has(stem(w)) || w.length < 3)) return;
    const key = parts.map(stem).join(' '); if (!out.has(key)) out.set(key, t);
  };
  for (const f of facts) { const d = meaningOf(f); if (d) add(d.word); }
  for (const s of list(file.sections)) {
    if (!s || !s.title || TPL.isGeneric(s.title)) continue; const t = cleanTitle(s.title);
    if (words(t).length <= 3 && !/^overview$/i.test(t)) add(t);
    if (/\sand\s/i.test(t)) t.split(/\s+and\s+/i).forEach(add);
  }
  for (const k of list(file.keywords)) if (nounIn(squash(k), all)) add(k);
  const given = new Map(listed(facts, all).map(t => [t.toLowerCase(), t])); given.forEach(t => add(t)); // as the items of a list are written
  const spoken = f => (f.kind === 'list' || f.kind === 'row' ? '' : f.kind === 'term' ? `: ${f.meaning.charAt(0).toLowerCase()}${f.meaning.slice(1)}` : f.half ? f.text.replace(/^[^:]*:\s\S/, ': ') : f.text); // a line that begins with a capital is no name
  for (const f of facts) for (const m of spoken(f).matchAll(NAME)) if (!TIME.test(m[1]) && !NO_NAME(m[1], m.input.slice(m.index + m[0].length))) add(m[1], 5);
  for (const f of facts) { const m = !f.kind || f.kind === 'sentence' && !f.half ? OPENS.exec(f.text) : null; if (m && !COMMON.has(words(m[1])[0]) && !START_WORD.test(m[1]) && !TIME.test(m[1])) { add(m[1], 5); given.set(m[1].toLowerCase(), m[1]); } }
  const named = new Set(out.keys());
  for (const p of LANG.phrasesOf(facts.map(f => f.text))) if (nounIn(p, all)) add(p);

  const keys = [...out.keys()]; const inside = (k, test) => keys.filter(x => x !== k && out.has(x) && x.includes(' ') && test(x));
  for (const k of keys) {
    const n = hits(out.get(k)).length; if (!n) { out.delete(k); continue; } // a word the sentences never use teaches nothing
    if (k.includes(' ')) continue;
    if (/(al|ent|ous|ive|ble|ic|ed|ing)$/i.test(k) && inside(k, x => x.startsWith(`${k} `)).length) { out.delete(k); continue; } // "independent" beside "independent variable"
    // "punnett" is no word of its own when it only stands in "Punnett square", and "curve" says too little beside "demand curve" and "supply curve".
    if (inside(k, x => x.split(' ').includes(k) && hits(out.get(x)).length >= n).length || !named.has(k) && inside(k, x => x.endsWith(` ${k}`)).length > 1) out.delete(k);
  }
  const written = t => {
    const within = hits(t).filter(h => !h.first).map(h => h.text);
    const low = within.find(x => /^\p{Ll}/u.test(x)); const item = given.get(t.toLowerCase()); if (low || item) return low || item; if (within.length) return within[0]; if (/^\p{Lu}{2,}/u.test(t)) return t;
    const own = t.split(' ').filter(w => !COMMON.has(w.toLowerCase())); if (own.length < 2) return t.toLowerCase();
    const has = w => new RegExp(`(?<=[^\\n.!?:,] )${safe(w)}(?![\\p{L}-])`, 'u').test(all); // "Marketing Mix" of a title is "marketing mix", "Andres Bonifacio" is a name
    return own.some(w => has(w.toLowerCase())) && !own.some(w => /^\p{Lu}/u.test(w) && has(w)) || /\s\p{Ll}/u.test(t) ? t.toLowerCase() : t;
  };
  return [...new Map([...out.values()].map(written).map(t => [t.toLowerCase(), t])).values()];
}

// ───────── what can be left out of a sentence
/* The number that can be asked for: a year, a percentage or a count of two digits and more. → { at, text, others } */
const NUMBER = /(?<![\p{L}\p{N}.,/:-])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(%|\s?percent)?(?![\p{L}\p{N}/:-]|[.,]\d)/giu;
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)'; const MONTH_BEFORE = new RegExp(`\\b${MONTH}\\s$`, 'i'); const MONTH_AFTER = new RegExp(`^\\s(?:of\\s)?${MONTH}\\b`, 'i');
/* "(Art. 83)" is a reference and no number to learn. "R.A. No. 11210" and the day of "June 28, 1914" are only asked for when the sentence
   has no other number, and a percentage comes before a plain one. */
const REFERENCE = /\((?:arts?|secs?|sections?|articles?|pp?|nos?|ch|chapter|fig|figure|table)\.?\s$/i;
const BY_NAME = /\b(?:nos?\.|arts?\.|secs?\.|article|section|chapter|title)\s$/i;
function numbersOf(text) {
  const all = [...text.matchAll(NUMBER)].filter(m => !REFERENCE.test(text.slice(0, m.index))); const before = m => text.slice(0, m.index); const after = m => text.slice(m.index + m[0].length);
  const free = all.filter(m => !BY_NAME.test(before(m)) && !(MONTH_BEFORE.test(before(m)) && /^,?\s\d{4}\b/.test(after(m)))); const rows = free.length ? free : all;
  const shares = rows.filter(m => m[2]); return shares.length === 1 ? shares : rows;
}
function numberIn(text) {
  const all = numbersOf(text); if (all.length !== 1) return null;
  const [whole, digits, unit] = all[0]; const value = Number(digits.replace(/,/g, ''));
  const year = !unit && /^\d{4}$/.test(digits) && value >= 1000 && value <= 2100;
  if (!year && !unit && value < 10) return null;
  const month = !unit && value <= 31 && (MONTH_BEFORE.test(text.slice(0, all[0].index)) || MONTH_AFTER.test(text.slice(all[0].index + whole.length)));
  const near = month ? [value - 7, value + 6, value - 12, value + 3, value + 10, value - 4] : year ? [value - 10, value + 4, value + 12, value - 3, value + 25]
    : unit ? [value / 2, value * 2, 100 - value, value + 10, value - 10] : [value * 2, value / 2, value + 10, value * 10, value - 5];
  const write = n => `${digits.includes(',') ? n.toLocaleString('en-US') : String(n)}${unit || ''}`;
  const round = n => (Number.isInteger(value) ? Math.round(n) : Math.round(n * 10) / 10);
  const others = [...new Set(near.map(round))].filter(n => n > 0 && n !== value && (!unit || n <= 100) && (!year || n <= 2100) && (!month || n <= 30)).slice(0, 3).map(write);
  return others.length >= 2 ? { at: all[0].index, text: whole, others } : null;
}
/* A word can only be taken out, or exchanged, where a name ends: "equilibrium" in "equilibrium price" is half a name. */
function isSlot(text, at, found) {
  const [, next, after = ''] = /^[^\S\n]+([\p{L}\p{N}'’-]+)(?:\s+([\p{L}\p{N}'’-]+))?/u.exec(text.slice(at + found.length)) || [];
  if (/^\p{Lu}/u.test(found) && /^(of|ng|de|del|da|van|von)$/.test(next) && /^\p{Lu}/u.test(after)) return false; // "Bangko Sentral" in "Bangko Sentral ng Pilipinas"
  if (!next || COMMON.has(next.toLowerCase()) || /ly$/.test(next)) return true;
  const verb = LANG.verbOf(next); if (!verb) return /^\p{Lu}/u.test(found) && !/^\p{Lu}/u.test(next);
  // "shares" in "harvest shares paid as rent" is no verb, "shifts" in "the curve shifts to the right" is one.
  return !LANG.NOUNISH.has(verb.base) || COMMON.has(after.toLowerCase()) && !/^(is|are|was|were|of|and|or)$/i.test(after);
}
/* "Copernicus" in "Nicolaus Copernicus", "Exchange Commission" in "Securities and Exchange Commission". */
function halfName(before, found) {
  const m = /(?:^|[\s“"(])(\p{Lu}[\p{L}'’-]*\.?)\s$/u.exec(before); if (m && !COMMON.has(m[1].toLowerCase()) && !/^(under|during|around|after|before)$/i.test(m[1])) return true;
  return /\s/.test(found) && /\p{Lu}[\p{L}'’-]+\s(and|of|for|&)\s$/u.test(before);
}
/* The place a gap goes to: the longest word of the file in the sentence that stands there once. → { at, text, plain } */
function gapIn(text, terms) {
  let best = null; const low = text.toLowerCase();
  for (const term of terms) {
    if (!low.includes(term.slice(0, Math.max(3, term.indexOf(' ') < 0 ? term.length - 3 : term.indexOf(' ') - 3)).toLowerCase())) continue; // quicker than the search below
    const hits = [...text.matchAll(finder(term))]; if (hits.length !== 1) continue;
    const at = hits[0].index; const [found] = hits[0];
    const before = text.slice(0, at); if (/\b(can|could|may|might|must|shall|should|will|would|to|not|cannot)\s$/i.test(before) && LANG.verbOf(found)) continue; // "that the brain can store"
    if (at > 0 && /^\p{Lu}/u.test(found) && halfName(before, found)) continue;
    if (!isSlot(text, at, found) || shares(found, text.slice(0, at) + text.slice(at + found.length))) continue;
    const score = words(found).length * 10 + found.length - (at === 0 ? 4 : 0);
    if (!best || score > best.score) best = { at, text: found, plain: at === 0 ? term : found, score };
  }
  return best;
}

module.exports = { clip, sentences, cleanTitle, UNTOLD, usable, factsOf, definitionOf, meaningOf, TIME, finder, termsOf, numberIn, gapIn, isMeaning };
