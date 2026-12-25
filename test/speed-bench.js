'use strict';
/* How fast the running app feels: opens Perflw with its own test data and times what a person does.
   Usage: npm run bench:speed [-- --json file] [-- --data folder] [-- --sound off] [-- --why]
     --data  measure with a copy of an existing Perflw data folder (the folder itself is not opened; only timings are printed)
     --json  also write the numbers to a file
     --sound off  without sounds, to see what they cost
     --why   for every step with more than 150 ms of script or a frame over 150 ms, the functions that took the time
   Columns, all in ms:  ready  from the click until the new screen is in the page
                        long   the longest time between two frames in the second after the click (16.7 is smooth on a 60 Hz screen)
                        slow   how many frames took longer than 34 ms, so a person can see a stutter
                        work   script, style and layout in that second
   The numbers depend on the computer, so compare two runs on the same one. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const args = process.argv.slice(2); const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const app = path.join(__dirname, '..'); const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-speed-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const own = !opt('--data'); const why = args.includes('--why');

/* A study file with `pages` pages of text. */
function pdf(pages) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']; const kids = [];
  for (let p = 1; p <= pages; p++) {
    const lines = [`BT /F1 22 Tf 60 740 Td (Chapter ${p}) Tj ET`]; for (let l = 0; l < 44; l++) lines.push(`BT /F1 11 Tf 60 ${705 - l * 15} Td (Line ${l + 1} of page ${p}: cells divide, genes vary and populations change over time.) Tj ET`);
    const body = lines.join('\n'); objs.push(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`); const content = objs.length;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R >>`); kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages} >>`;
  let out = '%PDF-1.4\n'; const at = []; objs.forEach((body, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; }); const xref = out.length;
  return Buffer.from(`${out}xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1');
}
/* A photo-like picture of about 3 MB, the size a phone makes. */
function photo(file) {
  const { createCanvas } = require('@napi-rs/canvas'); const w = 3200, h = 2100; const c = createCanvas(w, h); const x = c.getContext('2d'); const data = x.createImageData(w, h);
  let seed = 7; for (let i = 0; i < data.data.length; i += 4) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const n = (seed >> 16) & 31; const p = i / 4; data.data[i] = 60 + (p % w) / 20 + n; data.data[i + 1] = 90 + (p / w) / 20 + n; data.data[i + 2] = 140 + n; data.data[i + 3] = 255; }
  x.putImageData(data, 0, 0); fs.writeFileSync(file, c.toBuffer('image/jpeg', 88));
}

