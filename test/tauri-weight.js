'use strict';
/* How long Perflw takes to start and how much memory it has, for the Tauri and the Electron version on the same computer, in turns.
   Usage (Windows): node test/tauri-weight.js [rounds] with PERFLW_TAURI_EXE. Extra lines of browser settings to compare: PERFLW_TRY, as
   JSON { name: "--flag …" } (only in a build for checks). Memory is what the Task Manager shows (private working set), and what was asked for. */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'); const net = require('node:net'); const os = require('node:os'); const path = require('node:path');
const app = path.join(__dirname, '..'); const electron = require('electron'); const tauri = process.env.PERFLW_TAURI_EXE; const rounds = Number(process.argv[2]) || 5;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-weight-')); const sleep = ms => new Promise(r => setTimeout(r, ms));
let child; let socket; let said = ''; let n = 0; const pending = new Map();
const cdp = (method, params = {}) => new Promise((resolve, reject) => { pending.set(++n, { resolve, reject }); socket.send(JSON.stringify({ id: n, method, params })); });
const run = async expression => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
async function launch(kind, extra) {
  const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const env = { ...process.env, PERFLW_TEST_USER_DATA: path.join(root, kind), PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9', PERFLW_TEST_TIMES: '1', PERFLW_TEST_REST: '1', PERFLW_TEST_ARGS: extra || '' }; delete env.ELECTRON_OVERRIDE_DIST_PATH;
  said = ''; const begun = Date.now(); child = spawn(kind === 'tauri' ? tauri : electron, [...(kind === 'tauri' ? [] : ['.']) /* with the rules inside the program, as people get it */, `--remote-debugging-port=${port}`], { cwd: app, env, stdio: ['ignore', 'ignore', 'pipe'] }); child.stderr.on('data', d => { said += d; });
  let url; for (let i = 0; i < 1500 && !url; i += 1) { try { url = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not yet */ } if (!url) await sleep(15); }
  socket = new WebSocket(url); await new Promise((r, no) => { socket.onopen = r; socket.onerror = no; }); socket.onmessage = e => { const d = JSON.parse(e.data); const p = pending.get(d.id); if (p) { pending.delete(d.id); if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result); } };
  return begun;
}
const shown = async page => { for (let i = 0; ; i += 1) try { return await seen(page); } catch (e) { if (i > 100 || !/context|navigated/i.test(e.message)) throw e; await sleep(5); } }; // it can be asked before the page is there
const seen = page => run(`new Promise(r => { const look = () => { const p = ['login', 'register', 'profile', 'main'].find(x => document.getElementById(x + '-page') && !document.getElementById(x + '-page').hidden); if (p && (p !== 'main' || document.querySelector('.today-page'))${page ? ` && p === '${page}'` : ''}) r(performance.timeOrigin + performance.now()); else setTimeout(look, 4); }; look(); })`);
const stop = async () => { run('windowControls.close()').catch(() => {}); for (let i = 0; i < 200 && child.exitCode === null; i += 1) await sleep(50); if (child.exitCode === null) child.kill(); try { socket.close(); } catch { /* closed */ } pending.clear(); await sleep(300); };
function memory() {
  const ps = "$a=@{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $a[[int]$_.IDProcess]=$_.WorkingSetPrivate }; Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ id=$_.ProcessId; up=$_.ParentProcessId; c=$_.CommandLine; p=$_.PrivatePageCount; w=$a[[int]$_.ProcessId] } } | ConvertTo-Json -Compress";
  const all = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', maxBuffer: 1e8 }));
  const mine = new Set([child.pid]); for (let before = 0; before !== mine.size;) { before = mine.size; for (const p of all) if (mine.has(p.up)) mine.add(p.id); }
  const kind = p => (p.id === child.pid ? 'main' : (/--utility-sub-type=\w+\.mojom\.(\w+)/.exec(p.c) || /--type=([\w-]+)/.exec(p.c) || [0, /webview2/i.test(p.c) ? 'browser' : 'other'])[1]);
  const own = all.filter(p => mine.has(p.id)); const mb = v => Math.round(Number(v) / 1048576);
  return { taskManager: own.reduce((s, p) => s + mb(p.w), 0), private: own.reduce((s, p) => s + mb(p.p), 0), parts: own.map(p => `${kind(p)} ${mb(p.w)}/${mb(p.p)}`).join(', ') };
}
const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
(async () => {
  const kinds = [['electron', ''], ['tauri', '', 'tauri'], ...Object.entries(JSON.parse(process.env.PERFLW_TRY || '{}')).map(([name, flags]) => ['tauri', flags, `tauri ${name}`])]; const rows = kinds.map(k => ({ name: k[2] || k[0], start: [], page: [], today: [], after: [], parts: '', marks: '' }));
  for (const kind of ['electron', 'tauri']) { await launch(kind); await shown(); await run("(async () => { await account.register('t@example.com', 'Tauri-test-12', 'Tauri-test-12'); await account.saveProfile('T', '', null); })()"); await stop(); await launch(kind); await shown('main'); await stop(); }
  for (let r = 0; r < rounds; r += 1) for (const [i, [kind, flags]] of kinds.entries()) {
    const begun = await launch(kind, flags); const row = rows[i]; const at = await shown('main'); row.start.push(Math.round(at - begun)); row.page.push(Math.round(await run('performance.timeOrigin') - begun));
    if (r < 2) { await sleep(6000); const m = memory(); row.today.push(m); for (const v of ['learning', 'whim', 'chat', 'automation', 'home']) { await run(`document.querySelector('.nav-item[data-go="${v}"]').click()`); await sleep(700); } const heap = async () => { const m = Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return `js ${Math.round(m.JSHeapUsedSize / 1048576)} of ${Math.round(m.JSHeapTotalSize / 1048576)} MB, ${m.Nodes} nodes`; };
      await cdp('Performance.enable'); await sleep(4000); const b = memory(); row.after.push(b); row.parts = `${b.parts}; ${await heap()}`; if (r === 1) { await sleep(30000); const c = memory(); row.parts += `\n   30 s later: ${c.taskManager} MB: ${c.parts}; ${await heap()}`;
        const other = spawn('notepad.exe', { stdio: 'ignore' }); await sleep(8000); const d = memory(); const open = async () => { const t = Date.now(); for (const v of ['learning', 'home']) await run(`new Promise(r => { document.querySelector('.nav-item[data-go="${v}"]').click(); setTimeout(r, 0); })`); return Date.now() - t; };
        const first = await open(); row.parts += `\n   behind another program${/resting/.test(said) ? ', resting' : ''}: ${d.taskManager} MB: ${d.parts}; two pages opened there in ${first} ms, then in ${await open()} ms`; other.kill(); } }
    if (r === rounds - 1) row.marks = said.split('\n').filter(l => /^time/.test(l)).map(l => l.trim().slice(5)).join(' | '); await stop();
  }
  for (const r of rows) console.log(`${r.name}: start ${middle(r.start)} ms (${r.start.join(' ')}), page begins at ${middle(r.page)}; Task Manager ${r.today.map(m => m.taskManager).join(' ')} MB on Today, ${r.after.map(m => m.taskManager).join(' ')} after every page; asked for ${r.today.map(m => m.private).join(' ')} and ${r.after.map(m => m.private).join(' ')}\n   ${r.parts}\n   ${r.marks}`);
})().then(() => 0, e => { console.error(e, said.slice(-1500)); return 1; }).then(async code => { if (child && child.exitCode === null) child.kill(); await sleep(500); try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 }); } catch { /* left behind */ } process.exit(code); });
