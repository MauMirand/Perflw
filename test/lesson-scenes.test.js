'use strict';
// The scenes of a lesson (ADR-019): blocks become a talk between two characters, nothing of the file is lost or added, every picture is drawn.
const test = require('node:test');
const assert = require('node:assert/strict');
const SC = require('../src/lesson-scenes');
const LM = require('../src/lesson-maker');
const { pictureOf, NAMES } = require('../src/picture-words');
const PG = require('../src/pictograms');
const MC = require('../src/mascots');
const MV = require('../src/mascot-moves');
const PL = require('../src/scene-places');

const page = (blocks, more = {}) => ({ kind: 'idea', title: 'The veto', said: 'the veto', blocks, ...more });
const lead = (word, text) => ({ kind: 'lead', text: word ? [text.slice(0, text.indexOf(word)), { k: word }, text.slice(text.indexOf(word) + word.length)].filter(Boolean) : [text] });
const beats = (...blocks) => SC.beatsOf(page(blocks));

test('every picture that a word can choose is drawn, and every drawing has words', () => {
  assert.deepEqual(NAMES.filter(n => !PG.NAMES.includes(n)), [], 'not drawn'); assert.deepEqual(PG.NAMES.filter(n => !NAMES.includes(n)), [], 'without words');
  for (const n of PG.NAMES) { const s = PG.svg(n); assert.match(s, /^<svg class="pg" viewBox="0 0 96 96" aria-hidden="true">.+<\/svg>$/); assert.doesNotMatch(s, /NaN|undefined|style=|#[0-9a-f]{3}/i, n); }
  assert.equal(PG.svg('nothing'), ''); assert.equal(PG.svg('constructor'), '');
});

test('a picture fits what a sentence is about, and there is none when nothing fits', () => {
  for (const [text, title, want] of [
    ['A veto is the power of the President to refuse a bill.', 'veto', 'veto'], ['A gene is a stretch of DNA that carries the instructions for one trait.', 'gene', 'dna'], ['Water is split, releasing oxygen', '', 'water'], ['New machines raised output far beyond what skilled hands could achieve.', '', 'machine'],
    ['Crop rotation and selective breeding raised food output.', '', 'farm'], ['The members vote on third reading', '', 'vote'], ['A covalent bond is a shared pair of electrons between two non-metal atoms.', 'covalent bond', 'bond'], ['Fluffy glorp zibbles', '', ''], ['', '', ''],
  ]) assert.equal(pictureOf(text, { title }), want, text);
  assert.notEqual(pictureOf('Supply is the quantity of a good that producers sell at each price.', { not: ['market'] }), 'market', 'another one that fits goes first');
  assert.equal(pictureOf('The nucleus of the cell', { not: ['cell'] }), 'cell', 'but no worse picture just to have another one');
});

test('each kind of block becomes its own kind of scene', () => {
  const [talk] = beats(lead('veto', 'A veto is the power of the President to refuse a bill.')); assert.deepEqual([talk.kind, talk.ask, talk.pic], ['talk', 'What is a veto?', 'veto']);
  assert.equal(beats(lead('Alleles', 'Alleles are the versions of a gene.'))[0].ask, 'What are alleles?'); assert.equal(beats(lead('', 'Markets bring buyers and sellers together.'))[0].ask, 'Tell me about the veto.');
  const [two] = beats({ kind: 'compare', items: [{ word: 'Genotype', meaning: 'The pair of alleles you have.' }, { word: 'Phenotype', meaning: 'The trait you can see.' }] }); assert.deepEqual([two.kind, two.ask, two.pics], ['sides', 'How are genotype and phenotype different?', ['pair', 'eye']]);
  const [why] = beats({ kind: 'why', what: 'Metals are malleable', because: 'layers of ions can slide', text: '' }); assert.deepEqual([why.kind, why.ask, why.pic], ['why', 'Metals are malleable. But why?', 'metal']);
  const [road] = beats({ kind: 'steps', items: [['A member files the bill'], ['The members vote'], ['The President signs it']] }); assert.deepEqual([road.kind, road.pics.length], ['path', 3]);
  const [share] = beats({ kind: 'number', value: '25%', text: ['The chance is 25%.'] }); assert.deepEqual([share.kind, share.what, share.part, share.ask], ['amount', 'share', 0.25, 'What does 25% mean here?']);
  const [year] = beats({ kind: 'number', value: '1764', text: ['The spinning jenny came in 1764.'] }); assert.deepEqual([year.what, year.ask], ['year', 'What happened in 1764?']);
  assert.equal(beats({ kind: 'watch', text: ['Do not confuse a bill with a law.'] })[0].ask, 'What do people mix up?'); assert.equal(beats({ kind: 'watch', text: ['Never mix acids unless told.'] })[0].ask, 'Is there a catch?'); assert.equal(beats({ kind: 'example', text: ['Several laws lapsed.'] })[0].ask, 'Can you give me an example?');
  assert.equal(beats({ kind: 'points', caption: 'Limiting factors', items: [['Light'], ['Heat']] })[0].ask, 'What about limiting factors?');
});

test('a short sentence joins the one before it, a long one waits for its own beat', () => {
  const short = beats(lead('bill', 'A bill is a proposed law.'), { kind: 'text', text: ['Both houses must agree.'] }); assert.equal(short.length, 1); assert.deepEqual(short[0].at, [0, 1]);
  const long = beats(lead('bill', 'A bill is a proposed law.'), { kind: 'text', text: ['x '.repeat(120)] }); assert.equal(long.length, 2); assert.equal(long[1].ask, SC.GO_ON[0]);
  const three = beats(lead('bill', 'A bill is a law.'), { kind: 'text', text: ['One more.'] }, { kind: 'text', text: ['And one more.'] }); assert.deepEqual(three.map(b => b.at), [[0, 1], [2]], 'two sentences in a bubble at most');
});

test('questions read like questions', () => {
  assert.equal(SC.about('how a bill becomes law'), 'Tell me how a bill becomes law.'); assert.equal(SC.about('What is a cell?'), 'What is a cell?'); assert.equal(SC.about('Punnett squares'), 'Tell me about Punnett squares.');
  for (const w of ['genes', 'mitochondria', 'cristae', 'ionic bonds', 'bacteria']) assert.ok(SC.many(w), w); for (const w of ['genetics', 'mitosis', 'nucleus', 'class', 'gas', 'bias', 'economics']) assert.ok(!SC.many(w), w);
  assert.deepEqual(SC.amountOf('140%'), { what: 'count' }); assert.deepEqual(SC.amountOf('2,5 %'), { what: 'share', part: 0.025 }); assert.deepEqual(SC.amountOf('25,000'), { what: 'count' });
  assert.equal(SC.beatsOf(page([lead('', 'More of it.')], { more: true }))[0].ask, 'What else is there to know?');
});

test('a whole lesson: every block is in exactly one beat, in the order of the page, and nothing is added to the file', () => {
  const p = text => ({ kind: 'p', text }); const sections = [
    { number: '1', level: 1, title: 'Genes', page: 1, lines: [p('A gene is a stretch of DNA that carries the instructions for one trait.'), p('You carry two copies of each gene, one from each parent.'), p('Genes are copied because cells divide all the time.')] },
    { number: '2', level: 1, title: 'Dominant and recessive', page: 2, lines: [p('A dominant allele shows even when only one copy is present.'), p('A recessive allele shows only when both copies are recessive.'), p('Do not confuse an allele with a gene.')] },
    { number: '3', level: 1, title: 'The path of a protein', page: 3, lines: [{ kind: 'li', text: 'DNA is copied to RNA' }, { kind: 'li', text: 'RNA leaves the nucleus' }, { kind: 'li', text: 'The ribosome builds the protein' }] },
  ];
  const { parts } = LM.lessonFor({ topic: { id: 't', title: 'Genetics' }, sections }); const pages = parts.flatMap(x => x.pages); const ideas = pages.filter(x => x.kind === 'idea'); assert.equal(ideas.length, 3);
  for (const i of ideas) {
    assert.deepEqual(i.beats.flatMap(b => b.at), i.blocks.map((_, n) => n), i.title);
    assert.ok(PL.NAMES.includes(i.place), i.place); assert.equal(SC.linesOf(i).length, i.beats.length);
    for (const b of i.beats) { assert.ok(MV.has('ask', b.act.ask) && MV.has('tell', b.act.tell), `${b.act.ask} ${b.act.tell}`); assert.ok(['talk', 'sides', 'why', 'path', 'amount', 'board'].includes(b.kind)); assert.match(b.ask, /[.?]$/); for (const n of [b.pic, ...(b.pics || [])].filter(Boolean)) assert.ok(PG.NAMES.includes(n), n); }
  }
  assert.ok(ideas.some(i => i.beats.some(b => b.kind === 'path')) && ideas.some(i => i.beats.some(b => b.kind === 'sides')) && ideas.some(i => i.beats.some(b => b.kind === 'why')));
  const [start, end] = [pages[0], pages[pages.length - 1]]; assert.deepEqual(start.pics, end.pics); assert.ok(start.pics.length >= 1 && start.pics.length <= 3); assert.equal(new Set(start.pics).size, start.pics.length);
});

test('both characters are drawn in every pose and mood, from classes only', () => {
  for (const who of ['ask', 'tell']) for (const pose of MC.POSES) for (const mood of MC.MOODS) { const s = MC.svg(who, { pose, mood }); assert.match(s, new RegExp(`^<svg class="mc ${who}"`)); assert.doesNotMatch(s, /NaN|undefined|style=|#[0-9a-f]{3}/i, `${who} ${pose} ${mood}`); }
  assert.equal(MC.svg('ask', { pose: 'fly' }), MC.svg('ask'), 'an unknown pose stands'); assert.notEqual(MC.svg('ask', { look: 'up' }), MC.svg('ask', { look: 'down' }));
});

test('a question from daily life gets the sentence of the file that answers it, or is not asked', () => {
  const p = page([lead('Demand', 'Demand is the quantity of a good that consumers want to buy.'), { kind: 'text', text: ['When the price of a good rises, the quantity demanded falls.'] }, { kind: 'watch', text: ['Many students mix up demand with the quantity demanded.'] }]);
  const life = SC.lifeOf(p, 'I saw that milk was more expensive, so I bought juice. What happens to the quantity demanded when the price goes up?'); assert.equal(life.tell, 'When the price of a good rises, the quantity demanded falls.'); assert.ok(PG.NAMES.includes(life.pic));
  assert.equal(SC.lifeOf(p, 'I saw a toy I wanted, but it cost too much. What do students often confuse demand with?').tell, 'Many students mix up demand with the quantity demanded.', 'not the first sentence that says demand'); assert.equal(SC.lifeOf(p, 'I saw a toy I wanted. How do shops earn money with demand?'), null, 'one word in common is no answer'); assert.equal(SC.lifeOf(p, ''), null);
  assert.equal(SC.lifeOf(p, 'I bought juice. Why does demand go down when the price goes up?'), null, 'the file does not say why here');
  assert.match(SC.lifeOf(page([lead('', 'Atoms bond to reach a more stable arrangement.')]), 'I saw salt crystals grow. Why do atoms bond?').tell, /^Atoms bond to reach/);
});

test('a page plays where its pictures belong, and the two do not repeat themselves', () => {
  const at = (...blocks) => SC.placeOf(beats(...blocks)); assert.equal(at(lead('bill', 'A bill is a proposed law that Congress votes on.')), 'state'); assert.equal(at(lead('cell', 'A cell is the smallest unit of life.')), 'lab'); assert.equal(SC.placeOf(SC.beatsOf(page([lead('', 'More of it.')], { title: 'More', said: 'more' }))), 'class');
  const talk = beats(lead('', 'x '.repeat(130)), ...[1, 2, 3].map(() => ({ kind: 'text', text: ['y '.repeat(130)] }))); assert.equal(talk.length, 4); for (let i = 1; i < talk.length; i += 1) assert.notDeepEqual(talk[i].act, talk[i - 1].act);
});

test('every movement is a whole one: it starts where the character stands and ends in the pose the page holds', () => {
  const parts = ['all', 'leg0', 'leg1', 'armFront', 'handFront', 'armBack', 'handBack', 'look', 'eyes', 'glad', 'smile', 'open', 'o', 'flat'];
  for (const name of MV.NAMES) for (const who of ['ask', 'tell']) {
    const end = MV.endOf(name); assert.ok(MC.POSES.includes(end.pose) && MC.MOODS.includes(end.mood) && MC.LOOKS.includes(end.look), name); const from = { pose: 'cheer', mood: 'happy', look: 'over' }; const { ms, parts: got } = MV.tracks(who, name, from); assert.ok(ms >= 600 && ms <= 1800, `${name} ${ms}`);
    for (const [part, frames] of Object.entries(got)) { assert.ok(parts.includes(part), part); assert.equal(frames[0].offset, 0); assert.equal(frames[frames.length - 1].offset, 1); assert.doesNotMatch(JSON.stringify(frames), /NaN|undefined|null/, `${name} ${part}`); for (let i = 1; i < frames.length; i += 1) assert.ok(frames[i].offset > frames[i - 1].offset, `${name} ${part}`); }
    if (got.armFront && name !== 'enter') assert.ok(got.armFront[0].d.includes(MC.arm(who, 'front', 'cheer')), name); if (got.armFront) assert.ok(got.armFront[got.armFront.length - 1].d.includes(MC.arm(who, 'front', end.pose)), name);
    if (got.all) assert.match(got.all[got.all.length - 1].transform, /scale\(1, 1\)$/, `${name} ends unsqueezed`);
  }
  for (const who of ['ask', 'tell']) { for (const name of Object.keys(MV.MEANS[who])) assert.ok(MV.has(who, name), `${name} is for ${who}`); for (const name of MV.FOR[who]) assert.ok(MV.NAMES.includes(name)); assert.ok(!MV.has(who, 'explode')); } const steps = MV.stride('ask', 3, -1); assert.equal(steps.leg0.length, 7);
});

test('every place is drawn from classes only', () => {
  for (const name of PL.NAMES) { const s = PL.svg(name); assert.match(s, /^<svg class="sc-place"/); assert.doesNotMatch(s, /NaN|undefined|style=|#[0-9a-f]{3}/i, name); } assert.equal(PL.svg('moon'), ''); for (const hat of MC.HATS) assert.ok(PL.NAMES.includes(hat), hat);
});
