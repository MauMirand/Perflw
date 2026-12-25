'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BM = require('../src/benchmarks.js');
const BC = require('../src/benchmark-charts.js');
const { DEFAULT_MASTERY_CONFIG: CFG, LEVELS } = require('../src/mastery-model');

const dims = (over = {}) => Object.fromEntries(Object.keys(BM.SKILLS).map(k => [k, over[k] === undefined ? { items: 0, score: null } : Array.isArray(over[k]) ? { items: over[k][0], score: over[k][1] } : { items: 4, score: over[k] }]));
const topic = (id, title, level, now = {}, items = 9, pre = {}) => ({ topicId: id, title, pre: { level: pre.level || 'not_assessed', items: pre.items || 0, dimensions: dims(pre) }, post: { level, items, dimensions: dims(now) } });

test('the levels and limits are those of the mastery model', () => {
  assert.deepEqual([...BM.ORDER], [...LEVELS]);
  assert.equal(BM.NEED.recall, CFG.proficient.recall); assert.equal(BM.NEED.understanding, CFG.proficient.understanding);
});

test('skill: a score against what Proficient needs, or why there is none', () => {
  assert.equal(BM.skill('recall', { items: 4, score: 0.5 }).text, `${Math.round(CFG.proficient.recall * 100) - 50} points short of Proficient`);
  assert.equal(BM.skill('recall', { items: 4, score: CFG.proficient.recall }).text, 'High enough for Proficient');
  assert.equal(BM.skill('recall', { items: 4, score: CFG.proficient.recall - 0.001 }).text, 'Just short of Proficient');
  assert.equal(BM.skill('recognition', { items: 4, score: 0.9 }).text, 'No minimum for Proficient');
  assert.equal(BM.skill('recall', { items: 1, score: null }).text, `1 answer so far, needs ${CFG.minDimensionItems} for a score`);
  assert.equal(BM.skill('recall', null).text, 'Not asked yet');
  const s = BM.skill('understanding', { items: 4, score: 0.62 }, { items: 2, score: 0.4 });
  assert.deepEqual([s.now, s.before, s.need], [62, 40, Math.round(CFG.proficient.understanding * 100)]);
});

test('next: the tested topic closest to Proficient, with its weakest skill', () => {
  const far = topic('a', 'Evolution', 'emerging', { recall: 0.2, understanding: 0.2 });
  const near = topic('b', 'Genetics', 'developing', { recall: 0.6, understanding: 0.75 });
  const n = BM.next([far, near, topic('c', 'Ecology', 'proficient', { recall: 0.9, understanding: 0.9 })]);
  assert.equal(n.topic.title, 'Genetics'); assert.equal(n.skill, 'recall'); assert.equal(n.action, 'Practice Genetics recall');
  assert.equal(n.text, `Genetics is next. Its recall is 60% and needs ${Math.round(CFG.proficient.recall * 100)}%.`);
  assert.equal(BM.next([topic('a', 'Evolution', 'not_assessed', {}, 0)]).text, 'Evolution is next. It has no test yet.');
  assert.equal(BM.next([topic('a', 'Evolution', 'not_assessed', {}, 1)]).text, `Evolution is next. It has 1 answer and needs ${CFG.minAssessedItems} for a level.`);
  assert.equal(BM.next([topic('a', 'Evolution', 'mastered')]).text, 'Every topic is Proficient or better.');
  assert.equal(BM.next([]).topic, null);
});

test('headline and standing never give one score for the subject', () => {
  assert.equal(BM.headline([]), 'No topics yet');
  assert.equal(BM.headline([topic('a', 'A', 'not_assessed', {}, 0)]), 'Nothing tested yet');
  assert.equal(BM.headline([topic('a', 'A', 'proficient'), topic('b', 'B', 'emerging')]), '1 of 2 topics is Proficient');
  assert.equal(BM.headline([topic('b', 'B', 'emerging')]), 'No topic is Proficient yet');
  const row = (title, level, items = 5) => ({ title, level, items });
  assert.equal(BM.standing([]), 'Add your files to start.');
  assert.equal(BM.standing([row('A', 'not_assessed', 0)]), 'Take the pre-test to see where you stand.');
  assert.equal(BM.standing([row('Ecology', 'developing'), row('Cells and tissues', 'emerging')]), 'Cells and tissues, and Ecology need work.');
  assert.equal(BM.standing([row('A', 'emerging'), row('B', 'emerging'), row('C', 'emerging'), row('D', 'emerging')]), '4 topics need work.');
  assert.equal(BM.standing([row('A', 'proficient'), row('B', 'not_assessed', 1)]), 'B has no level yet.');
  assert.equal(BM.standing([row('A', 'mastered')]), 'Every topic is Proficient or better.');
});

