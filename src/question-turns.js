'use strict';
/* Questions that turn a sentence around (ADR-029): who does this, when does this happen, what if it were the other way round, which of the
   two, and small cases with numbers the file does not have. Whoever only remembers the look of a sentence cannot answer them. Like
   question-kinds.js: one function per kind, null when the sentence does not carry it. Main process only, pure. */
const LANG = require('./question-language');
const { near, isRival } = require('./question-rivals');
const { ask, choice } = require('./question-frame');
const { finder, meaningOf } = require('./question-facts');
const { cap, bare, hash, mixed, words, stems, stem, shares, verbOf, COMMON, LEANS } = LANG;

const plural = w => /[^s]s$/i.test(w) && !/(ics|sis|us)$/i.test(w) || /^(bacteria|villi|people|children|men|women)$/i.test(w);
const unarticled = t => t.replace(/^(an?|the)\s+/i, '');
const same = (a, b) => words(a).map(stem).join(' ') === words(b).map(stem).join(' ');
const because = fact => `Your file says: ${fact.text}`;
/* The word of the file that a piece of text names, or ''. */
const termFor = (text, R) => { const t = unarticled(text); return R.terms.find(x => same(x, t)) || (R.defined.find(d => same(d.word, t)) || {}).word || ''; };

// ───────── a statement as a question
const AUX = /^(.{2,70}?)\s(is|are|was|were|can|must|will|should)\s(.{3,})$/i;
/* "When" + "the money supply increases" → "When does the money supply increase?"; '' when the sentence is not built that simply. */
/* Not for a lone word that may be a name: "Barter is inefficient. Why?" keeps its capital where it can have one. */
const TIMELESS = /^(spread|cut|put|set|let|hit|read|cost|split|shut)$/; // "ideas spread": now or then?
function asks(word, clause, R) {
  const t = bare(clause); const m = AUX.exec(t); if (/^\p{Lu}[\p{L}-]*$/u.test(R.lower((LANG.doingIn(`${t}.`) || {}).who || (m || [])[1] || ''))) return '';
  if (m && !/[,;:]/.test(m[1]) && !m[1].split(' ').slice(1).some(w => /^(that|which|who|when|if|and)$/i.test(w) || (verbOf(w) || {}).form === 's')) return `${word} ${m[2].toLowerCase()} ${R.lower(m[1])} ${m[3]}?`;
  const d = m ? null : LANG.doingIn(`${t}.`); if (!d || d.says.length < 6 || d.many && TIMELESS.test(d.verb) || /\s(and|or)\s\p{L}+s\s/u.test(d.says)) return ''; const [, ...rest] = d.says.split(' ');
  return `${word} ${d.past ? 'did' : d.many ? 'do' : 'does'} ${R.lower(d.who)} ${d.verb} ${rest.join(' ')}?`;
}

// ───────── who does this
/* "Which of these protects the stomach wall?" Words that do the same by the file are no wrong answers. */
function who(fact, R) {
  const d = (R.read.get(fact.text) || {}).doing; if (!d) return null; const name = termFor(d.who, R); if (!name || shares(name, d.says) || LEANS.test(d.says) || words(d.says).length < 3) return null;
  const own = [...stems(d.says)].filter(w => !COMMON.has(w)); const alsoDoes = t => R.sentences.some(s => s !== fact.text && finder(t).test(s) && own.filter(w => stems(s).has(w)).length >= Math.max(2, own.length * 0.6));
  const others = mixed(rivalsFor(name, R, { many: true }), fact.text).filter(t => !shares(t, d.says) && !alsoDoes(t)).sort((a, b) => near(name, b, R) - near(name, a, R)).slice(0, 3);
  return others.length < 2 ? null : ask('recall', 2, `Which of these ${d.says}?`, choice(cap(name), others.map(cap), `${fact.text}who`));
}
function rivalsFor(name, R, { many = null } = {}) {
  const pool = [...R.terms, ...R.defined.map(d => d.word)]; const seen = new Set();
  return pool.filter(t => { const k = words(t).map(stem).join(' '); return !seen.has(k) && seen.add(k); }).filter(t => !shares2(t, name) && isRival(name, t, R) && (many == null || plural(t.split(' ').pop()) === plural(name.split(' ').pop())));
}
/* "policy rate" and "interest rate" may stand side by side, "interest" and "interest rate" not. */
const shares2 = (a, b) => { const x = words(a).map(stem); const y = words(b).map(stem); return x.every(w => y.includes(w)) || y.every(w => x.includes(w)); };

