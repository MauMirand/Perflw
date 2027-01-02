'use strict';
/* Electron check of the hands-on lab (ADR-038): every task is solved in the app with a real mouse, the way a student does it, and boards
   are written, played and kept. Throwaway data folder, never the real one.
   Usage: node test/hands-smoke.js [tasks | boards | looks]   (one part of it, to run side by side; all without a word. PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots, PERFLW_SHOT_SCALE=2 in twice the size) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD, BROKEN } = require('./page-faults');
const HT = require('../src/hands-tasks');
const { ALL, FIELDS, KINDS } = HT;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-hands-'));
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


const at = () => evaluate('window.PerflwHands.at()'); const press = (what, v) => click(`[data-hd-do="${what}"]${v === undefined ? '' : `[data-v="${v}"]`}`); const said = () => text('.hands .lab-say'); const taskOf = id => ALL.find(t => t.id === id);
const hub = async () => { await press('hub'); await waitFor('window.PerflwHands.at()?.hub', 'all tasks'); };
const open = async id => { if (!(await at()).hub) await hub(); await press('to', ALL.findIndex(t => t.id === id)); await waitFor(`window.PerflwHands.at()?.id === ${q(id)}`, id); await sleep(300); };
/* Nothing is cut off, lies outside the window or needs scrolling in the scene; no words lie over each other in the drawings. */
const whole = async where => {
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.hands .lr-top, .hands .lab-task h1, .hands .lab-name, .hands .lab-checks li, .hd-scene, .hd-scene > *, .hs-stand, .hd-chip, .hd-card, .hd-account, .hd-count, .hd-copies svg, .hd-dot .ink, .hands .lab-say, .hands .lr-foot .btn')].filter(e => { const r = e.getBoundingClientRect(); return r.width < 6 || r.height < 6 || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => (e.className.baseVal ?? e.className) || e.tagName)`), [], `${where}: outside of the window`);
  assert.deepEqual(await evaluate(`['.hd-scene', '.hd-left'].map(s => document.querySelector(s)).filter(e => e && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)).map(e => e.className + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight)`), [], `${where}: has to be scrolled`);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.hd-copies')].filter(c => { const b = c.getBoundingClientRect(); return [...c.children].some(m => { const r = m.getBoundingClientRect(); return r.top < b.top - 1 || r.bottom > b.bottom + 1; }); }).length`), 0, `${where}: molecules are cut off`);
};
const middle = selector => evaluate(`(() => { const r = document.querySelector(${q(selector)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
const mouse = (type, [x, y], buttons = 0) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
const drag = async (a, b) => { await mouse('mouseMoved', a); await mouse('mousePressed', a, 1); for (const k of [0.1, 0.5, 1]) await mouse('mouseMoved', [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], 1); await mouse('mouseReleased', b); };
const tap = async selector => { const p = await middle(selector); await mouse('mousePressed', p, 1); await mouse('mouseReleased', p); };
const arrow = async k => { await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k] }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };
const ctrl = async k => { const p = { key: k, code: `Key${k.toUpperCase()}`, modifiers: 2, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }; await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); };
const now = async () => (await at()).now; const undo = () => evaluate("[...document.querySelectorAll('button')].filter(b => b.textContent === 'Undo').at(-1).click()");
const signIn = async () => {
  await click('[data-auth="register"]'); await fill('#register-email', 'hands@example.com'); await fill('#register-password', 'Lab-test-pass1'); await fill('#register-confirmation', 'Lab-test-pass1'); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Hands'); await evaluate("document.querySelector('#profile-form').requestSubmit()");
};

const part = process.argv[2] || '';
async function run() {
  await launch(); await signIn(); await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]') && !document.getElementById('main-page').hidden", 'workspace'); await click('.nav-item[data-go="learning"]');
  await waitFor(`document.querySelector('[data-ln=hands] small')?.textContent === '${ALL.length} tasks'`, 'the card of the lab'); await still(); await usable('Learning'); await shot('hands-1-card');
  await click('[data-ln=hands]'); await waitFor('window.PerflwHands.at()?.hub', 'the first time it shows all fields'); await still(); await usable('all tasks'); await shot('hands-2-hub'); step('the hands-on lab opens with every field');
  if (!part || part === 'tasks') await tasks(); if (!part || part === 'boards') await boards(); if (!part || part === 'looks') await looks(); assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
/* Each answer, made by hand. */
const byHand = {
  async market(t) {
    for (const [k, v] of Object.entries(t.answer)) {
      for (let n = 0; n < 4 && (await now())[k] !== v; n += 1) {
        const from = await middle(k === 'price' || k === 'cap' ? `[data-hd-grab=${k}] .tag` : `[data-hd-grab=${k}] .knob`); const px = await evaluate("document.querySelector('.hd-market svg').getScreenCTM().a"); const by = v - (await now())[k];
        await drag(from, k === 'price' || k === 'cap' ? [from[0], from[1] - by * 3.4 * px] : [from[0] + by * 5 * px, from[1]]);
      }
    }
  },
  async ledger(t) { const put = KINDS.ledger.solve(t).put; for (const [i, to] of Object.entries(put)) { if (i % 2) { await tap(`.hd-events [data-v="${i}"]`); await tap(`[data-hd-do=put][data-v="${to}"]`); } else await drag(await middle(`.hd-events [data-v="${i}"]`), await middle(`[data-hd-drop="${to}"]`)); } },
  async circuit(t) { for (const [i, w] of t.answer.entries()) { const [a, b] = w.split(' ').map(e => `[data-hd-drag="${e}"] .ink`); if (i % 2) { await tap(a); await tap(b); } else await drag(await middle(a), await middle(b)); } },
  async atoms(t) { for (const [i, n] of t.answer.entries()) for (let k = 1; k < n; k += 1) await press('more', i); },
};
async function tasks() {
  for (const f of FIELDS) {
    for (const t of f.tasks) {
      await open(t.id); await usable(t.id); await whole(t.id); await press('check'); assert.equal((await at()).solved, false); assert.equal(await text('.hands .lab-say b'), 'Not yet'); assert.ok(await count('.hands .lab-checks .no') > 0); await whole(`${t.id}, not yet`);
      await byHand[t.kind](t); assert.ok(HT.solvedBy(KINDS[t.kind].judge(t, await now()).results), `${t.id} by hand: ${JSON.stringify(await now())}`); assert.equal(await count('.hands .lab-checks .no'), 0, 'a change takes the old result away'); await press('check'); await waitFor('window.PerflwHands.at()?.solved', `${t.id} is solved`);
      assert.equal(await count('.hands .lab-checks .ok'), t.kind === 'ledger' ? 1 : t.goals.length); assert.equal(await count('[data-hd-foot] .btn:not(.btn-quiet)'), 1, 'one primary button'); await usable(`${t.id} solved`); await whole(`${t.id} solved`); await shot(`hands-3-${t.id}`);
    }
    await press('next'); await waitFor('window.PerflwHands.at()?.hub', 'after the last of a field'); assert.equal(await text('[data-hd-title]'), f.won); step(`${f.title}: ${f.tasks.length} tasks solved by hand`);
  }
  await shot('hands-4-all-solved');
  // With the keys, taken back, hints, a solution, a wire cut and a switch flipped.
  await open('find-the-price'); await press('reset'); assert.equal((await now()).price, 80); await press('undo'); assert.equal((await now()).price, 50); await evaluate("document.querySelector('[data-hd-grab=price]').focus()"); await arrow('ArrowUp'); await arrow('ArrowUp'); assert.equal((await now()).price, 60); assert.equal(await evaluate("document.activeElement.dataset.hdGrab"), 'price', 'the keys stay on the line'); await arrow('ArrowDown');
  await press('hint'); assert.match(await said(), /Hint 1/); await press('hint'); await press('solution'); assert.equal((await now()).price, 50); step('keys, Start over, Undo, hints and a solution');
  await open('light-it'); await press('reset'); await tap('[data-hd-drag="B.+"] .ink'); assert.equal((await at()).pick, 'B.+'); await tap('[data-hd-drag="B.-"] .ink'); await waitFor("document.querySelector('.hd-warn')", 'a short circuit is shown'); await shot('hands-4-short'); await press('check'); assert.match(await said(), /Short circuit/); await evaluate("document.querySelector('.hd-wire').focus()"); await key('Enter'); assert.deepEqual((await now()).wires, [], 'a wire is cut with the keys');
  await open('add-a-switch'); const level = () => evaluate("document.querySelector('.lamp').dataset.level"); assert.equal(await level(), '0'); await tap('[data-hd-do=flip] .plate'); assert.ok(Number(await level()) > 0.95, 'the lamp lights at once'); await shot('hands-4-lit'); step('a short circuit, a cut wire and a switch');
  // The places around the tasks follow what the student does.
  const crowd = () => evaluate("['has', 'waits', 'away'].map(c => document.querySelectorAll('.hs-one.' + c).length)"); await open('too-cheap'); await press('reset'); const grab = k => evaluate(`document.querySelector('[data-hd-grab=${k}]').focus()`); await grab('price'); assert.deepEqual(await crowd(), [10, 0, 10]); await arrow('ArrowDown'); await arrow('ArrowDown'); assert.deepEqual(await crowd(), [8, 4, 8]); assert.equal(await count('.hs-glasses .there'), 0); for (let i = 0; i < 4; i += 1) await arrow('ArrowUp'); assert.deepEqual(await crowd(), [8, 0, 12]); assert.equal(await count('.hs-glasses .there'), 4, 'four times five glasses stay on the counter');
  await ctrl('z'); assert.equal((await now()).price, 55); await ctrl('z'); await ctrl('y'); assert.equal((await now()).price, 55, 'forward again'); assert.equal(await evaluate("document.activeElement.dataset.hdGrab"), 'price'); await open('coffee-machine'); await press('reset'); assert.equal(await count('.hs-thing.machine.there'), 0); await tap('.hd-events [data-v="0"]'); await tap('[data-hd-do=put][data-v="equipment:left"]'); assert.equal(await count('.hs-thing.machine.there'), 1, 'the machine stands in the shop'); await open('light-it'); assert.equal(await evaluate("document.querySelector('.hs-room').dataset.lit"), '0'); step('the market, the shop and the room show what it means, and steps go back and forward');
  await open('the-stairs'); const ways = new Set(); await press('check'); for (let i = 0; i < 60 && (i < 5 || (await at()).trying); i += 1) { ways.add(await evaluate("[...document.querySelectorAll('.switch [role=switch]')].map(s => s.getAttribute('aria-checked')).join()")); await sleep(60); } assert.equal(ways.size, 4, 'every way the switches can stand is shown'); assert.equal((await at()).trying, false); await press('check'); await waitFor('window.PerflwHands.at().trying', 'it tries them again'); await tap('[data-hd-do=flip][data-v=S] .plate'); assert.equal((await at()).trying, false, 'the student goes on'); await ctrl('z');
  await open('make-rust'); await press('less', 0); await press('check'); await waitFor("document.querySelectorAll('.hs-fly i').length === 9", 'three iron and six oxygen atoms fly'); await shot('hands-4-fly'); await waitFor("!document.querySelector('.hs-fly')", 'they have landed'); assert.equal(await count('.hd-copies g.missing'), 1, 'one iron atom is missing'); await ctrl('z'); assert.equal(await count('.hd-copies g.missing'), 0); await press('check'); step('switches are tried one by one, atoms fly to their places');
  // Three days later solved tasks are back.
  await hub(); await evaluate("window.realNow = Date.now; Date.now = () => window.realNow() + 4 * 86400000; true"); await press('leave'); await waitFor("document.querySelector('[data-ln=hands]')", 'back'); await still(); await click('[data-ln=hands]'); await waitFor("document.querySelector('.lab-again')", 'tasks are back'); await still(); await usable('tasks to repeat'); await shot('hands-4-again'); const back = Number(/\d+/.exec(await text('[data-hd-do=again]'))[0]); assert.equal(back, ALL.length); await press('again'); await waitFor('window.PerflwHands.at()?.again', 'from memory'); const t1 = taskOf((await at()).id); assert.deepEqual(await now(), KINDS[t1.kind].begin(t1), 'from its start'); assert.equal(await count('[data-hd-do=hint]'), 0); await sleep(300); await whole('from memory'); await sleep(300); await byHand[t1.kind](t1); await press('check'); await waitFor('window.PerflwHands.at().solved', 'known'); assert.match(await said(), /You still know it.*in 7 days/); await press('next'); await waitFor(`window.PerflwHands.at()?.again && window.PerflwHands.at().id !== ${q(t1.id)}`, 'the next one'); await press('solution'); await press('check'); assert.match(await said(), /tomorrow/); await evaluate('Date.now = window.realNow; true'); const again = (await evaluate('window.learningData.handsGet({})')).again; assert.equal(again[t1.id].step, 2); assert.equal(Object.keys(again).length, 2); await hub(); step('solved tasks come back after some days');
  await open('own-money'); await tap('.hd-account [data-hd-do=chip]'); await tap('.hd-account .pick'); assert.equal(Object.keys((await now()).put).length, 1, 'an amount is taken out again'); await sleep(900); const kept = await evaluate('window.learningData.handsGet({})'); assert.equal(Object.keys(kept.done).length, ALL.length); assert.equal(Object.keys(kept.left['own-money'].put).length, 1);
  await evaluate("document.querySelector('[data-hd-do=check]').focus()"); await key('Escape'); await waitFor("document.querySelector('[data-ln=hands] small')?.textContent === 'All tasks solved'", 'Escape goes back'); await still(); step('everything is kept and Escape goes back');
  await click('.nav-item[data-go="whim"]'); await still(); await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }))"); await waitFor("!document.querySelector('#search-overlay').hidden", 'the search'); await fill('#search-input', 'chemistry'); await evaluate("[...document.querySelectorAll('.search-result')].find(b => /Hands-on lab/.test(b.textContent)).click()"); await waitFor('window.PerflwHands.at()', 'Search opens it'); await still(); await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }))"); await waitFor("!document.querySelector('#search-overlay').hidden", 'the search inside of the lab'); await fill('#search-input', 'learning'); await evaluate("[...document.querySelectorAll('.search-result')].find(b => /^Learning/.test(b.textContent.trim())).click()"); await waitFor("!!document.querySelector('[data-ln=hands]') && !window.PerflwHands.active()", 'Search leads back to the Learning page'); await still(); await click('[data-ln="hands"]'); await waitFor('window.PerflwHands.at()', 'and it opens again'); await still(); if (!(await at()).hub) await hub(); step('Search finds it');
}
async function boards() {
  const make = async (kind, lines, name) => { if (!(await at()).hub) await hub(); await press('make', kind); await waitFor("document.activeElement?.matches('[data-hd-text]')", 'ready to write'); await sleep(300); await usable(kind); assert.equal(await evaluate("document.querySelector('[data-hd-do=check]').disabled"), true); await fill('[data-hd-text]', lines.split('\n')[0]); assert.ok((await said()).length > 10); await fill('[data-hd-text]', lines); await fill('[data-hd-name]', name); await whole(`${kind}, written`); await shot(`hands-5-${kind}-written`); await press('cover'); assert.equal(await count('[data-hd-text]'), 0, 'the answers are hidden'); await whole(kind); };
  const won = async kind => { await press('check'); await waitFor('window.PerflwHands.at()?.solved', `${kind} is solved`); await whole(`${kind} solved`); await shot(`hands-5-${kind}-solved`); };
  await make('connect', 'Mitochondria = makes energy for the cell\nNucleus = holds the DNA\nRibosome = builds proteins\nCell membrane = decides what gets in', 'Parts of a cell'); const pin = v => `.hd-card[data-v="${v}"]`; await tap(pin('l0')); await tap(pin('r1')); await drag(await middle(pin('l1')), await middle(pin('r0'))); await drag(await middle(pin('r2')), await middle(pin('l2'))); await tap(pin('l3')); await tap(pin('r3')); await press('check'); assert.match(await said(), /2 of 4 are right/); assert.equal(await count('.hd-connect path.no'), 2); await shot('hands-5-connect-wrong');
  await drag(await middle(pin('l0')), await middle(pin('r0'))); await tap(pin('l1')); await tap(pin('r1')); await won('connect'); step('pairs are written, connected, corrected');
  await make('order', 'Ask a question\nMake a guess you can test\nRun the experiment\nLook at the results\nSay what you found', 'The scientific method'); const place = i => `.hd-order li:nth-child(${i + 1}) .hd-card`; for (let i = 0; i < 5; i += 1) { const where = (await now()).order.indexOf(i); if (where !== i) { if (i % 2) { await tap(place(where)); await tap(place(i)); } else await drag(await middle(place(where)), await middle(place(i))); await sleep(280); } } /* the cards slide to their places */ assert.deepEqual((await now()).order, [0, 1, 2, 3, 4]); await evaluate("document.querySelector('.hd-order .hd-card').focus()"); await arrow('ArrowDown'); assert.deepEqual((await now()).order, [1, 0, 2, 3, 4]); await arrow('ArrowUp'); await won('order'); step('steps are put in order by mouse and keys');
  await make('sort', 'Solid: ice, iron, wood\nLiquid: water, oil, milk\nGas: steam, oxygen', 'Solid, liquid or gas'); const groups = [0, 0, 0, 1, 1, 1, 2, 2]; for (const [i, g] of groups.entries()) { if (i % 2) { await tap(`.hd-pile [data-v="${i}"]`); await tap(`[data-hd-do=into][data-v="${g}"]`); } else await drag(await middle(`.hd-pile [data-v="${i}"]`), await middle(`.hd-group[data-hd-drop="${g}"]`)); await sleep(280); } await won('sort'); step('things are sorted into groups');
  await hub(); const names = () => evaluate("[...document.querySelectorAll('[data-hd-do=board]')].map(b => b.textContent)"); assert.deepEqual(await names(), ['Solid, liquid or gas', 'The scientific method', 'Parts of a cell']); await sleep(300); await usable('own boards'); await shot('hands-5-boards'); await click('[data-hd-do=board]'); await waitFor('window.PerflwHands.at()?.own', 'open again'); assert.deepEqual((await now()).into, {}, 'a board begins mixed again'); await press('remove'); await waitFor('window.PerflwHands.at()?.hub', 'deleted'); assert.equal((await names()).length, 2); await undo(); await waitFor("document.querySelectorAll('[data-hd-do=board]').length === 3", 'brought back'); await sleep(300);
  const kept = (await evaluate('window.learningData.handsGet({})')).boards; assert.deepEqual(kept.map(b => [b.title, b.solved]).sort(), [['Parts of a cell', true], ['Solid, liquid or gas', true], ['The scientific method', true]]); step('boards are kept, deleted and brought back');
  await press('make', 'connect'); await sleep(300); await fill('[data-hd-text]', '<img src=x onerror=alert(1)> = <b>a</b>\nplain = 2'); assert.equal(await count('.hd-scene img, .hd-scene .hd-card b'), 0, 'what is written is only text'); await press('remove'); await sleep(300);
  // Looking at a new board leaves nothing behind, and Escape lets go of a card that is being dragged.
  const before = await count('[data-hd-do=board]'); await press('make', 'order'); await sleep(300); await hub(); await sleep(200); assert.equal(await count('[data-hd-do=board]'), before, 'an empty board is not kept'); assert.equal((await evaluate('window.learningData.handsGet({})')).boards.length, before);
  await evaluate("[...document.querySelectorAll('[data-hd-do=board]')].find(b => /Solid/.test(b.textContent)).click()"); await waitFor('window.PerflwHands.at()?.own', 'the board'); await sleep(300); const card = await middle('.hd-pile .hd-card'); await mouse('mouseMoved', card); await mouse('mousePressed', card, 1); await mouse('mouseMoved', [card[0] + 30, card[1] + 50], 1); assert.equal(await count('.ghost'), 1); await key('Escape'); assert.equal(await count('.ghost'), 0, 'the card is let go'); assert.ok(await at()); await mouse('mouseReleased', [card[0] + 30, card[1] + 50]); assert.deepEqual((await now()).into, {}); step('no empty boards, and Escape lets go');
}
async function looks() {
  const wrong = []; const fits = async where => { try { await usable(where); await whole(where); } catch (error) { wrong.push(error.message.split('\n').filter(l => /^[a-z]|^\+ +'/.test(l)).join(' ')); } };
  const size = async (width, height) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(300); };
  for (const [w, h, name] of [[960, 620, 'small'], [1920, 1080, 'large']]) { await size(w, h); for (const t of ALL) { await open(t.id); await press('hint'); while (!/solution/.test(await said())) await press('hint'); await press('solution'); await sleep(60); await fits(`${t.id}, ${name}`); await press('check'); await waitFor('window.PerflwHands.at()?.solved', t.id); await fits(`${t.id} solved, ${name}`); if (['hot-day', 'a-week', 'the-stairs', 'make-sugar'].includes(t.id)) await shot(`hands-6-${name}-${t.id}`); } await hub(); await sleep(300); await usable(`all tasks, ${name}`); await shot(`hands-6-${name}-hub`); } assert.deepEqual(wrong, []); step('every task fits in the smallest window and a large one');
  await size(1366, 820); const themes = await evaluate("[...new Set([...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => /data-theme=.?([\\w-]+)/.exec(r.selectorText || '')?.[1]).filter(Boolean))]"); assert.ok(themes.length >= 4, themes.join());
  for (const theme of themes) { await evaluate(`document.documentElement.dataset.theme = ${q(theme)}; document.documentElement.dataset.mode = ${q(theme === 'paper' ? 'light' : 'dark')}`); for (const id of theme === 'paper' ? ['price-by-law', 'part-now', 'side-by-side', 'burn-gas'] : ['side-by-side']) { await open(id); await shot(`hands-7-${theme}-${id}`); } } step('every theme');
}
run().then(() => { console.log('The hands-on lab works.'); }, async error => { console.error(error); if (pageErrors.length) console.error(pageErrors); try { await shot('failed'); } catch { /* the window is gone */ } process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); });
