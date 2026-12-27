'use strict';
/* What the question maker reads in a sentence (ADR-021): the reason, what follows from what, what something does, a case of an idea, a word
   with an opposite. Every reader returns null for a sentence that does not clearly have what it looks for: no question is better than a
   wrong one. Main process only. Pure: no I/O, no clock, no chance. */
const LEX = require('./question-lexicon');
const { squash, safe, cap, bare, mixed, stem, words, shares, COMMON, PALE, DOING, NOUNISH, NAMED, VAGUE, verbOf, PAST, OPPOSITE, DIRECTION } = LEX;

/* "A central bank also acts as …": the small word points at a sentence that a question does not show. */
const alone = text => text.replace(/(?<=^|\s)(also|therefore|however|thus|hence|moreover|furthermore),?\s(?=\S)/gi, '');
/* A text that leans on the sentence before it. */
const LEANS = /\b(it|its|they|them|their|this|these|those|he|she|his|her|such)\b/i;
const plain = text => !LEANS.test(text) && !/[;?…]/.test(text);
const short = (text, n = 3) => words(text).length < n;
const plural = word => /[^s]s$/i.test(word) && !/(ics|sis|us)$/i.test(word);

// ───────── why, and what follows from what
/* "Metals are malleable because layers of ions can slide" and "Layers of ions can slide, so metals are malleable" → { what, why }. */
function reasonIn(text) {
  const t = bare(text); let m; let out = null;
  if ((m = /^(.{12,120}?),?\s+because\s+(?!of\b)(.{12,130})$/i.exec(t))) out = { what: m[1], why: m[2] };
  else if ((m = /^(.{12,110}?),?\s+so that\s+(.{8,120})$/i.exec(t))) out = { what: m[1], why: `so that ${m[2]}` };
  else if ((m = /^(.{12,120}?),\s+so\s+(?!that\b)(.{10,110})$/i.exec(t))) out = { what: m[2], why: m[1] };
  if (!out || short(out.what) || short(out.why) || !plain(out.what)) return null;
  if (/\b(because|so that)\b/i.test(out.what) || /\b(not|only|mainly|partly|even|just)$/i.test(out.what)) return null; // two reasons, or "not because …"
  return LEANS.test(out.why) && !/^so that/.test(out.why) ? null : { what: squash(alone(out.what)), why: squash(alone(out.why)) };
}
const acts = text => /\b(is|are|was|were|has|have|had|can|does|do|gets?|becomes?)\b/i.test(text) || PAST.test(text) || text.split(' ').slice(1).some(w => verbOf(w));
/* "When X, Y" and "Y when X" → { joint: 'when', cause, effect, past }. */
function effectIn(text) {
  const t = bare(text); let m; let joint; let cause; let effect;
  if ((m = /^(when|if|once|after)\s+(.{8,100}?),\s+(?:then\s+)?(.{10,130})$/i.exec(t))) [, joint, cause, effect] = m;
  else if ((m = /^(.{8,110}?)\s+(when|if|once)\s+([^,]{10,100})(?:,.*)?$/i.exec(t)) && acts(m[3])) [, effect, joint, cause] = m;
  else return null;
  if (!plain(cause) || !acts(cause) || /,/.test(cause) || /^\p{L}+(ed|en|ing)\b/iu.test(cause) || LEANS.test(effect.split(' ')[0]) || short(cause) || short(effect)) return null;
  if (/\b(even|especially|not|except|and|or|of|by|is|are)$/i.test(effect) || /\bonly\b/i.test(effect) || /\b(when|if|because)\b/i.test(`${cause} ${effect}`)) return null; // "is widest when …" stops too early
  cause = alone(cause); effect = alone(effect); return { joint: joint.toLowerCase(), cause, effect, past: PAST.test(effect) && !/\b(is|are|has|have|can|will|may)\b/i.test(effect) };
}

// ───────── what something does
const START = new RegExp('^(you|we|i|he|she|there|here|one|each|every|some|many|most|all|both|when|if|after|before|because|while|although|under|in|on|at|by|for|with|without'
  + '|to|as|from|during|above|below|around|by|until|since|near|through|throughout|within|despite|today|later|recently|soon|finally|about)$', 'i'); // no name of a thing starts like this
