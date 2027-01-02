// End-to-end check of the calendar in the running app (ADR-014) with a real mouse and real keys: drawing, moving, resizing, copying,
// turning the page while something is held, planning a to-do, the month, the menu, repeating schedules, undo, and a restart.
// Usage: npm run test:calendar   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots)
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-calendar-smoke-'));
const screenshots = process.env.PERFLW_SCREENSHOT_DIR;
let child; let socket; let nextId = 0; let diagnostics = ''; const problems = [];
const pending = new Map();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function port() { return new Promise((resolve, reject) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const n = s.address().port; s.close(() => resolve(n)); }); s.on('error', reject); }); }
async function launch() {
  const number = await port();
  child = spawn(require('electron'), ['-r', './test/quiet-window.js', '.', `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_OLLAMA_URL: 'http://127.0.0.1:9' }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', chunk => { diagnostics += chunk.toString().slice(0, 2000); });
  let endpoint;
  for (let i = 0; i < 150 && !endpoint; i++) {
    if (child.exitCode !== null) throw new Error(`Electron exited: ${child.exitCode}\n${diagnostics}`);
    try { endpoint = (await (await fetch(`http://127.0.0.1:${number}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not ready */ }
    if (!endpoint) await sleep(100);
  }
  if (!endpoint) throw new Error('Electron page did not open');
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const d = JSON.parse(event.data);
    if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(d.params.entry.text);
    if (!d.id || !pending.has(d.id)) return;
    const p = pending.get(d.id); pending.delete(d.id);
    if (d.error) p.reject(new Error(`${d.error.message} during ${p.method}`)); else p.resolve(d.result);
  };
  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); // see quiet-window.js
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1360, height: 860, deviceScaleFactor: 1, mobile: false });
  await waitFor("document.readyState === 'complete' && !!window.account && ['register','main'].some(p => !document.getElementById(p + '-page').hidden)", 'the app is ready', 15000);
}
function cdp(method, params) { return new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject, method }); socket.send(JSON.stringify({ id, method, params })); }); }
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 200)}`);
  return r.result.value;
}
/* Runs a function body in the page with $ and $$. */
const run = body => evaluate(`(async () => { const $ = s => document.querySelector(s); const $$ = s => [...document.querySelectorAll(s)]; ${body} })()`);
async function waitFor(expression, label = expression, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await evaluate(expression)) return; } catch { /* retry */ } await sleep(50); }
  throw new Error(`UI condition did not become true: ${label}`);
}
async function screenshot(name) {
  if (!screenshots) return;
  fs.mkdirSync(screenshots, { recursive: true }); await sleep(300);
  fs.writeFileSync(path.join(screenshots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}
const q = s => JSON.stringify(s);
const click = s => run(`const el = $(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); el.click();`);
const fill = (s, v) => run(`const el = $(${q(s)}); el.value = ${q(v)}; el.dispatchEvent(new Event('input', { bubbles: true }));`);

const CODES = { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Delete: 46 };
const CTRL = 2; const SHIFT = 8;
async function key(name, modifiers = 0) {
  const windowsVirtualKeyCode = CODES[name] || name.toUpperCase().charCodeAt(0);
  for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: name, modifiers, windowsVirtualKeyCode });
  await sleep(40);
}
const mouse = (type, p, { held = false, modifiers = 0, button = 'left' } = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, modifiers, button: type === 'mouseMoved' && !held ? 'none' : button,
  buttons: type === 'mouseReleased' || (type === 'mouseMoved' && !held) ? 0 : button === 'right' ? 2 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
const still = () => waitFor("!document.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime))", 'nothing moves');
/* A point in something: fx and fy say how far across and down it. */
const at = async (s, fx = .5, fy = .5) => { await still(); return run(`const el = $(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); const r = el.getBoundingClientRect(); return { x: r.left + r.width * ${fx}, y: r.top + r.height * ${fy} };`); };
async function carry(from, to, { modifiers = 0, wait = 0 } = {}) {
  await mouse('mouseMoved', from); await mouse('mousePressed', from, { modifiers });
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', { x: from.x + (to.x - from.x) * i / 6, y: from.y + (to.y - from.y) * i / 6 }, { held: true, modifiers });
  await sleep(60 + wait);
}
const drag = async (from, to, more = {}) => { await carry(from, to, more); await mouse('mouseReleased', to, { modifiers: more.modifiers }); await sleep(60); };
const rightClick = async p => { await mouse('mouseMoved', p); await mouse('mousePressed', p, { button: 'right' }); await mouse('mouseReleased', p, { button: 'right' }); await waitFor("!!document.querySelector('#cal-menu .menu-item')", 'the menu'); };
const pick = (box, label) => run(`const b = $$(${q(`${box} button`)}).find(b => b.textContent.startsWith(${q(label)})); if (!b) throw new Error('No ' + ${q(label)}); b.click();`);

const slot = (hour, day = null) => `${day ? `.wk-row[data-day="${day}"]` : '.dl-track'} .slot[data-time="${String(hour).padStart(2, '0')}:00"]`;
const block = (title, day = null) => `${day ? `.wk-row[data-day="${day}"] ` : ''}.tblock[data-sb-block][title^="${title}"]`;
/* What is saved for a name: "2026-12-25 10:00-11:30". */
const saved = title => run(`const two = n => String(n).padStart(2, '0'); const f = d => two(d.getHours()) + ':' + two(d.getMinutes());
  return (await window.workspaceData.events()).filter(e => e.title === ${q(title)}).map(e => { const s = new Date(e.starts_at); return s.getFullYear() + '-' + two(s.getMonth() + 1) + '-' + two(s.getDate()) + ' ' + f(s) + '-' + f(new Date(e.ends_at)); }).sort();`);
async function becomes(title, want, label) {
  let is; for (const end = Date.now() + 20000; Date.now() < end;) { is = await saved(title); if (JSON.stringify(is) === JSON.stringify(want)) return; await sleep(40); }
  const seen = await run("return { blocks: $$('.tblock').map(b => b.title), messages: $$('.toast').map(t => t.textContent), held: $$('.cal-held').length, focus: document.hasFocus() }");
  assert.deepEqual(is, want, `${label}. On screen: ${JSON.stringify(seen)}`);
}
const range = async (letter, name) => { await key(letter); await waitFor(`!!document.querySelector('.today-page.range-${name}')`, `${name} view`); await still(); };

async function stop() {
  if (!child) return;
  const proc = child; child = null;
  if (proc.exitCode === null) {
    const exited = new Promise(resolve => proc.once('exit', resolve));
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls && window.windowControls.close()' } }));
    if (!(await Promise.race([exited.then(() => true), sleep(25000).then(() => false)]))) { proc.kill(); await exited; }
  }
  if (socket) socket.close();
}

async function main() {
  await launch();
  await fill('#register-email', 'planner@example.com'); await fill('#register-password', 'Plan-test-pass1'); await fill('#register-confirmation', 'Plan-test-pass1');
  await run("$('#register-form').requestSubmit()"); await waitFor("!document.getElementById('profile-page').hidden", 'profile page');
  await fill('#profile-name', 'Planner'); await run("$('#profile-form').requestSubmit()");
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.dl-track .slot')", 'Today', 15000);
  const days = await run("const list = []; const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); for (let i = 0; i < 7; i++) { list.push([d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')); d.setDate(d.getDate() + 1); } return list;");
  const today = await run("return $('.dl-track .slot').dataset.day"); const next = days[(days.indexOf(today) + 1) % 7]; const [, monday, , wednesday, , friday] = days;

  // 0. A click right after a drag counts, however busy the computer is
  await run("window.addEventListener('pointerup', () => { window.__opened = !$('#sb-pop').hidden; $('#sb-pop .sb-cancel').click(); }, { once: true });");
  await drag(await at(slot(10), .02), await at(slot(11), .48));
  assert.deepEqual(await run("return [window.__opened, $('#sb-pop').hidden, $$('.ghost').length]"), [true, true, 0], 'Cancel right after drawing closes the panel');

  // 1. Draw one in the day
  await drag(await at(slot(10), .02), await at(slot(11), .48)); await waitFor("!document.getElementById('sb-pop').hidden", 'the panel opens where it was drawn');
  await fill('#sb-pop [name=title]', 'Physics'); await run("$('#sb-pop').requestSubmit()");
  await becomes('Physics', [`${today} 10:00-11:30`], 'drawn from 10:00 to 11:30'); await screenshot('cal-1-day');

  // 2. Move it, five minutes with Shift, longer by its edge, and a copy with Ctrl
  let from = await at(block('Physics')); const hour = (await at(slot(12), 0)).x - (await at(slot(11), 0)).x;
  await drag(from, { x: from.x + hour * 2, y: from.y }); await becomes('Physics', [`${today} 12:00-13:30`], 'moved by two hours');
  from = await at(block('Physics')); await drag(from, { x: from.x + hour / 6, y: from.y }, { modifiers: SHIFT }); await becomes('Physics', [`${today} 12:10-13:40`], 'Shift moves in steps of five minutes');
  await key('z', CTRL); await becomes('Physics', [`${today} 12:00-13:30`], 'Ctrl+Z');
  from = await at(`${block('Physics')} .tb-edge[data-edge="end"]`); await drag(from, { x: from.x + hour / 2, y: from.y }); await becomes('Physics', [`${today} 12:00-14:00`], 'its end is pulled');
  from = await at(block('Physics')); await drag(from, { x: from.x + hour * 3, y: from.y }, { modifiers: CTRL }); await becomes('Physics', [`${today} 12:00-14:00`, `${today} 15:00-17:00`], 'Ctrl leaves the first one where it is');
  await pick('.toast:not(.leaving)', 'Undo'); await becomes('Physics', [`${today} 12:00-14:00`], 'Undo in the message');

  // Another window comes up while it is held: it can still be dropped. A release that the page did not see puts it back.
  from = await at(block('Physics')); await carry(from, { x: from.x + hour, y: from.y }); await run("window.dispatchEvent(new Event('blur'))"); await mouse('mouseReleased', { x: from.x + hour, y: from.y }); await becomes('Physics', [`${today} 13:00-15:00`], 'dropped after another window came up');
  await key('z', CTRL); await becomes('Physics', [`${today} 12:00-14:00`], 'and back');
  from = await at(block('Physics')); await carry(from, { x: from.x + hour, y: from.y }); await mouse('mouseMoved', { x: from.x + hour + 9, y: from.y }); await waitFor("!document.querySelector('.cal-held')", 'a release that was not seen ends the drag'); await mouse('mouseReleased', from); await becomes('Physics', [`${today} 12:00-14:00`], 'it is where it was');

  // 3. Escape puts it back; holding it over the arrow opens the next day
  from = await at(block('Physics')); await carry(from, { x: from.x - hour * 2, y: from.y }); assert.equal(await run("return $$('.cal-held').length"), 1, 'it says where it would go');
  await key('Escape'); await mouse('mouseReleased', from); await sleep(100); await becomes('Physics', [`${today} 12:00-14:00`], 'Escape');
  assert.equal(await run("return $$('.cal-held, .ghost, .lifting').length"), 0, 'nothing is left of the drag');
  from = await at(block('Physics')); await carry(from, await at('[data-action=time-next]'), { wait: 900 });
  await waitFor(`document.querySelector('.dl-track .slot').dataset.day !== ${q(today)}`, 'held over the arrow, the next day opens');
  const there = await at(slot(9), .5); await mouse('mouseMoved', { x: there.x - 2, y: there.y }, { held: true }); await mouse('mouseMoved', there, { held: true }); await mouse('mouseReleased', there);
  await waitFor(`window.workspaceData.events().then(l => l.length === 1 && new Date(l[0].starts_at).getDate() !== ${Number(today.slice(8))})`, 'dropped on the next day');
  await key('z', CTRL); await becomes('Physics', [`${today} 12:00-14:00`]); await key('t'); await waitFor(`document.querySelector('.dl-track .slot').dataset.day === ${q(today)}`, 'T goes to today'); await still();

  // 4. A to-do gets an hour
  await fill('#home-plan-input', 'Read chapter 4'); await run("$('#home-plan-input').form.requestSubmit()");
  await waitFor("[...document.querySelectorAll('.t-todo[data-todo]')].some(t => t.textContent.includes('Read chapter 4'))", 'the to-do');
  await drag(await at('.t-todo[data-todo] .t-todo-text'), await at(slot(16), .02)); await becomes('Read chapter 4', [`${today} 16:00-17:00`], 'a to-do dropped on 4 PM');

  // 4b. An empty routine offers first steps: one click adds one, and it can be ticked
  assert.ok(await run("return !$('[data-card=\"routine\"] .t-todo') && $$('.t-steps button').length >= 4"), 'ideas for an empty routine');
  await click('.t-steps button'); await waitFor("document.querySelectorAll('[data-card=\"routine\"] .t-todo').length === 1", 'the first step');
  await click('[data-card="routine"] .check'); await waitFor("document.querySelector('[data-card=\"routine\"] .t-count')?.textContent === '1 of 1'", 'ticked for today');

  // 5. The week: another day, and a class on Monday, Wednesday and Friday
  await range('w', 'week'); const other = today === days[2] ? days[4] : days[2];
  await drag(await at(block('Physics')), await at(slot(12, other), .9)); const moved = await saved('Physics'); assert.ok(moved.length === 1 && moved[0].startsWith(other), `another day: ${moved}`);
  await drag(await at(slot(9, monday), .02), await at(slot(9, monday), .98)); await waitFor("!document.getElementById('sb-pop').hidden", 'the panel');
  await fill('#sb-pop [name=title]', 'Calculus'); await run("const s = $('#sb-pop [name=repeat]'); s.value = 'week'; s.dispatchEvent(new Event('change', { bubbles: true }));");
  await click('#sb-pop [data-sb-wd="3"]'); await click('#sb-pop [data-sb-wd="5"]'); await screenshot('cal-2-repeat'); await run("$('#sb-pop').requestSubmit()");
  await waitFor("document.querySelectorAll('.wk-row .tblock[title^=\"Calculus\"]').length === 3", 'three times this week');
  // An hour of the week is too narrow for most names, so they stand beside their block, inside of the line and clear of the next block.
  const names = await evaluate("[...document.querySelectorAll('.wk-row .tblock.beside')].map(b => { const t = b.querySelector('strong').getBoundingClientRect(); const line = b.closest('.tg-col').getBoundingClientRect(); const own = b.getBoundingClientRect(); const others = [...b.closest('.tg-col').querySelectorAll('.tblock')].filter(o => o !== b).map(o => o.getBoundingClientRect()); return { text: b.textContent.trim().slice(0, 8), clear: t.left >= own.right && t.right <= line.right + 1 && !others.some(o => o.left < t.right && o.right > t.left), size: parseFloat(getComputedStyle(b.querySelector('strong')).fontSize) }; })");
  assert.ok(names.filter(n => n.text === 'Calculus').length === 3, JSON.stringify(names)); assert.ok(names.every(n => n.clear && n.size > 13), JSON.stringify(names));
  const first = await saved('Calculus'); assert.ok(first.length > 20, `it goes on: ${first.length}`); assert.deepEqual(first.slice(0, 3), [monday, wednesday, friday].map(d => `${d} 09:00-10:00`));

  // 5b. The To do column of the week: add on a day, one after the other, and tick there
  const lane = `.wk-row[data-day="${friday}"] .wk-tasks`; const had = await run(`return $$(${q(`${lane} .wk-todo`)}).length`);
  await click(`${lane} .wk-add`); await waitFor("document.activeElement.id === 'week-plan-input'", 'the field opens on that day');
  await fill('#week-plan-input', 'Buy a notebook'); await run("$('#week-plan-input').form.requestSubmit()");
  await waitFor(`[...document.querySelectorAll(${q(`${lane} .event-chip`)})].some(e => e.textContent === 'Buy a notebook') && document.activeElement.id === 'week-plan-input'`, 'added, ready for the next one');
  await key('Escape'); await waitFor("!document.getElementById('week-plan-input')", 'Escape closes the field'); assert.equal(await run(`return $$(${q(`${lane} .wk-todo`)}).length`), had + 1); await screenshot('cal-3-todo');
  await run(`$$(${q(`${lane} .wk-todo`)}).find(e => e.textContent.includes('Buy a notebook')).querySelector('.check').click()`);
  await waitFor(`![...document.querySelectorAll(${q(`${lane} .wk-todo:not(.done)`)})].some(e => e.textContent.includes('Buy a notebook'))`, 'ticked in the week');

  // 6. One of them moves alone, then the later ones follow
  await drag(await at(block('Calculus', wednesday), .3), await at(slot(15, wednesday), .32));
  assert.deepEqual((await saved('Calculus')).slice(0, 3).map(s => s.slice(11, 13)), ['09', '15', '09'], 'only this one');
  await pick('.toast:not(.leaving)', 'Later ones too'); await waitFor("window.workspaceData.events().then(l => l.filter(e => e.title === 'Calculus' && new Date(e.starts_at).getHours() === 15).length > 18)", 'the later ones follow'); await screenshot('cal-3-week');
  assert.deepEqual((await saved('Calculus')).slice(0, 3).map(s => s.slice(11, 13)), ['09', '15', '15']);

  // 7. The menu: a color for all of them, and deleting this and the later ones
  await rightClick(await at(block('Calculus', friday))); await screenshot('cal-4-menu'); await click('#cal-menu [data-tone-pick="6"]');
  await waitFor("window.workspaceData.events().then(l => l.filter(e => e.title === 'Calculus').every(e => e.theme === 'tone-6'))", 'the color of the whole class');
  await rightClick(await at(block('Calculus', friday))); await pick('#cal-menu', 'Delete this and later'); await becomes('Calculus', (await saved('Calculus')).slice(0, 2)); assert.equal((await saved('Calculus')).length, 2);
  await key('z', CTRL); await waitFor(`window.workspaceData.events().then(l => l.filter(e => e.title === 'Calculus').length === ${first.length})`, 'they come back');

  // 8. Keys on a schedule: another time, another day, longer, a second one, and one step back for quick presses
  await run(`$(${q(block('Calculus', monday))}).focus()`); for (let i = 0; i < 4; i++) await key('ArrowLeft'); await sleep(150);
  assert.equal((await saved('Calculus'))[0], `${monday} 08:00-09:00`, 'four presses are an hour'); assert.ok(await run("return document.activeElement.title.startsWith('Calculus')"), 'it keeps the focus');
  await key('ArrowRight', SHIFT); await sleep(150); assert.equal((await saved('Calculus'))[0], `${monday} 08:00-09:15`, 'Shift changes its end');
  await key('d', CTRL); await sleep(250); assert.equal((await saved('Calculus')).length, first.length + 1, 'Ctrl+D');
  for (let i = 0; i < 3; i++) { await key('z', CTRL); await sleep(150); } assert.equal((await saved('Calculus'))[0], `${monday} 09:00-10:00`, 'three steps back'); await key('y', CTRL); await sleep(150); await key('z', CTRL); await sleep(150);

  // 9. The month: to another day at the same time
  await range('m', 'month'); const cell = `.cell[data-day="${days[0]}"]`; const chip = await run("const e = $$('.month-grid [data-ev]').find(e => e.textContent.includes('Physics')); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 };");
  await drag(chip, await at(cell, .5, .7)); await waitFor("window.workspaceData.events().then(l => new Date(l.find(e => e.title === 'Physics').starts_at).getDay() === 0)", 'moved to Sunday');
  assert.equal((await saved('Physics'))[0].slice(11), moved[0].slice(11), 'at the same time'); await screenshot('cal-5-month');

  // 10. All of it is there after a restart
  const before = [await saved('Physics'), await saved('Calculus'), await saved('Read chapter 4')]; await stop(); await launch();
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.month-grid [data-ev]')", 'the month after a restart', 15000);
  assert.deepEqual([await saved('Physics'), await saved('Calculus'), await saved('Read chapter 4')], before);
  assert.deepEqual(await run("return $$('.toast.error').map(t => t.textContent)"), [], 'no error messages');
  assert.deepEqual(problems, [], 'no errors in the page');
}

main().then(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); console.log('Calendar check passed.'); })
  .catch(async error => { console.error(error); if (screenshots) await screenshot('cal-failed').catch(() => {}); await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); process.exit(1); });
