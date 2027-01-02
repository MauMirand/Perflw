// End-to-end check of a project page in the running app (ADR-013): writing with real keys, formatting, Markdown, paste,
// several blocks, pictures, links to other pages, templates, the board, the timeline, free times, and what is left after a restart.
// Usage: npm run test:projects   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots)
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-project-page-'));
const screenshots = process.env.PERFLW_SCREENSHOT_DIR;
let child; let socket; let nextId = 0; let diagnostics = ''; let dragged = null; const problems = [];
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
    if (d.method === 'Input.dragIntercepted') dragged = d.params.data;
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

// Real keys, as the keyboard sends them
const CODES = { Enter: 13, Backspace: 8, Tab: 9, Escape: 27, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Delete: 46 };
const CTRL = 2; const SHIFT = 8;
async function key(name, modifiers = 0) {
  const text = modifiers & CTRL ? undefined : name === 'Enter' ? '\r' : name.length === 1 ? name : undefined;
  const windowsVirtualKeyCode = CODES[name] || (/^[a-z0-9 ]$/i.test(name) ? name.toUpperCase().charCodeAt(0) : 0);
  await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, modifiers, windowsVirtualKeyCode, text, unmodifiedText: text });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: name, modifiers, windowsVirtualKeyCode });
}
const type = async words => { for (const c of words) await key(c === '\n' ? 'Enter' : c); };
const mouse = (kind, x, y, buttons = 0) => cdp('Input.dispatchMouseEvent', { type: kind, x, y, button: buttons || kind !== 'mouseMoved' ? 'left' : 'none', buttons, clickCount: kind === 'mouseMoved' ? 0 : 1 });
/* Drags one thing onto another. The page starts the drag itself; the drop is sent to it, because no window system takes part. */
async function drag(from, to) {
  await cdp('Input.setInterceptDrags', { enabled: true }); dragged = null;
  await mouse('mouseMoved', from.x, from.y); await mouse('mousePressed', from.x, from.y, 1);
  for (let i = 1; i <= 4; i++) await mouse('mouseMoved', from.x + i * 5, from.y, 1);
  for (let i = 0; i < 40 && !dragged; i++) await sleep(25);
  assert.ok(dragged, 'the drag started');
  for (const kind of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type: kind, x: to.x, y: to.y, data: dragged });
  await mouse('mouseReleased', to.x, to.y); await cdp('Input.setInterceptDrags', { enabled: false });
}
/* The things on screen have come to rest: a test is faster than a person. */
const still = () => waitFor("!document.getAnimations().some(a => a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime))", 'nothing moves');
const center = s => run(`const el = $(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };`);
const paste = data => run(`const d = new DataTransfer(); for (const [k, v] of Object.entries(${JSON.stringify(data)})) d.setData(k, v); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));`);
/* The page as [type, HTML of each line]. */
const page = () => run("return $$('.pj-blocks > .pj-block').map(b => [/ t-([\\w]+)/.exec(' ' + b.className)[1], ...[...b.querySelectorAll('pj-line')].map(l => l.innerHTML)])");
const levels = () => run("return $$('.t-bullet pj-line').map(e => Number(e.closest('[data-level]')?.dataset.level || 0))");
const select = (index, from, to = from) => run(`const l = $$('.pj-blocks pj-line')[${index}]; l.focus(); l.setSelectionRange(${from}, ${to});`);
const saved = () => waitFor("document.querySelector('.pj-save')?.dataset.state === 'saved'", 'the page is saved');
const view = async name => { await click(`.pj-views [data-view="${name}"]`); await waitFor(`document.querySelector('.pj-views [data-view="${name}"]').getAttribute('aria-selected') === 'true'`, `${name} view`); };
const lanes = () => run("return Object.fromEntries($$('.pj-lane').map(l => [l.dataset.lane, [...l.querySelectorAll('.pj-todo-name')].map(n => n.textContent)]))");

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
  await fill('#register-email', 'writer@example.com'); await fill('#register-password', 'Write-test-pass1'); await fill('#register-confirmation', 'Write-test-pass1');
  await run("$('#register-form').requestSubmit()"); await waitFor("!document.getElementById('profile-page').hidden", 'profile page');
  await fill('#profile-name', 'Writer'); await run("$('#profile-form').requestSubmit()");
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.nav-item[data-go=\"whim\"]')", 'workspace', 15000);
  await run("await window.learningData.createSubject('study', { name: 'Biology', type: 'major' }); await window.PerflwLearning.load()");

  // 1. A new project: a template asks only for the deadline
  await click('.nav-item[data-go="whim"]'); await waitFor("!!document.querySelector('.proj-new')", 'projects overview');
  await click('.proj-new'); await waitFor("document.querySelector('.pj-title')?.value === 'Untitled'", 'new project');
  await fill('.pj-title', 'Essay on cells');
  assert.equal(await run("return $$('.pj-start-card').length"), 5, 'an empty page offers five templates');
  await screenshot('pj-1-start');
  await click('.pj-start-card'); await waitFor("!!document.querySelector('[data-pj=\"start-use\"]')", 'the template asks for its deadline');
  await click('[data-pj="start-use"]'); await waitFor("document.querySelectorAll('.pj-todo-card').length === 6", 'the template added its tasks');
  assert.ok((await page()).filter(b => b[0] === 'h2').length >= 3, 'the template wrote the page');
  assert.match(await run("return $('.pj-next').textContent"), /Choose the question/, 'the first task is next');
  await saved(); await screenshot('pj-2-template');

  // 2. Writing: Markdown while typing, nested lists, formatting with keys and with the bar
  await run("$('.pj-blocks pj-line').focus()"); await key('Escape'); await key('a', CTRL); await key('Delete');
  await waitFor("document.querySelectorAll('.pj-blocks > .pj-block').length === 1", 'Ctrl+A and Delete clear the page');
  await type('## My plan'); await key('Enter');
  await type('Cells are **small** and `alive`.'); await key('Enter', CTRL);
  await type('- first\nsecond'); await key('Tab'); await type('\nthird'); await key('Tab', SHIFT);
  assert.deepEqual(await page(), [['h2', 'My plan'], ['paragraph', 'Cells are <b>small</b> and <code>alive</code>.'], ['bullet', 'first', 'second', 'third']]);
  assert.deepEqual(await levels(), [0, 1, 0], 'Tab and Shift+Tab change the level');
  await select(1, 0, 5); await key('i', CTRL); await waitFor("document.getElementById('pj-format')?.hidden === false", 'the bar opens over chosen words');
  await click('[data-fmt="h"]');
  assert.equal((await page())[1][1], '<mark><i>Cells</i></mark> are <b>small</b> and <code>alive</code>.');
  await key('z', CTRL); assert.match((await page())[1][1], /^<i>Cells<\/i> are/, 'each format is undone on its own');
  await key('z', CTRL); assert.match((await page())[1][1], /^Cells are/);
  assert.deepEqual(await levels(), [0, 1, 0], 'and nothing else is undone with it');

  // 3. A link to a subject; the link opens it
  await select(1, 28); await type(' See @Bio'); await waitFor("[...document.querySelectorAll('#pj-menu .menu-item')].some(e => e.textContent.includes('Biology'))", '@ offers the subject');
  await key('Enter'); assert.match((await page())[1][1], /<a href="perflw:subject\/[\w-]+" class="pj-ref" draggable="false">Biology<\/a>/);
  await saved(); await click('.pj-ref'); await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Biology' && !document.body.innerText.includes('Loading topics')", 'the link opens the subject with its topics');
  await click('.nav-item[data-go="whim"]'); await waitFor("document.querySelector('.pj-title')?.value === 'Essay on cells'", 'back on the project');

  // 4. Paste from a document, an address over chosen words, and a picture
  await select(4, 5); await key('Enter', CTRL);
  await paste({ 'text/html': '<h2 style="color:red">Sources</h2><p><span style="font-weight:700">Two</span> books</p><ol><li>One</li></ol><script>window.bad = 1</script>', 'text/plain': 'x' });
  assert.deepEqual((await page()).slice(3), [['h2', 'Sources'], ['paragraph', '<b>Two</b> books'], ['numbered', 'One']], 'HTML keeps its meaning and loses its looks');
  assert.equal(await run('return window.bad'), undefined);
  await select(6, 4, 9); await paste({ 'text/plain': 'https://example.com/books' });
  assert.equal((await page())[4][1], '<b>Two</b> <a href="https://example.com/books" draggable="false">books</a>');
  const picture = kind => run(`const c = new OffscreenCanvas(4500, 90); c.getContext('2d').fillRect(0, 0, 4500, 90); const f = new File([await c.convertToBlob({ type: '${kind}' })], 'p', { type: '${kind}' }); const d = new DataTransfer(); d.items.add(f); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));`);
  await picture('image/png'); await waitFor("document.querySelector('.pj-block img')?.naturalWidth === 2400", 'a wide picture is made smaller and shown');
  const webp = await run("const c = new OffscreenCanvas(40, 30); c.getContext('2d').fillRect(0, 0, 40, 30); const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp' })).arrayBuffer()); return window.account.saveImage(b);");
  assert.equal(webp.ok === false ? webp.error : 'saved', 'saved', 'a WebP picture is accepted');
  await key('z', CTRL); await waitFor("!document.querySelector('.pj-block img')", 'undo takes the picture away');

  // 5. Several blocks: chosen, moved, copied as Markdown, deleted, brought back
  const before = await page();
  await select(5, 0); await key('Escape'); await key('ArrowDown', SHIFT); assert.equal(await run("return $$('.picked').length"), 2);
  const copied = await run("const d = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain');");
  assert.equal(copied.trim(), '## Sources\n\n**Two** [books](https://example.com/books)');
  await key('Delete'); assert.equal((await page()).length, before.length - 2);
  await key('z', CTRL); await waitFor(`document.querySelectorAll('.pj-blocks > .pj-block').length === ${before.length}`, 'undo brings them back'); assert.deepEqual(await page(), before);
  // A long page opens in parts; a key writes the rest at once
  await select(5, 0); await key('Enter', CTRL); await paste({ 'text/plain': Array.from({ length: 120 }, (_, i) => `## Part ${i}`).join('\n\n') });
  const long = (await page()).length; assert.ok(long >= before.length + 120); await view('board');
  const counts = await run("const n = () => $$('.pj-blocks > .pj-block').length; $('.pj-views [data-view=page]').click(); const first = n(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true })); return [first, n()]");
  assert.deepEqual(counts, [40, long], 'a long page is whole before the first key does anything');
  await view('board'); await view('page'); await waitFor(`document.querySelectorAll('.pj-blocks > .pj-block').length === ${long}`, 'the rest follows by itself');
  for (let i = 0; i < 4 && (await page()).length !== before.length; i++) { await key('z', CTRL); await sleep(60); }
  assert.deepEqual(await page(), before, 'undo takes the long text away');
  await saved(); await screenshot('pj-3-writing');

  // The buttons beside a block stay while the mouse goes to them, slowly and straight, from every kind of block
  await still();
  for (const [i, kind] of (await page()).map(b => b[0]).entries()) {
    const at = `.pj-blocks > .pj-block:nth-child(${i + 1})`; await run(`$(${q(at)}).scrollIntoView({ block: 'center' })`);
    for (const button of ['.pj-handle', '[data-pj="block-add"]']) {
      const text = await run(`const r = $(${q(`${at} .pj-content`)}).getBoundingClientRect(); return { x: r.left + 40, y: r.top + Math.min(18, r.height / 2) };`); await mouse('mouseMoved', text.x, text.y);
      const to = await center(`${at} ${button}`); const steps = Math.ceil((text.x - to.x) / 2);
      for (let n = 1; n <= steps; n++) await mouse('mouseMoved', text.x + (to.x - text.x) * n / steps, text.y + (to.y - text.y) * n / steps);
      assert.equal(await run(`const e = document.elementFromPoint(${to.x}, ${to.y}); return !!(e && e.closest(${q(`${at} ${button}`)}));`), true, `${button} is still there beside a ${kind}`);
    }
  }
  const plus = await center('.pj-blocks > .pj-block:nth-child(1) [data-pj="block-add"]'); const from = await center('.pj-blocks > .pj-block:nth-child(1) .pj-content');
  await mouse('mouseMoved', from.x, from.y); await mouse('mouseMoved', plus.x, plus.y); await mouse('mousePressed', plus.x, plus.y, 1); await mouse('mouseReleased', plus.x, plus.y);
  await waitFor(`!document.getElementById('pj-menu').hidden && document.querySelectorAll('.pj-blocks > .pj-block').length === ${before.length + 1}`, 'a click on the plus adds a block and lists the kinds');
  await key('Escape'); await key('z', CTRL); await waitFor(`document.querySelectorAll('.pj-blocks > .pj-block').length === ${before.length}`, 'undone');
  await click('.pj-add-end'); await waitFor("!document.getElementById('pj-menu').hidden && document.activeElement.closest('.pj-block') === document.querySelector('.pj-blocks').lastElementChild", 'Add a block works at the end of the page');
  await key('Escape'); await key('z', CTRL); await waitFor(`document.querySelectorAll('.pj-blocks > .pj-block').length === ${before.length}`, 'undone');
  // The side: headings to jump to, and one button for a wider page
  assert.deepEqual(await run("return $$('.pj-outline button').map(b => b.textContent)"), before.filter(b => /^h\d$/.test(b[0])).map(b => b[1]), 'the headings are listed beside the page');
  await run("[...document.querySelectorAll('.pj-outline button')].at(-1).click()"); await waitFor("[...document.querySelectorAll('.pj-outline button')].at(-1).classList.contains('on')", 'the chosen heading is marked');
  const wide = () => run("return $('.pj-column').clientWidth"); const beside = await wide(); await click('.pj-side'); assert.ok(await wide() > beside + 100 && !(await run("return !!$('.pj-todo')")), 'without its side the page is wider');
  await click('.pj-side'); assert.equal(await run("return $$('.pj-todo-card').length"), 6, 'and the tasks come back');

  // 6. Board: by keys, by mouse, and a new task in Doing
  await view('board'); const start = await lanes(); assert.deepEqual([start.todo.length, start.doing.length, start.done.length], [6, 0, 0]);
  await run("$('.pj-lane[data-lane=todo] .pj-todo-card').focus()"); await key('ArrowRight');
  await waitFor("document.querySelectorAll('.pj-lane[data-lane=doing] .pj-todo-card').length === 1", 'the arrow key moves the card to Doing');
  assert.equal(await run("return document.activeElement.closest('.pj-lane')?.dataset.lane"), 'doing', 'the card keeps the focus');
  await still(); const card = await center('.pj-lane[data-lane="todo"] .pj-todo-card'); await drag({ x: card.x + card.w / 2 - 14, y: card.y }, await center('.pj-lane[data-lane="done"]'));
  await waitFor("document.querySelectorAll('.pj-lane[data-lane=done] .pj-todo-card').length === 1", 'a card dragged to Done');
  await waitFor("/1 of 6 done/.test(document.querySelector('.pj-root').textContent)", 'the progress follows'); await screenshot('pj-4-board');

  // 7. Timeline: the arrow key moves a due date
  await view('timeline'); await waitFor("document.querySelectorAll('.tl-bar').length === 6", 'a bar for every task');
  const label = () => run("return document.activeElement.getAttribute('aria-label')"); await run("$('.tl-bar:not(.done)').focus()"); const old = await label(); await key('ArrowRight');
  await waitFor(`document.activeElement.classList.contains('tl-bar') && document.activeElement.getAttribute('aria-label') !== ${q(old)}`, 'the due date moved one day'); await screenshot('pj-5-timeline');

  // 8. Free times: one task, then all of them, and back
  const planned = () => run(`const p = (await window.workspaceData.projects()).data || await window.workspaceData.projects(); const list = p.find(x => x.name === 'Essay on cells'); const d = await window.workspaceData.projectData(list.id); return (d.data || d).events.filter(e => e.task_id).length;`);
  assert.equal(await planned(), 0);
  await click('[data-pj="plan-all"]'); await waitFor("!document.getElementById('pj-plan')?.hidden && document.querySelectorAll('#pj-plan li').length === 5", 'a free time for each open task'); await screenshot('pj-6-plan');
  await run("$('#pj-plan .btn').click()"); await waitFor("/Planned/.test(document.querySelector('.pj-next').textContent)", 'the next task shows its time'); assert.equal(await planned(), 5);
  await run("[...document.querySelectorAll('.toast button')].at(-1).click()"); await waitFor("!/Planned/.test(document.querySelector('.pj-next').textContent)", 'undo takes the times back'); assert.equal(await planned(), 0);

  // 8b. All projects: the card, what is due next, how far it is, and the next two weeks
  await click('[data-pj="tab-home"]'); await waitFor("document.querySelectorAll('.po-day').length === 14 && !!document.querySelector('.po-due')", 'the displays of the Projects page'); await screenshot('pj-7-overview');
  assert.match(await run("return $('.proj-card').textContent"), /Next.*1 of 6/s); assert.match(await run("return $('.po-stand').textContent"), /Essay on cells1 of 61 doing, 4 to do/);
  assert.ok(!/NaN|undefined/.test(await run("return $('.proj-wrap').textContent")), 'no broken dates');
  const dues = () => run("return $$('.po-due').length"); assert.equal(await dues(), 5); await click('.po-due .check'); await waitFor("document.querySelectorAll('.po-due').length === 4", 'a task ticked where it stands');
  await run("[...document.querySelectorAll('.toast button')].at(-1).click()"); await waitFor("document.querySelectorAll('.po-due').length === 5", 'and undone');
  await fill('.po-add [name="title"]', 'Ask the teacher'); await run("$('.po-add').requestSubmit()"); await waitFor("document.querySelectorAll('.po-due').length === 6 && document.activeElement.closest('.po-add')", 'a task added there, ready for the next');
  await click('.proj-card [data-pj="open"]'); await waitFor("!!document.querySelector('.pj-title')", 'back in the project');

  // 9. Everything is there after a restart: the view, the formatting, the levels and the stages
  const stages = (await view('board'), await lanes()); await saved(); await stop(); await launch();
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.nav-item[data-go=\"whim\"]')", 'signed in after the restart', 15000);
  await click('.nav-item[data-go="whim"]'); await waitFor("document.querySelectorAll('.pj-lane').length === 3", 'the project opens on its last view');
  assert.deepEqual(await lanes(), stages); await view('page'); assert.deepEqual(await page(), before);
  assert.deepEqual(await run("return $$('.toast.error').map(t => t.textContent)"), [], 'no error messages');
  assert.deepEqual(problems, [], 'no errors in the page');
}

main().then(async () => { await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); console.log('Project page check passed.'); })
  .catch(async error => { console.error(error); if (screenshots) await screenshot('pj-failed').catch(() => {}); await stop(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); process.exit(1); });
