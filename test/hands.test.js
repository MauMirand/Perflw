'use strict';
/* The hands-on lab (ADR-038): every task can be solved, does not begin solved, and its rules say what is wrong. */
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const H = require('../src/hands-tasks'); const { registerHands } = require('../src/hands-ipc');
const task = id => H.ALL.find(t => t.id === id); const judge = (id, state) => H.KINDS[task(id).kind].judge(task(id), state); const ok = (id, state) => H.solvedBy(judge(id, state).results);

test('every task has what the page needs, begins open and is solved by its answer', () => {
  assert.equal(new Set(H.ALL.map(t => t.id)).size, H.ALL.length); assert.deepEqual(H.FIELDS.map(f => f.tasks.length), [6, 6, 6, 6]);
  for (const t of H.ALL) {
    const k = H.KINDS[t.kind]; const begin = k.begin(t); const answer = k.solve(t); assert.ok(t.title && t.task.length && t.goals.length && t.hints.length && t.learned, t.id);
    assert.deepEqual(k.clean(t, begin), begin, t.id); assert.deepEqual(k.clean(t, answer), answer, t.id); const first = k.judge(t, begin); assert.equal(H.solvedBy(first.results), false, `${t.id} begins solved`); assert.ok(first.say, `${t.id} says nothing`);
    const last = k.judge(t, answer); assert.ok(H.solvedBy(last.results), t.id); assert.equal(last.say, ''); for (const bad of [null, 7, [], {}, { price: 51 }]) if (!(['ledger'].includes(t.kind) && bad !== 7)) assert.ok(!k.clean(t, bad) || t.kind === 'ledger', `${t.id} keeps ${JSON.stringify(bad)}`);
    for (const text of [t.title, ...t.task, ...t.hints, t.learned, first.say, ...t.goals.map(g => g.say)]) assert.doesNotMatch(text, /[·—]/, t.id);
  }
});
test('the market: lines, prices and what goes wrong', () => {
  const m = (id, s) => H.marketOf(task(id), { price: 50, d: 0, s: 0, cap: 100, ...s });
  assert.deepEqual([m('find-the-price', { price: 30 }).short, m('find-the-price', { price: 80 }).over], [40, 60]); assert.equal(m('price-by-law', { cap: 80 }).price, 50, 'a ceiling above the crossing does nothing'); assert.equal(m('price-by-law', { cap: 40 }).short, 20);
  assert.match(judge('hot-day', { price: 50, d: -20, s: 0, cap: 100 }).say, /other way/); assert.match(judge('hot-day', { price: 50, d: 20, s: 0, cap: 100 }).say, /20 buyers go home/); assert.match(judge('sell-more', { price: 50, d: 20, s: 0, cap: 100 }).say, /₱60/);
});
test('the ledger: equal amounts may change places, and a mistake is named', () => {
  assert.ok(ok('own-money', { put: { 0: 'capital:right', 1: 'cash:left' } })); assert.match(judge('own-money', { put: { 0: 'cash:right', 1: 'capital:left' } }).say, /wrong side/); assert.match(judge('own-money', { put: { 0: 'cash:left' } }).say, /not in the book/);
  assert.match(judge('own-money', { put: { 0: 'cash:left', 1: 'capital:left' } }).say, /equal/); assert.match(judge('beans-later', { put: { 0: 'supplies:left', 1: 'cash:right' } }).say, /“Cash” does not change/); assert.match(judge('a-week', { put: {} }).say, /^Number 1/);
  for (const t of H.FIELDS[1].tasks) { const s = H.KINDS.ledger.solve(t); const sum = side => H.chipsOf(t).filter((c, i) => s.put[i].endsWith(side)).reduce((n, c) => n + c.amount, 0); assert.equal(sum('left'), sum('right'), t.id); }
  assert.equal(H.balanceOf(task('a-week'), H.KINDS.ledger.solve(task('a-week')), 'cash'), 2600); assert.equal(H.balanceOf(task('a-week'), H.KINDS.ledger.solve(task('a-week')), 'payable'), 0);
});
test('circuits: series, parallel, switches and a short circuit', () => {
  const wires = (...w) => ({ wires: w.map(x => x.split(' ')), on: {} }); const t = task('side-by-side'); const at = s => H.currentsOf(t, s).lamps;
  const row = at(wires('B.+ L.a', 'L.b M.a', 'M.b B.-')); assert.ok(Math.abs(row.L - 0.5) < 0.02 && Math.abs(row.M - 0.5) < 0.02); assert.match(judge('side-by-side', wires('B.+ L.a', 'L.b M.a', 'M.b B.-')).say, /half/);
  assert.ok(judge('light-it', wires('B.+ B.-')).short); assert.match(judge('light-it', wires('B.+ L.a', 'L.a B.-')).say, /Short circuit/); assert.ok(ok('light-it', wires('B.- L.a', 'L.b B.+')), 'the lamp does not care which way');
  const s = H.KINDS.circuit.solve(task('light-it')); const flow = H.currentsOf(task('light-it'), s).wires; assert.ok(flow[0] > 0.8 && flow[1] > 0.8, 'the current runs from plus to minus');
  assert.ok(judge('add-a-switch', { ...wires('B.+ L.a', 'L.b B.-', 'S.a B.+', 'S.b B.-'), on: { S: false } }).short, 'a short circuit that waits behind an open switch'); assert.ok(ok('the-stairs', wires('B.+ S.c', 'S.1 T.2', 'S.2 T.1', 'T.c L.a', 'L.b B.-')), 'crossed wires work too');
  assert.equal(H.KINDS.circuit.clean(t, wires('B.+ L.a', 'L.a B.+')), null); assert.equal(H.KINDS.circuit.clean(t, wires('B.+ X.a')), null);
});
test('reactions: nothing appears, nothing disappears, and the smallest numbers', () => {
  assert.match(judge('make-water', { n: [1, 1, 1] }).say, /Oxygen: 2 on the left, 1 on the right/); assert.deepEqual(judge('make-water', { n: [4, 2, 4] }).results.map(r => r.ok), [true, false]); assert.match(judge('make-water', { n: [4, 2, 4] }).say, /divided by 2/);
  const count = f => H.MOLECULES[f].reduce((o, a) => ({ ...o, [a[0]]: (o[a[0]] || 0) + 1 }), {}); for (const f of Object.keys(H.MOLECULES)) { const said = Object.fromEntries([...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(x => [x[1], Number(x[2] || 1)])); assert.deepEqual(count(f), said, f); }
});
test('boards of the student: read, mixed, solved and refused in words', () => {
  for (const [kind, m] of Object.entries(H.MAKE)) { const t = H.boardTask({ id: 'own-test', kind, title: 'x', text: m.example }); assert.equal(t.trouble, '', kind); const k = H.KINDS[kind]; assert.equal(H.solvedBy(k.judge(t, k.begin(t)).results), false); assert.ok(H.solvedBy(k.judge(t, k.solve(t)).results)); assert.deepEqual(k.clean(t, k.solve(t)), k.solve(t)); }
  for (let n = 2; n <= 16; n += 1) { const seen = new Set(); for (let turn = 0; turn < 50; turn += 1) { const o = H.mixed(n, turn); seen.add(o.join()); assert.equal(new Set(o).size, n); assert.ok(o.filter((v, i) => v === i).length <= 1, `${n}: ${o}`); } assert.ok(n < 3 || seen.size > 1, `${n} things always lie the same way`); assert.notEqual(H.mixed(n, 1).join(), n > 2 ? H.mixed(n, 2).join() : ''); }
  const why = (kind, text) => H.readBoard(kind, text).trouble; assert.match(why('connect', 'a = b'), /at least 2/); assert.match(why('connect', 'a = b\nc'), /Line 2/); assert.match(why('connect', 'a = b\nA = c'), /twice/); assert.match(why('order', 'a\nb'), /at least 3/); assert.match(why('sort', 'x: a\ny: a'), /twice/); assert.match(why('sort', 'x a\ny: b'), /Line 1/); assert.match(why('order', `${'w'.repeat(200)}\nb\nc`), /too long/);
  const two = H.boardTask({ id: 'own-test', kind: 'connect', title: 'x', text: '2 + 2 = 4\n1 + 3 = 4' }); assert.ok(H.solvedBy(H.KINDS.connect.judge(two, { links: { 0: 1, 1: 0 } }).results), 'the same partner twice: either card');
});
test('what is kept: per account, only what belongs there', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-hands-')); const calls = {}; registerHands({ on: (name, keys, run) => { calls[name] = run; }, dataDir: dir, now: () => 1e12 });
  try {
    fs.mkdirSync(path.join(dir, 'learning-files', 'u1'), { recursive: true }); fs.mkdirSync(path.join(dir, 'learning-files', 'u2'), { recursive: true });
    const state = { n: [2, 1, 2] }; assert.deepEqual(calls['hands:save']('u1', { id: 'make-water', state, done: true }), { done: 1, of: 24 }); const kept = calls['hands:get']('u1'); assert.deepEqual([kept.at, kept.left['make-water'], Object.keys(kept.done)], ['make-water', state, ['make-water']]); assert.deepEqual(calls['hands:get']('u2').done, {});
    // A solved task comes back later each time it is known, and the next day when it was not.
    assert.deepEqual(kept.again, {}); assert.throws(() => calls['hands:again']('u1', { id: 'make-rust', known: true }), /not solved/); assert.throws(() => calls['hands:again']('u1', { id: 'make-water' }), /missing/); const days = known => Math.round((Date.parse(calls['hands:again']('u1', { id: 'make-water', known }).due) - 1e12) / 86400000); assert.deepEqual([true, true, true, true, false, true].map(days), [7, 21, 60, 60, 1, 3]); assert.equal(calls['hands:get']('u1').again['make-water'].step, 1); calls['hands:save']('u1', { id: 'make-water', state }); assert.equal(calls['hands:get']('u1').again['make-water'].step, 1, 'leaving a task keeps when it comes back');
    assert.throws(() => calls['hands:save']('u1', { id: 'make-water', state: { n: [2] } }), /not complete/); assert.throws(() => calls['hands:save']('u1', { id: 'nope', state }), /not in the lab/); assert.throws(() => calls['hands:get']('../x'), /Account/);
    const item = { id: 'own-abcd', kind: 'order', title: '', text: 'a\nb\nc', more: 1 }; assert.deepEqual(calls['hands:own']('u1', { item }), { id: 'own-abcd', kind: 'order', title: 'My steps', text: 'a\nb\nc', solved: false }); assert.throws(() => calls['hands:own']('u1', { item: { ...item, kind: 'toString' } }), /cannot be kept/); assert.deepEqual(calls['hands:ownRemove']('u1', { id: 'own-abcd' }), { left: 0 });
    fs.writeFileSync(path.join(dir, 'learning-files', 'u1', 'hands.json'), JSON.stringify({ left: { 'make-water': { n: 'x' }, old: {} }, done: { old: 'x', 'make-rust': 5 } })); assert.deepEqual(calls['hands:get']('u1').left, {}); assert.deepEqual(calls['hands:get']('u1').done, {});
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
