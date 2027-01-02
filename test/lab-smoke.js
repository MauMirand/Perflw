'use strict';
/* Electron check of the coding lab (ADR-034): every puzzle is solved in the app the way a student does it, by typing, by the blocks and
   with the keys, and code that goes wrong or never ends does no harm. Throwaway data folder, never the real one.
   Usage: node test/lab-smoke.js [solve | deep | project | own | places | looks]   (one part of it, to run side by side; all without a word. PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots, PERFLW_SHOT_SCALE=2 in twice the size) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD, BROKEN } = require('./page-faults');
const { ALL, EVERY, solutionOf } = require('../src/lab-puzzles');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-lab-'));
const shots = process.env.PERFLW_SCREENSHOT_DIR;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child; let socket; let nextId = 0; let diagnostics = ''; const pending = new Map(); const pageErrors = []; const outside = [];
const cdp = (method, params) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject, method }); socket.send(JSON.stringify({ id, method, params })); });
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 200)}`);
  return r.result.value;
}
async function waitFor(expression, label, ms = 15000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await evaluate(expression); if (last) return last; } catch (error) { last = error.message; } await sleep(50); }
  throw new Error(`Timed out: ${label} (last: ${String(last).slice(0, 200)}). On screen: ${await evaluate("document.querySelector('#stage').innerText.slice(0, 300)")}`);
}
const q = value => JSON.stringify(value);
const click = selector => evaluate(`(() => { const el = document.querySelector(${q(selector)}); if (!el) throw new Error('Missing ' + ${q(selector)}); el.click(); return true; })()`);
const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${q(selector)}); el.value = ${q(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const text = selector => evaluate(`(document.querySelector(${q(selector)}) || {}).textContent || ''`);
const count = selector => evaluate(`document.querySelectorAll(${q(selector)}).length`);
async function key(name) { const p = { key: name, code: name.length === 1 ? (/\d/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`) : name, windowsVirtualKeyCode: name === 'Enter' ? 13 : name === 'Escape' ? 27 : name.toUpperCase().charCodeAt(0) }; await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); }
async function shot(name) { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await sleep(350); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
const step = label => console.log(`PASS ${label}`);
/* Everything on the page can be pressed with a real mouse, and no column is too narrow for its words. */
const usable = async where => { assert.deepEqual(await evaluate(DEAD), [], `${where}: in the part that moves the window`); assert.deepEqual(await evaluate(BROKEN), [], `${where}: words broken in the middle`); };
const still = () => waitFor("!document.getAnimations().some(a => a.id.startsWith('move-') || a.effect.pseudoElement?.startsWith('::view-transition'))", 'the motion is over')
  .catch(async error => { throw new Error(`${error.message}\nStill moving: ${await evaluate("JSON.stringify({ hidden: document.hidden, focus: document.hasFocus(), now: document.timeline.currentTime, all: document.getAnimations().filter(a => a.id).map(a => [a.id, a.playState, a.pending, a.currentTime, a.effect.target && a.effect.target.id]) })")}; frames in half a second: ${await evaluate("new Promise(r => { let n = 0; const f = () => { n += 1; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => r(n), 500); })")}`); }); // a motion that does not end needs frames: a window that draws none says so here

