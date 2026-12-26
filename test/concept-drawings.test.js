'use strict';
// What can be drawn of a sentence (ADR-026): the words are the file's own, and a sentence that is not clear gets no drawing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const D = require('../src/concept-drawings');
const PG = require('../src/pictograms');
const PL = require('../src/scene-places');
const LS = require('../src/lesson-scenes');

const say = t => (t ? `${t.text}${{ up: '+', down: '-' }[t.way] || ''}` : ''); const draw = (text, title = '') => D.drawingOf(text, { title });
const flow = d => `${say(d.by)}|${d.from.map(say).join()}|${d.to.map(say).join()}`;

test('what goes in and what comes out', () => {
  assert.equal(flow(draw('Photosynthesis is the process in which plants use light energy to make glucose from carbon dioxide and water, releasing oxygen.')), 'Plants|Light energy,Carbon dioxide,Water|Glucose,Oxygen');
  assert.equal(flow(draw('The light-dependent reactions take place in the thylakoid membranes and convert light energy into chemical energy.', 'Light-dependent reactions')), 'Light-dependent reactions|Light energy|Chemical energy');
  assert.equal(flow(draw('Uses ATP and NADPH to make G3P sugar', 'Calvin Cycle')), 'Calvin Cycle|ATP,NADPH|G3P sugar', 'a slide leaves out who does it: the title says it');
  assert.equal(flow(draw('Water is split, releasing oxygen')), '|Water|Oxygen'); assert.equal(flow(draw('Carbon dioxide + water → glucose + oxygen')), '|Carbon dioxide,Water|Glucose,Oxygen');
});

test('one thing moves another, up or down', () => {
  const cause = (text, want) => { const d = draw(text); assert.equal(d.kind, 'cause', text); assert.equal(`${say(d.from)} > ${say(d.to)}`, want); };
  cause('When the price of a good rises, the quantity demanded falls, other things equal.', 'Price of a good+ > Quantity demanded-'); cause('Higher taxes reduce consumer spending.', 'Taxes+ > Consumer spending-');
  cause('Dividends decrease equity because cash leaves the company.', 'Dividends > Equity-'); cause('Moving a factory abroad lowers costs.', 'Moving a factory abroad > Costs-'); cause('Smoking causes lung cancer.', 'Smoking > Lung cancer');
});

test('a whole and its parts, several things that act on one, sums and shares', () => {
  const parts = draw('Expenses include rent, salaries and electricity.'); assert.deepEqual([parts.kind, say(parts.whole), parts.items.map(say)], ['parts', 'Expenses', ['Rent', 'Salaries', 'Electricity']]);
  assert.deepEqual(draw('The government has three branches: legislative, executive and judicial.').items.map(i => i.pic), ['law', 'leader', 'judge']);
  const join = draw('Light, water and temperature affect the growth of plants.'); assert.deepEqual([join.kind, join.items.length, say(join.whole)], ['join', 3, 'Growth of plants']);
  const sum = draw('Net income is what remains after expenses are subtracted from revenue.'); assert.deepEqual([sum.items.map(say), sum.signs], [['Net income', 'Revenue', 'Expenses'], ['=', '−']]);
  assert.deepEqual(draw('Assets = Liabilities + Equity').signs, ['=', '+']); assert.deepEqual(draw('Force equals mass times acceleration.').signs, ['=', '×']);
  assert.deepEqual(draw('Only one of the four is bb, so the chance is 25%.'), { kind: 'share', part: 0.25, text: '25%' }); assert.equal(draw('Two thirds of each house must agree.').text, 'Two thirds');
});

test('demand, supply and where they meet', () => {
  assert.deepEqual(draw('A demand curve slopes downward from left to right.'), { kind: 'curve', lines: ['demand'] });
  assert.deepEqual(draw('An improvement in technology usually shifts the supply curve to the right.'), { kind: 'curve', lines: ['supply'], shift: 'right', sure: true });
  assert.equal(draw('Taxes and technology shift the supply curve.').sure, false, 'no side is told, so none is claimed'); assert.equal(draw('A change in price causes a movement along the demand curve, not a shift of the curve.'), null);
  assert.equal(draw('Above the equilibrium price there is a surplus, which pushes the price down.').gap, 'surplus'); assert.equal(draw('Below the equilibrium price there is a shortage.').gap, 'shortage');
});

test('steps with arrows, in a ring when they come round', () => {
  const ring = draw('Evaporation → condensation → precipitation → evaporation'); assert.deepEqual([ring.kind, ring.ring, ring.items.length], ['road', true, 3]);
  assert.equal(draw('Mining → factory → truck → shop').ring, false); assert.equal(draw('Egg → larva → pupa → adult', 'Life cycle').ring, true);
});

test('no drawing where the sentence is not clear', () => {
  for (const text of ['It rises when the market falls.', 'The heart pumps blood.', 'Do not confuse a bill with a law.', 'They produce it.', 'A net loss may lower earnings that were kept for a much later time in the year', 'Rizal wanted peaceful reforms, not a war.',
    'Higher wages please employees but reduce the profit of the owners.', 'Every shareholder is a stakeholder, but not every stakeholder owns shares.', '', 'x '.repeat(200)]) assert.equal(draw(text), null, text);
});

