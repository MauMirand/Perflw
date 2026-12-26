'use strict';
/* Drawings that need no small picture (ADR-027), for a topic that the pictures of pictograms.js know nothing about. They are made of
   boxes, dots, a line and the sentence's own words, so they never run out. Pure and without AI, and nothing is left out of a sentence
   that would change what it says: one that does not fit stays without a drawing.

     count   { n, text, pic, whole }              so many of something               "The OSI model has seven layers"
     range   { from, to, unit, whole }            from here to there on a line       "A normal pulse is 60 to 100 beats per minute"
     versus  { items: [{ text, said }] }          two things next to each other      "A stack removes the last item", "A queue removes the first item"
     link    { from: thing, verb, to: thing }     who does what, as in a mind map    "Gas pressure → pushes → magma upward" */
const { COMMON, squash, bare, cap, words, stems, verbOf, OPPOSITE } = require('./question-lexicon');

const MOST = Object.freeze({ who: 40, rest: 52, words: 9 });
/* More verbs than the question maker asks about: here a sentence is only shown, not asked. */
const MORE = new Set(['ache adjust advance advise aim align appoint argue arise arrange ask assess assign assist assume avoid ban bend bind blend boil bond bounce breathe burn calculate call capture cast catch challenge charge check',
  'claim classify climb close code collapse color command comment communicate complete compose compress concern conclude condemn confirm conserve constitute consume contract correct cost count crash criticize cross deal debate decay decline',
  'decompose deepen delay demand deny derive design detect differ differentiate diffuse disappear discuss display dissolve distinguish distribute dominate double draw dry echo elect embody emerge emit emphasize encode endure enforce engage',
  'enhance enjoy enlarge enrich erode erupt escape establish evolve exceed excite exclude execute exercise expect experience explore expose face fail fall favor favour fear feature feed feel fire fit flee float focus forbid forward free freeze',
  'fuse gather glow grant greet guarantee guard hang harm hear hide highlight honor illustrate imagine imitate impose inspect inspire install insert insist integrate intend interact interpret introduce invent invert isolate issue judge',
  'justify kick label launch leave lengthen like locate lock look love manipulate map mark marry match mix mobilize model monitor motivate multiply name narrate negotiate nominate note observe oppose orbit order originate overcome overlap paint',
  'lie go carve attend handle sound use arrive belong bear beat carve drop knock load ride roll sail shoot smell steer step stretch sweep trace vote wave weave','penetrate persuade play point possess pour practice praise pray precede predict prefer press presume proceed process prohibit project propose prove publish punish quote radiate rank reach realize reason recall recommend reconstruct recover',
  'recruit redirect refer refine reform refuse reinforce relate relax rely remember remind remove renew repeat reproduce rescue reside resolve restore restrict retain reverse review revolve reward rotate rub rule satisfy scatter schedule seal search',
  'secure see seek seem select sense shape shine shorten sing sit sleep smooth sort speak specify spin spoil squeeze stand state stay steal stick strike structure struggle study suggest suit surround survive suspend swell swim symbolize taste tell',
  'think threaten tighten touch translate treat trust try twist understand undergo unify update urge value verify view violate visit wait walk warm warn wash watch wear weigh widen worry wrap yield'].join(' ').split(' '));
const plural = w => /(?<![su])s$/i.test(w) || /^(people|children|men|women|bacteria|data|police|criteria|phenomena|muscles|lenses|nurses)$/i.test(w);
const OUTSIDE = /\b(it|they|them|this|these|those|he|she|we|you|i|such|here|there(?! (?:is|are|was|were)\b)|above|below|following)\b/i; // points at something that is not in the drawing
const HALF = /\b(of|in|on|at|by|to|from|and|or|for|with|as|a|an|the|than|that|which)$/i;
const HELP = /^(can|cannot|could|may|might|must|should|will|would|does|do|did)$/i; const ADVERB = /^(also|often|usually|always|never|only|then|generally|sometimes|directly|mainly|still|not|easily|slowly|quickly)$/i;