// ───────── when does this happen
/* "When does the money supply increase?" */
function cause(fact, R) {
  const e = (R.read.get(fact.text) || {}).effect; if (!e || !/^(when|if|once)$/.test(e.joint) || shares(e.effect, e.cause) && !LANG.oppositeIn(e.cause)) return null;
  const turned = turn(e.cause); const others = mixed(R.effects.filter(x => x.f !== fact && x.past === e.past && !shares(x.effect, e.effect)).map(x => ({ t: x.cause, at: x.f.at })), fact.text, x => x.t).sort((a, b) => Math.abs(a.at - fact.at) - Math.abs(b.at - fact.at)).map(x => x.t);
  const wrong = [...(turned ? [turned] : []), ...others].slice(0, 3); if (wrong.length < 2) return null; const when = t => `When ${R.lower(t)}`;
  return ask('understanding', 3, asks('When', e.effect, R) || `“${cap(bare(e.effect))}.” When ${e.past ? 'did' : 'does'} this happen?`, choice(when(e.cause), wrong.map(when), `${fact.text}when`), because(fact));
}
const turn = text => { const hit = LANG.oppositeIn(text); return hit ? LANG.turned(text, hit) : ''; };

// ───────── the other way round
const MORE = /^(higher|lower|larger|smaller|greater|more|less|fewer|faster|slower|stronger|weaker|longer|shorter|buys?|sells?)$/i;
const LIMITED = /\b(only|too|constant|than|about|below|above|until|between|\d+)\b/i; // "falls below 7.35" says nothing about a rise
const moves = text => { const t = `so ${text}`; const hit = LIMITED.test(text) ? null : LANG.oppositesIn(t).find(h => h.verb || MORE.test(h.text)); return hit ? LANG.turned(t, hit).slice(3) : ''; };
/* "A higher reserve requirement reduces the amount that banks can lend" → "What would a lower reserve requirement do?" */
function flip(fact, R) {
  const r = R.read.get(fact.text) || {}; const e = r.effect; const why = `${because(fact)} The other way round, the opposite follows.`;
  if (e && !e.past) {
    const from = moves(e.cause); const to = moves(e.effect); if (!from || !to || R.told(to) && R.effects.some(x => x.f !== fact && x.effect === to)) return null;
    return ask('application', 3, `What should happen ${e.joint} ${R.lower(from)}?`, choice(cap(to), [cap(e.effect), 'Nothing changes'], `${fact.text}flip`), why);
  }
  const d = r.doing; if (!d || d.past || !/\s/.test(d.who)) return null; const parts = words(d.who); if (!parts.some(w => MORE.test(w) && LANG.OPPOSITE.has(w))) return null;
  const from = moves(R.lower(d.who)); const to = moves(d.says); if (!from || !to) return null;
  return ask('application', 3, `What should ${/^(an?|the)\s/i.test(from) || d.many ? '' : 'a '}${from} do?`, choice(cap(plain(to)), [cap(plain(d.says)), d.many ? 'Change nothing' : 'Changes nothing'], `${fact.text}flip`), why);
}
const plain = t => bare(t);

// ───────── which of the two
const SPLIT = /^(.{12,150}?)(?:,\s+(?:whereas|while|but|and)|\s+(?:whereas|while))\s+(.{10,150})$/i;
/* A clause that starts with a word of the file: { name, says }. */
function clauseOf(text, R) {
  const t = bare(text); const parts = t.split(' ');
  const verbs = []; for (let i = 1; i <= Math.min(6, parts.length - 2); i += 1) if (verbOf(parts[i]) || /^(is|are|was|were|has|have|can|must)$/i.test(parts[i])) verbs.push(i);
  for (const i of [...verbs.filter(n => termFor(parts.slice(0, n).join(' '), R)), ...verbs.slice(0, 1)]) {
    const name = parts.slice(0, i).join(' '); if (termFor(name, R) || isThing(name)) return { name: unarticled(R.lower(name)), says: parts.slice(i).join(' ').replace(/^(\S+) (also|therefore|however|then) /i, '$1 ') };
  }
  return null;
}
const isThing = name => { const all = words(unarticled(name)); return all.length <= 3 && all.length >= 1 && !LEANS.test(name) && !/^(when|if|under|in|on|at|by|for|after|because|the first|others?|some|many|most)\b/i.test(name) && !COMMON.has(all[all.length - 1]); };
/* "Which of the two has value of its own: commodity money or fiat money?" */
function either(fact, R) {
  if (fact.kind && fact.kind !== 'sentence' || fact.half) return null; const m = SPLIT.exec(bare(fact.text)); if (!m || LANG.UNSURE.test(fact.text)) return null;
  const a = clauseOf(m[1], R); const b = clauseOf(m[2], R); if (!a || !b || same(a.name, b.name) ) return null;
  const free = x => !LEANS.test(x.says.replace(/\bits own\b/i, '')) && words(x.says).length >= 2 && !shares(x.says, a.name) && !shares(x.says, b.name) && !/,/.test(x.says); const fit = [a, b].filter(free); if (!fit.length) return null;
  const it = fit[hash(`${fact.text}two`) % fit.length]; const [x, y] = [a.name, b.name].map(R.lower);
  return ask('understanding', 2, `Which of the two ${it.says}: ${x} or ${y}?`, { options: [cap(x), cap(y), 'Both of them', 'Neither of them'].map((text, i) => ({ id: 'abcd'[i], text })), correct: [it === a ? 'a' : 'b'], multiple: false }, because(fact));
}

