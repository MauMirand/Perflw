'use strict';
/* The coding lab (ADR-034): every puzzle can be solved, its start does not solve it, and what comes back from the frame is made safe.
   The puzzles that use a page need a browser; test/lab-smoke.js solves all of them in the app. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const vm = require('node:vm');
const { ALL, FREE, EVERY, solutionOf, dueNow } = require('../src/lab-puzzles');
const R = require('../src/lab-runner');
const STAGE = require('../src/lab-stage');
const { registerLab } = require('../src/lab-ipc');

/* The scripts of a run, one after the other, as the frame does it. */
function run(puzzle, code, said = puzzle.options ? puzzle.options[puzzle.answer] : null) {
  const sent = []; const box = { parent: { postMessage: m => sent.push(JSON.parse(JSON.stringify(m))) }, console: {}, addEventListener() {} }; box.window = box; vm.createContext(box);
  for (const script of R.scriptsOf(puzzle, code, { said })) { try { vm.runInContext(script, box, { timeout: 500 }); } catch (error) { if (error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw error; box.window.onerror(`Uncaught ${error}`, '', 1); } }
  const end = sent.find(m => m.type === 'end'); return R.cleaned(end, puzzle);
}
const all = r => r.results.every(x => x.ok); const byId = id => ALL.find(p => p.id === id); const plain = ALL.filter(p => p.kind !== 'page');

test('every puzzle has its words, its checks and two hints, and its own id', () => {
  assert.equal(new Set(ALL.map(p => p.id)).size, ALL.length);
  for (const p of ALL) {
    assert.ok(p.title && p.task.length && p.checks.length && p.hints.length === 2 && p.learned, p.id); assert.ok(['world', 'print', 'page', 'bars'].includes(p.kind) && ['write', 'fix', 'order', 'predict'].includes(p.mode), p.id);
    for (const map of p.maps || (p.map ? [p.map] : [])) { assert.equal(new Set([...map, p.map[0]].map(r => r.length)).size, 1, `${p.id}: the rows are as long as each other`); assert.equal(map.length, p.map.length, `${p.id}: every map has the size of the first`); assert.equal(map.join('').replace(/[^SG]/g, '').length, 2, p.id); }
    assert.doesNotMatch(JSON.stringify([p.title, p.task, p.hints, p.checks.map(c => c.say)]), /[·—]/, p.id);
  }
});
for (const p of plain) test(`${p.id}: the solution solves it, the start does not`, () => {
  const good = run(p, solutionOf(p)); assert.deepEqual([good.problem, good.results.map(r => r.ok)], [null, p.checks.map(() => true)]);
  if (p.mode === 'predict') { for (const [i, o] of p.options.entries()) assert.equal(all(run(p, p.code, o)), i === p.answer, `${p.id}: ${o}`); assert.equal(all(run(p, p.code, null)), false); } else assert.equal(all(run(p, p.code || '')), false);
});
test('every step knows its line, also inside a loop and a function', () => {
  assert.deepEqual(run(byId('say-it-once'), 'function go() {\n  move();\n}\nfor (let i = 0; i < 2; i++) {\n  go();\n}\nturnLeft();').steps.map(s => s.line), [2, 2, 7]);
});
test('a moment follows from the steps alone, so going back shows the same as playing', () => {
  const p = byId('pick-the-star'); const { steps } = run(p, solutionOf(p)); const at = STAGE.stateAt(p, steps, 3); assert.deepEqual([at.x, at.y, at.picked, at.seen], [2, 0, ['2,0'], ['0,0', '1,0']]); assert.deepEqual(STAGE.stateAt(p, steps, 0).picked, []);
  const spin = run(p, 'turnLeft();\nturnLeft();\nturnLeft();\nturnLeft();\nturnLeft();').steps; assert.equal(STAGE.stateAt(p, spin, 5).turn, -450, 'it turns on, never back the long way');
});
test('free play runs, has nothing to solve and can be kept', () => {
  assert.equal(EVERY.length, ALL.length + FREE.length); const p = FREE[0]; const r = run(p, p.code); assert.equal(r.problem, null); assert.equal(r.steps.at(-1).do, 'pick'); assert.deepEqual(r.results, []);
});
test('what the names hold is noted line by line, and the code stays the same code', () => {
  const p = byId('add-them-up'); const r = run(p, solutionOf(p)); const sums = r.steps.map(s => (s.vars.find(v => v[0] === 'sum') || [])[1]).filter(Boolean); assert.deepEqual(sums, ['0', '20', '55', '70', '70']); assert.equal(r.steps.at(-1).line, 9);
  assert.equal(R.traced('let a = 1;').startsWith('let a = 1; '), true); for (const odd of ['let a = 1;\ndo\n  a++;\nwhile (a < 3);', 'let t = `one;\ntwo;`;', '/* let a = 1;\nb; */ let c;']) assert.equal(R.traced(odd), odd);
  const free = { kind: 'print', checks: [] }; const out = code => run(free, code).out.map(o => o.text); assert.deepEqual(out('let a = 1;\nif (a > 1) a = 5;\nelse a = 7;\nif (a)\n  a = a + 1;\nfor (let i = 0; i < 2; i++) a++;\nconsole.log(a);\nfunction f(x) {\n  if (x)\n    return 1;\n  return 2;\n}\nconsole.log(f(0), f(1));'), ['10', '2 1']);
  for (const q of ALL.filter(x => x.kind === 'print')) assert.equal(R.traced(solutionOf(q)).split('\n').length, solutionOf(q).split('\n').length);
});
test('a word with a capital letter is explained', () => {
  assert.match(R.inWords("Uncaught SyntaxError: Unexpected token '{'"), /small letters/); assert.match(R.inWords("Uncaught SyntaxError: Unexpected identifier 'name'"), /“name” was not expected/); assert.match(R.inWords("Uncaught SyntaxError: Unexpected token '}'"), /bracket/);
});
test('blocks in another order do not solve it', () => {
  for (const p of ALL.filter(x => x.mode === 'order')) { assert.equal(all(run(p, [...p.blocks].reverse().join('\n'))), false, p.id); if (p.extra.length) assert.equal(all(run(p, [...p.blocks.slice(0, 1), ...p.extra, ...p.blocks.slice(1)].join('\n'))), false, p.id); }
});
test('shortcuts do not count', () => {
  const p = byId('say-it-once'); const long = run(p, 'move();\n'.repeat(9)); assert.deepEqual(long.results.map(r => r.ok), [true, false]);
  assert.equal(run(p, `${'move();\n'.repeat(9)}// for`).results[1].ok, false, 'a word in a comment'); assert.equal(run(p, `${'move();\n'.repeat(9)}"for";`).results[1].ok, false, 'a word in a text');
  assert.equal(all(run(byId('wrong-price'), 'console.log(70);')), false); assert.equal(all(run(byId('say-hello'), 'const me = 1; let name = `Bo`; console.log(`Hello, ${name}!`);')), true, 'another way that is right');
});
test('Rondo stops at a wall and at a missing star, and a loop without end is cut', () => {
  const p = byId('first-steps'); const wall = run(p, 'turnLeft();\nmove();\nmove();'); assert.deepEqual(wall.steps.map(s => s.do), ['turn', 'bump']); assert.match(R.inWords(wall.problem.message), /wall/);
  assert.match(R.inWords(run(p, 'pickStar();').problem.message), /no star/); assert.equal(wall.problem.line, 2, 'the line of the student, not of the runner'); const long = run(p, 'while (true) turnLeft();'); assert.equal(long.steps.length, R.LIMITS.steps); assert.match(R.inWords(long.problem.message), /ever end/);
  const loud = run(byId('make-a-function'), 'while (true) console.log(1);'); assert.equal(loud.out.length, R.LIMITS.lines); assert.match(R.inWords(loud.problem.message), /ever end/);
});
test('a wrong answer says what came back, and what a check prints is not shown', () => {
  const r = run(byId('make-a-function'), 'function area(w, h) { console.log("in"); return w + h; }\nconsole.log(area(3, 4));'); assert.deepEqual(r.out, [{ text: 'in', line: 1 }, { text: '7', line: 2 }], 'each line knows who printed it'); assert.deepEqual(r.results[0], { ok: false, got: '7' });
  assert.equal(run(byId('make-a-function'), 'function area(w, h) { return String(w * h); }').results[0].ok, false, 'a text is not a number');
  assert.deepEqual(run(byId('make-a-function'), 'console.log([1, 2], { a: "x" }, null, undefined, true); function area(a, b) { return a * b; }').out.map(o => o.text), ['[1, 2] {"a":"x"} null undefined true']);
});
test('errors are said in words for a beginner', () => {
  assert.match(R.inWords('Uncaught ReferenceError: mov is not defined'), /“mov”/); assert.match(R.inWords('Uncaught SyntaxError: Unexpected end of input'), /bracket/); assert.match(R.inWords('Uncaught TypeError: foo is not a function'), /“foo”/); assert.equal(R.inWords('Uncaught RangeError: Something else'), 'Something else');
});
test('the page keeps the code inside its own script', () => {
  const p = byId('make-a-function'); const doc = R.documentOf(p, 'console.log("</script><img src=x>"); // <!-- <script>', { run: 4 }); const inside = doc.split('<script>').length; assert.equal(doc.split('</script>').length, inside - 1, 'the comment opens one more'); assert.ok(!doc.includes('"</script>'));
assert.ok(doc.includes('<script>console.log("<\\/script>'), 'the first line of the code is the first of its script');
});
test('a report that is not what it should be becomes a safe one', () => {
  const p = byId('first-steps'); assert.deepEqual(R.cleaned(null, p), { out: [], problem: null, steps: [], results: [{ ok: false, got: '' }] });
  const r = R.cleaned({ out: [{}, 1, { text: 'x'.repeat(9999), line: 'q' }], steps: [{ do: 'fly' }, { do: 'move', x: 'a', y: 1, way: 0 }], results: [{ ok: 'yes', got: 5 }], problem: { message: 7, line: 'z' } }, p);
  assert.equal(r.out[2].text.length, R.LIMITS.text); assert.equal(r.out[2].line, 0); assert.deepEqual(r.steps, [{ do: 'move', x: 0, y: 1, way: 0, line: 0 }]); assert.deepEqual(r.results, [{ ok: false, got: '' }]); assert.deepEqual(r.problem, { message: '7', line: 0 });
});
test('what is solved and written is kept for each account', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-lab-')); const on = new Map(); registerLab({ on: (c, keys, work) => on.set(c, work), dataDir, now: () => 0 }); const get = u => on.get('lab:get')(u, {}); const save = (u, a) => on.get('lab:save')(u, a);
  assert.deepEqual(get('u'), { version: 1, at: '', done: {}, code: {}, again: {} }); assert.deepEqual(save('u', { id: 'first-steps', code: 'move();', done: true }), { done: 1, of: ALL.length }); save('u', { id: 'the-corner', code: '' });
  const kept = get('u'); assert.equal(kept.at, 'the-corner'); assert.deepEqual(kept.done, { 'first-steps': '1970-01-01T00:00:00.000Z' }); assert.deepEqual(kept.code, { 'first-steps': 'move();', 'the-corner': '' }); assert.deepEqual(get('v').done, {});
  save('u', { id: 'first-steps', code: 'x' }); assert.ok(get('u').done['first-steps'], 'solved stays solved'); assert.throws(() => save('u', { id: 'nope' }), /not in the lab/); assert.throws(() => save('u', { id: 'first-steps', code: 'x'.repeat(R.LIMITS.code + 1) }), /too long/); assert.throws(() => get('../u'), /Account/);
});

