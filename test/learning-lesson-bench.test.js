'use strict';
/* The learning benchmark (test/learning-lesson-bench.js, ADR-030) as limits: lessons teach the file, and two weeks of practice reach nearly all of it. */
const test = require('node:test');
const assert = require('node:assert/strict');
const bench = require('./learning-lesson-bench');

test('lessons hold every fact, almost nothing that is no lesson, and the meaning of nearly every key word', async () => {
  const sum = { facts: 0, taught: 0, lines: 0, bad: 0, keys: 0, meant: 0, goals: 0, poor: 0 };
  for (const id of ['accounting', 'acids', 'business', 'celldivision', 'constitution', 'contracts', 'digestion', 'ecosystems', 'ekonomiks', 'labor', 'marketing', 'memory', 'microbes', 'monetary', 'motion', 'networks', 'panitikan', 'renaissance', 'research', 'tectonics', 'vitalsigns', 'worldwar']) {
    const r = bench.lessonOf(await bench.load(id)); assert.ok(r.taught >= r.facts * 0.95, `${id}: ${r.untaught.join(' | ')}`); assert.deepEqual(r.bad.filter(b => b.at.unit.junk).map(b => b.line), [], `${id} shows what is no lesson`);
    for (const k of Object.keys(sum)) sum[k] += Array.isArray(r[k]) ? r[k].length : r[k];
  }
  assert.ok(sum.bad <= sum.lines * 0.02, `${sum.bad} of ${sum.lines} lines are not whole`); assert.ok(sum.meant >= sum.keys * 0.88, `${sum.meant} of ${sum.keys} words have a meaning`); assert.ok(sum.poor <= sum.goals * 0.03, `${sum.poor} poor goals`);
});

test('two weeks on the path never get stuck and ask about nearly every fact', async () => {
  const files = []; for (const id of ['accounting', 'constitution', 'celldivision', 'ecosystems', 'acids', 'motion', 'vitalsigns']) files.push(await bench.load(id));
  const run = bench.follow(files, 11); assert.deepEqual(run.stops.filter(s => !/^\d+:/.test(s)), [], 'every step the path offers can be played'); assert.ok(Math.min(...run.spent) >= 500, `a day ended early: ${run.spent.map(Math.round).join(' ')}`);
  assert.ok(run.asked.size >= run.all.length * 0.85, `${run.asked.size} of ${run.all.length} facts were asked`); const mean = run.back.reduce((a, b) => a + b, 0) / run.back.length; assert.ok(mean <= 2.5, `a missed fact comes back after ${mean.toFixed(1)} days`);
});
