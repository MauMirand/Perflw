'use strict';
/* The kinds of question that can be made from a sentence of a file, without AI (ADR-015, ADR-021). One function per kind; each gives null
   when the sentence does not carry it, because no question is better than a wrong one. The right answer is what the file says. Wrong ones
   are the right one turned into its opposite, or what the file says about something else.

   understanding: why, effect, differ, way, brings, tell and teach (written answers)
   application:   kase (which idea a case belongs to)
   recall:        does, says, gap, meaning
   recognition:   truth, member, about, match, meaning
   Main process only, pure. */
const TPL = require('./question-templates');
const LANG = require('./question-language');
const { clip, cleanTitle, definitionOf, meaningOf, finder, numberIn, gapIn } = require('./question-facts');
const { OF_A_LINE } = require('./question-lists');
const { OF_A_TURN, asks } = require('./question-turns');
const { near, isRival } = require('./question-rivals');
const { standIns, likeness, plural, proper } = require('./question-reading');
const { GAP, choice, ask } = require('./question-frame');
const { squash, safe, cap, bare, hash, mixed, stem, words, stems, shares, COMMON, remembered } = LANG;

const NEITHER = 'Neither of them';
const put = (text, spot, word) => `${text.slice(0, spot.at)}${word}${text.slice(spot.at + spot.text.length)}`;
const opposite = text => { const hit = LANG.oppositeIn(text); return hit ? LANG.turned(text, hit) : ''; };

/* The right answer among whole phrases: first what is close to it (its own opposite, "does not change"), then `kin`, what the file says in
   answer to the same question about something else, then `spare`, sentences about anything else. Null when fewer than two are left; `weak`
   when a wrong answer is only ruled out by its topic. */
const FAR = 150;
function among(right, close, kin, seed, spare = []) {
  const own = squash(right).toLowerCase(); const seen = new Set([own]);
  const fits = t => { const k = squash(t).toLowerCase(); if (!k || k.length > FAR || seen.has(k) || k.includes(own) || own.includes(k)) return false; seen.add(k); return true; };
  const off = t => Math.round(Math.abs(t.length - right.length) / 25);
  const first = close.filter(Boolean).map(cap).filter(fits); const rest = rows => mixed(rows.filter(Boolean).map(cap), seed).filter(fits).sort((a, b) => off(a) - off(b));
  const good = [...first, ...rest(kin)].slice(0, 3); const wrong = good.length >= 2 ? good : [...good, ...rest(spare)].slice(0, 3);
  return own.length > FAR || wrong.length < 2 ? null : { payload: choice(cap(right), wrong, seed), weak: good.length < 2 };
}
const asked = (dimension, difficulty, prompt, found) => found && { ...ask(dimension, difficulty, prompt, found.payload), weak: found.weak };
/* "The money supply increases" → "The money supply does not change". */
const AMOUNT = /^(increase|decrease|rise|fall|raise|lower|reduce|expand|shrink|gain|lose|improve|worsen|strengthen|weaken)/;
const STILL = { s: 'does not change', base: 'do not change' };
function unmoved(text) {
  const hit = LANG.oppositeIn(text); const v = hit && hit.verb && LANG.verbOf(hit.text); return v && STILL[v.form] && AMOUNT.test(v.base) && !NOUN_BEFORE.test(text.slice(0, hit.at)) ? put(text, hit, STILL[v.form]) : '';
}
/* "a sustained rise in", "helped him rise to": no verb of its own there. */
const NOUN_BEFORE = /(\b(an?|the|to|helps?|helped|lets?|makes?|made)\s([\p{L}-]+\s){0,2})$/iu;
/* Sentences about something else; the ones in which something happens before the ones that say what a thing is. */
function elsewhere(R, fact, about) {
  const rows = R.clauses.filter(c => c.f !== fact && !shares(c.text, about)); const lively = rows.filter(c => !c.still);
  return (lively.length >= 3 ? lively : rows).map(c => c.text);
}