async function launch() {
  const number = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  child = spawn(require('electron'), ['-r', path.join(__dirname, 'quiet-window.js'), '.', `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_START_MS: '600', PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', chunk => { diagnostics += chunk.toString().slice(0, 2000); });
  let endpoint;
  for (let i = 0; i < 200 && !endpoint; i += 1) {
    if (child.exitCode !== null) throw new Error(`Electron exited: ${child.exitCode}\n${diagnostics}`);
    try { endpoint = (await (await fetch(`http://127.0.0.1:${number}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not ready */ }
    if (!endpoint) await sleep(100);
  }
  socket = new WebSocket(endpoint); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const d = JSON.parse(event.data);
    if (d.method === 'Runtime.exceptionThrown') pageErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') pageErrors.push(d.params.args.map(a => a.value || a.description).join(' '));
    if (d.method === 'Network.requestWillBeSent' && /^https?:(?!\/\/(tauri|ipc|perflw-image|perflw-sandbox)\.localhost\/)/.test(d.params.request.url)) outside.push(d.params.request.url);
    if (!d.id || !pending.has(d.id)) return; const p = pending.get(d.id); pending.delete(d.id); d.error ? p.reject(new Error(`${d.error.message} during ${p.method}`)) : p.resolve(d.result);
  };
  await cdp('Runtime.enable'); await cdp('Network.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: Number(process.env.PERFLW_SHOT_SCALE) || 1, mobile: false });
  await waitFor("document.readyState === 'complete' && !!window.account && (!document.getElementById('login-page').hidden || !document.getElementById('register-page').hidden)", 'the first page', 30000);
}
async function stop() {
  if (!child) return; const proc = child; child = null;
  if (proc.exitCode === null) {
    const exited = new Promise(resolve => proc.once('exit', resolve));
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls.close()' } }));
    if (!(await Promise.race([exited.then(() => true), sleep(15000).then(() => false)]))) { proc.kill(); await exited; }
  }
  if (socket) socket.close();
}


const at = () => evaluate('window.PerflwLab.at()');
const write = code => evaluate(`(() => { const e = document.querySelector('[data-lab-input]'); e.focus(); e.select(); document.execCommand('insertText', false, ${q(code)}); return e.value; })()`);
const ran = label => waitFor("window.PerflwLab.at()?.state === 'told' && !document.querySelector('[data-lab-do=run]').disabled", label, 20000);
const frames = () => count('.lab-sealed iframe'); const said = () => text('.lab-say'); const lit = kind => text(`[data-lines] .${kind}`); const press = what => click(`[data-lab-do="${what}"]`);
const hub = async () => { await press('hub'); await waitFor("window.PerflwLab.at()?.hub", 'all puzzles'); };
const open = async id => { if (!(await at()).hub) await hub(); await click(`.lab-tile[data-lab-do=to][data-v="${EVERY.findIndex(p => p.id === id)}"]`); await waitFor(`window.PerflwLab.at()?.id === ${q(id)}`, id); await sleep(260); };
const rondo = () => evaluate("(() => { const r = document.querySelector('[data-rondo]').style; return [r.getPropertyValue('--x'), r.getPropertyValue('--y')].join(); })()");
/* Nothing is cut off or lies outside the window. */
const whole = async where => assert.deepEqual(await evaluate(`[...document.querySelectorAll('.lab .lr-top, .lab-task h1, .lab-words button, .lab-work, .lab-checks li, .lab-stage > *, .lab-controls, .lab-say, .lab .lr-foot .btn')].filter(e => { const r = e.getBoundingClientRect(); return r.width < 8 || r.height < 8 || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.className || e.tagName)`), [], `${where}: outside of the window`);
const signIn = async () => {
  await click('[data-auth="register"]'); await fill('#register-email', 'coder@example.com'); await fill('#register-password', 'Lab-test-pass1'); await fill('#register-confirmation', 'Lab-test-pass1'); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Coder'); await evaluate("document.querySelector('#profile-form').requestSubmit()");
};

const part = process.argv[2] || '';
async function run() {
  await launch(); await signIn(); await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]') && !document.getElementById('main-page').hidden", 'workspace'); await click('.nav-item[data-go="learning"]');
  await waitFor(`document.querySelector('.lab-card small')?.textContent === '${ALL.length} puzzles'`, 'the card of the lab'); await still(); await usable('Learning'); await shot('lab-1-card');
  await click('.lab-card'); await waitFor("document.querySelector('[data-lab-input]') === document.activeElement", 'the lab opens with the editor ready'); await still(); assert.equal(await evaluate("document.querySelector('.co').hidden"), true, 'the companion steps aside');
  await usable('the lab'); await whole('the lab'); await shot('lab-2-open'); step('the lab opens from the Learning page');

  if (!part || part === 'solve') await solving(); if (!part || part === 'deep') await deeper(); if (!part || part === 'project') await project(); if (!part || part === 'own') await ideas(); if (!part || part === 'places') await places(); if (!part || part === 'looks') await looks(); assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
const BASICS = ALL.filter(p => p.groupAt < 5); const DEEP = ALL.filter(p => p.groupAt >= 5 && p.groupAt < 8); const LAST = ALL.filter(p => p.groupAt >= 8);
async function solveAll(list) {
  for (const [i, p] of list.entries()) {
    await waitFor(`window.PerflwLab.at()?.id === ${q(p.id)}`, p.id); await sleep(260); await usable(p.id); await whole(p.id); if (p.kind !== 'world' || p.mode === 'order') await shot(`lab-3-${p.id}`);
    if (p.mode === 'order') { for (const n of p.blocks.keys()) await click(`.pile .lab-block[data-v="${n}"]`); }
    else if (p.mode === 'predict') { assert.equal(await evaluate("document.querySelector('[data-lab-do=run]').disabled"), true, 'say it first'); const wrong = (p.answer + 1) % 3; await click(`[data-lab-do=say][data-v="${wrong}"]`); await press('run'); await ran('a wrong guess'); assert.match(await said(), /Not quite/); await shot(`lab-3-${p.id}-wrong`); await click(`[data-lab-do=say][data-v="${p.answer}"]`); }
    else {
      if (p.from) { assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), `${solutionOf(ALL.find(x => x.id === p.from))}// my own line\n`, 'the code of the step before came along'); await press('run'); await ran('the start of a step'); assert.equal((await at()).solved, false, `${p.id}: the start does not solve it`); assert.equal((await at()).state, 'told'); }
      await write(solutionOf(p) + (p.group.startsWith('Project') ? '// my own line\n' : ''));
    }
    await press('run'); if (p.kind === 'world' && p.mode === 'order') { await waitFor("window.PerflwLab.at()?.k > 1 && document.querySelector('.program .lab-block.now')", 'the block that runs is lit'); await shot('lab-3-block-runs'); }
    await waitFor("window.PerflwLab.at()?.solved", `${p.id} is solved`, 20000); assert.equal(await count('.lab-checks li.ok'), p.checks.length); assert.equal(await count('[data-lab-foot] .btn:not(.btn-quiet)'), 1, 'one primary button'); assert.equal(await count('[data-lab-dots] .on'), p.n); assert.equal(await count('[data-lab-dots] button'), p.of); assert.match(await said(), /^It works/);
    if (p.kind === 'page') await waitFor("document.querySelector('.lab-window iframe')", 'the page of the student'); await whole(`${p.id} solved`); await shot(`lab-4-${p.id}`); await click('[data-lab-next]');
    if (p.n === p.of) { await waitFor('window.PerflwLab.at()?.hub', 'all puzzles after the last of a group'); await sleep(300); await usable('all puzzles'); await shot(`lab-4-group-${p.groupAt + 1}`); if (i < list.length - 1) await click('[data-lab-next]'); }
  }
}
/* Several maps and bars. */
async function deeper() {
  // One program on three maps: a wrong one stops at the map where it fails and says so.
  await open('any-distance'); assert.equal(await text('[data-which]'), 'Map 1 of 3'); await press('run'); await ran('counted steps'); assert.match(await said(), /wrong on map 2/); assert.equal(await text('[data-which]'), 'Map 2 of 3'); await shot('lab-8-map-2');
  await evaluate("(() => { const s = document.querySelector('[data-lab-seek]'); s.value = 1; s.dispatchEvent(new Event('input', { bubbles: true })); })()"); assert.equal(await text('[data-which]'), 'Map 1 of 3', 'dragged back to the first map'); step('one program runs on several maps and shows where it fails');
  await open('sort-them-all'); await write(solutionOf(ALL.find(p => p.id === 'sort-them-all'))); await press('step'); await waitFor('window.PerflwLab.at()?.k === 1', 'the first look'); await press('step'); await press('step'); await sleep(400); assert.match(await text('[data-count]'), /^2 compared, 1 swapped$/); assert.equal(await count('.lab-bar.lit'), 2); await shot('lab-8-sorting');
  await open('find-it-fast'); await press('run'); await ran('a search that never moves on'); assert.match(await said(), /ever end/); step('bars are compared, swapped and counted step by step');
  await open(DEEP[0].id); if (await text('[data-lab-do=speed]') !== '2×') await press('speed'); await solveAll(DEEP); step(`${DEEP.length} harder puzzles are solved in the app`);
}
/* What the student thinks up (ADR-037): other ways that work, ideas said in another language, and a world, a page and a program of their own. */
async function ideas() {
  await open('until-the-wall'); await write('while (!wallAhead()) {\n  move();\n}else{\n  turnRight();\n}\n'); await press('run'); await ran('else after while'); assert.match(await said(), /Line 3.*Good idea.*only an if can have an else/); await shot('own-1-understood'); await whole('an idea explained');
  await write('while (!flagHere()) {\n  if (wallAhead()) {\n    turnRight();\n  } else {\n    move();\n  }\n}\n'); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'the own idea, said right'); assert.equal(await count('.lab-checks li.ok'), 2);
  await open('say-it-once'); await write('move();\n'.repeat(9)); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'another way'); assert.match(await said(), /Your own way works.*A loop does the walking/); assert.equal(await count('.lab-checks li.no'), 0); assert.equal(await count('[data-lab-foot] .btn:not(.btn-quiet)'), 1); await whole('another way'); await shot('own-2-own-way'); step('another way that works is solved, and an idea in other words is understood');
  // A world: walls by click and drag, taken away again, the flag moved, solved, and changed after that.
  const kind = async k => { if (!(await at()).hub) await hub(); await click(`.lab-tile[data-lab-do=make][data-v=${k}]`); await waitFor('window.PerflwLab.at()?.own', k); await sleep(300); }; const row = n => evaluate(`window.learningData.labGet({}).then(k => k.mine[0].map[${n}])`); const settled = () => sleep(1100); // the save waits 0.9 s
  const point = (x, y) => evaluate(`(() => { const m = document.querySelector('[data-map]').getBoundingClientRect(); const t = m.width / 8; return [m.left + (${x} + .5) * t, m.top + (${y} + 1.5) * t]; })()`); const mouse = async (type, [x, y], buttons) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  const stroke = async (...tiles) => { await mouse('mousePressed', await point(...tiles[0]), 1); for (const t of tiles.slice(1)) await mouse('mouseMoved', await point(...t), 1); await mouse('mouseReleased', await point(...tiles.at(-1)), 0); };
  await kind('world'); await usable('an own world'); await whole('an own world'); await stroke([1, 1], [2, 1], [3, 1]); await stroke([2, 1]); await click('[data-lab-do=brush][data-v="G"]'); await stroke([3, 0]); await click('[data-lab-do=brush][data-v="*"]'); await stroke([2, 0]); await stroke([0, 0]); await settled(); assert.deepEqual([await row(0), await row(1), await row(4)], ['S.*G....', '.#.#....', '........']); assert.equal(await count('.lab-checks li'), 2, 'a star gives it another goal');
  await evaluate("document.querySelector('[data-map]').focus()"); await click('[data-lab-do=brush][data-v="#"]'); await evaluate("document.querySelector('[data-map]').focus()"); const arrow = async k => { await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: { ArrowDown: 40, ' ': 32 }[k] }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); }; await arrow('ArrowDown'); await arrow('ArrowDown'); await arrow(' '); await settled(); assert.equal(await row(2), '#.......', 'drawn with the keys');
  await press('idea'); assert.match(await said(), /An idea/); await write('move();\nmove();\npickStar();\nmove();\n'); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'the own world is solved'); assert.match(await said(), /You made it and you solved it/); assert.equal(await count('[data-lab-foot] .btn:not(.btn-quiet)'), 1); await shot('own-3-world'); await stroke([1, 0]); assert.equal((await at()).state, 'ready', 'a new wall: to solve again'); await press('run'); await ran('the wall is there'); assert.match(await said(), /wall/); await fill('[data-lab-name]', 'Behind the wall'); step('a world is drawn with mouse and keys, solved and changed');
  // A page: both of its texts, and its mistakes at the right one.
  await kind('page'); await usable('an own page'); await whole('an own page'); await waitFor("document.querySelector('.lab-window iframe')", 'the page shows'); await click('[data-lab-do=side][data-v=html]'); assert.match(await evaluate("document.querySelector('[data-lab-input]').value"), /<h1 id="title">/); await write('<h1 id="title">Loop or list?</h1>\n<button id="go">Vote</button>\n<p id="votes">0</p>\n'); await click('[data-lab-do=side][data-v=code]'); await write('let n = 0;\ndocument.querySelector("#go").addEventListener("click", () => {\n  n = n + 1;\n  document.querySelector("#votes").textContent = n;\n});\n'); await fill('[data-lab-name]', 'Vote for a word'); await press('run'); await ran('the own page'); await sleep(500); assert.equal((await at()).state, 'told'); assert.doesNotMatch(await said(), /Line/); await shot('own-4-page');
  await write('let n = 0;\nn.a.b = 1;\n'); await click('[data-lab-do=side][data-v=html]'); await press('run'); await ran('a mistake seen from the other side'); assert.equal(await evaluate("document.querySelector('[data-lab-do=side][data-v=code]').getAttribute('aria-pressed')"), 'true'); assert.equal(await lit('bad'), '2'); step('a page is written, with what is on it and what it does');
  // A program, one made from a puzzle, and one deleted and brought back.
  await kind('print'); await write('console.log("rolled", 4);\n'); await press('run'); await ran('the own program'); assert.equal(await text('.lab-lines-out button'), 'rolled 4'); await open('say-it-once'); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'solved again'); await press('take'); await waitFor('window.PerflwLab.at()?.own', 'the own copy'); assert.equal(await evaluate("document.querySelector('[data-lab-name]').value"), 'Say it once with a loop, my way'); await sleep(300); await whole('made from a puzzle');
  await hub(); const names = () => evaluate("[...document.querySelectorAll('.lab-tile[data-lab-do=mine]')].map(b => b.textContent)"); assert.deepEqual(await names(), ['Say it once with a loop, my way', 'My program', 'Vote for a word', 'Behind the wall']); await sleep(300); await usable('own ideas'); await shot('own-5-all'); await click('.lab-tile[data-lab-do=mine]'); await waitFor('window.PerflwLab.at()?.own', 'open again'); await press('remove'); await waitFor('window.PerflwLab.at()?.hub', 'deleted'); assert.equal((await names()).length, 3); await evaluate("[...document.querySelectorAll('button')].filter(b => b.textContent === 'Undo').at(-1).click()"); await waitFor("document.querySelectorAll('.lab-tile[data-lab-do=mine]').length === 4", 'Undo brings it back');
  const kept = (await evaluate('window.learningData.labGet({})')).mine; assert.deepEqual(kept.map(x => x.title).sort(), ['Behind the wall', 'My program', 'Say it once with a loop, my way', 'Vote for a word']); assert.match(kept.find(x => x.kind === 'page').html, /votes/); step('ideas are kept, named, made from a puzzle, deleted and brought back');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 960, height: 620, deviceScaleFactor: 1, mobile: false }); for (const k of ['world', 'page', 'print']) { await kind(k); await usable(`own ${k}, small`); await whole(`own ${k}, small`); await shot(`own-6-small-${k}`); }
  step('own things fit the smallest window');
}
/* Bug hunts, a project that keeps its code, and puzzles that come back. */
async function project() {
  await open(LAST[0].id); await solveAll(LAST); step(`${LAST.length} more are solved, the project with its own code from step to step`);
  // Four days later.
  await evaluate("(() => { const real = Date.now.bind(Date); Date.now = () => real() + 4 * 86400000; })()"); await open('any-distance'); await hub(); const known = (await evaluate('window.learningData.labGet({})')).done; const back = ALL.filter(p => p.back && known[p.id]).sort((a, b) => known[a.id].localeCompare(known[b.id])); const n = back.length; assert.equal(await text('[data-lab-do=again]'), `Repeat ${n}`); await usable('puzzles to repeat'); await shot('lab-9-repeat');
  await press('again'); await waitFor('!window.PerflwLab.at()?.hub', 'the first one'); const [first, second] = back; assert.equal((await at()).id, first.id); assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), first.code, 'from its start'); assert.equal(await count('.lab-words'), 0); assert.equal(await count('[data-lab-do=hint]'), 0); await sleep(300); await shot('lab-9-from-memory'); await whole('from memory');
  await write(solutionOf(first)); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'known'); assert.match(await said(), /You still know it.*in 7 days/); await press('next'); await waitFor(`window.PerflwLab.at()?.id !== ${q(first.id)}`, 'the next to repeat'); assert.equal((await at()).id, second.id);
  await sleep(300); await press('peek'); assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), solutionOf(second)); await press('run'); await waitFor('window.PerflwLab.at()?.solved', 'with a look'); assert.match(await said(), /It works.*tomorrow/); await hub(); assert.equal(await text('[data-lab-do=again]'), `Repeat ${n - 2}`);
  const kept = await evaluate('window.learningData.labGet({})'); assert.deepEqual([kept.again[first.id].step, kept.again[second.id].step], [2, 0]); assert.equal(kept.code[first.id], solutionOf(first)); step('solved puzzles come back, from memory and with a look');
}
async function solving() {
  // Wrong first, then a mistake in the writing, all with the keys.
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 }); await ran('Ctrl+Enter runs'); assert.equal((await at()).solved, false); assert.equal(await count('.lab-checks li.no'), 1);
  await write('move();\nmov();\n'); assert.equal((await at()).state, 'ready', 'an edit takes the old result away'); assert.equal(await count('.lab-checks li.no'), 0); await press('run'); await ran('an unknown word'); assert.match(await said(), /Line 2.*“mov”/); assert.equal(await lit('bad'), '2'); await shot('lab-2-error');
  await write('move();\nmove(;\n'); await press('run'); await ran('a broken line'); assert.equal(await lit('bad'), '2');
  await write('move();\nmove();\nmove();\nmove();\nmove();\nmove();\nmove();\nmove();\n'); await press('run'); await ran('a wall'); const wall = Number(await lit('bad')); assert.match(await said(), new RegExp(`Line ${wall}.*wall`)); assert.equal((await at()).k, wall, 'the line that walked into the wall, not a line of Perflw'); step('an error is said in words, at its line');
  await evaluate("document.querySelector('[data-lab-input]').focus(); document.querySelector('[data-lab-input]').select(); document.execCommand('delete')"); for (const c of 'if (a) {') await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: c, text: c, unmodifiedText: c }); await key('Enter'); await cdp('Input.insertText', { text: 'move();' });
  assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), 'if (a) {\n  move();\n}', 'brackets close and lines move in'); assert.equal(await evaluate("(() => { const a = document.querySelector('[data-lab-input]').getBoundingClientRect(); const b = document.querySelector('[data-paint]').getBoundingClientRect(); return Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < 1; })()"), true); step('the editor closes brackets and moves lines in');
  await press('hint'); assert.match(await said(), /Hint 1/); await press('hint'); assert.match(await said(), /Hint 2/); await press('hint'); assert.match(await said(), /Hint 1/); step('two hints, one at a time, again if needed');

  // Step by step, back with the slider, and on.
  await write('move();\nmove();\nmove();\n'); const start = await rondo(); await press('step'); await waitFor("window.PerflwLab.at()?.k === 1", 'the first step'); assert.equal((await at()).state, 'paused'); assert.equal(await lit('now'), '1'); const one = await rondo(); assert.notEqual(one, start); await sleep(700); assert.equal((await at()).k, 1, 'it waits for the student');
  await press('step'); assert.equal((await at()).k, 2); assert.equal(await lit('now'), '2'); await shot('lab-2-step'); await evaluate("(() => { const s = document.querySelector('[data-lab-seek]'); s.value = 1; s.dispatchEvent(new Event('input', { bubbles: true })); })()"); assert.equal(await rondo(), one, 'back to the same place'); assert.equal(await lit('now'), '1');
  await press('play'); await ran('it plays on to the end'); await press('speed'); assert.equal(await text('[data-lab-do=speed]'), '2×'); step('step, drag back and play on, with the line that runs');

  // Code to click, and Start over that can be taken back.
  await write('move();'); await evaluate("document.querySelector('[data-lab-input]').setSelectionRange(3, 3)"); await click('.lab-words button'); assert.match(await evaluate("document.querySelector('[data-lab-input]').value"), /^move\(\);\n\S+/, 'a whole line goes below the line of the cursor');
  await write('move(); // mine'); await press('reset'); assert.notEqual(await evaluate("document.querySelector('[data-lab-input]').value"), 'move(); // mine'); await evaluate("[...document.querySelectorAll('button')].filter(b => b.textContent === 'Undo').at(-1).click()"); await waitFor("document.querySelector('[data-lab-input]').value === 'move(); // mine'", 'Undo brings the code back'); step('words can be clicked in, Start over can be undone');

  // Code that never ends: the app stays quick and takes the frame away.
  await write('while (true) {}'); await press('run'); await waitFor("document.querySelector('.lab-sealed iframe')", 'the frame'); await sleep(1200);
  const slow = await evaluate("new Promise(r => { let worst = 0; let last = performance.now(); const end = last + 900; (function f() { const now = performance.now(); worst = Math.max(worst, now - last); last = now; now < end ? setTimeout(f, 10) : r(worst); })(); })"); assert.ok(slow < 400, `the page answers while the loop runs (${Math.round(slow)} ms)`);
  await waitFor("/did not come to an end/.test(document.querySelector('.lab-say')?.textContent)", 'the loop is stopped'); assert.equal(await frames(), 0); step(`a loop without end is stopped, the page went on (longest wait ${Math.round(slow)} ms)`);
  const stat = pid => { try { return fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' '); } catch { return null; } };
  const quiet = async () => { // and it is gone from the processor too
    if (process.platform === 'win32') { // for the record: what works on after the frame is gone
      const list = () => JSON.parse(require('node:child_process').execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match '--type=renderer' } | Select-Object ProcessId,KernelModeTime,UserModeTime | ConvertTo-Json -Compress"], { encoding: 'utf8' }) || '[]');
      const a = [list()].flat(); await sleep(1000); const b = [list()].flat(); console.log('windows behind the pages, ms of work in about a second:', b.map(p => { const was = a.find(q => q.ProcessId === p.ProcessId); return was ? Math.round((p.UserModeTime - was.UserModeTime) / 10000) : 'new'; }).join(', '));
    }
    if (process.platform !== 'linux') return;
    const mine = () => { const all = fs.readdirSync('/proc').filter(d => /^\d+$/.test(d)).map(pid => [pid, stat(pid)]).filter(x => x[1]); const own = new Set([String(child.pid)]); for (let more = true; more;) { more = false; for (const [pid, f] of all) if (!own.has(pid) && own.has(f[1])) { own.add(pid); more = true; } } return new Map(all.filter(x => own.has(x[0])).map(([pid, f]) => [pid, Number(f[11]) + Number(f[12])])); };
    await sleep(500); const before = mine(); await sleep(1000); const now = mine(); const most = Math.max(...[...now].map(([pid, n]) => n - (before.get(pid) || 0))); assert.ok(now.size > 3, 'the processes of the app were found'); assert.ok(most < 60, `no process works on (${most} of 100)`);
  }; await quiet();
  // What is printed while Rondo walks, a mistake inside a click, and a solution to read.
  await write('move();\nconsole.log("here");'); await press('run'); await ran('printing in the world'); assert.match(await text('[data-lab-out]'), /here/, `It says: ${await said()}`);
  await press('hint'); await press('hint'); while (!/Hint 2/.test(await said())) await press('hint'); await press('solution'); assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), solutionOf(ALL[0]));
  await open('click-counter'); await write(solutionOf(ALL.find(p => p.id === 'click-counter')).replace('count = count + 1', 'cuont = count + 1; missing()')); await press('run'); await ran('a mistake in a click'); assert.match(await said(), /Line 6.*“missing”/); assert.equal(await lit('bad'), '6'); step('printed lines everywhere, a mistake inside a click is said, a solution can be read');
  // Watch what the names hold.
  await open('add-them-up'); await write(solutionOf(ALL.find(p => p.id === 'add-them-up')).replace('return sum', 'return 0')); await press('step'); const sum = () => evaluate("[...document.querySelectorAll('.lab-vars span')].find(b => b.querySelector('code').textContent === 'sum')?.querySelector('b').textContent"); const seen = []; for (let i = 0; i < 12 && (await at()).state !== 'told'; i += 1) { await waitFor(`window.PerflwLab.at()?.k === ${i + 1} || window.PerflwLab.at()?.state === 'told'`, `step ${i + 1}`); if ((await at()).state === 'told') break; seen.push(await sum()); if (i === 2) await shot('lab-3-watch-a-name'); if ((await at()).k === (await at()).of) break; await press('step'); }
  assert.deepEqual(seen, ['0', '20', '55', '70', '70', undefined], 'the sum grows step by step'); await ran('all steps'); step('a name can be watched while it changes');
  // The sealed frame reaches nothing.
  await open('make-a-function'); await write('let said = [];\ntry { said.push(typeof parent.learningData); } catch { said.push("closed"); }\ntry { localStorage.x = 1; said.push("open"); } catch { said.push("closed"); }\nconsole.log(said.join(" "), typeof window.learningData, typeof require);\nfunction area(a, b) { return 0; }'); await press('run'); await ran('the seal'); assert.equal(await text('.lab-lines-out button'), 'closed closed undefined undefined'); await click('.lab-lines-out button'); assert.equal(await lit('from'), '4', 'a printed line shows who printed it'); step('the code cannot reach the app, its data or files');

  // Every puzzle of the basics, in order.
  await open('first-steps'); await solveAll(BASICS);
  assert.equal(await count('.lab-tile.done'), BASICS.length); step(`all ${BASICS.length} puzzles of the basics are solved in the app`);

  // Free play: the student's page, and a click in it that never ends.
  await open('free-world'); await press('run'); await ran('free play in the world'); assert.equal((await at()).solved, false); assert.equal(await count('[data-lab-next]'), 0); await shot('lab-5-free-world');
  await open('free-page'); await press('run'); await waitFor("document.querySelector('.lab-window iframe')", 'the free page'); await sleep(400); await shot('lab-5-free-page');
  await write('setTimeout(() => { while (true) {} }, 300);'); await press('run'); await waitFor("/stopped answering/.test(document.querySelector('.lab-window')?.textContent)", 'a page that hangs is taken away', 20000); await quiet(); step('free play runs, and a page that hangs is taken away');

  // A block is dragged out of the program and back in, above the first one.
  await open('pick-the-star'); const drag = (from, to, top) => evaluate(`(() => { const el = document.querySelector(${q(from)}); const lane = document.querySelector(${q(to)}); const r = lane.getBoundingClientRect(); const data = new DataTransfer(); const go = (t, type) => t.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.left + 20, clientY: ${top} ? r.top + 1 : r.bottom - 1 })); go(el, 'dragstart'); go(lane, 'dragover'); go(lane, 'drop'); return [...document.querySelectorAll('[data-lab-lane=program] .lab-block')].map(b => Number(b.dataset.v)); })()`);
  assert.deepEqual(await drag('[data-lab-lane=program] [data-v="3"]', '[data-lab-lane=pile]', false), [0, 1, 2, 4]); assert.deepEqual(await drag('[data-lab-lane=pile] [data-v="3"]', '[data-lab-lane=program]', true), [3, 0, 1, 2, 4]); assert.deepEqual(await drag('[data-lab-lane=program] [data-v="3"]', '[data-lab-lane=program]', false), [0, 1, 2, 4, 3]); step('blocks can be dragged');

  await evaluate("document.querySelector('[data-lab-do=run]').focus()"); await key('Escape'); await waitFor(`document.querySelector('.lab-card small')?.textContent === '${BASICS.length} of ${ALL.length} solved'`, 'Escape goes back'); assert.equal(await count('body.focus-study'), 0); await still(); step('Escape closes the lab and the card knows');
  await click('.nav-item[data-go="whim"]'); await still(); await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }))"); await waitFor("!document.querySelector('#search-overlay').hidden", 'the search'); await fill('#search-input', 'coding'); await evaluate("[...document.querySelectorAll('.search-result')].find(b => /Coding lab/.test(b.textContent)).click()"); await waitFor("window.PerflwLab.at()?.id", 'Search opens the lab'); await still(); await open('wrong-price'); assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), solutionOf(ALL.find(p => p.id === 'wrong-price')), 'the code is kept'); await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }))"); await waitFor("!document.querySelector('#search-overlay').hidden", 'the search inside of the lab'); await fill('#search-input', 'learning'); await evaluate("[...document.querySelectorAll('.search-result')].find(b => /^Learning/.test(b.textContent.trim())).click()"); await waitFor("!!document.querySelector('[data-ln=lab]') && !window.PerflwLab.active()", 'Search leads back to the Learning page'); await still(); await click('[data-ln="lab"]'); await waitFor('window.PerflwLab.at()', 'and it opens again'); await still(); step('Search finds the lab and the code is kept');
}
/* The places (ADR-041): what happens in them belongs to the program, and nothing is left lying around. */
async function places() {
  const code = id => solutionOf(ALL.find(p => p.id === id)); const clean = () => waitFor("!document.querySelector('.lab-flying, .lab-puff, .feeding')", 'nothing is left over'); const filled = () => count('[data-purse] .on');
  await open('only-if-a-star'); assert.equal(await count('[data-purse] span'), 3); assert.equal(await filled(), 0); await write(code('only-if-a-star')); await press('run'); await waitFor("document.querySelector('.lab-flying')", 'a star flies to its slot'); await ran('the stars'); assert.equal(await filled(), 3); assert.equal(await count('.lab-map.won'), 1, 'the sun is up'); await clean();
  await evaluate("(() => { const s = document.querySelector('[data-lab-seek]'); s.value = 0; s.dispatchEvent(new Event('input', { bubbles: true })); })()"); assert.equal(await filled(), 0, 'dragged back, the slots are empty'); assert.equal(await count('.lab-map.won'), 0); step('stars fly to their slots, and back when the program is dragged back');
  { await open('the-queue'); assert.match(await text('[data-print]'), /comes out here/); await write(`${code('the-queue')}for (let i = 1; i <= 40; i++) console.log("line " + i);\n`); await press('run'); await ran('the printer'); await clean(); assert.equal(await count('.lab-lines-out button'), 41); const last = async why => { const now = await evaluate("(() => { const all = document.querySelectorAll('.lab-lines-out button'); const b = all[all.length - 1].getBoundingClientRect(); const f = document.querySelector('[data-feed]'); const r = f.getBoundingClientRect(); return JSON.stringify({ seen: f.scrollHeight > f.clientHeight && b.top >= r.top && b.bottom <= r.bottom + 1, at: [b.top, b.bottom], box: [r.top, r.bottom], scroll: [f.scrollTop, f.scrollHeight, f.clientHeight] }); })()"); assert.match(now, /"seen":true/, `${why}: ${now}`); }; await last('a long paper is shown at its last line'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1040, height: 640, deviceScaleFactor: 1, mobile: false }); await sleep(300); await last('and stays there when the window gets lower'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: Number(process.env.PERFLW_SHOT_SCALE) || 1, mobile: false }); await sleep(300); await evaluate("document.querySelector('[data-feed]').scrollTop = -99999"); assert.equal(await evaluate("(() => { const b = document.querySelector('.lab-lines-out button').getBoundingClientRect(); const f = document.querySelector('[data-feed]').getBoundingClientRect(); return b.top >= f.top && b.bottom <= f.bottom; })()"), true, 'the first line can be reached'); await shot('lab-p-printer'); }
  await open('say-hello'); await write('console.log(nobody);\n'); await press('run'); await ran('a mistake'); assert.equal(await evaluate("document.querySelector('[data-printer]').dataset.how"), 'no'); step('the printer shows every line and says how it went');
  await open('carry-the-biggest'); await write(code('carry-the-biggest')); await press('run'); await ran('the bars'); const last = await evaluate("document.querySelectorAll('.lab-bar').length - 1"); await waitFor(`document.querySelector('[data-climber]').dataset.place === '${last}' && ['cheer', 'clap'].includes(document.querySelector('[data-climber] .sc-who').dataset.move)`, 'Rondo is on the last bar');
  assert.ok(await evaluate("(() => { const who = document.querySelector('[data-climber]').getBoundingClientRect(); const bars = [...document.querySelectorAll('.lab-bar i')].map(b => b.getBoundingClientRect()).sort((a, b) => a.left - b.left); return Math.abs(who.bottom - bars.at(-1).top) < 8; })()"), 'it stands on the bar'); step('sorted bars are stairs');
  await evaluate("(() => { const said = window.labSaid = []; window.SpeechSynthesisUtterance = function (text) { this.text = text; }; let now = null; const voice = { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true, default: true }; Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [voice], get speaking() { return Boolean(now); }, pending: false, speak(u) { said.push(u.text); now = setTimeout(() => { now = null; u.onend({}); }, 90); }, cancel() { clearTimeout(now); now = null; } } }); })()");
  await open('first-steps'); await press('hear'); await waitFor('window.labSaid.length > 1', 'it reads'); assert.deepEqual((await evaluate('window.labSaid')).slice(0, 2), ['Take the first steps', 'Your code moves Rondo.']); assert.equal(await evaluate("document.querySelector('[data-lab-ear]').getAttribute('aria-pressed')"), 'true'); await waitFor('!window.PerflwListen.at().reading', 'it ends by itself'); assert.ok((await evaluate('window.labSaid')).some(t => /^Each move\s+is one step/.test(t)), 'code without its marks'); assert.equal(await evaluate("document.querySelector('[data-lab-ear]').getAttribute('aria-pressed')"), 'false');
  await press('hear'); await waitFor('window.PerflwListen.at().reading', 'it reads again'); await press('run'); assert.equal(await evaluate('window.PerflwListen.at().reading'), false, 'a run ends it'); await ran('the run'); step('the task is read aloud');
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await open('only-if-a-star'); await press('run'); await ran('without motion'); assert.equal(await filled(), 3); assert.equal(await count('.lab-flying, .lab-puff'), 0); await cdp('Emulation.setEmulatedMedia', { features: [] }); step('without motion everything is simply there');
}
async function looks() {
  // The smallest window, a large one, and every theme.
  const size = async (width, height) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(300); };
  for (const [w, h, name] of [[960, 620, 'small'], [1920, 1080, 'large']]) { await size(w, h); for (const p of EVERY) { await open(p.id); await usable(`${p.id}, ${name}`); await whole(`${p.id}, ${name}`); if (['pick-the-star', 'only-if-a-star', 'to-do-list', 'first-steps', 'the-maze', 'find-it-fast', 'quiz-end'].includes(p.id)) await shot(`lab-6-${name}-${p.id}`); } await hub(); await sleep(300); await shot(`lab-6-${name}-hub`); }
  assert.equal(await evaluate("document.querySelectorAll('.lab-tile:not([data-lab-do=mine])').length"), EVERY.length + 3); await size(960, 620); await open('to-do-list'); assert.equal(await evaluate("document.querySelector('[data-lab-dots]').getBoundingClientRect().right < document.querySelector('[data-lab-count] small').getBoundingClientRect().left && document.querySelector('.lab-all').getBoundingClientRect().right < document.querySelector('[data-lab-dots]').getBoundingClientRect().left"), true, 'the marks lie between the button and the count'); step('every puzzle fits in the smallest window and a large one');
  await size(1366, 820); const themes = await evaluate("[...new Set([...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => /data-theme=.?([\\w-]+)/.exec(r.selectorText || '')?.[1]).filter(Boolean))]"); assert.ok(themes.length >= 4, themes.join());
  for (const theme of themes) { await evaluate(`document.documentElement.dataset.theme = ${q(theme)}; document.documentElement.dataset.mode = ${q(theme === 'paper' ? 'light' : 'dark')}`); await open('only-if-a-star'); await press('run'); await ran(theme); await shot(`lab-7-${theme}`); }
  await evaluate("document.documentElement.dataset.theme = 'paper'; document.documentElement.dataset.mode = 'light'"); await open('to-do-list'); await press('run'); await waitFor("document.querySelector('.lab-window iframe')", 'the page in a light theme'); await sleep(300); await shot('lab-7-paper-page');
  step('every theme');
}
run().then(() => { console.log('The coding lab works.'); }, error => { console.error(error); if (pageErrors.length) console.error(pageErrors); process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); });