// ───────── small cases with numbers of their own
const BOUND = /\b(above|over|more than|greater than|below|under|less than|lower than)\s(\d+(?:\.\d+)?)(?=[\s%°]|$)/i; const UP = /^(above|over|more|greater)/i;
const tidy = (n, like) => { const places = (String(like).split('.')[1] || '').length; return n.toFixed(places); };
/* "A pulse of 120 beats per minute. What is this called?" */
function measure(fact, R) {
  const own = meaningOf(fact); const m = own && BOUND.exec(own.meaning); if (!m) return null; const up = UP.test(m[1]); const value = tidy(Number(m[2]) * (up ? 1.2 : 0.8), m[2]); if (value === m[2]) return null;
  const fits = d => { const b = BOUND.exec(d.meaning); return b && (UP.test(b[1]) ? Number(value) > Number(b[2]) : Number(value) < Number(b[2])); };
  const others = mixed(R.defined.filter(d => !same(d.word, own.word) && isRival(own.word, d.word, R) && !fits(d)), fact.text, d => d.word).map(d => d.word).slice(0, 3);
  return others.length < 2 ? null : ask('application', 2, `${own.meaning.replace(BOUND, `of ${value}`)}. What is this called?`, choice(cap(own.word), others.map(cap), `${fact.text}case`), because(fact));
}
const RANGE = /^(\d+(?:\.\d+)?)\s?(?:to|-|–)\s?(\d+(?:\.\d+)?)\s?(\D{0,40})$/;
/* "Pulse rate: 125 beats per minute. How does this compare with the normal range?" */
function range(fact) {
  if (fact.kind !== 'row') return null; const c = fact.cells.find(x => /\b(range|normal|limits?)\b/i.test(x.head) && RANGE.test(x.text)); if (!c) return null;
  const [, low, high, unit] = RANGE.exec(c.text); const span = Number(high) - Number(low); if (!(span > 0)) return null; const way = hash(fact.text) % 3; const like = low.length > high.length ? low : high;
  const value = tidy(way === 0 ? Number(high) + span * 0.6 : way === 1 ? Math.max(Number(low) - span * 0.6, Number(low) / 2) : Number(low) + span / 2, like); const rows = ['It is too high', 'It is too low', 'It is inside the range'];
  return ask('application', 2, `${cap(fact.name)}: ${value}${/^[%°]/.test(unit) ? '' : ' '}${bare(unit)}. How does this compare with the ${c.head.toLowerCase()}?`, { options: rows.map((text, i) => ({ id: 'abc'[i], text })), correct: ['abc'[way]], multiple: false }, `Your file says: ${fact.name}, ${c.head.toLowerCase()} ${c.text}.`);
}
const PART = String.raw`((?:\p{L}+\s){0,2}\p{L}+)`; const SUM = new RegExp(String.raw`(?:^|\bthat\s)(?:the\s)?${PART}\s(?:equals?|is equal to)\s(?:the\s)?${PART}\s(plus|minus|times|multiplied by|divided by)\s(?:the\s)?${PART}$`, 'iu');
const SIGN = { plus: (a, b) => a + b, minus: (a, b) => a - b, times: (a, b) => a * b, 'multiplied by': (a, b) => a * b, 'divided by': (a, b) => a / b };
/* "Net force = 40 and mass = 8. Acceleration = ?" Asked for the first or for one of the parts. */
function formula(fact) {
  if (fact.kind && fact.kind !== 'sentence') return null; const m = SUM.exec(bare(fact.text)); if (!m || LEANS.test(m[0])) return null; const [, all, one, sign, two] = m; const op = sign.toLowerCase(); const seed = hash(fact.text);
  const y = 2 + (seed % 7); const x = op === 'divided by' ? y * (3 + (seed % 5)) : y + 3 + (seed % 9); const z = SIGN[op](x, y); const back = seed % 2 === 0;
  const [given, asked, right] = back ? [[[all, z], [two, y]], one, x] : [[[one, x], [two, y]], all, z]; const [[, p], [, q]] = given;
  const wrong = [...new Set([p + q, Math.abs(p - q), p * q, p / q, right + y, right * 2].filter(n => Number.isInteger(n) && n > 0 && n !== right))].slice(0, 3); if (wrong.length < 2) return null;
  return ask('application', 3, `${given.map(([name, n], i) => `${i ? name.toLowerCase() : cap(name)} = ${n}`).join(' and ')}. ${cap(asked)} = ?`, choice(String(right), wrong.map(String), `${fact.text}sum`), because(fact));
}

module.exports = { asks, rivalsFor, OF_A_TURN: { who, cause, flip, either, measure, range, formula } };
