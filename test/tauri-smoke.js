'use strict';
/* What only the Tauri version has to prove: its bridge, its locks and its place on the computer. The other smoke tests run against it too
   (they start `electron`; with ELECTRON_OVERRIDE_DIST_PATH that is the Tauri app).
   Usage, on Windows: node test/tauri-smoke.js [memory]     `memory` only measures, also the Electron app. */
const assert = require('node:assert/strict'); const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'); const net = require('node:net'); const os = require('node:os'); const path = require('node:path');
const exe = require('electron'); const app = path.join(__dirname, '..'); const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-tauri-')); const data = path.join(root, 'data');
const sleep = ms => new Promise(r => setTimeout(r, ms)); const step = label => console.log(`PASS ${label}`);
let child; let socket; let next = 0; let said = ''; const pending = new Map();
const env = { ...process.env, PERFLW_TEST_USER_DATA: data, PERFLW_TEST_IMAGE_PATH: path.join(app, 'assets', 'icon.png'), PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' };
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
async function run(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; }
async function until(expression, label, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await run(expression)) return; } catch { /* not yet */ } await sleep(50); } throw new Error(`Timed out: ${label}`); }
async function launch(as = env) {
  const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => resolve(n)); }); });
  child = spawn(exe, [...(as === env ? ['.'] : []), `--remote-debugging-port=${port}`], { cwd: app, env: as, stdio: ['ignore', 'ignore', 'pipe'] }); child.stderr.on('data', d => { said += d; });
  await reach(port); return port;
}
async function reach(port) {
  let url; for (let i = 0; i < 300 && !url; i += 1) { if (child && child.exitCode !== null) throw new Error(`It ended: ${child.exitCode} ${said}`); try { url = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not yet */ } if (!url) await sleep(100); }
  socket = new WebSocket(url); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => { const d = JSON.parse(event.data); const p = pending.get(d.id); if (!p) return; pending.delete(d.id); if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result); };
  await cdp('Runtime.enable'); await until("document.readyState === 'complete' && ['login','register','profile','main'].some(p => !document.getElementById(p + '-page').hidden)", 'the first page');
}
const ended = (proc, ms = 20000) => new Promise(resolve => { if (proc.exitCode !== null) { resolve(proc.exitCode); return; } const t = setTimeout(() => resolve('still there'), ms); proc.once('exit', code => { clearTimeout(t); resolve(code); }); });

/* The app and every program it started: how much memory they have for themselves, in MB. */
function memory(pid) {
  const all = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,PrivatePageCount,WorkingSetSize | ConvertTo-Json -Compress'], { encoding: 'utf8', maxBuffer: 1e8 }));
  const mine = new Set([pid]); for (let before = 0; before !== mine.size;) { before = mine.size; for (const p of all) if (mine.has(p.ParentProcessId)) mine.add(p.ProcessId); }
  const own = all.filter(p => mine.has(p.ProcessId)); const mb = key => Math.round(own.reduce((n, p) => n + Number(p[key]), 0) / 1048576);
  return { programs: own.length, private: mb('PrivatePageCount'), workingSet: mb('WorkingSetSize'), main: Math.round(Number(own.find(p => p.ProcessId === pid).PrivatePageCount) / 1048576) };
}
const signUp = () => run(`(async () => { await account.register('t@example.com', 'Tauri-test-12', 'Tauri-test-12'); const p = await account.pickImage(); await account.saveProfile('T', '', p.imageName); return p.image; })()`);

