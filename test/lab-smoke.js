'use strict';
/* Electron check of the coding lab (ADR-034): every puzzle is solved in the app the way a student does it, by typing, by the blocks and
   with the keys, and code that goes wrong or never ends does no harm. Throwaway data folder, never the real one.
   Usage: node test/lab-smoke.js   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD, BROKEN } = require('./page-faults');
const { ALL, solutionOf } = require('../src/lab-puzzles');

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
    if (d.method === 'Network.requestWillBeSent' && /^https?:/.test(d.params.request.url)) outside.push(d.params.request.url);
    if (!d.id || !pending.has(d.id)) return; const p = pending.get(d.id); pending.delete(d.id); d.error ? p.reject(new Error(`${d.error.message} during ${p.method}`)) : p.resolve(d.result);
  };
  await cdp('Runtime.enable'); await cdp('Network.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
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
const ran = label => waitFor("window.PerflwLab.at()?.state === 'ready' && document.querySelector('.lab-checks li.ok, .lab-checks li.no, .lab-bad') && !document.querySelector('[data-lab-do=run]').disabled", label);
const frames = () => count('.lab iframe');
const open = async id => { await click(`[data-lab-dots] button:nth-child(${ALL.findIndex(p => p.id === id) + 1})`); await waitFor(`window.PerflwLab.at()?.id === ${q(id)}`, id); };
const signIn = async () => {
  await click('[data-auth="register"]'); await fill('#register-email', 'coder@example.com'); await fill('#register-password', 'Lab-test-pass1'); await fill('#register-confirmation', 'Lab-test-pass1'); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Coder'); await evaluate("document.querySelector('#profile-form').requestSubmit()");
};

async function run() {
  await launch(); await signIn(); await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]') && !document.getElementById('main-page').hidden", 'workspace'); await click('.nav-item[data-go="learning"]');
  await waitFor("document.querySelector('.lab-card small')?.textContent === '16 puzzles'", 'the card of the lab'); await still(); await usable('Learning'); await shot('lab-1-card');
  await click('.lab-card'); await waitFor("document.querySelector('[data-lab-input]') === document.activeElement", 'the lab opens with the editor ready'); await still(); assert.equal(await evaluate("document.querySelector('.co').hidden"), true, 'the companion steps aside');
  await usable('the lab'); step('the lab opens from the Learning page');

  // Wrong first, then a mistake in the writing, then right, all with the keys.
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 }); await ran('Ctrl+Enter runs'); assert.equal((await at()).solved, false); assert.equal(await count('.lab-checks li.no'), 1);
  await write('move();\nmov();\n'); await click('[data-lab-do="run"]'); await ran('an unknown word'); assert.match(await text('.lab-bad'), /Line 2.*“mov”/); assert.equal(await text('.lab-lines .bad'), '2'); await shot('lab-2-error');
  await write('move();\nmove(;\n'); await click('[data-lab-do="run"]'); await ran('a broken line'); assert.equal(await text('.lab-lines .bad'), '2'); step('an error is said in words, at its line');
  await evaluate("document.querySelector('[data-lab-input]').focus(); document.querySelector('[data-lab-input]').select(); document.execCommand('delete')"); for (const c of 'if (a) {') await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: c, text: c, unmodifiedText: c }); await key('Enter'); await cdp('Input.insertText', { text: 'move();' });
  assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), 'if (a) {\n  move();\n}', 'brackets close and lines move in'); assert.equal(await evaluate("(() => { const a = document.querySelector('[data-lab-input]').getBoundingClientRect(); const b = document.querySelector('[data-lab-paint]').getBoundingClientRect(); return Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < 1; })()"), true); step('the editor closes brackets and moves lines in');
  await click('[data-lab-do="hint"]'); await click('[data-lab-do="hint"]'); assert.equal(await count('.lab-hint'), 2); assert.equal(await count('[data-lab-do="hint"]'), 0); step('two hints, one at a time');

  // Code that never ends: the app stays quick and takes the frame away.
  await write('while (true) {}'); await click('[data-lab-do="run"]'); await waitFor("document.querySelector('.lab-sealed iframe')", 'the frame'); await sleep(1200);
  const slow = await evaluate("new Promise(r => { let worst = 0; let last = performance.now(); const end = last + 900; (function f() { const now = performance.now(); worst = Math.max(worst, now - last); last = now; now < end ? setTimeout(f, 10) : r(worst); })(); })"); assert.ok(slow < 400, `the page answers while the loop runs (${Math.round(slow)} ms)`);
  await waitFor("/did not come to an end/.test(document.querySelector('.lab-bad')?.textContent)", 'the loop is stopped'); assert.equal(await frames(), 0); step(`a loop without end is stopped, the page went on (longest wait ${Math.round(slow)} ms)`);
  if (process.platform === 'linux') { // and it is gone from the processor too
    const stat = pid => { try { return fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' '); } catch { return null; } };
    const mine = () => { const all = fs.readdirSync('/proc').filter(d => /^\d+$/.test(d)).map(pid => [pid, stat(pid)]).filter(x => x[1]); const own = new Set([String(child.pid)]); for (let more = true; more;) { more = false; for (const [pid, f] of all) if (!own.has(pid) && own.has(f[1])) { own.add(pid); more = true; } } return new Map(all.filter(x => own.has(x[0])).map(([pid, f]) => [pid, Number(f[11]) + Number(f[12])])); };
    await sleep(500); const before = mine(); await sleep(1000); const now = mine(); const most = Math.max(...[...now].map(([pid, n]) => n - (before.get(pid) || 0))); assert.ok(now.size > 3, 'the processes of the app were found'); assert.ok(most < 60, `no process works on (${most} of 100)`);
  }
  // The sealed frame reaches nothing.
  await open('make-a-function'); await write('let said = [];\ntry { said.push(typeof parent.learningData); } catch { said.push("closed"); }\ntry { localStorage.x = 1; said.push("open"); } catch { said.push("closed"); }\nconsole.log(said.join(" "), typeof window.learningData, typeof require);\nfunction area(a, b) { return 0; }'); await click('[data-lab-do="run"]'); await ran('the seal'); assert.equal(await text('.lab-out pre'), 'closed closed undefined undefined'); step('the code cannot reach the app, its data or files');

  // Every puzzle, in order.
  await open('first-steps');
  for (const [i, p] of ALL.entries()) {
    await waitFor(`window.PerflwLab.at()?.id === ${q(p.id)}`, p.id); await sleep(260); await usable(p.id); if (p.kind !== 'world' || i === 6) await shot(`lab-3-${p.id}`);
    if (p.mode === 'order') { for (const n of p.blocks.keys()) await click(`.pile .lab-block[data-v="${n}"]`); } else await write(solutionOf(p));
    await click('[data-lab-do="run"]'); await waitFor("window.PerflwLab.at()?.solved", `${p.id} is solved`); assert.equal(await count('.lab-checks li.ok'), p.checks.length); assert.equal(await count('.lab-foot .btn:not(.btn-quiet), [data-lab-foot] .btn:not(.btn-quiet)'), 1, 'one primary button'); assert.equal(await count(`[data-lab-dots] .on`), i + 1);
    if (p.kind === 'page') await waitFor("document.querySelector('[data-lab-page] iframe')", 'the page of the student'); await shot(`lab-4-${p.id}`); if (i < ALL.length - 1) await click('[data-lab-next]');
  }
  step('all 16 puzzles are solved in the app');

  // A block is dragged out of the program and back in, above the first one.
  await open('pick-the-star'); const drag = (from, to, top) => evaluate(`(() => { const el = document.querySelector(${q(from)}); const lane = document.querySelector(${q(to)}); const r = lane.getBoundingClientRect(); const data = new DataTransfer(); const go = (t, type) => t.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.left + 20, clientY: ${top} ? r.top + 1 : r.bottom - 1 })); go(el, 'dragstart'); go(lane, 'dragover'); go(lane, 'drop'); return [...document.querySelectorAll('[data-lab-lane=program] .lab-block')].map(b => Number(b.dataset.v)); })()`);
  assert.deepEqual(await drag('[data-lab-lane=program] [data-v="3"]', '[data-lab-lane=pile]', false), [0, 1, 2, 4]); assert.deepEqual(await drag('[data-lab-lane=pile] [data-v="3"]', '[data-lab-lane=program]', true), [3, 0, 1, 2, 4]); assert.deepEqual(await drag('[data-lab-lane=program] [data-v="3"]', '[data-lab-lane=program]', false), [0, 1, 2, 4, 3]); step('blocks can be dragged');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 960, height: 620, deviceScaleFactor: 1, mobile: false }); await sleep(300); await usable('the smallest window'); await shot('lab-5-small'); await open('to-do-list'); await usable('the smallest window'); await shot('lab-5-small-page'); assert.equal(await evaluate("document.querySelector('[data-lab-dots]').getBoundingClientRect().right < document.querySelector('[data-lab-count] small').getBoundingClientRect().left"), true, 'the marks end before the count');
  await evaluate("document.documentElement.dataset.theme = 'paper'; document.documentElement.dataset.mode = 'light'");
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
  await sleep(300); await click('[data-lab-do=run]'); await waitFor("document.querySelector('[data-lab-page] iframe')", 'the page in a light theme'); await shot('lab-6-paper'); await open('only-if-a-star'); await shot('lab-6-paper-map');
  await evaluate("document.querySelector('[data-lab-do=run]').focus()"); await key('Escape'); await waitFor("document.querySelector('.lab-card small')?.textContent === 'All puzzles solved'", 'Escape goes back'); assert.equal(await count('body.focus-study'), 0); await still(); step('Escape closes the lab and the card knows');
  await click('.lab-card'); await waitFor("document.querySelector('[data-lab]')", 'open again'); await still(); await open('wrong-price'); assert.equal(await evaluate("document.querySelector('[data-lab-input]').value"), solutionOf(ALL.find(p => p.id === 'wrong-price')), 'the code is kept'); step('the code is kept');
  assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
run().then(() => { console.log('The coding lab works.'); }, error => { console.error(error); if (pageErrors.length) console.error(pageErrors); process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true }); });
