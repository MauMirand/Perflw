'use strict';
/* What can be drawn of a sentence (ADR-026): not only what it is about (picture-words.js) but how the things in it belong together.
   Pure and without AI. Every reader returns null for a sentence that does not clearly say what it looks for: no drawing is better than a
   wrong one. The words in a drawing are the file's own, short ones only; a longer thing is not cut down to fit.

     turn   { by, from: [thing], to: [thing] }      what goes in, what comes out          "uses ATP and NADPH to make sugar"
     cause  { from: thing, to: thing }              one thing moves another, up or down   "When the price rises, the quantity demanded falls"
     parts  { whole: thing, items: [thing] }        a whole and what belongs to it        "Expenses include rent, salaries and electricity"
     join   { items: [thing], whole: thing }        several things act on one             "Taxes and technology shift the supply curve"
     curve  { lines, shift, gap }                   demand, supply, and where they meet
     sum    { items: [thing], signs: [sign] }       a small calculation                   "Assets = liabilities + equity"
     share  { part, text }                          a share of a whole                    "25%", "two thirds of each house"
     time   { items: [{ year, pic, text }] }        years in their order
     road   { items: [{ pic, text }], ring }        steps, in a ring when they come round          "egg → larva → pupa → adult"
     pair   { items: [thing, thing] }               the two sides of a title              "Dominant and recessive"
     scene  { place, pics }                         a place with what it is about in it

   thing = { text, pic, way }, way = 'up' | 'down' | ''. concept-art.js draws them. */
const { pictureOf, WEAK } = require('./picture-words');
const { caseIn } = require('./question-language');
const { placeOf } = require('./scene-choice');
const { sentences } = require('./question-maker');
const { COMMON, squash, bare, cap, words, verbOf } = require('./question-lexicon');

const flat = t => (Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('') : String(t || ''));
const LEANS = /\b(it|its|they|them|this|these|those|he|she|his|her|such|which|that|who|whose|not|no|never)\b/i;
const CLAUSE = /\b(is|are|was|were|has|have|had|can|could|will|would|may|must|does|do|did|when|if|because|while|than)\b/i;
const MOST = Object.freeze({ words: 4, letters: 30, items: 5 });

