'use strict';
/* What the running app tries to reach (ADR-031). It opens every page, types where a dictionary would be needed, uses the AI (a
   stand-in on this computer) and then tries on purpose to get out, from the page and through the app. Both halves of Electron write
   down each address: the main process through watch-net.js, the browser half in its own net log. Only this computer may be in there.
   Usage: node test/offline-smoke.js   (PERFLW_ELECTRON_APP_DIR=<folder> checks another copy of the app) */
const assert = require('node:assert/strict'); const { spawn } = require('node:child_process');
const fs = require('node:fs'); const net = require('node:net'); const os = require('node:os'); const path = require('node:path');
const fakeOllama = require('./fake-ollama');

const appDir = path.resolve(process.env.PERFLW_ELECTRON_APP_DIR || path.join(__dirname, '..'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-offline-')); const mainLog = path.join(root, 'main.txt'); const netLog = path.join(root, 'net.json'); fs.writeFileSync(mainLog, '');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms)); const step = label => console.log(`PASS ${label}`);
let child; let socket; let model; let nextId = 0; let said = ''; const pending = new Map();
const cdp = (method, params) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
async function evaluate(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 200)}`); return r.result.value; }
async function waitFor(expression, label, ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await evaluate(expression)) return; } catch { /* not yet */ } await sleep(50); } throw new Error(`Timed out: ${label}`); }
const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const submit = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);

async function launch() {
  const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port: free } = s.address(); s.close(() => resolve(free)); }); });
  child = spawn(require(path.join(appDir, 'node_modules', 'electron')), ['-r', path.join(__dirname, 'quiet-window.js'), '-r', path.join(__dirname, 'watch-net.js'), '.', `--remote-debugging-port=${port}`, `--log-net-log=${netLog}`, '--disable-features=CalculateNativeWinOcclusion', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])],
    { cwd: appDir, env: { ...process.env, PERFLW_TEST_USER_DATA: path.join(root, 'data'), PERFLW_TEST_OLLAMA_URL: model.url, PERFLW_TEST_NET_LOG: mainLog }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', chunk => { said += chunk.toString().slice(0, 1000); });
  let endpoint; for (let i = 0; i < 200 && !endpoint; i += 1) { if (child.exitCode !== null) throw new Error(`Electron exited: ${said}`); try { endpoint = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not ready */ } if (!endpoint) await sleep(100); }
  socket = new WebSocket(endpoint); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => { const d = JSON.parse(event.data); const p = pending.get(d.id); if (!p) return; pending.delete(d.id); if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result); };
  await cdp('Runtime.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await waitFor("document.readyState === 'complete' && !!window.account && (!document.getElementById('login-page').hidden || !document.getElementById('register-page').hidden)", 'the first page', 30000);
}
async function stop() {
  if (!child) return; const proc = child; child = null; const gone = new Promise(resolve => proc.once('exit', resolve));
  if (proc.exitCode === null) { if (socket) socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls.close()' } })); if (!(await Promise.race([gone.then(() => true), sleep(15000).then(() => false)]))) { proc.kill(); await gone; } }
}

// The names under .localhost are the window's own schemes in the Tauri version on Windows; no server answers them.
const HERE = /^((tauri|ipc|perflw-image|perflw-sandbox)\.localhost|localhost|127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/;
const hostOf = address => { const t = String(address).replace(/^\w+:\/\//, '').split('/')[0].replace(/^.*@/, ''); const six = /^\[([^\]]+)\]/.exec(t); return six ? six[1] : (t.match(/:/g) || []).length > 1 ? t : t.replace(/:\d+$/, ''); };
/* The net log: every web address asked for, every name looked up, every address a socket went to. → { all, asked } of host names; `asked`: the
   page's own tries, which the app cancels before anything is looked up. */
function browserHosts() {
  const text = fs.readFileSync(netLog, 'utf8'); let log; try { log = JSON.parse(text); } catch { log = JSON.parse(`${text.trimEnd().replace(/,$/, '')}]}`); } // cut off when the app stops
  const name = Object.fromEntries(Object.entries(log.constants.logEventTypes).map(([k, v]) => [v, k])); const asked = new Set(); const reached = new Set();
  // Chromium opens an IPv6 socket without sending anything, to see if the computer has a way there. Only a socket that sent something reached anyone.
  const sent = new Set(log.events.filter(e => name[e.type] === 'UDP_BYTES_SENT' && e.source).map(e => e.source.id));
  for (const { type, params, source } of log.events) {
    const kind = name[type] || ''; if (!params) continue;
    if (/^(https?|wss?|ftp):/.test(params.url || '')) asked.add(hostOf(params.url));
    if (/^HOST_RESOLVER_(SYSTEM_TASK|DNS_TASK|MANAGER_ATTEMPT_STARTED)$/.test(kind) && params.hostname) reached.add(hostOf(params.hostname));
    if (kind === 'UDP_CONNECT' && !(source && sent.has(source.id))) continue;
    if (/^(TCP_CONNECT|TCP_CONNECT_ATTEMPT|UDP_CONNECT|UDP_BYTES_SENT)$/.test(kind)) for (const a of [params.address, ...(params.address_list || [])]) if (a) reached.add(hostOf(a));
  }
  return { events: log.events.length, asked: [...asked], reached: [...reached] };
}

async function run() {
  model = await fakeOllama.start(); await launch();
  await evaluate("document.querySelector('[data-auth=\"register\"]').click()"); await fill('#register-email', 'offline@example.com'); await fill('#register-password', 'Offline-test-1'); await fill('#register-confirmation', 'Offline-test-1'); await submit('#register-form');
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Offline'); await submit('#profile-form');
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.nav-item[data-go]')", 'workspace');
  const pages = await evaluate("[...new Set([...document.querySelectorAll('.nav-item[data-go]')].map(b => b.dataset.go))]"); assert.ok(pages.length >= 4, String(pages));
  for (const page of pages) {
    await evaluate(`document.querySelector('.nav-item[data-go="${page}"]').click()`); await sleep(500);
    // Words with mistakes in the first field of the page: a spelling dictionary would be fetched now.
    if (await evaluate("(() => { const el = [...document.querySelectorAll('#stage textarea, #stage [contenteditable=true], #stage input[type=text], #stage input:not([type])')].find(e => e.getClientRects().length && !e.disabled); if (!el) return false; el.focus(); return true; })()")) await cdp('Input.insertText', { text: 'thiss sentense has misteaks ' });
  }
  step(`every page opens: ${pages.join(', ')}`);

  assert.equal((await evaluate('window.automationData.models()')).available, true); step('the AI on this computer answers');
  const refused = await evaluate("window.automationData.testProvider({ type: 'openai-compatible', baseUrl: 'https://main.example.com/v1' })"); assert.equal(refused.ok, false); assert.match(refused.message, /talks only to this computer/);
  assert.match(await evaluate("window.automationData.saveProvider({ type: 'openai-compatible', baseUrl: 'https://main.example.com/v1' }).then(() => '', e => e.message)"), /talks only to this computer/); step('the app refuses an address outside this computer');
  const out = await evaluate(`(async () => { const tries = {}; const ms = t => new Promise(r => setTimeout(r, t));
    tries.fetch = await fetch('https://page.example.com/a').then(() => 'out', () => 'no');
    tries.image = await new Promise(r => { const i = new Image(); i.onload = () => r('out'); i.onerror = () => r('no'); i.src = 'https://page.example.com/b.png'; });
    tries.socket = await new Promise(r => { try { const w = new WebSocket('wss://page.example.com'); w.onopen = () => r('out'); w.onerror = () => r('no'); } catch { r('no'); } });
    tries.call = await (async () => { try { const c = new RTCPeerConnection({ iceServers: [{ urls: 'stun:203.0.113.7:3478' }, { urls: ['turn:203.0.113.8:3478?transport=tcp', 'turn:203.0.113.8:3478?transport=udp'], username: 'a', credential: 'b' }] }); c.createDataChannel('x'); await c.setLocalDescription(await c.createOffer()); await ms(1500); c.close(); return 'tried'; } catch { return 'no'; } })();
    return tries; })()`); assert.deepEqual([out.fetch, out.image, out.socket], ['no', 'no', 'no']);
  await sleep(4000); await stop();

  const main = [...new Set(fs.readFileSync(mainLog, 'utf8').trim().split('\n').map(line => hostOf(line.split(' ')[1])))]; assert.ok(main.includes('127.0.0.1'), 'the main process is watched: it asked the AI on this computer');
  // The proof that the browser half is watched is the call above, which ends at the proxy. A computer without any network does not start one.
  const browser = browserHosts(); const network = Object.values(os.networkInterfaces()).flat().some(n => n && !n.internal); if (!network) console.log('No network on this computer: the browser makes no call, so only what it asked for is checked.');
  assert.ok(browser.events > 0 && (!network || browser.reached.includes('127.0.0.1')), 'the browser half is watched: the call ended at the proxy that does not exist');
  console.log(`main process: ${main.join(', ')}; browser half: ${browser.reached.join(', ') || 'nothing'} (${browser.events} events)`);
  assert.deepEqual(main.filter(h => !HERE.test(h)), [], 'the main process tried to reach these'); assert.deepEqual(browser.reached.filter(h => !HERE.test(h)), [], 'the browser half tried to reach these');
  assert.deepEqual(browser.asked.filter(h => !HERE.test(h) && h !== 'page.example.com'), [], 'Electron asked for these by itself'); step('nothing but this computer was reached');
}
const cleanup = () => { if (model) model.close(); try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); } catch (error) { console.warn(`Test folder left behind: ${error.message}`); } };
run().then(() => { cleanup(); console.log('Offline check passed.'); process.exit(0); }).catch(async error => { console.error(error); if (said) console.error(said.slice(0, 1000)); await stop(); if (process.env.KEEP_LOG) fs.copyFileSync(netLog, process.env.KEEP_LOG); cleanup(); process.exit(1); });