const OTHER_VERB = /^(is|are|was|were|has|have|had|can|could|may|might|must|will|would|should|do|does|did|that|which|who|when|if|because|to|not|never|cannot)$/i;
const LATE = /^(usually|often|also|always|generally|mainly|mostly|directly|normally|then|still|only|sometimes)$/i;
const NO_NAME = /^(a|an|the|of|in|and|or|to|for|by|with|from|on|at|its|their|very|more)$/i;
/* Is the verb at `parts[i]` the one that says what the words before it do? It must agree with them. */
function isDoing(parts, i, verb, many) {
  const own = parts.slice(0, i).filter(p => !LATE.test(p)); const next = parts[i + 1]; const after = verbOf(next);
  if (/,$/.test(own[own.length - 1]) || NO_NAME.test(own[own.length - 1]) || /^(that|when|if|because|as|and|or|is|are|than|like|such)$/i.test(next)) return false;
  if (verb.form === 'past') return !after && !/^(by|in|on|at|as|from|to|with|for|into)$/i.test(next); // "the oxygen released by …" does nothing
  if (many !== (verb.form === 'base')) return false;
  if (verb.form === 'base') return true;
  // "The statement of cash flows explains", "High harvest shares paid": a noun that looks like a verb.
  return !(after && after.form !== 'past' && !COMMON.has(next)) && !(NOUNISH.has(verb.base) && own.length > 1 && !/^(a|an|the)$/i.test(own[0]));
}
/* "An improvement in technology usually shifts the supply curve to the right" → { who, verb, many, does, named, past }.
   `named`: the small word of a verb that is asked for by name ("depend": "on"), else null. */
/* "Energy flows in one direction, but matter is recycled": the second half is about something else. A list ("water, salt, and air") stays. */
const firstHalf = t => t.replace(/,\s+(but|and)\s(.*)$/i, (all, joint, rest) => (/^but$/i.test(joint) || rest.split(' ').slice(1, 5).some(w => /^(is|are|was|were|has|have|can)$/i.test(w) || (verbOf(w) || {}).form === 's' && !NOUNISH.has((verbOf(w) || {}).base)) ? '' : all));
function doingIn(text) {
  const t = firstHalf(bare(text).replace(/,?\s+(because|when|if|while|although|whereas|unless|until|so that|so)\s.*$/i, '')); const parts = t.split(' ');
  if (/[:;]/.test(t) || START.test(parts[0])) return null;
  for (let i = 1; i < Math.min(parts.length - 1, 11); i += 1) {
    if (OTHER_VERB.test(parts[i])) return null;
    const verb = /^\p{Ll}+$/u.test(parts[i]) ? verbOf(parts[i]) : null; const own = parts.slice(0, i).filter(p => !LATE.test(p)); if (!verb) continue; if (!own.length) return null;
    const joined = own.includes('and') && !/^(a|an|the)\b/i.test(own[0]);
    const inside = own.findIndex((w, k) => k > 0 && /^(of|in|for|with|from|on|at|by|near|between|to)$/i.test(w)); const last = own[(inside > 0 ? inside : own.length) - 1]; // "the amount of money customers pay": the amount pays nothing
    const many = plural(last) || joined || /^(people|children|men|women|bacteria|data|police)$/i.test(last);
    if (!isDoing(parts, i, verb, many)) continue;
    if (verb.form === 'base' && NOUNISH.has(verb.base) && parts.slice(i + 1, i + 4).some(w => (verbOf(w) || {}).form === 's')) continue; // "the data link layer moves frames"
    if (VAGUE.has(verb.base)) return null;
    const who = parts.slice(0, i).filter((p, k) => !(k === i - 1 && LATE.test(p))).join(' '); const says = parts.slice(i).join(' '); let does = parts.slice(i).join(' '); let named = null;
    if (Object.hasOwn(NAMED, verb.base)) {
      named = NAMED[verb.base]; const rest = parts.slice(i + 1); if (named && rest.shift() !== named) return null;
      if (rest.some((w, k) => rest[k - 1] === 'and' && verbOf(w))) return null; // "contains … and stores …" is two answers
      does = rest.join(' ');
    }
    return LEANS.test(who) || short(does, 2) || does.length > 120 || !plain(does) ? null : { who, verb: verb.base, many, does, says, named, past: verb.form === 'past' };
  }
  return null;
}
/* "The law of demand states that …" → { who, many, says }. */
function claimIn(text) {
  const m = /^(.{6,70}?)\s+(?:states?|says?|holds?|argues?|claims?|shows?|suggests?)\s+that\s+(.{20,210})$/i.exec(bare(text));
  if (!m || LEANS.test(m[1]) || /,/.test(m[1])) return null;
  return { who: m[1], many: plural(m[1]) && !/^the law/i.test(m[1]), says: squash(m[2]).replace(/^,\s*/, '') };
}