// ───────── one thing
/* "the price of a good" → "Price of a good"; null when it is no short name. */
function nameOf(text) {
  const t = bare(squash(text)).replace(/^(?:(?:an?|the|their|its|some|many|more|most|both|all|main|any|each|every|several|other)\s+)+/i, '').replace(/^(?:amount|process|use|help) of\s+/i, '');
  const own = words(t); if (!t || t.length > MOST.letters || !own.length || own.length > MOST.words || LEANS.test(t) || CLAUSE.test(t) || /[;:()"“”?!]/.test(t)) return '';
  if (own.every(w => COMMON.has(w)) || /\b(of|in|on|at|by|to|from|and|or|for|with|as|a|an|the)$/i.test(t) || /^(of|in|on|at|by|to|from|and|or|for|with|as|there|only|usually|often)\b/i.test(t)) return '';
  return cap(t);
}
const thing = (text, way = '') => { const name = nameOf(text); return name ? { text: name, pic: pictureOf(name), way } : null; };
const all = rows => (rows.length && rows.every(Boolean) ? rows : null);
/* "carbon dioxide, water and light" → things. Nothing when one of them is no short name. */
function things(text) {
  const rows = bare(squash(text)).split(/\s*,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+/i).filter(Boolean); if (rows.length > MOST.items) return null;
  return all(rows.map(r => thing(r)));
}
/* A drawing explains when it shows something: at least half of its things have a picture, and not the same one twice. */
const shown = rows => { const pics = rows.map(r => r.pic).filter(Boolean); return pics.length * 2 >= rows.length && pics.length > 0; };
function apart(rows, not = []) {
  const used = [...not]; return rows.map(r => { const pic = r.pic && used.includes(r.pic) ? pictureOf(r.own || r.text, { not: used }) : r.pic; if (!pic || used.includes(pic)) return { ...r, pic: '' }; used.push(pic); return { ...r, pic }; });
}

// ───────── up and down
const UP = String.raw`rises?|rose|increases?|increased|grows?|grew|goes up|went up|climbs?`; const DOWN = String.raw`falls?|fell|decreases?|decreased|drops?|dropped|declines?|declined|goes down|went down|shrinks?`;
const MOVES = new RegExp(String.raw`^(.{3,60}?)\s+(?:usually\s+|also\s+|then\s+|generally\s+|often\s+)?(?:(${UP})|(${DOWN}))$`, 'i');
const MORE = /^(?:an?\s+)?(?:(higher|more|rising|larger|greater|bigger|increased)|(lower|less|fewer|falling|smaller|reduced))\s+(.{3,40})$/i;
const CHANGE = /^(?:an?\s+|the\s+)?(?:(rise|increase|growth)|(fall|decrease|drop|decline|reduction))\s+in\s+(?:the\s+)?(.{3,40})$/i;
/* "the quantity demanded falls", "higher wages", "a rise in demand" → a thing with its way. */
function moving(text) {
  const t = bare(squash(text)); let m = MOVES.exec(t); if (m) return thing(m[1], m[2] ? 'up' : 'down');
  m = MORE.exec(t) || CHANGE.exec(t); return m ? thing(m[3], m[1] ? 'up' : 'down') : null;
}
const LIFTS = /\b(increases?|raises?|boosts?)\b/i;
const cut = text => text.replace(/\s+(?:by|because|when|if|so|while|but|during|after|before|as)\s.*$/i, '').replace(/,.*$/, '');
function causeIn(text) {
  const t = bare(text); const even = t.replace(/,\s*other things (being )?equal$/i, '');
  let m = /^(?:when|if|as)\s+([^,;]{6,60}),\s+(?:then\s+)?([^,;]{6,60})$/i.exec(even) || (/^([^,;]{6,60}?)\s+(?:when|if|as)\s+([^,;]{6,60})$/i.exec(even) || []).map((x, i, r) => (i === 1 ? r[2] : i === 2 ? r[1] : x));
  if (m && m[1]) { const from = moving(m[1]); const to = moving(m[2]); if (from && to) return { from, to }; }
  m = /\bthere is an?\s+([^,;]{3,30}),\s+which\s+(?:pushes|drives)\s+(?:the\s+)?([^,;]{3,30}?)\s+(up|down)$/i.exec(even); if (m) { const from = thing(m[1]); const to = thing(m[2], m[3].toLowerCase()); if (from && to) return { from, to }; }
  m = /^([^,;]{3,60}?)\s+(?:usually\s+|also\s+|directly\s+)?(increases?|raises?|boosts?|decreases?|reduces?|lowers?)\s+(.{3,90})$/i.exec(even);
  if (m && !words(m[1]).some(w => /^(to|and|but|or|helps?|can|may|will)$/.test(w))) { const from = moving(m[1]) || thing(m[1]); const to = thing(cut(m[3]), LIFTS.test(m[2]) ? 'up' : 'down'); if (from && to) return { from, to }; }
  m = /^([^,;]{3,60}?)\s+(?:usually\s+|often\s+)?(?:causes?|leads? to|results? in|brings? about)\s+(.{3,90})$/i.exec(even);
  if (m) { const from = moving(m[1]) || thing(m[1]); const end = cut(m[2]); const to = moving(end) || thing(end); if (from && to) return { from, to }; }
  return null;
}

// ───────── what goes in, what comes out
const MAKE = String.raw`(?:make|build|produce|form|create|give)s?`; const END = String.raw`(?=\s+(?:from|for|in|by|through|with|during|because|when|as|at|on|using|while)\b|,\s*(?:releas|giv|produc|mak|leav)ing\b|\s+(?:and|but)\s+(?:release|give|store|produce)s?\b|[.;]|$)`;
const re = source => new RegExp(source, 'i');
const USES = re(String.raw`^(.*?)\b(?:uses?|using|takes? in|absorbs?|combines?)\s+(.{2,70}?)\s+(?:to|and)\s+${MAKE}\s+(.{2,60}?)${END}`);
const FIXES = re(String.raw`^(.*?)\b(?:uses?|using)\s+(.{2,50}?)\s+to\s+(?:fix|turn|convert|change)\s+(.{2,50}?)\s+into\s+(.{2,50}?)${END}`);
const INTO = re(String.raw`^(.*?)\b(?:converts?|turns?|transforms?|changes?)\s+(.{2,60}?)\s+into\s+(.{2,60}?)${END}`);
const SPLIT = re(String.raw`^(.{2,40}?)\s+(?:is|are)\s+(?:split|broken down)(?:,?\s+(?:releasing|giving|producing)|\s+into)\s+(.{2,60}?)${END}`);
const GIVES = re(String.raw`^(.{0,40}?)\s*\b(?:produces?|releases?|makes?|creates?)\s+(.{2,60}?)${END}`);
const FROM = re(String.raw`\bfrom\s+(.{2,60}?)${END}`); const OUT = /(?:,\s*|\band\s+)(?:releas|giv|produc)(?:ing|es?)\s+(?:off\s+)?(.{2,40}?)(?=[.,;]|$)/i;
/* Who does it: the words in front of the verb, or the title above when a slide leaves them out. */
function whoOf(before, title) {
  const b = squash(before).replace(/\b(can|to|also|then|usually|first)$/i, '').trim(); if (!b) return thing(title);
  const tail = /(?:\bin which|\bwhere|\bthat|\bhow)\s+(.{2,30})$/i.exec(b); return thing(tail ? tail[1] : b) || (tail || /\band$/i.test(before.trim()) ? thing(title) : null);
}
function turnIn(text, title) {
  const t = bare(text); let m; let by; let from; let to; const plus = (rows, find) => { const hit = find.exec(t); const more = hit && things(hit[1]); return more ? [...rows, ...more] : rows; };
  if ((m = FIXES.exec(t))) { by = whoOf(m[1], title); from = things(`${m[2]}, ${m[3]}`); to = things(m[4]); }
  else if ((m = USES.exec(t))) { by = whoOf(m[1], title); from = things(m[2]); to = things(m[3]); if (from && to) from = plus(from, FROM); if (to) to = plus(to, OUT); }
  else if ((m = INTO.exec(t))) { by = whoOf(m[1], title); from = things(m[2]); to = things(m[3]); }
  else if ((m = SPLIT.exec(t))) { from = things(m[1]); to = things(m[2]); }
  else if ((m = GIVES.exec(t)) && !/\b(that|which|when|to|by|of|be)$/i.test(m[1])) { const who = whoOf(m[1], title); to = things(m[2]); from = who && [who]; const raw = FROM.exec(t); const stuff = raw && things(raw[1]); if (stuff) { by = who; from = stuff; } if (!to || !to.some(x => x.pic)) return null; }
  if (!from || !to || from.length + to.length > MOST.items + 1 || (by && [...from, ...to].some(x => x.text.toLowerCase() === by.text.toLowerCase()))) return null;
  return { by: by || null, from, to };
}

// ───────── a whole and its parts, many things and one
const MADE = /^(.{3,50}?)\s+(?:consists? of|(?:is|are) made (?:up )?of|contains?|(?:is|are) (?:divided|split) into|(?:also\s+)?needs?|(?:have|has) (?:two|three|four|five) (?:parts|types|kinds|stages|branches|layers):?)\s+(.{5,120})$/i;
const ACTS = /^(.{8,120}?)\s+(?:shift|affect|influence|determine|limit|shape)s?\s+(?:the\s+)?(?:whole\s+)?(.{3,40})$/i;
function partsIn(text) {
  const t = bare(text).replace(/^.*;\s*/, ''); const listed = caseIn(text);
  if (listed && !listed.one) { const whole = thing(listed.idea); const items = things(listed.cases.join(', ')); if (whole && items && items.length >= 2) return { whole, items }; }
  const m = MADE.exec(t); if (!m) return null; const whole = thing(m[1]); const items = things(m[2].replace(/^(?:two|three|four|five)\s+(?:parts|types|kinds):?\s+/i, '')); return whole && items && items.length >= 2 ? { whole, items } : null;
}
function joinIn(text) { const m = ACTS.exec(bare(text)); if (!m || /\bbut\b/i.test(text)) return null; const items = things(m[1]); const whole = thing(m[2]); return whole && items && items.length >= 3 ? { items, whole } : null; }

// ───────── demand and supply, sums and shares
function curveIn(text, title) {
  const t = `${text}`; const side = /\bsupply curve\b/i.test(t) ? 'supply' : /\bdemand curve\b/i.test(t) ? 'demand' : '';
  const shift = side && /\b(?:shifts?|moves?)\s+(?:the\s+)?(?:whole\s+)?(?:supply|demand)\s+curve\b(?:\s+to the (left|right))?/i.exec(t);
  if (shift && !/\bnot a shift\b/i.test(t)) return { lines: [side], shift: (shift[1] || 'right').toLowerCase(), sure: Boolean(shift[1]) };
  if (side && /\bslopes?\s+(?:down|up)wards?\b/i.test(t)) return { lines: [side] };
  const gap = /\b(above|below)\s+(?:the\s+)?equilibrium\b.*\b(surplus|shortage)/i.exec(t); if (gap) return { lines: ['demand', 'supply'], gap: gap[2].toLowerCase() };
  return /\bequilibrium\b/i.test(`${title} ${t}`) && /quantity demanded\b.*\bequals?\b.*quantity supplied|demand (?:and|meets|equals) supply/i.test(t) ? { lines: ['demand', 'supply'] } : null;
}
const SIGN = { plus: '+', '+': '+', minus: '−', '-': '−', '−': '−', '–': '−', times: '×', x: '×', '×': '×', '*': '×', 'multiplied by': '×', 'divided by': '÷', '÷': '÷', '/': '÷' };
function sumIn(text) {
  const t = bare(text); let m = /^(.{2,40}?)\s+(?:is|are) what (?:remains|is left) after\s+(.{3,40}?)\s+(?:is|are) (?:subtracted|taken away|deducted) from\s+(.{3,40})$/i.exec(t);
  if (m) { const rows = all([thing(m[1]), thing(m[3]), thing(m[2])]); return rows ? { items: rows, signs: ['=', '−'] } : null; }
  m = /^(.{2,40}?)\s*(?:=|\bequals?\b|\bis equal to\b)\s*(.{3,90})$/i.exec(t); if (!m) return null;
  const parts = m[2].split(/\s+(plus|minus|times|multiplied by|divided by|[+−–×*÷/x-])\s+/i); if (parts.length < 3 || parts.length > 7) return null;
  const rows = all([thing(m[1]), ...parts.filter((_, i) => i % 2 === 0).map(p => thing(p))]); return rows ? { items: rows, signs: ['=', ...parts.filter((_, i) => i % 2).map(p => SIGN[p.toLowerCase()])] } : null;
}
const PART = { 'one half': [1, 2], half: [1, 2], 'one third': [1, 3], 'two thirds': [2, 3], 'one quarter': [1, 4], 'a quarter': [1, 4], 'three quarters': [3, 4], 'one fifth': [1, 5], 'two fifths': [2, 5] };
function shareIn(text) {
  let m = /(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)\s?(?:%|percent\b|per cent\b)/i.exec(text); if (m) return { part: Number(m[1].replace(',', '.')) / 100, text: `${m[1]}%` };
  m = /\b(one half|half|one third|two[- ]thirds|one quarter|a quarter|three quarters|one fifth|two fifths) of\b/i.exec(text); if (!m) return null; const key = m[1].toLowerCase().replace('-', ' '); return { part: PART[key][0] / PART[key][1], text: cap(key) };
}

// ───────── written with arrows
/* "Light energy → chemical energy" and "carbon dioxide + water → glucose + oxygen" are a turn, three or more in a row a road. */
function arrowsIn(text, title) {
  const rows = bare(text.replace(/^[^:→⇒➔]{3,40}:\s*/, '')).split(/\s*(?:→|⇒|➔|-->|->|=>)\s*/); if (rows.length < 2) return null;
  if (rows.length === 2) { const [from, to] = rows.map(r => all(r.split(/\s+\+\s+/).map(x => thing(x)))); return from && to && from.length + to.length <= MOST.items + 1 ? { kind: 'turn', by: null, from, to } : null; }
  const again = rows[0].toLowerCase() === rows[rows.length - 1].toLowerCase(); const items = all(rows.slice(0, again ? -1 : undefined).map(r => thing(r)));
  return items && items.length >= 3 && items.length <= 7 ? { kind: 'road', items: apart(items), ring: again || /\bcycle\b/i.test(`${title} ${text}`), named: true } : null;
}

// ───────── a sentence
/* What a sentence says, as a drawing, or null. `title`: what stands above it. */
function drawingOf(said, { title = '' } = {}) {
  const text = squash(flat(said)); if (text.length < 8 || text.length > 240) return null;
  const arrows = arrowsIn(text, title); if (arrows) { if (arrows.kind === 'road') return arrows; const rows = apart([...arrows.from, ...arrows.to]); return { ...arrows, from: rows.slice(0, arrows.from.length), to: rows.slice(arrows.from.length) }; }
  const curve = curveIn(text, title); if (curve) return { kind: 'curve', ...curve };
  const sum = sumIn(text); if (sum) return { kind: 'sum', ...sum, items: apart(sum.items) };
  const turn = turnIn(text, title); if (turn) { const rows = apart([...turn.from, ...turn.to]); if (shown(rows)) return { kind: 'turn', by: turn.by, from: rows.slice(0, turn.from.length), to: rows.slice(turn.from.length) }; }
  const cause = causeIn(text); if (cause) { const [from, to] = apart([cause.from, cause.to]); if (shown([from, to]) || (from.way && to.way)) return { kind: 'cause', from, to }; }
  const join = joinIn(text); if (join) { const items = apart(join.items); if (shown(items)) return { kind: 'join', items, whole: join.whole }; }
  const parts = partsIn(text); if (parts) { const items = apart(parts.items); if (shown(items)) return { kind: 'parts', whole: parts.whole, items }; }
  const share = shareIn(text); return share ? { kind: 'share', ...share } : null;
}

// ───────── a section of a file: the one drawing that says most
const ORDERED = /\b(steps?|stages?|phases?|procedure|sequence|how to|path of|process of|life cycle|(in|the) order|becomes?)\b/i; const RING = /\bcycle\b/i;
const YEAR = /(?<![\d,.$€£₱])(1[0-9]\d\d|20\d\d)(?![\d,%]|\.\d)/;
const WORTH = Object.freeze({ road: 9.5, turn: 9, curve: 8.5, cause: 8, sum: 8, join: 7, parts: 7, share: 5 });
const textsOf = s => [s.description, ...(s.keyPoints || [])].filter(Boolean);
/* Three or more sentences with a year each: the years in their order. */
// `own` is the one sentence with the year in it, so the picture is about that year.
function timeOf(texts) {
  const rows = [];
  for (const text of texts) {
    const m = YEAR.exec(text);
    if (m && !rows.some(r => r.year === m[1])) rows.push({ year: m[1], text, own: sentences(text).find(s => s.includes(m[1])) || text });
  }
  if (rows.length < 3) return null;
  rows.sort((a, b) => a.year - b.year);
  const step = Math.max(1, (rows.length - 1) / (MOST.items - 1));
  const few = rows.length <= MOST.items ? rows : Array.from({ length: MOST.items }, (_, i) => rows[Math.round(i * step)]);
  const drawn = few.map(r => ({ ...r, pic: pictureOf(r.own, { not: DULL }) })).map(r => ({ ...r, pic: DULL.includes(r.pic) ? '' : r.pic }));
  const items = apart(drawn).map(({ own, ...i }) => i);
  return shown(items) ? { kind: 'time', items } : null;
}
function roadOf(title, points) {
  const told = points.length && /^(first|step \d|\d[.)])/i.test(points[0]); if (points.length < 3 || points.length > 7 || !(told || ORDERED.test(title)) || points.some(p => p.length > 110)) return null;
  const items = apart(points.map(text => ({ text, pic: pictureOf(text) }))); return shown(items) ? { kind: 'road', items, ring: RING.test(title) } : null;
}
/* Points that are only names: "Light", "Carbon dioxide", "Temperature" under "Limiting factors". */
function listOf(title, points) { if (points.length < 3 || points.length > MOST.items) return null; const whole = thing(title); const items = all(points.map(p => thing(p))); if (!whole || !items) return null; const rows = apart(items); return shown(rows) ? { kind: 'parts', whole, items: rows } : null; }
function pairOf(title) { const m = /^(.{3,30}?)\s+(?:and|vs\.?|versus)\s+(.{3,30})$/i.exec(squash(title)); const rows = m && all([thing(m[1]), thing(m[2])]); return rows && rows[0].pic && rows[1].pic && rows[0].pic !== rows[1].pic ? { kind: 'pair', items: rows } : null; }
/* These say little on their own: a calendar in a picture tells nothing about the topic. */
const DULL = Object.freeze(['date', 'number', 'measure', 'key', 'clock', 'yes', 'up', 'down', 'person', 'help']);
/* Where nothing can be drawn of a sentence: the place, with what the section is about in it. `last`: the large picture of the scene before it, which is not the large one again. */
function sceneOf(title, texts, last) {
  const pics = []; for (const [text, own] of [['', title], ...texts.map(t => [t, ''])]) { const pic = pictureOf(text, { title: own, not: [...pics, ...DULL] }); if (pic && !DULL.includes(pic) && !pics.includes(pic)) pics.push(pic); if (pics.length === 3) break; }
  if (pics.length > 1 && pics[0] === last) pics.splice(0, 2, pics[1], pics[0]);
  return pics.some(p => !WEAK.has(p)) || pics.length > 1 ? { kind: 'scene', place: placeOf([{ pics }]), pics } : null;
}
/* One drawing for each section that has something to show: [{ number, title, art, said }], number null for the whole file. `said`: the sentence it was made from, '' for the whole section. */
function drawingsFor(sections) {
  const out = []; const seen = new Set(); let last = '';
  // A file that tells of many years gets them in one line on top, before its first section.
  const years = timeOf((sections || []).flatMap(textsOf)); if (years && years.items.length >= 4 && (sections || []).length > 1) { seen.add(JSON.stringify(years)); out.push({ number: null, title: '', art: years, said: '' }); }
  for (const s of sections || []) {
    const texts = textsOf(s); const title = String(s.title || '').replace(/^\s*(\d+(\.\d+)*|[ivxlc]+)[.):]?\s+(?=\S)/i, ''); if (!texts.length) continue;
    const once = d => d && !seen.has(JSON.stringify(d));
    const rows = texts.map((said, i) => { const art = drawingOf(said, { title }); return art && { art, said, worth: WORTH[art.kind] - i * 0.3 }; }).filter(r => r && once(r.art)).sort((a, b) => b.worth - a.worth);
    const whole = [roadOf(title, s.keyPoints || []), listOf(title, s.keyPoints || []), timeOf(texts), rows.length ? null : pairOf(title)].find(once); let best = whole ? { art: whole, said: '' } : rows[0];
    if (!best) { const art = sceneOf(title, texts, last); if (art && once(art)) best = { art, said: '' }; }
    if (best && best.art.kind === 'scene') [last] = best.art.pics; if (best) { seen.add(JSON.stringify(best.art)); out.push({ number: s.number || '', title: s.title || '', art: best.art, said: best.said }); }
  }
  return out;
}

module.exports = { drawingOf, drawingsFor, thing, things, moving, nameOf };