let child; let socket; let next = 0; const pending = new Map(); const errors = []; let doing = 'start';
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
async function run(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 160)}`);
  return r.result.value;
}
async function until(expression, ms = 20000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await run(expression)) return; } catch { /* not yet */ } await sleep(25); } throw new Error(`Timed out: ${expression}`); }
const scene = "document.readyState === 'complete' && ['login','register','profile','main'].find(p => !document.getElementById(p + '-page').hidden)";
async function launch() {
  const port = await new Promise((resolve, reject) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => resolve(n)); }); s.on('error', reject); });
  const started = Date.now();
  child = spawn(require('electron'), ['.', `--remote-debugging-port=${port}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], {
    cwd: app, stdio: ['ignore', 'ignore', process.env.BENCH_LOG ? 'inherit' : 'ignore'], env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_IMAGE_PATH: path.join(root, 'photo.jpg'), PERFLW_TEST_TOPIC_PATH: path.join(root, 'Study file.pdf'), PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' } });
  let url; for (let i = 0; i < 400 && !url; i++) { try { url = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not yet */ } if (!url) await sleep(25); }
  if (!url) throw new Error('Perflw did not open.');
  socket = new WebSocket(url); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const oops = text => errors.push(`${doing}: ${text}`);
  socket.onmessage = event => { const d = JSON.parse(event.data); if (d.method === 'Runtime.exceptionThrown') oops(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') oops(`${d.params.entry.text} ${d.params.entry.url || ''}`); const p = pending.get(d.id); if (p) { pending.delete(d.id); if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result); } };
  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Performance.enable');
  await until(scene); return Date.now() - started;
}
const stop = async () => { cdp('Browser.close').catch(() => {}); await sleep(200); for (let i = 0; i < 100 && child.exitCode === null; i++) await sleep(50); if (child.exitCode === null) child.kill(); };

async function seed() {
  const fill = (s, v) => `(() => { const e = document.querySelector('${s}'); e.value = '${v}'; e.dispatchEvent(new Event('input', { bubbles: true })); })();`;
  await run(`${fill('#register-email', 'speed@example.com')}${fill('#register-password', 'Base-line-pass1')}${fill('#register-confirmation', 'Base-line-pass1')}document.querySelector('#register-form').requestSubmit()`);
  await until(`(${scene}) === 'profile'`); await run("document.querySelector('#profile-name').value = 'Speed Test'; document.querySelector('#profile-form').requestSubmit()"); await until(`(${scene}) === 'main'`);
  await run(`(async () => {
    const A = window.account, P = window.plannerData, W = window.workspaceData, L = window.learningData; const pad = n => String(n).padStart(2, '0'); const now = new Date();
    const at = (off, h, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + off, h, m); const day = off => { const d = at(off, 0); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
    const face = await A.pickImage(); const cover = await A.pickImage(); await A.saveProfile('Speed Test', 'Second year', face.imageName, cover.imageName, 'aurora', 'center 52%');
    for (let d = -20; d <= 20; d++) for (let i = 0; i < 4; i++) await P.create({ kind: 'plan', text: 'To-do ' + i + ' of day ' + d, day: day(d), time: i % 2 ? pad(8 + i * 2) + ':30' : '' });
    for (let i = 0; i < 8; i++) await P.create({ kind: 'routine', text: 'Routine step ' + i });
    const long = await W.createProject('Long project', {}); const lines = []; for (let i = 0; i < 40; i++) lines.push('## Part ' + i, 'Some **bold** words, *slanted* words and a [link](https://example.com/' + i + ') in part ' + i + ' of the page.', '- one\\n    - two\\n- three', '- [ ] open\\n- [x] done');
    await W.saveProjectPage(long, { blocks: window.PerflwProjectMarkdown.fromMarkdown(lines.join('\\n\\n')) }); for (let t = 0; t < 45; t++) await W.createTask('Task ' + t + ' of the long project', day(t - 5), long);
    const projects = []; for (let i = 0; i < 12; i++) { const p = await W.createProject('Project ' + i, {}); projects.push(p); for (let t = 0; t < 5; t++) await W.createTask('Task ' + t + ' of project ' + i, day(t * 3 - 6), p); }
    for (let d = -20; d <= 20; d++) for (let i = 0; i < 4; i++) { const photo = d % 5 === 0 && i === 0 ? (await A.pickImage()).imageName : null; await W.createEvent(['Biology', 'Data Structures', 'Meeting', 'Study group'][i], at(d, 8 + i * 3).toISOString(), at(d, 9 + i * 3, 30).toISOString(), i === 2 ? projects[Math.abs(d) % 12] : null, null, 'light-blue', 'Event', 'Room ' + (100 + i), '', photo); }
    for (let i = 0; i < 6; i++) { const s = await L.createSubject('study', { name: 'Subject ' + i, type: 'major', description: 'What this subject is about.' }); const id = s.id || (await L.subjects('study')).find(x => x.name === 'Subject ' + i).id;
      if (!i) await L.uploadTopics(id); for (let t = 0; t < 12; t++) { await L.addTopic(id, { title: 'Topic ' + t }); }
      const topics = (await L.topics(id)).rows; if (i < 2) for (let q = 0; q < 60; q++) await L.questionsSave({ question: { subjectId: id, topicId: topics[q % topics.length].id, type: 'choice', dimension: q % 2 ? 'recall' : 'recognition', difficulty: 1 + q % 3, prompt: 'Question ' + q + '?', explanation: 'Because.', payload: { options: [{ id: 'a', text: 'One' }, { id: 'b', text: 'Two' }, { id: 'c', text: 'Three' }], correct: ['b'] } } }); }
    for (let c = 0; c < 8; c++) { const chat = await W.createChat('Chat ' + c, 'work'); if (c > 6) for (let m = 0; m < 40; m++) await W.addChatMessage(chat.id || chat, '**Message ' + m + '** about genes.\\n\\n- one\\n- two\\n\\n\`\`\`js\\nconst x = ' + m + ';\\n\`\`\`'); }
  })()`);
}

/* The functions with the most time of their own, and who called them. */
function costly(profile) {
  const by = new Map(profile.nodes.map(n => [n.id, n])); const up = new Map(); for (const n of profile.nodes) for (const c of n.children || []) up.set(c, n.id);
  const own = new Map(); profile.samples.forEach((id, i) => own.set(id, (own.get(id) || 0) + (profile.timeDeltas[i + 1] || 0) / 1000));
  const name = n => `${n.callFrame.functionName || '(unnamed)'}${n.callFrame.url ? ` ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}` : ''}`;
  return [...own].map(([id, ms]) => ({ ms, n: by.get(id) })).filter(x => !/^\((idle|root)\)$/.test(x.n.callFrame.functionName) && x.ms > 20).sort((a, b) => b.ms - a.ms).slice(0, 4)
    .map(x => { const path = []; for (let id = x.n.id; id && path.length < 4; id = up.get(id)) { const s = name(by.get(id)); if (s !== '(root)') path.push(s); } return `${x.ms.toFixed(0)} ms in ${path.join(' < ')}`; });
}

const go = view => `$('#sidebar [data-go=${view}]')`;
const STEPS = [
  ['Today, day', go('home')], ['Today, week', "$('[data-action=range][data-value=week]')"], ['Next week', "$('[data-action=time-next]')"], ['Today, month', "$('[data-action=range][data-value=month]')"], ['Open a day of the month', "$('.cell[data-day]')"],
  ['New schedule opens', "$('.today-add')"], ['New schedule closes', "$('.sb-cancel')"], ['Today again', go('home')], ['Sidebar closes', "$('#sidebar-toggle')"], ['Sidebar opens', "$('#sidebar-toggle')"], ['Tick a routine step', "$('.check[data-action=toggle-routine]')"],
  ['Learning', go('learning')], ['Open a subject', "$('.ln-subject')"], ['Open a lesson', "$('.lp-card [data-ln=\"lesson\"]')"], ['A scene of the lesson', "$('[data-ll=\"next\"]')"], ['Its next beat', "$('[data-ll=\"next\"]')"], ['Close the lesson', "$('.lr-top [data-ll=\"leave\"]')"], ['Play a round', "$('.lp-card [data-ln=\"play\"]')"], ['Answer', "$('.lr-foot [data-lr=\"skip\"]')"], ['End the round', "$('.lr-top [data-lr=\"leave\"]')"], ['A brick falls', "$('.lr-foot [data-lr=\"close\"]')"], ['Skip the fall', "$('.bricks:not(.done)') || document.body"], ['Back to the path', "$('.bk-go') || $('.lr-foot [data-lr=\"close\"]')"], ['Study a file', "$('.lp-card [data-ln=\"topic-open\"]')"], ['Back to the subject', "$('[data-ln=\"viewer-subject\"]')"], ['Benchmarks', "$('[data-ln=\"benchmarks\"]')"],
  ['Projects', go('whim')], ['Open a project', "$('.proj-card [data-pj]') || $('.proj-card')"],
  ...(own ? [['All projects', "$('[data-pj=tab-home]')"], ['Open a page of 160 blocks', "[...document.querySelectorAll('.proj-card')].find(c => /Long project/.test(c.textContent)).querySelector('[data-pj]')"], ['Its board, 45 tasks', "$('.pj-views [data-view=board]')"], ['Its timeline', "$('.pj-views [data-view=timeline]')"], ['Its page again', "$('.pj-views [data-view=page]')"]] : []), ['Chat', go('chat')], ['Open a chat', "$('[data-action=open-chat]')"], ['Workflows', go('automation')], ['Settings', "$('.side-settings')"], ['Search opens', "$('#side-search')"], ['Back to Today', go('home')]
];
async function step([label, target, type = 'click']) {
  doing = label; if (why) await cdp('Profiler.start');
  const before = Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const out = await run(`(async () => { const $ = s => document.querySelector(s); const el = ${target}; if (!el) return null;
    let first = 0; const seen = new MutationObserver(() => { first = first || performance.now(); }); seen.observe(document.body, { childList: true, subtree: true });
    await new Promise(r => requestAnimationFrame(r)); const t0 = performance.now(); let last = t0; const gaps = [];
    el.dispatchEvent(new MouseEvent('${type}', { bubbles: true, cancelable: true, view: window, detail: ${type === 'dblclick' ? 2 : 1} })); const sync = performance.now() - t0;
    while (last - t0 < 1000) { const t = await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); gaps.push(n - last); last = n; }
    seen.disconnect(); return { ready: Math.max(sync, first ? first - t0 : 0), long: Math.max(...gaps), slow: gaps.filter(g => g > 34).length, frames: gaps.length }; })()`);
  const spentOn = why ? costly((await cdp('Profiler.stop')).profile) : null;
  if (!out) return { label, missing: true };
  const after = Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value])); const spent = n => (after[n] - before[n]) * 1000;
  await sleep(250);
  return { label, ...out, spentOn, work: spent('ScriptDuration') + spent('RecalcStyleDuration') + spent('LayoutDuration'), script: spent('ScriptDuration'), style: spent('RecalcStyleDuration'), layout: spent('LayoutDuration') };
}
/* A schedule is carried over the week with the real mouse for two seconds: how evenly the screen follows. It is put back with Escape. */
async function dragging() {
  await run(`document.querySelector('#sidebar [data-go=home]').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('[data-action=range][data-value=week]').click(); await new Promise(r => setTimeout(r, 700));`.replace(/^/, '(async () => { ') + ' })()');
  const p = await run("(() => { const b = document.querySelectorAll('.wk-row')[2].querySelector('.tblock[data-sb-block]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"); if (!p) return { label: 'Carry a schedule', missing: true };
  const before = Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value])); const mouse = (type, x, y, held) => cdp('Input.dispatchMouseEvent', { type, x, y, button: held ? 'left' : 'none', buttons: held ? 1 : 0, clickCount: held ? 1 : 0 });
  await mouse('mouseMoved', p.x, p.y, false); await mouse('mousePressed', p.x, p.y, true);
  await run('window.__gaps = []; window.__drag = true; (() => { let last = performance.now(); const tick = () => { const n = performance.now(); window.__gaps.push(n - last); last = n; if (window.__drag) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })(); 0');
  const t0 = Date.now(); for (let i = 0; Date.now() - t0 < 2000; i++) { await mouse('mouseMoved', p.x + Math.sin(i / 14) * 260, p.y + Math.sin(i / 31) * 120, true); await sleep(6); }
  const gaps = await run('window.__drag = false; window.__gaps.slice(1)'); const held = await run("!!document.querySelector('.cal-held')"); const after = Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(m => [m.name, m.value])); const spent = n => (after[n] - before[n]) * 1000;
  await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); 0"); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(200);
  if (!held) return { label: 'Carry a schedule', error: 'the drag did not start' };
  return { label: 'Carry a schedule (2 s)', ready: NaN, long: Math.max(...gaps), slow: gaps.filter(g => g > 34).length, frames: gaps.length, work: spent('ScriptDuration') + spent('RecalcStyleDuration') + spent('LayoutDuration'), script: spent('ScriptDuration'), style: spent('RecalcStyleDuration'), layout: spent('LayoutDuration') };
}
async function idle(label, seconds = 4) {
  const m = async () => Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); const a = await m(); await sleep(seconds * 1000); const b = await m();
  return { label, busy: ((b.TaskDuration - a.TaskDuration) / seconds) * 100 };
}

