// End-to-end check of the running Electron app (new planner design).
// Usage: npm run test:electron  — set PERFLW_SCREENSHOT_DIR to an absolute folder to save screenshots.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DEAD } = require('./page-faults');
const net = require('node:net');

// The renderer loads pdf.js by URL from <app>/node_modules (src/learning-pdf.js), not through Node's module lookup.
// A git worktree without its own install still starts (Node finds a parent folder's node_modules for the main
// process), but every PDF view then fails, so stop here with the fix instead of timing out in the Learning stage.
if (!process.env.PERFLW_ELECTRON_EXE) {
  const appDir = process.env.PERFLW_ELECTRON_APP_DIR || path.join(__dirname, '..');
  if (!fs.existsSync(path.join(appDir, 'node_modules', 'pdfjs-dist', 'build', 'pdf.min.mjs'))) {
    console.error(`Missing ${path.join(appDir, 'node_modules', 'pdfjs-dist')}. Run "npm ci" in ${appDir} first.`);
    process.exit(1);
  }
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-electron-'));
const imagePath = path.join(__dirname, '..', 'assets', 'icon.png');
// Study file the Upload topics button reads (the dialog is skipped in tests): it becomes one topic, "Week 1 notes"
const topicPath = path.join(root, 'Week 1 notes.md');
fs.writeFileSync(topicPath, '# Functions\nNotes\n## Domain and range\n## Composition\n# Graphs\n');
// A second file, dropped onto the Topics card with a real OS-level file drag
const droppedPath = path.join(root, 'Week 2 notes.md');
const pdfPath = path.join(root, 'Unit notes.pdf');
fs.writeFileSync(pdfPath, (() => {
  const page = (n, text) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 9 0 R >> >> /Contents ${n} 0 R >>`;
  const content = text => { const body = `BT /F1 28 Tf 72 700 Td (${text}) Tj ET`; return `<< /Length ${body.length} >>\nstream\n${body}\nendstream`; };
  const objs = ['<< /Type /Catalog /Pages 2 0 R /Outlines 6 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', page(5, ''), page(8, ''),
    content('Unit A page'), '<< /Type /Outlines /First 7 0 R /Last 10 0 R /Count 2 >>', '<< /Title (Unit A) /Parent 6 0 R /Next 10 0 R /Dest [3 0 R /XYZ 0 792 0] >>',
    content('Unit B page'), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Title (Unit B) /Parent 6 0 R /Prev 7 0 R /A << /S /GoTo /D [4 0 R /Fit] >> >>'];
  let out = '%PDF-1.4\n'; const offsets = [];
  objs.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
})());
fs.writeFileSync(droppedPath, '# Limits\n# Derivatives\n# Series\n');
const packagedExe = process.env.PERFLW_ELECTRON_EXE;
const exe = packagedExe || require('electron');
const screenshots = process.env.PERFLW_SCREENSHOT_DIR;
let child; let socket; let nextId = 0; let diagnostics = '';
const pending = new Map();

async function port() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => { const number = server.address().port; server.close(() => resolve(number)); });
    server.on('error', reject);
  });
}
async function launch() {
  const number = await port();
  child = spawn(exe, [...(packagedExe ? [] : ['-r', path.join(__dirname, 'quiet-window.js'), '.']), `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: process.env.PERFLW_ELECTRON_APP_DIR || path.join(__dirname, '..'),
    env: { ...process.env, ...(packagedExe ? { APPDATA: root, LOCALAPPDATA: root } : {}), PERFLW_TEST_USER_DATA: root, PERFLW_TEST_IMAGE_PATH: imagePath, PERFLW_TEST_TOPIC_PATH: topicPath,
      // No local AI in this smoke: its checks are timing-based, and a real model on a small GPU makes them flaky.
      PERFLW_TEST_OLLAMA_URL: process.env.PERFLW_TEST_OLLAMA_URL || 'http://127.0.0.1:9' },
    stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true
  });
  child.stderr.on('data', chunk => { diagnostics += chunk.toString().slice(0, 2000); });
  await connect(`http://127.0.0.1:${number}`);
}
async function connect(base) {
  let endpoint;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error(`Electron exited: ${child.exitCode}\n${diagnostics}`);
    try {
      const pages = await (await fetch(`${base}/json/list`)).json();
      endpoint = pages.find(page => page.type === 'page' && page.url.includes('index.html'))?.webSocketDebuggerUrl;
      if (endpoint) break;
    } catch { /* not ready */ }
    await sleep(100);
  }
  if (!endpoint) throw new Error('Electron page did not open');
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const data = JSON.parse(event.data);
    if (!data.id || !pending.has(data.id)) return;
    const { resolve, reject, method } = pending.get(data.id);
    pending.delete(data.id);
    data.error ? reject(new Error(`${data.error.message} during ${method}`)) : resolve(data.result);
  };
  await cdp('Runtime.enable');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); // see quiet-window.js
  await waitFor("document.readyState === 'complete' && !!window.account && ['login','register','profile','main'].some(p => !document.getElementById(p + '-page').hidden)");
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
/* Ends the process that draws the page, as the system does when memory runs out, and connects to the page that is loaded instead. */
async function stopPage() {
  const base = new URL(socket.url).origin.replace('ws:', 'http:'); const browser = new WebSocket((await (await fetch(`${base}/json/version`)).json()).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
  const answer = new Promise(resolve => { browser.onmessage = event => resolve(JSON.parse(event.data)); }); browser.send(JSON.stringify({ id: 1, method: 'SystemInfo.getProcessInfo' }));
  const pages = (await answer).result.processInfo.filter(p => p.type === 'renderer'); browser.close(); socket.close();
  assert.ok(pages.length, 'the process of the page was found'); for (const p of pages) process.kill(p.id);
  await sleep(1000); await connect(base);
}
function cdp(method, params) {
  return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject, method }); socket.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(`${result.exceptionDetails.exception?.description || result.exceptionDetails.text}\nIn: ${expression.slice(0, 200)}`);
  return result.result.value;
}
async function waitFor(expression, label = expression, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try { if (await evaluate(expression)) return; } catch { /* retry */ }
    await sleep(50);
  }
  const seen = await evaluate("(document.querySelector('.ln-side')?.innerText || '').slice(0, 600)").catch(() => '');
  const viewer = await evaluate("(document.querySelector('.ln-viewer .ln-doc-state')?.innerText || '').slice(0, 300)").catch(() => '');
  console.error(`Messages: ${await evaluate("(window.testToasts || []).join(' | ')").catch(() => '')}\nThe app: ${diagnostics.split('\n').filter(l => !l.startsWith('slow:')).join('\n').slice(-900)}`);
  throw new Error(`UI condition did not become true: ${label}${seen ? `
Side panel: ${seen}` : ''}${viewer ? `
Viewer: ${viewer}` : ''}`);
}
async function screenshot(name) {
  if (!screenshots) return;
  fs.mkdirSync(screenshots, { recursive: true });
  await sleep(260);
  const result = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(screenshots, `${name}.png`), Buffer.from(result.data, 'base64'));
}
const q = selector => JSON.stringify(selector);
const click = selector => evaluate(`(() => { const el = document.querySelector(${q(selector)}); if (!el) throw new Error('Missing ' + ${q(selector)}); el.click(); return true; })()`);
const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${q(selector)}); if (!el) throw new Error('Missing ' + ${q(selector)}); el.value = ${q(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const submit = selector => evaluate(`document.querySelector(${q(selector)}).requestSubmit()`);
const text = selector => evaluate(`(document.querySelector(${q(selector)})?.textContent || '').trim()`);
const count = selector => evaluate(`document.querySelectorAll(${q(selector)}).length`);
const press = (selector, init) => evaluate(`(() => { const el = document.querySelector(${q(selector)}); if (!el) throw new Error('Missing ' + ${q(selector)}); el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...${JSON.stringify(init)} })); return true; })()`);
const valueOf = selector => evaluate(`document.querySelector(${q(selector)})?.value`);
/* Runs `js` in the page and says which screen changes it started: down, up, next, prev, in, out or theme (src/motion.js, change()). */
const moves = js => evaluate(`(async () => { const kinds = []; const { animate } = Element.prototype; const start = Document.prototype.startViewTransition;
  Element.prototype.animate = function (frames, options) { if (String(options?.id).startsWith('move-')) kinds.push(options.id.slice(5)); return animate.call(this, frames, options); };
  document.startViewTransition = update => { kinds.push('theme'); return start.call(document, update); };
  const until = async s => { for (let i = 0; i < 100 && !document.querySelector(s); i++) await new Promise(r => setTimeout(r, 20)); };
  ${js}; await new Promise(r => setTimeout(r, 60)); Element.prototype.animate = animate; delete document.startViewTransition; return kinds; })()`);
/* The motion between two screens is over (a mouse is faster than a person, so drags wait for it). */
const still = () => waitFor("!document.getAnimations().some(a => a.id.startsWith('move-') || a.effect.pseudoElement?.startsWith('::view-transition'))", 'the motion is over');
/* Opens a page the way a person does. Pages without their own entry in the menu are reached through the area they belong to. */
const VIA = { routine: ['home', '.today-page .t-open[data-go="routine"]'], agents: ['automation', '#sidebar .nav-sub[data-go="agents"]'], skills: ['automation', '#sidebar .nav-sub[data-go="skills"]'], settings: [null, '#sidebar .side-settings'] };
const range = async (value, ready) => { await click(`.today-page [data-action="range"][data-value="${value}"]`); await waitFor(`!!document.querySelector('.range-${value}')${ready ? ` && ${ready}` : ''}`, `${value} on Today`); };
const view = async name => {
  const [area, link] = VIA[name] || [null, `#sidebar-body [data-go="${name}"]`];
  if (area) await view(area);
  if (name === 'routine' && !(await count('.today-page.range-day'))) await range('day');
  await waitFor(`!!document.querySelector(${q(link)})`, `${name} navigation ready`);
  await click(link);
  await waitFor(viewCheck(name), `view ${name}`);
};
function viewCheck(name) {
  const map = { whim: "!!document.querySelector('.pj-root')", routine: "document.querySelector('.page-head h1')?.textContent === 'Routine'", learning: "!!document.querySelector('.ln-root')", activities: "document.querySelector('.page-head h1')?.textContent === 'Activities'", analytics: "!!document.querySelector('.stats')", chat: "!!document.querySelector('.chat-layout')", home: "!!document.querySelector('.today-page')", automation: "document.querySelector('.page-head h1')?.textContent === 'Agentic Automation'", settings: "!!document.querySelector('.settings-wrap')" };
  return map[name];
}
async function stop() {
  if (!child) return;
  const proc = child; child = null;
  if (proc.exitCode === null) {
    // Quit the way a person does (window close → app.quit), so Chromium writes localStorage and its key store to
    // disk. A hard kill can lose writes still waiting in Chromium's batched commit, which made restart checks flaky.
    const exited = new Promise(resolve => proc.once('exit', resolve));
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls && window.windowControls.close()' } }));
    }
    // A busy machine can take more than 10 s to quit; a hard kill then loses localStorage writes (project tabs, prefs).
    const graceful = await Promise.race([exited.then(() => true), sleep(25000).then(() => false)]);
    if (!graceful) { console.warn('App did not quit within 25 s; killed it (unsaved localStorage may be lost).'); proc.kill(); await exited; }
  }
  if (socket) socket.close();
}

async function run() {
  await launch();
  // A fresh install (no account) opens on Create account; Sign in is one click away.
  await waitFor("!document.getElementById('register-page').hidden", 'register page on first run');
  assert.ok(await evaluate("document.body.classList.contains('is-auth')"), 'the menu is hidden on auth screens');
  await click('[data-auth="login"]');
  await waitFor("!document.getElementById('login-page').hidden", 'login page');
  await screenshot('01-login');

  // Register → profile
  await click('[data-auth="register"]');
  await fill('#register-password', 'Sm0ke-test-pass');
  await fill('#register-confirmation', 'Sm0ke-test-pasX');
  assert.ok(await evaluate("document.querySelector('#register-form [data-match]').classList.contains('mismatch') && !document.querySelector('[data-mismatch]').hidden"), 'a wrong confirmation shows it does not match');
  await fill('#register-email', 'smoke@example.com');
  await fill('#register-password', 'Sm0ke-test-pass');
  await fill('#register-confirmation', 'Sm0ke-test-pass');
  assert.equal(await count('#register-form .pw-rules li.met'), 4, 'all four password rules met');
  assert.ok(await evaluate("document.querySelector('#register-form [data-match]').classList.contains('matches')"), 'confirmation shows it matches');
  assert.ok(await evaluate("document.querySelector('#login-email').offsetHeight >= 40 || document.getElementById('login-page').hidden"), 'fields keep their height');
  assert.ok(await evaluate("document.querySelector('#register-email').offsetHeight >= 40"), 'email field keeps its height');
  await click('#register-form .password-toggle');
  assert.equal(await evaluate("document.querySelector('#register-password').type"), 'text', 'eye button shows the password');
  await click('#register-form .password-toggle');
  await sleep(400);
  await screenshot('01b-register');
  await submit('#register-form');
  try { await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); }
  catch (error) { console.error('Feedback:', await text('#register-page .form-feedback'), await evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent)")); throw error; }
  await click('#pick-image');
  await waitFor("!!document.getElementById('profile-preview').style.backgroundImage", 'profile preview image');
  await fill('#profile-name', 'Smoke Tester');
  await fill('#profile-bio', 'Testing the planner');
  await submit('#profile-form');
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.today-page')", 'the first page is Today');
  assert.equal(await evaluate("document.querySelector('#sidebar [aria-current=\"page\"]')?.dataset.go"), 'home', 'Today is marked in the menu');
  await screenshot('02a-today-empty');
  // One page for time: Today shows the day, the week or the month, and there is no second Calendar page
  assert.equal(await count('[data-go="calendar"]'), 0, 'Calendar is not a page of its own');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.today-actions .toggle-pill')].map(e => [e.textContent, e.getAttribute('aria-pressed')].join())"), ['Day,true', 'Week,false', 'Month,false'], 'Today opens on the day');
  await range('month', "!!document.querySelector('.month-grid')");
  await screenshot('02-today-month');
  await range('day', "!!document.querySelector('.day-line')");

  // To-dos are seeded through the API, one of them with a time, then shown after signing in again
  await evaluate("(async () => { const d = new Date(); const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); for (const [text, time] of [['Morning run', '07:30'], ['Read a chapter', null], ['Design review', null], ['Call mom', null]]) await window.plannerData.create({ kind: 'plan', text, day, time }); return true; })()");
  await sleep(1500);
  await waitFor("['login','main'].some(p => !document.getElementById(p + '-page').hidden)", 'page after reload');
  if (await evaluate("!document.getElementById('login-page').hidden")) {
    await fill('#login-email', 'smoke@example.com');
    await fill('#login-password', 'Sm0ke-test-pass');
    await submit('#login-form');
  }
  await click('#side-account');
  await click('#account-menu [data-action="logout"]');
  await waitFor("!document.getElementById('login-page').hidden", 'signed out to load the seeded plans');
  await fill('#login-email', 'smoke@example.com');
  await fill('#login-password', 'Sm0ke-test-pass');
  await submit('#login-form');
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('#sidebar-body .nav-item')", 'signed in again');
  await view('home');
  await waitFor("document.querySelectorAll('[data-card=\"todo\"] .t-todo').length === 4", 'seeded to-dos');
  assert.match(await text('.t-todo .t-todo-time'), /7:30 AM/);
  assert.equal(await count('.dl-now'), 1, 'today shows the now mark');
  assert.equal(await count('.dl-dot'), 1, 'a to-do with a time is a dot on the line');
  await click('[data-card="todo"] .check');
  await waitFor("document.querySelector('[data-card=\"todo\"] .t-count')?.textContent === '1 of 4'", 'to-do progress');
  // A to-do is edited where it stands, with its time
  await evaluate("[...document.querySelectorAll('button.t-todo-text')].find(e => e.textContent === 'Read a chapter').click()");
  await waitFor("!!document.querySelector('[data-form=\"edit-plan\"]') && document.activeElement?.name === 'text'", 'a click on the text edits it');
  await evaluate("(() => { const f = document.querySelector('[data-form=\"edit-plan\"]'); f.elements.text.value = 'Read two chapters'; return true; })()");
  await submit('[data-form="edit-plan"]');
  await waitFor("[...document.querySelectorAll('.t-todo-text')].some(e => e.textContent === 'Read two chapters')", 'edited to-do');

  // The day as one line of hours
  const today = await evaluate("(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()");
  // Schedule time blocks: click, drag, right-click and edit, each through the panel at the cursor.
  const mouse = (type, x, y, button = 'left') => cdp('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : (button === 'right' ? 2 : 1), clickCount: 1 });
  // The place at `part` of the hour (or block) from its left end.
  const at = async (selector, part = 0.2) => { await evaluate(`document.querySelector(${q(selector)}).scrollIntoView({ block: 'center' })`); return evaluate(`(() => { const r = document.querySelector(${q(selector)}).getBoundingClientRect(); return { x: r.left + r.width * ${part}, y: r.top + r.height / 2 }; })()`); };
  // How a block stands on the line of hours: its start and length in hours.
  const spanOf = title => evaluate(`(() => { const b = [...document.querySelectorAll('.tblock[data-sb-block]')].find(e => e.title.startsWith(${q(title)})); const s = b.closest('[data-day]').querySelector('.slot').getBoundingClientRect(); const r = b.getBoundingClientRect(); const from = Number(b.closest('.tg-col').dataset.from); return [from + (r.left - 2 - s.left) / s.width, (r.width + 4) / s.width].map(n => Math.round(n * 20) / 20); })()`);
  const popOpen = "!document.getElementById('sb-pop')?.hidden";
  let p = await at(`.slot[data-time="14:00"][data-day="${today}"]`);
  await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y);
  await waitFor(`${popOpen} && document.querySelector('#sb-pop [name=start]').value === '14:00' && document.querySelector('#sb-pop [name=end]').value === '15:00' && !!document.querySelector('.tblock.ghost')`, 'click opens a 1-hour schedule panel');
  assert.equal(await text('#sb-heading'), 'New schedule');
  assert.equal(await evaluate("document.activeElement.name"), 'title', 'name field focused');
  const pop = await evaluate("(() => { const r = document.getElementById('sb-pop').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight }; })()");
  assert.ok(pop.l >= 0 && pop.r <= pop.w && pop.t >= 0 && pop.b <= pop.h, 'panel inside the window');
  assert.ok(Math.min(Math.abs(pop.l - p.x), Math.abs(pop.r - p.x)) <= 30 && p.y >= pop.t - 2 && p.y <= pop.b, 'panel opens beside the cursor');
  await screenshot('03b-schedule-panel');
  await fill('#sb-pop [name=title]', 'Design review');
  await fill('#sb-pop [name=location]', 'Room 4');
  await click('#sb-pop [data-sb="image"]');
  await waitFor("document.querySelector('#sb-pop .sb-cover').classList.contains('custom') && !document.querySelector('[data-sb=\"image-reset\"]').hidden", 'custom panel image');
  await submit('#sb-pop');
  await waitFor("document.getElementById('sb-pop').hidden && document.querySelectorAll('.tblock[data-sb-block]').length === 1 && !document.querySelector('.tblock.ghost')", 'schedule block saved');
  assert.match(await text('.tblock[data-sb-block]'), /Design review/);
  assert.equal(await evaluate("document.querySelector('.tblock[data-sb-block]').classList.contains('has-img') && document.querySelector('.tblock[data-sb-block]').style.backgroundImage.includes('url(')"), true, 'imported image is shown on the time block');
  assert.deepEqual(await spanOf('Design review'), [14, 1], 'the block stands at 2 PM and is one hour long');
  // Drag from 10:06 to 11:42 → 10:00–11:45
  const a = await at(`.slot[data-time="10:00"][data-day="${today}"]`, 0.1); const b = await at(`.slot[data-time="11:00"][data-day="${today}"]`, 0.7);
  await mouse('mousePressed', a.x, a.y);
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', a.x + (b.x - a.x) * i / 6, a.y);
  await waitFor("!!document.querySelector('.tblock.ghost')", 'drag ghost');
  await mouse('mouseReleased', b.x, b.y);
  await waitFor(`${popOpen} && document.querySelector('#sb-pop [name=start]').value === '10:00' && document.querySelector('#sb-pop [name=end]').value === '11:45'`, 'drag sets start and end');
  await fill('#sb-pop [name=title]', 'Deep work');
  await submit('#sb-pop');
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 2", 'dragged block saved');
  // Click a block to edit it
  p = await at('.tblock[data-sb-block][title^="Design review"]', 0.5);
  await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y);
  await waitFor(`${popOpen} && document.getElementById('sb-heading').textContent === 'Edit schedule' && document.querySelector('#sb-pop [name=title]').value === 'Design review' && document.querySelector('#sb-pop [name=location]').value === 'Room 4' && document.querySelector('#sb-pop .sb-cover').classList.contains('custom')`, 'edit panel filled in');
  await fill('#sb-pop [name=end]', '15:30');
  await submit('#sb-pop');
  for (let i = 0; i < 100 && (await spanOf('Design review'))[1] === 1; i++) await sleep(50);
  assert.deepEqual(await spanOf('Design review'), [14, 1.5], 'the edited block is longer');
  // Right-click empty time → new schedule there; Cancel removes the ghost
  p = await at(`.slot[data-time="17:00"][data-day="${today}"]`, 0.6);
  await mouse('mousePressed', p.x, p.y, 'right'); await mouse('mouseReleased', p.x, p.y, 'right');
  await evaluate(`document.elementFromPoint(${p.x}, ${p.y}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: ${p.x}, clientY: ${p.y}, button: 2 }))`);
  await waitFor(`${popOpen} && document.getElementById('sb-heading').textContent === 'New schedule' && document.querySelector('#sb-pop [name=start]').value === '17:30'`, 'right-click opens a new schedule');
  await click('#sb-pop .sb-cancel');
  await waitFor("document.getElementById('sb-pop').hidden && !document.querySelector('.tblock.ghost')", 'cancel closes');
  // Right-click a block → its menu → delete, without a question; Undo is in the message, and it comes back
  p = await at('.tblock[data-sb-block][title^="Deep work"]', 0.5);
  await evaluate(`document.elementFromPoint(${p.x}, ${p.y}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: ${p.x}, clientY: ${p.y}, button: 2 }))`);
  await waitFor("[...document.querySelectorAll('#cal-menu .menu-item')].some(b => b.textContent.startsWith('Delete'))", 'right-click a block opens its menu');
  await evaluate("[...document.querySelectorAll('#cal-menu .menu-item')].find(b => b.textContent.startsWith('Delete')).click()");
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 1", 'block deleted');
  await waitFor("[...document.querySelectorAll('.toast:not(.leaving)')].some(t => /deleted\\./.test(t.textContent))", 'the message with Undo'); // it comes once the change is saved, a moment after the block is gone
  await evaluate("[...document.querySelectorAll('.toast:not(.leaving) button')].find(b => b.textContent === 'Undo').click()");
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 2", 'Undo brings it back');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true }))");
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 1", 'and Ctrl+Y deletes it again');
  await screenshot('03c-schedule-blocks');
  // Timer: Start focus names it by itself; a timer with its own name, project or start is one search away
  await click('#side-search'); await fill('#search-input', 'timer');
  await waitFor("document.querySelector('#search-results .search-result .sr-text')?.textContent === 'Start a timer'", 'the timer is in Search or add');
  await click('#search-results .search-result');
  await waitFor("!document.getElementById('tm-pop').hidden && !!document.querySelector('#tm-pop [name=title]') && !!document.querySelector('#tm-pop [name=projectId]') && !!document.querySelector('#tm-pop [name=start]')", 'timer panel');
  await fill('#tm-pop [name=title]', 'Timer test');
  await evaluate("(() => { const d = new Date(new Date().getTime() - 45 * 60000); const same = d.getDate() === new Date().getDate(); const v = same ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '00:00'; document.querySelector('#tm-pop [name=start]').value = v; return v; })()");
  await submit('#tm-pop');
  await waitFor("document.getElementById('tm-pop').hidden && !!document.querySelector('.tblock.timer-live') && !!document.querySelector('.focus-btn.running')", 'timer started and live block drawn');
  assert.ok(await evaluate("document.querySelector('.tblock.timer-live').getBoundingClientRect().width > 4"), 'the live block has a length');
  await screenshot('03d-timer-running');
  await click('.tblock.timer-live');
  await waitFor("!document.getElementById('tm-pop').hidden && !!document.getElementById('tm-elapsed') && /^0:[0-4]\\d:\\d\\d$/.test(document.getElementById('tm-elapsed').textContent)", 'running timer panel shows elapsed');
  await click('#tm-pop [data-tm="stop"]');
  await waitFor("!document.querySelector('.tblock.timer-live') && [...document.querySelectorAll('.tblock[data-sb-block]')].some(b => b.title.startsWith('Timer test'))", 'stopped timer stays in the day');
  assert.equal(await count('.focus-btn.running'), 0, 'the button offers Start again');
  p = await at('.tblock[data-sb-block][title^="Timer test"]', 0.3);
  await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y);
  await waitFor(`${popOpen} && document.querySelector('#sb-pop [name=title]').value === 'Timer test'`, 'timer block opens for editing');
  await click('#sb-pop [data-sb="delete"]');
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 1", 'timer block deleted');
  // Week view: one row per day, hours running across; drag along a row to add a schedule
  await range('week');
  await waitFor("document.querySelectorAll('.wk-row').length === 7 && !!document.querySelector('.wk-row.today .tblock[data-sb-block]')", 'week view rows');
  assert.deepEqual([await count('.wk-row.today .event-chip'), await text('.wk-row.today .wk-more')], [1, '2 more'], 'the week names one open to-do of a full day and counts the rest');
  assert.ok(await evaluate("(() => { const b = document.querySelector('.wk-row.today .tblock').getBoundingClientRect(); const s = document.querySelector('.wk-row.today .slot[data-time=\"14:00\"]').getBoundingClientRect(); return Math.abs(b.left - s.left) <= 4 && Math.abs(b.width - s.width * 1.5) <= 8; })()"), 'a schedule stands at its hours, at its length');
  await screenshot('03-today-week');
  const other = await evaluate("document.querySelector('.wk-row:not(.today)').dataset.day");
  const w = await evaluate(`(() => { const r = document.querySelector('.wk-row[data-day="${other}"] .slot[data-time="10:00"]').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, hour: r.width }; })()`);
  await mouse('mousePressed', w.x + w.hour * 0.1, w.y);
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', w.x + w.hour * (0.1 + 1.6 * i / 6), w.y);
  await waitFor("!!document.querySelector('.wk-row .tblock.ghost')", 'drag ghost in the week');
  await mouse('mouseReleased', w.x + w.hour * 1.7, w.y);
  await waitFor(`${popOpen} && document.querySelector('#sb-pop [name=start]').value === '10:00' && document.querySelector('#sb-pop [name=end]').value === '11:45'`, 'a drag along a row sets start and end');
  await click('#sb-pop .sb-cancel');
  await waitFor("document.getElementById('sb-pop').hidden && !document.querySelector('.tblock.ghost')", 'cancel closes');
  await click('.wk-row.today .wk-day');
  await waitFor("!!document.querySelector('.range-day .day-line') && document.querySelectorAll('[data-card]').length === 3", 'a day name opens that day');
  await screenshot('04-today-day');
  const before = await text('.today-head h1');
  await click('[data-action="time-next"]');
  await waitFor(`document.querySelector('.today-head h1').textContent !== ${q(before)}`, 'next day');
  assert.deepEqual([await text('.today-date'), await count('.t-todo'), await count('[data-card]')], ['Tomorrow', 0, 1], 'another day has only its own to-dos');
  await fill('#home-plan-input', 'Pack the bag'); await submit('[data-form="home-plan"]');
  await waitFor("[...document.querySelectorAll('.t-todo-text')].some(e => e.textContent === 'Pack the bag')", 'a to-do is added to the day on screen');
  await click('.t-todo-x');
  await waitFor("document.querySelectorAll('.t-todo').length === 0", 'and removed from it');
  await click('[data-action="time-today"]');
  await waitFor("document.querySelectorAll('[data-card=\"todo\"] .t-todo').length === 4 && !document.querySelector('[data-action=\"time-today\"]')", 'back to today');
  // Every day of the month is a button that opens it
  await range('month');
  await evaluate(`document.querySelector('.cell[data-day="${today}"]').click()`);
  await waitFor("!!document.querySelector('.range-day .day-line')", 'a day of the month opens');

  // Moving between screens: the browser's view transitions carry the change, and nothing waits for them
  const steps = [['[data-value="week"]', '.range-week'], ['[data-action="time-next"]', '[data-action="time-today"]'], ['[data-action="time-today"]', '.wk-row.today'], ['.wk-row.today .wk-day', '.range-day'], ['#sidebar [data-go="learning"]', '.ln-root'], ['#sidebar [data-go="home"]', '.today-page']];
  assert.deepEqual(await moves(`for (const [press, ready] of ${JSON.stringify(steps)}) { document.querySelector(press).click(); await until(ready); }`),
    ['out', 'next', 'prev', 'in', 'down', 'up'], 'each change of screen moves the way the screens relate');
  await evaluate("document.querySelector('[data-value=\"week\"]').click()"); await waitFor("!!document.querySelector('.range-week')", 'the week while it still moves');
  p = await evaluate("(() => { const r = document.querySelector('.wk-row.today .wk-day').getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()");
  await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y);
  await waitFor("!!document.querySelector('.range-day')", 'a click that lands while the page still moves is not lost');
  await still();

  // Projects: upper project tabs, block pages, linked records and the Calendar link
  await view('whim');
  await waitFor("document.querySelector('.page-head h1')?.textContent === 'Projects' && !!document.querySelector('.pj-tab-home.active')", 'projects overview');
  await waitFor("!document.querySelector('[data-pjform=\"new-project\"]') && !document.querySelector('.pj-tab-new') && !!document.querySelector('.proj-new') && !!document.querySelector('.proj-none')", 'no name bar or tab-strip plus; New project button and the empty state');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.pj-tabbar')).display"), 'none', 'no tab strip while nothing is open');
  await click('.proj-new');
  await waitFor("document.querySelector('.pj-title')?.value === 'Untitled'", 'new project opens with its title selected');
  await fill('.pj-title', 'Learn watercolor');
  await waitFor("document.querySelector('.pj-title')?.value === 'Learn watercolor' && document.querySelectorAll('.pj-tab').length === 1", 'project opened in its own tab');
  await waitFor("!!document.querySelector('.pj-ghost') && !document.querySelector('.pj-empty') && !document.querySelector('.pj-keys') && !document.querySelector('.pj-add-end')", 'clean empty page');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.pj-save')).display"), 'none', 'no Saved indicator');
  assert.ok(await evaluate("(() => { const t = document.querySelector('.pj-tabs').getBoundingClientRect(); const h = document.querySelector('.pj-title').getBoundingClientRect(); return h.top >= t.bottom + 8; })()"), 'title clears the tab strip');
  await click('[data-pj="add-end"]');
  await waitFor("document.querySelectorAll('.pj-block').length === 1 && document.activeElement.matches('[data-pj-text]')", 'first block focused');
  await fill('.pj-block [data-pj-text]', '#Goals');
  assert.equal(await count('.t-h1'), 0, 'no heading before the space is typed');
  await fill('.pj-block [data-pj-text]', '# Goals for spring');
  await waitFor("document.querySelector('.t-h1 [data-pj-text]')?.value === 'Goals for spring'", 'markdown shortcut made a heading');
  await waitFor("document.querySelector('.pj-save')?.dataset.state === 'unsaved' || document.querySelector('.pj-save')?.dataset.state === 'saving'", 'unsaved state shown');
  await evaluate("(() => { const el = document.querySelector('.t-h1 [data-pj-text]'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); return true; })()");
  await press('.t-h1 [data-pj-text]', { key: 'Enter' });
  await waitFor("document.querySelectorAll('.pj-block').length === 2 && document.activeElement.closest('.t-paragraph')", 'Enter creates the next block');
  await fill('.t-paragraph [data-pj-text]', 'Paint every weekend');
  await press('.t-paragraph [data-pj-text]', { key: 'Enter', ctrlKey: true });
  await waitFor("document.querySelectorAll('.pj-block').length === 3", 'inserted a block below');
  await fill('.pj-block:nth-child(3) [data-pj-text]', '/task');
  await waitFor("!document.getElementById('pj-menu').hidden && document.querySelectorAll('#pj-menu .menu-item').length === 1", 'slash menu filtered');
  await screenshot('05a-slash-menu');
  await press('.pj-block:nth-child(3) [data-pj-text]', { key: 'Enter' });
  await waitFor("!!document.querySelector('.t-tasks') && document.getElementById('pj-menu').hidden && document.querySelectorAll('.pj-block').length === 4", 'task list block inserted, with a paragraph after it to keep writing');
  await fill('[data-pjform="task"] [name=title]', 'Buy paints');
  await evaluate("(() => { const d = new Date(); document.querySelector('[data-pjform=\"task\"] [name=day]').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return true; })()");
  await submit('[data-pjform="task"]');
  await waitFor("document.querySelectorAll('.t-tasks .pj-lrow').length === 1", 'linked task created');
  // To Do panel beside the page: the same project task rows as the Tasks block, added, edited and ticked inline
  await waitFor("document.querySelectorAll('.pj-todo .pj-todo-card').length === 1 && document.querySelector('.pj-todo-card .pj-todo-name')?.textContent === 'Buy paints' && document.querySelector('.pj-todo-due')?.textContent === 'Today' && document.querySelector('.pj-prio')?.textContent === 'Medium' && document.querySelector('.pj-todo-count')?.textContent === '0/1'", 'To Do panel lists the project task');
  await click('[data-pj="todo-add"]');
  await waitFor("document.activeElement.matches('.pj-todo [data-pjform=\"todo-new\"] [name=title]')", 'Add New opens an inline field');
  await fill('[data-pjform="todo-new"] [name=title]', 'Stretch canvas');
  await submit('[data-pjform="todo-new"]');
  await waitFor("document.querySelectorAll('.pj-todo-card').length === 2 && document.querySelectorAll('.t-tasks .pj-lrow').length === 2 && document.activeElement.matches('[data-pjform=\"todo-new\"] [name=title]') && document.activeElement.value === ''", 'panel task added, shown in the Tasks block too, field ready for the next one');
  await press('[data-pjform="todo-new"] [name=title]', { key: 'Escape' });
  await waitFor("!document.querySelector('[data-pjform=\"todo-new\"]') && document.activeElement.matches('[data-pj=\"todo-add\"]')", 'Escape closes the field and keeps focus in the panel');
  await evaluate("[...document.querySelectorAll('.pj-todo-name')].find(b => b.textContent === 'Stretch canvas').click()");
  await waitFor("document.activeElement.matches('[data-pjform=\"todo-edit\"] [name=title]')", 'clicking a card title opens its edit form');
  await fill('[data-pjform="todo-edit"] [name=title]', 'Stretch two canvases');
  await evaluate("document.querySelector('[data-pjform=\"todo-edit\"] [name=notes]').value = 'Use the 30x40 frames'");
  await evaluate("document.querySelector('[data-pjform=\"todo-edit\"] [name=priority]').value = 'high'");
  await submit('[data-pjform="todo-edit"]');
  await waitFor("!document.querySelector('[data-pjform=\"todo-edit\"]') && [...document.querySelectorAll('.pj-todo-card')].some(c => c.querySelector('.pj-todo-name')?.textContent === 'Stretch two canvases' && c.querySelector('.pj-prio.p-high')?.textContent === 'High') && [...document.querySelectorAll('.t-tasks .pj-lrow-text')].some(e => e.textContent === 'Stretch two canvases') && document.activeElement.matches('.pj-todo-name')", 'edit saved; Tasks block follows; focus back on the card');
  assert.equal(await evaluate("[...document.querySelectorAll('.pj-todo-card')].find(c => c.textContent.includes('Stretch two canvases')).querySelector('.pj-todo-comment span')?.textContent"), 'Use the 30x40 frames', 'the card shows its comment');
  await evaluate("document.querySelector('.main-panel').scrollTop = 0");
  await screenshot('05g-todo-comment');
  await evaluate("(() => { const c = [...document.querySelectorAll('.pj-todo-card')].find(c => c.textContent.includes('Buy paints')).querySelector('[data-pj-done]'); c.focus(); c.click(); return true; })()");
  await waitFor("document.querySelectorAll('.pj-todo-card.done').length === 1 && document.querySelector('.pj-todo-count')?.textContent === '1/2' && !!document.querySelector('.t-tasks .pj-lrow.done') && document.activeElement.matches('.pj-todo [data-pj-done]')", 'ticking a card marks the task done everywhere');
  await evaluate("document.querySelector('.main-panel').scrollTop = 0");
  await screenshot('05h-todo-checked');
  await evaluate("document.querySelector('.pj-todo-card.done [data-pj-done]').click()");
  await waitFor("!document.querySelector('.pj-todo-card.done') && !document.querySelector('.t-tasks .pj-lrow.done')", 'unticked');
  await evaluate("[...document.querySelectorAll('.pj-todo-name')].find(b => b.textContent === 'Stretch two canvases').click()");
  await waitFor("!!document.querySelector('[data-pjform=\"todo-edit\"]')");
  await press('[data-pjform="todo-edit"] [name=title]', { key: 'Escape' });
  await waitFor("!document.querySelector('[data-pjform=\"todo-edit\"]') && document.activeElement.matches('.pj-todo-name')", 'Escape cancels an edit');
  await evaluate("[...document.querySelectorAll('.pj-todo-name')].find(b => b.textContent === 'Stretch two canvases').click()");
  await waitFor("!!document.querySelector('[data-pjform=\"todo-edit\"] [data-pj=\"todo-del\"]')");
  await click('[data-pjform="todo-edit"] [data-pj="todo-del"]');
  await waitFor("!document.getElementById('confirm-overlay').hidden");
  await click('#confirm-ok');
  await waitFor("document.querySelectorAll('.pj-todo-card').length === 1 && document.querySelectorAll('.t-tasks .pj-lrow').length === 1", 'deleted from the panel');
  await evaluate("[...document.querySelectorAll('.pj-todo-name')].find(b => b.textContent === 'Buy paints').click()");
  await waitFor("!!document.querySelector('[data-pjform=\"todo-edit\"]')");
  await evaluate("document.querySelector('[data-pjform=\"todo-edit\"] [name=priority]').value = 'high'");
  await submit('[data-pjform="todo-edit"]');
  await waitFor("document.querySelector('.pj-todo-card .pj-prio')?.textContent === 'High' && document.querySelector('.pj-todo-due')?.textContent === 'Today'", 'priority changed, due date kept');
  await click('[data-pj="todo-menu"]');
  await waitFor("!document.getElementById('pj-menu').hidden && document.getElementById('pj-menu').getAttribute('aria-label') === 'To Do options'", 'To Do options menu');
  await press('#pj-menu', { key: 'Escape' });
  await waitFor("document.getElementById('pj-menu').hidden && document.activeElement.matches('[data-pj=\"todo-menu\"]')", 'Escape closes the options menu and returns focus');
  // Wide page: the panel is a right-hand column over the cover's lower edge; a narrow page puts it below the document
  await evaluate("document.querySelector('.main-panel').scrollTop = 0");
  await sleep(250);
  assert.ok(await evaluate("(() => { const t = document.querySelector('.pj-todo').getBoundingClientRect(); const c = document.querySelector('.pj-column').getBoundingClientRect(); const cv = document.querySelector('.pj-cover').getBoundingClientRect(); const h = document.querySelector('.pj-title').getBoundingClientRect(); return t.left >= c.right - 1 && Math.abs(t.top - h.top) <= 2 && t.top >= cv.bottom && t.width < 300; })()"), 'panel sits right of the document, level with the title');
  await evaluate("document.querySelector('.pj-root').style.maxWidth = '760px'");
  await sleep(100);
  assert.ok(await evaluate("(() => { const t = document.querySelector('.pj-todo').getBoundingClientRect(); const b = document.querySelector('.pj-blocks').getBoundingClientRect(); const c = document.querySelector('.pj-column').getBoundingClientRect(); return t.top >= b.bottom && t.left >= c.left && t.right <= c.right + 1; })()"), 'narrow page: panel collapses below the document');
  await evaluate("document.querySelector('.pj-root').style.maxWidth = ''");
  // Reorder with the keyboard, then undo and redo
  await press('.t-h1 [data-pj-text]', { key: 'ArrowDown', altKey: true, shiftKey: true });
  await waitFor("document.querySelector('.pj-block:nth-child(2)').classList.contains('t-h1')", 'block moved down');
  await press('.t-h1 [data-pj-text]', { key: 'z', ctrlKey: true });
  await waitFor("document.querySelector('.pj-block:nth-child(1)').classList.contains('t-h1')", 'undo restored the order');
  await press('.pj-title', { key: 'z', ctrlKey: true, shiftKey: true });
  await waitFor("document.querySelector('.pj-block:nth-child(2)').classList.contains('t-h1')", 'redo');
  await press('.pj-title', { key: 'z', ctrlKey: true });
  await waitFor("document.querySelector('.pj-block:nth-child(1)').classList.contains('t-h1')", 'undo again');
  // Change type and delete through the block menu
  await press('.t-paragraph [data-pj-text]', { key: '/', ctrlKey: true });
  await waitFor("!document.getElementById('pj-menu').hidden", 'block menu');
  await evaluate("[...document.querySelectorAll('#pj-menu .menu-item')].find(b => b.textContent.startsWith('Quote')).click()");
  await waitFor("document.querySelector('.t-quote [data-pj-text]')?.value === 'Paint every weekend'", 'changed type, kept text');
  await press('.t-quote [data-pj-text]', { key: 'd', ctrlKey: true });
  await waitFor("document.querySelectorAll('.t-quote').length === 2", 'duplicated');
  await press('.pj-block:nth-child(3) [data-pj-text]', { key: 'Backspace', ctrlKey: true, shiftKey: true });
  await waitFor("document.querySelectorAll('.t-quote').length === 1 && document.querySelectorAll('.pj-block').length === 4", 'deleted');
  await waitFor("document.querySelector('.pj-save')?.dataset.state === 'saved'", 'page saved');
  // Groups: Enter continues the same group; clicking the lower area starts a new one
  assert.ok(await evaluate("[...document.querySelectorAll('.pj-block:not(:hover) .pj-gutter')].every(g => getComputedStyle(g).opacity === '0')"), 'side actions show only on hover');
  await click('[data-pj="tail"]');
  await waitFor("document.querySelectorAll('.pj-block').length === 4 && document.activeElement.matches('.pj-block:nth-child(4) [data-pj-text]')", 'clicking below reuses the empty last group');
  await fill('.pj-block:nth-child(4) [data-pj-text]', 'first line');
  assert.equal(await evaluate("document.querySelector('.pj-block:nth-child(4) [data-pj-text]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))"), true, 'Enter in a paragraph is a new line (not intercepted)');
  assert.equal(await count('.pj-block'), 4, 'Enter keeps typing in the same group');
  await fill('.pj-block:nth-child(4) [data-pj-text]', '- apples');
  await waitFor("!!document.querySelector('.pj-block:nth-child(4).t-bullet')", 'bullet group');
  await click('[data-pj="tail"]');
  await waitFor("document.querySelectorAll('.pj-block').length === 5 && document.activeElement.closest('.pj-block:nth-child(5).t-paragraph')", 'clicking below a filled group starts a new group');
  await press('.t-bullet [data-pj-text]', { key: 'Enter' });
  await waitFor("document.querySelectorAll('.t-bullet .pj-item').length === 2 && document.activeElement.dataset.line === '1'", 'Enter adds an item to the same list group');
  await fill('.t-bullet .pj-item:nth-child(2) [data-pj-text]', 'pears');
  await press('.t-bullet .pj-item:nth-child(2) [data-pj-text]', { key: 'Enter' });
  await waitFor("document.querySelectorAll('.t-bullet .pj-item').length === 3", 'third item');
  await press('.t-bullet .pj-item:nth-child(3) [data-pj-text]', { key: 'Enter' });
  await waitFor("document.querySelectorAll('.t-bullet .pj-item').length === 2 && document.querySelectorAll('.pj-block').length === 6 && document.activeElement.closest('.t-paragraph')", 'Enter on an empty item leaves the list for a new group');
  for (const n of [6, 5, 4]) await press(`.pj-block:nth-child(${n}) [data-pj-text]`, { key: 'Backspace', ctrlKey: true, shiftKey: true });
  await waitFor("document.querySelectorAll('.pj-block').length === 3", 'group test blocks removed');
  await click('[data-pj="tail"]');
  await waitFor("document.querySelectorAll('.pj-block').length === 4", 'clicking below the last group adds an empty paragraph');
  await waitFor("document.querySelector('.pj-save')?.dataset.state === 'saved'", 'page saved again');
  await evaluate("(() => { let e = document.querySelector('.pj-root'); while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement; } return true; })()");
  await sleep(300);
  // Page look: cover (default gradient, chosen gradient, uploaded image, reposition), icon, centred roomy column
  assert.ok(await evaluate("!!document.querySelector('.pj-cover[class*=\"g-\"]') && !document.querySelector('.pj-cover-img')"), 'a page starts with a default gradient cover');
  assert.ok(await evaluate("(() => { const c = document.querySelector('.pj-column').getBoundingClientRect(); const p = document.querySelector('.main-panel').getBoundingClientRect(); const cv = document.querySelector('.pj-cover').getBoundingClientRect(); const r = document.querySelector('.pj-root').getBoundingClientRect(); const td = document.querySelector('.pj-todo').getBoundingClientRect(); return cv.left <= p.left + 1 && cv.right >= p.right - 1 && c.width <= 900 && c.left - r.left >= 0 && c.left - r.left <= 49 && c.right <= td.left - 11; })()"), 'cover is full width; the column leans left (small offset) and clears the To Do panel');
  assert.ok(await evaluate("(() => { const p = document.querySelector('.main-panel').getBoundingClientRect(); const cv = document.querySelector('.pj-cover').getBoundingClientRect(); const t = document.querySelector('.pj-tabs').getBoundingClientRect(); return cv.top <= p.top + 1 && t.top >= cv.top && t.bottom <= cv.bottom && getComputedStyle(document.querySelector('.pj-tabs')).boxShadow !== 'none'; })()"), 'cover reaches the top edge with the shadowed tabs floating on it');
  assert.equal(await evaluate("document.querySelector('.pj-tabbar').nextElementSibling.classList.contains('pj-body')"), true, 'project tabs stay on top');
  await evaluate("document.querySelector('.main-panel').scrollTop = 0");
  await sleep(250); // a scroll event closes open menus, so let it land before opening one
  await screenshot('05c-default-cover');
  await click('[data-pj="cover-menu"]');
  await waitFor("!document.getElementById('pj-menu').hidden && [...document.querySelectorAll('#pj-menu .menu-item')].some(b => b.textContent.startsWith('Tide'))", 'cover menu');
  await screenshot('05d-cover-menu');
  await evaluate("[...document.querySelectorAll('#pj-menu .menu-item')].find(b => b.textContent.startsWith('Tide')).click()");
  await waitFor("document.querySelector('.pj-cover')?.classList.contains('g-tide')", 'chosen gradient applied');
  await screenshot('05e-tide-cover');
  await click('[data-pj="icon-open"]');
  await waitFor("!document.getElementById('pj-pop').hidden && document.querySelectorAll('#pj-pop .pj-emoji').length > 20", 'icon picker');
  await screenshot('05f-icon-picker');
  await click('#pj-pop .pj-emoji[data-emoji="🚀"]');
  await waitFor("document.querySelector('.pj-icon')?.textContent === '🚀' && document.querySelector('.pj-tab.active .pj-tab-emoji')?.textContent === '🚀' && document.getElementById('pj-pop').hidden", 'icon set, shown on the page and its tab');
  await click('[data-pj="cover-menu"]');
  await waitFor("!document.getElementById('pj-menu').hidden");
  await evaluate("[...document.querySelectorAll('#pj-menu .menu-item')].find(b => b.textContent.startsWith('Upload')).click()");
  await waitFor("!!document.querySelector('.pj-cover.photo .pj-cover-img')", 'uploaded cover image');
  await click('[data-pj="repo-start"]');
  await waitFor("!!document.querySelector('.pj-cover.repositioning')", 'reposition mode');
  const cv = await evaluate("(() => { const r = document.querySelector('.pj-cover-img').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 60 }; })()");
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: cv.x, y: cv.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 5; i++) await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cv.x, y: cv.y - i * 10, button: 'left', buttons: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cv.x, y: cv.y - 50, button: 'left', buttons: 0, clickCount: 1 });
  await click('[data-pj="repo-save"]');
  await waitFor("!document.querySelector('.pj-cover.repositioning') && Number(document.querySelector('.pj-cover-img').dataset.pjPos) > 50", 'cover position moved and saved');
  await waitFor("document.querySelector('.pj-save')?.dataset.state === 'saved'", 'look saved');
  await evaluate("document.querySelector('.main-panel').scrollTop = 0");
  await screenshot('05-project-page');
  // A second project in its own tab; switching keeps each page
  assert.deepEqual(await moves(`document.querySelector('[data-pj="tab-home"]').click()`), ['out'], 'the Projects overview is one level out');
  await waitFor("!!document.querySelector('.proj-grid') && document.querySelectorAll('.proj-card').length === 1 && document.querySelector('.proj-name')?.textContent === 'Learn watercolor'", 'overview lists the project'); await still();
  assert.ok(await evaluate("(() => { const t = document.querySelector('.proj-card .proj-art'); return t.classList.contains('has-img') && t.style.backgroundImage.includes('url(') && !!t.dataset.pjTile; })()"), 'uploaded banner shows on the project card');
  assert.ok(await evaluate("(() => { const t = document.querySelector('.pj-tabs').getBoundingClientRect(); const h = document.querySelector('.page-head h1').getBoundingClientRect(); return h.top >= t.bottom + 12; })()"), 'overview title clears the tabs');
  await screenshot('05g-overview');
  await click('.proj-new');
  await waitFor("document.querySelector('.pj-title')?.value === 'Untitled' && document.activeElement.matches('.pj-title')", 'second project opened');
  await fill('.pj-title', 'Plan a beach day with a deliberately long name that has to be truncated in the tab');
  await waitFor("document.querySelectorAll('.pj-tab').length === 2 && document.querySelector('.pj-title')?.value.startsWith('Plan a beach day')", 'second tab');
  assert.ok(await evaluate("(() => { const l = document.querySelector('.pj-tab.active .proj-tab-label'); return l.scrollWidth > l.clientWidth && l.clientWidth <= 140; })()"), 'long tab names are truncated');
  assert.ok(await evaluate("(() => { const t = document.querySelector('.pj-tabs').getBoundingClientRect(); const p = document.querySelector('.main-panel').getBoundingClientRect(); return t.top - p.top <= 14; })()"), 'tabs sit close to the panel edge');
  assert.deepEqual(await moves("document.querySelector('.pj-tab:not(.active) .pj-tab-main').click()"), ['prev'], 'the first tab stands before the second');
  await waitFor("document.querySelector('.pj-title')?.value === 'Learn watercolor' && document.querySelectorAll('.pj-block').length === 4", 'switched back to the first tab');
  await sleep(500);
  // A date in a project opens that day on Today, with the task marked, and the task links back
  await click('.t-tasks .pj-lrow .pj-date');
  await waitFor("!!document.querySelector('.today-page.range-day') && !document.querySelector('.pj-root') && document.querySelector('.t-todo.focus .t-todo-text')?.firstChild.textContent === 'Buy paints'", 'the day opened on the linked task');
  await screenshot('05b-day-linked');
  await range('month', "!!document.querySelector('.month-grid')");
  assert.match(await text('.cell.selected .cell-foot'), /to do$/, 'the month counts the linked record on its day');
  await range('day', "!!document.querySelector('.t-todo .td-from')");
  await click('.t-todo .td-from');
  await waitFor("document.querySelector('.pj-title')?.value === 'Learn watercolor'", 'the to-do links back to the project tab');
  await click('.pj-tab:not(.active) .pj-tab-x');
  await waitFor("document.querySelectorAll('.pj-tab').length === 1 && document.querySelector('.pj-title')?.value === 'Learn watercolor'", 'closed the other tab');
  await click('[data-pj="tab-home"]');
  await waitFor("document.querySelectorAll('.proj-card').length === 2 && !document.querySelector('.recent-card')", 'both projects as cards, no second list of the same');
  await evaluate("[...document.querySelectorAll('.proj-tile')].find(b => b.textContent.includes('Plan a beach day')).click()");
  await waitFor("document.querySelectorAll('.pj-tab').length === 2 && document.querySelector('.pj-title')?.value.startsWith('Plan a beach day')", 'reopened from its card');
  await click('.pj-tab.active .pj-tab-x');
  await waitFor("document.querySelectorAll('.pj-tab').length === 1", 'closed again');

  // Routine
  await view('routine');
  for (const step of ['Stretch', 'Journal', 'Drink water']) { await fill('#list-input', step); await submit('[data-form="list"]'); }
  await waitFor("document.querySelectorAll('.row').length === 3");
  await click('.row .check');
  await waitFor("document.querySelector('.progress span')?.textContent === '1 of 3 done today'", 'routine progress');
  await screenshot('06-routine');

  // Learning: subjects per profile, cards with ⋯ edit/delete, a click opens the subject's path
  await view('learning');
  await waitFor("document.querySelector('.ln-head h1')?.textContent === 'Learning' && document.querySelector('[data-ln=\"profile\"]')?.textContent === 'study'", 'learning page with study profile');
  assert.equal(await count('.lp-first li'), 3, 'an empty Learning page shows the three steps');
  assert.equal(await count('.nav-item[data-go="learning"] .nav-item-tag'), 0, 'the menu names the profile only when it is not Study');
  assert.equal(await count('[data-ln-subject]'), 0);
  await screenshot('06b-learning-empty');
  await click('[data-ln="create"]');
  await waitFor("!!document.querySelector('[data-ln-form]')", 'subject dialog');
  await submit('[data-ln-form]');
  await waitFor("document.querySelector('[data-ln-error]')?.textContent.includes('name')", 'name required');
  await fill('[data-ln-form] [name="name"]', 'Calculus');
  await click('[data-ln="type"][data-value="major"]');
  assert.equal(await count('[data-ln-form] [name="mastery"], [data-ln-form] [name="hours"]'), 0, 'a new subject has no mastery or time fields');
  await fill('[data-ln-form] [name="description"]', 'Limits, derivatives and integrals.');
  await click('[data-ln="pick-image"]');
  await waitFor("document.querySelector('[data-ln-preview]')?.classList.contains('has-img')", 'subject image picked');
  await screenshot('06c-learning-dialog');
  await submit('[data-ln-form]');
  await waitFor("!document.querySelector('[data-ln-form]') && document.querySelectorAll('[data-ln-subject]').length === 1", 'subject pocket created');
  await waitFor("document.querySelector('[data-ln-next]')?.textContent === 'Add a file to start'", 'the card says what comes next');
  // Mastery and time are computed (ADR-006, D2): the edit panel no longer types them, and an old manual value stays read-only and labelled.
  const subjectId = await evaluate("document.querySelector('[data-ln-subject]').dataset.lnSubject");
  await evaluate(`window.learningData.updateSubject(${q(subjectId)}, { mastery: 42, minutes: 200 })`);
  await click('[data-ln="menu"]');
  await click('.ln-menu [data-ln="edit"]');
  await waitFor("document.querySelector('#ln-dialog-title')?.textContent === 'Edit Subject' && !!document.querySelector('[data-ln-form] [name=\"description\"]')", 'edit panel');
  assert.equal(await count('[data-ln-form] [name="mastery"], [data-ln-form] [name="hours"], [data-ln-form] [name="minutes"]'), 0, 'the edit panel no longer edits mastery or time');
  await click('[data-ln-form] .ln-tone[data-value="8"]');
  assert.equal(await count('[data-ln-form] .ln-tone[aria-checked="true"]'), 1, 'one color is chosen'); await submit('[data-ln-form]');
  await waitFor("document.querySelector('[data-ln-subject]').dataset.tone === '8' && document.querySelector('.side-pin .tile')?.dataset.tone === '8'", 'the chosen color shows on the card and in the sidebar');
  await evaluate("document.querySelector('[data-ln-subject] [data-ln=\"menu\"]').click()"); await evaluate("[...document.querySelectorAll('.ln-menu .menu-item')].find(b => /Edit/.test(b.textContent)).click()");
  await waitFor("document.querySelector('[data-ln-form] .ln-tone[data-value=\"8\"]')?.getAttribute('aria-checked') === 'true'", 'the color is kept');
  await submit('[data-ln-form]');
  await waitFor("!document.querySelector('[data-ln-form]')", 'subject saved');
  await click('[data-ln-subject]');
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Calculus' && document.querySelector('.ln-page-head').textContent.includes('Earlier self-estimate (entered manually)')", 'a click opens the subject; the old value is shown as an earlier self-estimate');
  const meta = await text('.ln-page-head');
  for (const part of ['42% mastery', '3h 20m spent', 'Limits, derivatives and integrals.']) assert.ok(meta.includes(part), `The subject page shows ${part}`);
  await click('[data-ln="back"]');
  await waitFor("!!document.querySelector('[data-ln-subject]')", 'back to subjects');
  assert.ok(await evaluate("getComputedStyle(document.querySelector('[data-ln-subject] .ln-thumb')).backgroundImage.match(/^url\\(\"(perflw-image:\\/\\/|http:\\/\\/perflw-image\\.localhost\\/)/) !== null"), 'the card uses the subject image');
  await screenshot('06d-learning-subjects');
  // ⋯, Read the files, with no topics yet: a hint to upload, no viewer
  await click('[data-ln="menu"]');
  await click('.ln-menu [data-ln="learn"]');
  await waitFor("[...document.querySelectorAll('.toast')].some(t => t.textContent.includes('Upload your notes here first'))", 'Reading without topics points to Add files');
  assert.equal(await count('.ln-viewer'), 0, 'no viewer without topics');
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Calculus'", 'the subject page is open');
  await screenshot('06e-learning-page');
  // Topics: upload (button and file drop), milestones, numbering, drag to reorder, keyboard move/level, rename, delete
  await waitFor("!!document.querySelector('.ln-topics [data-ln=\"upload\"]') && !(document.querySelector('.ln-topics .ln-soon')?.textContent || '').includes('Loading')", 'topics loaded');
  assert.equal(await count('[data-ln-topic-form]'), 0, 'no manual add row');
  assert.equal(await count('.ln-page-head .progress'), 0, 'no mastery bar on the page');
  const topicNums = () => evaluate("[...document.querySelectorAll('[data-topic]')].map(r => r.classList.contains('ln-milestone') ? '[' + r.querySelector('.ln-topic-title').textContent + ']' : r.querySelector('.ln-num').textContent + ' ' + r.querySelector('.ln-topic-title').textContent).join(' | ')");
  const tagTopic = (title, tag) => evaluate(`(() => { const r = [...document.querySelectorAll('[data-topic]')].find(r => r.querySelector('.ln-topic-title')?.textContent === ${q(title)}); r.setAttribute('data-test', ${q(tag)}); return true; })()`);
  // Each uploaded file is one topic named after it; its headings are navigated through the key points
  await click('[data-ln="upload"]');
  await waitFor("document.querySelectorAll('.ln-file').length === 1", 'uploaded file listed');
  assert.equal(await topicNums(), '1 Week 1 notes', 'one file, one topic');
  // Drop a second file on the card: a real drag from the operating system, so the path comes from webUtils
  await still();
  const card = await evaluate("(() => { const r = document.querySelector('.ln-topics').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
  const fileDrag = { items: [], files: [droppedPath], dragOperationsMask: 1 };
  await evaluate("window.testToasts = []; new MutationObserver(all => all.forEach(m => m.addedNodes.forEach(n => testToasts.push(n.textContent)))).observe(document.body, { childList: true, subtree: true }); document.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; testToasts.push('dropped ' + (f && f.name + ' ' + f.size)); if (f) f.arrayBuffer().then(b => testToasts.push('read ' + b.byteLength), x => testToasts.push('not read ' + x)); }, true); true");
  await cdp('Input.dispatchDragEvent', { type: 'dragEnter', x: card.x, y: card.y, data: fileDrag });
  await cdp('Input.dispatchDragEvent', { type: 'dragOver', x: card.x, y: card.y, data: fileDrag });
  await waitFor("document.querySelector('.ln-topics')?.classList.contains('file-over')", 'drop highlight');
  await screenshot('06h0-learning-file-over');
  for (let i = 0; i < 3; i += 1) { await sleep(60); await cdp('Input.dispatchDragEvent', { type: 'dragOver', x: card.x + i, y: card.y, data: fileDrag }); }
  await cdp('Input.dispatchDragEvent', { type: 'drop', x: card.x, y: card.y, data: fileDrag });
  await waitFor("document.querySelectorAll('.ln-file').length === 2", 'dropped file listed');
  assert.equal(await count('.ln-topics.file-over'), 0, 'highlight cleared after drop');
  const dropFile = async file => {
    const at = await evaluate("(() => { const r = document.querySelector('.ln-topics').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 40 }; })()");
    const data = { items: [], files: [file], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, x: at.x, y: at.y, data });
  };
  await dropFile(pdfPath);
  await waitFor("document.querySelectorAll('.ln-file').length === 3", 'PDF dropped');
  assert.equal(await topicNums(), '1 Week 1 notes | 2 Week 2 notes | 3 Unit notes', 'a PDF with bookmarks is still one topic');
  // Milestones: Prelim dragged to the top; topic 1 dragged below Unit notes renumbers everything
  await click('[data-ln="milestone-menu"]');
  await click('.ln-menu [data-value="Prelim"]');
  await waitFor("!!document.querySelector('.ln-milestone')", 'milestone added');
  const drag = (fromSel, toSel, after) => evaluate(`(() => { const from = document.querySelector(${q(fromSel)}), to = document.querySelector(${q(toSel)}); const dt = new DataTransfer(); const r = to.getBoundingClientRect();
    from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    const y = ${after ? 'r.bottom - 2' : 'r.top + 2'};
    to.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
    to.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
    from.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); return true; })()`);
  await tagTopic('Week 1 notes', 'week1');
  await drag('.ln-milestone', '[data-test="week1"]', false);
  await waitFor("document.querySelector('[data-topic]')?.classList.contains('ln-milestone')", 'milestone dragged to the top');
  await tagTopic('Week 1 notes', 'week1b'); await tagTopic('Unit notes', 'unit');
  await drag('[data-test="week1b"]', '[data-test="unit"]', true);
  await waitFor("[...document.querySelectorAll('.ln-topic .ln-topic-title')].map(e => e.textContent).join() === 'Week 2 notes,Unit notes,Week 1 notes'", 'Week 1 dropped after Unit notes');
  assert.equal(await topicNums(), '[Prelim] | 1 Week 2 notes | 2 Unit notes | 3 Week 1 notes', 'drag renumbers every topic');
  // A second milestone, moved up one place with Alt+Up so Week 1 falls under it
  await click('[data-ln="milestone-menu"]');
  await click('.ln-menu [data-value="Midterm"]');
  await waitFor("document.querySelectorAll('.ln-milestone').length === 2");
  await tagTopic('Midterm', 'midterm');
  await press('[data-test="midterm"]', { key: 'ArrowUp', altKey: true });
  await waitFor("[...document.querySelectorAll('[data-topic]')].at(-1)?.querySelector('.ln-topic-title').textContent === 'Week 1 notes'", 'milestone moved up by keyboard');
  // Subtopic: Unit notes becomes 1.1 under Week 2 notes (Alt+Right), then rename it
  await tagTopic('Unit notes', 'unit2');
  await press('[data-test="unit2"]', { key: 'ArrowRight', altKey: true });
  await waitFor("[...document.querySelectorAll('.ln-topic.lvl-1 .ln-num')].some(e => e.textContent === '1.1')", 'Unit notes became 1.1');
  // Found and pressed in one go: the saved list may be painted again between two calls.
  await evaluate("[...document.querySelectorAll('[data-topic]')].find(r => r.querySelector('.ln-topic-title')?.textContent === 'Unit notes').querySelector('[data-ln=\"topic-rename\"]').click(); true");
  await waitFor("!!document.querySelector('[data-ln-topic-edit]')", 'rename field');
  await fill('[data-ln-topic-edit]', 'Unit notes PDF');
  await press('[data-ln-topic-edit]', { key: 'Enter' });
  await waitFor("[...document.querySelectorAll('.ln-topic-title')].some(e => e.textContent === 'Unit notes PDF')", 'renamed');
  // Custom milestone: added at the end and opened straight into rename
  await click('[data-ln="milestone-menu"]');
  await click('.ln-menu [data-ln="custom-milestone"]');
  await waitFor("document.activeElement?.matches('[data-ln-topic-edit]')", 'custom milestone opens in rename');
  await fill('[data-ln-topic-edit]', 'Finals review');
  await press('[data-ln-topic-edit]', { key: 'Enter' });
  await waitFor("[...document.querySelectorAll('.ln-milestone .ln-topic-title')].some(e => e.textContent === 'Finals review')", 'custom milestone named');
  assert.equal(await topicNums(), '[Prelim] | 1 Week 2 notes | 1.1 Unit notes PDF | [Midterm] | 2 Week 1 notes | [Finals review]');
  assert.equal(await count('.ln-topic .ln-file-chip'), 3, 'topics show their file type');
  await screenshot('06h-learning-topics');
  // Multi-select: Ctrl+click two topics, drag them together below Finals review (a topic brings its subtopic)
  const ctrlClick = title => evaluate(`(() => { const r = [...document.querySelectorAll('[data-topic]')].find(r => r.querySelector('.ln-topic-title')?.textContent === ${q(title)}); r.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })); return true; })()`);
  await ctrlClick('Week 2 notes'); await ctrlClick('Week 1 notes');
  await waitFor("document.querySelectorAll('.ln-topic.selected').length === 2 && document.querySelector('.ln-sel-count')?.textContent === '2 selected'", 'two topics selected');
  await tagTopic('Week 2 notes', 'week2sel'); await tagTopic('Finals review', 'finals');
  await drag('[data-test="week2sel"]', '[data-test="finals"]', true);
  await waitFor("[...document.querySelectorAll('[data-topic]')].at(-1)?.querySelector('.ln-topic-title').textContent === 'Week 1 notes'", 'selection dragged together');
  assert.equal(await topicNums(), '[Prelim] | [Midterm] | [Finals review] | 1 Week 2 notes | 1.1 Unit notes PDF | 2 Week 1 notes', 'selected topics moved in their order');
  await screenshot('06h1-learning-multiselect');
  // Multi-delete: select two milestones, Delete asks once, both go
  await click('[data-ln="sel-clear"]');
  await waitFor("!document.querySelector('.ln-topic.selected, .ln-milestone.selected')", 'selection cleared');
  await ctrlClick('Midterm'); await ctrlClick('Finals review');
  await click('[data-ln="sel-delete"]');
  await waitFor("!document.getElementById('confirm-overlay').hidden", 'delete selected confirmation');
  assert.match(await text('#confirm-title'), /Delete 2 milestones/);
  await click('#confirm-ok');
  await waitFor("document.querySelectorAll('.ln-milestone').length === 1 && !document.querySelector('.ln-sel-bar')", 'selected milestones deleted');
  assert.equal(await topicNums(), '[Prelim] | 1 Week 2 notes | 1.1 Unit notes PDF | 2 Week 1 notes');
  // Topic viewer: the PDF topic opens; its bookmarks are sections in the key points, which navigate the file
  await tagTopic('Unit notes PDF', 'unitpdf');
  await evaluate("document.querySelector('[data-test=\"unitpdf\"] .ln-topic-title').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 })); true");
  await waitFor("!!document.querySelector('.ln-viewer .ln-pdfv-page canvas')", 'viewer drew the PDF');
  await waitFor("[...document.querySelectorAll('.ls-sec-title')].map(e => e.textContent).join() === 'Unit A,Unit B'", 'bookmarks are sections in the key points', 30000);
  await evaluate("[...document.querySelectorAll('.ls-sec-head')].find(b => b.textContent.includes('Unit B')).click(); true");
  // Unit B starts on page 2: the in-app viewer scrolls there (the page sits at the top of the view)
  await waitFor("(() => { const box = document.querySelector('[data-ln-doc]'); const p2 = document.querySelector('.ln-pdfv-page[data-page=\"2\"]'); return p2 && Math.abs(p2.getBoundingClientRect().top - box.getBoundingClientRect().top) < box.clientHeight * 0.5; })()", 'key point opens Unit B at page 2');
  assert.equal(await text('.ln-subject-chip > span:not(.tile)'), 'Calculus');
  assert.equal(await evaluate("[...document.querySelectorAll('.ln-nav-ms')].map(e => e.textContent).join()"), 'Prelim', 'navigator shows the segments');
  assert.equal(await text('.ln-nav-topic.active'), '1.1Unit notes PDF');
  assert.equal(await count('.ln-side-panel'), 1, 'one AI side panel');
  assert.equal(await count('iframe.ln-pdf'), 0, 'no plugin frame');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.ls-doc-title')).color"), 'rgb(239, 239, 241)', 'title in the text color');
  await sleep(600);
  await screenshot('06j-learning-viewer-pdf');
  // Side panel views: Chat shows the Notion-style start, Key points comes back; the composer stays at the foot
  await click('[data-ls="tab"][data-tab="chat"]');
  await waitFor("!document.querySelector('[data-ls-view=\"chat\"]').hidden && document.querySelector('[data-ls-view=\"notes\"]').hidden && !!document.querySelector('.ls-suggest')", 'chat view');
  assert.ok(await evaluate("!!document.querySelector('[data-ls-input]').offsetParent"), 'composer visible in the chat view');
  await sleep(300);
  await screenshot('06j2-learning-side-chat');
  await click('[data-ls="tab"][data-tab="points"]');
  await waitFor("!document.querySelector('[data-ls-view=\"notes\"]').hidden && !!document.querySelector('.ls-doc-title')", 'key points view again');
  // Collapse: one fixed button in the viewer bar hides and shows the panel; it does not move while doing so
  assert.equal(await count('.ln-side [data-ln="side-toggle"]'), 0, 'no toggle inside the panel');
  const toggleAt = await evaluate("JSON.stringify(document.querySelector('.ln-side-open').getBoundingClientRect())");
  await click('.ln-side-open');
  await waitFor("document.querySelector('.ln-viewer-body').classList.contains('side-off') && document.querySelector('.ln-side').inert", 'side panel collapsed');
  await waitFor("document.querySelector('.ln-side').getBoundingClientRect().width < 2", 'collapsed column takes no width', 4000);
  assert.equal(await evaluate("JSON.stringify(document.querySelector('.ln-side-open').getBoundingClientRect())"), toggleAt, 'toggle stays in place');
  await screenshot('06j3-learning-side-collapsed');
  await click('.ln-side-open');
  await waitFor("!document.querySelector('.ln-viewer-body').classList.contains('side-off') && !document.querySelector('.ln-side').inert", 'side panel open again');
  await waitFor("document.querySelector('.ln-side').getBoundingClientRect().width > 200", 'panel back at full width');
  // Narrow window: the panel is a drawer over the file and the toggle still works
  await cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 760, deviceScaleFactor: 1, mobile: false });
  await waitFor("(() => { const s = document.querySelector('.ln-side').getBoundingClientRect(); return s.width > 250 && getComputedStyle(document.querySelector('.ln-side')).position === 'absolute'; })()", 'narrow: panel shown as a drawer');
  assert.ok(await evaluate("document.querySelector('.ln-side-open').getBoundingClientRect().width > 0"), 'narrow: toggle visible');
  await screenshot('06j5-learning-narrow-drawer');
  await cdp('Emulation.clearDeviceMetricsOverride', {});
  await sleep(400);
  // Study marks on the PDF: pen stroke, a sticky note, an area comment; saved per file and drawn again after reopening
  await waitFor("!!document.querySelector('.ann-bar:not(.off)') && !!document.querySelector('.ln-pdfv-page .ann-layer')", 'study toolbar ready');
  const markDrag = (tool, from, to) => evaluate(`(async () => {
    const layer = document.querySelector('.ln-pdfv-page[data-page="2"] .ann-layer') || document.querySelector('.ann-layer');
    layer.closest('.ln-pdfv-page').scrollIntoView({ block: 'start' }); await new Promise(r => setTimeout(r, 120));
    const r = layer.getBoundingClientRect();
    const at = ([x, y]) => ({ clientX: r.left + r.width * x, clientY: r.top + r.height * y, bubbles: true, button: 0, pointerId: 1, isPrimary: true });
    const hit = document.elementFromPoint(at(${JSON.stringify(from)}).clientX, at(${JSON.stringify(from)}).clientY);
    if (!hit.closest('.ln-pdfv-page')) throw new Error('The page is covered here by ' + hit.outerHTML.slice(0, 120));
    hit.dispatchEvent(new PointerEvent('pointerdown', at(${JSON.stringify(from)})));
    for (let i = 1; i <= 6; i++) { const t = i / 6; document.dispatchEvent(new PointerEvent('pointermove', at([${from[0]} + (${to[0]} - ${from[0]}) * t, ${from[1]} + (${to[1]} - ${from[1]}) * t]))); }
    document.dispatchEvent(new PointerEvent('pointerup', at(${JSON.stringify(to)})));
    hit.dispatchEvent(new MouseEvent('click', at(${JSON.stringify(to)})));
    return hit.className && String(hit.className.baseVal ?? hit.className);
  })()`);
  await click('[data-ann-tool="pen"]');
  await waitFor("document.querySelector('[data-ln-doc-wrap]').dataset.annMode === 'pen' && document.querySelector('.ann-pens').classList.contains('open')", 'pen tool with options');
  await markDrag('pen', [0.2, 0.3], [0.6, 0.35]);
  await waitFor("document.querySelectorAll('.ann-stroke.pen').length === 1", 'pen stroke drawn');
  await click('[data-ann-pen="highlighter"]');
  await markDrag('pen', [0.1, 0.1], [0.5, 0.1]);
  await waitFor("document.querySelectorAll('.ann-stroke.highlighter').length === 1", 'highlighter stroke drawn');
  assert.equal(await evaluate("document.querySelector('[data-ln-doc-wrap]').dataset.annMode"), 'pen', 'drawing keeps the pen tool');
  // Eraser, then Ctrl+Z brings the erased stroke back
  await click('[data-ann-pen="eraser"]');
  await evaluate(`(() => { const p = document.querySelector('.ann-stroke.pen'); const b = p.getBoundingClientRect(); const pt = p.getPointAtLength(p.getTotalLength() / 2); const svg = p.ownerSVGElement.getBoundingClientRect(); const x = svg.left + pt.x * svg.width; const y = svg.top + pt.y * svg.height;
    const at = { clientX: x, clientY: y, bubbles: true, button: 0, pointerId: 3 }; document.elementFromPoint(x, y).dispatchEvent(new PointerEvent('pointerdown', at)); document.dispatchEvent(new PointerEvent('pointerup', at)); return !!b; })()`);
  await waitFor("document.querySelectorAll('.ann-stroke.pen').length === 0", 'pen stroke erased');
  await evaluate("document.querySelector('[data-ln-doc-wrap]').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); true");
  await waitFor("document.querySelectorAll('.ann-stroke.pen').length === 1", 'undo restores the erased stroke');
  await click('[data-ann-tool="note"]');
  await markDrag('note', [0.7, 0.55], [0.7, 0.55]);
  await waitFor("!!document.querySelector('.ann-note.editing .ann-note-text')", 'note editor open on the note');
  assert.equal(await count('.ann-pop'), 0, 'the note is written in place, not in a separate pop-over');
  assert.ok(await evaluate("(() => { const n = document.querySelector('.ann-note.editing').getBoundingClientRect(); const p = document.querySelector('.ann-note.editing').closest('.ln-pdfv-page').getBoundingClientRect(); return n.left >= p.left && n.right <= p.right + 1 && n.top >= p.top; })()"), 'the open note stays on its page');
  await evaluate("document.querySelector('.ann-note.editing .ann-note-text').value = 'Remember: Unit B is on the exam'; true");
  await click('.ann-note.editing [data-ann="pop-close"]');
  await waitFor("document.querySelector('.ann-note-body')?.textContent.includes('Unit B is on the exam')", 'note saved on the page');
  // Drag the note by its grip
  const noteBefore = await evaluate("window.PerflwAnnotate.data().notes[0].x");
  await evaluate(`(() => {
    const grip = document.querySelector('.ann-note-grip'); const r = grip.getBoundingClientRect();
    const at = (dx, dy) => ({ clientX: r.left + r.width / 2 + dx, clientY: r.top + r.height / 2 + dy, bubbles: true, button: 0, pointerId: 2, isPrimary: true });
    grip.dispatchEvent(new PointerEvent('pointerdown', at(0, 0)));
    for (let i = 1; i <= 5; i++) document.dispatchEvent(new PointerEvent('pointermove', at(-24 * i, 10 * i)));
    document.dispatchEvent(new PointerEvent('pointerup', at(-120, 50)));
    return true;
  })()`);
  assert.ok(await evaluate(`window.PerflwAnnotate.data().notes[0].x < ${noteBefore} - 0.05`), 'note moved by its grip');
  assert.equal(await count('.ann-note.dragging'), 0, 'drag ended');
  await click('[data-ann-tool="comment"]');
  await markDrag('comment', [0.05, 0.05], [0.95, 0.5]);
  await waitFor("!!document.querySelector('.ann-pop-comment .ann-text')", 'comment composer open');
  const quoted = await text('.ann-pop-comment .ann-quote');
  assert.match(quoted, /Unit B/, 'the comment quotes the text inside the box');
  await evaluate("document.querySelector('.ann-pop-comment .ann-text').value = 'Why is this unit separate?'; true");
  await click('[data-ann="comment-save"]');
  await waitFor("document.querySelectorAll('.ann-comment').length === 1 && document.querySelector('[data-ln-doc-wrap]').dataset.annMode === 'cursor'", 'comment kept, back to Select');
  await sleep(500);
  await screenshot('06j4-learning-marks');
  const savedMarks = await evaluate("(async () => { const file = window.PerflwAnnotate.data(); await window.PerflwAnnotate.flush(); await new Promise(r => setTimeout(r, 300)); return file; })()");
  assert.equal(savedMarks.strokes.length, 2); assert.equal(savedMarks.notes.length, 1); assert.equal(savedMarks.comments.length, 1);
  assert.equal(savedMarks.comments[0].text, 'Why is this unit separate?');
  // Another topic from a Markdown file: drawn as a page
  await evaluate("[...document.querySelectorAll('.ln-nav-topic')].find(b => b.textContent === '2Week 1 notes').click(); true");
  await waitFor("!!document.querySelector('.ln-reader h2')", 'Markdown file drawn as a page');
  assert.equal(await text('.ln-nav-topic.active'), '2Week 1 notes');
  assert.ok((await text('.ln-reader')).includes('Composition'), 'reader shows the file text');
  await screenshot('06k-learning-viewer-reader');
  // Subject chip goes back to the subject page; Escape from the viewer too; Learning goes to the subjects
  await click('[data-ln="viewer-subject"]');
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Calculus'", 'subject chip returns to the subject page');
  await tagTopic('Week 2 notes', 'week2');
  await press('[data-test="week2"]', { key: 'Enter' });
  await waitFor("document.querySelector('.ln-nav-topic.active')?.textContent === '1Week 2 notes'", 'Enter on a topic opens it');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true");
  await waitFor("!!document.querySelector('.ln-page-head') && !document.querySelector('.ln-viewer')", 'Escape returns to the subject page');
  await tagTopic('Week 1 notes', 'week1c');
  await evaluate("document.querySelector('[data-test=\"week1c\"] .ln-topic-title').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 })); true");
  await waitFor("!!document.querySelector('.ln-viewer')");
  await click('[data-ln="viewer-subject"]');
  await waitFor("!!document.querySelector('.ln-page-head [data-ln=\"back\"]')");
  await click('[data-ln="back"]');
  await waitFor("!!document.querySelector('.ln-grid') && !document.querySelector('.ln-viewer')", 'Learning returns to the subjects');
  await click('[data-ln="create"]'); await click('[data-ln="cancel"]'); // dialog still opens and closes after the viewer
  await waitFor("!document.querySelector('[data-ln-form]')");
  assert.equal(await count('[data-ln-subject] .lp-mini i'), 3, 'the card has one mark per topic');
  await screenshot('06i-learning-subject-topics');
  // ⋯, Read the files, opens the first topic; the topic's card opens the chosen one
  await click('[data-ln="menu"]');
  await click('.ln-menu [data-ln="learn"]');
  await waitFor("document.querySelector('.ln-nav-topic.active')?.textContent === '1Week 2 notes'", 'Read the files opens the first topic');
  await click('[data-ln="viewer-subject"]');
  await waitFor("!!document.querySelector('.lp-card h2')", 'the card of the chosen topic');
  await evaluate("[...document.querySelectorAll('.ln-topic')].find(r => r.textContent.includes('Week 1 notes')).click(); true");
  await waitFor("document.querySelector('.lp-card h2').textContent === 'Week 1 notes'", 'a click on a topic shows its card');
  await click('.lp-card [data-ln="topic-open"]');
  await waitFor("document.querySelector('.ln-nav-topic.active')?.textContent === '2Week 1 notes'", 'Read opens the chosen topic');
  await click('[data-ln="viewer-subject"]');
  await waitFor("!!document.querySelector('.ln-page-head')");
  await click('[data-ln="stop-final"]');
  await waitFor("document.querySelector('.lp-card h2').textContent === 'Final exam'", 'the last stop is the final exam');
  await screenshot('06n-learning-path');
  // The sidebar's Learning item always leads to the main page: from a subject page, from the viewer, and from another page
  const openSubjectPage = async () => { await click('[data-ln-subject]'); await waitFor("!!document.querySelector('.ln-page-head')", 'subject page'); };
  await click('.nav-item[data-go="learning"]');
  await waitFor("!!document.querySelector('.ln-grid') && !document.querySelector('.ln-page-head')", 'sidebar Learning leaves the subject page');
  await openSubjectPage();
  await evaluate("document.querySelector('.ln-topic').click(); true");
  await click('.lp-card [data-ln="topic-open"]');
  await waitFor("!!document.querySelector('.ln-viewer')", 'viewer open');
  await click('.nav-item[data-go="learning"]');
  await waitFor("!!document.querySelector('.ln-grid') && !document.querySelector('.ln-viewer')", 'sidebar Learning leaves the viewer');
  await openSubjectPage();
  await view('routine');
  await click('.nav-item[data-go="learning"]');
  await waitFor("!!document.querySelector('.ln-grid') && !document.querySelector('.ln-page-head')", 'sidebar Learning from another page shows the main page');
  await openSubjectPage();
  await click('[data-ln="back"]');
  await waitFor("!!document.querySelector('.ln-grid')");
  // ⋯ → Edit
  await click('[data-ln="menu"]');
  await waitFor("!!document.querySelector('.ln-menu')", 'subject menu');
  await screenshot('06f-learning-menu');
  await click('.ln-menu [data-ln="edit"]');
  await waitFor("document.querySelector('[data-ln-form] [name=\"name\"]')?.value === 'Calculus'", 'edit dialog filled');
  await fill('[data-ln-form] [name="name"]', 'Calculus II');
  await click('[data-ln="type"][data-value="minor"]');
  await submit('[data-ln-form]');
  await waitFor("document.querySelector('.ln-pocket-title')?.textContent === 'Calculus II'", 'subject renamed');
  // Profile switch: personal has its own (empty) subject list; study keeps Calculus II
  await click('[data-ln="profile"]');
  await waitFor("document.querySelector('[data-ln=\"profile\"]')?.textContent === 'personal' && !!document.querySelector('.lp-first') && document.querySelectorAll('[data-ln-subject]').length === 0", 'personal profile');
  assert.equal(await text('.nav-item[data-go="learning"] .nav-item-tag'), 'personal', 'the menu follows the profile');
  await click('[data-ln="profile"]');
  await waitFor("document.querySelector('[data-ln=\"profile\"]')?.textContent === 'study' && document.querySelectorAll('[data-ln-subject]').length === 1", 'back to study');
  // ⋯ → Delete (confirm)
  await click('[data-ln="menu"]');
  await click('.ln-menu [data-ln="delete"]');
  await waitFor("!document.getElementById('confirm-overlay').hidden", 'delete confirmation');
  await click('#confirm-ok');
  await waitFor("document.querySelectorAll('[data-ln-subject]').length === 0", 'subject deleted');
  await click('[data-ln="create"]');
  await fill('[data-ln-form] [name="name"]', 'Biology');
  await submit('[data-ln-form]');
  await waitFor("document.querySelectorAll('[data-ln-subject]').length === 1", 'subject kept for restart check');

  // Chat (ChatSessionUI design: category tabs, start composer, output panel, sidebar sessions)
  await view('chat');
  await waitFor("!!document.querySelector('.chat-start') && !document.querySelector('.chat-output')", 'chat start state, without an output panel that has nothing to show');
  await click('[data-action="chat-cat"][data-value="learning"]');
  await waitFor("document.querySelector('[data-action=\"chat-cat\"][data-value=\"learning\"]').classList.contains('active')", 'learning tab');
  await fill('#chat-input', 'Remember to plan Friday');
  await submit('[data-form="chat-start"]');
  await waitFor("!!document.querySelector('.chat-head') && document.querySelectorAll('.msg.user').length === 1", 'start composer created a session');
  assert.equal(await count('.chat-output'), 1, 'a session has its output panel');
  assert.equal(await evaluate("document.querySelector('[data-chat-move]').value"), 'learning');
  await waitFor("document.querySelectorAll('.sidebar [data-action=\"side-chat\"]').length === 1", 'session in sidebar');
  await click('[data-action="rename-chat"]');
  await evaluate("document.querySelector('[data-form=\"rename-chat\"] [name=title]').value = 'Friday planning'");
  await submit('[data-form="rename-chat"]');
  await waitFor("document.querySelector('.chat-title')?.textContent === 'Friday planning'");
  await screenshot('09-chat');
  await click('.chat-plus');
  await waitFor("!document.querySelector('[data-chat-pop]').hidden", 'plus menu');
  await screenshot('09c-plus');
  await click('.chat-plus');
  await click('[data-action="chat-cat"][data-value="work"]');
  await waitFor("!!document.querySelector('.chat-start') && document.querySelectorAll('.sidebar [data-action=\"side-chat\"]').length === 0", 'work tab is empty');
  await screenshot('09b-chat-start');
  await click('[data-action="chat-cat"][data-value="learning"]');
  await click('.sidebar [data-action="side-chat"]');
  await waitFor("document.querySelector('.chat-title')?.textContent === 'Friday planning'", 'reopened from sidebar');
  await click('[data-action="archive-chat"]');
  await waitFor("!!document.querySelector('.chat-badge') && document.querySelector('[data-action=\"side-archived\"]')?.textContent.includes('Back to active')", 'archived');
  await click('[data-action="archive-chat"]');
  await waitFor("!document.querySelector('.chat-badge')", 'unarchived');
  await click('[data-action="delete-chat"]');
  await waitFor("!document.getElementById('confirm-overlay').hidden");
  await click('#confirm-ok');
  await waitFor("!!document.querySelector('.chat-start') && document.querySelectorAll('.sidebar [data-action=\"side-chat\"]').length === 0", 'chat deleted');

  // The profile card is on the Settings page
  await view('settings');
  assert.equal(await text('.profile-name'), 'Smoke Tester');
  await click('[data-action="edit-profile"]');
  await evaluate("document.querySelector('[data-form=\"profile\"] [name=displayName]').value = 'Smoke Pilot'");
  await submit('[data-form="profile"]');
  await waitFor("document.querySelector('.profile-name')?.textContent === 'Smoke Pilot'", 'profile renamed');
  await waitFor("document.activeElement?.id === 'profile-edit-btn'", 'focus returns to the edit pencil after saving');
  // Profile header layout: tall banner, avatar overlapping its bottom edge, name and greeting below it
  const head = await evaluate(`(() => {
    const r = s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, width: b.width, height: b.height }; };
    const pencil = document.querySelector('#profile-edit-btn');
    return { wide: innerWidth >= 860, cover: r('.cover'), avatar: r('.profile-avatar'), name: r('.profile-name'), card: r('.profile-card'),
      bio: (document.querySelector('.profile-bio')?.textContent || '').trim(), pencilTitle: pencil?.title, pencilOpacity: pencil ? getComputedStyle(pencil).opacity : null,
      coverImage: !!document.querySelector('.cover [data-action="cover-image"]'), coverPosition: !!document.querySelector('.cover [data-action="cover-position"]'), hasImage: document.querySelector('.cover').classList.contains('has-image') };
  })()`);
  assert.ok(head.name.top >= head.cover.bottom - 0.5, 'name sits below the banner');
  assert.ok(head.avatar.top < head.cover.bottom && head.cover.bottom < head.avatar.bottom, 'avatar overlaps the banner bottom edge');
  if (head.wide) { assert.ok(head.avatar.width >= 100, `avatar is large (${head.avatar.width}px)`); assert.ok(head.cover.height >= 149.5, `banner keeps its height (${head.cover.height}px)`); }
  assert.equal(head.bio, 'Testing the planner', 'bio line shows only the bio (no date)');
  assert.equal(head.pencilTitle, 'Edit profile');
  assert.equal(head.pencilOpacity, '1', 'edit pencil is always visible');
  assert.ok(head.coverImage, 'banner offers Change banner');
  assert.equal(head.coverPosition, head.hasImage, 'Reposition only when a banner image is set');
  const nameFits = "(() => { const n = document.querySelector('.profile-name'); return { fits: n.scrollWidth <= n.clientWidth, w: n.clientWidth, sw: n.scrollWidth }; })()";
  const fitWide = await evaluate(nameFits);
  assert.ok(fitWide.fits, `name not truncated at the smoke window width (${fitWide.sw} > ${fitWide.w})`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 960, height: 760, deviceScaleFactor: 1, mobile: false });
  await sleep(120);
  const fitMin = await evaluate(nameFits);
  // A long name still fits at the minimum window width; then restore 'Smoke Pilot' for later checks
  const renameTo = async name => {
    await click('#profile-edit-btn');
    await waitFor("!!document.querySelector('[data-form=\"profile\"] [name=displayName]')", 'profile edit mode');
    await evaluate(`document.querySelector('[data-form="profile"] [name=displayName]').value = ${q(name)}`);
    await submit('[data-form="profile"]');
    await waitFor(`document.querySelector('.profile-name')?.textContent === ${q(name)}`, `profile renamed to ${name}`);
  };
  await renameTo('Alexandria Montgomery');
  await sleep(120);
  const fitLong = await evaluate(nameFits);
  await renameTo('Smoke Pilot');
  await cdp('Emulation.clearDeviceMetricsOverride', {});
  assert.ok(fitLong.fits, `long name not truncated at 960px (${fitLong.sw} > ${fitLong.w})`);
  await sleep(120);
  assert.ok(fitMin.fits, `name not truncated at the 960px minimum window width (${fitMin.sw} > ${fitMin.w})`);
  // Edit mode keeps the header steady, focuses the name, locks photo/banner changes; Escape returns focus to the pencil
  await click('#profile-edit-btn');
  await waitFor("!!document.querySelector('[data-form=\"profile\"]')", 'profile edit mode');
  const editState = await evaluate(`({ height: document.querySelector('.profile-card').getBoundingClientRect().height, focus: document.activeElement?.name, avatarDisabled: document.querySelector('.profile-avatar').disabled, tools: !!document.querySelector('.cover-tools') })`);
  assert.ok(Math.abs(editState.height - head.card.height) <= 2, `header height steady in edit mode (${head.card.height} -> ${editState.height})`);
  assert.equal(editState.focus, 'displayName', 'name field focused in edit mode');
  assert.ok(editState.avatarDisabled, 'avatar disabled while editing');
  assert.ok(!editState.tools, 'banner tools hidden while editing');
  await press('[data-form="profile"] [name=displayName]', { key: 'Escape' });
  await waitFor("!document.querySelector('[data-form=\"profile\"]') && document.activeElement?.id === 'profile-edit-btn'", 'Escape leaves edit mode and focuses the pencil');
  // Today: one line that says what is going on, the day as a timeline, and three columns
  await view('home');
  assert.ok((await text('.today-head h1')).length > 3 && (await text('.today-date')).length > 5, 'Today opens with what is going on now');
  assert.equal(await count('.profile-card'), 0, 'no banner on Today');
  assert.equal(await count('.day-line .tblock'), 1, 'the schedule is a block on the line of hours');
  assert.equal(await count('.dl-dot'), 1, 'a to-do with a time is a dot');
  assert.equal(await count('.dl-now'), 1, 'the timeline marks now');
  assert.ok(await evaluate("(() => { const t = document.querySelector('.day-line .tg-col').getBoundingClientRect(); const b = document.querySelector('.day-line .tblock').getBoundingClientRect(); return b.left >= t.left - 1 && b.right <= t.right + 1 && b.width > 20; })()"), 'the block stands inside the line');
  const cols = "JSON.stringify([...document.querySelectorAll('.today-cols [data-card]')].map(e => e.dataset.card))";
  assert.equal(await evaluate(cols), '["todo","learn","routine"]', 'three columns');
  const todoCard = '[data-card="todo"]';
  const todos = await count(`${todoCard} .t-todo`);
  await fill('#home-plan-input', 'Review chapter 3');
  await submit('[data-form="home-plan"]');
  await waitFor(`document.querySelectorAll('[data-card="todo"] .t-todo').length === ${todos + 1}`, 'plan added from Today');
  assert.equal(await evaluate("document.activeElement?.id"), 'home-plan-input', 'focus stays in the add field');
  const todo = name => `[...document.querySelectorAll('[data-card="todo"] .t-todo')].find(r => r.textContent.includes('${name}'))`;
  await evaluate(`${todo('Review chapter 3')}.querySelector('input').click()`);
  await waitFor(`${todo('Review chapter 3')}?.classList.contains('done') === true`, 'plan ticked on Today');
  // Leave the plan counts of the later restart check as they were
  await evaluate(`(async () => { await window.plannerData.remove(${todo('Review chapter 3')}.dataset.id); return true; })()`);
  // The to-do also holds project items dated today, with the project's name, and ticks them in place
  assert.equal(await evaluate(`${todo('Buy paints')}.querySelector('.td-from').textContent`), 'Learn watercolor', 'a project task due today names its project');
  await evaluate(`${todo('Buy paints')}.querySelector('input').click()`);
  await waitFor(`${todo('Buy paints')}?.classList.contains('done') === true`, 'project task ticked on Today');
  await evaluate(`${todo('Buy paints')}.querySelector('input').click()`);
  await waitFor(`${todo('Buy paints')}?.classList.contains('done') === false`, 'project task unticked on Today');
  assert.equal(await text('[data-card="routine"] .t-count'), '1 of 3', 'the routine shows its count');
  assert.equal(await count('[data-card="learn"] .t-next-row'), 1, 'the subject to continue with');
  // Start focus runs a timer named after what is going on (at 2 PM that is the design review above), and Stop ends it
  const planned = await evaluate("window.workspaceData.events().then(list => list.map(e => e.id))");
  await click('[data-action="focus-start"]');
  await waitFor("!!document.querySelector('[data-action=\"focus-stop\"] [data-focus-time]')", 'focus timer runs on Today');
  await sleep(1100); // a focus session needs at least one second
  await click('[data-action="focus-stop"]');
  await waitFor("!!document.querySelector('[data-action=\"focus-start\"]')", 'focus timer stopped');
  await waitFor("document.querySelectorAll('.day-line .tblock').length === 2", 'the time is kept on the day');
  assert.equal(await evaluate("(async () => { const list = await window.workspaceData.events(); const mine = list.filter(e => !" + JSON.stringify(planned) + ".includes(e.id)); for (const e of mine) await window.workspaceData.deleteEvent(e.id); return mine.length; })()"), 1, 'one schedule from the focus timer (removed again)');
  // The menu: one entry per area, shortcuts below it, a pin that keeps a shortcut on top
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.nav-main > .nav-item > span')].map(e => e.textContent)"), ['Today', 'Learning', 'Projects', 'Chat', 'Automate'], 'five areas in the menu');
  const pinned = "[...document.querySelectorAll('.side-group[aria-label=\"Shortcuts\"] .side-pin')].filter(e => e.querySelector('.side-pin-btn.on')).map(e => e.querySelector('.nav-clip').textContent).join()";
  await evaluate("[...document.querySelectorAll('.side-pin')].find(e => e.textContent.includes('Learn watercolor')).querySelector('.side-pin-btn').click()");
  await waitFor(`${pinned} === 'Learn watercolor'`, 'shortcut pinned');
  assert.equal(await evaluate("document.activeElement?.matches('.side-pin-btn.on')"), true, 'focus stays on the pin');
  // The columns move: arrow keys on the grip, Reset layout with Undo, and a pointer drag of the heading
  assert.equal(await count('.today-cols .t-grip'), 3, 'every column has a grip');
  await press('.t-grip[data-id="learn"]', { key: 'ArrowLeft' });
  await waitFor(`${cols} === '["learn","todo","routine"]'`, 'ArrowLeft moves Continue learning to the front');
  assert.equal(await evaluate("document.activeElement?.matches('.t-grip[data-id=\"learn\"]')"), true, 'focus stays on the moved grip');
  await waitFor("document.getElementById('sr-live').textContent.includes('Continue learning moved to position 1 of 3')", 'keyboard move announced');
  await press('.t-grip[data-id="learn"]', { key: 'End' });
  await waitFor(`${cols} === '["todo","routine","learn"]'`, 'End moves it to the last place');
  await click('[data-action="home-reset"]');
  await waitFor(`${cols} === '["todo","learn","routine"]' && !document.querySelector('[data-action="home-reset"]')`, 'Reset restores the default order');
  await evaluate("[...document.querySelectorAll('.toast')].reverse().find(t => t.textContent.includes('Layout reset.')).querySelector('button').click()");
  await waitFor(`${cols} === '["todo","routine","learn"]'`, 'Undo brings the moved layout back');
  await click('[data-action="home-reset"]');
  await waitFor(`${cols} === '["todo","learn","routine"]'`, 'Reset again');
  const holdCard = (id, overId) => evaluate(`(async () => {
    await new Promise(r => setTimeout(r, 300));
    const a = document.querySelector('[data-card="${id}"] .t-card-head').getBoundingClientRect(); const over = document.querySelector('[data-card="${overId}"]').getBoundingClientRect();
    const at = (x, y) => ({ clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 7, isPrimary: true, pointerType: 'mouse' });
    const x0 = a.right - 6, y0 = a.top + a.height / 2, x1 = over.left + 24, y1 = over.top + 14;
    document.querySelector('[data-card="${id}"] .t-card-head').dispatchEvent(new PointerEvent('pointerdown', at(x0, y0)));
    for (let i = 1; i <= 12; i++) { document.dispatchEvent(new PointerEvent('pointermove', at(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12))); await new Promise(r => requestAnimationFrame(r)); }
    window.__homeDropAt = [x1, y1];
    return { lifted: !!document.querySelector('.t-card.t-lifted'), ph: !!document.querySelector('.today-cols .t-ph') };
  })()`);
  assert.deepEqual(await holdCard('routine', 'todo'), { lifted: true, ph: true }, 'a drag of the heading lifts the column and leaves a placeholder');
  await screenshot('10b-home-drag');
  await evaluate("(() => { const [x, y] = window.__homeDropAt; document.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true, button: 0, pointerId: 7, isPrimary: true, pointerType: 'mouse' })); return true; })()");
  await waitFor("!document.querySelector('.t-lifted, .t-ph') && !document.body.classList.contains('home-dragging')", 'column settles after the drop');
  assert.equal(await evaluate(cols), '["routine","todo","learn"]', 'drag puts Routine first');
  await waitFor("document.getElementById('sr-live').textContent.includes('Routine moved to position 1 of 3')", 'drop announced');
  assert.ok(await evaluate("JSON.parse(localStorage.getItem('perflw-ui-v2')).homeLayout.join() === 'routine,todo,learn'"), 'dropped order saved');
  // Esc while holding a column puts it back where it started and saves nothing
  assert.deepEqual(await holdCard('learn', 'routine'), { lifted: true, ph: true }, 'second drag lifts Continue learning');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))");
  await waitFor("!document.querySelector('.t-lifted, .t-ph')", 'Esc settles the held column');
  assert.equal(await evaluate(cols), '["routine","todo","learn"]', 'Esc keeps the previous order');
  assert.ok(await evaluate("JSON.parse(localStorage.getItem('perflw-ui-v2')).homeLayout.join() === 'routine,todo,learn'"), 'Esc saves nothing');
  await evaluate("document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 7, isPrimary: true, pointerType: 'mouse' }))");
  await sleep(300);
  await screenshot('10-home');

  // Settings
  await view('settings');
  await click('[data-action="week-start"][data-value="1"]');
  await click('[data-action="time-format"][data-value="24"]');
  await click('[data-action="cover-theme"][data-value="tide"]');
  await waitFor("document.querySelector('[data-action=\"cover-theme\"][data-value=\"tide\"]')?.classList.contains('active')", 'cover theme saved');
  await screenshot('11-settings');

  // Color theme: one choice of five, the page takes it at once and keeps it
  const theme = "[document.documentElement.dataset.theme, document.documentElement.dataset.mode, JSON.parse(localStorage.getItem('perflw-ui-v2')).theme || 'black', getComputedStyle(document.body).backgroundColor].join(' ')";
  assert.equal(await evaluate("[...document.querySelectorAll('.theme-list[role=radiogroup] [role=radio]')].map(e => `${e.textContent.trim()} ${e.getAttribute('aria-checked')} ${e.tabIndex}`).join()"), 'Black true 0,Midnight false -1,Forest false -1,Daylight false -1,Paper false -1', 'five themes, Black is on');
  assert.equal(await evaluate(theme), 'black dark black rgb(15, 15, 17)');
  assert.deepEqual(await moves("document.querySelector('#theme-daylight').click()"), ['theme'], 'a new theme opens from its tile'); await waitFor("document.documentElement.dataset.theme === 'daylight'", 'the browser has taken its picture of the old colors'); await still();
  assert.equal(await evaluate(theme), 'daylight light daylight rgb(242, 242, 246)', 'the page is light and the choice is saved');
  assert.equal(await evaluate("[document.activeElement.id, document.activeElement.getAttribute('aria-checked'), document.querySelectorAll('.theme-tile[aria-checked=true]').length].join()"), 'theme-daylight,true,1');
  await screenshot('11-settings-daylight');
  await press('#theme-daylight', { key: 'ArrowRight' }); await waitFor("document.documentElement.dataset.theme === 'paper' && document.activeElement.id === 'theme-paper'", 'arrow keys choose the next theme'); await still();
  await press('#theme-paper', { key: 'ArrowRight' }); await waitFor("document.documentElement.dataset.theme === 'black' && document.documentElement.dataset.mode === 'dark'", 'the last theme goes on to the first'); await still();
  await click('#theme-midnight'); await still();
  await view('home');
  assert.match(await text('.t-todo .t-todo-time'), /07:30/);
  await range('month', "!!document.querySelector('.month-grid')");
  assert.equal(await text('.dow'), 'Mon', 'Week starts Monday');

  // Search
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))");
  await waitFor("!document.getElementById('search-overlay').hidden");
  await fill('#search-input', 'stretch');
  await waitFor("document.querySelectorAll('.search-result').length === 2 && document.querySelector('.search-result.active .sr-text').textContent === 'Stretch'", 'the match comes first, adding it as a to-do last');
  await screenshot('12-search');
  await click('.search-result');
  await waitFor(viewCheck('routine'), 'search navigates to routine');

  // Search also adds: a new project, or the typed words as a to-do
  await click('#side-search');
  await waitFor("!document.getElementById('search-overlay').hidden && document.querySelector('.search-result .sr-kind')?.textContent === 'Add'", 'an empty search offers what can be added first');
  await fill('#search-input', 'xyzzy');
  await waitFor("document.querySelectorAll('.search-result').length === 1 && document.querySelector('.search-result .sr-text').textContent.includes('xyzzy')", 'words that match nothing can be added as a to-do');
  await fill('#search-input', 'new project');
  await screenshot('13-search-add');
  await evaluate("[...document.querySelectorAll('.search-result')].find(e => e.querySelector('.sr-text').textContent === 'New project').click()");
  await waitFor(`${viewCheck('whim')} && document.activeElement.matches('.pj-title') && document.querySelector('.pj-title').value === 'Untitled'`, 'New project opens it and focuses its title');
  await click('#side-account');
  await waitFor("!document.getElementById('account-menu').hidden");
  assert.deepEqual(await evaluate(DEAD), [], 'the menu over the sidebar takes real clicks');
  await click('#account-menu [data-go="settings"]');
  await waitFor(viewCheck('settings'));

  // The sidebar: closed it is its icons, which stay where they were, and the page gets the room
  const side = () => evaluate(`(() => { const mid = e => { const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)].join(); };
    return { open: !document.getElementById('sidebar').classList.contains('collapsed'), page: Math.round(document.getElementById('main-panel').getBoundingClientRect().left), button: mid(document.getElementById('sidebar-toggle')), icons: [...document.querySelectorAll('#sidebar .nav-item:not(.nav-sub)[data-go] > svg')].map(mid).join(' ') }; })()`);
  const sideOpen = await side(); assert.deepEqual([sideOpen.open, sideOpen.page], [true, 236]);
  await click('#sidebar-toggle'); await sleep(400);
  const sideShut = await side(); assert.deepEqual(sideShut, { ...sideOpen, open: false, page: 68 }, 'the button and every icon stay in place');
  await screenshot('14-collapsed');
  // Resting on the button shows it over the page, leaving takes it away
  const [bx, by] = sideShut.button.split(',').map(Number);
  await mouse('mouseMoved', 600, 400); await mouse('mouseMoved', bx, by);
  await waitFor("document.getElementById('sidebar').classList.contains('peek')", 'a look at the closed sidebar');
  assert.equal((await side()).page, 68, 'the page does not move for it');
  await mouse('mouseMoved', 700, 400);
  await waitFor("!document.getElementById('sidebar').classList.contains('peek')", 'it goes away again');
  // Its edge: a click opens it, pulling resizes it, pulling it far in closes it, and Ctrl+B opens it as wide as it was
  const pull = async (from, to) => { await mouse('mouseMoved', from, 400); await mouse('mousePressed', from, 400); if (to !== from) for (let i = 1; i <= 6; i++) await mouse('mouseMoved', from + (to - from) * i / 6, 400); await sleep(60); await mouse('mouseReleased', to, 400); await sleep(400); return side(); };
  assert.deepEqual(await pull(68, 68), sideOpen, 'a click on the edge opens it');
  assert.equal((await pull(236, 300)).page, 300, 'pulled wider');
  assert.deepEqual([(await pull(300, 90)).open, (await side()).page], [false, 68], 'pulled in, it closes');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }))"); await sleep(400);
  assert.equal((await side()).page, 300, 'Ctrl+B opens it as wide as it was');
  assert.deepEqual(await pull(300, 236), sideOpen);

  // Restart: session and data persist
  await stop();
  await launch();
  await waitFor("!document.getElementById('main-page').hidden", 'session restored');
  await waitFor(viewCheck('settings'), 'opens on the page it was closed on');
  assert.equal(await evaluate("[document.documentElement.dataset.theme, document.querySelector('.theme-tile[aria-checked=true]').id].join()"), 'midnight,theme-midnight', 'the theme persisted');
  await click('#theme-black'); await still();
  await view('home');
  await waitFor(`${pinned} === 'Learn watercolor'`, 'pinned shortcut persisted');
  assert.equal(await count('.today-page.range-month'), 1, 'the range it was closed on persisted');
  await range('day', "!!document.querySelector('.today-cols')");
  assert.equal(await evaluate(cols), '["routine","todo","learn"]', 'column order persisted');
  await click('[data-action="home-reset"]');
  await waitFor(`${cols} === '["todo","learn","routine"]' && !document.querySelector('[data-action="home-reset"]')`, 'layout reset after restart');
  await waitFor("document.querySelectorAll('[data-card=\"todo\"] .t-todo[data-id]').length === 4 && document.querySelectorAll('[data-card=\"todo\"] .t-todo[data-ref]').length === 1", 'to-dos and the linked task persisted');
  await waitFor("document.querySelectorAll('.tblock[data-sb-block]').length === 1", 'one schedule');
  assert.deepEqual(await spanOf('Design review'), [14, 1.5], 'schedule block persisted');
  await range('month');
  await waitFor("!!document.querySelector('.month-grid') && [...document.querySelectorAll('.cell.today .cell-ev')].some(e => e.textContent.startsWith('Design review'))", 'month view shows the schedule by title');
  await view('whim');
  await waitFor("document.querySelectorAll('.pj-tab').length === 2", 'open project tabs restored (the project added from Search included)');
  await click('.pj-tab-main[title="Learn watercolor"]');
  await waitFor("document.querySelector('.pj-title')?.value === 'Learn watercolor' && document.querySelector('.pj-save')?.dataset.state === 'saved'", 'project page restored');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.pj-block')].map(b => b.className.match(/t-([a-z0-9]+)/)[1] + ':' + (b.querySelector('[data-pj-text]')?.value ?? ''))"), ['h1:Goals for spring', 'quote:Paint every weekend', 'tasks:', 'paragraph:'], 'blocks and their order persisted');
  assert.equal(await count('.t-tasks .pj-lrow'), 1, 'linked task persisted');
  assert.ok(await evaluate("document.querySelectorAll('.pj-todo-card').length === 1 && document.querySelector('.pj-todo-card .pj-prio')?.textContent === 'High' && document.querySelector('.pj-todo-name')?.textContent === 'Buy paints'"), 'To Do panel edit persisted across restart');
  assert.ok(await evaluate("document.querySelector('.pj-cover.photo .pj-cover-img') && Number(document.querySelector('.pj-cover-img').dataset.pjPos) > 50 && document.querySelector('.pj-icon')?.textContent === '🚀'"), 'cover image, position and icon persisted');
  await view('routine');
  await waitFor("document.querySelector('.progress span')?.textContent === '1 of 3 done today'", 'routine tick persisted');

  // Two quick page changes end on the second page, with one highlighted menu entry
  await evaluate("document.querySelector('#sidebar [data-go=\"learning\"]').click(); document.querySelector('#sidebar [data-go=\"home\"]').click(); true");
  await sleep(600);
  assert.deepEqual(await evaluate("[String(!!document.querySelector('.today-page')), ...[...document.querySelectorAll('#sidebar [aria-current=\"page\"]')].map(e => e.dataset.go)]"), ['true', 'home'], 'the last page asked for is the page shown');

  // Logout and back in
  await click('#side-account');
  await click('#account-menu [data-action="logout"]');
  await waitFor("!document.getElementById('login-page').hidden", 'logged out');
  await fill('#login-email', 'smoke@example.com');
  await fill('#login-password', 'Sm0ke-test-pass');
  await submit('#login-form');
  await waitFor("!document.getElementById('main-page').hidden", 'logged back in');
  const errors = await evaluate("[...document.querySelectorAll('.toast.error')].map(t => t.textContent)");
  assert.deepEqual(errors, [], 'No error toasts');

  // The page stops working (out of memory, a driver fault): the window loads it again, still signed in and on the same page
  await view('learning'); await stopPage();
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.ln-root')", 'the page is back after it stopped', 10000);
}

run().then(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); console.log('Electron smoke test passed.'); })
  .catch(async error => { console.error(error); if (diagnostics) console.error(diagnostics); await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); process.exit(1); });
