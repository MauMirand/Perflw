/* The coding lab (ADR-034): the student writes JavaScript in Perflw, runs it and sees what it does. It fills the window like a lesson.
   learning.js shows html(), then calls mount(); click() and key() get its events.

   The parts: lab-puzzles.js (the puzzles, data only), lab-runner.js (what runs in the sealed frame, and reading its report), lab-editor.js
   (the text field), lab-stage.js (what the code does, one stage per kind of puzzle), lab-ipc.js (what is kept). This file holds the
   puzzle on the screen and leads it through its states:

     ready    the student writes                running  the code is in the sealed frame, nothing is known yet
     playing  its steps are shown, one by one   paused   the same, but the student steps or drags through them
     told     the checks and the coach have said how it went; an edit leads back to ready

   Every puzzle is open from the start, so nobody is stuck behind one. */
(function () {
  'use strict';
  const PZ = window.PerflwLabPuzzles; const RUN = window.PerflwLabRunner; const STAGE = window.PerflwLabStage; const ED = window.PerflwLabEditor; const MO = window.PerflwMotion; const SND = window.PerflwSound; const SC = window.PerflwScenes; const LI = window.PerflwListen; const PL = window.PerflwLabPlaces;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    x: svg('<path d="m5 5 10 10M15 5 5 15"/>'), plus: svg('<path d="M10 4.5v11M4.5 10h11"/>'), bin: svg('<path d="M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6"/>'), star: svg('<path d="m10 3.4 2 4.2 4.6.6-3.4 3.2.9 4.6-4.1-2.3L5.9 16l.9-4.6L3.4 8.2 8 7.6z"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'), next: svg('<path d="m8 4.5 5.5 5.5L8 15.5"/>'), again: svg('<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 3.5v3h3"/>'), code: svg('<path d="m7 6-4 4 4 4M13 6l4 4-4 4"/>'), all: svg('<rect x="3.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="3.5" y="11.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="11.5" width="5" height="5" rx="1.4"/>'),
    step: svg('<path d="M5 4.8v10.4l7-5.2zM15 4.8v10.4"/>'), ear: svg('<path d="M4 8v4h2.8L11 15.5v-11L6.8 8z"/><path d="M13.6 7.6a3.6 3.6 0 0 1 0 4.8M15.8 5.4a6.6 6.6 0 0 1 0 9.2"/>'), pause: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="3.6" height="12" rx="1"/><rect x="11.4" y="4" width="3.6" height="12" rx="1"/></svg>',
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.6 4.2v11.6c0 .6.7 1 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8c-.5-.3-1.2 0-1.2.7z"/></svg>',
  };
  const LATE = 3000; const SLOW = 12000; const BEAT = 2500; const ENDING = 1500; let stopped = 0; // ms: the code may run so long; a frame may take so long to open; how often the student's page is asked if it still answers; how long a stopped loop may take to be gone
  const BRUSHES = [['#', 'Wall'], ['.', 'Floor'], ['*', 'Star'], ['S', 'Start'], ['G', 'Flag']];
  const PACE = 380; const SPEEDS = [1, 2, 0.5]; const N = PZ.ALL.length;
  let H = null; let after = null;
  let K = null; let owner = 0; // what is kept, { at, done, code }, and whose it is: a sign-out while it loads must not mix two accounts
  let S = null; // what is on the screen: a puzzle, or { hub: true }
  let speed = 1;
  const root = () => document.querySelector('[data-lab]'); const $ = s => { const r = root(); return r && r.querySelector(s); };
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const words = text => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>'); const spoken = text => text.replace(/`/g, '');
  const puzzle = () => (S.own ? PZ.ownPuzzle(S.own, S.side) : PZ.EVERY[S.at]); const stage = () => STAGE.kinds[puzzle().kind]; const isDone = p => Boolean(K && K.done[p.id]); const doneCount = () => PZ.ALL.filter(isDone).length; const indexOf = id => PZ.EVERY.findIndex(p => p.id === id);
  const pieces = p => [...p.blocks, ...p.extra]; const swapIn = (el, frames, ms = 240) => { if (el && !MO.reduced()) el.animate(frames, { duration: ms, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); };

  // ───────── what is kept
  let loading = null; let timer = 0;
  function load() {
    if (K) return Promise.resolve(K); if (loading) return loading; const mine = owner; const work = window.learningData.labGet({}).then(kept => { if (mine === owner) K = kept; return kept; }).finally(() => { if (loading === work) loading = null; }); loading = work; return work;
  }
  const written = () => (puzzle().mode === 'order' ? JSON.stringify(S.order) : S.code);
  function save({ done = false } = {}) {
    clearTimeout(timer); timer = 0; if (S && S.own) { saveOwn(); return; } if (!S || S.hub || S.again || !K) return; const { id } = puzzle(); const code = written(); if (!done && K.at === id && K.code[id] === code) return;
    K.code[id] = code; K.at = id; if (done && !K.done[id]) K.done[id] = new Date().toISOString();
    window.learningData.labSave({ id, code, ...(done ? { done } : {}) }).catch(error => H.toast(error.message || 'Your code could not be saved.', { error: true }));
  }
  /* One of the student's own things. It is in K.mine already; this writes it down when it changed. */
  function saveOwn() {
    const { own } = S; own.code = S.code; const text = JSON.stringify(own); if (text === S.ownKept) return; S.ownKept = text; const mine = S;
    window.learningData.labOwn({ item: { ...own } }).catch(error => { mine.ownKept = ''; H.toast(error.message || 'Your idea could not be saved.', { error: true }); });
  }
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 900); };
  window.addEventListener('pagehide', () => save());

  /* A step of a project begins with the student's own code of the step before. */
  const startCode = p => (p.from && K && K.done[p.from] && K.code[p.from]) || p.code || '';
  const due = () => (K ? PZ.dueNow(K, Date.now()) : []);
  const fresh = (at, p = PZ.EVERY[at]) => ({ at, own: null, side: 'code', brush: '#', spot: [0, 0], idea: -1, ownKept: '', again: false, peeked: false, days: 0, code: startCode(p), order: [], state: 'ready', hint: 0, told: 0, report: null, trace: [], k: 0, settled: false, solved: false, trouble: '', bad: 0, said: null, id: 0, frame: null, live: null, watch: 0, clock: 0, beat: 0 });
  /* `again`: a solved puzzle from its start and without help. The code that is kept stays as it is. */
  function open(at, { again = false } = {}) {
    halt(); const p = PZ.EVERY[at]; const kept = K.code[p.id]; S = fresh(at); S.again = again; if (again) return; if (typeof kept !== 'string') return; if (p.mode !== 'order') { S.code = kept; return; }
    try { const own = JSON.parse(kept); const n = pieces(p).length; if (Array.isArray(own) && own.every((x, i) => Number.isInteger(x) && x >= 0 && x < n && own.indexOf(x) === i)) S.order = own; } catch { /* begins empty */ }
  }
  function openOwn(item) { halt(); S = fresh(-1, item); S.own = item; S.ownKept = JSON.stringify(item); }
  /* A new thing of the student's own, from a beginning or from a puzzle. */
  function make(from) {
    const item = PZ.cleanOwn({ id: `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, solved: false, ...from }); if (!item) return; save(); K.mine = [item, ...(K.mine || [])]; openOwn(item); S.ownKept = ''; saveOwn(); repaint(1); if (SND) SND.play('flow'); say(`${item.title}. Yours to change.`);
  }
  function removeOwn() {
    const { own } = S; clearTimeout(timer); const at = K.mine.indexOf(own); own.code = S.code; halt(); K.mine = K.mine.filter(x => x !== own); S = { hub: true, won: '' }; repaint(0);
    const gone = window.learningData.labOwnRemove({ id: own.id }).catch(error => { K.mine.splice(at, 0, own); if (S && S.hub) repaint(0); H.toast(error.message || 'It could not be deleted.', { error: true }); });
    H.toast(`“${own.title}” is deleted.`, { action: { label: 'Undo', run: () => gone.then(() => window.learningData.labOwn({ item: { ...own } })).then(() => { if (!K.mine.includes(own)) K.mine.splice(at, 0, own); if (S && S.hub) repaint(0); }).catch(error => H.toast(error.message, { error: true })) } });
  }
  const goOn = () => { const last = indexOf(K.at); const from = last >= 0 && last < N ? last : 0; const next = PZ.ALL.findIndex((p, i) => i >= from && !isDone(p)); return next >= 0 ? next : PZ.ALL.findIndex(p => !isDone(p)); }; // on from where the student is, then what was left out
  function begin() { const at = goOn(); if (at >= 0 && !due().length) open(at); else S = { hub: true, won: '' }; }

  // ───────── the page of all puzzles
  function hubHtml() {
    const n = doneCount(); const at = goOn(); const next = at >= 0 ? PZ.EVERY[at] : null;
    const card = p => { const i = indexOf(p.id); return `<button class="lab-tile${isDone(p) ? ' done' : ''}${next && next.id === p.id ? ' next' : ''}" type="button" data-lab-do="to" data-v="${i}"><i>${isDone(p) ? ICON.check : p.free ? ICON.code : p.n || ''}</i><span>${esc(p.title)}</span></button>`; };
    const group = (title, about, list) => `<section class="lab-group"><header><h2>${esc(title)}</h2><p>${esc(about)}</p></header><div class="lab-grid">${list.map(card).join('')}</div></section>`;
    const back = due(); const again = back.length ? `<section class="lab-again"><div><h2>Do you still know it?</h2><p>${back.length === 1 ? 'One puzzle is back' : `${back.length} puzzles are back`}. Solve ${back.length === 1 ? 'it' : 'them'} again from the start, without hints. ${back.length === 1 ? 'It comes' : 'They come'} back later each time you know ${back.length === 1 ? 'it' : 'them'}.</p></div><button class="btn btn-quiet" type="button" data-lab-do="again">Repeat ${back.length}</button></section>` : '';
    const tile = (what, v, icon, title, kind) => `<button class="lab-tile ${kind}" type="button" data-lab-do="${what}" data-v="${esc(v)}"><i>${icon}</i><span>${esc(title)}</span></button>`;
    const ideas = `<section class="lab-group lab-ideas"><header><h2>Your ideas</h2><p>Make something of your own. No task, no wrong answer</p></header><div class="lab-grid">${Object.entries(PZ.MAKE).map(([kind, m]) => tile('make', kind, ICON.plus, m.name, 'make')).join('')}${(K.mine || []).map(x => tile('mine', x.id, x.solved ? ICON.check : ICON.code, x.title, x.solved ? 'done' : '')).join('')}${PZ.FREE.map(card).join('')}</div></section>`;
    return `<div class="lab-hub" data-lab-body><div class="lab-hub-in"><header class="lab-hub-top"><div><p class="lr-kicker">Coding lab</p><h1 tabindex="-1" data-lab-title>${esc(S.won || (n === N ? 'You solved every puzzle' : n ? 'Go on where you were' : 'Learn to code by doing it'))}</h1><p class="lab-hub-line">${n === N ? 'Now make your own, or play any of them again.' : `${n} of ${N} solved.${next ? ` Next: ${esc(next.title)}.` : ''}`}</p>${next ? `<button class="btn lab-go" type="button" data-lab-do="to" data-v="${at}" data-lab-next>${ICON.play}${n ? 'Go on' : 'Start'}</button>` : ''}</div><div class="lab-hub-art" aria-hidden="true">${SC.actor('ask', S.won || n === N ? 'cheer' : 'wave', { on: 'data-lab-do' })}${SC.actor('tell', S.won ? 'clap' : 'show', { on: 'data-lab-do' })}</div></header>
      ${again}${ideas}${PZ.GROUPS.map((g, i) => (g.deep && !PZ.GROUPS[i - 1].deep ? '<p class="lab-deep">Deeper: when the basics feel easy</p>' : '') + group(g.title, g.about, PZ.ALL.filter(p => p.groupAt === i))).join('')}</div></div>`;
  }

  // ───────── the page of one puzzle
  /* The blocks lie in an order that is never the right one and always the same. */
  const pileOf = p => { const n = pieces(p).length; const jump = [5, 3, 7, 2].find(j => { let a = n; let b = j; while (b) [a, b] = [b, a % b]; return a === 1 && j < n; }) || 1; return pieces(p).map((_, i) => (i * jump + 2) % n); };
  const blockHtml = (p, i, where) => `<button class="lab-block" type="button" draggable="true" data-lab-do="${where}" data-v="${i}"><code>${window.PerflwRender.highlight(pieces(p)[i], 'js')}</code></button>`;
  function orderHtml(p) {
    const left = pileOf(p).filter(i => !S.order.includes(i));
    return `<div class="lab-order"><div class="lab-lane program" data-lab-lane="program"><h2>Your program</h2>${S.order.map(i => blockHtml(p, i, 'out')).join('') || '<p class="lab-none">Click a block, or drag it here.</p>'}</div><div class="lab-lane pile" data-lab-lane="pile"><h2>Blocks</h2>${left.map(i => blockHtml(p, i, 'in')).join('') || '<p class="lab-none">All blocks are placed.</p>'}</div></div>`;
  }
  /* The words of a puzzle, to put in with a click. A long one shows only its beginning. */
  const wordsHtml = p => (p.words && !S.again ? `<div class="lab-words" role="group" aria-label="Code to put in">${p.words.map((w, i) => `<button type="button" data-lab-do="word" data-v="${i}" title="Put it in at the cursor"><code>${esc(w.includes('\n') ? `${w.split('\n')[0].replace('|', '…')} … }` : w.replace('|', '…'))}</code></button>`).join('')}</div>` : '');
  /* What it prints, to choose before it runs. */
  const guessHtml = p => `<div class="lab-guess" role="group" aria-label="What does it print?">${p.options.map((o, i) => `<button type="button" data-lab-do="say" data-v="${i}" aria-pressed="${S.said === i}"><code>${esc(o)}</code></button>`).join('')}</div>`;
  function checksHtml(p) {
    if (p.free) return ''; const r = S.settled ? S.report : null;
    return p.checks.map((c, i) => { const own = r && r.results[i]; const how = !own ? '' : own.ok ? 'ok' : c.extra ? '' : 'no'; return `<li class="${how}${c.extra ? ' extra' : ''}"><i>${how === 'ok' ? ICON.check : how === 'no' ? ICON.x : c.extra ? ICON.star : ''}</i><span>${c.extra ? 'Extra: ' : ''}${esc(c.say)}${own && !own.ok && own.got && c.call ? `<small>Yours gives ${esc(own.got)}</small>` : ''}<span class="sr-only">${how === 'ok' ? ', done' : how === 'no' ? ', not yet' : ''}</span></span></li>`; }).join('');
  }
  /* What Strata says. One place for everything that is said: a hint, a mistake, what was learned. */
  function coach(p) {
    const r = S.settled ? S.report : null; const more = S.again ? (S.peeked ? '' : `<button class="link-btn" type="button" data-lab-do="peek">Show me my old code</button>`) : p.hints.length ? `<button class="link-btn" type="button" data-lab-do="hint">${S.hint ? (S.hint < p.hints.length ? 'Next hint' : 'First hint again') : 'Give me a hint'}</button>${S.told >= p.hints.length && p.mode !== 'predict' ? '<button class="link-btn" type="button" data-lab-do="solution">Show me a solution</button>' : ''}` : '';
    if (S.state === 'running') return { how: '', html: '<p>Running…</p>' };
    if (S.state === 'playing' || S.state === 'paused') return S.settled ? { how: '', html: '<p>Watch it again, or drag through it.</p>' } : { how: '', html: `<p>${S.state === 'paused' ? 'One step at a time. ' : ''}The lit ${p.mode === 'order' ? 'block' : 'line'} is the one that runs.</p>` };
    if (p.own && S.asked) return { how: 'hint', html: `<p><b>An idea</b>${esc(PZ.IDEAS[p.kind][S.idea])}</p><button class="link-btn" type="button" data-lab-do="idea">Another one</button>` };
    if (S.hint && S.asked) return { how: 'hint', html: `<p><b>Hint ${S.hint}</b>${words(p.hints[S.hint - 1])}</p>${more}` };
    if (S.trouble || (r && r.problem)) return { how: 'no', html: `<p>${S.bad ? `<b>Line ${S.bad}</b>` : ''}${esc(S.trouble || RUN.inWords(r.problem.message, codeOf(p), r.problem.line))}</p>${more}` };
    const yours = !p.own && !p.maps && p.kind !== 'bars' && p.mode !== 'predict' ? '<button class="link-btn" type="button" data-lab-do="take">Make it your own</button>' : '';
    const extra = S.solved && p.checks.find((c, i) => c.extra && !r.results[i].ok); if (extra) return { how: 'ok', html: `<p><b>Your own way works</b>Want more? Try it like this too: ${esc(extra.say)}.</p>${yours}` };
    if (S.solved) return { how: 'ok', html: `<p><b>${S.again && !S.peeked ? 'You still know it' : 'It works'}</b>${words(p.learned)}${S.days ? ` It comes back ${S.days === 1 ? 'tomorrow' : `in ${S.days} days`}.` : ''}</p>${yours}` };
    if (p.mode === 'predict') { if (!r) return { how: '', html: `<p>${S.said === null ? 'What does it print? Choose above the code, then run it.' : 'Now run it and see.'}</p>${more}` }; return { how: 'no', html: `<p><b>Not quite</b>It printed ${esc(r.out.map(o => o.text).join(', ') || 'nothing')}. Go through the lines again and find out why.</p>${more}` }; }
    const idea = p.own ? '<button class="link-btn" type="button" data-lab-do="idea">Give me an idea</button>' : ''; if (p.free) return { how: '', html: `<p>${r ? 'Change something and run it again.' : 'This one is yours. Press Run and see.'}</p>${idea}` }; if (p.own && !r) return { how: '', html: `<p>Draw it, then solve it.</p>${idea}` };
    if (r) { const i = r.results.findIndex((x, j) => !x.ok && !p.checks[j].extra); const open = p.checks[i]; const where = PZ.runsOf(p) > 1 && !open.uses ? ` It went wrong on ${p.maps ? 'map' : 'row'} ${r.results[i].run + 1}.` : ''; return { how: 'no', html: `<p><b>Not yet</b>${esc(open.say)}: that is still open.${where}</p>${more}` }; }
    return { how: '', html: `<p>${S.again ? 'This one is back. Do you still know how it goes?' : p.kind !== 'page' ? 'Run it all, or go step by step.' : 'Try something. Nothing can break here.'}</p>${more}` };
  }
  const coachHtml = p => { const c = coach(p); return `<div class="lab-say ${c.how}">${c.html}</div>`; };
  function controlsHtml() {
    const n = S.trace.length; const at = S.k; const on = S.state === 'playing';
    return `<button class="icon-btn" type="button" data-lab-do="play" aria-label="${on ? 'Pause' : 'Play it again'}" title="${on ? 'Pause' : 'Play it again'}"${n ? '' : ' disabled'}>${on ? ICON.pause : ICON.play}</button><input type="range" min="0" max="${Math.max(1, n)}" value="${at}" data-lab-seek aria-label="Step"${n ? '' : ' disabled'}><span class="lab-at" data-lab-at>${n ? `${at} of ${n}` : ''}</span><button class="lab-speed" type="button" data-lab-do="speed" aria-label="Speed, ${speed} times" title="Speed">${speed === 0.5 ? '½' : speed}×</button><button class="lab-step" type="button" data-lab-do="step"${S.state === 'running' || (puzzle().mode === 'predict' && S.said === null) ? ' disabled' : ''}>${ICON.step}Step</button>`;
  }
  function footHtml() {
    const p = puzzle(); const busy = S.state === 'running'; const won = S.solved; const next = isDone(p) && !p.free && (!S.again || won); const left = S.again && next ? due().length : 0;
    return `<div class="lr-do">${p.own ? `<button class="btn btn-quiet" type="button" data-lab-do="remove">${ICON.bin}Delete</button>` : `<button class="btn btn-quiet" type="button" data-lab-do="reset">${ICON.again}Start over</button>`}</div><p class="lr-tip">${p.mode === 'order' ? 'Click a block to place it, click it again to take it out.' : p.mode === 'predict' ? 'Decide first, then run it.' : 'Ctrl+Enter runs your code.'}</p>
      <div class="lr-do"><button class="btn${won && next ? ' btn-quiet' : ''}" type="button" data-lab-do="run"${busy || (p.mode === 'predict' && S.said === null) ? ' disabled' : ''}>${ICON.play}${busy ? 'Running…' : won ? 'Run again' : 'Run'}</button>${next ? `<button class="btn${won ? '' : ' btn-quiet'}" type="button" data-lab-do="next" data-lab-next>${S.again ? (left ? 'Next to repeat' : 'All puzzles') : p.n === p.of ? 'All puzzles' : 'Next puzzle'}${ICON.next}</button>` : ''}</div>`;
  }
  /* The marks of this group; the page of all puzzles has the rest. */
  const dotsHtml = () => PZ.ALL.map((p, i) => (p.group !== puzzle().group ? '' : `<button type="button" data-lab-do="to" data-v="${i}" class="${isDone(p) ? 'on' : ''}${i === S.at ? ' now' : ''}" aria-label="${esc(p.title)}${isDone(p) ? ', solved' : ''}" title="${esc(p.title)}"${i === S.at ? ' aria-current="step"' : ''}><i></i></button>`)).join('');
  /* What an own world is drawn with, or which text of an own page is written. */
  function toolsHtml(p) {
    if (!p.own || p.kind === 'print') return ''; const one = (what, v, on, text) => `<button type="button" data-lab-do="${what}" data-v="${v}" aria-pressed="${on}">${text}</button>`;
    return p.kind === 'world' ? `<div class="lab-tools" role="group" aria-label="Draw with">${BRUSHES.map(([c, name]) => one('brush', c, S.brush === c, name)).join('')}</div>` : `<div class="lab-tools" role="group" aria-label="What you write">${one('side', 'code', S.side === 'code', 'What it does')}${one('side', 'html', S.side === 'html', 'What is on it')}</div>`;
  }
  function bodyHtml() {
    const p = puzzle();
    return `<div class="lab-body k-${p.kind} m-${p.mode}" data-lab-body><div class="lab-left"><section class="lab-task" aria-label="The puzzle"><p class="lr-kicker">${esc(p.group)}${S.again ? '<span>From memory</span>' : p.n ? `<span>${p.n} of ${p.of}</span>` : ''}${LI && !p.own ? `<button class="icon-btn hd-ear" type="button" data-lab-do="hear" data-lab-ear aria-pressed="false" aria-label="Read the task aloud" title="Read the task aloud (Alt+L)">${ICON.ear}</button>` : ''}</p>${p.own ? `<input class="lab-name" data-lab-name maxlength="60" value="${esc(p.title)}" aria-label="The name of your idea" spellcheck="false">` : `<h1 tabindex="-1" data-lab-title>${esc(p.title)}</h1>`}${p.task.map(t => `<p>${words(t)}</p>`).join('')}</section>${toolsHtml(p)}<div data-lab-words>${p.mode === 'predict' ? guessHtml(p) : wordsHtml(p)}</div><section class="lab-work" aria-label="Your code" data-lab-work>${p.mode === 'order' ? orderHtml(p) : ''}</section></div>
      <section class="lab-scene" aria-label="What your code does"><ul class="lab-checks" data-lab-checks aria-label="To solve it">${checksHtml(p)}</ul><div class="lab-stage" data-lab-stage>${stage().html(p)}</div>${p.kind !== 'page' ? `<div class="lab-controls" data-lab-controls>${controlsHtml()}</div>` : ''}${p.kind === 'print' ? '' : '<div class="lab-out" data-lab-out></div>'}<div class="lab-coach"><div class="lab-coach-who" data-lab-coach-who>${SC.actor('tell', 'show', { on: 'data-lab-do' })}</div><div data-lab-coach>${coachHtml(p)}</div></div></section></div>`;
  }
  function insideHtml() {
    const x = `<button class="icon-btn lr-x" type="button" data-lab-do="leave" aria-label="Close the coding lab" title="Close. Your code is kept (Esc)">${ICON.x}</button>`;
    if (S.hub) return `<header class="lr-top focus-bar">${x}<span class="lr-count"></span></header>${hubHtml()}`;
    return `<header class="lr-top focus-bar">${x}<button class="icon-btn lab-all" type="button" data-lab-do="hub" aria-label="All puzzles" title="All puzzles">${ICON.all}</button><nav class="ll-dots" aria-label="Puzzles" data-lab-dots>${dotsHtml()}</nav><span class="lr-count" data-lab-count><small>${doneCount()} of ${N}</small></span></header>
      ${bodyHtml()}<footer class="lr-foot ll-foot"><div class="lr-foot-in" data-lab-foot>${footHtml()}</div></footer><div class="lab-sealed" data-lab-sealed aria-hidden="true"></div>`;
  }
  const html = () => (S ? `<div class="ln-root lr ll lab" data-lab data-tone="3">${insideHtml()}</div>` : '');

  // ───────── the sealed frame
  let runs = 0; let editor = null;
  const codeOf = p => (p.mode === 'order' ? S.order.map(i => pieces(p)[i]).join('\n') : S.code);
  function frameOf(host, doc, title) { const frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('referrerpolicy', 'no-referrer'); frame.setAttribute('title', title); frame.src = 'perflw-sandbox://frame/'; frame.labDoc = doc; host.append(frame); return frame; }
  const dropLive = () => { if (!S) return; clearInterval(S.beat); if (S.live) S.live.remove(); S.live = null; };
  /* Everything that runs or waits ends here. */
  function halt() { mute(); if (!S || S.hub) return; clearTimeout(S.watch); clearTimeout(S.clock); if (S.frame) { S.frame.remove(); stopped = Date.now(); } S.frame = null; dropLive(); S.id = 0; }
  function run({ stepping = false } = {}) {
    if (!S || S.hub || S.state === 'running') return; mute(); const p = puzzle(); if (p.mode === 'predict' && S.said === null) return; clearTimeout(S.clock); if (S.frame) S.frame.remove(); save(); runs += 1;
    Object.assign(S, { state: 'running', id: runs, stepping, report: null, trace: [], k: 0, settled: false, solved: false, trouble: '', bad: 0, asked: false }); light(0); stage().show($('[data-lab-stage]'), p, [], 0, { ms: 0 }); parts();
    const doc = RUN.documentOf(p, codeOf(p), { run: S.id, said: p.options ? p.options[S.said] : null });
    // On Windows that process can work on for seconds, so a frame that does not answer is replaced before anybody is told.
    const begin = (left = [SLOW / 4, SLOW / 3, SLOW / 2]) => { if (S.frame) S.frame.remove(); S.frame = frameOf($('[data-lab-sealed]'), doc, 'Your code'); S.watch = setTimeout(() => (left.length > 1 ? begin(left.slice(1)) : late('The sealed frame did not open. Try again.')), left[0]); };
    // A new frame can land in the process of a loop that was just stopped, and wait there for nothing: let that one end first.
    const rest = stopped + ENDING - Date.now(); if (rest > 0) S.watch = setTimeout(() => begin(), rest); else begin();
  }
  function late(text) { if (!S || S.state !== 'running') return; if (S.frame) S.frame.remove(); S.frame = null; stopped = Date.now(); Object.assign(S, { trouble: text, state: 'told', settled: false }); if (SND) SND.play('wrong'); react('wrong'); parts(); say(text); }
  window.addEventListener('message', event => {
    if (!S || S.hub || !event.data || typeof event.data !== 'object') return; const m = event.data; const frame = [S.frame, S.live].find(f => f && f.contentWindow === event.source); if (!frame) return;
    if (m.type === 'ready' && frame.labDoc) {
      frame.contentWindow.postMessage({ type: 'render', html: frame.labDoc }, '*'); frame.labDoc = '';
      // The time counts from here: a message that the code's own page sends first would wait behind a loop without end.
      if (frame === S.frame) { clearTimeout(S.watch); S.watch = setTimeout(() => late('This code did not come to an end, so Perflw stopped it. Does a loop go on forever?'), LATE); } return;
    }
    if (frame === S.live) { if (m.type === 'pong') frame.labWaits = 0; return; }
    if (m.type !== 'end' || m.lab !== S.id || S.state !== 'running') return;
    clearTimeout(S.watch); frame.remove(); S.frame = null; const p = puzzle(); S.report = RUN.cleaned(m, p); S.trace = stage().trace(p, S.report);
    // A printing program is through at once: its end counts, and its steps are there to go through.
    if (!S.trace.length || (p.kind === 'print' && !S.stepping)) { S.k = S.trace.length; if (S.k) stage().show($('[data-lab-stage]'), p, S.trace, S.k, { ms: 0 }); settle(); return; } S.state = S.stepping ? 'paused' : 'playing'; parts(); if (S.stepping) moment(1); else tick();
  });
  /* The student's page, to use. It is asked now and then if it still answers, because a click in it can start a loop without end. */
  function live(host, { still = false } = {}) {
    dropLive(); host.textContent = ''; const css = getComputedStyle(document.documentElement); const color = name => css.getPropertyValue(name).trim(); const p = puzzle(); const mine = S;
    const look = { scheme: document.documentElement.dataset.mode === 'light' ? 'light' : 'dark', back: color('--deep'), text: color('--text'), line: color('--edge'), card: color('--card'), main: color('--text'), ink: color('--ink') };
    const frame = frameOf(host, RUN.documentOf(p, still ? '' : codeOf(p), { run: 0, live: true, look }), 'Your page'); frame.labWaits = 0; S.live = frame;
    S.beat = setInterval(() => { if (S !== mine || S.live !== frame) return; if (frame.labDoc || document.hidden) return; if (frame.labWaits >= 2) { dropLive(); stopped = Date.now(); host.innerHTML = '<p class="lab-none">Your page stopped answering. Does a loop go on forever? Press Run to begin again.</p>'; return; } frame.labWaits += 1; frame.contentWindow.postMessage('ping', '*'); }, BEAT);
  }

  // ───────── playing the steps
  const paceOf = () => Math.max(25, Math.min(PACE, 7000 / Math.max(1, S.trace.length)) / speed);
  /* Lights the line that did it, or the block that holds that line. */
  function light(line, kind = 'now') {
    if (editor) { if (S.side === 'html') { if (!line || kind !== 'bad') return; side('code'); } editor.mark(line, kind); return; } const blocks = [...(root() || document).querySelectorAll('.program .lab-block')]; let from = 0; const p = puzzle();
    S.order.forEach((v, i) => { const n = pieces(p)[v].split('\n').length; const on = line > from && line <= from + n; from += n; if (blocks[i]) { blocks[i].classList.toggle('now', on && kind === 'now'); blocks[i].classList.toggle('bad', on && kind === 'bad'); } });
  }
  function moment(k, { ms = MO.reduced() ? 0 : paceOf() } = {}) {
    S.k = Math.max(0, Math.min(S.trace.length, k)); stage().show($('[data-lab-stage]'), puzzle(), S.trace, S.k, { ms }); light(S.k ? S.trace[S.k - 1].line : 0); const at = $('[data-lab-at]'); if (at) at.textContent = `${S.k} of ${S.trace.length}`; const seek = $('[data-lab-seek]'); if (seek) seek.value = S.k;
    if (S.k === S.trace.length) { const mine = S; const { id } = S; clearTimeout(S.clock); S.clock = setTimeout(() => { if (S === mine && S.id === id) settle(); }, ms + 60); }
  }
  function tick() { if (!S || S.state !== 'playing') return; moment(S.k + 1); if (S.k < S.trace.length) S.clock = setTimeout(tick, paceOf()); }
  function togglePlay() { if (!S.trace.length) return; clearTimeout(S.clock); if (S.state === 'playing') { S.state = 'paused'; parts(); return; } if (S.k >= S.trace.length) moment(0, { ms: 0 }); S.state = 'playing'; parts(); tick(); }
  function step() { if (!S.trace.length || S.state === 'told') { run({ stepping: true }); return; } clearTimeout(S.clock); if (S.state !== 'paused') { S.state = 'paused'; parts(); } moment(S.k + 1); }
  function seek(k) { if (!S.trace.length) return; clearTimeout(S.clock); if (S.state !== 'paused') { S.state = 'paused'; parts({ controls: false }); const b = $('[data-lab-do="play"]'); if (b) b.innerHTML = ICON.play; } moment(k, { ms: 0 }); }

  /* The code is through and was shown: the checks and Strata say how it went. */
  function settle() {
    const p = puzzle(); const r = S.report; const again = S.settled; S.state = 'told'; S.settled = true; S.solved = !p.free && !r.problem && PZ.solvedBy(p, r.results); const how = p.free ? 'free' : S.solved ? 'win' : 'no';
    const lines = codeOf(p).split('\n').length; S.bad = r.problem && p.mode !== 'order' ? Math.min(Math.max(r.problem.line, 0), lines) : 0; light(r.problem ? r.problem.line : 0, 'bad'); const first = S.solved && !(p.own ? S.own.solved : isDone(p)); if (S.solved && !again) { if (S.own) { S.own.solved = true; save(); } else if (S.again) remembered(p); else save({ done: true }); }
    if (!again) stage().done($('[data-lab-stage]'), p, r, how, { live, stepped: S.stepping }); else if (S.solved) stage().done($('[data-lab-stage]'), p, r, how, { live: () => {} });
    parts(); marks(); $('[data-lab-stage]').classList.remove('old'); if (again) return; const c = p.free && !r.problem ? 'free' : S.solved ? 'right' : 'wrong'; if (c !== 'free') react(c);
    if (S.solved) {
      if (SND) SND.play(first ? 'win' : 'right'); const next = $('[data-lab-next]'); if (next && !S.stepping) next.focus({ preventScroll: true }); const RD = window.PerflwLearningRound; const from = $('[data-lab-checks]'); if (first && RD && from && !MO.reduced()) RD.sparks(from, 26, 2, root()); say(`It works. ${spoken(p.learned)}`);
    } else if (r.problem) { if (SND) SND.play('wrong'); say(`${S.bad ? `Line ${S.bad}. ` : ''}${RUN.inWords(r.problem.message, codeOf(p), r.problem.line)}`); } else if (!p.free) { if (SND) SND.play('wrong'); say(`Not yet: ${r.results.filter((x, i) => !x.ok && !p.checks[i].extra).length} of ${p.checks.length} still open.`); }
  }
  /* Solved again: when it comes back depends on whether the old code was needed. Counted once each time it is opened. */
  function remembered(p) {
    if (S.days) return; const mine = S; const step = K.again && K.again[p.id] ? K.again[p.id].step : 1; const to = S.peeked ? 0 : Math.min(step + 1, PZ.DAYS.length - 1); S.days = PZ.DAYS[to]; K.again = { ...K.again, [p.id]: PZ.nextTime(to, Date.now()) };
    window.learningData.labAgain({ id: p.id, known: !mine.peeked }).catch(error => H.toast(error.message || 'This could not be saved.', { error: true }));
  }
  /* The task read aloud, or what Strata says about it (listen.js). */
  const mute = () => { if (LI) LI.quiet(); };
  function hear() { if (!LI || S.hub || S.own) return; const mine = S; LI.aloud(() => $('[data-lab-ear]'), () => (S.asked || S.settled ? [...root().querySelectorAll('[data-lab-coach] p')] : [...root().querySelectorAll('.lab-task h1, .lab-task > p:not(.lr-kicker)')]), { toast: H.toast, here: () => S === mine && Boolean(root()) }); }
  let turn = 0;
  function react(how) { const who = $('[data-lab-coach-who] .sc-who'); if (!who) return; turn += 1; SC.play(who, how === 'right' ? [['clap', 'cheer'][turn % 2], 'show'] : [['shrug', 'shake'][turn % 2], 'show']); }

  /* The code changed: what was shown belongs to the old one. */
  function changed() {
    saveSoon(); if (S.state === 'ready' && !S.asked) return; const p = puzzle(); clearTimeout(S.watch); clearTimeout(S.clock); if (S.frame) { S.frame.remove(); stopped = Date.now(); } const box = $('[data-lab-stage]'); const was = S.state;
    Object.assign(S, { frame: null, state: 'ready', report: null, trace: [], k: 0, settled: false, solved: false, trouble: '', bad: 0, id: 0, asked: was === 'ready' && S.asked }); if (p.kind === 'world' || p.kind === 'bars') { stage().show(box, p, [], 0, { ms: 0 }); stage().done(box, p, null, 'free'); } else box.classList.add('old'); if (!editor) light(0); if (was !== 'ready') parts();
  }

  // ───────── painting what changed
  function parts({ controls = true } = {}) {
    const p = puzzle(); const set = (name, text) => { const box = $(`[data-lab-${name}]`); if (box && box.innerHTML !== text) box.innerHTML = text; }; const el = document.activeElement; const held = el && root().contains(el) && el.dataset.labDo; const where = held && el.closest('[data-lab-foot], [data-lab-controls], [data-lab-coach]');
    set('checks', checksHtml(p)); set('coach', coachHtml(p)); set('foot', footHtml()); set('out', S.settled && p.kind !== 'print' && S.report.out.length ? `<span>Printed</span>${S.report.out.slice(-3).map(o => `<button type="button" data-lab-do="line" data-v="${o.line}"><code>${esc(o.text)}</code></button>`).join('')}` : ''); if (controls) set('controls', controlsHtml());
    if (where && !el.isConnected) { const b = $(`[data-lab-do="${held}"]:not(:disabled)`) || $('[data-lab-do="run"]:not(:disabled)'); if (b) b.focus({ preventScroll: true }); }
  }
  function marks() { const box = $('[data-lab-dots]'); if (box) box.innerHTML = dotsHtml(); const count = $('[data-lab-count]'); if (count) count.innerHTML = `<small>${doneCount()} of ${N}</small>`; }
  function mount() {
    const box = root(); if (!S || !box) return;
    if (!box.labReady) { box.labReady = true; box.addEventListener('input', event => { if (event.target.matches('[data-lab-seek]')) { event.stopPropagation(); seek(Number(event.target.value)); } else if (event.target.matches('[data-lab-name]') && S.own) { event.stopPropagation(); S.own.title = event.target.value.trim().slice(0, 60) || PZ.MAKE[S.own.kind].title; saveSoon(); } }); drag(box); draw(box); }
    arrive();
  }
  function arrive() {
    editor = null; if (S.hub) { const b = $('[data-lab-next]') || $('[data-lab-title]'); if (b) b.focus({ preventScroll: true }); return; }
    const p = puzzle(); if (p.mode !== 'order') write(p);
    stage().begin($('[data-lab-stage]'), p, { live }); if (editor && p.mode !== 'predict') editor.first(); else $('[data-lab-title]').focus({ preventScroll: true });
  }
  /* The editor for the code, or for what is on an own page. */
  function write(p) {
    const html = S.side === 'html'; editor = ED.create($('[data-lab-work]'), { code: html ? S.own.html : S.code, language: html ? 'html' : 'js', max: RUN.LIMITS.code, change: text => { if (html) S.own.html = text; else S.code = text; changed(); }, fixed: p.mode === 'predict' });
  }
  function side(to) { if (!S.own || S.side === to) return; S.side = to; const p = puzzle(); write(p); $('[data-lab-words]').innerHTML = wordsHtml(p); for (const b of root().querySelectorAll('[data-lab-do="side"]')) b.setAttribute('aria-pressed', String(b.dataset.v === to)); }

  // ───────── drawing an own world
  function paint(x, y, what) {
    const map = PZ.drawn(S.own.map, x, y, what); if (map === S.own.map) return; S.own.map = map; S.own.solved = false; S.asked = false; changed(); stage().redraw($('[data-lab-stage]'), puzzle()); parts(); spot(false);
  }
  /* The tile that the keys draw on. */
  function spot(on = true) { const map = $('[data-map]'); if (!map) return; const old = map.querySelector('.lab-spot'); if (old) old.remove(); if (!on || document.activeElement !== map) return; const p = puzzle(); const { side: edge, top } = STAGE.landOf(p); const box = document.createElement('span'); box.className = 'lab-spot'; box.style.setProperty('--x', S.spot[0] + edge); box.style.setProperty('--y', S.spot[1] + top); map.append(box); }
  function draw(box) {
    let what = null; const at = e => { const tile = STAGE.kinds.world.tileAt($('[data-lab-stage]'), puzzle(), e.clientX, e.clientY); if (tile) { S.spot = tile; paint(...tile, what); } };
    box.addEventListener('pointerdown', e => {
      if (!S || !S.own || S.own.kind !== 'world' || e.button || !e.target.closest('[data-map]')) return; const tile = STAGE.kinds.world.tileAt($('[data-lab-stage]'), puzzle(), e.clientX, e.clientY); if (!tile) return;
      what = S.own.map[tile[1]][tile[0]] === S.brush ? '.' : S.brush; at(e); // the same thing again takes it away
    });
    box.addEventListener('pointermove', e => { if (what === null) return; if (!(e.buttons & 1) || !S || !S.own || S.own.kind !== 'world') { what = null; return; } at(e); });
    window.addEventListener('pointerup', () => { what = null; }); box.addEventListener('focusin', e => { if (S && S.own && e.target.matches('[data-map]') && e.target.matches(':focus-visible')) spot(); }); box.addEventListener('focusout', e => { if (S && S.own && e.target.matches('[data-map]')) spot(false); });
  }
  function drawKey(event) {
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key]; const { map } = S.own; const [x, y] = S.spot;
    if (way) { S.spot = [Math.max(0, Math.min(map[0].length - 1, x + way[0])), Math.max(0, Math.min(map.length - 1, y + way[1]))]; spot(); say(`${{ '#': 'Wall', '.': 'Floor', '*': 'Star', S: 'Start', G: 'Flag' }[map[S.spot[1]][S.spot[0]]]}, ${S.spot[0] + 1}, ${S.spot[1] + 1}`); return true; }
    if (event.key === ' ') { paint(x, y, map[y][x] === S.brush ? '.' : S.brush); spot(); return true; } return false;
  }
  function repaint(way) { root().innerHTML = insideHtml(); arrive(); swapIn($('[data-lab-body]'), [{ opacity: 0, transform: way ? `translateX(${44 * way}px)` : 'scale(.985)' }, { opacity: 1, transform: 'none' }]); }
  function go(to, { again = false } = {}) {
    if (to < 0 || to >= PZ.EVERY.length || (!S.hub && to === S.at && !again)) return; const way = S.hub ? 0 : to > S.at ? 1 : -1; if (!S.hub) save(); open(to, { again }); repaint(way); if (SND) SND.play(way < 0 ? 'page' : 'flow'); say(`${puzzle().title}. ${spoken(puzzle().task.join(' '))}`);
  }
  function hub(won = '') { save(); halt(); S = { hub: true, won }; repaint(0); if (SND) SND.play(won ? 'win' : 'flow'); say(won || 'All puzzles'); }
  const repeat = () => { const back = due(); if (back.length) go(indexOf(back[0].id), { again: true }); else hub('You still know all of it'); };
  function next() { const p = puzzle(); if (S.again) { repeat(); return; } if (p.n < p.of) { go(S.at + 1); return; } const g = PZ.GROUPS[p.groupAt]; hub(PZ.ALL.filter(x => x.groupAt === p.groupAt).every(isDone) ? g.won : ''); }
  /* Puts other code in place of the student's, which can come back. */
  function replace(start, words) {
    const p = puzzle(); const old = written(); const paint = code => { if (!S || S.hub || puzzle().id !== p.id) return; if (p.mode === 'order') sort(JSON.parse(code)); else { S.code = code; editor.set(code); changed(); editor.first(); } save(); };
    if (old === start) { changed(); return; } paint(start); H.toast(words, { one: true, action: { label: 'Undo', run: () => paint(old) } });
  }

  function reset() {
    const p = puzzle();
    if (p.mode === 'predict') { S.said = null; for (const x of root().querySelectorAll('[data-lab-do="say"]')) x.setAttribute('aria-pressed', 'false'); changed(); parts(); return; }
    replace(p.mode === 'order' ? '[]' : startCode(p), 'Your code is back at the start.');
  }
  const peek = () => { const p = puzzle(); S.peeked = true; const own = K.code[p.id]; replace(p.mode === 'order' ? JSON.stringify(p.blocks.map((_, i) => i)) : own || p.solution, 'This is how you did it. It comes back tomorrow.'); parts(); };
  const solve = () => { const p = puzzle(); replace(p.mode === 'order' ? JSON.stringify(p.blocks.map((_, i) => i)) : p.solution, 'This is one way to do it. Read it, then run it.'); };

  // ───────── the blocks
  function sort(order, focus = null) { S.order = order; $('[data-lab-work]').innerHTML = orderHtml(puzzle()); changed(); if (SND) SND.play('snug'); if (focus !== null) { const b = $(`.lab-block[data-v="${focus}"]`); if (b) { b.focus({ preventScroll: true }); swapIn(b, [{ transform: 'scale(.94)' }, { transform: 'scale(1.03)' }, { transform: 'none' }], 220); } } }
  function drag(box) {
    let held = null; const laneOf = e => e.target.closest && e.target.closest('[data-lab-lane]'); const clear = () => box.querySelectorAll('.over, .before, .after').forEach(b => b.classList.remove('over', 'before', 'after'));
    /* Where it would land: in front of the first block whose middle is under the pointer. */
    const spot = (lane, y) => { const all = [...lane.querySelectorAll('.lab-block')].filter(b => Number(b.dataset.v) !== held); const at = all.findIndex(b => { const r = b.getBoundingClientRect(); return y < r.top + r.height / 2; }); return { all, at: at < 0 ? all.length : at }; };
    box.addEventListener('dragstart', e => { const b = e.target.closest && e.target.closest('.lab-block'); if (!b) return; e.stopPropagation(); held = Number(b.dataset.v); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); requestAnimationFrame(() => b.classList.add('held')); });
    box.addEventListener('dragover', e => { if (held === null) return; e.stopPropagation(); clear(); const lane = laneOf(e); if (!lane) return; e.preventDefault(); lane.classList.add('over'); if (lane.dataset.labLane !== 'program') return; const { all, at } = spot(lane, e.clientY); if (all[at]) all[at].classList.add('before'); else if (all.length) all[all.length - 1].classList.add('after'); });
    box.addEventListener('drop', e => { const lane = laneOf(e); if (held === null || !lane) return; e.preventDefault(); e.stopPropagation(); const { at } = spot(lane, e.clientY); const it = held; held = null; clear(); const rest = S.order.filter(i => i !== it); if (lane.dataset.labLane === 'program') rest.splice(at, 0, it); sort(rest, it); });
    box.addEventListener('dragend', () => { held = null; clear(); box.querySelectorAll('.held').forEach(b => b.classList.remove('held')); });
  }

  // ───────── clicks and keys
  function close() { save(); halt(); S = null; editor = null; after.leave(); }
  function click(event) {
    if (!S) return false; const b = event.target.closest('[data-lab-do]'); if (!b) return Boolean(event.target.closest('[data-lab]')); const v = Number(b.dataset.v);
    switch (b.dataset.labDo) {
      case 'run': run(); break; case 'hear': hear(); break;
      case 'step': step(); break;
      case 'play': togglePlay(); break;
      case 'speed': speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; $('[data-lab-controls]').innerHTML = controlsHtml(); $('[data-lab-do="speed"]').focus({ preventScroll: true }); break;
      case 'next': next(); break;
      case 'to': go(v); break;
      case 'hub': hub(); break;
      case 'say': S.said = v; for (const x of root().querySelectorAll('[data-lab-do="say"]')) x.setAttribute('aria-pressed', String(x === b)); changed(); parts(); if (SND) SND.play('snug'); break;
      case 'word': if (editor) editor.put(puzzle().words[v]); break;
      case 'line': light(v, 'from'); break;
      case 'hint': { const p = puzzle(); S.hint = S.hint < p.hints.length ? S.hint + 1 : 1; S.told = Math.max(S.told, S.hint); S.asked = true; parts(); say(spoken(p.hints[S.hint - 1])); swapIn($('.lab-say'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 200); break; }
      case 'in': sort([...S.order, v], v); break;
      case 'out': sort(S.order.filter(i => i !== v), v); break;
      case 'reset': reset(); break;
      case 'solution': solve(); break;
      case 'again': repeat(); break;
      case 'peek': peek(); break;
      case 'make': make({ kind: b.dataset.v, ...PZ.MAKE[b.dataset.v] }); break;
      case 'mine': { const item = (K.mine || []).find(x => x.id === b.dataset.v); if (item) { openOwn(item); repaint(1); if (SND) SND.play('flow'); say(item.title); } break; }
      case 'take': { const p = puzzle(); make({ kind: p.kind, title: `${p.title}, my way`, code: codeOf(p), map: p.map, html: p.html }); break; }
      case 'remove': removeOwn(); break;
      case 'brush': S.brush = b.dataset.v; for (const x of root().querySelectorAll('[data-lab-do="brush"]')) x.setAttribute('aria-pressed', String(x === b)); break;
      case 'side': side(b.dataset.v); editor.focus(); break;
      case 'idea': S.idea = (S.idea + 1) % PZ.IDEAS[S.own.kind].length; S.asked = true; parts(); say(PZ.IDEAS[S.own.kind][S.idea]); break;
      case 'poke': SC.poke(b); break;
      case 'leave': close(); break;
      default: break;
    }
    return true;
  }
  function key(event) {
    if (!S || !$('[data-lab-body]')) return false; const take = () => { event.preventDefault(); event.stopPropagation(); return true; }; const writing = Boolean(editor && editor.owns(event.target));
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyL' && !S.hub) { hear(); return take(); }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !S.hub) { if (!event.repeat) run(); return take(); }
    if (event.key === 'Escape') { if (writing) { const b = $('[data-lab-do="run"]:not(:disabled)'); if (b) b.focus(); else event.target.blur(); } else close(); return take(); }
    if (S.own && S.own.kind === 'world' && event.target.matches && event.target.matches('[data-map]') && !event.ctrlKey && !event.metaKey && !event.altKey && drawKey(event)) return take();
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !writing) return false;
    return editor.key(event) ? take() : false;
  }
  window.addEventListener('resize', () => { const box = $('[data-lab-stage]'); if (S && !S.hub && box) { stage().fit(box, puzzle()); stage().show(box, puzzle(), S.trace, S.k, { ms: 0 }); } });

  // ───────── its card on the Learning page
  function cardHtml() {
    const n = doneCount(); const back = due().length; const dots = PZ.GROUPS.map((g, k) => { const own = PZ.ALL.filter(p => p.groupAt === k); const done = own.filter(isDone).length; return `<i class="${done === own.length ? 'on' : done ? 'some' : ''}"></i>`; }).join(''); const at = K ? goOn() : -1;
    return `<h2 class="lp-h">Practice</h2><button class="lab-card" type="button" data-ln="lab" data-tone="3">${PL.artHtml()}<span class="lab-card-t"><strong>Coding lab</strong><span>${n && at >= 0 ? `Next: ${esc(PZ.EVERY[at].title)}` : 'Write JavaScript, run it and watch what it does.'}</span></span><span class="lab-card-n"><span class="lab-card-d" aria-hidden="true">${dots}</span><small>${back ? `${back} to repeat` : n === N ? 'All puzzles solved' : n ? `${n} of ${N} solved` : `${N} puzzles`}</small></span></button>`;
  }

  const drop = () => { if (S) { save(); halt(); } S = null; editor = null; };
  window.PerflwLab = {
    init: (helpers, hooks) => { H = helpers; after = hooks; }, load, begin, html, mount, click, key, cardHtml,
    active: () => Boolean(S), playing: () => Boolean(S), subjectId: () => null, at: () => (S ? { hub: Boolean(S.hub), id: S.hub ? '' : puzzle().id, own: Boolean(S.own), state: S.state, solved: Boolean(S.solved), k: S.k, of: S.trace ? S.trace.length : 0 } : null),
    forget: drop, settle: drop, reset: () => { clearTimeout(timer); halt(); S = null; K = null; editor = null; loading = null; owner += 1; },
  };
})();
