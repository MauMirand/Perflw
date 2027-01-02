'use strict';
/* Electron check of reading a lesson aloud (ADR-040): a file becomes a lesson, and a stand-in for the Windows voice notes what it is told to
   say and what is marked meanwhile. At the end the real voices of the computer say one sentence, where it has any.
   Throwaway data folder, never the real one.
   Usage: node test/listen-smoke.js   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots, PERFLW_SHOT_SCALE=2 in twice the size) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD, BROKEN } = require('./page-faults');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-listen-'));
/* A voice that says nothing, but takes its time: this machine may have none. REAL uses the voices of the computer. */
const VOICE = `(() => { if (window.__voice) return; const list = [{ name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: true }, { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true, default: false }, { name: 'Microsoft Zira - English (United States)', lang: 'en-US', localService: true, default: false }];
  const V = window.__voice = { said: [], pace: 14, now: null, list }; window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  const engine = { getVoices: () => V.list, get speaking() { return Boolean(V.now); }, pending: false, speak(u) { V.said.push({ text: u.text, voice: u.voice.name, rate: u.rate, mark: [...(CSS.highlights.get('listen') || [])].map(r => r.toString()).join('|') }); V.now = u; u.timer = setTimeout(() => { V.now = null; u.onend({}); }, 120 + u.text.length * V.pace / u.rate); }, cancel() { const u = V.now; V.now = null; if (u) { clearTimeout(u.timer); setTimeout(() => u.onerror({ error: 'interrupted' }), 0); } } };
  Object.defineProperty(window, 'speechSynthesis', { value: engine, configurable: true }); })()`;
const file = path.join(root, 'Photosynthesis.md');
fs.writeFileSync(file, `# What a plant makes
Photosynthesis is the process in which a plant makes sugar from light, water and carbon dioxide. Chlorophyll is the green pigment that catches the light. Plants look green because chlorophyll reflects green light.
# Where it happens
A chloroplast is the part of a cell where photosynthesis takes place. A stoma is a small opening in a leaf that lets carbon dioxide in and oxygen out. The chlorophyll of a leaf sits inside the chloroplast.
# What comes out
Oxygen is released because water is split by light. Animals need this oxygen to breathe. About 21% of the air is oxygen.
`);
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