// ───────── understanding
/* "Dividends decrease equity. Why?" */
function why(fact, R) {
  const r = R.read.get(fact.text).why; if (!r || definitionOf(r.why) || /^so that/i.test(r.why) && definitionOf(r.what)) return null;
  const aim = /^so that /i; const reason = r.why.replace(aim, ''); const as = t => (t && aim.test(r.why) ? `So that ${R.lower(t)}` : t);
  const others = R.reasons.filter(x => x.f !== fact && !shares(x.why, r.what) && aim.test(x.why) === aim.test(r.why)).map(x => x.why.replace(aim, ''));
  return asked('understanding', 3, asks('Why', r.what, R) || `${cap(r.what)}. Why?`, among(as(reason), [as(opposite(reason))], others.map(as), fact.text, aim.test(r.why) ? [] : elsewhere(R, fact, `${r.what} ${reason}`)));
}
/* "What happens when a factory pollutes a river?" */
function effect(fact, R) {
  const e = R.read.get(fact.text).effect; if (!e) return null; const both = `${e.cause} ${e.effect}`;
  const now = t => LANG.PAST.test(t) === e.past; const others = R.effects.filter(x => x.f !== fact && !shares(x.effect, both)).map(x => x.effect).filter(now);
  return asked('understanding', 2, `What ${e.past ? 'happened' : 'happens'} ${e.joint} ${R.lower(e.cause)}?`, among(e.effect, [opposite(e.effect), unmoved(e.effect)], others, fact.text, elsewhere(R, fact, both).filter(now)));
}
/* The direction of a change, with "does not change" beside the two ways it can go. */
function way(fact) {
  const hit = LANG.oppositeIn(fact.text); const v = hit && hit.verb && LANG.verbOf(hit.text);
  if (!v || !STILL[v.form] || !AMOUNT.test(v.base) || NOUN_BEFORE.test(fact.text.slice(0, hit.at))) return null;
  return ask('understanding', 2, put(fact.text, hit, GAP), choice(hit.text, [hit.other, STILL[v.form]], fact.text));
}

/* What something does not bring about: the other direction, no change, and what the file says about things that only are so ("slopes
   downward"). What else brings something about is no wrong answer, for it may be true here too: a net loss lowers retained earnings, and it
   decreases equity. */
const causes = d => Boolean(d && !d.past && d.named == null && LANG.CAUSING.has(d.verb));
function untrue({ who, does: own, many, verb }, fact, R) {
  const turned = opposite(`${who} ${own}`); const rest = own.split(' ').slice(1).join(' ').replace(/^both\s+/i, '').replace(/\s+by\s.*$/i, '');
  const said = t => words(t).every(w => COMMON.has(w) || stems(own).has(stem(w))); // "conduct electricity" is half of "let metals conduct electricity"
  const others = mixed(R.doings.filter(x => x.f !== fact && !x.past && x.many === many && x.named == null && !LANG.CAUSING.has(x.verb) && !shares(x.does, who) && !said(x.does)).map(x => x.does), fact.text);
  const all = [...(turned.startsWith(`${who} `) ? [turned.slice(who.length + 1)] : []), ...(AMOUNT.test(verb) && rest ? [`${STILL[many ? 'base' : 's']} ${rest}`] : []), ...others];
  return [...new Set(all)].filter(t => t !== own && t.length <= FAR).slice(0, 3).map(cap);
}
/* A lone word that may be a name keeps its capital, so it stands at the start: "Oil: which one fits?" */
const doWhat = (d, R) => { const who = R.lower(d.who); return /^\p{Lu}[\p{L}-]*$/u.test(who) ? `${who}: which one fits?` : `What ${d.past ? 'did' : d.many ? 'do' : 'does'} ${who} do?`; };
/* "What does a net loss do?" */
function brings(fact, R) {
  const d = R.read.get(fact.text).doing; if (!causes(d) || !words(d.does).slice(1).some(w => !COMMON.has(w))) return null;
  const wrong = untrue(d, fact, R); return wrong.length < 2 || d.does.length > FAR ? null : ask('understanding', 2, doWhat(d, R), choice(cap(d.does), wrong, fact.text));
}

/* Two words told apart. A pair is two meanings that belong together: "operating activities" and "investing activities", or two words of
   one part that are built alike. → [{ a, b, c }], c = a third meaning for a wrong answer. */