test('moved: what one test changed, read from the history of the cycle', () => {
  const lv = (topicId, title, level) => ({ topicId, title, level });
  const cycle = { assessments: [{ id: 1, levels: [lv(1, 'Genetics', 'emerging')] }, { id: 2, excluded: true, levels: [lv(1, 'Genetics', 'mastered')] }, { id: 3, levels: [lv(1, 'Genetics', 'developing'), lv(2, 'Ecology', 'emerging')] }] };
  const { before, after } = BM.around(cycle, '3');
  assert.equal(BM.moved(before, after), 'Genetics moved from Emerging to Developing. Ecology is now Emerging.');
  assert.deepEqual(BM.around(cycle, 2), { before: [], after: [] }, 'a test that does not count changes nothing');
  assert.equal(BM.moved(before, before), ''); assert.equal(BM.moved(null, null), '');
});

test('place: the slide or page an answer comes from', () => {
  assert.equal(BM.place({ page: 4, section: 'Alleles' }, { name: 'genetics.pptx', type: 'pptx' }), 'genetics.pptx, slide 4');
  assert.equal(BM.place({ page: 2 }, { name: 'a.pdf', type: 'pdf' }), 'a.pdf, page 2');
  assert.equal(BM.place({ section: 'Alleles' }, null), 'Alleles');
  assert.equal(BM.place(null, null), '');
});

test('charts say their values in words, escape names and carry no inline style', () => {
  const t = topic('<1>', 'A <b>', 'developing', { recall: 0.5 }, 9, { level: 'emerging', recall: 0.25 }); const none = topic('2', 'Ecology', 'not_assessed', {}, 0);
  const rows = BC.topicList([t, none], '2');
  assert.match(rows, /data-id="&lt;1&gt;" aria-pressed="false" aria-label="A &lt;b&gt;: Emerging in the pre-test, Developing now"/);
  assert.match(rows, /data-id="2" aria-pressed="true" aria-label="Ecology: not assessed yet"/);
  const meters = BC.skillMeters(t, 'bench');
  assert.match(meters, /data-pct="50"/); assert.match(meters, /Pre-test: 25%/); assert.equal((meters.match(/class="bm-skill"/g) || []).length, 4);
  const rings = BC.skillRings(t);
  assert.match(rings, /stroke-dasharray="50 100"/); assert.match(rings, /Pre-test: 25%/); assert.equal((rings.match(/class="bm-ring-of"/g) || []).length, 4); assert.equal((rings.match(/class="now"/g) || []).length, 1, 'a skill without a score has an empty ring');
  assert.equal((rings.match(/class="need"/g) || []).length, 2, 'only recall and understanding have a minimum');
  const bars = BC.testBars([{ id: 7, label: 'Pre-test', date: 'Dec 23', percent: 70 }], 75);
  assert.match(bars, /data-mark="75"/); assert.match(bars, /aria-label="Pre-test, Dec 23: 70%"/); assert.doesNotMatch(BC.testBars([], null), /data-mark/);
  for (const html of [rows, meters, rings, bars, BC.levelBar('mastered'), BC.stairs(t, String), BC.wall(3, 50)]) assert.doesNotMatch(html, /style=/);
  assert.match(BC.levelBar('mastered'), /data-pct="100"/);
});

test('stairs: the round one stands on the level, the flag marks the next goal, the pre-test names its step', () => {
  const at = (level, pre) => { const moves = []; const html = BC.stairs(topic('1', 'Genetics', level, {}, 9, pre ? { level: pre } : {}), (who, move) => { moves.push(`${who} ${move}`); return ''; }); return { html, moves, step: html.split('<div class="bm-step') }; };
  const low = at('emerging', 'emerging'); assert.match(low.html, /aria-label="Genetics is Emerging, step 1 of 4\. The pre-test was Emerging\."/); assert.match(low.step[2], /^ done here".*Pre-test/); assert.match(low.step[4], /bm-flag/);
  const start = at('not_assessed'); assert.match(start.html, /data-at="0"/); assert.match(start.html, /has no level yet/); assert.deepEqual(start.moves, ['ask wonder', 'tell wait']); assert.doesNotMatch(start.html, / done| here/);
  assert.match(at('proficient').step[5], /bm-flag/); // the goal after Proficient is Mastered
  const top = at('mastered'); assert.doesNotMatch(top.html, /bm-flag/); assert.deepEqual(top.moves, ['ask cheer', 'tell clap']);
});

test('wall: a brick for every approved question, full only when there are enough', () => {
  const on = html => (html.match(/class="on"/g) || []).length; const all = html => (html.match(/<i/g) || []).length;
  assert.equal(on(BC.wall(15, 50)), 15); assert.equal(all(BC.wall(15, 50)), 50); assert.equal(on(BC.wall(70, 50)), 50); assert.match(BC.wall(70, 50), /aria-label="50 of 50 approved questions"/);
  assert.equal(all(BC.wall(0, 150)), 50, 'many questions: a brick stands for three'); assert.equal(on(BC.wall(149, 150)), 49, 'one short is not a full wall');
});