const at = () => evaluate('window.PerflwLesson.at()'); const said = () => evaluate('window.__voice.said'); const press = what => click(`[data-ll="${what}"]`); const on = () => evaluate("document.querySelector('[data-ll=listen]').getAttribute('aria-pressed') === 'true'");
async function run() {
  await launch(); await evaluate('window.__real = window.speechSynthesis; window.__Real = window.SpeechSynthesisUtterance; 0'); await evaluate(VOICE);
  await click('[data-auth="register"]'); await fill('#register-email', 'listener@example.com'); await fill('#register-password', 'Lab-test-pass1'); await fill('#register-confirmation', 'Lab-test-pass1'); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Listener'); await evaluate("document.querySelector('#profile-form').requestSubmit()");
  await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]') && !document.getElementById('main-page').hidden", 'workspace'); await click('.nav-item[data-go="learning"]'); await waitFor("document.querySelector('[data-lp-new]')", 'Learning'); await still();
  const place = await evaluate("(() => { const r = document.querySelector('[data-lp-new]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"); const data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, ...place, data });
  await waitFor("document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Learn'", 'the topic'); await still(); await click('.lp-card .lp-play'); await waitFor("document.querySelector('.ll-page.k-start')", 'the lesson'); await still(); await usable('a lesson');
  await evaluate('window.__all = window.__voice.list; window.__voice.list = window.__all.slice(0, 1); 0'); await press('listen'); await waitFor("[...document.querySelectorAll('.toast')].some(t => /Windows has no voice/.test(t.textContent))", 'it is said in words', 8000); assert.equal(await on(), false); await evaluate('window.__voice.list = window.__all; 0'); step('a computer with only online voices says that it has none');
  assert.deepEqual(await said(), [], 'nothing is read before it is asked for'); await press('listen'); await waitFor('window.__voice.said.length > 0', 'it reads'); assert.equal(await on(), true);
  const first = (await said())[0]; assert.equal(first.voice, 'Microsoft David - English (United States)', 'never a voice that sends the text away'); assert.equal(first.text, await text('[data-ll-title]')); assert.equal(first.mark, first.text, 'the sentence is marked'); step('Listen reads the page with a voice of this computer');
  // It turns from idea to idea by itself, until a game waits for the student.
  await waitFor("window.PerflwLesson.at().kind === 'idea'", 'it goes on by itself', 30000); await sleep(1500); await shot('listen-1-scene'); await evaluate('window.__voice.pace = 3; 0');
  await waitFor("!['start', 'idea'].includes(window.PerflwLesson.at().kind)", 'the first game', 60000); await waitFor('!window.PerflwListen.at().reading', 'the question was read'); const game = (await at()).page; const all = await said(); await sleep(900); assert.equal((await at()).page, game, 'a game waits'); assert.ok(await on());
  assert.ok(all.some(s => /^Chlorophyll is the green pigment/.test(s.text)), JSON.stringify(all.map(s => s.text))); for (const s of all) assert.ok(!s.mark || s.mark.replace(/\s+/g, ' ').trim().length > 0 && s.text.replace(/[:\s]|blank/g, '').startsWith(s.mark.replace(/[:\s]/g, '').slice(0, 12)), `marked: ${JSON.stringify(s)}`);
  assert.ok(!all.some(s => /Subject Assistant|Think first|Page \d|in your file/.test(s.text)), 'no labels are read'); console.log('read:', JSON.stringify(all.map(s => s.text))); step('ideas turn by themselves, a game waits');
  // Keys, a word, text instead of pictures, and the end.
  await key('l'); assert.equal(await on(), false); await key('l'); await waitFor('window.PerflwListen.at().reading', 'L starts it again'); await evaluate('window.__voice.pace = 60; 0'); await click('[data-ll=to][data-v="1"]'); await key('p'); await waitFor("window.PerflwListen.at().said.length > 20", 'the page as text is read'); await sleep(200); await shot('listen-2-text');
  for (let i = 2; i < 8 && !(await count('.ll-word')); i += 1) { await evaluate(`document.querySelector('[data-ll=to][data-v="${i}"]:enabled')?.click()`); await sleep(500); } console.log('word:', await text('.ll-word'));
  { await waitFor('Boolean(window.__voice.now)', 'the page is read'); await click('.ll-word'); assert.equal(await evaluate('window.PerflwListen.at().held'), true, 'a meaning that opens makes it wait'); assert.equal(await evaluate('Boolean(window.__voice.now)'), false); const n = (await said()).length; await key('Escape'); await waitFor(`window.__voice.said.length > ${n}`, 'and on again'); step('a word that is looked up makes it wait'); }
  await evaluate('window.__voice.pace = 2; 0'); for (let i = 0; i < 120 && (await at()).kind !== 'end'; i += 1) { if (!['start', 'idea'].includes((await at()).kind) && !(await evaluate('window.PerflwListen.at().reading'))) await key('ArrowRight'); await sleep(250); }
  assert.equal((await at()).kind, 'end'); await waitFor('!window.PerflwLesson.at().listen', 'it ends with the lesson'); assert.ok((await said()).some(s => /^Because /.test(s.text)), 'the answer to a why is read'); assert.equal(await evaluate("CSS.highlights.has('listen')"), false); step('the lesson is read to its end as text too');
  // A computer without a sound card says at once that it is done: the lesson must not run through.
  await evaluate('window.__keep = window.speechSynthesis.speak; window.speechSynthesis.speak = u => setTimeout(() => u.onend({}), 0); 0'); await click('[data-ll=to][data-v="1"]'); await press('listen'); await waitFor("[...document.querySelectorAll('.toast')].some(t => /could not read this aloud/.test(t.textContent))", 'it is said in words', 8000); assert.equal(await on(), false); assert.equal((await at()).page, 1, 'it stays on its page'); await evaluate('window.speechSynthesis.speak = window.__keep; 0'); step('a computer without sound says so and stays on the page');
  // Leaving ends it.
  await evaluate('window.__voice.pace = 80; 0'); await click('[data-ll=to][data-v="1"]'); await press('listen'); await waitFor('Boolean(window.__voice.now)', 'it reads'); await key('Escape'); await waitFor("!document.querySelector('.ll')", 'the lesson is closed'); assert.equal(await evaluate('Boolean(window.__voice.now) || window.PerflwListen.at().reading'), false, 'silent'); step('leaving ends the voice');
  await click('.nav-item[data-go="settings"], [data-go="settings"]'); await waitFor("document.querySelector('[data-action=read-speed]')", 'the settings'); await still(); assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-action=read-voice]')].map(b => b.textContent)"), ['David', 'Zira']); await evaluate("[...document.querySelectorAll('[data-action=read-voice]')].at(-1).click()"); await evaluate("document.querySelector('[data-action=read-speed][data-value=fast]').click()"); await sleep(200); const last = (await said()).at(-1); assert.match(last.voice, /Zira/); assert.equal(last.rate, 1.25); await evaluate("document.querySelector('[data-action=read-speed]').scrollIntoView({ block: 'center' })"); await shot('listen-3-settings'); step('voice and speed are chosen in the settings');
  // The real ones, for the record: a server may have voices and no sound card.
  console.log('real voices:', JSON.stringify(await evaluate(`(async () => { const E = window.__real; if (!E) return 'none'; for (let i = 0; i < 30 && !E.getVoices().length; i += 1) await new Promise(r => setTimeout(r, 100)); const all = E.getVoices().map(v => [v.name, v.lang, v.localService, v.default]); const v = E.getVoices().find(x => x.localService); if (!v) return { all }; const u = window.__u = new window.__Real('This is how I read your lessons.'); u.voice = v; const from = performance.now(); const how = await new Promise(r => { u.onstart = () => { window.__began = true; }; u.onend = () => r('said'); u.onerror = e => r(e.error); setTimeout(() => r('no answer'), 9000); E.speak(u); }); return { all, how, began: Boolean(window.__began), ms: Math.round(performance.now() - from) }; })()`)));
  assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
run().then(() => { console.log('Reading aloud works.'); }, async error => { console.error(error); if (pageErrors.length) console.error(pageErrors); try { await shot('failed-listen'); } catch { /* the window is gone */ } process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); });