function meaningsOf(fact) { // "A price ceiling is a legal maximum price; a price floor is a legal minimum price."
  if (fact.kind === 'term') { const d = definitionOf(fact.text); return d && d.meaning.length <= 110 ? [{ ...d, head: d.word, verb: ':', f: fact }] : []; }
  return fact.text.split(/;\s+/).map(cap).flatMap(t => {
    const d = definitionOf(t); const m = d && new RegExp(`^(.*?${safe(d.word)})\\s+(is|are|means|refers to)\\s`, 'iu').exec(t);
    return m && d.meaning.length <= 95 ? [{ ...d, head: m[1], verb: m[2], f: fact }] : [];
  });
}
function pairsOf(own, all, R) {
  const defs = own.flatMap(meaningsOf); const rest = all.flatMap(meaningsOf); const out = []; const used = new Set();
  const alike = (a, b) => a.plural === b.plural && a.verb === b.verb; const end = w => w.slice(-4).toLowerCase(); const title = x => x.f.section.title;
  const ends = w => words(w).filter((_, i, all) => !i || i === all.length - 1).map(stem); const kin = (a, b) => ends(a)[0] === ends(b)[0] || ends(a).pop() === ends(b).pop(); // "random sampling" and "convenience sampling", not "sampling error"
  const beside = (a, b) => shares(a.word, b.word) && kin(a.word, b.word) || a.f.at === b.f.at && (a.plural || end(a.word) === end(b.word) || shares(title(a), a.word) && shares(title(a), b.word));
  for (const a of defs) {
    if (used.has(a.word)) continue;
    const b = defs.find(x => x.word !== a.word && !used.has(x.word) && alike(a, x) && beside(a, x) && !shares(x.meaning, a.word) && !shares(a.meaning, x.word)); if (!b) continue;
    used.add(a.word); used.add(b.word); out.push({ a, b, c: rest.filter(x => x.word !== a.word && x.word !== b.word && alike(a, x)).sort((x, y) => near(a.word, y.word, R) - near(a.word, x.word, R))[0] });
  }
  return out.slice(0, 5);
}
const line = (x, m) => `${cap(x.head)}${x.verb === ':' ? ':' : ` ${x.verb}`} ${m.meaning.charAt(0).toLowerCase()}${m.meaning.slice(1)}.`;
const between = ({ a, b }, R) => { const say = x => (x.verb === ':' ? `“${R.lower(x.head)}”` : R.lower(x.head)); return `What is the difference between ${say(a)} and ${say(b)}?`; };
const factsIn = ({ a, b }) => [...new Set([a.f, b.f])];
function differ(pair, R) {
  const { a, b, c } = pair;
  const wrong = [`${line(a, b)} ${line(b, a)}`, ...(c ? [`${line(a, c)} ${line(b, b)}`, `${line(a, a)} ${line(b, c)}`] : ['There is no difference. Both words mean the same.'])];
  return { ...ask('understanding', 3, between(pair, R), choice(`${line(a, a)} ${line(b, b)}`, wrong, a.f.text)), facts: factsIn(pair) };
}

