/* The coding lab (ADR-034): the student writes JavaScript in Perflw, runs it and sees what it does. Rondo walks over a map, lines are
   printed, or a small page comes to life. lab-puzzles.js has the puzzles, lab-runner.js the sealed frame that the code runs in.

   It fills the window like a lesson. learning.js shows html(), then calls mount(); click() and key() get its events. The code of every
   puzzle and what is solved are kept (lab-ipc.js). Every puzzle is open from the start, so nobody is stuck behind one. */
(function () {
  'use strict';
  const PZ = window.PerflwLabPuzzles; const RUN = window.PerflwLabRunner; const MO = window.PerflwMotion; const SND = window.PerflwSound; const SC = window.PerflwScenes;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    x: svg('<path d="m5 5 10 10M15 5 5 15"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'), next: svg('<path d="m8 4.5 5.5 5.5L8 15.5"/>'), back: svg('<path d="M12 4.5 6.5 10l5.5 5.5"/>'), again: svg('<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 3.5v3h3"/>'), code: svg('<path d="m7 6-4 4 4 4M13 6l4 4-4 4"/>'),
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.6 4.2v11.6c0 .6.7 1 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8c-.5-.3-1.2 0-1.2.7z"/></svg>', star: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="m10 2.6 2.2 4.7 5.1.6-3.8 3.5 1 5.1L10 14l-4.5 2.5 1-5.1-3.8-3.5 5.1-.6z"/></svg>',
    flag: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2.5h1.8v15H5zM7.6 3.4h8.2l-2.3 3.4 2.3 3.4H7.6z"/></svg>',
  };
  const LATE = 3000; const SLOW = 12000; const PACE = 300; // ms: the code may run so long; a frame may take so long to open; one step of Rondo
  const N = PZ.ALL.length; let H = null; let after = null;
  let K = null; // what is kept: { at, done, code }
  let S = null; // the puzzle on the screen
  const $ = (s, root = document.querySelector('[data-lab]')) => root && root.querySelector(s);
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const words = text => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
  const puzzle = () => PZ.ALL[S.at]; const isDone = p => Boolean(K && K.done[p.id]); const doneCount = () => PZ.ALL.filter(isDone).length;
  const pieces = p => [...p.blocks, ...p.extra];

  // ───────── what is kept
  let loading = null; let timer = 0;
  function load() { if (K) return Promise.resolve(K); loading = loading || window.learningData.labGet({}).then(kept => { K = kept; return K; }).finally(() => { loading = null; }); return loading; }
  const written = () => (puzzle().mode === 'order' ? JSON.stringify(S.order) : S.code);
  function save({ done = false } = {}) {
    clearTimeout(timer); timer = 0; if (!S) return; const { id } = puzzle(); const code = written(); if (code.length > RUN.LIMITS.code) { H.toast('This code is too long to keep.', { error: true }); return; }
    K.code[id] = code; K.at = id; if (done && !K.done[id]) K.done[id] = 'now';
    window.learningData.labSave({ id, code, ...(done ? { done } : {}) }).catch(error => H.toast(error.message || 'Your code could not be saved.', { error: true }));
  }
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 900); };

  function open(at) {
    const p = PZ.ALL[at]; const kept = K.code[p.id]; stop(); S = { at, code: p.code || '', order: [], hints: 0, tries: 0, state: 'ready', report: null, marked: 0, run: 0, frame: null, solved: false };
    if (p.mode === 'order') { try { const own = JSON.parse(kept || '[]'); const n = pieces(p).length; if (Array.isArray(own) && own.every((x, i) => Number.isInteger(x) && x >= 0 && x < n && own.indexOf(x) === i)) S.order = own; } catch { /* begins empty */ } } else if (typeof kept === 'string') S.code = kept;
  }
  function begin() { const last = PZ.ALL.findIndex(p => p.id === K.at); const next = PZ.ALL.findIndex(p => !isDone(p)); open(last >= 0 && !isDone(PZ.ALL[last]) ? last : Math.max(0, next)); }

  // ───────── the page
  const LOOK = { write: 'Write it', fix: 'Fix it', order: 'Put it in order' };
  /* The blocks lie in an order that is never the right one and always the same. */
  const pileOf = p => { const n = pieces(p).length; const jump = [5, 3, 7, 2].find(j => { let a = n; let b = j; while (b) [a, b] = [b, a % b]; return a === 1 && j < n; }) || 1; return pieces(p).map((_, i) => (i * jump + 2) % n); };
  const blockHtml = (p, i, where) => `<button class="lab-block" type="button" draggable="true" data-lab-do="${where}" data-v="${i}"><code>${window.PerflwRender.highlight(pieces(p)[i], 'js')}</code></button>`;
  function orderHtml(p) {
    const left = pileOf(p).filter(i => !S.order.includes(i));
    return `<div class="lab-order"><div class="lab-lane" data-lab-lane="program"><h2>Your program</h2>${S.order.map(i => blockHtml(p, i, 'out')).join('') || '<p class="lab-none">Click a block, or drag it here.</p>'}</div>
      <div class="lab-lane pile" data-lab-lane="pile"><h2>Blocks</h2>${left.map(i => blockHtml(p, i, 'in')).join('') || '<p class="lab-none">All blocks are placed.</p>'}</div></div>`;
  }
  const editorHtml = () => `<div class="lab-edit" data-lab-edit><div class="lab-lines" aria-hidden="true" data-lab-lines></div><div class="lab-code"><pre aria-hidden="true" data-lab-paint></pre><textarea data-lab-input spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" maxlength="${RUN.LIMITS.code}" aria-label="Your code. Escape leaves the editor">${esc(`\n${S.code}`)}</textarea></div></div>`;
  function mapHtml(p) {
    const cell = c => (c === '#' ? '<i class="wall"></i>' : `<i class="floor${c === 'G' ? ' goal' : ''}">${c === 'G' ? ICON.flag : c === '*' ? `<b>${ICON.star}</b>` : ''}</i>`);
    return `<div class="lab-map" data-lab-map role="img" aria-label="Rondo on a map with a flag${p.map.join('').includes('*') ? ' and stars' : ''}"><div class="lab-tiles">${p.map.map(row => row.split('').map(cell).join('')).join('')}</div><div class="lab-rondo" data-lab-rondo><span class="lab-way" data-lab-way></span>${SC ? SC.actor('ask', 'wave', { on: 'data-lab-do' }) : ''}</div></div>`;
  }
  const stageHtml = p => (p.kind === 'world' ? mapHtml(p) : p.kind === 'page' ? '<div class="lab-page" data-lab-page><p class="lab-none">Press Run and your page comes to life here.</p></div>' : '');
  function checksHtml(p) {
    const r = S.report; return `<h2>${S.solved ? 'Solved' : 'To solve it'}</h2><ul>${p.checks.map((c, i) => { const own = r && r.results[i]; const how = !own ? '' : own.ok ? 'ok' : 'no'; return `<li class="${how}"><i>${how === 'ok' ? ICON.check : how === 'no' ? ICON.x : ''}</i><span>${esc(c.say)}${own && !own.ok && own.got && c.call ? `<small>Yours gives ${esc(own.got)}</small>` : ''}</span><span class="sr-only">${how === 'ok' ? ', done' : how === 'no' ? ', not yet' : ''}</span></li>`; }).join('')}</ul>`;
  }
  const hintsHtml = p => `${p.hints.slice(0, S.hints).map((h, i) => `<p class="lab-hint"><b>Hint ${i + 1}</b>${words(h)}</p>`).join('')}${S.hints < p.hints.length && !S.solved ? `<button class="link-btn" type="button" data-lab-do="hint">${S.hints ? 'One more hint' : 'Give me a hint'}</button>` : ''}`;
  function outHtml(p) {
    const r = S.report; const lines = r ? r.out : []; const bad = S.trouble || (r && r.problem ? RUN.inWords(r.problem.message) : '');
    const error = bad ? `<p class="lab-bad">${S.marked ? `<b>Line ${S.marked}</b> ` : ''}${esc(bad)}</p>` : '';
    if (p.kind !== 'print' && !lines.length && !error) return '';
    return `<h2>${p.kind === 'print' || lines.length ? 'What it prints' : 'What happened'}</h2>${error}${lines.length ? `<pre>${lines.map(esc).join('\n')}</pre>` : error ? '' : `<p class="lab-none">${r ? 'It printed nothing.' : 'Press Run to see it.'}</p>`}`;
  }
  function footHtml() {
    const busy = S.state === 'running'; const won = S.solved; const last = S.at === N - 1; const p = puzzle();
    return `<div class="lr-do"><button class="btn btn-quiet" type="button" data-lab-do="reset" title="Begin this puzzle again">${ICON.again}Start over</button></div><p class="lr-tip" data-lab-tip>${won ? 'It works.' : p.mode === 'order' ? 'Click a block to place it, click it again to take it out.' : 'Ctrl+Enter runs your code.'}</p>
      <div class="lr-do"><button class="btn${won ? ' btn-quiet' : ''}" type="button" data-lab-do="run"${busy ? ' disabled' : ''}>${ICON.play}${busy ? 'Running…' : won ? 'Run again' : 'Run'}</button>${won ? `<button class="btn" type="button" data-lab-do="${last ? 'leave' : 'next'}" data-lab-next>${last ? 'Back to Learning' : 'Next puzzle'}${ICON.next}</button>` : ''}</div>`;
  }
  const dotsHtml = () => PZ.ALL.map((p, i) => `<button type="button" data-lab-do="to" data-v="${i}" class="${isDone(p) ? 'on' : ''}${i === S.at ? ' now' : ''}${p.n === 1 && i ? ' first' : ''}" aria-label="${esc(p.title)}${isDone(p) ? ', solved' : ''}" title="${esc(p.title)}"${i === S.at ? ' aria-current="step"' : ''}><i></i></button>`).join('');
  const bodyHtml = () => {
    const p = puzzle(); return `<div class="lab-body k-${p.kind}" data-lab-body><section class="lab-task" aria-label="The puzzle"><p class="lr-kicker">${esc(p.group)}<span>${p.n} of ${p.of}</span></p><h1 tabindex="-1" data-lab-title>${esc(p.title)}</h1>${p.task.map(t => `<p>${words(t)}</p>`).join('')}
        <div class="lab-checks" data-lab-checks>${checksHtml(p)}</div><div class="lab-hints" data-lab-hints>${hintsHtml(p)}</div></section>
      <section class="lab-work" aria-label="${LOOK[p.mode]}" data-lab-work>${p.mode === 'order' ? orderHtml(p) : editorHtml()}</section>
      <section class="lab-see" aria-label="What your code does">${stageHtml(p)}<div class="lab-out" data-lab-out>${outHtml(p)}</div></section></div>`;
  };
  function html() {
    if (!S) return '';
    return `<div class="ln-root lr ll lab" data-lab data-tone="3"><header class="lr-top focus-bar"><button class="icon-btn lr-x" type="button" data-lab-do="leave" aria-label="Close the coding lab" title="Close. Your code is kept (Esc)">${ICON.x}</button><nav class="ll-dots" aria-label="Puzzles" data-lab-dots>${dotsHtml()}</nav><span class="lr-count" data-lab-count></span></header>
      ${bodyHtml()}<footer class="lr-foot ll-foot"><div class="lr-foot-in" data-lab-foot>${footHtml()}</div></footer><div class="lab-sealed" data-lab-sealed aria-hidden="true"></div></div>`;
  }

  // ───────── the editor: a plain text field over the same text in colors
  function paintCode() {
    const input = $('[data-lab-input]'); if (!input) return; const code = input.value;
    $('[data-lab-paint]').innerHTML = `${window.PerflwRender.highlight(code, 'js')}\n`;
    $('[data-lab-lines]').innerHTML = code.split('\n').map((_, i) => `<i${S.marked === i + 1 ? ' class="bad"' : ''}>${i + 1}</i>`).join(''); follow();
  }
  function follow() { const input = $('[data-lab-input]'); if (!input) return; $('[data-lab-paint]').style.transform = `translate(${-input.scrollLeft}px, ${-input.scrollTop}px)`; $('[data-lab-lines]').style.transform = `translateY(${-input.scrollTop}px)`; }
  /* Through the browser's own editing, so Ctrl+Z takes it back. */
  const insert = text => document.execCommand('insertText', false, text);
  const PAIR = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
  function typing(event, input) {
    const { selectionStart: a, selectionEnd: b, value } = input; const before = value.slice(0, a); const line = before.slice(before.lastIndexOf('\n') + 1); const next = value[b] || ''; const prev = value[a - 1] || '';
    if (event.key === 'Tab') {
      if (!event.shiftKey) { insert('  '); return true; } const from = a - line.length; const spaces = /^ {1,2}/.exec(value.slice(from)); if (spaces) { input.setSelectionRange(from, from + spaces[0].length); document.execCommand('delete'); input.setSelectionRange(Math.max(from, a - spaces[0].length), Math.max(from, a - spaces[0].length)); } return true;
    }
    if (event.key === 'Enter') {
      const pad = /^ */.exec(line)[0]; const opens = /[{([]\s*$/.test(line); insert(`\n${pad}${opens ? '  ' : ''}`);
      if (opens && /[})\]]/.test(next)) { insert(`\n${pad}`); const at = a + 1 + pad.length + 2; input.setSelectionRange(at, at); } return true;
    }
    if (event.key === '}' && a === b && /^ {2,}$/.test(line)) { input.setSelectionRange(a - 2, a); insert('}'); return true; }
    if (a === b && next === event.key && /[)\]}"'`]/.test(event.key)) { input.setSelectionRange(a + 1, a + 1); return true; }
    if (PAIR[event.key] && (a !== b || (!/[\w"'`]/.test(next) && !(/["'`]/.test(event.key) && /[\w"'`]/.test(prev))))) { insert(`${event.key}${value.slice(a, b)}${PAIR[event.key]}`); input.setSelectionRange(a + 1, b + 1); return true; }
    if (event.key === 'Backspace' && a === b && PAIR[prev] && PAIR[prev] === next) { input.setSelectionRange(a - 1, a + 1); document.execCommand('delete'); return true; }
    return false;
  }

  // ───────── running
  function stop() { if (!S) return; clearTimeout(S.watch); S.run += 1; if (S.frame) { S.frame.remove(); S.frame = null; } if (S.live) { S.live.remove(); S.live = null; } }
  const frameOf = (host, doc, title) => {
    const frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('referrerpolicy', 'no-referrer'); frame.setAttribute('title', title); frame.src = 'perflw-sandbox://frame/'; frame.labDoc = doc; host.append(frame); return frame;
  };
  let runs = 0;
  const codeOf = p => (p.mode === 'order' ? S.order.map(i => pieces(p)[i]).join('\n') : S.code);
  function run() {
    if (!S || S.state === 'running') return; const p = puzzle(); stop(); save(); runs += 1; const id = runs;
    Object.assign(S, { state: 'running', id, report: null, trouble: '', marked: 0, tries: S.tries + 1, solved: false }); if (p.kind === 'world') place(p, startOf(p), false); parts();
    const host = $('[data-lab-sealed]'); S.frame = frameOf(host, RUN.documentOf(p, codeOf(p), { run: id }), 'Your code');
    S.watch = setTimeout(() => late('The sealed frame did not open. Try again.'), SLOW);
  }
  function late(text) { if (!S || S.state !== 'running') return; if (S.frame) S.frame.remove(); S.frame = null; S.trouble = text; S.state = 'ready'; if (SND) SND.play('wrong'); parts(); say(text); }
  window.addEventListener('message', event => {
    if (!S || !event.data || typeof event.data !== 'object') return; const m = event.data; const frame = [S.frame, S.live].find(f => f && f.contentWindow === event.source); if (!frame) return;
    if (m.type === 'ready' && frame.labDoc) {
      frame.contentWindow.postMessage({ type: 'render', html: frame.labDoc }, '*'); frame.labDoc = '';
      // The time counts from here: a message that the code's own page sends first would wait behind a loop without end.
      if (frame === S.frame) { clearTimeout(S.watch); S.watch = setTimeout(() => late('This code did not come to an end, so Perflw stopped it. Does a loop go on forever?'), LATE); } return;
    }
    if (frame !== S.frame || m.lab !== S.id || S.state !== 'running') return;
    if (m.type === 'end') { clearTimeout(S.watch); frame.remove(); S.frame = null; finish(RUN.cleaned(m, puzzle())); }
  });
  /* The code is through. Rondo walks first, then the checks tell how it went. */
  async function finish(report) {
    const mine = S; const { run: turn } = S; const p = puzzle(); const lines = p.mode === 'order' ? 0 : S.code.split('\n').length;
    if (p.kind === 'world') { await walk(p, report.steps, () => S === mine && S.run === turn); if (S !== mine || S.run !== turn) return; }
    S.report = report; S.state = 'ready'; S.marked = report.problem && lines ? Math.min(Math.max(report.problem.line, 0), lines) : 0; S.solved = report.results.every(r => r.ok);
    if (p.kind === 'page' && !report.problem) live(p);
    const first = S.solved && !isDone(p); if (S.solved) save({ done: true }); parts(); marks();
    const rondo = $('[data-lab-rondo] .sc-who');
    if (S.solved) {
      if (SND) SND.play(first ? 'win' : 'right'); if (rondo) SC.play(rondo, ['cheer', 'clap']); const next = $('[data-lab-next]'); if (next) next.focus({ preventScroll: true });
      const RD = window.PerflwLearningRound; const title = $('.lab-checks h2'); if (first && RD && title && !MO.reduced()) RD.sparks(title, 24, 2, $('[data-lab-body]').closest('[data-lab]')); say('Solved. It works.');
      if (first && doneCount() === N) H.toast('You solved every puzzle in the coding lab.');
    } else { if (SND) SND.play('wrong'); if (rondo) SC.play(rondo, ['scratch', 'wave']); const open = report.results.filter(r => !r.ok).length; say(report.problem ? RUN.inWords(report.problem.message) : `Not yet: ${open} of ${p.checks.length} still open.`); }
  }
  /* The student's own page, to use. */
  function live(p) {
    const host = $('[data-lab-page]'); if (!host) return; host.textContent = ''; const css = getComputedStyle(document.documentElement); const color = name => css.getPropertyValue(name).trim();
    S.live = frameOf(host, RUN.documentOf(p, codeOf(p), { run: S.id, live: true, look: { scheme: document.documentElement.dataset.mode === 'light' ? 'light' : 'dark', back: color('--deep'), text: color('--text'), line: color('--edge'), card: color('--card'), main: color('--text'), ink: color('--ink') } }), 'Your page');
  }

  // ───────── the map
  const startOf = p => { const y = p.map.findIndex(row => row.includes('S')); return { x: p.map[y].indexOf('S'), y, way: 0 }; };
  function place(p, at, reset = true) {
    const map = $('[data-lab-map]'); if (!map) return; const cols = p.map[0].length; const rows = p.map.length; const see = map.parentElement; const size = Math.max(26, Math.min(76, Math.floor((see.clientWidth - 40) / cols), Math.floor((see.clientHeight * 0.62) / rows)));
    map.style.setProperty('--tile', `${size}px`); map.style.setProperty('--cols', cols); if (reset === false) map.querySelectorAll('b.gone').forEach(b => b.classList.remove('gone')); stand(at);
  }
  function stand(at) { const who = $('[data-lab-rondo]'); if (!who) return; S.spot = at; who.style.setProperty('--x', at.x); who.style.setProperty('--y', at.y); $('[data-lab-way]').style.rotate = `${at.turn === undefined ? at.way * 90 : at.turn}deg`; }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function walk(p, steps, same) {
    const still = MO.reduced(); const pace = Math.max(70, Math.min(PACE, 5200 / Math.max(1, steps.length))); const map = $('[data-lab-map]'); if (!map) return; map.style.setProperty('--pace', `${Math.round(pace * 0.85)}ms`); const cols = p.map[0].length; const tiles = map.querySelectorAll('.lab-tiles > i'); let turn = 0; let way = 0;
    for (const s of steps) {
      let by = (s.way - way + 4) % 4; if (by === 3) by = -1; turn += by * 90; way = s.way; stand({ x: s.x, y: s.y, way, turn });
      if (s.do === 'pick') { const b = tiles[s.y * cols + s.x].querySelector('b'); if (b) b.classList.add('gone'); if (SND) SND.play('snug'); }
      if (s.do === 'bump' && !still) $('[data-lab-rondo]').animate([0, 0.22, -0.06, 0].map(k => ({ translate: `calc(var(--tile) * ${k * [1, 0, -1, 0][way]}) calc(var(--tile) * ${k * [0, 1, 0, -1][way]})` })), { duration: 320, easing: 'ease-out' });
      if (!still) { await wait(s.do === 'bump' ? 340 : pace); if (!same()) return; }
    }
  }

  // ───────── painting what changed
  function parts() {
    const p = puzzle(); const set = (name, text) => { const box = $(`[data-lab-${name}]`); if (box) box.innerHTML = text; }; const held = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.labDo === 'run';
    set('checks', checksHtml(p)); set('hints', hintsHtml(p)); set('out', outHtml(p)); set('foot', footHtml()); if (held) { const b = $('[data-lab-do="run"]'); if (b) b.focus({ preventScroll: true }); } paintCode();
  }
  function marks() { const box = $('[data-lab-dots]'); if (box) box.innerHTML = dotsHtml(); const count = $('[data-lab-count]'); if (count) count.innerHTML = `<small>${doneCount()} of ${N} solved</small>`; }
  function mount() {
    if (!S) return; const root = $('[data-lab-body]').closest('[data-lab]');
    if (!root.labReady) {
      root.labReady = true;
      root.addEventListener('input', event => { const t = event.target; if (!t.matches('[data-lab-input]')) return; event.stopPropagation(); S.code = t.value; S.marked = 0; paintCode(); saveSoon(); });
      root.addEventListener('scroll', event => { if (event.target.matches && event.target.matches('[data-lab-input]')) follow(); }, true);
      drag(root);
    }
    marks(); arrive();
  }
  function arrive() { const p = puzzle(); paintCode(); if (p.kind === 'world') place(p, startOf(p)); const input = $('[data-lab-input]'); if (input) { input.focus({ preventScroll: true }); const at = input.value.length; const gap = /\n {2,}(?=\n)/.exec(input.value); const spot = gap ? gap.index + gap[0].length : at; input.setSelectionRange(spot, spot); } else { const title = $('[data-lab-title]'); if (title) title.focus({ preventScroll: true }); } }
  function go(to) {
    if (!S || to < 0 || to >= N || to === S.at) return; const way = to > S.at ? 1 : -1; save(); open(to); const old = $('[data-lab-body]'); const box = document.createElement('div'); box.innerHTML = bodyHtml(); const body = box.firstElementChild; old.replaceWith(body); $('[data-lab-foot]').innerHTML = footHtml(); marks(); arrive();
    if (SND) SND.play(way > 0 ? 'flow' : 'page'); if (!MO.reduced()) body.animate([{ opacity: 0, transform: `translateX(${40 * way}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); say(`${puzzle().title}. ${puzzle().task.join(' ').replace(/`/g, '')}`);
  }
  function reset() { const p = puzzle(); stop(); Object.assign(S, { code: p.code || '', order: [], report: null, trouble: '', marked: 0, state: 'ready', solved: false }); const { hints } = S; const box = document.createElement('div'); box.innerHTML = bodyHtml(); $('[data-lab-body]').replaceWith(box.firstElementChild); S.hints = hints; $('[data-lab-foot]').innerHTML = footHtml(); save(); arrive(); }

  // ───────── the blocks
  function sort(order, focus = null) {
    stop(); S.order = order; S.state = 'ready'; S.report = null; S.solved = false; S.trouble = ''; $('[data-lab-work]').innerHTML = orderHtml(puzzle()); parts(); if (puzzle().kind === 'world') place(puzzle(), startOf(puzzle()), false); saveSoon(); if (SND) SND.play('snug');
    if (focus !== null) { const b = $(`.lab-block[data-v="${focus}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  function drag(root) {
    let held = null; const laneOf = e => e.target.closest && e.target.closest('[data-lab-lane]');
    root.addEventListener('dragstart', e => { const b = e.target.closest && e.target.closest('.lab-block'); if (!b) return; e.stopPropagation(); held = Number(b.dataset.v); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); requestAnimationFrame(() => b.classList.add('held')); });
    root.addEventListener('dragover', e => { if (held === null) return; e.stopPropagation(); const lane = laneOf(e); root.querySelectorAll('.lab-lane.over').forEach(l => l.classList.toggle('over', l === lane)); if (!lane) return; e.preventDefault(); lane.classList.add('over'); });
    root.addEventListener('drop', e => {
      const lane = laneOf(e); if (held === null || !lane) return; e.preventDefault(); e.stopPropagation(); const rest = S.order.filter(i => i !== held); const it = held; held = null;
      if (lane.dataset.labLane === 'pile') { sort(rest, it); return; } const under = [...lane.querySelectorAll('.lab-block')].filter(b => Number(b.dataset.v) !== it); let at = under.findIndex(b => { const r = b.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }); if (at < 0) at = rest.length; rest.splice(at, 0, it); sort(rest, it);
    });
    root.addEventListener('dragend', () => { held = null; root.querySelectorAll('.held, .over').forEach(b => b.classList.remove('held', 'over')); });
  }

  // ───────── clicks and keys
  function close() { save(); stop(); S = null; after.leave(); }
  function click(event) {
    if (!S) return false; const b = event.target.closest('[data-lab-do]'); if (!b) return Boolean(event.target.closest('[data-lab]')); const v = Number(b.dataset.v);
    switch (b.dataset.labDo) {
      case 'run': run(); break;
      case 'next': go(S.at + 1); break;
      case 'to': go(v); break;
      case 'hint': { S.hints += 1; $('[data-lab-hints]').innerHTML = hintsHtml(puzzle()); const own = $('.lab-hint:last-of-type'); if (own) { say(own.textContent); own.scrollIntoView({ block: 'nearest' }); if (!MO.reduced()) own.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); } const more = $('[data-lab-do="hint"]'); if (more) more.focus({ preventScroll: true }); break; }
      case 'in': sort([...S.order, v], v); break;
      case 'out': sort(S.order.filter(i => i !== v), v); break;
      case 'reset': reset(); break;
      case 'poke': SC.poke(b); break;
      case 'leave': close(); break;
      default: break;
    }
    return true;
  }
  function key(event) {
    if (!S || !$('[data-lab-body]')) return false; const take = () => { event.preventDefault(); event.stopPropagation(); return true; }; const input = event.target.matches && event.target.matches('[data-lab-input]') ? event.target : null;
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { run(); return take(); }
    if (event.key === 'Escape') { if (input) { const b = $('[data-lab-do="run"]'); if (b) b.focus(); } else close(); return take(); }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
    if (input && typing(event, input)) return take();
    return false;
  }
  window.addEventListener('resize', () => { if (S && $('[data-lab-map]') && S.spot) { place(puzzle(), S.spot); } });

  // ───────── its card on the Learning page
  function cardHtml() {
    const n = doneCount(); const dots = PZ.GROUPS.map(g => `<span>${g.puzzles.map(p => `<i class="${isDone(p) ? 'on' : ''}"></i>`).join('')}</span>`).join('');
    return `<h2 class="lp-h">Practice</h2><button class="lab-card" type="button" data-ln="lab" data-tone="3"><span class="lab-card-i">${ICON.code}</span><span class="lab-card-t"><strong>Coding lab</strong><span>Write JavaScript, run it and watch what it does.</span></span><span class="lab-card-n"><span class="lab-card-d" aria-hidden="true">${dots}</span><small>${n === N ? 'All puzzles solved' : n ? `${n} of ${N} solved` : `${N} puzzles`}</small></span></button>`;
  }

  window.PerflwLab = {
    init: (helpers, hooks) => { H = helpers; after = hooks; }, load, begin, html, mount, click, key, cardHtml,
    active: () => Boolean(S), playing: () => Boolean(S), subjectId: () => null, at: () => (S ? { id: puzzle().id, state: S.state, solved: S.solved } : null),
    forget: () => { if (S) { save(); stop(); } S = null; }, settle: () => { if (S) { save(); stop(); } S = null; }, reset: () => { clearTimeout(timer); stop(); S = null; K = null; },
  };
})();
