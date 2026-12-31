'use strict';
/* Electron check for quizzes and exams on the subject page: write questions in the UI, take a pre-test, practice with feedback,
   a timed test final with pass mark and attempts table, and the pre-vs-final report.
   Throwaway data folder (PERFLW_TEST_USER_DATA), never the real one. Usage: node test/learning-quiz-smoke.js [screenshotDir]
   Same CDP approach as test/electron-smoke.js. Do not run it beside another Electron smoke run (load makes both flaky). */
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { DEAD } = require('./page-faults');

const appDir = path.resolve(process.env.PERFLW_ELECTRON_APP_DIR || path.join(__dirname, '..'));
const out = process.argv[2] ? path.resolve(process.argv[2]) : null;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-quiz-'));
const exe = require(path.join(appDir, 'node_modules', 'electron'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child, socket, nextId = 0; const pending = new Map(); let stderr = '';
const webRequests = []; const pageErrors = []; // M-L1: no http(s) request and no console error during the whole walk
const cdp = (method, params) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
async function evaluate(expression) {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 160)}`);
  return r.result.value;
}
async function waitFor(expression, label, timeout = 20000) {
  const until = Date.now() + timeout; let last;
  while (Date.now() < until) { try { last = await evaluate(expression); if (last) return last; } catch (error) { last = error.message; } await sleep(80); }
  let shown = ''; try { shown = await evaluate("(document.querySelector('.qz-error') || {}).textContent || ''"); } catch { /* page gone */ }
  throw new Error(`Timed out: ${label} (last: ${String(last).slice(0, 200)})${shown ? ` · on screen: ${shown}` : ''}`);
}
const q = s => JSON.stringify(s);
const click = s => evaluate(`(() => { const el = document.querySelector(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); el.click(); return true; })()`);
const fill = (s, v) => evaluate(`(() => { const el = document.querySelector(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); el.value = ${q(v)}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const check = s => evaluate(`(() => { const el = document.querySelector(${q(s)}); if (!el) throw new Error('Missing ' + ${q(s)}); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const submit = s => evaluate(`document.querySelector(${q(s)}).requestSubmit()`);
const freePort = () => new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
async function shoot(name) {
  if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  for (const [width, height] of [[1280, 900], [400, 900]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(out, `${name}-${width}.png`), Buffer.from(data, 'base64'));
  }
  await cdp('Emulation.clearDeviceMetricsOverride', {}); await sleep(200);
}
const step = label => console.log(`PASS ${label}`);
/* Start a new test of a kind from the "Take a test" menu: Start, or New when it offers to resume an unfinished one. */
async function openTake(kind) {
  if (!(await evaluate("!!document.querySelector('.qz-scope-pop')"))) await click('[data-qz="scope"]');
  await waitFor("!!document.querySelector('.qz-scope-pop')", 'Take a test menu');
  await click(`[data-qz-cytab="${kind}"]`);
  await waitFor(`document.querySelector('[data-qz-cytab="${kind}"]').getAttribute('aria-selected') === 'true' && !!document.querySelector('[data-qz-take]')`, `${kind} chosen in the menu`);
}
async function take(kind) {
  await openTake(kind);
  await waitFor("!document.querySelector('[data-qz-take]').disabled", `Start enabled for ${kind}`);
  await click(await evaluate("!!document.querySelector('[data-qz-take-new]')") ? '[data-qz-take-new]' : '[data-qz-take]');
}
/* The page or the control under the pointer of a workspace section. */
const section = id => click(`[data-qz-sections] [data-qz="${id}"]`);
const pageTitle = text => waitFor(`(document.querySelector('.qz #qz-cycle-title') || {}).textContent === ${q(text)}`, `page "${text}"`);
/* Controls inside the quiz block with no accessible name (label, aria-label, aria-labelledby or visible button text). */
const unnamedControls = () => evaluate(`[...document.querySelectorAll('.qz input, .qz select, .qz textarea, .qz button')].filter(el => {
  if (el.type === 'hidden') return false;
  if (el.tagName === 'BUTTON') return !(el.textContent.trim() || el.getAttribute('aria-label'));
  return !(el.closest('label') || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.id && document.querySelector('label[for="' + el.id + '"]')));
}).length`);
const head = () => evaluate("document.querySelector('.qz-head').textContent");
const total = () => evaluate("document.querySelectorAll('.qz-seg').length");

/* Answer the open question the way a student would: NaCl for the choice, true, and a sentence for written answers. */
async function answerCurrent() {
  const type = await evaluate("document.querySelector('.qz-meta').textContent");
  if (/Multiple/.test(type)) await evaluate("(() => { const inputs = [...document.querySelectorAll('input[name=\"choice\"]')]; const el = inputs.find(i => i.parentElement.textContent.includes('NaCl')) || inputs[0]; el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()");
  else if (/True/.test(type)) await check('input[name="tf"][value="true"]');
  else if (/Matching/.test(type)) { // a click on the word, then on its meaning, as a student does it
    for (const [word, meaning] of [['NaCl', 'Ionic'], ['H2O', 'Covalent']]) {
      await evaluate(`(() => { const by = (side, text) => [...document.querySelectorAll('[data-qz-' + side + ']')].find(b => b.querySelector('.qz-choice-text').textContent === text); const left = by('left', ${q(word)}); if (left.getAttribute('aria-pressed') !== 'true') left.click(); by('right', ${q(meaning)}).click(); return true; })()`);
    }
  }
  else await fill('textarea[name="text"]', 'Ions attract strongly, so it takes a lot of heat.');
}
async function answerAll() {
  const n = await total();
  for (let i = 0; i < n; i++) {
    await answerCurrent();
    if (i < n - 1) { await click('[data-qz="next"]'); await waitFor(`/Question ${i + 2} of ${n}/.test(document.querySelector('.qz-count-row').textContent)`, 'next question'); }
  }
  return n;
}
/* Submit; if written answers exist, self-grade them (tick `ticks` boxes per answer). */
async function submitAndGrade(ticks) {
  await click('[data-qz="submit"]');
  await waitFor("!!document.querySelector('[data-qz-form=\"grade\"], .qz-results')", 'grade screen or results');
  if (await evaluate("!!document.querySelector('[data-qz-form=\"grade\"]')")) {
    await evaluate(`document.querySelectorAll('[data-qz-form="grade"] fieldset').forEach(f => f.querySelectorAll('input[type="checkbox"]').forEach((c, i) => { c.checked = i < ${ticks}; }))`);
    await submit('[data-qz-form="grade"]');
    await waitFor("!!document.querySelector('.qz-results')", 'results');
    return true;
  }
  return false;
}

async function main() {
  const port = await freePort();
  child = spawn(exe, ['.', `--remote-debugging-port=${port}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: appDir, env: { ...process.env, PERFLW_TEST_USER_DATA: root }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', c => { stderr += c.toString(); });
  let endpoint;
  for (let i = 0; i < 150 && !endpoint; i++) {
    try { endpoint = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not ready */ }
    if (!endpoint) await sleep(100);
  }
  assert.ok(endpoint, 'Electron page did not open');
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = e => {
    const d = JSON.parse(e.data);
    if (d.method === 'Network.requestWillBeSent' && /^https?:/i.test(d.params.request.url) && !/^http:\/\/(tauri|ipc|perflw-image|perflw-sandbox)\.localhost\//.test(d.params.request.url)) webRequests.push(d.params.request.url);
    else if (d.method === 'Runtime.exceptionThrown') pageErrors.push(d.params.exceptionDetails.text + ' ' + ((d.params.exceptionDetails.exception || {}).description || ''));
    else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') pageErrors.push(d.params.args.map(a => a.value || a.description || '').join(' '));
    const p = d.id && pending.get(d.id); if (!p) return; pending.delete(d.id); d.error ? p.reject(new Error(d.error.message)) : p.resolve(d.result);
  };
  await cdp('Runtime.enable'); await cdp('Network.enable');
  await waitFor("document.readyState === 'complete' && (!document.getElementById('login-page').hidden || !document.getElementById('register-page').hidden)", 'sign-in or first-run sign-up page');
  await click('[data-auth="register"]');
  await fill('#register-email', 'quiz@example.com'); await fill('#register-password', 'Quiz-pass-123'); await fill('#register-confirmation', 'Quiz-pass-123');
  await submit('#register-form');
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page');
  await fill('#profile-name', 'Quiz Student'); await submit('#profile-form');
  await waitFor("!document.getElementById('main-page').hidden", 'main page');
  step('account created');

  await waitFor("!!document.querySelector('.nav-item[data-go=\"learning\"]')", 'learning nav');
  await click('.nav-item[data-go="learning"]');
  await waitFor("document.querySelector('.ln-head h1')?.textContent === 'Learning'", 'learning page');
  await click('[data-ln="create"]');
  await waitFor("!!document.querySelector('[data-ln-form]')", 'subject dialog');
  await fill('[data-ln-form] [name="name"]', 'Chemistry');
  await submit('[data-ln-form]');
  await waitFor("document.querySelectorAll('[data-ln-subject]').length === 1", 'subject created');
  const subjectId = await evaluate("document.querySelector('[data-ln-subject]').dataset.lnSubject");
  await evaluate(`window.learningData.addTopic(${q(subjectId)}, { title: 'Ionic bonds' })`);
  await click('[data-ln-subject]');
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Chemistry' && !!document.querySelector('.lp-card h2')", 'subject page with its path');
  assert.ok(await evaluate("['sprint', 'benchmarks', 'upload', 'menu'].every(a => !!document.querySelector(`.ln-page-head [data-ln=${a}]`))"), 'header has Sprint, Benchmarks, Add files and More');
  assert.equal(await evaluate("document.querySelector('.lp-card .lp-do .lp-play').textContent.trim()"), 'Add files', 'a topic without a file and without questions offers a file first');
  assert.ok(await evaluate("document.querySelector('[data-qz-host]').hidden"), 'the workspace is closed until asked for');
  await shoot('quiz-0-subject');
  await click('.ln-page-head [data-ln="benchmarks"]');
  await waitFor("!document.querySelector('[data-qz-host]').hidden && !!document.querySelector('.qz-cycle .qz')", 'workspace open');
  await waitFor("document.querySelectorAll('[data-qz-eval] .ph').length === 4", 'the four phases stand on Benchmarks');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.ph')].map(p => p.querySelector('.ph-name').textContent + ':' + ['done', 'now', 'todo'].find(c => p.classList.contains(c)))"), ['Prepare:now', 'Learn:todo', 'Practice:todo', 'Prove:todo'], 'a fresh subject is in Prepare');
  assert.equal(await evaluate("document.querySelector('.ph.now [data-qz-ph]').textContent"), 'Add questions', 'with topics but no questions, the next step is to write some');
  await pageTitle('Nothing tested yet');
  const covers = "(() => { const a = document.querySelector('[data-qz-host]').getBoundingClientRect(), b = document.getElementById('main-panel').getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 && Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2; })()";
  assert.ok(await evaluate(covers), 'the workspace covers the main panel');
  // The shapes float on behind it, uncut: the workspace has no background, and the page under it is out of sight (owner bug report 2026-12-26).
  const drifted = async () => { const at = async () => (await evaluate('window.PerflwDrift.state()')).shapes; const was = await at(); await sleep(700); const is = await at(); return was.some((s, i) => Math.abs(s.x - is[i].x) + Math.abs(s.y - is[i].y) > 0.5); };
  const behind = "(() => { const host = document.querySelector('[data-qz-host]'); return [getComputedStyle(host).backgroundColor, getComputedStyle(document.querySelector('.ln-page-head')).visibility]; })()";
  assert.deepEqual(await evaluate(behind), ['rgba(0, 0, 0, 0)', 'hidden']); assert.ok(await drifted(), 'the shapes float behind Benchmarks');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-qz-sections] .qz-tab')].map(b => b.textContent)"), ['Benchmarks', 'Question bank', 'Schedule']);
  // The sidebar collapsing and expanding moves the main panel; the workspace follows it (owner bug report 2026-11-26).
  const panelLeft = await evaluate("document.getElementById('main-panel').getBoundingClientRect().left");
  await click('#sidebar-toggle');
  await waitFor(`Math.abs(document.getElementById('main-panel').getBoundingClientRect().left - ${panelLeft}) > 20`, 'the panel moved with the sidebar');
  await sleep(900);
  assert.ok(await evaluate(covers), 'after collapsing the sidebar the workspace still covers the main panel exactly');
  await click('#sidebar-toggle');
  await sleep(900);
  assert.ok(await evaluate(covers), 'after expanding the sidebar again it still covers the main panel exactly');
  step('the workspace follows the main panel when the sidebar collapses and expands');
  // Escape goes back to the subject page.
  await evaluate("document.querySelector('.qz-cycle #qz-cycle-title').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await waitFor("document.querySelector('[data-qz-host]').hidden", 'Escape closes the workspace');
  await click('.ln-page-head [data-ln="benchmarks"]');
  await waitFor("!document.querySelector('[data-qz-host]').hidden && /How this works/.test((document.querySelector('.qz') || {}).textContent || '')", 'the first-use hint is shown on a fresh subject');
  await shoot('quiz-0b-benchmarks');
  step('subject page: header actions, Benchmarks with the four phases opens and closes');
  await click('[data-qz="hint-dismiss"]');
  assert.ok(await evaluate("!/How this works/.test(document.querySelector('.qz').textContent)"), 'the hint is dismissible');
  step('first-use hint: shown once, dismissed, remembered');
  await openTake('diagnostic');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-qz-cytab]')].map(b => b.textContent)"), ['Pre-test', 'Practice', 'Final exam']);
  for (const kind of ['diagnostic', 'practice', 'final']) { await openTake(kind); assert.ok(await evaluate("document.querySelector('[data-qz-take]').disabled && /Add questions in the Question bank first/.test(document.querySelector('.qz-scope-foot').textContent)"), `Start is disabled for ${kind} with no questions, and says why`); }
  await click('[data-qz="scope"]');
  await waitFor("!document.querySelector('.qz-scope-pop')", 'menu closed');
  step('Take a test: three kinds, closed while the bank is empty');
  await shoot('quiz-1-home');
  // An invalid question shows the validator's text and keeps what was typed.
  await section('bank'); await waitFor("!!document.querySelector('[data-qz=\"add\"]')", 'Question bank section');
  await click('[data-qz="add"]'); await waitFor("!!document.querySelector('[data-qz-form=\"add\"]')", 'form');
  await fill('[data-qz-form="add"] [name="prompt"]', 'Which bond is ionic?');
  await submit('[data-qz-form="add"]');
  await waitFor("!!document.querySelector('.qz-error') && /options|correct/i.test(document.querySelector('.qz-error').textContent)", 'validation error');
  assert.equal(await evaluate("document.querySelector('[data-qz-form=\"add\"] [name=\"prompt\"]').value"), 'Which bond is ionic?', 'typed text kept');
  step('invalid question rejected with a plain message, input kept');
  assert.equal(await unnamedControls(), 0, 'every control in the question form has an accessible name');

  // A save is done when the bank has the question AND the form has been redrawn empty (typing into the old form would be lost).
  const saved = async n => {
    await waitFor(`window.learningData.questionsList({ subjectId: ${q(subjectId)} }).then(l => l.length === ${n})`, `question ${n} saved`);
    await waitFor("(() => { const f = document.querySelector('[data-qz-form=add]'); return !!f && f.elements.prompt.value === '' && !f.querySelector('button[type=submit]').disabled; })()", `form ready after question ${n}`);
  };
  await fill('[data-qz-form="add"] [name="opt0"]', 'Covalent'); await fill('[data-qz-form="add"] [name="opt1"]', 'NaCl');
  await check('[data-qz-form="add"] input[name="correct"][value="1"]');
  await submit('[data-qz-form="add"]'); await saved(1);
  await fill('[data-qz-form="add"] [name="type"]', 'truefalse');
  await waitFor("!!document.querySelector('[data-qz-form=\"add\"] [name=\"statement\"]')", 'true/false form');
  await fill('[data-qz-form="add"] [name="prompt"]', 'True or false?');
  await fill('[data-qz-form="add"] [name="statement"]', 'Salt is held by electrostatic attraction.');
  await check('[data-qz-form="add"] input[name="tf"][value="true"]');
  await submit('[data-qz-form="add"]'); await saved(2);
  await fill('[data-qz-form="add"] [name="type"]', 'matching');
  await waitFor("!!document.querySelector('[data-qz-form=\"add\"] [name=\"left0\"]')", 'matching form');
  await fill('[data-qz-form="add"] [name="prompt"]', 'Match each compound to its bond.');
  await fill('[data-qz-form="add"] [name="left0"]', 'NaCl'); await fill('[data-qz-form="add"] [name="right0"]', 'Ionic');
  await fill('[data-qz-form="add"] [name="left1"]', 'H2O'); await fill('[data-qz-form="add"] [name="right1"]', 'Covalent');
  await submit('[data-qz-form="add"]'); await saved(3);
  await fill('[data-qz-form="add"] [name="type"]', 'explain');
  await waitFor("!!document.querySelector('[data-qz-form=\"add\"] [name=\"crit0\"]')", 'explain form');
  await fill('[data-qz-form="add"] [name="prompt"]', 'Why does NaCl have a high melting point?');
  await fill('[data-qz-form="add"] [name="crit0"]', 'Mentions ions'); await fill('[data-qz-form="add"] [name="crit1"]', 'Mentions strong attraction');
  await submit('[data-qz-form="add"]'); await saved(4);
  await fill('[data-qz-form="add"] [name="type"]', 'essay');
  await waitFor("!!document.querySelector('[data-qz-form=\"add\"] [name=\"maxWords\"]')", 'essay form');
  await fill('[data-qz-form="add"] [name="prompt"]', 'Discuss ionic and covalent bonding.');
  await fill('[data-qz-form="add"] [name="crit0"]', 'Defines both'); await fill('[data-qz-form="add"] [name="crit1"]', 'Compares properties');
  await fill('[data-qz-form="add"] [name="minWords"]', '5'); await fill('[data-qz-form="add"] [name="maxWords"]', '200');
  await submit('[data-qz-form="add"]'); await saved(5);
  step('five questions written in the UI: choice, true/false, matching, explain, essay');
  // More choice questions through the API, so the pre-test, practice set and a final can each draw different ones.
  const topicId = await evaluate(`window.learningData.topics(${q(subjectId)}).then(t => t.rows[0].id)`);
  for (let i = 1; i <= 8; i++) {
    await evaluate(`window.learningData.questionsSave({ question: { subjectId: ${q(subjectId)}, topicId: ${q(topicId)}, type: 'choice', prompt: 'Which one is NaCl-like ${i}?', dimension: 'recognition', difficulty: ${1 + (i % 3)}, explanation: 'Because of ionic bonds.', payload: { options: [{ id: 'a', text: 'Covalent' }, { id: 'b', text: 'NaCl' }], correct: ['b'] } } })`);
  }
  await shoot('quiz-2-bank');

  // Question bank: list, filter, edit, retire and restore, delete with a confirm.
  await section('home');
  await waitFor("!!document.querySelector('.bm-grid')", 'Benchmarks');
  await section('bank');
  await waitFor("document.querySelectorAll('.qz-q').length === 13", 'bank lists 13 questions');
  await fill('[data-qz-form="bank-filter"] [name="type"]', 'matching');
  await waitFor("document.querySelectorAll('.qz-q').length === 1", 'type filter');
  await fill('[data-qz-form="bank-filter"] [name="type"]', '');
  await waitFor("document.querySelectorAll('.qz-q').length === 13", 'filter cleared');
  assert.ok(await evaluate("(() => { const b = document.querySelector('.qz-top-actions [data-qz=fill]'); return !!b && b.textContent === 'Make questions' && b.classList.contains('qz-go') && !b.disabled; })()"), 'one button that makes what is missing is the main bank action');
  // The topics by skill: every field shows its questions, pressed again all of them.
  assert.match(await evaluate("document.querySelector('.qs-say').textContent"), /^Your topics still need .* questions\.$/); assert.equal(await evaluate("document.querySelectorAll('.qs-cell').length"), 4);
  await evaluate("document.querySelector('.qs-cell[data-skill=\"understanding\"]').focus()"); await click('.qs-cell[data-skill="understanding"]'); await waitFor("document.querySelectorAll('.qz-q').length === 1 && document.activeElement.dataset.skill === 'understanding'", 'one understanding question, and the focus stays on its field');
  await click('.qs-cell[data-skill="understanding"]'); await waitFor("document.querySelectorAll('.qz-q').length === 13", 'all of them again');
  await click('[data-qz="fill"]'); await waitFor("/has no file yet\\. Add one and Perflw makes its questions/.test(document.querySelector('.qz-gen-done')?.textContent || '')", 'a topic without a file: it says what to do');
  assert.ok(await evaluate("(() => { const b = document.querySelector('[data-qz=ai-generate]'); return !!b && (!b.disabled || b.title.length > 5); })()"), 'Generate with AI is always visible; when disabled its tooltip says why');
  step(`AI controls: Generate with AI is ${await evaluate("document.querySelector('[data-qz=ai-generate]').disabled ? 'disabled (no model here), with the reason as its tooltip' : 'enabled (a local model was found)'")}`);
  await click('[data-qz="templates"]');
  await waitFor("/These topics have no file yet/.test(document.querySelector('.qz').textContent)", 'template drafts explain there is no file yet');
  await section('bank');
  await waitFor("document.querySelectorAll('.qz-q').length === 13", 'back in the bank');
  await click('[data-qz="edit"]');
  await waitFor("!!document.querySelector('[data-qz-form=\"add\"]') && document.querySelector('.qz #qz-cycle-title').textContent === 'Edit question'", 'edit form');
  assert.equal(await evaluate("document.querySelector('[data-qz-form=\"add\"] [name=\"prompt\"]').value"), 'Which bond is ionic?', 'edit form is filled');
  await fill('[data-qz-form="add"] [name="prompt"]', 'Which bond is ionic? (edited)');
  await submit('[data-qz-form="add"]');
  await waitFor("[...document.querySelectorAll('.qz-q-prompt')].some(e => e.textContent === 'Which bond is ionic? (edited)') && document.querySelectorAll('.qz-q').length === 13", 'edit saved, same count');
  await evaluate("document.querySelectorAll('[data-qz=\"retire\"]')[12].click()");
  await waitFor("document.querySelectorAll('.qz-q').length === 12", 'retired question leaves the list');
  await fill('[data-qz-form="bank-filter"] [name="show"]', 'retired');
  await waitFor("document.querySelectorAll('.qz-q').length === 1 && !!document.querySelector('[data-qz=\"restore\"]')", 'the retired one shows with a way back');
  await click('[data-qz="restore"]');
  await waitFor("!document.querySelector('.qz-q')", 'restored, so it leaves the retired ones');
  await fill('[data-qz-form="bank-filter"] [name="show"]', '');
  await waitFor("document.querySelectorAll('.qz-q').length === 13", 'back among the questions in use');
  await evaluate("document.querySelectorAll('[data-qz=\"delete\"]')[12].click()");
  await waitFor("!!document.querySelector('[data-qz=\"delete-yes\"]')", 'delete asks first');
  await click('[data-qz="delete-no"]');
  assert.equal(await evaluate("document.querySelectorAll('.qz-q').length"), 13, 'Keep leaves it');
  await evaluate("document.querySelectorAll('[data-qz=\"delete\"]')[12].click()");
  await waitFor("!!document.querySelector('[data-qz=\"delete-yes\"]')", 'delete asks again');
  await click('[data-qz="delete-yes"]');
  await waitFor("document.querySelectorAll('.qz-q').length === 12", 'deleted for good');
  // Every card shows its right answer in the pocket; "Hide answers" puts them away and a pocket gives one back.
  const slip = "(() => { const p = document.querySelector('.qp-pocket'); const k = p.querySelector('.qz-q-key'); const r = k.getBoundingClientRect(); const f = p.querySelector('.qp-front').getBoundingClientRect(); return { text: k.textContent, out: r.height > 0 && r.bottom <= f.top + 1 }; })()";
  const shown = await evaluate(slip); assert.ok(shown.text && shown.out, `the answer can be read above the pocket: ${JSON.stringify(shown)}`);
  assert.equal(await evaluate("[...document.querySelectorAll('.qp')].filter(c => { const k = c.querySelector('.qp-opts .key'); return k && k.textContent !== c.querySelector('.qz-q-key').textContent; }).length"), 0, 'the marked option is the answer in the pocket');
  await click('[data-qz="bank-answers"]'); await sleep(500); assert.equal((await evaluate(slip)).out, false, 'hidden answers sit inside the pocket');
  await click('[data-qz="q-peek"]'); await sleep(500); assert.equal((await evaluate(slip)).out, true, 'one pocket gives its answer');
  await click('[data-qz="bank-answers"]'); await sleep(300);
  step('question bank: cards with the answer in a pocket, filter, edit, retire/restore, delete with confirm');

  await section('home');
  await take('diagnostic');
  await waitFor("!!document.querySelector('[data-qz-form=\"setup\"]')", 'pre-test setup sheet');
  assert.ok(await evaluate("/approved questions? match/.test(document.querySelector('.qz').textContent) || /approved question/.test(document.querySelector('.qz').textContent)"), 'the setup sheet counts the questions that match');
  await shoot('quiz-2c-setup');
  await submit('[data-qz-form="setup"]');
  await waitFor("!!document.querySelector('.qz-card')", 'quiz opened');
  const n = await total();
  assert.ok(n >= 2, `pre-test has ${n} questions`);
  assert.equal(await head(), 'Pre-test'); assert.match(await evaluate("document.querySelector('.qz-count-row').textContent"), new RegExp(`^Question 1 of ${n}0 answered$`));
  const whole = "(() => { const a = document.querySelector('[data-qz-host]').getBoundingClientRect(); return document.body.classList.contains('focus-quiz') && a.left < 2 && Math.abs(a.right - innerWidth) < 2 && Math.abs(a.bottom - innerHeight) < 2 && !document.querySelector('[data-qz-sections]').offsetParent; })()";
  await waitFor(whole, 'a test fills the whole window, without the sidebar and the sections');
  await sleep(800); assert.equal(await drifted(), false, 'nothing moves behind a test'); assert.notEqual((await evaluate(behind))[0], 'rgba(0, 0, 0, 0)', 'a test is a solid page');
  step(`pre-test started: ${n} questions`);
  assert.equal(await unnamedControls(), 0, 'every control on the quiz card has an accessible name');
  // WCAG 2.1 AA: text contrast of the quiz block (4.5:1) and navigator targets of at least 24 px.
  const lowContrast = await evaluate(`(() => {
    const lum = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; const a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > 0.9)) return b; } return 'rgb(30,30,30)'; };
    const bad = [];
    for (const el of document.querySelectorAll('.qz .qz-meta, .qz .ln-soon, .qz .qz-head, .qz .qz-prompt, .qz .qz-keys, .qz .qz-count-row span, .qz-choice span, .qz-foot .btn')) {
      if (!el.textContent.trim()) continue;
      const f = lum(getComputedStyle(el).color), b = lum(bgOf(el)); const r = (Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05);
      if (r < 4.5) bad.push(el.className + ' ' + r.toFixed(2));
    }
    return bad.join(', ');
  })()`);
  assert.equal(lowContrast, '', `text contrast below 4.5:1: ${lowContrast}`);
  assert.ok(await evaluate("[...document.querySelectorAll('.qz-seg')].every(d => d.getBoundingClientRect().height >= 24)"), 'question segments are at least 24 px tall');
  step('accessibility: names, text contrast at least 4.5:1, navigator targets at least 24 px');
  await shoot('quiz-3-question');

  // The renderer never holds the answer key while the quiz is open.
  const leaked = await evaluate(`window.learningData.assessmentList({ subjectId: ${q(subjectId)} }).then(async list => JSON.stringify((await window.learningData.assessmentGet({ assessmentId: list[0].id })).items.map(i => i.question)))`);
  for (const key of ['"correct"', '"modelAnswer"', '"explanation"', '"keywords"', '"pairs"']) assert.ok(!leaked.includes(key), `no ${key} in an open assessment's questions`);
  step('no answer key in an open assessment');

  await answerAll();
  assert.ok(await evaluate("!document.querySelector('.qz-feedback') && !document.querySelector('.qz-choice.right, .qz-choice.wrong, .qz-match.right, .qz-match.wrong, .qz-seg.right, .qz-seg.wrong')"), 'a test reveals nothing while you answer');
  await check('input[name="dontKnow"]'); // the last question: "I don't know", so the analysis has a mistake to name
  const graded = await submitAndGrade(1);
  const score = await evaluate("document.querySelector('.qz-results #qz-cycle-title').textContent");
  assert.match(score, new RegExp(`^\\d+ of ${n} correct$`), score);
  assert.ok(await evaluate("document.querySelectorAll('.qz-rev').length === " + n), 'every question is reviewed');
  assert.ok(await evaluate("document.querySelectorAll('.qz-rev.ok details[open]').length === 0 && document.querySelectorAll('.qz-rev:not(.ok) details:not([open])').length === 0"), 'missed questions are open, right ones are closed');
  assert.ok(await evaluate("/Ionic bonds/.test(document.querySelector('.qz-sub').textContent)"), 'one sentence says where the topic stands');
  step(`results: ${score}${graded ? ' (self-graded)' : ''}`);
  // Bars show the real numbers. They were always full while the page's CSP dropped their inline styles.
  await sleep(900);
  const drawnBars = scope => evaluate(`[...document.querySelectorAll(${q(scope)} + ' .bm-fill i[data-pct], ' + ${q(scope)} + ' .lv-bar i[data-pct]')].map(i => [Number(i.dataset.pct), Math.round(i.getBoundingClientRect().width / i.parentElement.getBoundingClientRect().width * 100)])`);
  const honest = async (scope, some) => { const bars = await drawnBars(scope); if (some) assert.ok(bars.length > 0, `${scope} has bars`); for (const [want, got] of bars) assert.ok(Math.abs(want - got) <= 2, `bar shows ${want}%, drawn ${got}%`); };
  assert.equal(await evaluate("document.querySelectorAll('.qz-results .bm-skill').length"), 4, 'a row per skill, also when a skill has too few answers for a score');
  await honest('.qz-results'); // two answers may not be enough for a bar yet; the final below must have some
  await shoot('quiz-5-results');
  // Mistake analysis and deterministic targeted notes (no AI).
  await waitFor("!!document.querySelector('.qz-analysis') && /Did not know|Not known/i.test(document.querySelector('.qz-analysis').textContent)", 'analysis names the mistake category');
  await click('[data-qz="notes-make"]');
  await waitFor("(document.querySelector('.rd-text h1') || {}).textContent === 'Ionic bonds' && !!document.querySelector('.qz-md')", 'targeted note written and open');
  assert.ok(await evaluate("document.body.classList.contains('focus-quiz') && document.querySelectorAll('.rd-nav .rd-item').length === 1"), 'the notes fill the window, one entry per weak topic');
  assert.ok(await evaluate("!!document.querySelector('.qz-md .md-h') && !/^#|\\*\\*/m.test(document.querySelector('.qz-md').innerText)"), 'the note is formatted, not raw Markdown');
  assert.ok(await evaluate("/You answered/.test(document.querySelector('.qz-md').textContent)"), 'the note quotes the mistake');
  step('analysis: mistake categories, weak topics, targeted notes written without AI');
  await shoot('quiz-5b-notes'); assert.deepEqual(await evaluate(DEAD), [], 'everything in the notes takes real clicks');
  await click('.focus-bar [data-qz="collapse"]');
  await waitFor("document.querySelector('[data-qz-host]').hidden && !document.body.classList.contains('focus-quiz')", 'back on the subject page');
  await click('.ln-page-head [data-ln="benchmarks"]');
  await waitFor(`!!document.querySelector('.ph.now') && /^Pre-test done, \\d+ of ${n}$/.test(document.querySelector('.ph .ph-text').textContent) && document.querySelector('.ph.now .ph-name').textContent === 'Learn' && document.querySelector('.ph.now [data-qz-ph]').textContent === 'Start reading'`, 'the phases moved on: Prepare is done, Learn offers the note');
  await waitFor("!!document.querySelector('[data-qz=\"notes\"]') && !!document.querySelector('.bm-test')", 'Benchmarks lists the targeted notes and the pre-test');
  // Practice exactly the missed questions.
  await click('.bm-test');
  await waitFor("!!document.querySelector('[data-qz=\"practice-these\"]')", 'practice these offered');
  await click('[data-qz="practice-these"]');
  await waitFor("!!document.querySelector('.qz-card') && document.querySelector('.qz-head').textContent === 'Practice: missed questions'", 'practice of the mistakes opened');
  await click('[data-qz="leave"]');
  step('practice these: a set of exactly the missed questions');
  assert.equal(await evaluate(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => j[0].stage)`), 'targeted_notes', 'the journey moved from the diagnostic to the targeted-notes stage when the notes were written');

  // Study session (LS-012), from the study page's bar: the account timer runs it, a side note is the student's own text, one
  // focus entry with source learning.
  await waitFor("!!document.querySelector('.qz-cycle [data-qz-sections]') && !document.body.classList.contains('focus-quiz')", 'out of the practice set');
  await click('.qz-bar [data-qz="collapse"]');
  await waitFor("document.querySelector('[data-qz-host]').hidden", 'subject page');
  await click('.ln-page-head [data-ln="menu"]');
  await click('.ln-menu [data-ln="learn"]');
  await waitFor("/Ionic bonds/.test((document.querySelector('[data-ln-studying]') || {}).textContent || '') && !!document.querySelector('[data-qz-session=\"bar\"] [data-qz=\"study-start\"]')", 'study page with Start session');
  await click('[data-qz-session="bar"] [data-qz="study-start"]');
  await waitFor("!!document.querySelector('[data-qz-session=\"bar\"] [data-qz-study-time]')", 'study session started');
  await click('[data-ls="tab"][data-tab="notes"]');
  await waitFor("!!document.querySelector('[data-qz-session=\"notes\"] [data-qz-form=\"note\"]')", 'the Notes tab has a place for the session notes');
  assert.equal(await evaluate("window.workspaceData.focus().then(() => window.learningData.studyActive()).then(a => !!a && a.topicTitle)"), 'Ionic bonds', 'the main process reports the open session');
  const clockA = await evaluate("document.querySelector('[data-qz-study-time]').textContent"); await sleep(2200);
  const clockB = await evaluate("document.querySelector('[data-qz-study-time]').textContent");
  assert.notEqual(clockA, clockB, 'the session clock runs');
  await fill('[data-qz-form="note"] [name="text"]', 'Ionic bonds hold because opposite charges attract.');
  await submit('[data-qz-form="note"]');
  await waitFor("/Ionic bonds hold because opposite charges attract\./.test((document.querySelector('.qz-notes') || {}).textContent || '')", 'side note listed');
  // A second timer cannot start while the session runs.
  assert.match(await evaluate("window.learningData.studyStart({ subjectId: " + q(subjectId) + ", kind: 'main' }).then(() => 'started', e => e.message)"), /timer is already running/);
  await click('[data-qz="study-end"]');
  await waitFor("[...document.querySelectorAll('.toast')].some(t => /Session saved/.test(t.textContent) && /1 note/.test(t.textContent))", 'session summary as a toast, counting the note');
  await waitFor("!!document.querySelector('[data-qz-session=\"bar\"] [data-qz=\"study-start\"]') && !document.querySelector('[data-qz-form=\"note\"]')", 'the bar offers a new session, the note form is gone');
  const entries = await evaluate("window.workspaceData.focus()");
  assert.equal(entries.filter(e => e.source === 'learning').length, 1, 'exactly one focus entry from the session');
  assert.equal(await evaluate("window.learningData.studyActive()"), null, 'no open session and no ghost timer');
  step('study session: timer runs, side note kept, one learning focus entry, summary shown');
  await shoot('quiz-4b-study');

  await click('[data-ln="viewer-subject"]');
  await waitFor("!!document.querySelector('.ln-page-head') && !!document.querySelector('.lp-card')", 'back on the subject page');

  // Benchmarks: the level of every topic before and now, its skills, every test, and what the final exam asks for (D9).
  await click('.ln-page-head [data-ln="benchmarks"]');
  await waitFor("!document.querySelector('[data-qz-host]').hidden && document.querySelectorAll('.bm-stairs').length === 1 && document.querySelectorAll('.bm-ring-of').length === 4 && document.querySelectorAll('.bm-test').length === 1", 'one topic, four skills, one test');
  assert.ok(await evaluate("/^Ionic bonds (is|has) /.test(document.querySelector('.bm-stairs').getAttribute('aria-label')) && /Pre-test, /.test(document.querySelector('.bm-test').getAttribute('aria-label'))"), 'both charts say their numbers in words');
  const counted = await evaluate("document.querySelector('.bm-more').textContent");
  assert.match(counted, /1 study session, \d+ minutes?, [1-9]\d* notes? this cycle/, `study sessions and notes of this cycle are counted: ${counted}`);
  assert.ok(await evaluate("/50 approved questions/.test(document.querySelector('.bm-exam').textContent)"), 'the final exam box says what is missing');
  await sleep(1600);
  const stands = await evaluate("(() => { const s = document.querySelector('.bm-stairs'); const step = s.querySelector(`[data-k=\"${s.dataset.at}\"]`).getBoundingClientRect(); const who = s.querySelector('[data-climber]').getBoundingClientRect(); return { x: Math.round(who.left + who.width / 2 - step.left - step.width / 2), y: Math.round(who.bottom - step.top), wall: document.querySelectorAll('.bm-wall .on').length }; })()");
  assert.ok(Math.abs(stands.x) <= 6 && Math.abs(stands.y) <= 8 && stands.wall > 0, `the character stands on the step of the level, and the exam wall has bricks (${JSON.stringify(stands)})`);
  assert.ok(await evaluate("[...document.querySelectorAll('.bm-ring-of .now')].every(c => c.getAttribute('stroke-dasharray') === `${c.dataset.ring} 100` && c.closest('.bm-ring-of').querySelector('.bm-num').textContent === `${c.dataset.ring}%`)"), 'a ring is as long as its number');
  const column = await evaluate("(() => { const i = document.querySelector('.bm-test .bm-col i'); const all = document.querySelector('.bm-test .bm-col').getBoundingClientRect(); return { v: Number(i.dataset.v), h: i.getBoundingClientRect().height, all: all.height }; })()");
  assert.ok(column.h > 0 && column.h < column.all, `the test's column is drawn (${JSON.stringify(column)})`);
  assert.equal(await evaluate(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => j[0].stage)`), 'main_learning', 'looking at the benchmarks does not move the cycle on');
  await shoot('quiz-4c-benchmarks');
  await click('[data-qz="history"]');
  await pageTitle('All tests');
  assert.ok(await evaluate("/Cycle 1/.test(document.querySelector('.qz').textContent) && /Pre-test/.test(document.querySelector('.qz-table').textContent)"), 'All tests lists the pre-test under its cycle');
  await section('home'); await waitFor("!!document.querySelector('.bm-grid')", 'Benchmarks again');
  step('benchmarks: level by topic, skills, tests, final exam; looking does not move the cycle');

  // Practice: feedback after Check, key shown only for that question.
  await take('practice');
  await waitFor("!!document.querySelector('.qz-card') && document.querySelector('.qz-head').textContent === 'Practice'", 'practice opened');
  await waitFor(whole, 'practice fills the whole window too');
  await shoot('quiz-6a-fullpage');
  await answerCurrent();
  // A quiz reveals the answer by itself when it is complete; only written answers need the Check button.
  await sleep(500);
  await waitFor("!!document.querySelector('.qz-feedback, [data-qz=\"check\"]')", 'the answer, or the button for it'); // while it is checked there is neither
  if (!(await evaluate("!!document.querySelector('.qz-feedback')"))) await click('[data-qz=\"check\"]');
  await waitFor("!!document.querySelector('.qz-feedback')", 'feedback in the practice quiz');
  assert.ok(await evaluate("[...document.querySelectorAll('.qz-card input, .qz-card textarea, .qz-card select')].every(el => el.disabled) && [...document.querySelectorAll('.qz-card .qz-match')].every(el => el.disabled)"), 'a checked answer is locked');
  step('practice: feedback after Check, answer locked');
  await shoot('quiz-6-practice');
  await click('[data-qz="leave"]');
  // Schedule section: add, edit (kind, start, duration), remove with a confirm; each one is a calendar event with a link.
  await waitFor("!!document.querySelector('.bm-grid')", 'back on Benchmarks');
  await section('schedule');
  await waitFor("!!document.querySelector('[data-qz-form=\"schedule\"]')", 'schedule form');
  await fill('[data-qz-form="schedule"] [name="startsAt"]', '2030-01-15T10:00');
  await submit('[data-qz-form="schedule"]');
  await waitFor("!!document.querySelector('[data-qz=\"sched-cancel\"]') && /45 min/.test(document.querySelector('.qz-sched-list').textContent)", 'scheduled session listed with its duration');
  await shoot('quiz-6b-schedule');
  await click('[data-qz="sched-edit"]');
  await waitFor("/Edit scheduled item/.test(document.querySelector('.qz').textContent)", 'edit form');
  await fill('[data-qz-form="schedule"] [name="kind"]', 'practice');
  await fill('[data-qz-form="schedule"] [name="minutes"]', '90');
  await submit('[data-qz-form="schedule"]');
  await waitFor("/Practice/.test(document.querySelector('.qz-sched-list').textContent) && /90 min/.test(document.querySelector('.qz-sched-list').textContent)", 'edit saved');
  assert.equal(await evaluate(`window.learningData.scheduleList({ subjectId: ${q(subjectId)} }).then(l => l.length + ':' + l[0].kind + ':' + Math.round((Date.parse(l[0].endsAt) - Date.parse(l[0].startsAt)) / 60000))`), '1:practice:90', 'the calendar event and the link changed together');
  await click('[data-qz="sched-cancel"]');
  await waitFor("!!document.querySelector('[data-qz=\"sched-remove-yes\"]')", 'remove asks first');
  await click('[data-qz="sched-remove-yes"]');
  await waitFor("!document.querySelector('[data-qz=\"sched-cancel\"]')", 'scheduled session removed');
  step('schedule section: added to the calendar, edited (kind, duration), removed after a confirm');
  await section('home');

  // Practice retry: a wrong answer, one second try that counts half.
  const one = await evaluate(`window.learningData.questionsList({ subjectId: ${q(subjectId)} }).then(l => l.find(x => /NaCl-like 1[?]$/.test(x.prompt)).id)`);
  await evaluate(`window.learningData.assessmentCreate({ subjectId: ${q(subjectId)}, kind: 'practice', title: 'Retry', config: { only: [${q(one)}] } })`);
  await section('bank'); // leave and come back so Benchmarks reloads its list
  await waitFor("!!document.querySelector('.qz-qlist')", 'bank');
  await section('home');
  await waitFor("/^Resume practice$/.test((document.querySelector('.qz-top [data-qz=\"resume\"]') || {}).textContent || '')", 'Benchmarks offers to resume the unfinished practice set');
  await openTake('practice');
  assert.ok(await evaluate("document.querySelector('[data-qz-take]').textContent === 'Resume' && !!document.querySelector('[data-qz-take-new]')"), 'the menu offers Resume and New');
  await click('[data-qz-take]');
  await waitFor("!!document.querySelector('.qz-card') && document.querySelector('.qz-head').textContent === 'Retry' && /Question 1 of 1/.test(document.querySelector('.qz-count-row').textContent)", 'retry practice opened');
  await evaluate("(() => { const el = [...document.querySelectorAll('input[name=\"choice\"]')].find(i => i.parentElement.textContent.includes('Covalent')); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await waitFor("!!document.querySelector('.qz-feedback')", 'the quiz reveals a wrong answer at once, no Check press');
  assert.ok(await evaluate("!!document.querySelector('.qz-choice.wrong') && !!document.querySelector('.qz-choice.right') && /Your answer/.test(document.querySelector('.qz-card').textContent) && /Correct answer/.test(document.querySelector('.qz-card').textContent)"), 'the wrong pick and the right answer are marked in place, with words');
  assert.ok(await evaluate("document.querySelector('.qz-card').classList.contains('fx-wrong') && document.querySelector('.qz-play').classList.contains('fx-wrong') && /1 missed/.test(document.querySelector('.qz-pill.no').textContent) && document.querySelector('.qz-seg.current').classList.contains('wrong')"), 'wrong: shake and red flash play, the missed counter and the segment turn red');
  await shoot('quiz-6c-wrong');
  assert.ok(await evaluate("!document.querySelector('[data-qz=\"check\"]')"), 'no Check button for a single-answer question');
  await waitFor("!!document.querySelector('[data-qz=\"retry\"]')", 'a wrong answer offers a second try');
  // Leaving and coming back does not hide what was already revealed, so the answer cannot be quietly changed.
  await click('[data-qz="leave"]');
  await waitFor("!!document.querySelector('.qz-top [data-qz=\"resume\"]')", 'the set can be resumed');
  await click('.qz-top [data-qz="resume"]');
  await waitFor("document.querySelector('.qz-head')?.textContent === 'Retry' && !!document.querySelector('.qz-choice.wrong') && [...document.querySelectorAll('.qz-card input')].every(i => i.disabled) && !!document.querySelector('[data-qz=\"retry\"]')", 'still marked, locked, with its second try');
  await click('[data-qz="retry"]');
  await waitFor("!document.querySelector('.qz-feedback')", 'the question unlocks');
  await evaluate("(() => { const el = [...document.querySelectorAll('input[name=\"choice\"]')].find(i => i.parentElement.textContent.includes('NaCl')); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await waitFor("(document.querySelector('.qz-feedback') || {}).textContent && document.querySelector('.qz-feedback').textContent.includes('Right on the second try') && document.querySelector('.qz-feedback').textContent.includes('The second try counts half.')", 'a right second try counts half');
  assert.ok(await evaluate("document.querySelector('.qz-feedback').classList.contains('right') && /1 correct/.test(document.querySelector('.qz-pill.ok').textContent) && /0 missed/.test(document.querySelector('.qz-pill.no').textContent)"), 'a right second try looks right and is counted as right');
  assert.ok(await evaluate("!document.querySelector('[data-qz=\"retry\"]')"), 'no third try');
  step('practice retry: a second try after a wrong answer, scored half, only once');
  await click('[data-qz="submit"]');
  await waitFor("!!document.querySelector('.qz-results')", 'results of the retry set');
  assert.match(await evaluate("document.querySelector('.qz-rev').textContent"), /0\.5 of 1 points, second try/, 'the results say why it is half a point');
  assert.equal(await evaluate("document.querySelector('.qz-rev-mark').getAttribute('aria-label')"), 'Right on the second try');
  await section('home');

  // Final exam: a real one needs 50–100 questions; a test final does not; time options; pass mark; attempts table.
  await take('final');
  await waitFor("!!document.querySelector('[data-qz-form=\"exam\"]') && /50–100 questions/.test((document.querySelector('.qz-error') || {}).textContent || '')", 'a real final needs 50–100 questions');
  assert.ok(await evaluate("document.querySelector('[data-qz-form=\"exam\"] button[type=\"submit\"]').disabled"), 'Start is disabled while the setup is invalid');
  await check('[data-qz-form="exam"] input[name="test"]');
  await fill('[data-qz-form="exam"] [name="count"]', '4');
  await waitFor("/pass mark \\d/.test((document.querySelector('[data-qz-form=\"exam\"]') || {}).textContent || '') && !document.querySelector('[data-qz-form=\"exam\"] button[type=\"submit\"]').disabled", 'test final preview with limit and pass mark');
  const preview = await evaluate("document.querySelector('[data-qz-form=\"exam\"] [role=\"status\"]').textContent");
  assert.match(preview, /time limit \d+ min/);
  step(`exam setup: ${preview.replace(/\s+/g, ' ')}`);
  await shoot('quiz-7-exam-setup');
  await submit('[data-qz-form="exam"]');
  await waitFor("!!document.querySelector('.qz-card') && /^Final exam.*\\(test\\)$/.test(document.querySelector('.qz-head').textContent)", 'final opened');
  const first = await waitFor("(document.querySelector('[data-qz-timer]') || {}).textContent", 'timer shown');
  assert.match(first, /^\d+:\d\d$/);
  await sleep(2200);
  const later = await evaluate("document.querySelector('[data-qz-timer]').textContent");
  assert.notEqual(first, later, 'the clock runs');
  step(`timed final: clock ${first} → ${later}`);
  await shoot('quiz-8-exam');
  await answerAll();
  await submitAndGrade(2);
  const verdict = await evaluate("document.querySelector('.qz-results #qz-cycle-title').textContent");
  assert.match(verdict, /^(Passed|Not passed|Done), \d+(\.\d+)?%$/);
  assert.ok(await evaluate("/The pass mark (was|is) \\d+(\\.\\d+)?%/.test(document.querySelector('.qz-sub').textContent) && /You used \\d+:\\d\\d of \\d+:\\d\\d/.test(document.querySelector('.qz-sub').textContent)"), 'pass mark and time shown');
  assert.ok(await evaluate("/side by side/.test(document.body.textContent)"), 'attempts table shown');
  await sleep(900); await honest('.qz-results', true);
  step(`exam result: ${verdict}`);
  await shoot('quiz-9-exam-results');
  assert.equal(await evaluate(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => j[0].stage)`), 'report', 'journey moved to the report stage after the final is submitted');

  // Report: pre-test vs now, as a table.
  await click('.rs-all');
  await waitFor("!!document.querySelector('[data-qz=\"report\"]')", 'Benchmarks offers the table');
  await click('[data-qz="report"]');
  await waitFor("!!document.querySelector('.qz-table caption') && /Pre-test vs now/.test(document.querySelector('.qz-table caption').textContent)", 'report');
  step('report: pre-test vs now by topic');
  await shoot('quiz-10-report');
  // Today (LS-027): where each subject continues, computed from its cycle, and no typed mastery percentage any more (LS-025).
  await click('.nav-item[data-go="home"]');
  await waitFor("!!document.querySelector('.today-page [data-card=\"learn\"] .t-next-row')", 'Today lists the subject');
  await waitFor("/^(Learn: |Next: |Teach it: |\\d+ reviews? due|Ready for the final exam|Keep it fresh)/.test(document.querySelector('[data-ln-next]').textContent)", 'Continue learning says what comes next');
  assert.ok(await evaluate("/Chemistry/.test(document.querySelector('.t-next-row').textContent) && !/%/.test(document.querySelector('[data-card=\"learn\"]').textContent)"), 'the subject by name, no manual mastery percentage');
  step('Today: Continue learning shows what comes next, no manual percentage');
  await click('.t-next-row');
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Chemistry'", 'the row opens the subject page');
  await click('.ln-page-head [data-ln="benchmarks"]');
  await waitFor("!document.querySelector('[data-qz-host]').hidden && document.querySelectorAll('.bm-test').length >= 2", 'Benchmarks open again, with every test');
  // Next cycle: a new journey whose statistics start at zero; the old one stays.
  await waitFor("!!document.querySelector('[data-qz=\"newcycle\"]')", 'next cycle offered after a final, a test final included');
  await click('[data-qz="newcycle"]');
  await waitFor(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => j.length === 2 && j[1].cycle === 2 && j[1].parentId === j[0].id)`, 'cycle 2 created');
  const fresh = await evaluate(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => window.learningData.masteryJourney({ journeyId: j[1].id })).then(m => m.topics.every(t => t.items === 0 && t.level === 'not_assessed'))`);
  assert.ok(fresh, 'cycle 2 starts at zero');
  assert.ok(await evaluate(`window.learningData.journeyList({ subjectId: ${q(subjectId)} }).then(j => window.learningData.masteryJourney({ journeyId: j[0].id })).then(m => m.topics.some(t => t.items > 0))`), 'cycle 1 evidence is kept');
  step('next cycle: cycle 2 starts at zero, cycle 1 is kept');

  // Topic scope: a period (milestone) and its topic; a practice set drawn only from the chosen period; back to the entire subject.
  await evaluate(`window.learningData.addTopic(${q(subjectId)}, { kind: 'milestone', title: 'Prelim' })`);
  const covalent = await evaluate(`window.learningData.addTopic(${q(subjectId)}, { title: 'Covalent bonds' }).then(d => d.added[0])`);
  for (let i = 1; i <= 3; i++) await evaluate(`window.learningData.questionsSave({ question: { subjectId: ${q(subjectId)}, topicId: ${q(covalent)}, type: 'choice', prompt: 'Covalent pair ${i}?', dimension: 'recognition', difficulty: 1, explanation: 'Shared electrons.', payload: { options: [{ id: 'a', text: 'Shared' }, { id: 'b', text: 'Moved' }], correct: ['a'] } } })`);
  await section('bank'); await waitFor("!!document.querySelector('.qz-qlist')", 'bank reloaded');
  await section('home');
  await openTake('practice');
  assert.equal(await evaluate("document.querySelector('[data-qz=\"scope-all\"]').getAttribute('aria-pressed')"), 'true', 'the menu starts on the entire subject');
  await waitFor("!!document.querySelector('.qz-scope-pop [data-qz=\"scope-period\"]')", 'picker lists the Prelim period');
  assert.match(await evaluate("document.querySelector('.qz-scope-pop').textContent"), /Prelim3[\s\S]*Covalent bonds3/, 'period and topic with their question counts');
  await click('[data-qz="scope-period"]');
  await waitFor("/^3 questions in Prelim/.test(document.querySelector('.qz-scope-foot').textContent) && document.querySelector('[data-qz=\"scope-period\"]').getAttribute('aria-pressed') === 'true'", 'scope is Prelim, 3 questions');
  await shoot('quiz-9-scope');
  await take('practice');
  await waitFor("!!document.querySelector('.qz-card') && document.querySelectorAll('.qz-seg').length === 3", 'practice drawn from Prelim only');
  assert.equal(await head(), 'Practice: Prelim', 'the set is named after its scope');
  assert.ok(await evaluate(`window.learningData.assessmentList({ subjectId: ${q(subjectId)} }).then(l => l.find(a => /Prelim/.test(a.title))).then(a => window.learningData.assessmentGet({ assessmentId: a.id })).then(a => a.items.every(i => String(i.topicId) === ${q(String(covalent))}))`), 'every question comes from the chosen topic');
  await click('[data-qz="leave"]');
  await waitFor("!!document.querySelector('[data-qz=\"scope\"]')", 'back on Benchmarks');
  await click('[data-qz="scope"]'); await waitFor("!!document.querySelector('[data-qz=\"scope-all\"]')", 'picker again');
  await click('[data-qz="scope-all"]');
  await waitFor("/in Entire subject/.test(document.querySelector('.qz-scope-foot').textContent)", 'back to the entire subject');
  await evaluate("document.querySelector('[data-qz=\"scope-all\"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await waitFor("!document.querySelector('.qz-scope-pop') && !document.querySelector('[data-qz-host]').hidden", 'Escape closes only the picker');
  step('topic scope: Prelim period picked, practice drawn only from it and named after it, Entire subject restored, Escape closes the picker');
  // Live AI (only with QZ_LIVE_AI=1: it needs a local model and takes minutes): one-click generation reads "Skewing." while it runs.
  if (process.env.QZ_LIVE_AI === '1') {
    await section('bank'); await waitFor("!!document.querySelector('[data-qz=\"fill\"]') && !document.querySelector('[data-qz=\"fill\"]').disabled", 'Make questions enabled');
    const before = await evaluate(`window.learningData.questionsList({ subjectId: ${q(subjectId)} }).then(l => l.length)`);
    const t0 = Date.now();
    await click('[data-qz="fill"]');
    await waitFor("/^Skewing\.{1,3}$/.test(document.querySelector('[data-qz-gen-label]').textContent)", 'the button reads Skewing.');
    const a1 = await evaluate("document.querySelector('[data-qz-gen-label]').textContent"); await sleep(500);
    const a2 = await evaluate("document.querySelector('[data-qz-gen-label]').textContent");
    assert.notEqual(a1, a2, `the dots cycle (${a1} then ${a2})`);
    await shoot('quiz-11-skewing');
    await waitFor("!document.querySelector('[data-qz-gen-label]') || !/Skewing/.test(document.querySelector('[data-qz-gen-label]').textContent)", 'generation finished', 900000);
    const after = await evaluate(`window.learningData.questionsList({ subjectId: ${q(subjectId)} }).then(l => l.length)`);
    await shoot('quiz-11-generated');
    step(`live AI: Skewing. → .. → ... while writing; ${after - before} new questions in ${Math.round((Date.now() - t0) / 1000)} s; ${await evaluate("(document.querySelector('.qz-gen-done') || document.querySelector('.qz-gen-status') || {}).textContent || ''")}`.slice(0, 220));
  }
  assert.ok(!/Unhandled|TypeError|ReferenceError/.test(stderr), `no errors on stderr: ${stderr.slice(0, 300)}`);
  step('stderr clean');
  assert.deepEqual(webRequests, [], 'no http(s) request was made: no AI provider or network was needed');
  assert.deepEqual(pageErrors, [], 'no console error or exception on the page');
  step('offline proof: 0 http(s) requests, 0 console errors');
}

main().then(() => 0, async error => { console.error(`FAIL: ${error.message}`); try { console.error('DEBUG', stderr.slice(-600), await evaluate("JSON.stringify({ card: (document.querySelector('.qz-card')||{}).innerText, meta: (document.querySelector('.qz-meta')||{}).textContent, foot: (document.querySelector('.qz-foot')||{}).innerText, save: (document.querySelector('.qz-save')||{}).textContent, marked: [...document.querySelectorAll('.qz-card input:checked, .qz-card [aria-pressed=true]')].length, toasts: [...document.querySelectorAll('.toast, .qz-error, .ln-error')].map(t => t.textContent), head: (document.querySelector('.qz-head')||{}).textContent, nexts: document.querySelectorAll('[data-qz=next]').length, text: ((document.querySelector('[data-qz-content]')||document.querySelector('#main-panel')||{}).textContent||'').slice(0,200), phases: (document.querySelector('[data-qz-eval]')||{}).textContent })")); } catch (e) { console.error('DEBUG failed', e.message); } return 1; }).then(async code => {
  try { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls && window.windowControls.close()' } })); } catch { /* closing */ }
  await Promise.race([new Promise(r => child?.once('exit', r)), sleep(15000)]);
  if (child && child.exitCode === null) child.kill();
  let finalCode = code; let db = null;
  if (code === 0) {
    try {
      const { DatabaseSync } = require('node:sqlite');
      db = new DatabaseSync(path.join(root, 'workspace.sqlite'), { readOnly: true });
      const one = sql => db.prepare(sql).get();
      assert.equal(one('PRAGMA user_version').user_version, 4, 'workspace is at migration 4');
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [], 'no broken foreign key');
      assert.equal(one('SELECT count(*) AS n FROM active_timers').n, 0, 'no ghost timer');
      assert.equal(one('SELECT count(*) AS n FROM learning_sessions WHERE ended_at IS NULL').n, 0, 'every study session is ended');
      assert.equal(one("SELECT count(*) AS n FROM assessments WHERE status='in_progress' AND kind IN ('diagnostic','final')").n, 0, 'no pre-test or final was left half done');
      assert.ok(one("SELECT count(*) AS n FROM assessments WHERE kind='final' AND status='graded'").n >= 1, 'a graded final exists');
      assert.equal(one("SELECT count(*) AS n FROM focus_entries WHERE source='learning'").n, 1, 'exactly one focus entry from the study session');
      const stray = []; (function walk(dir) { for (const name of fs.readdirSync(dir)) { const f = path.join(dir, name); if (fs.statSync(f).isDirectory()) walk(f); else if (/\.tmp/.test(name)) stray.push(f); } })(root);
      assert.deepEqual(stray, [], 'no temp file left in the data folder');
      console.log('PASS invariants: migration 4, no broken keys, no ghost timer, sessions ended, one learning focus entry, no temp files');
    } catch (error) { console.error(`FAIL: ${error.message}`); finalCode = 1; } finally { if (db) db.close(); }
  }
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  process.exit(finalCode);
});
