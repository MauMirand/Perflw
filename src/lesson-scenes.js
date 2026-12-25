'use strict';
/* The scenes of a lesson (ADR-019): two characters talk one idea through. Pure, without AI; lesson-maker.js asks for them.

   The round one asks, the tall one answers, and every answer is the file's own sentence. Only the short questions are written here. A
   page becomes a few beats, one thing on the screen at a time:

     { kind, ask, at: [block indexes], pic | pics, act: { ask, tell } }

     talk    a question, a sentence, a picture of what it is about
     sides   two things that are easy to mix up: each of the two holds one
     why     the asker wonders; the answer waits until the student has thought about it
     path    steps as places on a road that the asker walks along
     amount  a number that is drawn: a share of a circle, a year, a count
     board   a list or several words, one picture each

   `act` names a movement for each of the two (mascot-moves.js), and the page has a `place` where it all happens (scene-places.js). Rules
   choose them here. A model can choose others from the same lists (learning-coach.js); it directs, it does not write what is said.

   learning-scenes.js draws them. The page's blocks stay as they are, so the same page can be read without pictures. */
const { pictureOf } = require('./picture-words');
const { sentences, stems } = require('./question-maker');

const flat = t => (Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('') : String(t || ''));
const low = text => (/^(\p{Lu}{2}|\p{Lu}[\p{Lu}\d.-]|I\b)/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
const SHORT = 190; // letters: what fits in one bubble together
const MIX = /\b(confus(e|ed|ing)|mix(ed)? up|mistake[ns]?|misconception|wrongly|do not think|not the same as)\b/i;
const GO_ON = Object.freeze(['Go on.', 'What else?', 'Tell me more.', 'And then?']);

/* Is it "are"? "Genes", "mitochondria" and "cristae", but not "genetics", "osmosis" or "nucleus". */
const many = word => (/(?<!s|u|i|ic)s$/i.test(word) && !/(bias|gas|series|lens|atlas)$/i.test(word)) || /(chondri|bacteri|criteri|medi|dat|phenomen|strat)a$|[^aeiou]ae$|people$/i.test(word);
const whatIs = (word, art = '') => `What ${many(word) ? 'are' : 'is'} ${many(word) ? '' : art}${word}?`;
/* A title as something one asks for: "Punnett squares" → "Tell me about Punnett squares." */
function about(said) {
  if (/\?$/.test(said)) return said; if (/^(how|why|what|when|where|who|which)\b/i.test(said)) return `Tell me ${low(said)}.`;
  return `Tell me about ${said}.`;
}
/* 25% → { what: 'share', part: 0.25 }, 1769 → a year, everything else a count. */
function amountOf(value) {
  const share = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(value); if (share) { const part = Number(share[1].replace(',', '.')) / 100; return part <= 1 ? { what: 'share', part } : { what: 'count' }; }
  return /^(1[0-9]|20)\d\d$/.test(value) ? { what: 'year' } : { what: 'count' };
}

/* The beats of one page of an idea. `page` = { title, said (the title inside a sentence), more, blocks }. */
function beatsOf(page) {
  const beats = []; const shown = []; const title = page.said || low(page.title); let talked = 0;
  const pic = (text, own = '') => { const name = pictureOf(text, { title: own, not: shown.slice(-2) }); if (name) shown.push(name); return name; };
  const first = () => (page.more ? 'What else is there to know?' : about(title)); const opens = () => !beats.length;
  const next = () => { talked += 1; return GO_ON[(talked - 1) % GO_ON.length]; };
  page.blocks.forEach((b, i) => {
    const text = flat(b.text); const last = beats[beats.length - 1];
    if (b.kind === 'lead' || b.kind === 'text') {
      const word = b.kind === 'lead' && Array.isArray(b.text) && b.text.find(x => x && x.k); const own = word && /^(an?|the)\s/i.exec(text);
      if (b.kind === 'text' && last && last.kind === 'talk' && !last.word && last.at.length === 1 && last.size + text.length <= SHORT) { last.at.push(i); last.size += text.length; return; }
      const saidLow = word ? (text.startsWith(word.k) || own ? low(word.k) : word.k) : '';
      beats.push({ kind: 'talk', ask: word ? whatIs(saidLow, own ? own[0].toLowerCase() : '') : opens() ? first() : next(), at: [i], pic: pic(text, word ? word.k : opens() ? page.title : ''), size: text.length }); return;
    }
    if (b.kind === 'words' && b.items.length === 1) { const w = b.items[0]; beats.push({ kind: 'talk', word: true, ask: `${opens() ? 'What' : 'And what'} ${many(w.word) ? 'are' : 'is'} ${many(w.word) ? '' : w.art || ''}${low(w.word)}?`, at: [i], pic: pic(w.meaning, w.word) }); return; }
    if (b.kind === 'words') { beats.push({ kind: 'board', ask: b.caption ? `What about ${low(b.caption)}?` : 'What do these words mean?', at: [i], pics: distinct(b.items.map(w => [w.meaning, w.word])) }); return; }
    if (b.kind === 'compare') { beats.push({ kind: 'sides', ask: `How are ${b.items.map(w => low(w.word)).join(' and ')} different?`, at: [i], pics: distinct(b.items.map(w => [w.meaning, w.word])) }); return; }
    if (b.kind === 'points') { beats.push({ kind: 'board', ask: b.caption ? `What about ${low(b.caption)}?` : opens() ? first() : 'What should I remember?', at: [i], pics: distinct(b.items.map(t => [flat(t), ''])) }); return; }
    if (b.kind === 'steps') { beats.push({ kind: 'path', ask: 'How does it go, step by step?', at: [i], pics: distinct(b.items.map(t => [flat(t), ''])) }); return; }
    if (b.kind === 'why') { beats.push({ kind: 'why', ask: `${cap(b.what)}. But why?`, at: [i], pic: pic(b.what) || pic(b.because) }); return; }
    if (b.kind === 'number') { const own = amountOf(b.value); beats.push({ kind: 'amount', ask: own.what === 'year' ? `What happened in ${b.value}?` : `What does ${b.value} mean here?`, at: [i], ...own }); return; }
    if (b.kind === 'example') { beats.push({ kind: 'talk', mood: 'example', ask: 'Can you give me an example?', at: [i], pic: pic(text) || 'idea' }); return; }
    if (b.kind === 'watch') { beats.push({ kind: 'talk', mood: 'watch', ask: MIX.test(text) ? 'What do people mix up?' : 'Is there a catch?', at: [i], pic: 'warn' }); return; }
    beats.push({ kind: 'talk', ask: next(), at: [i], pic: pic(text) });
  });
  return beats.map(({ size, word, ...beat }, i) => ({ ...beat, act: actOf(beat, i) }));
}
/* The movements of a beat. A talk that goes on gets others each time, so that the two do not repeat themselves. */
const TALK = Object.freeze({ ask: ['nod', 'lean', 'look'], tell: ['point', 'explain', 'count'] });
function actOf(beat, i) {
  if (beat.mood === 'watch') return { ask: 'surprise', tell: 'stop' }; if (beat.mood === 'example') return { ask: 'lean', tell: 'show' };
  const own = { sides: ['look', 'point'], why: ['think', 'wait'], path: ['nod', 'point'], amount: ['surprise', 'count'], board: ['look', 'point'] }[beat.kind]; if (own) return { ask: own[0], tell: own[1] };
  return i ? { ask: TALK.ask[(i - 1) % 3], tell: TALK.tell[(i - 1) % 3] } : { ask: 'wonder', tell: 'explain' };
}

/* Where a page plays: the place that most of its pictures belong to, a classroom when none does. */
const PLACES = Object.freeze({
  shop: 'money price market up down level', lab: 'atom bond flask bolt metal cell dna germ upper lower same pair divide health search', state: 'law veto vote house leader judge sign', city: 'factory work train place crowd machine computer net',
  farm: 'plant leaf tree sun water sky farm animal stone fire', home: 'home food person eye heart music lock clock', world: 'ship world war flag crown deal star',
});
const PLACE_OF = new Map(Object.entries(PLACES).flatMap(([place, pics]) => pics.split(' ').map(p => [p, place])));
function placeOf(beats) {
  const count = new Map(); for (const n of beats.flatMap(b => [b.pic, ...(b.pics || [])])) { const place = PLACE_OF.get(n); if (place) count.set(place, (count.get(place) || 0) + 1); }
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a))[0] || 'class';
}
/* What is said in each beat, for the model that directs. */
const linesOf = page => page.beats.map(b => ({ ask: b.ask, tell: b.at.map(i => { const x = page.blocks[i]; return x.items ? x.items.map(t => (t.word ? `${t.word}: ${t.meaning}` : flat(t))).join('; ') : x.kind === 'why' ? `Because ${x.because}.` : flat(x.text); }).join(' ') }));
/* One picture for each thing of a list, never the same one twice: a picture that stands for two things explains neither. */
function distinct(rows) { const used = []; return rows.map(([text, title]) => { const name = pictureOf(text, { title, not: used }); if (!name || used.includes(name)) return ''; used.push(name); return name; }); }