// ───────── an idea and its cases
const AND = /\s*,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+/i;
/* The parts of "A, B and C". Nothing when a part is a whole clause. */
function itemsOf(text) {
  const rows = bare(text).split(AND).map(x => squash(x).replace(/^(?:an?|the)\s+/i, '')).filter(Boolean);
  const isName = r => words(r).length <= 4 && r.length >= 2 && !/\b(is|are|was|were|has|have|can|that|which|who|when|to)\b/i.test(r);
  return rows.length >= 2 && rows.every(isName) ? rows : [];
}
const re = (...parts) => new RegExp(parts.join(''), 'iu'); const raw = String.raw;
const NOUNS = raw`((?:[\p{L}-]+\s){0,2}[\p{L}-]+s)`; const LIKE = raw`(?:such as|for example|e\.g\.|like),?\s+`; const OPEN = raw`(?:,\s*|\s*\(\s*)`;
// "Taking a bank loan is an example of a financing activity"
const EXAMPLE = re(raw`^(.{4,90}?)\s+(?:is|are)\s+(?:an?\s+)?(?:\p{L}+\s)?examples?\s+of\s+(?:an?\s+|the\s+)?`,
  raw`([\p{L}][\p{L}\s-]{2,50}?)(?:\s+(?:in|on|at|because|where|when|for|that|which)\b.*)?$`);
// "Homozygous means two of the same allele, such as BB or bb": the example at the end belongs to the word at the start.
const AT_END = re(raw`^(?:an?\s+|the\s+)?([\p{L}][\p{L}'’-]*(?:\s[\p{L}'’-]+){0,3}?)\s+(?:is|are|means|refers to)\s+[^,(]{8,120}?`, OPEN, LIKE, raw`([^,()]{2,60}?)\)?$`);
// "Mammals, such as whales and bats, feed their young with milk"
const INSIDE = re(raw`^((?:\p{L}+\s){0,3}?\p{L}+s)`, OPEN, LIKE, raw`([^()]{2,60}?)(?:\)|,(?=\s+\p{L}+\s(?!and\b|or\b)[^,]*$))\s*,?\s+\p{L}`);
// "Expenses such as rent and salaries", "Internal stakeholders include employees, managers and owners", "Rent and wages are the main costs"
const LISTS = [re(raw`(?:^|[\s,])`, NOUNS, raw`,?\s+(?:such as|for example|like|including)\s+(.{5,140})$`),
  re(raw`^(?:the\s+|main\s+|some\s+|common\s+)*`, NOUNS, raw`\s+(?:include|are)\s*:?\s+(.{5,140})$`)];
const LIST_FIRST = re(raw`^(.{8,140}?)\s+are\s+(?:the\s+|all\s+|main\s+|two\s+|three\s+|four\s+|five\s+)*(?:(?:examples|types|kinds|parts|forms)\s+of\s+)?`, NOUNS, '$');
/* → { idea, cases, one }. `one`: cases the sentence calls examples; else the parts of a list. */
function caseIn(text) {
  const t = bare(text); let m = EXAMPLE.exec(t); if (m && !LEANS.test(m[1]) && words(m[2]).length <= 4) return { idea: m[2], cases: [m[1]], one: true };
  m = AT_END.exec(t) || INSIDE.exec(t);
  if (m && !LEANS.test(m[1]) && !COMMON.has(m[1].split(' ').pop().toLowerCase())) {
    const [, idea] = m; const cases = squash(m[2]).split(AND).filter(c => c && words(c).length <= 4 && !LEANS.test(c) && !shares(c, idea));
    if (cases.length) return { idea: idea.replace(/^(some|many|most|all|the)\s+/i, ''), cases, one: true };
  }
  let [, of, parts] = LISTS[0].exec(t) || LISTS[1].exec(t) || []; if (!of) [, parts, of] = LIST_FIRST.exec(t) || []; if (!of) return null;
  const name = squash(of).split(' '); const last = name[name.length - 1]; const idea = name.filter(w => w === last || !COMMON.has(w.toLowerCase())).join(' '); const cases = itemsOf(parts);
  return cases.length >= 2 && !COMMON.has(last.toLowerCase()) && !LEANS.test(parts) && !cases.some(c => shares(c, idea)) ? { idea, cases, one: false } : null;
}