// ───────── recall
/* "shifts the supply curve" for one, "shift the supply curve" for many; nothing when a second verb would have to change too. */
function agreed(d, many) {
  if (d.named != null || d.past || d.many === many) return d.does;
  const [first, ...rest] = d.does.split(' '); const { base } = LANG.verbOf(first);
  return rest.some((w, i) => /^(and|or|but)$/.test(rest[i - 1] || '') && LANG.verbOf(w)) ? '' : [many ? base : LANG.third(base), ...rest].join(' ');
}
/* "What does a net loss do?", or by its verb when that says more: "What do suppliers want?" */
function does(fact, R) {
  const d = R.read.get(fact.text).doing; if (!d || causes(d)) return null; const byVerb = d.named != null;
  if (!words(d.does).slice(byVerb ? 0 : 1).some(w => !COMMON.has(w))) return null; // "Stakeholders want different things"
  const rows = R.doings.filter(x => x.f !== fact && !shares(x.who, d.who) && !shares(x.does, d.who) && (x.named != null) === byVerb && Boolean(x.past) === Boolean(d.past));
  const near = byVerb ? rows.filter(x => x.verb === d.verb) : []; const others = (near.length >= 2 ? near : rows).map(x => agreed(x, d.many));
  const start = `What ${d.past ? 'did' : d.many ? 'do' : 'does'} ${R.lower(d.who)}`;
  return asked(LANG.CAUSING.has(d.verb) ? 'understanding' : 'recall', 2, byVerb ? `${start} ${[d.verb, d.named].filter(Boolean).join(' ')}?` : doWhat(d, R), among(d.does, [opposite(d.does)], others, fact.text));
}
/* "What does the law of supply say?" */
function says(fact, R) {
  const c = R.read.get(fact.text).claim; if (!c) return null;
  const others = R.claims.filter(x => x.f !== fact).map(x => x.says);
  return asked('recall', 3, `What ${c.many ? 'do' : 'does'} ${R.lower(c.who)} say?`, among(c.says, [opposite(c.says)], others, fact.text, elsewhere(R, fact, c.who)));
}
/* "a" or "an" before the gap would tell which word fits. */
function unarticled(before, answers) {
  const m = /(^|\s)(an?)\s+$/i.exec(before);
  return !m || new Set(answers.map(a => /^[aeiou]/i.test(a))).size === 1 ? before : `${before.slice(0, m.index + m[1].length)}${m[2].charAt(0)}(n) `;
}
/* The sentence with one word or number missing. */
function gap(fact, R) {
  if (fact.kind && fact.kind !== 'sentence' || OF_A_TURN.who(fact, R)) return null; const { text } = fact; const number = numberIn(text); const spot = number || gapIn(text, R.terms); if (!spot) return null; const before = text.slice(0, spot.at);
  const others = number ? number.others : standIns(spot.text, text, R, text, 3, { plain: spot.plain, before, rank: t => near(spot.plain, t, R) }); if (others.length < 2) return null;
  const weak = !number && others.filter(t => isRival(spot.plain, t, R)).length < 2; // nobody would pick them
  const rest = text.slice(spot.at + spot.text.length + 1); // "Which of these is about 6 meters long in an adult?" asks the same as a hole at the start, and reads like a question
  if (!number && /^(the|an?)?\s*$/i.test(before) && (LANG.verbOf(rest.split(' ')[0]) || /^(is|are|was|were|has|have|can|must)\s/.test(rest)) && !LANG.LEANS.test(rest) && !/[;:]/.test(rest)) return meaningOf(fact) && sameWord(meaningOf(fact).word, spot.text) ? null : { ...ask('recall', 2, `Which of these ${bare(rest)}?`, choice(cap(spot.text), others.map(cap), text)), weak };
  return { ...ask('recall', 2, `${unarticled(before, [spot.text, ...others])}${GAP}${text.slice(spot.at + spot.text.length)}`, choice(spot.text, others, text)), weak };
}
/* A word and what it means, asked both ways. The other meanings are of the same shape where the file has enough of them: "collects numbers …"
   stands out beside "the degree to which …". */
const kindOf = (word, wide) => { const a = words(word); const b = words(wide); return a.length > b.length && b.every((w, i) => stem(w) === stem(a[a.length - b.length + i])); }; // an "independent variable" is a "variable" too
function meanings(fact, defined, R) {
  const own = meaningOf(fact); if (!own) return null; defined = defined.filter(d => !kindOf(own.word, d.word)); const shape = d => (d.line ? 1 : 0) + (/^\p{L}+(s|ing)\s/iu.test(d.meaning) && !/^(this|its)\s/i.test(d.meaning) ? 2 : 0);
  const free = mixed(defined.filter(d => !shares(d.word, own.word) && d.meaning !== own.meaning && !shares(d.meaning, own.word)), fact.text, d => d.word); const far = d => (d.at === fact.at ? 0 : 1) + (shape(d) === shape(own) ? 0 : 2) - near(own.word, d.word, R) * 0.6; // what a student could mix up with it comes first
  const kin = defined.filter(d => d.word !== own.word && d.meaning !== own.meaning && d.line && own.line && d.at === fact.at); // "independent variable" beside "dependent variable"
  const seen = new Set([own.word.toLowerCase()]); const fresh = d => { const k = d.word.toLowerCase(); return !seen.has(k) && seen.add(k); };
  const all = [...mixed(kin, fact.text, d => d.word), ...free.filter(d => !kin.includes(d)).sort((x, y) => far(x) - far(y))].filter(fresh); return all.length < 2 ? null : { own, rest: all.slice(0, 3), weak: all.slice(0, 3).filter(d => isRival(own.word, d.word, R)).length < 2 };
}
/* "What is a gene?" */
function meaning(fact, R, { defined }) {
  const m = meanings(fact, defined, R); if (!m) return null; const { own } = m; const turn = opposite(own.meaning); const close = turn && !R.told(turn) && turn.length <= 200 ? [turn] : []; const name = R.terms.find(t => t.toLowerCase() === own.word.toLowerCase()) || own.word; const short = d => clip(d.meaning, 200);
  const said = !own.line && /^((?:an?|the)\s+)?(.+?)\s+(is|are)\s(?!(?:defined|known|called)\b)/iu.exec(fact.text); const is = said && squash(said[2]).toLowerCase() === own.word.toLowerCase();
  return ask('recognition', 2, is ? `What ${said[3]} ${(said[1] || '').toLowerCase()}${name}?` : `What ${own.plural ? 'do' : 'does'} “${name}” mean?`, choice(short(own), [...close, ...m.rest.map(short)].slice(0, 3), fact.text), fact.text);
}
/* "Which word has this meaning? One version of a gene." */
function word(fact, R, { defined }) {
  const name = d => cap(R.terms.find(t => t.toLowerCase() === d.word.toLowerCase()) || d.word); // "Marketing Mix" of a title would stand out
  const m = meanings(fact, defined, R); if (!m || shares(m.own.word, m.own.meaning)) return null;
  return { ...ask('recall', 2, `Which word has this meaning? ${m.own.meaning}.`, choice(name(m.own), m.rest.map(name), `${fact.text}=`), fact.text), weak: m.weak };
}

