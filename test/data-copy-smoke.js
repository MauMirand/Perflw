'use strict';
/* Electron check of the copy of all data and of changing the password (ADR-035), through Settings as a student does it: save a copy, change
   things, take the copy back, start again. Throwaway data folder, never the real one.
   Usage: node test/data-copy-smoke.js   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-copy-app-'));
const stick = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-stick-')); const from = path.join(stick, 'chosen');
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
async function shot(name) { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await sleep(350); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
const step = label => console.log(`PASS ${label}`);

async function launch() {
  const number = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  child = spawn(require('electron'), ['-r', path.join(__dirname, 'quiet-window.js'), '.', `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_COPY_INTO: stick, PERFLW_TEST_COPY_FROM: from, PERFLW_TEST_START_MS: '600', PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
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

const OLD = 'Copy-test-pass1'; const NEW = 'Copy-test-pass2';
const settings = async () => { await click('[data-go="settings"]'); await waitFor("document.querySelector('.settings-wrap')", 'Settings'); await sleep(400); };
const signIn = async password => { await waitFor("!document.getElementById('login-page').hidden", 'the sign-in'); await fill('#login-email', 'copy@example.com'); await fill('#login-password', password); await evaluate("document.querySelector('#login-form').requestSubmit()"); };
const names = () => evaluate("window.workspaceData.projects(true).then(l => l.map(p => p.name).sort().join())"); const file = path.join('learning-files', 'x', 'a.txt');
async function run() {
  await launch(); if (await evaluate("document.getElementById('register-page').hidden")) await click('[data-auth="register"]'); await fill('#register-email', 'copy@example.com'); await fill('#register-password', OLD); await fill('#register-confirmation', OLD); await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Copy'); await evaluate("document.querySelector('#profile-form').requestSubmit()"); await waitFor("!document.getElementById('main-page').hidden", 'workspace'); await evaluate("window.workspaceData.createProject('Before')"); const first = await names(); fs.mkdirSync(path.join(root, 'learning-files', 'x'), { recursive: true }); fs.writeFileSync(path.join(root, file), 'old');
  await settings(); await evaluate("document.querySelector('[data-action=copy-save]').scrollIntoView({ block: 'center' })"); await shot('copy-1-settings'); await click('[data-action=copy-save]'); await waitFor("/Saved as/.test(document.body.innerText)", 'the copy is said to be there'); const made = fs.readdirSync(stick).find(n => /^Perflw copy/.test(n)); assert.ok(made); assert.ok(!fs.existsSync(path.join(stick, made, 'session.bin'))); await waitFor("/Last copy/.test(document.querySelector('.settings-wrap').textContent)", 'the day of the copy'); step('a copy is saved from Settings');

  await click('[data-action=password-open]'); await fill('.password-form [name=current]', 'Wrong-password-9'); await fill('.password-form [name=next]', NEW); await fill('.password-form [name=confirmation]', NEW); await evaluate("document.querySelector('.password-form').requestSubmit()"); await waitFor("/current password is not right/.test(document.querySelector('.password-form').textContent)", 'a wrong one is refused'); await shot('copy-2-password');
  await fill('.password-form [name=current]', OLD); await evaluate("document.querySelector('.password-form').requestSubmit()"); await waitFor("!document.querySelector('.password-form') && /password is changed/.test(document.body.innerText)", 'the password is changed'); step('the password is changed, and only with the right old one');
  await evaluate("window.workspaceData.createProject('After')"); const second = await names(); assert.notEqual(second, first); fs.writeFileSync(path.join(root, file), 'new');

  fs.mkdirSync(from); await click('[data-action=copy-restore]'); await waitFor("/not a copy made by Perflw/.test(document.body.innerText)", 'another folder is refused'); fs.rmdirSync(from); fs.renameSync(path.join(stick, made), from);
  await sleep(300); await click('[data-action=copy-restore]'); await waitFor("!document.querySelector('#confirm-overlay').hidden", 'the question'); assert.doesNotMatch(await text('#confirm-text'), /NOT in this copy/); await shot('copy-3-question'); await click('#confirm-cancel'); await sleep(300); assert.equal(fs.existsSync(path.join(root, 'restore-pending')), false); step('a wrong folder and a no change nothing');
  await click('[data-action=copy-restore]'); await waitFor("!document.querySelector('#confirm-overlay').hidden", 'the question again'); const gone = new Promise(resolve => child.once('exit', resolve)); await click('#confirm-ok'); assert.equal(await Promise.race([gone.then(() => 'closed'), sleep(20000)]), 'closed', 'the app closes'); child = null; socket.close(); pending.clear();
  await launch(); await waitFor("/Your copy is back/.test(document.body.innerText)", 'it says so after the start'); await shot('copy-4-back'); await signIn(NEW); await waitFor("/Invalid email or password/.test(document.querySelector('#login-form').textContent)", 'the newer password does not fit any more'); await signIn(OLD); await waitFor("!document.getElementById('main-page').hidden", 'signed in with the password of that day');
  assert.equal(await names(), first); assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'old'); const kept = fs.readdirSync(root).find(n => /^before-restore-/.test(n)); assert.equal(fs.readFileSync(path.join(root, kept, file), 'utf8'), 'new'); step('the copy is back after the start, and what was there before is kept');
  assert.deepEqual(pageErrors, []); assert.deepEqual(outside, []);
}
run().then(() => { console.log('Copy and password work.'); }, error => { console.error(error); if (pageErrors.length) console.error(pageErrors); process.exitCode = 1; }).finally(async () => { await stop(); for (const d of [root, stick]) fs.rmSync(d, { recursive: true, force: true }); });
