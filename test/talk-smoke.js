'use strict';
/* Electron check of practicing a talk (ADR-039): a made-up voice from a sound file speaks into the app, which measures it, plays it and keeps
   only the numbers. Throwaway data folder, never the real one.
   Usage: node test/talk-smoke.js [long]   (`long` speaks for a whole minute, for pictures. PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots, PERFLW_SHOT_SCALE=2 in twice the size) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD, BROKEN } = require('./page-faults');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-talk-'));
const long = process.argv[2] === 'long';
/* A voice: syllables that swell and fade, with silence of 2.6 seconds in it. The fake microphone plays the file again and again. */
const voice = path.join(root, 'voice.wav');
(() => {
  const rate = 48000; const parts = long ? [[11, 0.3], [1.1, 0], [13, 0.34], [2.7, 0], [14, 0.3], [0.9, 0], [12, 0.28], [1, 0], [9, 0.3]] : [[3, 0.3], [2.6, 0], [3, 0.3], [0.9, 0]]; const total = Math.round(parts.reduce((n, p) => n + p[0], 0) * rate); const b = Buffer.alloc(44 + total * 2); let at = 0;
  for (const [s, loud] of parts) for (let i = 0; i < Math.round(s * rate) && at < total; i += 1, at += 1) { const t = i / rate; const swell = 0.35 + 0.65 * Math.abs(Math.sin(t * 9.4 + Math.sin(t * 2.1))); b.writeInt16LE(Math.round(32767 * (loud * swell * Math.sin(2 * Math.PI * (150 + 30 * Math.sin(t * 3)) * t) + 0.0004 * (Math.random() - 0.5))), 44 + at * 2); }
  b.write('RIFF', 0); b.writeUInt32LE(36 + total * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(total * 2, 40); fs.writeFileSync(voice, b);
})();
const FAKE = ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${voice}`];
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
  child = spawn(require('electron'), ['-r', path.join(__dirname, 'quiet-window.js'), '.', `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...FAKE, ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_START_MS: '600', PERFLW_TEST_ARGS: FAKE.join(' '), PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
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


const at = () => evaluate('window.PerflwTalk.at()'); const press = (what, v) => click(`[data-talk-do="${what}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
const whole = async where => {
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.talk .lr-top, .talk .lab-task h1, .talk .lab-name, .hd-scene, .tk-clock, .tk-bar, .tk-wave, .tk-play, .tk-facts div, .talk .lab-say, .talk .lr-foot .btn, .tk-points li, .tk-time button')].filter(e => { const r = e.getBoundingClientRect(); return r.width < 6 || r.height < 6 || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.className || e.tagName)`), [], `${where}: outside of the window`);
  assert.deepEqual(await evaluate(`['.hd-scene', '.hd-left'].map(s => document.querySelector(s)).filter(e => e && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)).map(e => e.className + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + e.scrollHeight + '/' + e.clientHeight)`), [], `${where}: has to be scrolled`);
};
const signIn = async () => {
  await click('[data-auth="register"]'); await fill('#register-email', 'speaker@example.com'); await fill('#register-password', 'Lab-test-pass1'); await fill('#register-confirmation', 'Lab-test-pass1'); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Speaker'); await evaluate("document.querySelector('#profile-form').requestSubmit()");
};
/* How many microphone tracks are open, counted from the start. */
const WATCH = `(() => { const M = navigator.mediaDevices; const ask = M.getUserMedia.bind(M); window.openTracks = new Set(); const watch = t => { openTracks.add(t); const stop = t.stop.bind(t); t.stop = () => { openTracks.delete(t); stop(); }; const clone = t.clone.bind(t); t.clone = () => watch(clone()); return t; }; M.getUserMedia = async o => { const s = await ask(o); s.getTracks().forEach(watch); return s; }; })()`;
const open = () => evaluate('openTracks.size'); const record = async () => { await press('record'); await waitFor("window.PerflwTalk.at().state === 'on' || window.PerflwTalk.at().trouble", 'the microphone opens', 8000); assert.equal((await at()).trouble, ''); };
async function run() {
  await launch(); await signIn(); await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]') && !document.getElementById('main-page').hidden", 'workspace'); await click('.nav-item[data-go="learning"]'); await waitFor("document.querySelector('[data-ln=hands]')", 'the card'); await still(); await evaluate(WATCH);
  await click('[data-ln=hands]'); await waitFor('window.PerflwHands.at()?.hub', 'the hands-on lab'); await still(); await usable('the lab'); await click('[data-hd-do=talk][data-v="0"]'); await waitFor("window.PerflwTalk.at()?.state === 'plan'", 'a talk'); await still(); await usable('a talk'); await whole('a talk'); assert.equal(await open(), 0, 'the microphone is closed');
  await fill('[data-talk-name]', 'How photosynthesis works'); await fill('[data-talk-text]', 'A leaf makes sugar from light\nWhy every animal needs this\nWater, air and sunlight go in\nSugar and oxygen come out\nNo leaf, no breakfast'); await press('time', 1); assert.equal(await evaluate("document.querySelector('[data-talk-do=time][aria-pressed=true]').textContent"), '1 min'); await shot('talk-1-plan'); step('a talk is planned from a beginning');
  await press('record'); await waitFor("window.PerflwTalk.at().state === 'count'", 'the countdown'); await press('cancel'); assert.equal((await at()).state, 'plan'); await waitFor('openTracks.size === 0', 'closed after Cancel'); step('Cancel closes the microphone');
  await record(); const began = Date.now(); assert.ok(await open() > 0); await waitFor("document.querySelectorAll('.tk-level .on').length > 5", 'the level moves with the voice'); await waitFor("document.querySelector('[data-class]')?.dataset.mood === 'nod'", 'the class nods', 9000); await whole('recording'); await shot('talk-2-recording'); await sleep(began + (long ? 65000 : 12000) - Date.now()); await key(' '); await waitFor("window.PerflwTalk.at().state === 'told'", 'the result'); await waitFor('openTracks.size === 0', 'closed after the recording'); const { heard } = await at(); console.log('measured:', JSON.stringify(heard)); assert.ok(heard.heard, 'the voice was heard'); assert.ok(Math.abs(heard.seconds - (long ? 65 : 12)) < 2.5, `${heard.seconds} s`); assert.ok(heard.pauses.some(p => Math.abs(p.to - p.from - (long ? 2.7 : 2.6)) < 0.25), 'the silence is found'); assert.ok(await count('.tk-wave .gap') >= 1); await usable('the result'); await whole('the result'); step('a voice is recorded and its long pause is found');
  await press('play'); await waitFor('window.PerflwTalk.at().playing && window.PerflwTalk.at().place > 0.4', 'it plays'); await press('play'); assert.equal((await at()).playing, false); const wave = await evaluate("(() => { const r = document.querySelector('.tk-wave').getBoundingClientRect(); return [r.left + r.width * .75, r.top + 60]; })()"); for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: wave[0], y: wave[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await waitFor(`Math.abs(window.PerflwTalk.at().place - ${heard.seconds * 0.75}) < 0.6`, 'a click in the picture goes there'); await press('said', 0); await press('said', 1); await press('said', 3); await shot('talk-3-result'); step('listen, go to a place, tick what was said');
  // The recording stays until a new one has begun.
  await press('edit'); assert.equal((await at()).state, 'plan'); await fill('[data-talk-text]', 'A leaf makes sugar from light\nA new point\nWhy every animal needs this\nSugar and oxygen come out'); await press('back'); assert.equal((await at()).state, 'told'); const kept0 = await evaluate("[...document.querySelectorAll('.tk-points button')].map(b => b.getAttribute('aria-checked'))"); assert.equal(kept0.length, 4); assert.equal(kept0[1], 'false', 'a new point is not ticked'); await press('play'); await waitFor('window.PerflwTalk.at().playing', 'the same recording plays'); await press('play');
  await press('record'); await waitFor("window.PerflwTalk.at().state === 'count'", 'the countdown'); await press('cancel'); assert.equal((await at()).state, 'told', 'Cancel goes back to the recording'); await evaluate("window.askMic = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotReadableError'); }; 0"); await press('record'); await waitFor("document.querySelector('.tk-trouble')", 'another app has the microphone'); await press('back'); assert.equal((await at()).state, 'told'); await evaluate('navigator.mediaDevices.getUserMedia = window.askMic; 0'); step('a recording is kept until the next one has begun');
  await press('edit'); await fill('[data-talk-text]', 'A leaf makes sugar from light\nWhy every animal needs this\nWater, air and sunlight go in\nSugar and oxygen come out\nNo leaf, no breakfast'); await press('back');
  await record(); await sleep(2000); await press('stop'); await waitFor("window.PerflwTalk.at().takes === 2 && window.PerflwTalk.at().state === 'told'", 'a second take'); assert.match(await text('[data-talk-advice]'), /Say more/); assert.equal(await count('.tk-takes li'), 2); await sleep(900);
  for (const [w, h, name] of [[960, 620, 'small'], [1920, 1080, 'large']]) { await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(300); await usable(`the result, ${name}`); await whole(`the result, ${name}`); await shot(`talk-4-${name}-result`); await press('edit'); await sleep(250); await whole(`the plan, ${name}`); await shot(`talk-4-${name}-plan`); await record(); await sleep(1500); await whole(`recording, ${name}`); await press('stop'); await waitFor("window.PerflwTalk.at().state === 'told'", 'a take'); await sleep(250); } step('the smallest window and a large one');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false }); await record(); await press('hub'); await waitFor('window.PerflwHands.at()?.hub', 'back in the lab while recording'); await waitFor('openTracks.size === 0', 'leaving closes the microphone'); await sleep(300); await usable('the lab with a talk'); const kept = (await evaluate('window.learningData.handsGet({})')).talks; assert.equal(kept.length, 1); assert.deepEqual([kept[0].title, kept[0].minutes, kept[0].takes.length, kept[0].takes[0].said], ['How photosynthesis works', 1, 4, 3]); const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push(p); } })(path.join(root, 'learning-files')); assert.ok(files.length && files.every(f => f.endsWith('.json')), 'no sound on the disk'); step('leaving closes the microphone, and only numbers are kept');
  await click(`[data-hd-do=talk][data-v="${kept[0].id}"]`); await waitFor("window.PerflwTalk.at()?.takes === 4", 'the talk again'); await still(); await press('hide'); assert.equal(await count('.tk-points'), 0); await shot('talk-5-again'); await press('remove'); await waitFor('window.PerflwHands.at()?.hub', 'deleted'); await still(); assert.equal(await count('[data-hd-do=talk]'), 4); await evaluate("[...document.querySelectorAll('button')].filter(b => b.textContent === 'Undo').at(-1).click()"); await waitFor("document.querySelectorAll('[data-hd-do=talk]').length === 5", 'brought back'); step('points can be hidden, a talk deleted and brought back');
  // A page inside a sealed frame gets no microphone.
  assert.equal(await evaluate(`new Promise(r => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('allow', 'microphone *'); f.src = location.protocol === 'http:' ? 'http://perflw-sandbox.localhost/frame/' : 'perflw-sandbox://frame/'; const on = e => { if (e.source !== f.contentWindow) return; if (e.data.type === 'ready') f.contentWindow.postMessage({ type: 'render', html: '<script>(async () => { let s = "none"; try { await navigator.mediaDevices.getUserMedia({ audio: true }); s = "open"; } catch (e) { s = "closed"; } parent.postMessage({ type: "mic", s }, "*"); })()<' + '/script>' }, '*'); if (e.data.type === 'mic') { removeEventListener('message', on); f.remove(); r(e.data.s); } }; addEventListener('message', on); document.body.append(f); setTimeout(() => r('no answer'), 6000); })`), 'closed'); step('a sealed frame gets no microphone');
  await evaluate("navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotFoundError'); }; 0"); await click('[data-hd-do=talk][data-v="3"]'); await waitFor("window.PerflwTalk.at()?.state === 'plan'", 'another talk'); await still(); await press('record'); await waitFor("/No microphone/.test(document.querySelector('.tk-trouble')?.textContent)", 'it is said in words'); await whole('no microphone'); await shot('talk-6-none'); step('a missing microphone is said in words');
  assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
run().then(() => { console.log('Practicing a talk works.'); }, async error => { console.error(error); if (pageErrors.length) console.error(pageErrors); try { await shot('failed-talk'); } catch { /* the window is gone */ } process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); });