// ───────── application: a case, and the idea it belongs to
const single = t => (plural(t) ? t.replace(/ies$/, 'y').replace(/s$/, '') : t); const bareWord = remembered(t => single(t).toLowerCase());
const sameWord = (a, b) => bareWord(a) === bareWord(b);
const lead = t => (/^(\S{1,2}|[^aeiouy\s]+)(\s|$)/i.test(t) ? t : cap(t)); // "bb" is not "Bb"
/* "Taking a bank loan. What is this an example of?" `which`: another case of the same idea makes a second question. */
function kase(fact, R, { which = 0 } = {}) {
  const c = R.read.get(fact.text).kase; if (!c || which && c.one && c.cases.length < 2) return null;
  const it = c.cases[(hash(fact.text) + which) % c.cases.length]; const has = x => x.cases.some(y => (it.length <= 3 ? y === it : sameWord(y, it)));
  const near = [...new Set(R.cases.filter(x => x.one === c.one && !sameWord(x.idea, c.idea) && !has(x)).map(x => x.idea))]; let others = mixed(near, fact.text).slice(0, 3);
  if (others.length === 1) others.push(NEITHER); // what your file puts under one heading it does not put under another
  if (!others.length && c.one) {
    const kin = R.terms.filter(t => !proper(t) && !sameWord(t, c.idea) && words(t).length <= 3 && !words(it).some(w => stems(t).has(stem(w))) && ![...stems(t)].every(w => stems(c.idea).has(w)));
    const rank = t => likeness(c.idea, t) + (shares(t, c.idea) ? 6 : 0);
    others = [...new Set(mixed(kin, fact.text).sort((a, b) => rank(b) - rank(a)).map(single))].filter(t => !sameWord(t, c.idea)).slice(0, 3);
  }
  return others.length < 2 ? null : ask('application', 2, `${lead(it)}. What is this an example of?`, choice(cap(c.idea), others.map(cap), it));
}

