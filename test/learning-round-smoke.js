'use strict';
/* Electron check of Learning as a student plays it (ADR-015): a file dropped on New subject becomes a path, rounds are played by
   mouse and keys to their last page, a topic is taught in the student's own words, and the AI helpers join in. The model is
   test/fake-ollama.js, so the check needs no Ollama. Throwaway data folder, never the real one.
   Usage: node test/learning-round-smoke.js   (PERFLW_SCREENSHOT_DIR=<absolute folder> saves screenshots) */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const fakeOllama = require('./fake-ollama');
const { DEAD, BROKEN } = require('./page-faults');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-round-'));
const file = path.join(root, 'Genetics_notes.md');
fs.writeFileSync(file, `# Dominant and recessive
A gene is a stretch of DNA that carries the instructions for one trait. An allele is one version of a gene. You carry two copies of each gene, one from each parent.
A dominant allele shows even when only one copy is present. A recessive allele shows only when both copies are recessive.
# Genotype and phenotype
Homozygous means two of the same allele, such as BB or bb. Heterozygous means two different alleles, such as Bb.
The genotype is the pair of alleles that a person carries. The phenotype is the trait that other people can see.
# Punnett squares
A Punnett square shows every pair of alleles a child can get from two parents. Bb with Bb gives BB, Bb, Bb and bb. Only one of those four is bb, so the chance is 25%.
# Sex-linked traits
Genes on the X chromosome are called sex-linked. Males have one X chromosome, so a single recessive allele is enough for the trait to show.
`);
const gate = path.join(root, 'read-now'); // the file is read once this exists (slow-files.js)
const memory = path.join(root, 'memory.json'); const free = ram => fs.writeFileSync(memory, JSON.stringify({ ram, vram: 2000, card: 4096 })); free(2048); // in MB (free-memory.js)
const shots = process.env.PERFLW_SCREENSHOT_DIR;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child; let socket; let model; let nextId = 0; let diagnostics = ''; const pending = new Map(); const pageErrors = []; const outside = [];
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
const count = selector => evaluate(`document.querySelectorAll(${q(selector)}).length`);
async function key(name) { const p = { key: name, code: name.length === 1 ? (/\d/.test(name) ? `Digit${name}` : `Key${name.toUpperCase()}`) : name, windowsVirtualKeyCode: name === 'Enter' ? 13 : name === 'Escape' ? 27 : name.toUpperCase().charCodeAt(0) }; await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); }
async function shot(name) { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await sleep(350); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
const step = label => console.log(`PASS ${label}`);
/* Everything on the page can be pressed with a real mouse, and no column is too narrow for its words. */
const usable = async where => { assert.deepEqual(await evaluate(DEAD), [], `${where}: in the part that moves the window`); assert.deepEqual(await evaluate(BROKEN), [], `${where}: words broken in the middle`); };
const still = () => waitFor("!document.getAnimations().some(a => a.id.startsWith('move-') || a.effect.pseudoElement?.startsWith('::view-transition'))", 'the motion is over')
  .catch(async error => { throw new Error(`${error.message}\nStill moving: ${await evaluate("JSON.stringify({ hidden: document.hidden, focus: document.hasFocus(), now: document.timeline.currentTime, all: document.getAnimations().filter(a => a.id).map(a => [a.id, a.playState, a.pending, a.currentTime, a.effect.target && a.effect.target.id]) })")}; frames in half a second: ${await evaluate("new Promise(r => { let n = 0; const f = () => { n += 1; requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => r(n), 500); })")}`); }); // a motion that does not end needs frames: a window that draws none says so here

async function launch() {
  const number = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  child = spawn(require('electron'), ['-r', path.join(__dirname, 'quiet-window.js'), '-r', path.join(__dirname, 'slow-files.js'), '-r', path.join(__dirname, 'free-memory.js'), '.', `--remote-debugging-port=${number}`, '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [])], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PERFLW_TEST_USER_DATA: root, PERFLW_TEST_TOPIC_PATH: file, PERFLW_TEST_READ_GATE: gate, PERFLW_TEST_FREE: memory, PERFLW_TEST_START_MS: '600', PERFLW_TEST_OLLAMA_URL: model.url }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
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

const phase = () => evaluate("(() => { const f = document.querySelector('.lr-foot'); if (document.querySelector('.lr-end')) return 'end'; if (!f) return ''; return f.querySelector('[data-lr=next]') ? 'told' : 'ask'; })()");
/* Answers what is on screen. `known`: question text → right answer, learned from the answers shown before. */
async function answer(known, { keys = false } = {}) {
  const now = await evaluate("({ prompt: document.querySelector('[data-lr-prompt]').textContent, options: [...document.querySelectorAll('[data-lr=pick] span')].map(e => e.textContent), pairs: document.querySelectorAll('[data-lr=left]').length })");
  if (now.pairs) { for (let i = 0; i < now.pairs; i += 1) { await evaluate(`document.querySelectorAll('[data-lr=left]')[${i}].click()`); await evaluate(`document.querySelectorAll('[data-lr=right]')[${i}].click()`); } return now.prompt; }
  const at = Math.max(0, now.options.indexOf(known.get(now.prompt)));
  if (keys) await key(now.options[0] === 'True' ? 'TF'[at] : String(at + 1)); else await evaluate(`document.querySelectorAll('[data-lr=pick]')[${at}].click()`);
  return now.prompt;
}
/* Plays until the last page. Returns how many questions were shown. */
async function play(known, options) {
  let shown = 0;
  for (let i = 0; i < 60; i += 1) {
    const p = await phase(); if (p === 'end') return shown;
    if (p === 'ask') {
      const before = await evaluate("document.querySelector('[data-lr-count]').textContent"); const prompt = await answer(known, options); shown += 1;
      await waitFor("document.querySelector('.lr-end') || document.querySelector('.lr-foot [data-lr=next]')", `the result of ${before}`);
      const right = await evaluate("(document.querySelector('.lr-opt.right:not(.lr-pair) span') || {}).textContent || ''"); if (right) known.set(prompt, right);
    }
    if (await phase() === 'told') { // a right answer goes on by itself, so the card is looked at and left in one go
      const mark = await evaluate(`(() => { const next = document.querySelector('.lr-foot [data-lr=next]'); if (!next) return false; window.__card = document.querySelector('[data-lr-card]'); ${options && options.keys ? '' : 'next.click();'} return true; })()`); if (!mark) continue; if (options && options.keys) await key('Enter'); await waitFor("document.querySelector('.lr-end') || document.querySelector('[data-lr-card]') !== window.__card", `the next question ${mark}`); }
  }
  throw new Error('The round does not end.');
}

async function run() {
  model = await fakeOllama.start({ delay: 30 });
  await launch();
  await click('[data-auth="register"]');
  await fill('#register-email', 'player@example.com'); await fill('#register-password', 'Round-test-pass1'); await fill('#register-confirmation', 'Round-test-pass1');
  await evaluate("document.querySelector('#register-form').requestSubmit()");
  await waitFor("!document.getElementById('profile-page').hidden", 'profile page'); await fill('#profile-name', 'Player');
  await evaluate("document.querySelector('#profile-form').requestSubmit()");
  await waitFor("!document.getElementById('main-page').hidden && !!document.querySelector('.nav-item[data-go=\"learning\"]')", 'workspace');
  await click('.nav-item[data-go="learning"]');
  await waitFor("!!document.querySelector('[data-lp-new]') && document.querySelectorAll('.lp-first li').length === 3", 'the empty Learning page shows how it works'); await still(); await shot('1-empty');

  // A file dropped on New subject: the subject takes its name, and its path opens.
  const at = await evaluate("(() => { const r = document.querySelector('[data-lp-new]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
  const data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver']) await cdp('Input.dispatchDragEvent', { type, ...at, data });
  await waitFor("document.querySelector('.lp-new.file-over')", 'New subject lights up under a file');
  await cdp('Input.dispatchDragEvent', { type: 'drop', ...at, data });
  await waitFor("document.querySelector('.ln-page-head h1')?.textContent === 'Genetics notes' && document.querySelectorAll('.ln-topic').length === 1", 'the subject opens with its topic');
  await waitFor("document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Learn' && /Next/.test(document.querySelector('.ln-topic').textContent)", 'a new topic is learned first');
  assert.equal(await count('.ln-page .btn:not(.btn-quiet), .ln-page .lp-play'), 1, 'one primary button on the page');
  await still(); await shot('2-path');
  step('a dropped file becomes a subject with a path');

  // Learn while the file is still being read: the card says so. Looking at something else takes it back, pressed again it waits.
  const reading = "document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Reading your file…' && document.querySelector('.lp-card .lp-play').disabled";
  await click('.lp-card .lp-play'); await waitFor(reading, 'the card says the file is being read'); await shot('2-reading');
  await sleep(750); // now it is asking again, and the answer to that comes after the click below
  await click('[data-ln="stop-final"]'); await waitFor("document.querySelector('.lp-card h2')?.textContent === 'Final exam'", 'the final exam is chosen'); await sleep(1500);
  assert.equal(await text('.lp-card h2'), 'Final exam', 'waiting for a file does not pull back'); assert.equal(await count('.lr'), 0);
  await click('.ln-topic .lp-at'); await waitFor("document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Learn'", 'Learn is offered again');
  await click('.lp-card .lp-play'); await waitFor(reading, 'it waits for the file again');
  assert.equal(await count('.toast.error'), 0, 'waiting is no error');
  fs.writeFileSync(gate, ''); step('Learn waits for a file that is still being read');

  // The lesson opens by itself: a start, then one idea at a time. A word opens its meaning, the Subject Assistant says it in plain words.
  await waitFor("!!document.querySelector('.ll-page.k-start') && document.body.classList.contains('focus-study')", 'the lesson fills the window'); await still(); await sleep(700); await shot('3-lesson');
  assert.equal(await text('[data-ll-title]'), 'Genetics notes'); assert.equal(await count('.ll .btn:not(.btn-quiet)'), 1, 'one primary button'); assert.ok(await count('.ll-goals li') >= 2, 'what the student can do after it');
  await key('Enter'); await waitFor("!!document.querySelector('.ll-page.k-idea')", 'the first idea'); assert.equal(await text('.lr-kicker'), 'Idea 1 of 4'); assert.match(await text('.ll-page'), /shows even when only one copy/);
  // Two characters talk it through: first each holds one of two things, then one asks and one answers with the file's sentence, and the
  // last thing asked for is the plain words.
  assert.equal(await count('.sc-who svg'), 2, 'two characters'); assert.equal(await count('.sc-bubble.side .pg'), 2, 'a picture for each of the two'); await shot('3-lesson-sides');
  assert.equal(await count('.sc-floor .sc-place'), 1, 'a place behind them'); await evaluate("document.querySelector('.sc-who.tell').dataset.same = 'yes'");
  await key('ArrowRight'); assert.equal(await count('.sc-who.tell[data-same]'), 1, 'the two stay where they are, only what they say and do changes'); assert.equal(await count('.sc-bubble'), 2); assert.match(await text('.sc-bubble.ask'), /\?$/); assert.match(await text('.sc-bubble.tell'), /\w+ \w+/); await shot('3-lesson-scene');
  await waitFor("document.querySelectorAll('.sc-dots i').length > window.PerflwLesson.at().beat + 1", 'more to say on this page'); const first = await text('[data-ll-count]');
  for (let k = 0; k < 6 && !(await count('.k-plain')); k += 1) { await waitFor("window.PerflwLesson.at().beat + 1 < document.querySelectorAll('.sc-dots i').length", 'the next beat'); await key('ArrowRight'); }
  assert.match(await text('.k-plain .tell'), /Put simply.*Subject Assistant/); assert.equal(await text('[data-ll-count]'), first, 'beats are on one page'); await key('ArrowLeft'); assert.equal(await count('.k-plain'), 0, 'Back goes one beat back'); await click('.sc-who.tell');
  await key('p'); assert.equal(await count('.sc'), 0, 'P: the same page as text'); assert.equal(await evaluate("document.querySelector('[data-ll=pics]').getAttribute('aria-pressed')"), 'false');
  await waitFor("/Put simply/.test((document.querySelector('.ll-plain') || {}).textContent || '') && /Subject Assistant/.test(document.querySelector('.ll-plain').textContent)", 'plain words from the Subject Assistant'); await shot('3-lesson-idea'); await key('p'); assert.equal(await count('.sc-who svg'), 2, 'and with pictures again');
  const seen = new Set(); const total = await count('[data-ll-dots] button'); const kindOf = () => evaluate("document.querySelector('[data-ll-page]').className.match(/k-(\\w+)/)[1]"); let back = false; let turned = -1;
  for (let turns = 0; turns < 90; turns += 1) {
    const i = await evaluate('window.PerflwLesson.at().page'); const kind = await kindOf(); seen.add(kind); await usable(`the lesson, ${kind}`); if (kind === 'end') break; assert.ok(i < total);
    for (const k of await evaluate("[...document.querySelectorAll('[data-sc]')].map(e => e.className.replace(/^sc k-/, ''))")) seen.add(k);
    if (i === turned) { if (await count('.sc-bubble.wait')) { await click('.sc-bubble.wait'); assert.match(await text('.sc-bubble.tell'), /^Because /); seen.add('because'); } await key('ArrowRight'); continue; } // the same page, its next beat
    turned = i; if (kind !== 'idea' && kind !== 'start') assert.equal(await count('.sc-host svg'), 1, 'one of the two asks');
    if (kind === 'idea' && await count('.ll-word') && !seen.has('word')) { seen.add('word'); await click('.ll-word'); assert.match(await text('.ll-pop:not([hidden])'), /\w+/); await key('Escape'); assert.equal(await count('.ll-pop:not([hidden])'), 0, 'Esc closes the meaning first'); assert.equal(await count('.ll'), 1); }
    if (kind === 'gap') { // every wrong word is ruled out, the right one ends it
      assert.equal(await count('.ll-foot .btn-quiet'), 2, 'Skip is quiet'); for (let k = 1; k <= 4 && !(await count('.lr-gap.full')); k += 1) await key(String(k)); assert.equal(await count('.lr-gap.full.right'), 1); assert.equal(await count('.ll-foot .btn:not(.btn-quiet)'), 1, 'solved: Next leads'); await shot('3-lesson-gap');
    }
    if (kind === 'truth') { await key('T'); assert.match(await text('[data-g-note]'), /Your file says/); }
    if (kind === 'pairs') { const n = await count('[data-g="left"]'); await click('[data-g="left"][data-v="0"]'); await click('[data-g="right"][data-v="1"]'); assert.equal(await count('.lr-pair.right'), 0); for (let k = 0; k < n; k += 1) { await click(`[data-g="left"][data-v="${k}"]`); await click(`[data-g="right"][data-v="${k}"]`); } assert.equal(await count('.lr-pair.right'), 2 * n); assert.equal(await count('.sc-host svg'), 1); assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-g=right]')].map(b => b.dataset.v).join()"), [...Array(n).keys()].join(), 'every meaning stands beside its word'); await shot('3-lesson-pairs'); }
    if (kind === 'cards') { const n = await count('.ll-card'); for (let k = 0; k < n; k += 1) await click(`.ll-card[data-v="${k}"]`); assert.equal(await count('.ll-card.up'), n); await sleep(500); await shot('3-lesson-cards'); }
    if (kind === 'back') { await click('.ll-back button'); assert.match(await text('.ll-back .up span'), /\w+ \w+/); }
    if (!back && i === 3) { // closed in the middle: the place is kept, and nothing was counted
      back = true; const place = await text('[data-ll-count]'); await key('Escape'); await waitFor("!document.querySelector('.ll') && document.querySelector('.lp-card .lp-play')?.textContent.trim() === 'Learn'", 'the path, still offering Learn'); await still(); assert.ok(await evaluate("!document.body.classList.contains('focus-study')"), 'the sidebar is back');
      await click('.lp-card .lp-play'); await waitFor("!!document.querySelector('[data-ll-count]')", 'the lesson again'); await still(); assert.equal(await text('[data-ll-count]'), place, 'at the page it was closed on');
    }
    await key('ArrowRight');
  }
  assert.ok(seen.has('end') && seen.has('back') && seen.has('word') && [...seen].filter(k => ['gap', 'truth', 'pairs', 'cards', 'order', 'sort'].includes(k)).length >= 2, `pages: ${[...seen].join(' ')}`);
  assert.ok(['talk', 'sides', 'amount', 'plain'].every(k => seen.has(k)), `scenes: ${[...seen].join(' ')}`);
  // A list of which only some points have a picture: the others are as readable.
  await evaluate(`(() => { const items = ['Shareholders and Investors', 'Employees', 'Government', 'Management', 'Competitors', 'Labour Unions']; const el = document.createElement('div'); el.id = 'mixed'; el.className = 'll'; document.querySelector('[data-ll-stage]').append(el);
    el.innerHTML = PerflwScenes.html({ kind: 'board', ask: 'Tell me about stakeholders.', at: [0], pics: ['money', 'work', 'house', '', '', ''], act: { ask: 'look', tell: 'point' } }, { place: 'market', blocks: [{ kind: 'points', items }] }, { rich: t => t }); })()`);
  assert.equal(await count('#mixed .board li'), 6); assert.equal(await count('#mixed .board .pg'), 3); await usable('a list with and without pictures'); await evaluate("document.getElementById('mixed').remove()");
  assert.equal(await count('.sc-cover .sc-who'), 2, 'both are glad');
  assert.match(await text('[data-ll-title]'), /^You learned Genetics notes/); await sleep(900); await shot('3-lesson-end');
  step('a file as pages to learn from: ideas, words, small games, say it back, and the place is kept');

  // The round about what was read. The first question is not known: it is told, and comes back.
  await click('.ll-foot [data-ll="play"]');
  await waitFor("!!document.querySelector('[data-lr-prompt]') && document.body.classList.contains('focus-study')", 'the round fills the window');
  assert.equal(await text('[data-lr-count]'), '1 of 6'); await still(); await usable('a round'); await shot('3-question');
  // The shapes behind it float, and what the round tells them is written down here.
  await evaluate("(() => { window.__waves = []; window.__sounds = []; const D = window.PerflwDrift; const S = window.PerflwSound; const wave = D.wave; const play = S.play; D.wave = (kind, ...a) => { window.__waves.push(kind); return wave(kind, ...a); }; S.play = (name, ...a) => { window.__sounds.push(name); return play(name, ...a); }; })()");
  const float = async () => (await evaluate('window.PerflwDrift.state()')).shapes; const [was, is] = [await float(), (await sleep(500), await float())];
  assert.ok(was.length >= 7 && was.some((s, i) => Math.abs(s.x - is[i].x) + Math.abs(s.y - is[i].y) > 0.5), 'the shapes float'); assert.equal(await count('#drift:not([hidden]) .dr'), was.length);
  const known = new Map(); await click('.lr-foot [data-lr="skip"]');
  await waitFor("document.querySelector('.lr-foot.wrong') && document.querySelector('.lr-later')", 'the answer is told, and the question comes back');
  assert.equal(await text('[data-lr-count]'), '1 of 7');
  // AI: why this is the answer, from the file.
  await waitFor("!!document.querySelector('[data-lr=why]')", 'Explain it is offered when a model answers');
  await click('[data-lr="why"]');
  await waitFor("/needs only one copy/.test(document.querySelector('[data-lr-why]').textContent) && /Subject Assistant/.test(document.querySelector('[data-lr-why]').textContent)", 'the Subject Assistant explains'); await shot('4-told');
  const told = await evaluate("({ prompt: document.querySelector('[data-lr-prompt]').textContent, right: (document.querySelector('.lr-opt.right:not(.lr-pair) span') || {}).textContent })"); if (told.right) known.set(told.prompt, told.right);
  await click('.lr-foot [data-lr="next"]'); const shown = 1 + await play(known);
  assert.ok(shown > 6 && shown <= 12, `six questions and the ones that came back: ${shown}`);
  await waitFor("/right$/.test(document.querySelector('.lr-final h1').textContent)", 'the last page says how it went');
  assert.match(await text('.lr-gain.days'), /First day in a row/); assert.equal(await count('.lp-week i.on'), 1);
  assert.match(await text('.lr-gain:not(.days)'), /Genetics notes(Up to )?(Emerging|Developing)/); await sleep(900); await shot('5-end');
  assert.equal(await count('.lr-end .btn:not(.btn-quiet)'), 1, 'one next step');
  const heard = await evaluate('({ waves: window.__waves, sounds: window.__sounds })'); assert.equal(heard.waves[0], 'touch', 'not knowing is not wrong'); for (const how of ['right', 'wrong']) assert.ok(heard.waves.includes(how) && heard.sounds.includes(how), `${how}: ${JSON.stringify(heard)}`);
  assert.equal(heard.sounds.filter(s => ['win', 'done', 'lose'].includes(s)).length, 1, 'one sound for the end');
  const sound = await evaluate('(async () => { await window.PerflwSound.ready(); window.PerflwSound.play("tap"); await new Promise(r => setTimeout(r, 200)); return { ...window.PerflwSound.state(), all: window.PerflwSoundModel.TAKES.length }; })()'); assert.equal(sound.takes.length, sound.all, 'every sound is recorded'); assert.ok(sound.started > 0, 'and a player plays it');
  step(`a round by mouse: 6 questions, ${shown - 6} came back, and the page at the end`);

  // The first round of the day lays a brick, big, on the page beside the sidebar. A key shows the finished wall, the next one closes it.
  assert.equal(await count('body.focus-study'), 0, 'the round is over, the sidebar is back');
  await waitFor("!!document.querySelector('.bricks .bk.falling')", 'the brick falls'); await sleep(700); await shot('5-brick-falls');
  await waitFor("document.querySelector('.bricks').classList.contains('done')", 'it lands and the words appear'); await sleep(1500); await shot('5-brick-by-brick');
  assert.equal(await text('.bk-text h2'), 'You built thisbrick by brick'); assert.equal(await text('.bk-text p'), 'The first brick is in place.'); assert.equal(await count('.bk.new'), 1); assert.equal(await count('.bk.laid'), 0);
  const cover = await evaluate("(() => { const r = document.querySelector('.bricks').getBoundingClientRect(); const s = document.querySelector('#sidebar').getBoundingClientRect(); const b = document.querySelector('.bk.new').getBoundingClientRect(); return { side: s.width > 60, gaps: [r.left - s.right, r.top, r.right - innerWidth, r.bottom - innerHeight].map(Math.round), part: Math.round(b.width / r.width * 100), middle: Math.abs(b.left + b.width / 2 - r.left - r.width / 2) <= 1 }; })()"); assert.deepEqual(cover, { side: true, gaps: [0, 0, 0, 0], part: 45, middle: true }, 'it fills the page beside the sidebar, the brick in the middle');
  await key('Enter'); await waitFor("!document.querySelector('.bricks') && !!document.querySelector('.lr-end')", 'it is closed, the result is still there');
  step('Brick by brick: it falls, lands and closes');

  // Again, by keys only. Esc on the last page goes back to the path.
  await click('.lr-foot [data-lr="close"]'); await waitFor("!document.querySelector('.lr') && /^(Play|Teach it)$/.test(document.querySelector('.lp-card .lp-play')?.textContent.trim())", 'back on the path, where Play or Teach it leads now'); await still();
  assert.ok(await evaluate("!document.body.classList.contains('focus-study')"), 'the sidebar is back');
  await click('.lp-card [data-ln="play"]'); await waitFor("!!document.querySelector('[data-lr-prompt]')", 'the next round'); await still();
  await play(known, { keys: true }); await waitFor("!!document.querySelector('.lr-end')", 'played by keys'); await still(); await sleep(2300); assert.equal(await count('.bricks'), 0, 'one brick a day'); await key('Escape');
  await waitFor("!document.querySelector('.lr') && !!document.querySelector('.lp-card')", 'Esc goes back to the path');
  step('a round by keys: 1 to 4, T and F, Enter, Esc');

  // Ending early: nothing answered leaves no trace, one answer counts.
  await still(); const rounds = () => evaluate(`window.learningData.subjects('study').then(s => window.learningData.learningHistory({ subjectId: s[0].id })).then(h => h[0].assessments.filter(a => a.round && !a.excluded).length)`);
  assert.equal(await rounds(), 2);
  await click('.lp-card [data-ln="play"]'); await waitFor("!!document.querySelector('[data-lr-prompt]')", 'a round to leave'); await still(); await key('Escape');
  await waitFor("!document.querySelector('.lr') && !!document.querySelector('.lp-card')", 'an empty round closes without a page'); assert.equal(await rounds(), 2);
  await still(); await click('.lp-card [data-ln="play"]'); await waitFor("!!document.querySelector('[data-lr-prompt]')", 'a round to cut short'); await still();
  await answer(known); await waitFor("!!document.querySelector('.lr-foot [data-lr=next]') || document.querySelector('[data-lr-count]').textContent !== '1 of 6'", 'one answer'); await click('.lr-top [data-lr="leave"]');
  await waitFor("/^(0|1) of \\d+ right|^Right$/.test((document.querySelector('.lr-final h1') || {}).textContent || '')", 'one answer counts'); assert.equal(await rounds(), 3);
  await click('.lr-foot [data-lr="close"]'); await waitFor("!!document.querySelector('.lp-card')", 'back'); await still();
  step('leaving early keeps what was answered');

  // Teach it: own words, the Answer Grader ticks first, the student decides.
  await click('.lp-card [data-ln="teach"]'); await waitFor("!!document.querySelector('[data-lr-text]')", 'a place to write'); await still();
  await click('.lr-foot [data-lr="compare"]'); await waitFor("[...document.querySelectorAll('.toast')].some(t => /Write a sentence first/.test(t.textContent))", 'nothing written: a hint');
  await fill('[data-lr-text]', 'You need only one copy of it before it shows.'); await click('.lr-foot [data-lr="compare"]');
  await waitFor("/Checked by the Answer Grader/.test(document.querySelector('.lr-compare').textContent)", 'the Answer Grader read it');
  assert.equal(await count('.lr-tick.on'), 1); assert.match(await text('.lr-tick.on small'), /in your own words/);
  await evaluate("document.querySelectorAll('.lr-tick')[1].click()"); assert.equal(await count('.lr-tick.on'), 2, 'the student has the last word'); await shot('6-teach');
  for (let i = 0; i < 6 && await phase() !== 'end'; i += 1) {
    if (await phase() === 'told') { await click('.lr-foot [data-lr="next"]'); await waitFor("document.querySelector('.lr-end') || document.querySelector('[data-lr-text]')", 'the next part'); } else { await click('.lr-foot [data-lr="skip"]'); await waitFor("!!document.querySelector('.lr-foot [data-lr=next]')", 'what belongs in it'); }
  }
  await waitFor("document.querySelector('.lr-final h1')?.textContent === 'You taught 1 part'", 'one part taught, one read');
  step('Teach it: written, checked by the Answer Grader, decided by the student');

  // The Question Writer adds its own questions to the topic.
  await click('.lr-foot [data-lr="close"]'); await waitFor("!!document.querySelector('button.lp-ai')", 'the Question Writer is offered'); await still();
  const questions = () => evaluate("window.learningData.subjects('study').then(s => window.learningData.questionsList({ subjectId: s[0].id })).then(all => ({ ai: all.filter(x => x.origin === 'generated').length, own: all.length }))");
  const had = await questions(); await click('button.lp-ai'); assert.match(await text('.lp-ai'), /is reading your file/);
  await waitFor("[...document.querySelectorAll('.toast')].some(t => /new question/.test(t.textContent)) && !document.querySelector('.lp-ai').disabled", 'the Question Writer is done', 30000);
  const has = await questions(); assert.ok(has.ai > 0 && has.own === had.own + has.ai, `new questions by the model: ${JSON.stringify([had, has])}`);
  step('the Question Writer adds questions to a topic');

  // Sprint: a clock, no footer to press, and the own best to beat.
  const all = new Map(); for (const x of await evaluate("window.learningData.subjects('study').then(s => window.learningData.questionsList({ subjectId: s[0].id }))")) { // at least the first answer is right
    if (x.type === 'choice') all.set(x.prompt.replace(/_{3,}/, '\u00a0'), x.payload.options.find(o => o.id === x.payload.correct[0]).text); if (x.type === 'truefalse') all.set(x.payload.statement, x.payload.correct ? 'True' : 'False');
  }
  const news = "[...document.querySelectorAll('.toast')].some(t => /new question|nothing new/.test(t.textContent))"; await waitFor(`!${news}`, 'the first message is gone'); await evaluate(`window.__news = false; new MutationObserver(() => { if (${news}) window.__news = true; }).observe(document.querySelector('#toasts'), { childList: true })`); await click('button.lp-ai'); // news of the background waits until the sprint is over
  await click('.ln-page-head [data-ln="sprint"]'); await waitFor("/^060 s$/.test(document.querySelector('[data-lr-count]')?.textContent || '')", 'the clock starts at 60 s');
  for (let i = 0; i < 3; i += 1) { await evaluate("window.__card = document.querySelector('[data-lr-card]')"); await answer(i ? known : all); await waitFor("document.querySelector('[data-lr-card]') !== window.__card", 'the next question comes by itself'); }
  await sleep(1500); assert.equal(await evaluate(news), false, 'nobody is interrupted'); await shot('7-sprint'); await key('Escape'); await waitFor("/^\\d right in \\d+ seconds$/.test(document.querySelector('.lr-final h1')?.textContent || '')", 'the sprint says how many');
  assert.match(await text('.lr-final h1'), /^[1-3] right/); assert.match(await text('.lr-sub'), /first sprint/); await click('.lr-foot [data-lr="close"]'); await waitFor("!!document.querySelector('.lp-card')", 'back'); await still();
  step('a sprint against the clock');

  // The Learning page and Today lead into the same round.
  await click('[data-ln="back"]'); await waitFor("!!document.querySelector('.lp-hero .lp-play') && document.querySelector('.lp-streak').textContent === '1day in a row'", 'the Learning page: the next round and the days'); await waitFor('window.__news', 'the news is told afterwards'); await still(); await shot('8-learning');
  assert.equal(await count('.lp-play, .ln-root .btn:not(.btn-quiet)'), 1, 'one primary button on the Learning page');
  await click('.lp-hero .lp-play'); await waitFor("!!document.querySelector('.lr [data-lr-prompt]')", 'a round from the Learning page'); await still(); await key('Escape'); await waitFor("!!document.querySelector('.lp-card')", 'its subject');
  await click('.nav-item[data-go="home"]'); await waitFor("!!document.querySelector('[data-action=\"home-play\"]')", 'Today offers to play');
  await waitFor("/^(Next: |Teach it: |\\d+ reviews? due|Ready for|Keep it fresh)/.test(document.querySelector('[data-card=\"learn\"] [data-ln-next]').textContent)", 'and says what comes next'); await still();
  await click('[data-action="home-play"]'); await waitFor("!!document.querySelector('.lr [data-lr-prompt]') && document.body.classList.contains('focus-study')", 'a round from Today'); await still(); await key('Escape');
  await waitFor("!!document.querySelector('.lp-card') && !document.querySelector('.lr')", 'and back to its subject');
  step('rounds start from the Learning page and from Today');

  // A newer subject without questions does not push the one that can be played from its place on Today.
  await evaluate("window.learningData.createSubject('study', { name: 'Still empty', type: 'minor', description: '' })"); await cdp('Page.reload'); await sleep(400);
  await waitFor("document.readyState === 'complete' && !document.getElementById('main-page').hidden && !!document.querySelector('.nav-item[data-go=\"home\"]')", 'the app is back');
  await click('.nav-item[data-go="home"]'); await waitFor("/Still empty/.test(document.querySelector('.t-next')?.textContent || '') && /^Next: |^Teach it: |due|Keep it fresh/.test(document.querySelector('.t-next-first [data-ln-next]').textContent)", 'the subject to play leads');
  assert.equal(await text('.t-play'), 'Play'); assert.doesNotMatch(await text('.t-next-first'), /Still empty/);
  step('Today leads with a subject that can be played');

  // The wall can be seen again. The shapes stay in Learning, and with Reduce motion nothing moves. The sounds can be turned off.
  assert.equal(await count('#drift:not([hidden])'), 0, 'no shapes on Today'); assert.equal((await evaluate('window.PerflwDrift.state()')).running, false);
  await click('.nav-item[data-go="learning"]'); await waitFor("/See your wall, 1 brick/.test(document.querySelector('.lp-wall')?.textContent || '')", 'the wall is offered'); await still(); await click('[data-ln="wall"]');
  await waitFor("!!document.querySelector('.bricks')", 'the wall opens'); assert.equal(await count('.bk.falling, .bk-far'), 0, 'nothing falls here, only after a round'); await key('Escape'); await waitFor("document.querySelector('.bricks').classList.contains('done')", 'the first key shows it at once'); await key('Escape'); await waitFor("!document.querySelector('.bricks')", 'the second one closes it');
  await click('[data-ln="wall"]'); await waitFor("!!document.querySelector('.bricks')", 'the wall opens again'); await click('#sidebar-toggle'); await sleep(400); assert.equal(await evaluate("Math.round(document.querySelector('.bricks').getBoundingClientRect().left - document.querySelector('#sidebar').getBoundingClientRect().right)"), 0, 'it follows the sidebar'); await click('#sidebar-toggle'); await sleep(300);
  await click('.nav-item[data-go="home"]'); await waitFor("!document.querySelector('.bricks') && !!document.querySelector('.today-page') && !document.querySelector('#main-panel').inert", 'going somewhere else closes it');
  await click('[data-action="settings"], [data-go="settings"]'); await waitFor("!!document.querySelector('[data-action=sound][data-value=off]')", 'Sounds in Settings'); await click('[data-action="sound"][data-value="off"]');
  await waitFor("document.querySelector('[data-action=sound][data-value=off]').getAttribute('aria-pressed') === 'true' && window.PerflwSound.state().level === 0", 'off is off'); await click('.nav-item[data-go="learning"]'); await waitFor("!!document.querySelector('.lp-hero .lp-play')", 'Learning'); await still();

  // With reduced motion a right answer waits for the student.
  await still(); await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(200); const calm = await float(); await sleep(600); assert.deepEqual(await float(), calm, 'with Reduce motion they stand still'); assert.equal((await evaluate('window.PerflwDrift.state()')).running, false);
  await click('[data-ln="wall"]'); await waitFor("!!document.querySelector('.bricks.done') && !document.querySelector('.bk.falling')", 'only the finished wall'); await key('Enter'); await waitFor("!document.querySelector('.bricks')", 'and closed');
  step('the wall again, the shapes and sounds where they belong, and Reduce motion');

  // Benchmarks says what a topic lacks; one button makes it from the file, then the writer covers the rest.
  await cdp('Emulation.setEmulatedMedia', { features: [] }); await click('[data-ln-subject][aria-label^="Genetics notes"]'); await waitFor("!!document.querySelector('.ln-page-head [data-ln=benchmarks]')", 'its subject'); await still(); await click('.ln-page-head [data-ln="benchmarks"]'); await waitFor("document.querySelectorAll('.bm-one .qs-slots').length === 4", 'the slots of the four skills'); await still();
  await click('.qz-sections [data-qz="bank"]'); await waitFor("!!document.querySelector('.qs-panel')", 'the bank by topic and skill'); await still();
  // Half of the topic is thrown away first, so that there is something to fill.
  await evaluate("window.learningData.subjects('study').then(s => window.learningData.questionsList({ subjectId: s[0].id })).then(all => Promise.all(all.filter(x => x.dimension !== 'recognition').map(x => window.learningData.questionsRetire({ questionId: x.id }))))");
  await click('.qz-sections [data-qz="home"]'); await waitFor("/still needs .* questions?\\.$/.test(document.querySelector('.bm-lack p')?.textContent || '')", 'Benchmarks says what is missing'); await still(); await shot('6-lacks'); await click('.qz-sections [data-qz="bank"]'); await waitFor("!!document.querySelector('.qs-panel[open]')", 'open while something is missing'); await still();
  const ready = () => count('.qs-slots .on'); const before = await ready(); const lot = (await questions()).own; await click('.qz-top-actions [data-qz="fill"]');
  await waitFor("!!document.querySelector('.qz-gen-done') && !document.querySelector('.qz-gen.running')", 'the bank is filled', 60000); await still(); await shot('6-bank');
  assert.match(await text('.qz-gen-done'), /^\d+ new questions from your files\./); assert.ok(await ready() > before && (await questions()).own > lot, 'more slots are filled'); assert.equal(await count('.qs-panel[open]'), 1, 'the panel stays open');
  assert.equal(await evaluate("window.learningData.subjects('study').then(s => window.learningData.questionsList({ subjectId: s[0].id })).then(all => all.some(x => x.origin === 'generated' && x.review === 'approved'))"), false, 'what the model wrote waits for the student');
  step('one button fills the question bank by topic and skill');

  // A larger model that the graphics card cannot take whole waits until enough memory is free. Then the writer thinks up whole questions, one
  // at a time; Stop ends it and keeps what is there (ADR-032).
  const again = async () => { await click('.qz-sections [data-qz="home"]'); await still(); await click('.qz-sections [data-qz="bank"]'); }; model.add(fakeOllama.LARGER); model.asked.length = 0; await again();
  await waitFor("/A larger AI on this computer writes better questions\\. It starts when about 4\\.0 GB of memory is free\\. Now it is 2\\.0 GB\\./.test(document.querySelector('.qp-more')?.textContent || '')", 'the card says what it waits for'); await still(); await evaluate("document.querySelector('.qp-more').open = true"); await shot('7-waits');
  free(6000); model.delay(400); await again(); await waitFor("/one question at a time/.test(document.querySelector('.qp-more')?.textContent || '')", 'the card says how it works'); await still();
  const mine = "window.learningData.subjects('study').then(s => window.learningData.questionsList({ subjectId: s[0].id })).then(all => all.filter(x => x.provenance?.model === 'test-model:4b'))";
  await evaluate("document.querySelector('.qp-more').open = true"); assert.equal(await evaluate("document.querySelector('[data-qz-ai-count]').value"), '5'); await fill('[data-qz-ai-count]', '3'); await click('[data-qz="ai-generate"]');
  await waitFor("/^Writing question 2 of 3 about Genetics notes\\. About 1 minute left\\./.test(document.querySelector('[data-qz-gen-status]')?.textContent || '')", 'how far it is'); await shot('7-writing'); await usable('while it writes'); await click('[data-qz="ai-stop"]');
  await waitFor("!!document.querySelector('.qz-gen-done') && !document.querySelector('.qz-gen.running')", 'stopped', 5000); assert.match(await text('.qz-gen-done'), /^1 written with AI, waiting for your check\./); assert.equal(await count('.qz-gen-done [data-qz="bank-review"]'), 1);
  const [own] = await evaluate(mine); assert.equal(own.type, 'choice'); assert.ok(['understanding', 'application'].includes(own.dimension)); assert.equal(own.review, 'unreviewed'); assert.ok(own.source[0].quote.length > 20);
  await sleep(700); assert.equal((await evaluate(mine)).length, 1, 'nothing comes after Stop'); assert.deepEqual(model.unloaded.map(x => [x.model, x.keep_alive]), [[fakeOllama.LARGER, 0]], 'the memory is given back at once');
  assert.ok(model.asked.length > 2 && model.asked.every(x => x.model === fakeOllama.LARGER && x.keep === '30s' && x.context === 4096 && x.rules === 'whole questions'), JSON.stringify(model.asked));
  await click('[data-qz="ai-generate"]'); await waitFor("/^Writing question 2 of/.test(document.querySelector('[data-qz-gen-status]')?.textContent || '')", 'it writes again'); free(300);
  await waitFor("/^1 written with AI, waiting for your check\\. Stopped so that your computer stays fast: only 0\\.3 GB of memory is free\\. What is written so far is saved\\./.test(document.querySelector('.qz-gen-done')?.textContent || '')", 'the computer runs low', 8000); assert.equal(model.unloaded.length, 2); await shot('7-low');
  model.delay(30); await click('[data-qz="bank-review"]'); await waitFor("!!document.querySelector('.qp-deck')", 'to check'); await still(); await shot('7-written'); await usable('to check');
  await click('.back-btn[data-qz="collapse"]'); await waitFor("!!document.querySelector('.lp-card')", 'back to the path'); await still();
  step('a larger model writes whole questions when there is room, one at a time, with a Stop');

  assert.deepEqual(pageErrors, [], 'no page errors'); assert.deepEqual(outside, [], 'nothing left the computer');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.toast.error')].map(t => t.textContent)"), [], 'no error toasts');
}

const cleanup = () => { if (model) model.close(); try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 500 }); } catch (error) { console.warn(`Test folder left behind: ${error.message}`); } };
run().then(async () => { await stop(); cleanup(); console.log('Learning round smoke test passed.'); })
  .catch(async error => { console.error(error); if (pageErrors.length) console.error(pageErrors.slice(0, 3)); if (diagnostics) console.error(diagnostics.slice(0, 1500)); await shot('failed').catch(() => {}); await stop(); cleanup(); process.exit(1); });