/* The words in front of the verb: a short name, not the end of another thought. */
function whoOf(text) {
  const t = squash(text).replace(/^(?:an?|the)\s+/i, ''); const own = words(t);
  if (!t || t.length > MOST.who || own.length > 6 || OUTSIDE.test(t) || HALF.test(t) || /[;:()"“”?!]|,(?!.*\band\b)/.test(t)) return '';
  return /^(in|on|at|by|to|from|with|for|as|if|when|because|while|after|before|during|although|there|what|how|why|where|who|which|that|not|both|let|and|but|or|so|under|over|between|about|most|many|some|one)\b/i.test(t) || own.every(w => COMMON.has(w)) || /\b(that|which|who|when|if|because|is|are|was|were|has|have|can|cannot|could|may|might|must|should|will|would|does|do|did|not)\b/i.test(t) ? '' : cap(t);
}
/* What comes after it, whole. */
function restOf(text) {
  const t = squash(text); const own = words(t);
  return !t || t.length > MOST.rest || own.length > MOST.words || OUTSIDE.test(t) || HALF.test(t) || /[;:()"“”?!]/.test(t) || own.every(w => COMMON.has(w)) ? '' : t;
}
const BE = /^(.{2,60}?)\s+((?:is|are|was|were)(?:\s+(?:not|also|often|usually|always|never|only))?|means?|refers? to|stands? for|ay)\s+(.{3,90})$/i;
/* What goes with the verb: "adds up", "hangs from", "is made of". */
const WITH = /^((?:(?:made|cast|built|held|kept|\p{Ll}{3,}(?:ed|en))\s+(?=(?:of|in|on|by|to|from|into|with|at)\s))?(?:(?:up|down|out|off|away|back)\s+)?(?:(?:of|on|by|to|from|into|with|for|under|over|against|through|between)\s+)?)(\S.*)$/u;
const startOf = (parts, i) => { let from = i; while (from > 1 && (ADVERB.test(parts[from - 1]) || HELP.test(parts[from - 1]))) from -= 1; return from; };
/* A sentence in three: who, the verb, the rest. Null when it is not surely that. */
function clauseOf(said) {
  const t = bare(said).replace(/^(?:however|therefore|thus|also|for example|in general),\s*/i, ''); const parts = t.split(' '); if (parts.length < 3 || /[:;]/.test(t)) return null;
  const hits = [];
  for (let i = 1; i < Math.min(parts.length - 1, 9); i += 1) {
    if (/^(is|are|was|were|has|have|had|ay)$/i.test(parts[i])) { if (/^ha/i.test(parts[i])) hits.push({ from: startOf(parts, i), at: i }); break; }
    if (!/^\p{Ll}+$/u.test(parts[i]) || HELP.test(parts[i])) continue;
    const from = startOf(parts, i); const helped = parts.slice(from, i).some(p => HELP.test(p));
    const verb = verbOf(parts[i], MORE); if (!verb || from === 0) continue; const before = parts[from - 1].replace(/,$/, ''); const many = plural(before) || parts.slice(0, from).includes('and');
    if (/^(an?|the|of|in|on|at|by|to|from|for|with|and|or|than|as|its|their|his|her|no|every|each)$/i.test(before) || !(helped || (verb.form === 's' ? !plural(before) : verb.form === 'base' ? many : !/^by$/i.test(parts[i + 1])))) continue;
    hits.push({ from, at: i, noun: verb.form !== 'past' && !helped });
  }
  const make = (who, verb, rest) => { const [, more = '', what] = WITH.exec(rest) || [null, '', rest]; const w = whoOf(who); const r = restOf(what); return w && r ? { who: w, verb: squash(`${verb} ${more}`).toLowerCase(), rest: r } : null; };
  const be = BE.exec(t); const beAt = be ? be[1].split(' ').length : Infinity;
  if (hits.length > 1 && hits[1].from === hits[0].at + 1 && hits[0].noun) return null; // "Harvest shares reduce income": which one is the verb?
  if (hits.length && hits[0].from < beAt) { const h = hits[0]; return make(parts.slice(0, h.from).join(' '), parts.slice(h.from, h.at + 1).join(' '), parts.slice(h.at + 1).join(' ')); }
  return be ? make(be[1].replace(/^(?:ang|si|ang mga|mga)\s+/i, m => (/^ay$/i.test(be[2]) ? '' : m)), be[2], be[3]) : null;
}

// ───────── numbers
const NUMBER = Object.freeze({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }); const NUM = `${Object.keys(NUMBER).join('|')}|[2-9]|1[0-2]`;
const UNIT = /^(times?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|decades?|centuries|percent|per|degrees?|meters?|metres?|feet|inches|miles?|kilo\w*|kg|grams?|liters?|litres?|million|billion|thousand|hundred|dollars?|pesos?|or|to|and|of|more|less|other|others|the|different)\b/i;
const HAS = new RegExp(String.raw`^(.{2,44}?)\s+(?:has|have|had|consists? of|holds?|contains?|includes?|comprises?|uses?|(?:is|are) made (?:up )?of|(?:is|are) divided into|there are)\s+((?:about|at most|at least|exactly|only|up to|around)\s+)?(${NUM})\s+(.{3,60})$`, 'i');
const STARTS = new RegExp(String.raw`^(?:the\s+)?(${NUM})\s+(.{3,30})$`, 'i'); const TAIL = /\s+(?:built|made|on|in|that|which|who|from|for|with|per|at|between|and|called|known|to|when|where|as)\b.*$|,.*$/i;
const nOf = w => NUMBER[w.toLowerCase()] || Number(w);
const nounOf = text => { const t = bare(text).replace(TAIL, ''); return !UNIT.test(t) && words(t).length <= 4 && t.length <= 30 && plural(words(t).find((w, i, all) => all[i + 1] === 'of') || words(t).pop() || '') ? t : ''; };
function countIn(text, title) {
  const t = bare(text); const m = HAS.exec(t); if (m) { const noun = nounOf(m[4]); const whole = whoOf(m[1]); return noun && whole ? { n: nOf(m[3]), text: cap(`${m[2] || ''}${m[3]} ${noun}`), noun, whole } : null; }
  const c = clauseOf(t); const s = c && STARTS.exec(c.who); const noun = s && nounOf(s[2]); return noun ? { n: nOf(s[1]), text: cap(`${s[1]} ${noun}`), noun, whole: whoOf(title) } : null;
}
const RANGE = /^(.{2,44}?)\s+(?:is|are|ranges?|lies?|varies|vary|takes?|lasts?|measures?|runs?)\s+(?:about\s+|around\s+|usually\s+)?(?:from\s+|between\s+)?(\d{1,6}(?:\.\d+)?)\s*(%|°C|°F)?\s*(?:to|and|–|-)\s*(\d{1,6}(?:\.\d+)?)\s*(%|°C|°F|\p{L}[\p{L}\s]{1,28})?$/iu;
function rangeIn(text) {
  const m = RANGE.exec(bare(text)); if (!m) return null; const whole = whoOf(m[1]); const [from, to] = [Number(m[2]), Number(m[4])]; const unit = squash(m[5] || m[3] || '');
  return whole && unit && from < to && !(from >= 1000 && to <= 2100) && !/\b(of|and|or|that|which|when)\b/i.test(unit) ? { from: m[2], to: m[4], unit, whole } : null;
}

// ───────── two things next to each other
const IS = /^(is|are|was|were|ay)$/; const same = v => v.replace(/^(are|was|were)\b/, 'is').replace(/^(\S+?)s\b/, '$1'); const said = c => cap(IS.test(c.verb) ? c.rest.replace(/^an?\s+/i, '') : `${c.verb} ${c.rest}`);
const near = (a, b, least = 1) => { const x = stems(a); const y = [...stems(b)]; return y.some(s => x.has(OPPOSITE.get(s))) || y.filter(s => x.has(s) && !COMMON.has(s)).length >= least; };
function versusOf(rows, title = '') {
  for (let i = 0; i + 1 < rows.length && i < 4; i += 1) {
    const [a, b] = [clauseOf(rows[i]), clauseOf(rows[i + 1])]; if (!a || !b || a.who.toLowerCase() === b.who.toLowerCase() || same(a.verb) !== same(b.verb)) continue;
    if (near(a.who, b.who) && a.who.split(' ').pop() !== b.who.split(' ').pop()) continue; // "derivative" and "derivative of position" are no two sides
    const named = [a, b].every(c => near(c.who, title)) && !near(a.who, b.who, 2); const alike = a.who.split(' ').length > 1 && a.who.split(' ').pop().toLowerCase() === b.who.split(' ').pop().toLowerCase();
    if (named || alike || near(a.rest, b.rest, IS.test(a.verb) ? 2 : 1)) return { items: [a, b].map(c => ({ text: c.who, said: said(c) })) };
  }
  return null;
}
/* "Rationalists trust reason, while empiricists trust the senses" is both in one sentence. */
const versusIn = text => { const t = bare(text); const rows = t.split(/,?\s+(?:while|whereas)\s+|;\s*|,\s+but\s+/i); if (rows.length !== 2) return null; const [a, b] = rows.map(clauseOf); return a && b && (/\b(while|whereas)\b/i.test(t) || same(a.verb) === same(b.verb)) && a.who.toLowerCase() !== b.who.toLowerCase() ? { items: [a, b].map(c => ({ text: c.who, said: said(c) })) } : null; };
const linkIn = text => { const c = clauseOf(text); return c && { from: c.who, verb: c.verb, to: cap(c.rest) }; };

module.exports = { countIn, rangeIn, versusIn, versusOf, linkIn, clauseOf };