test('one drawing for a section, and the years of a file on top', () => {
  const s = (number, title, ...keyPoints) => ({ number, title, level: 1, page: 1, description: '', keyPoints });
  const [years, first, second, third] = D.drawingsFor([s('1', 'Causes', 'The execution of three priests in 1872 angered Filipinos.', 'The friars held too much land.'), s('2', 'War and exile', 'Bonifacio founded the Katipunan in Manila in 1892.', 'Rizal was shot in 1896.'), s('3', 'How a bill becomes law', 'A member files the bill', 'A committee studies the bill', 'The members vote', 'Independence came on 12 June 1898')]);
  assert.deepEqual([years.number, years.art.kind, years.art.items.map(i => i.year)], [null, 'time', ['1872', '1892', '1896', '1898']]);
  assert.deepEqual([first.art.kind, second.art.kind, third.art.kind], ['scene', 'pair', 'road']); assert.ok(PL.NAMES.includes(first.art.place)); assert.equal(new Set(first.art.pics).size, first.art.pics.length);
  const [names] = D.drawingsFor([s('1', 'Limiting factors', 'Light intensity', 'Carbon dioxide', 'Temperature')]); assert.deepEqual([names.art.kind, say(names.art.whole)], ['parts', 'Limiting factors']);
  assert.equal(D.drawingsFor([s('1', 'Calvin cycle', 'Takes place in the stroma', 'Does not use light', 'Stops in the dark')]).some(d => d.art.kind === 'road'), false, 'facts about a cycle are no steps');
  assert.deepEqual(D.drawingsFor([s('1', 'Nothing', 'Xyz abc.')]), []); assert.deepEqual(D.drawingsFor(undefined), []);
  const same = D.drawingsFor([s('1', 'A', 'Expenses include rent, salaries and electricity.'), s('2', 'B', 'Expenses include rent, salaries and electricity.')]); assert.equal(same.filter(x => x.art.kind === 'parts').length, 1, 'the same drawing is not shown twice');
});

test('every word in a drawing is in the file', () => {
  const files = [...require('./fixtures/question-files.js'), ...require('./fixtures/qgen-corpus.js')]; let n = 0;
  for (const f of files) {
    const text = JSON.stringify(f.sections).toLowerCase(); const rows = D.drawingsFor(f.sections); assert.ok(rows.length >= f.sections.length * 0.75, f.id);
    for (const { art, said } of rows) {
      assert.ok(!said || text.includes(JSON.stringify(said).slice(1, -1).toLowerCase())); for (const t of [art.by, art.whole, ...(['cause'].includes(art.kind) ? [art.from, art.to] : [].concat(art.from || [], art.to || [])), ...(art.items || [])].filter(x => x && x.text)) { n += 1; assert.ok(text.includes(t.text.toLowerCase()), t.text); assert.ok(!t.pic || PG.NAMES.includes(t.pic)); }
    }
  }
  assert.ok(n > 30, `${n}`);
});

test('a lesson shows the drawing between the two, and keeps it small', () => {
  const page = { title: 'The law of demand', said: 'the law of demand', blocks: [{ kind: 'lead', text: ['When the price of a good rises, the quantity demanded falls.'] }, { kind: 'points', caption: '', items: [['Rent is paid'], ['Expenses include rent, salaries and electricity']] }] };
  const beats = LS.beatsOf(page); assert.deepEqual(beats.map(b => b.draw && b.draw.kind), ['cause', 'parts']);
  const five = LS.beatsOf({ title: 'X', blocks: [{ kind: 'lead', text: ['Farmers need credit, roads, irrigation, training and tools.'] }] }); assert.equal(five[0].draw, undefined, 'five things do not fit between them');
});

test('every kind is drawn from classes only, and a file cannot put markup into it', () => {
  const window = { PerflwPictograms: PG, PerflwPlaces: PL, PerflwMotion: { reduced: () => true } }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/concept-art.js'), 'utf8'), { window }); const { html } = window.PerflwArt;
  const bad = { text: '<img src=x onerror=1>', pic: '', way: '' }; const kinds = new Set();
  for (const text of ['Water is split, releasing oxygen', 'Uses ATP and NADPH to make G3P sugar', 'Higher taxes reduce spending', 'Expenses include rent, salaries and electricity.', 'Light, water and heat affect the growth of plants', 'Taxes shift the supply curve', 'Above the equilibrium price there is a surplus', 'Assets = Liabilities + Equity', 'The chance is 25%.', 'Mining → factory → shop', 'Evaporation → condensation → precipitation → evaporation']) {
    const d = draw(text, 'Calvin cycle'); assert.ok(d, text); kinds.add(d.kind); const s = html(d); assert.match(s, /^<div class="ca k-/); assert.doesNotMatch(s, /NaN|undefined|\bnull\b|style=|#[0-9a-f]{3}/i, text);
  }
  for (const art of [{ kind: 'pair', items: [bad, bad] }, { kind: 'time', items: [{ year: '1872', pic: 'candle' }, { year: bad.text, pic: '' }] }, { kind: 'scene', place: 'farm', pics: ['land', 'farm'] }, { kind: 'cause', from: bad, to: bad }, { kind: 'share', part: 0.5, text: bad.text }]) { kinds.add(art.kind); const s = html(art); assert.ok(s); assert.doesNotMatch(s, /<img|style=/); }
  assert.equal(kinds.size, 11); assert.equal(html(null), ''); assert.equal(html({ kind: 'constructor' }), '');
});