test('one program on several maps: it stops where it goes wrong and says on which', () => {
  const p = byId('any-distance'); const r = run(p, 'move();\nmove();\nmove();'); assert.deepEqual(r.steps.map(s => s.do), ['move', 'move', 'move', 'start', 'move', 'move', 'move'], 'the third map is not tried'); assert.deepEqual(r.results, [{ ok: false, got: '', run: 1 }]); assert.equal(r.problem, null);
  const at = STAGE.stateAt(p, r.steps, 5); assert.deepEqual([at.run, at.x, at.seen.length], [1, 1, 1], 'the second map begins anew'); assert.equal(STAGE.stateAt(p, r.steps, 3).run, 0);
  const crash = run(p, 'while (true) {\n  move();\n}'); assert.equal(crash.problem.line, 2); assert.equal(crash.steps.filter(s => s.do === 'start').length, 0, 'nothing runs after a mistake'); assert.equal(all(crash), false);
  assert.equal(all(run(p, 'let n = 0;\nconst far = 1;\nwhile (!flagHere()) { n += far; move(); }')), true, 'names of one run are not in the way of the next');
  const maze = byId('the-maze'); assert.ok(run(maze, solutionOf(maze)).steps.length < 200, 'short enough to watch');
});
test('bars: a swap moves both, places that do not exist are said, and looks are counted', () => {
  const p = byId('sort-them-all'); const r = run(p, solutionOf(p)); const end = STAGE.barsAt(p, r.steps, r.steps.length); assert.deepEqual(end.order.map(i => p.lists[2][i]), [1, 2, 3, 4, 5, 6]); assert.equal(end.run, 2); assert.deepEqual(STAGE.barsAt(p, r.steps, 0).order, [0, 1, 2, 3, 4]);
  const off = run(p, 'for (let i = 0; i < size; i++) {\n  bigger(i, i + 1);\n}'); assert.equal(off.problem.line, 2); assert.equal(R.inWords(off.problem.message), 'There is no bar in place 5. The places go from 0 to 4.');
  assert.match(R.inWords(run(p, 'while (true) bigger(0, 1);').problem.message), /ever end/);
  const f = byId('find-it-fast'); const slow = run(f, 'for (let i = 0; i < size; i++) {\n  if (look(i) === wanted) {\n    take(i);\n    break;\n  }\n}'); assert.deepEqual(slow.results.map(x => x.ok), [true, false], 'one after the other finds it, but needs too many looks');
  assert.equal(STAGE.barsAt(p, [{ do: 'swap', a: 99, b: 0 }], 1).swapped, 0);
});
test('a project goes on with the solution of the step before', () => {
  const steps = ALL.filter(p => p.from); assert.equal(steps.length, 5); for (const p of steps) { assert.equal(p.code, byId(p.from).solution); assert.equal(p.n, byId(p.from).n + 1); assert.equal(p.html, byId(p.from).html); }
});
test('a function that calls itself without end is explained', () => {
  assert.match(R.inWords('Uncaught RangeError: Maximum call stack size exceeded'), /never stops/);
});
test('a solved puzzle comes back later each time it is known, and tomorrow if not', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-lab-')); const on = new Map(); const DAY = 86400000; let time = 0; registerLab({ on: (c, keys, work) => on.set(c, work), dataDir, now: () => time }); const get = () => on.get('lab:get')('u', {}); const again = known => on.get('lab:again')('u', { id: 'first-steps', known }); const due = () => dueNow(get(), time).map(p => p.id);
  assert.throws(() => again(true), /not solved/); on.get('lab:save')('u', { id: 'first-steps', code: 'x', done: true }); on.get('lab:save')('u', { id: 'a-copy', code: 'x', done: true }); assert.deepEqual(due(), []); time = 3 * DAY; assert.deepEqual(due(), ['first-steps'], 'a guess does not come back');
  assert.deepEqual(again(true), { step: 2, due: new Date(10 * DAY).toISOString() }); assert.deepEqual(due(), []); time = 10 * DAY; assert.deepEqual(due(), ['first-steps']); assert.deepEqual(again(false), { step: 0, due: new Date(11 * DAY).toISOString() });
  for (let i = 0; i < 9; i += 1) again(true); assert.equal(get().again['first-steps'].step, 4); assert.equal(get().code['first-steps'], 'x'); assert.throws(() => again('yes'), /missing/);
  assert.ok(ALL.filter(p => p.group.startsWith('Project')).every(p => !p.back));
});
