'use strict';
/* Electron check of the companion (ADR-033) with a real mouse and real keys: Rondo can be dragged anywhere and stays there, a click opens a
   small bubble beside it that a press on the page closes, a question takes along the open page and the selected text, "add … to today" needs no AI, and it steps aside for the Chat
   page, a lesson and the sign-in. The model is test/fake-ollama.js, so the check needs no Ollama. Throwaway data folder, never the real one.
   Usage: node test/companion-smoke.js   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots) */
const assert = require('node:assert/strict'); const { spawn } = require('node:child_process');
const fs = require('node:fs'); const net = require('node:net'); const os = require('node:os'); const path = require('node:path');
const fakeOllama = require('./fake-ollama'); const { DEAD } = require('./page-faults');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-companion-')); const file = path.join(root, 'Genetics notes.md');
fs.writeFileSync(file, '# Alleles\nAn allele is one version of a gene. A dominant allele shows with a single copy. A recessive allele shows only when a person has two copies of it.\n# Punnett squares\nA Punnett square shows every pair of alleles a child can get from two parents. Only one of the four is bb, so the chance is 25%.\n');
const shots = process.env.PERFLW_SCREENSHOT_DIR; const sleep = ms => new Promise(resolve => setTimeout(resolve, ms)); const step = label => console.log(`PASS ${label}`);
let child; let socket; let model; let nextId = 0; let said = ''; const pending = new Map(); const pageErrors = [];
const cdp = (method, params) => new Promise((resolve, reject) => { const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
async function evaluate(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\nIn: ${expression.slice(0, 200)}`); return r.result.value; }
async function waitFor(expression, label, ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { try { if (await evaluate(expression)) return; } catch { /* not yet */ } await sleep(50); } throw new Error(`Timed out: ${label}. On screen: ${await evaluate("document.body.innerText.slice(0, 300)")}`); }
const q = JSON.stringify; const click = selector => evaluate(`(() => { const el = document.querySelector(${q(selector)}); if (!el) throw new Error('Missing ' + ${q(selector)}); el.click(); })()`);
const fill = (selector, value) => evaluate(`(() => { const el = document.querySelector(${q(selector)}); el.value = ${q(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const submit = selector => evaluate(`document.querySelector(${q(selector)}).requestSubmit()`); const text = selector => evaluate(`(document.querySelector(${q(selector)}) || {}).innerText || ''`); const count = selector => evaluate(`document.querySelectorAll(${q(selector)}).length`);
const state = () => evaluate('PerflwCompanion.state()'); const go = async page => { await click(`.nav-item[data-go="${page}"]`); await sleep(500); };
async function key(name, { ctrl = false, shift = false } = {}) {
  const code = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[name] || name.toUpperCase().charCodeAt(0); const p = { key: name, code: name.length === 1 ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: code, modifiers: (ctrl ? 2 : 0) + (shift ? 8 : 0) };
  await cdp('Input.dispatchKeyEvent', { type: name === 'Enter' ? 'keyDown' : 'rawKeyDown', ...p, ...(name === 'Enter' ? { text: '\r' } : {}) }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await sleep(60);
}
const mouse = (type, x, y) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const middle = async () => { const { at } = await state(); return { x: at.x + 26, y: at.y + 26 }; };
/* While a page changes, the browser shows a picture of it and nothing can be pressed. */
const still = () => waitFor("!document.getAnimations().some(a => a.id.startsWith('move-') || a.effect.pseudoElement?.startsWith('::view-transition'))", 'the page has changed');
async function press() { await still(); const p = await middle(); await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(350); }
/* Holds still before it lets go, so that Rondo does not roll on. */
async function drag(x, y) {
  await still();
  const p = await middle(); await mouse('mousePressed', p.x, p.y); for (let i = 1; i <= 12; i += 1) { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + (x - p.x) * i / 12, y: p.y + (y - p.y) * i / 12, button: 'left', buttons: 1 }); await sleep(16); }
  await sleep(120); await mouse('mouseReleased', x, y); await sleep(550); return (await state()).at;
}
const say = async words => { await cdp('Input.insertText', { text: words }); await key('Enter'); };
const answered = () => waitFor("!PerflwCompanion.state().busy && /dominant allele needs only one copy/.test((document.querySelector('.co-panel .chat-messages') || {}).innerText || '')", 'the answer');
/* Sends something and waits until its answer is there. */
async function turn(send) { const before = model.asked.length; await send(); for (let i = 0; i < 200 && model.asked.length === before; i += 1) await sleep(50); assert.ok(model.asked.length > before, 'nothing was asked'); await waitFor('!PerflwCompanion.state().busy', 'the end of the answer'); }
const lastAsked = () => model.asked.at(-1).said; let n = 0;
async function shot(name) { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await sleep(350); fs.writeFileSync(path.join(shots, `${++n}-${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
const size = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }).then(() => sleep(300));
/* The panel is whole in the window and leaves Rondo free. */
async function fits(where) {
  const { p, b, w, h } = await evaluate("(() => { const r = e => { const x = document.querySelector(e).getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom }; }; return { p: r('.co-panel'), b: r('.co-ball'), w: innerWidth, h: innerHeight }; })()");
  assert.ok(p.l >= 0 && p.t >= 0 && p.r <= w && p.b <= h, `${where}: the panel is in the window ${q(p)}`); assert.ok(p.r <= b.l || p.l >= b.r || p.b <= b.t || p.t >= b.b, `${where}: Rondo is free ${q({ p, b })}`); assert.deepEqual(await evaluate(DEAD), [], `${where}: in the part that moves the window`);
}

/* How much of the window the chat covers. */
const part = () => evaluate("(() => { const r = document.querySelector('.co-panel').getBoundingClientRect(); return r.width * r.height / (innerWidth * innerHeight); })()");

async function launch() {
  const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port: free } = s.address(); s.close(() => resolve(free)); }); });
  child = spawn(require('electron'), ['-r', path.join(__dirname, 'quiet-window.js'), '.', `--remote-debugging-port=${port}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])],
    { cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: path.join(root, 'data'), PERFLW_TEST_TOPIC_PATH: file, PERFLW_TEST_OLLAMA_URL: model.url }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', chunk => { said += chunk.toString().slice(0, 1000); });
  let endpoint; for (let i = 0; i < 200 && !endpoint; i += 1) { if (child.exitCode !== null) throw new Error(`Electron exited: ${said}`); try { endpoint = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p => p.type === 'page' && p.url.includes('index.html'))?.webSocketDebuggerUrl; } catch { /* not ready */ } if (!endpoint) await sleep(100); }
  socket = new WebSocket(endpoint); await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const d = JSON.parse(event.data); if (d.method === 'Runtime.exceptionThrown') pageErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') pageErrors.push(d.params.args.map(a => a.value || a.description).join(' '));
    const p = pending.get(d.id); if (!p) return; pending.delete(d.id); if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result);
  };
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); await size(1366, 820);
  await waitFor("document.readyState === 'complete' && !!window.account && (!document.getElementById('login-page').hidden || !document.getElementById('register-page').hidden)", 'the first page', 30000);
}
async function stop() {
  if (!child) return; const proc = child; child = null; const gone = new Promise(resolve => proc.once('exit', resolve));
  if (proc.exitCode === null) { if (socket) socket.send(JSON.stringify({ id: ++nextId, method: 'Runtime.evaluate', params: { expression: 'window.windowControls.close()' } })); if (!(await Promise.race([gone.then(() => true), sleep(15000).then(() => false)]))) { proc.kill(); await gone; } }
}

async function run() {
  model = await fakeOllama.start({ delay: 40 }); await launch(); assert.equal((await state()).shown, false, 'not on the sign-in page');
  await click('[data-auth="register"]'); await fill('#register-email', 'friend@example.com'); await fill('#register-password', 'Companion-test-1'); await fill('#register-confirmation', 'Companion-test-1'); await submit('#register-form');
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); assert.equal((await state()).shown, false); await fill('#profile-name', 'Mika Santos'); await submit('#profile-form');
  await waitFor("!document.getElementById('main-page').hidden && PerflwCompanion.state().shown", 'Rondo on the first page');
  assert.ok(await evaluate("(async () => { const co = document.querySelector('.co'); const seen = []; co.hidden = true; PerflwCompanion.sync(); for (let i = 0; i < 20; i += 1) { const r = document.querySelector('.co-ball').getBoundingClientRect(); seen.push(Math.round(r.left + r.width / 2)); await new Promise(requestAnimationFrame); } return Math.max(...seen) - Math.min(...seen) <= 1; })()"), 'it comes up where it stands, it does not fly in'); await sleep(500); let s = await state(); assert.deepEqual(s.at, { x: 1366 - 52 - 10, y: 820 - 52 - 16 }); assert.equal(s.open, false); await shot('ball');
  step('Rondo waits in the corner once the student is signed in, not before');

  let at = await drag(700, 400); assert.ok(Math.abs(at.x - 674) < 3 && Math.abs(at.y - 374) < 3, `stays where it is put ${q(at)}`); assert.equal((await state()).open, false, 'a drag is no click'); await shot('middle');
  at = await drag(1330, 300); assert.equal(at.x, 1366 - 52 - 10, 'near an edge it goes to the edge'); at = await drag(600, 5); assert.ok(at.y >= 50, 'not onto the bar that moves the window'); assert.deepEqual(await evaluate(DEAD), []);
  await go('whim'); assert.deepEqual((await state()).at, at, 'the same place on another page'); await sleep(500); await cdp('Page.reload'); await sleep(400); await waitFor("window.PerflwCompanion && PerflwCompanion.state().shown", 'Rondo after a restart'); assert.deepEqual((await state()).at, at, 'and after a restart');
  await go('home'); await evaluate("document.querySelector('.co-ball').focus()"); await key('ArrowDown', { shift: true }); await sleep(250); assert.equal((await state()).at.y, at.y + 120, 'moved with the keys'); step('it is dragged anywhere, stays there and can be moved with the keys');

  for (const [w, h] of [[1366, 820], [960, 620]]) {
    await size(w, h); for (const [x, y] of [[w - 40, h - 40], [40, h - 40], [40, 90], [w - 40, 90], [w / 2, h / 2]]) { await drag(x, y); await press(); assert.equal((await state()).open, true, 'a click opens the chat'); await fits(`${w}×${h}, Rondo at ${x},${y}`); if (w === 960 && x === w / 2) await shot('small'); await press(); assert.equal((await state()).open, false, 'a second click closes it');
      await press(); await click('[data-co="big"]'); await sleep(350); assert.equal((await state()).big, true); await fits(`${w}×${h}, the large panel at ${x},${y}`); await press(); }
  }
  await size(1366, 820); await drag(1330, 790); await press(); assert.equal(await count('.co-asks button'), 2); assert.equal(await evaluate('document.activeElement.id'), 'chat-input'); const start = await part(); assert.ok(start < 0.04, `at first it covers ${start} of the window`); await shot('bubble');
  await click('[data-co="big"]'); await sleep(350); assert.match(await text('.co-start h2'), /^(Good (morning|afternoon|evening), Mika|Still up, Mika\?)$/); assert.equal(await count('.co-start .co-asks button'), 3); await shot('panel'); await press(); step('a click opens a small bubble beside it, whole in the window at every place and in a small window, and the large panel only when asked for');

  await press(); await cdp('Input.insertText', { text: 'not sent yet' }); await mouse('mousePressed', 700, 790); await mouse('mouseReleased', 700, 790); await sleep(250); assert.equal((await state()).open, false, 'a press on the page closes it');
  await press(); assert.equal(await evaluate("document.querySelector('#chat-input').value"), 'not sent yet', 'and keeps what was typed'); await fill('#chat-input', ''); await go('whim'); assert.equal((await state()).open, false, 'another page closes it'); await go('home'); await press(); step('it closes with a press on the page and on another page, and nothing typed is lost');

  const asked = model.asked.length; await say('add buy a ruler to tomorrow at 5 pm'); await waitFor("!!document.querySelector('.co-note')", 'the note'); assert.equal((await text('.co-note span')).trim(), 'Added to tomorrow: Buy a ruler, 5:00 PM');
  await click('.co-note button'); await waitFor("!document.querySelector('.co-note')", 'undone'); assert.equal((await evaluate("plannerData.items('plan')")).filter(p => /ruler/i.test(p.text)).length, 0); await say('add read chapter 4 to today'); await waitFor("!!document.querySelector('.co-note')", 'the note'); assert.equal(model.asked.length, asked, 'without the AI'); step('"add … to today" becomes a to-do without the AI, with Undo');

  await say('What should I do first?'); await waitFor("/Start with Read chapter 4/.test((document.querySelector('.co-panel .chat-messages') || {}).innerText || '')", 'the answer of Perflw itself'); await say('Move read chapter 4 to 6 PM'); await waitFor("/nothing was changed/.test(document.querySelector('.co-panel .chat-messages').innerText)", 'no promise'); assert.equal(model.asked.length, asked, 'still without the AI'); await shot('own'); step('what Perflw knows it answers itself, and it says what it cannot do');

  await say('How do I read a chapter faster?'); await answered(); assert.match(lastAsked(), /You are Rondo/); assert.match(lastAsked(), /Read chapter 4/, 'it knows the to-dos of today'); assert.equal((await state()).body, 'talk'); assert.equal(await count('.co-panel .msg-ai'), 1, 'only the answer of the AI says that it can be wrong'); assert.equal(await evaluate("[...document.querySelectorAll('.co-panel [data-msg]')].filter(m => m.offsetParent).length"), 2, 'only the last question and its answer'); const full = await part(); assert.ok(full <= 0.081, `with an answer it covers ${full} of the window`); await shot('answer');
  model.delay(900); await say('And tomorrow?'); await waitFor('PerflwCompanion.state().busy', 'it works'); await shot('works'); await key('Escape'); assert.equal((await state()).open, false); await waitFor('PerflwCompanion.state().news', 'the dot when the answer is there'); await shot('news'); model.delay(40);
  await key('j', { ctrl: true }); await sleep(300); s = await state(); assert.ok(s.open && !s.news && s.body === 'talk'); assert.match(await text('.co-panel .chat-messages'), /And tomorrow\?/); await cdp('Input.insertText', { text: 'half a thought' }); await key('Escape'); await key('j', { ctrl: true }); await sleep(300); assert.equal(await evaluate("document.querySelector('#chat-input').value"), 'half a thought', 'what was typed is kept'); await fill('#chat-input', '');
  step('a question is answered, also while the chat is closed');

  await click('[data-co="big"]'); await sleep(350); assert.ok(await evaluate("[...document.querySelectorAll('.co-panel [data-msg]')].filter(m => m.offsetParent).length") > 6, 'the large panel has the whole talk'); await click('[data-co="chat"]'); await sleep(700); s = await state(); assert.equal(s.shown, false); assert.equal(await count('[data-chat-messages]'), 1); assert.match(await text('.chat-messages'), /Asked on Today/); assert.match(await text('.chat-messages'), /And tomorrow\?/); await shot('chat-page'); step('the same talk goes on in Chat, where Rondo steps aside');

  await go('learning'); assert.equal((await state()).shown, true); const place = await evaluate("(() => { const r = document.querySelector('[data-lp-new]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()"); const data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await cdp('Input.dispatchDragEvent', { type, ...place, data }); await waitFor("document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Learn'", 'the subject with its topic'); await sleep(500);
  await click('.lp-card [data-ln="topic-open"]'); await waitFor("document.body.classList.contains('focus-study') && /dominant allele shows/.test(document.querySelector('#stage').innerText) && PerflwCompanionPage.here().kind === 'study'", 'the study page'); await sleep(500);
  const free = await evaluate("(() => { const b = document.querySelector('.co-ball').getBoundingClientRect(); const s = document.querySelector('.ln-side').getBoundingClientRect(); return b.right <= s.left; })()"); assert.ok(free, 'it leaves the chat of the study page free'); await shot('study');
  await evaluate("(() => { const w = document.createTreeWalker(document.querySelector('#stage'), NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf('A dominant allele shows'); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 43); getSelection().removeAllRanges(); getSelection().addRange(r); return; } throw new Error('no text'); })()");
  await key('j', { ctrl: true }); await sleep(400); assert.equal((await text('.co-page span')).trim(), 'Selected text'); await shot('selected'); await turn(() => click('.co-asks button')); assert.equal(await count('.co-page[data-co=know]'), 1, 'the selected text is only for one question');
  assert.match(lastAsked(), /The student has selected this text and means it:\n“A dominant allele shows/); assert.match(lastAsked(), /Punnett square shows every pair/, 'with the page around it'); step('on the study page it takes along the page and the text that is selected');

  assert.equal(await evaluate('document.activeElement.id'), 'chat-input', 'typing goes on after a suggestion'); await click('[data-co="big"]'); await sleep(350); await click('[data-co="know"]'); await evaluate("document.querySelector('#chat-input').focus()"); await turn(() => say('Only this, please.')); assert.doesNotMatch(lastAsked(), /On the student’s screen/); await click('[data-co="know"]'); await evaluate("document.querySelector('#chat-input').focus()"); await key('Escape'); assert.equal((await state()).open, false); assert.equal(await count('[data-ln="viewer-subject"]'), 1, 'Escape closes the chat, not the page under it'); step('the page is left out when the student says so');

  await click('[data-ln="viewer-subject"]'); await waitFor("!!document.querySelector('.lp-card .lp-play')", 'the path again'); await click('.lp-card .lp-play'); await waitFor("!!document.querySelector('.ll-page')", 'the lesson'); await sleep(300); assert.equal((await state()).shown, false, 'not in a lesson'); await key('j', { ctrl: true }); assert.equal((await state()).open, false);
  await key('Escape'); await waitFor("!document.querySelector('.ll-page') && PerflwCompanion.state().shown", 'Rondo after the lesson'); step('it steps aside for a lesson and comes back');

  await evaluate("document.querySelector('.side-settings').click()"); await waitFor("!!document.querySelector('[data-action=\"companion\"]')", 'the switch in Settings'); await evaluate("[...document.querySelectorAll('[data-action=\"companion\"]')].find(b => b.dataset.value === 'off').click()"); await sleep(200); assert.equal((await state()).shown, false, 'switched off');
  await go('home'); assert.equal((await state()).shown, false); await evaluate("document.querySelector('.side-settings').click()"); await waitFor("!!document.querySelector('[data-action=\"companion\"]')", 'Settings again'); await evaluate("[...document.querySelectorAll('[data-action=\"companion\"]')].find(b => b.dataset.value === 'on').click()"); await sleep(200); assert.equal((await state()).shown, true); step('Settings can switch it off and on');

  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await go('home'); at = await drag(300, 700); await press(); assert.equal((await state()).open, true); assert.equal(await evaluate("document.getAnimations().filter(a => a.effect.target && a.effect.target.closest('.co, .co-panel')).length"), 0, 'stands still'); await press(); step('with Reduce motion it stands still and works the same');
  assert.deepEqual(pageErrors, [], 'no errors in the page');
}
run().then(() => 0, error => { console.error(error); console.error(pageErrors.join('\n')); return 1; }).then(async code => { await stop(); if (model) model.close(); try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the folder is a throwaway one */ } process.exit(code); });