// ───────── recognition
/* True or false: the sentence with one word turned into its opposite, another number or another word of the file; else as it is (`copy`). */
function truth(fact, R, { defined }) {
  /* Another word makes a sentence false for sure only where the file says what the word means, or where it is a name: "you carry two copies of
     each gene" and "two alleles of each gene" are both true. */
  const known = t => proper(t) || defined.some(d => sameWord(d.word, t));
  const { text } = fact; const base = { type: 'truefalse', dimension: 'recognition', difficulty: 1, prompt: 'True or false, going by your file?' };
  const no = statement => (R.told(statement) ? null : { ...base, difficulty: 2, explanation: `Your file says: ${text}`, payload: { statement, correct: false, requireJustification: false } });
  if (fact.kind === 'list' || fact.kind === 'row') return null;
  if (fact.kind === 'term' && hash(`${text}#`) % 3) { // the meaning of another word of this part
    const kin = R.said.filter(f => f.word !== fact.word && !kindOf(fact.word, f.word) && f.at === fact.at && !shares(f.meaning, fact.word) && (f.meaning.length < fact.meaning.length * 2.5)); const [other] = mixed(kin, text, f => f.text); if (other) return no(`${cap(fact.word)}: ${other.meaning}.`);
  }
  const turn = opposite(text); if (turn) return no(turn); if (fact.kind === 'term') return { ...base, copy: true, explanation: '', payload: { statement: text, correct: true, requireJustification: false } };
  if (!LANG.UNSURE.test(text)) {
    const number = numberIn(text); if (number) return no(put(text, number, number.others[0]));
    const spot = /\b(and|or)\b/i.test(text) ? null : gapIn(text, R.terms.filter(known)); const before = spot ? text.slice(0, spot.at) : ''; // "A or B" could still hold with another word in it
    const [, w = ''] = /([\p{L}'’-]+)\s$/u.exec(before) || []; const whole = !w || COMMON.has(w.toLowerCase()) || LANG.verbOf(w) || /ly$/.test(w); // "the accounting revenue" is no word
    const [other] = spot && whole ? standIns(spot.text, text, R, `${text}?`, 1, { plain: spot.plain, before, same: true, only: known }) : [];
    if (other && hash(`${text}#`) % 2) return no(`${LANG.fixArticle(before, other)}${other}${text.slice(spot.at + spot.text.length)}`);
  }
  return { ...base, copy: true, explanation: '', payload: { statement: text, correct: true, requireJustification: false } };
}
/* "Which of these does your file count among expenses?" */
function member(fact, R) {
  const c = R.read.get(fact.text).kase; if (!c || c.one) return null; const own = `${c.idea} ${c.cases.join(' ')}`; const free = t => !shares(t, own);
  const lists = R.cases.filter(x => x.f !== fact && !x.one).flatMap(x => x.cases); const pool = [...mixed(lists.filter(free), fact.text), ...mixed(R.terms.filter(free), fact.text)];
  const others = pool.filter((t, i) => pool.findIndex(x => shares(x, t) || x === t) === i).slice(0, 3);
  return others.length < 2 ? null : ask('recognition', 1, `Which of these does your file count among ${R.lower(c.idea)}?`, choice(cap(c.cases[(hash(fact.text) + 1) % c.cases.length]), others.map(cap), fact.text));
}

/* A part of a file in a question: "the law of demand", but the part “War and exile” or “Causes”. */
const FRAME = /^(overview|introduction|summary|conclusion)$/i;
const CLAUSE = /^(what|how|why|when|where|who)\b/i; // "What a stakeholder is" does not say what its sentences share
const JOINED = /\s(and|or|&|vs\.?|versus)\s/i; // "Genotype and phenotype" is two words, not one
const GENERAL = new RegExp('^(advantages|background|benefits|causes|challenges|characteristics|conflicts|consequences|definitions?|disadvantages|effects|examples|features|functions'
  + '|history|importance|influences|key .*|principles|problems|process|properties|purposes?|reasons|results|roles?|solutions|stages|steps|structure|tasks|tools|goals|methods|elements|parts|kinds.*|types|uses|.{41,})$', 'i');
const quoted = title => words(title).slice(1).some(w => (LANG.verbOf(w) || {}).form === 's') || /\b(ang|ng|mga|bago)\b/i.test(title) || GENERAL.test(title) || JOINED.test(title) || CLAUSE.test(title) || /\s\p{Lu}\p{Ll}/u.test(title) && title.split(' ').filter(w => w.length > 3).every(w => /^\p{Lu}/u.test(w)); // “Product Life Cycle”
function partName(title, R) {
  if (quoted(title)) return `the part “${title}”`; const name = R.lower(title);
  return /^(an?|the)\s/i.test(name) || !R.withThe(title) ? name : `the ${name}`;
}
/* "Which of these is about support services?" with sentences of four parts. */
function about(fact, R, { firm }) {
  if (fact.kind === 'list' || fact.kind === 'row' || fact.half) return null; const title = cleanTitle(fact.section.title); if (TPL.isGeneric(fact.section.title) || FRAME.test(title) || CLAUSE.test(title) || shares(title, fact.text)) return null;
  const seen = new Set([fact.at]); const free = firm.filter(f => !shares(title, f.text) && !shares(title, f.section.title));
  const others = mixed(free, fact.text, f => f.text).filter(f => !seen.has(f.at) && seen.add(f.at)).slice(0, 3); if (others.length < 2) return null;
  const where = quoted(title) ? `from the part “${title}”` : `about ${partName(title, R)}`;
  return { ...ask('recognition', 3, `Which of these is ${where}?`, choice(clip(fact.text, 300), others.map(f => clip(f.text, 300)), fact.text)), weak: true };
}
/* "A Punnett square shows every pair" beside "Punnett squares" needs no thought, so the part's own name leaves its text. */
function nameless(title, text) {
  const m = new RegExp(`^(?:(?:an?|the)\\s+)?${finder(title).source}\\s+(?=\\p{L})`, 'iu').exec(text); const rest = m ? cap(text.slice(m[0].length)) : ''; // a sentence that is not about the part itself is no match
  return shares(title, rest) ? '' : rest;
}
/* Words and their meanings, or parts and what they say. */
function match(own) {
  const pairs = [];
  const add = (left, right, fact) => { if (right && pairs.length < 5 && !pairs.some(p => shares(p.left, left) || p.right === right)) pairs.push({ left: cap(left), right: clip(right.replace(/[.]$/, ''), 160), fact }); };
  for (const f of own) { const d = meaningOf(f); if (d && !shares(d.word, d.meaning)) add(d.word, d.meaning, f); }
  if (pairs.length < 4) for (const f of own) if (f.kind === 'term' && !pairs.some(p => p.fact === f) && !shares(f.word, f.meaning)) add(f.word, f.meaning, f);
  if (pairs.length < 4) for (const f of own) { const t = cleanTitle(f.section.title); if (f.kind === 'sentence' && !TPL.isGeneric(f.section.title) && !FRAME.test(t) && !JOINED.test(t) && !CLAUSE.test(t) && !pairs.some(p => p.fact === f)) add(t, nameless(t, f.text), f); }
  if (pairs.length < 3) return null; const side = (key, letter) => pairs.map((p, i) => ({ id: `${letter}${i}`, text: p[key] }));
  return { type: 'matching', dimension: 'recognition', difficulty: 2, prompt: 'Match each word with what your file says about it.', explanation: '', facts: pairs.map(p => p.fact),
    payload: { left: side('left', 'l'), right: side('right', 'r'), pairs: pairs.map((_, i) => [`l${i}`, `r${i}`]) } };
}

// ───────── written answers, checked against sentences of the file
const written = (prompt, facts, criteria) => ({ type: 'explain', dimension: 'understanding', difficulty: 3, prompt, explanation: '', facts,
  payload: { maxWords: 120, rubric: criteria.map((criterion, i) => ({ id: `c${i}`, criterion, points: 1 })) } });
const tell = (pair, R) => written(`${between(pair, R)} Explain it in your own words.`, factsIn(pair), [line(pair.a, pair.a), line(pair.b, pair.b)]);
/* "Teach it": one per part with two points or more, and the topic as a whole when it has few such parts. */
function teach(topic, own, R) {
  const out = []; const ordered = title => (/\?$/.test(title) ? `${title} Explain it` : `Explain ${partName(title, R)}`);
  const task = (title, facts) => out.push(written(`${ordered(title)} as if you teach it to a friend.`, facts.slice(0, 3), facts.slice(0, 4).map(f => (f.kind === 'row' ? `${f.name}: ${f.cells.map(c => `${c.text} (${c.head})`).join(', ')}` : f.text))));
  const parts = new Map(); for (const f of own) parts.set(f.at, [...(parts.get(f.at) || []), f]);
  for (const facts of parts.values()) { const s = facts[0].section; const title = cleanTitle(s.title); if (facts.length >= 2 && !TPL.isGeneric(s.title) && !FRAME.test(title)) task(title, facts); }
  if (out.length < 2 && own.length >= 2 && !TPL.isGeneric(topic.title)) { const firsts = [...parts.values()].map(f => f[0]); task(cleanTitle(topic.title), firsts.length >= 2 ? firsts : own); }
  return out.slice(0, 6);
}

/* For one sentence. The name becomes part of the question's id. */
const OF_A_SENTENCE = { why, effect, does, brings, way, case: kase, more: (fact, R) => kase(fact, R, { which: 1 }), member, says, meaning, word, gap, truth, about, ...OF_A_LINE, ...OF_A_TURN };

module.exports = { GAP, OF_A_SENTENCE, causes, untrue, pairsOf, differ, tell, match, teach };