// ───────── a word with an opposite
/* A sentence with one of these could still be true with the opposite in it. */
const UNSURE = /\b(may|might|could|sometimes|not|no|never|neither|nor|without|cannot|unless|either|whether|except|\p{L}+n['’]t)\b/iu;
/* Is the word at this place used in another meaning than the pair's? "the fall of Rome", "give rise to", "current" as in water. */
function elseMeant(w, before, after) {
  if (w === 'fall') return /\b(the|in|this)\s$/i.test(before);
  if (w === 'rise') return /\b(the|a|give|gives|gave)\s$/i.test(before);
  if (w === 'fell' || w === 'late') return /\b(and|in)\s$/i.test(before);
  if (w === 'demand' || w === 'supply') return !/^\s+(curves?|for|of)\b/.test(after);
  if (w === 'lost') return !/^\s+(the|an?|its|their|his|her|\d)\b/.test(after); // "sends lost segments again"
  if (w === 'current') return !/^\s+(assets?|liabilit)/.test(after);
  if (w === 'variable' || w === 'fixed') return !/^\s+(costs?|rates?|inputs?|expenses?|capital|overhead|income|prices?|assets?)\b/.test(after); // "the variable that is measured" has no opposite
  if (w === 'high') return /^\s+school/i.test(after);
  if (/^(fail|succeed)/.test(w)) return /^\s+to\b/.test(after); // nobody "succeeds to pay"
  return w === 'lower' && /\b(to|can|will)\s$/.test(before) && !/^\s+(the|a|prices?|costs?)\b/.test(after);
}
/* The words whose opposite makes the sentence false for sure, in the order they stand: [{ at, text, other, verb }]. */
function oppositesIn(text) {
  if (UNSURE.test(text)) return []; const all = words(text); const hits = [];
  for (const m of text.matchAll(/[\p{L}][\p{L}-]*/gu)) {
    const w = m[0].toLowerCase(); const other = OPPOSITE.get(w); if (!other || all.includes(other) || all.filter(x => x === w).length > 1) continue; // both sides, or twice
    if (m.index === 0 ? !/^(above|below|directly|indirectly)$/.test(w) : m[0] !== w) continue; // the first word names what the sentence is about; a capital is a name
    if (elseMeant(w, text.slice(0, m.index), text.slice(m.index + w.length))) continue;
    hits.push({ at: m.index, text: m[0], other: m[0] === w ? other : cap(other), verb: DIRECTION.has(w) });
  }
  return hits;
}
const oppositeIn = text => mixed(oppositesIn(text), text, h => h.text).sort((a, b) => b.verb - a.verb)[0] || null;
/* "a" or "an", whichever the next word asks for. */
const fixArticle = (before, next) => before.replace(/(^|\s)(an?)(\s+)$/i, (_, a, art, b) => `${a}${art.charAt(0)}${/^[aeiou]/i.test(next) ? 'n' : ''}${b}`);
const turned = (text, hit) => fixArticle(text.slice(0, hit.at), hit.other) + hit.other + text.slice(hit.at + hit.text.length);

// ───────── the words a file is about
const NOUN_BEFORE = /^(a|an|the|of|in|its|their|each|every|no|by|from|to|with|and|or|between|for|two|three|on|into|as|this|any|per)$/i;
const BOTH = /^(demand|supply)$/i; // nouns here, though they are verbs or one of a pair
/* A name cannot end with this word. */
function endsNoName(w) {
  if (BOTH.test(w)) return false; const verb = verbOf(w);
  return COMMON.has(w) || COMMON.has(stem(w)) || /(ly|ed)$/.test(w) || (verb ? !NOUNISH.has(verb.base) && (verb.form !== 'base' || DOING.has(w)) : false)
    || OPPOSITE.has(w) && !/^(surplus|shortage|profit|loss|buyer|seller|debit|credit)/.test(w);
}
/* Names of things a file uses again and again ("demand curve", "equilibrium price", "shortage"): runs of up to three words that stand in it
   twice or more, and at least once where only a noun can stand. */
function phrasesOf(texts) {
  const found = new Map();
  for (const text of texts) {
    const parts = String(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*|[^\s\p{L}\p{N}]/gu) || [];
    for (let i = 0; i < parts.length; i += 1) {
      for (let size = 1; size <= 3 && i + size <= parts.length; size += 1) {
        const run = parts.slice(i, i + size); const last = run[size - 1]; if (!/^\p{L}/u.test(last) || last.length < 3 || endsNoName(last.toLowerCase())) break;
        const key = run.map(stem).join(' '); const next = (parts[i + size] || '.').toLowerCase(); const row = found.get(key) || { n: 0, left: 0, right: 0, text: run.join(' '), size };
        row.n += 1; if (i === 0 || NOUN_BEFORE.test(parts[i - 1])) row.left += 1; if (!/^\p{L}/u.test(next) || COMMON.has(next) || verbOf(next)) row.right += 1;
        if (i > 0 && !/^\p{Ll}/u.test(row.text)) row.text = run.join(' '); found.set(key, row);
      }
    }
  }
  const vague = r => r.size === 1 && (PALE.has(stem(r.text)) || /(ic|al|ive|ous|able|ible|ful|less|ing|ary)$/i.test(r.text));
  const rows = [...found].filter(([, r]) => r.n >= 2 && r.left && r.right && !vague(r));
  const inLonger = ([key, r]) => rows.some(([k, x]) => x.size > r.size && ` ${k} `.includes(` ${key} `) && x.n >= r.n);
  return rows.filter(row => !inLonger(row)).sort((a, b) => b[1].size - a[1].size || b[1].n - a[1].n).slice(0, 60).map(([, r]) => r.text);
}

module.exports = { ...LEX, LEANS, UNSURE, plain, reasonIn, effectIn, doingIn, claimIn, caseIn, itemsOf, oppositeIn, oppositesIn, turned, fixArticle, phrasesOf };