/* A situation from the student's day (written by a model, checked in learning-coach.js) and the sentence of the file that answers it: the
   one that has most words in common with the question at its end, and at least two thirds of them, because half an answer is none.
   A "why" needs a sentence that gives a reason.
   → { ask, tell, pic }, or null when no sentence fits. */
const FILL = /^(go|goes|down|up|happen\w*|like|often|really|today)$/; const REASON = /\b(because|since|so|therefore|due to|lets?|makes?|causes?|to (?!the|an?|them|it|this|that|be)[a-z]+)\b/i;
function lifeOf(page, ask) {
  if (!ask) return null; const said = page.blocks.flatMap(b => (b.items ? b.items.map(i => (i.word ? `${i.word}: ${i.meaning}` : flat(i))) : b.kind === 'why' ? [`${b.what} because ${b.because}.`] : [flat(b.text)])).flatMap(t => sentences(t)); const question = ask.split(/(?<=[.!])\s+/).pop(); const own = new Set([...stems(question)].filter(s => !FILL.test(s))); const why = /^(but |and |so )?why\b/i.test(question); let best = null;
  said.forEach((text, i) => { const same = [...stems(text)].filter(s => own.has(s)).length; if (!(why && !REASON.test(text)) && same * 3 >= own.size * 2 && same && (!best || same > best.same)) best = { text, same, i }; });
  return best ? { ask, tell: /[.!?]$/.test(best.text) ? best.text : `${best.text}.`, pic: pictureOf(ask) || pictureOf(best.text) } : null;
}

/* The pictures for the first and the last page: what the ideas of the part are about, three at most. */
const KINDRED = { upper: 'pair', lower: 'pair', same: 'pair', warn: '' }; // pictures that look alike count as one
function coverOf(pages) {
  const all = pages.flatMap(p => (p.beats || []).flatMap(b => (b.pic ? [b.pic] : b.pics || []))).map(n => KINDRED[n] ?? n).filter(Boolean); const count = new Map(); all.forEach(n => count.set(n, (count.get(n) || 0) + 1));
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || all.indexOf(a) - all.indexOf(b)).slice(0, 3);
}

/* Adds what is drawn to the pages of a part: `beats` and a `place` to an idea, `pics` to the first and the last page. */
function scenesFor(pages) {
  for (const p of pages) if (p.kind === 'idea') { p.beats = beatsOf(p); p.place = placeOf(p.beats); }
  const pics = coverOf(pages); for (const p of pages) if (p.kind === 'start' || p.kind === 'end') p.pics = pics;
  return pages;
}

module.exports = { scenesFor, lifeOf, linesOf, placeOf, beatsOf, amountOf, about, many, GO_ON };