(async () => {
  if (own) { photo(path.join(root, 'photo.jpg')); fs.writeFileSync(path.join(root, 'Study file.pdf'), pdf(30)); await launch(); await seed(); await stop(); }
  else fs.cpSync(opt('--data'), root, { recursive: true, filter: f => !/[\\/](Cache|Code Cache|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|lockfile|Singleton\w+)$/.test(f) });
  const open = await launch(); if (await run(scene) !== 'main') throw new Error('No signed-in account in that data folder.');
  await run(`(() => { const p = JSON.parse(localStorage.getItem('perflw-ui-v2') || '{}'); p.motion = 'off'; p.range = 'day'; p.view = 'home'; p.sound = '${opt('--sound') || 'normal'}'; localStorage.setItem('perflw-ui-v2', JSON.stringify(p)); })()`);
  await stop(); const again = await launch(); await until("!!document.querySelector('.today-page')"); const today = await run('performance.now()'); await sleep(1500);
  const screen = await run('[innerWidth, innerHeight, devicePixelRatio].join()'); const gpu = await cdp('SystemInfo.getInfo').then(i => i.gpu.devices.map(d => d.deviceString || d.vendorString).join('; ')).catch(() => '');
  if (why) { await cdp('Profiler.enable'); await cdp('Profiler.setSamplingInterval', { interval: 1000 }); }
  const rows = []; for (const s of STEPS) { try { if (s[0] === 'Open a lesson') await until("!!document.querySelector('.lp-card [data-ln=\"lesson\"]')").catch(() => {}); /* the file may still be read */ rows.push(await step(s)); } catch (error) { rows.push({ label: s[0], error: error.message.split('\n')[0] }); } }
  if (await run("!!document.getElementById('side-edge')")) try { rows.push(await dragging()); } catch (error) { rows.push({ label: 'Carry a schedule', error: error.message.split('\n')[0] }); }
  const still = [await idle('Today, nothing happens')];
  await run("document.querySelector('#sidebar [data-go=learning]').click()"); await sleep(2500); still.push(await idle('Learning, the shapes float')); if (await run("(() => { const b = document.querySelector('.lp-hero .lp-play'); if (b) b.click(); return !!b; })()")) { await sleep(3500); still.push(await idle('A question, the shapes float')); }
  const n = (v, w = 7) => (Number.isFinite(v) ? v.toFixed(0) : '').padStart(w);
  console.log(`window ${screen}${gpu ? `, ${gpu}` : ''}\nstart ${open} and ${again} ms (page ready after ${today.toFixed(0)} ms)\n${'step'.padEnd(26)}${'ready'.padStart(7)}${'long'.padStart(7)}${'slow'.padStart(7)}${'work'.padStart(7)}${'script'.padStart(8)}${'style'.padStart(7)}${'layout'.padStart(8)}`);
  for (const r of rows) console.log(r.missing ? `${r.label.padEnd(26)}   not on screen` : r.error ? `${r.label.padEnd(26)}   ${r.error}` : `${r.label.padEnd(26)}${n(r.ready)}${n(r.long)}${n(r.slow)}${n(r.work)}${n(r.script, 8)}${n(r.style)}${n(r.layout, 8)}`);
  for (const r of rows) if (r.spentOn && (r.script > 150 || r.long > 150)) console.log(`${r.label}: ${r.spentOn.join('; ') || 'no function, the page waited'}`);
  for (const s of still) console.log(`${s.label}: busy ${s.busy.toFixed(1)}% of the time`); if (errors.length) console.log(`errors in the page:\n${[...new Set(errors)].slice(0, 10).join('\n')}`);
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ screen, open, again, today, rows, still, errors }, null, 1));
  await stop();
})().then(() => 0, error => { console.error(error.message); if (child) child.kill(); return 1; }).then(async code => { await sleep(300); try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Windows may still hold a file */ } process.exit(code); });