async function measure() {
  await launch(); await signUp(); await cdp('Page.reload'); await sleep(1500); await until("!document.getElementById('main-page').hidden", 'signed in'); await sleep(8000);
  console.log('Today', JSON.stringify(memory(child.pid)));
  for (const page of ['learning', 'whim', 'chat', 'automation', 'home']) { await run(`document.querySelector('.nav-item[data-go="${page}"]').click()`); await sleep(1500); }
  console.log('after every page', JSON.stringify(memory(child.pid)));
}
/* A file is dragged with the mouse from another program's window and dropped on a subject: not a made-up event, but what Windows does. */
const DRAG = `
Add-Type -ReferencedAssemblies System.Windows.Forms,System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Runtime.InteropServices; using System.Threading; using System.Windows.Forms;
public static class Drag {
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int x, int y, uint d, IntPtr e);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  public static string Go(string file, int x, int y) {
    SetProcessDPIAware(); string end = "nothing was dragged";
    var form = new Form { FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, Location = new Point(0, 0), Size = new Size(120, 60), TopMost = true, ShowInTaskbar = false };
    form.MouseDown += (s, e) => { var d = new DataObject(); d.SetFileDropList(new System.Collections.Specialized.StringCollection { file }); end = form.DoDragDrop(d, DragDropEffects.Copy).ToString(); form.Close(); };
    form.Shown += (s, e) => { var hand = new Thread(() => {
      Thread.Sleep(500); SetCursorPos(50, 30); Thread.Sleep(200); mouse_event(2, 0, 0, 0, IntPtr.Zero); Thread.Sleep(300);
      for (int i = 1; i <= 30; i++) { SetCursorPos(50 + (x - 50) * i / 30, 30 + (y - 30) * i / 30); mouse_event(1, 0, 0, 0, IntPtr.Zero); Thread.Sleep(30); }
      Thread.Sleep(600); mouse_event(4, 0, 0, 0, IntPtr.Zero);
    }) { IsBackground = true }; hand.Start(); };
    var late = new System.Windows.Forms.Timer { Interval = 15000 }; late.Tick += (s, e) => form.Close(); late.Start(); Application.Run(form); return end;
  }
}
'@
[Drag]::Go($env:DRAG_FILE, [int]$env:DRAG_X, [int]$env:DRAG_Y)`;
async function drag() {
  const file = path.join(root, 'Dragged – notes.md'); fs.writeFileSync(file, '# Limits\n# Series\n');
  await run("learningData.createSubject('study', { name: 'Dragging' })"); await cdp('Page.reload'); await sleep(1500); await until("!document.getElementById('main-page').hidden", 'the main page');
  await run(`document.querySelector('.nav-item[data-go="learning"]').click()`); await until("!!document.querySelector('[data-ln-subject]')", 'the subject'); await run("(document.querySelector('[data-ln-subject] [data-ln=open], [data-ln-subject] button') || document.querySelector('[data-ln-subject]')).click()"); await until("!!document.querySelector('.ln-topics')", 'its page'); await sleep(1200);
  await run("window.seen = []; for (const t of ['dragenter', 'drop']) addEventListener(t, e => seen.push(t + ' ' + e.dataTransfer.files.length), true)");
  const [x, y] = await run("(() => { const r = document.querySelector('.ln-topics').getBoundingClientRect(); return [(screenX + r.left + r.width / 2) * devicePixelRatio, (screenY + r.top + Math.min(r.height / 2, 200)) * devicePixelRatio].map(Math.round); })()");
  const end = execFileSync('powershell', ['-NoProfile', '-STA', '-Command', DRAG], { encoding: 'utf8', env: { ...process.env, DRAG_FILE: file, DRAG_X: String(x), DRAG_Y: String(y) } }).trim();
  await until("document.querySelectorAll('.ln-file').length === 1", 'the dragged file is listed').catch(async e => { throw new Error(`${e.message}: ${end}, at ${x},${y}, ${JSON.stringify(await run("[seen, screenX, screenY, innerWidth, innerHeight, document.querySelector('.toast')?.textContent]"))}`); });
  assert.match(await run("document.querySelector('.ln-file').textContent"), /Dragged – notes\.md/); step(`a file dragged with the mouse is added (${end})`);
}
async function check() {
  await launch(); const image = await signUp();
  assert.deepEqual(await run(`new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.onerror = () => r('no'); i.src = ${JSON.stringify(image)}; })`), [512, 512]); step('a picture of the account is shown');
  assert.equal(await run("fetch('http://perflw-image.localhost/p/' + 'a'.repeat(32) + '.png').then(r => 'read', () => 'no')"), 'no'); step('a page cannot read the image scheme by a request');

  // The frame for generated visuals: nothing of the app is in it, and it has no way out.
  // On Windows it has Tauri's functions, so what it asks with them has to be refused, with and without a place for the key.
  const forge = `async function forged() { const u = new TextEncoder(); const said = []; for (const parts of [["", "workspace:createProject", '["Forged",{}]'], ["workspace:createProject", '["Forged",{}]']]) { const b = []; for (const p of parts) { const x = u.encode(p); b.push(x.length, 0, 0, 0, ...x); } said.push(await Promise.race([Promise.resolve().then(() => window.__TAURI_INTERNALS__.invoke("ask", new Uint8Array(b))).then(() => "answered", () => "no"), new Promise(r => setTimeout(r, 600, "no"))])); } return said.join(); }`;
  assert.equal(await run(`${forge.replace('async function forged()', '(async function ()')})()`), 'no,no');
  const inside = await run(`const forged = ${JSON.stringify(forge)}; new Promise(resolve => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.src = perflwFrame;
    addEventListener('message', e => { if (e.source !== f.contentWindow) return; if (e.data.type === 'ready') f.contentWindow.postMessage({ type: 'render', html: '<script>' + forged + ';(async () => { const t = { account: typeof window.account, news: typeof window.__perflwNews, origin: self.origin }; t.ipc = await fetch("http://ipc.localhost/ask", { method: "POST", body: "x" }).then(() => "out", () => "no"); t.image = await new Promise(r => { const i = new Image(); i.onload = () => r("out"); i.onerror = () => r("no"); i.src = "https://page.example.com/a.png"; }); t.asked = await forged(); t.store = (() => { try { return typeof localStorage.length; } catch { return "no"; } })(); parent.postMessage({ type: "told", t }, "*"); setTimeout(() => { location.href = "https://page.example.com/"; }, 50); })()<\\/script>' }, '*'); else if (e.data.type === 'told') setTimeout(() => resolve(e.data.t), 700); });
    document.body.append(f); })`);
  assert.deepEqual(inside, { account: 'undefined', news: 'undefined', origin: 'null', ipc: 'no', image: 'no', asked: 'no,no', store: 'no' }); assert.deepEqual(await run('workspaceData.projects().then(l => l.filter(p => p.name === "Forged").length)'), 0); step('a generated visual finds no bridge, no storage and no network');
  assert.ok((await run("location.href = 'https://page.example.com/'; new Promise(r => setTimeout(() => r(location.href), 500))")).includes('index.html')); assert.equal(await run("window.open('https://page.example.com/') === null"), true); step('the page cannot leave and opens no window');

  // Files: a dropped one arrives whole, a large one is refused by its size, and its PDF is read by the page.
  const pdf = fs.readdirSync(path.join(__dirname, 'fixtures', 'learning')).find(f => f.endsWith('.pdf')); const bytes = fs.readFileSync(path.join(__dirname, 'fixtures', 'learning', pdf));
  const back = await run(`(async () => { window.sub = await learningData.createSubject('study', { name: 'Bio' }); const b = Uint8Array.from(atob('${bytes.toString('base64')}'), c => c.charCodeAt(0)); const got = await learningData.importDroppedTopics(sub.id, new File([b], 'Größe & "x".pdf'.replaceAll('"', ''))); window.fid = got.fileId; const again = await learningData.fileBytes(got.fileId); return [again instanceof Uint8Array, again.length, again.every((x, i) => x === b[i]), (await learningData.topics(sub.id)).files[0].name]; })()`);
  assert.deepEqual(back, [true, bytes.length, true, 'Größe & x.pdf']); assert.deepEqual(fs.readdirSync(os.tmpdir()).filter(f => f.startsWith('perflw-drop-')), []); step('a dropped file arrives whole, with its name, and no copy of it stays behind');
  assert.match(await run("learningData.importDroppedTopics(sub.id, new File([new Uint8Array(27 * 1024 * 1024)], 'large.pdf')).then(() => 'taken', e => e.message)"), /25 MB or smaller/); step('a file that is too large is refused in the same words');
  await until("learningData.analysis(fid).then(a => a && a.status === 'ready')", 'the analysis of the PDF', 40000); step('the page reads the PDF for the back end');

  // The reader in the page and the one the Electron app has must say the same, block by block.
  const { pdfBlocks } = require('../src/pdf-reader'); const plain = v => JSON.parse(JSON.stringify(v)); let same = 0;
  for (const file of fs.readdirSync(path.join(__dirname, 'fixtures'), { recursive: true }).filter(f => f.endsWith('.pdf')).slice(0, 25)) {
    const b = fs.readFileSync(path.join(__dirname, 'fixtures', file)); const here = plain(await pdfBlocks(b));
    const there = await run(`new Promise((resolve, reject) => { const w = window.testReader = window.testReader || new Worker(new URL('reader.mjs', document.baseURI), { type: 'module' }); w.onmessage = ({ data }) => (data.failed ? reject(new Error(data.failed)) : resolve(data.value)); w.postMessage({ id: 1, op: 'read', bytes: Uint8Array.from(atob('${b.toString('base64')}'), c => c.charCodeAt(0)) }); })`);
    assert.deepEqual(there, here, file); same += 1;
  }
  step(`the page reads ${same} PDFs exactly as Node does`);

  // One app for one folder of data.
  const second = spawn(exe, ['.'], { cwd: app, env, stdio: 'ignore' }); assert.equal(await ended(second), 0, 'the second one ends by itself'); assert.equal(child.exitCode, null); step('a second start ends and leaves the first one running');
  // A skill script: the app stands in for Node.
  const script = path.join(root, 'skill.js'); fs.writeFileSync(script, "let t = ''; process.stdin.on('data', d => { t += d; }); process.stdin.on('end', () => { console.log(JSON.stringify({ got: JSON.parse(t).a, sum: [1, 2, 3].reduce((a, b) => a + b) })); });");
  assert.deepEqual(JSON.parse(execFileSync(exe, [script], { input: '{"a":"ä"}', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' })), { got: 'ä', sum: 6 }); step('a skill script runs without Node on the computer');
  // The end: the window closes, the databases are closed, the session is kept, encrypted.
  const file = fs.readFileSync(path.join(data, 'session.bin')); assert.ok(file.length > 20); run('windowControls.close()').catch(() => {}); assert.equal(await ended(child), 0); assert.ok(!fs.existsSync(path.join(data, 'workspace.sqlite-wal')) || fs.statSync(path.join(data, 'workspace.sqlite-wal')).size === 0, 'the database is closed'); step('it closes by itself');
  await launch(); await until("!document.getElementById('main-page').hidden", 'still signed in'); step('the next start is still signed in');
  run('windowControls.close()').catch(() => {}); await ended(child);

  // Taking a copy back starts the app again by itself: the new one waits for the old one, and puts the copy in place. As people get it: its own folder of data.
  const { PERFLW_TEST_USER_DATA: _folder, ...people } = env; const stick = path.join(root, 'stick'); fs.mkdirSync(stick); const from = path.join(root, 'from');
  const port = await launch({ ...people, APPDATA: root, PERFLW_TEST_COPY_INTO: stick, PERFLW_TEST_COPY_FROM: from }); await signUp(); assert.ok(fs.existsSync(path.join(root, 'Perflw Tauri', 'data', 'accounts.sqlite')), 'its own folder of data');
  await run("workspaceData.createProject('Before the copy', {})"); await run('dataCopy.save()'); fs.renameSync(path.join(stick, fs.readdirSync(stick)[0]), from); await run("workspaceData.createProject('After the copy', {})");
  await run('dataCopy.choose()'); await run('dataCopy.restore()'); assert.equal(await ended(child), 0); child = null; socket.close(); pending.clear();
  await reach(port); assert.deepEqual(await run("account.login('t@example.com', 'Tauri-test-12').then(() => workspaceData.projects()).then(l => l.map(p => p.name))"), ['Before the copy']); run('windowControls.close()').catch(() => {}); await sleep(3000); step('a copy that is taken back starts the app again by itself');
}
const finish = async code => { if (child && child.exitCode === null) { run('windowControls.close()').catch(() => {}); if (await ended(child, 10000) === 'still there') child.kill(); } try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); } catch { /* left behind */ } process.exit(code); };
(process.argv[2] === 'memory' ? measure() : process.argv[2] === 'drag' ? launch().then(signUp).then(drag) : check()).then(() => finish(0), error => { console.error(error, said.slice(-1500)); finish(1); });
