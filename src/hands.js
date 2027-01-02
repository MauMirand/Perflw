/* The hands-on lab (ADR-038): economics, accounting, circuits, chemistry and the student's own boards. The student moves something, sees
   at once what it does, and then lets Perflw check it. It fills the window like the coding lab and shares its look (lab.css).
   learning.js shows html(), then calls mount(); click() and key() get its events.

   The parts: hands-tasks.js (the tasks and their rules, pure), hands-stage.js (what is moved, one stage per kind), hands-scenes.js (the
   places around it, which show what an arrangement means), hands-ipc.js (what is kept). This file holds the task on the screen. Its arrangement `S.now` is the only truth: everything that is drawn follows from it. */
(function () {
  'use strict';
  const HT = window.PerflwHandsTasks; const STAGE = window.PerflwHandsStage; const MO = window.PerflwMotion; const SND = window.PerflwSound; const SC = window.PerflwScenes; const TALK = window.PerflwTalkModel; const SCN = window.PerflwHandsScenes; const PZ = window.PerflwLabPuzzles; const LI = window.PerflwListen;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    x: svg('<path d="m5 5 10 10M15 5 5 15"/>'), plus: svg('<path d="M10 4.5v11M4.5 10h11"/>'), bin: svg('<path d="M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'), next: svg('<path d="m8 4.5 5.5 5.5L8 15.5"/>'), again: svg('<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M4.5 3.5v3h3"/>'), undo: svg('<path d="M7.5 5 4 8.5 7.5 12M4.5 8.5h7a4 4 0 0 1 0 8H8"/>'), ear: svg('<path d="M4 8v4h2.8L11 15.5v-11L6.8 8z"/><path d="M13.6 7.6a3.6 3.6 0 0 1 0 4.8M15.8 5.4a6.6 6.6 0 0 1 0 9.2"/>'), pen: svg('<path d="m4.5 15.5.7-3L13 4.7l2.3 2.3-7.8 7.8z"/>'),
    all: svg('<rect x="3.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="3.5" y="11.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="11.5" width="5" height="5" rx="1.4"/>'), mic: svg('<rect x="7.5" y="3" width="5" height="9" rx="2.5"/><path d="M4.8 9.6a5.2 5.2 0 0 0 10.4 0M10 14.8V17"/>'), hand: svg('<circle cx="5" cy="5.5" r="2.2"/><circle cx="15" cy="14.5" r="2.2"/><path d="M7.2 5.5H11a2.5 2.5 0 0 1 2.5 2.5v4.3"/>'),
  };
  const TIPS = { market: 'Drag a line, or use the arrow keys on it.', ledger: 'Click an amount, then a side. Or drag it there.', circuit: 'Click two dots to connect them. Click a wire to remove it.', atoms: 'Plus and minus change how many there are.', connect: 'Click two cards, or drag from one to the other.', order: 'Drag a step, or click it and then the place.', sort: 'Click a card, then a group. Or drag it there.' };
  const N = HT.ALL.length; let H = null; let after = null; let K = null; let owner = 0; let loading = null; let timer = 0; let S = null;
  const root = () => document.querySelector('[data-hands]'); const $ = s => { const r = root(); return r && r.querySelector(s); };
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const isDone = t => Boolean(K && K.done[t.id]); const doneCount = () => HT.ALL.filter(isDone).length; const indexOf = id => HT.ALL.findIndex(t => t.id === id);
  const task = () => S.task; const rules = () => HT.KINDS[S.task.kind]; const stage = () => STAGE.kinds[S.task.kind]; const playable = () => !S.task.trouble; const toneOf = t => (t.own ? 3 : HT.FIELDS[t.fieldAt].tone);

  // ───────── what is kept
  function load() { if (K) return Promise.resolve(K); if (loading) return loading; const mine = owner; const work = window.learningData.handsGet({}).then(kept => { if (mine === owner) K = kept; return kept; }).finally(() => { if (loading === work) loading = null; }); loading = work; return work; }
  function save({ done = false } = {}) {
    clearTimeout(timer); timer = 0; if (!S || S.hub || S.again || !K) return; if (S.board) { saveBoard(); return; }
    const { id } = S.task; const text = JSON.stringify(S.now); if (!done && S.kept === text) return; S.kept = text; K.left[id] = S.now; K.at = id; if (done && !K.done[id]) K.done[id] = new Date().toISOString();
    const mine = S; window.learningData.handsSave({ id, state: S.now, ...(done ? { done } : {}) }).catch(error => { mine.kept = ''; H.toast(error.message || 'This could not be saved.', { error: true }); });
  }
  /* A new board is kept from its first word on, so looking at one leaves no empty boards behind. */
  function saveBoard() {
    const mine = S; const text = JSON.stringify(S.board); if (text === S.kept) return; if (!K.boards.includes(S.board)) { if (!S.board.text.trim() && S.board.title === HT.MAKE[S.board.kind].title) return; K.boards = [S.board, ...K.boards]; } S.kept = text;
    window.learningData.handsOwn({ item: { ...S.board } }).catch(error => { mine.kept = ''; H.toast(error.message || 'Your board could not be saved.', { error: true }); });
  }
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 700); };
  window.addEventListener('pagehide', () => save());

  const fresh = t => ({ task: t, now: t.trouble ? null : HT.KINDS[t.kind].begin(t), pick: '', report: null, solved: false, hint: 0, told: 0, asked: false, note: null, kept: '', board: null, edit: false, tries: 0, past: [], ahead: [], again: false, peeked: false, days: 0, demo: null });
  /* `again`: a solved task from its start and without help. What is kept of it stays as it is. */
  function open(at, { again = false } = {}) { const t = HT.ALL[at]; S = fresh(t); S.again = again; if (again) return; const left = K.left[t.id]; if (left) { S.now = left; S.kept = JSON.stringify(left); } }
  /* A board begins mixed each time, and never as the last time, so it can be practiced again. */
  let turns = Math.floor(Math.random() * 40);
  function openBoard(board, { edit = false } = {}) { turns += 1; const t = HT.boardTask(board, turns); S = fresh(t); S.board = board; S.kept = JSON.stringify(board); S.edit = edit || Boolean(t.trouble); }
  const goOn = () => { const last = indexOf(K.at); const from = Math.max(0, last); const next = HT.ALL.findIndex((t, i) => i >= from && !isDone(t)); return next >= 0 ? next : HT.ALL.findIndex(t => !isDone(t)); };
  /* Solved tasks that come back after some days, the longest waiting first (the same days as in the coding lab). */
  const due = () => HT.ALL.filter(t => isDone(t) && PZ.dueAt(K, t.id) <= Date.now()).sort((a, b) => PZ.dueAt(K, a.id) - PZ.dueAt(K, b.id));
  /* The first time all fields are shown, so the student chooses; later it goes on where they were. */
  function begin({ hub: all = false } = {}) { const at = goOn(); if (at >= 0 && K.at && !all && !due().length) open(at); else S = { hub: true, won: '' }; }

  // ───────── the page of all tasks
  function hubHtml() {
    const n = doneCount(); const at = goOn(); const next = at >= 0 ? HT.ALL[at] : null; const tile = (what, v, icon, title, kind) => `<button class="lab-tile ${kind}" type="button" data-hd-do="${what}" data-v="${esc(v)}"><i>${icon}</i><span>${esc(title)}</span></button>`;
    const group = f => `<section class="lab-group" data-tone="${f.tone}"><header><h2>${f.title}</h2><p>${f.about}</p></header><div class="lab-grid">${f.tasks.map(t => tile('to', indexOf(t.id), isDone(t) ? ICON.check : t.n, t.title, `${isDone(t) ? 'done' : ''}${next === t ? ' next' : ''}`)).join('')}</div></section>`;
    const back = due(); const one = back.length === 1; const again = back.length ? `<section class="lab-again"><div><h2>Do you still know it?</h2><p>${one ? 'One task is' : `${back.length} tasks are`} back. Solve ${one ? 'it' : 'them'} again from the start, without hints. ${one ? 'It comes' : 'They come'} back later each time you know ${one ? 'it' : 'them'}.</p></div><button class="btn btn-quiet" type="button" data-hd-do="again">Repeat ${back.length}</button></section>` : '';
    const boards = `<section class="lab-group"><header><h2>Your boards</h2><p>Any subject: write it once, then play it</p></header><div class="lab-grid">${Object.entries(HT.MAKE).map(([kind, m]) => tile('make', kind, ICON.plus, m.name, 'make')).join('')}${K.boards.map(b => tile('board', b.id, b.solved ? ICON.check : ICON.hand, b.title, b.solved ? 'done' : '')).join('')}</div></section>`;
    const talks = `<section class="lab-group" data-tone="7"><header><h2>Speaking</h2><p>Practice a talk or a report, and hear yourself</p></header><div class="lab-grid">${TALK.STARTERS.map((s, i) => tile('talk', i, ICON.plus, s.title, 'make')).join('')}${K.talks.map(t => tile('talk', t.id, ICON.mic, t.title, '')).join('')}</div></section>`;
    return `<div class="lab-hub" data-hd-body><div class="lab-hub-in"><header class="lab-hub-top"><div><p class="lr-kicker">Hands-on lab</p><h1 tabindex="-1" data-hd-title>${esc(S.won || (n === N ? 'You solved every task' : n ? 'Go on where you were' : 'Learn it by doing it'))}</h1><p class="lab-hub-line">${n === N ? 'Make a board of your own, or play any task again.' : n ? `${n} of ${N} solved. Next: ${esc(next.title)}.` : 'Pick any task. Nothing is locked.'}</p>${next ? `<button class="btn lab-go" type="button" data-hd-do="to" data-v="${at}" data-hd-next>${n ? 'Go on' : 'Start'}${ICON.next}</button>` : ''}</div><div class="lab-hub-art" aria-hidden="true">${SC.actor('ask', S.won || n === N ? 'cheer' : 'wave', { on: 'data-hd-do' })}${SC.actor('tell', S.won ? 'clap' : 'show', { on: 'data-hd-do' })}</div></header>
      ${again}${boards}${talks}${HT.FIELDS.map(group).join('')}</div></div>`;
  }

  // ───────── the page of one task
  /* The events of a ledger are listed beside its accounts, each with its own mark; here they are one goal. */
  const goalsOf = () => (task().kind === 'ledger' ? [{ say: 'Everything is booked, left and right' }] : task().goals); const resultsOf = () => (!S.report ? [] : task().kind === 'ledger' ? [{ ok: HT.solvedBy(S.report.results) }] : S.report.results);
  const goalsHtml = () => (!playable() ? '' : goalsOf().map((g, i) => { const r = resultsOf()[i]; const how = !r ? '' : r.ok ? 'ok' : 'no'; return `<li class="${how}"><i>${how === 'ok' ? ICON.check : how === 'no' ? ICON.x : ''}</i><span>${esc(g.say)}<span class="sr-only">${how === 'ok' ? ', done' : how === 'no' ? ', not yet' : ''}</span></span></li>`; }).join(''));
  function coachHtml() {
    const t = task(); const hints = t.hints.length; const link = (what, text) => `<button class="link-btn" type="button" data-hd-do="${what}">${text}</button>`; const more = hints ? link('hint', S.hint ? (S.hint < hints ? 'Next hint' : 'First hint again') : 'Give me a hint') + (S.told >= hints && !S.solved ? link('solution', 'Show me a solution') : '') : ''; const box = (how, html) => `<div class="lab-say ${how}">${html}</div>`;
    if (t.trouble) return box(S.board.text.trim() ? 'hint' : '', `<p>${esc(S.board.text.trim() ? t.trouble : 'What do you have to know? Write it on the left.')}</p>${S.board.text.trim() ? '' : link('example', 'Fill in an example')}`);
    if (S.note) return box('', `<p>${S.note.words}</p>${S.past.length ? link('undo', 'Bring mine back') : ''}${S.again || S.note.whole ? '' : more}`);
    if (S.again && !S.solved) return box(S.report ? 'no' : '', `<p>${S.report ? `<b>Not yet</b>${esc(S.report.say)}` : S.demo ? TRIES : 'This one is back. Do you still know how it goes?'}</p>${S.peeked ? '' : link('solution', 'Show me a solution')}`);
    if (S.asked) return box('hint', `<p><b>Hint ${S.hint}</b>${esc(t.hints[S.hint - 1])}</p>${more}`);
    if (S.solved) return box('ok', `<p><b>${S.again && !S.peeked ? 'You still know it' : 'It works'}</b>${esc(t.learned)}${S.days ? ` It comes back ${S.days === 1 ? 'tomorrow' : `in ${S.days} days`}.` : ''}</p>`); if (S.report) return box('no', `<p><b>Not yet</b>${esc(S.report.say)}</p>${more}${t.own && S.tries > 1 ? link('solution', 'Show me') : ''}`);
    return box('', `<p>${t.own ? 'Your board is ready. How much do you still know?' : 'Try something. Nothing can break here.'}</p>${more}`);
  }
  function footHtml() {
    const t = task(); const next = !t.own && (S.again ? S.solved : isDone(t) || S.solved); const left = S.again && next ? due().length : 0;
    return `<div class="lr-do"><button class="btn btn-quiet" type="button" data-hd-do="reset"${playable() ? '' : ' disabled'}>${ICON.again}Start over</button><button class="icon-btn hd-undo" type="button" data-hd-do="undo" aria-label="Undo" title="Undo (Ctrl+Z)"${S.past.length ? '' : ' disabled'}>${ICON.undo}</button>${t.own ? `<button class="btn btn-quiet" type="button" data-hd-do="remove">${ICON.bin}Delete</button>` : ''}</div><p class="lr-tip">${TIPS[t.kind]}</p>
      <div class="lr-do"><button class="btn${S.solved ? ' btn-quiet' : ''}" type="button" data-hd-do="check"${playable() ? '' : ' disabled'}>${ICON.check}${S.solved ? 'Check again' : 'Check'}</button>${next ? `<button class="btn${S.solved ? '' : ' btn-quiet'}" type="button" data-hd-do="next" data-hd-next>${S.again ? (left ? 'Next to repeat' : 'All tasks') : t.n === t.of ? 'All tasks' : 'Next task'}${ICON.next}</button>` : t.own && S.solved ? `<button class="btn" type="button" data-hd-do="hub" data-hd-next>All boards${ICON.next}</button>` : ''}</div>`;
  }
  const dotsHtml = () => (task().own || S.again ? '' : HT.FIELDS[task().fieldAt].tasks.map(t => `<button type="button" data-hd-do="to" data-v="${indexOf(t.id)}" class="${isDone(t) ? 'on' : ''}${t === task() ? ' now' : ''}" aria-label="${esc(t.title)}${isDone(t) ? ', solved' : ''}" title="${esc(t.title)}"${t === task() ? ' aria-current="step"' : ''}><i></i></button>`).join(''));
  /* What is drawn: the arrangement, or for a moment one of the ways its switches can stand. */
  const shown = () => (S.demo ? { ...S.now, on: S.demo } : S.now); const TRIES = 'Every way the switches can stand, one after the other.';
  const stageHtml = () => (playable() ? stage().html(task(), shown(), { pick: S.pick, told: Boolean(S.report) }) : '<p class="hd-wait">Your board appears here while you write.</p>');
  function writeHtml() {
    const m = HT.MAKE[S.board.kind]; if (!S.edit) return `<button class="btn btn-quiet hd-change" type="button" data-hd-do="edit">${ICON.pen}Change what is on it</button>`;
    return `<label class="hd-write"><span>${m.how}</span><textarea data-hd-text maxlength="${HT.BOARD.text}" spellcheck="false" placeholder="${esc(m.example)}">${esc(S.board.text)}</textarea></label><button class="btn btn-quiet hd-change" type="button" data-hd-do="cover">Hide the answers</button>`;
  }
  function insideHtml() {
    const x = `<button class="icon-btn lr-x" type="button" data-hd-do="leave" aria-label="Close the hands-on lab" title="Close. Everything is kept (Esc)">${ICON.x}</button>`; if (S.hub) return `<header class="lr-top focus-bar">${x}<span class="lr-count"></span></header>${hubHtml()}`;
    const t = task(); const field = t.own ? 'Your boards' : HT.FIELDS[t.fieldAt].title;
    return `<header class="lr-top focus-bar">${x}<button class="icon-btn lab-all" type="button" data-hd-do="hub" aria-label="All tasks" title="All tasks">${ICON.all}</button><nav class="ll-dots" aria-label="Tasks" data-hd-dots>${dotsHtml()}</nav><span class="lr-count"><small data-hd-count>${t.own ? '' : `${doneCount()} of ${N}`}</small></span></header>
      <div class="hd-body k-${t.kind}" data-hd-body><div class="hd-left"><section class="lab-task" aria-label="The task"><p class="lr-kicker">${field}${t.own ? '' : `<span>${S.again ? 'From memory' : `${t.n} of ${t.of}`}</span>${LI ? `<button class="icon-btn hd-ear" type="button" data-hd-do="hear" data-hd-ear aria-pressed="false" aria-label="Read the task aloud" title="Read the task aloud (L)">${ICON.ear}</button>` : ''}`}</p>${t.own ? `<input class="lab-name" data-hd-name maxlength="${HT.BOARD.title}" value="${esc(t.title)}" aria-label="The name of your board" spellcheck="false">` : `<h1 tabindex="-1" data-hd-title>${esc(t.title)}</h1>`}${t.task.map(line => `<p>${esc(line)}</p>`).join('')}</section>${t.own ? `<div class="hd-own" data-hd-write>${writeHtml()}</div>` : ''}<ul class="lab-checks" data-hd-goals aria-label="To solve it">${goalsHtml()}</ul>${SCN.whereOf(t) === 'side' ? `<div class="hs-side" aria-hidden="true">${SCN.html(t)}</div>` : ''}<div class="lab-coach"><div class="lab-coach-who" data-hd-who>${SC.actor('tell', 'show', { on: 'data-hd-do' })}</div><div data-lab-coach data-hd-coach>${coachHtml()}</div></div></div>
      <section class="hd-scene" aria-label="What you work on" data-hd-stage>${stageHtml()}</section></div>
      <footer class="lr-foot ll-foot"><div class="lr-foot-in" data-hd-foot>${footHtml()}</div></footer>`;
  }
  const html = () => (S ? `<div class="ln-root lr ll lab hands" data-hands data-tone="${S.hub ? 3 : toneOf(S.task)}">${insideHtml()}</div>` : '');

  // ───────── painting what changed
  /* The same control again after its picture was drawn anew, so the keys go on where they were. */
  const nameOf = el => { const b = el && el.closest && el.closest('[data-hd-do], [data-hd-grab]'); if (!b || !root().contains(b)) return ''; return b.dataset.hdGrab ? `[data-hd-grab="${b.dataset.hdGrab}"]` : `[data-hd-do="${b.dataset.hdDo}"]${b.dataset.v === undefined ? '' : `[data-v="${CSS.escape(b.dataset.v)}"]`}`; };
  /* What markup cannot say under this page's rules: where the parts of a drawing are, and the place around the task. */
  const dressed = ({ first = false } = {}) => {
    if (!playable()) return; const s = stage(); const box = $('[data-hd-stage]'); const now = shown(); for (const g of box.querySelectorAll('[data-t]')) { const [x, y] = g.dataset.t.split(','); g.style.transform = `translate(${x}px, ${y}px)`; }
    if (s.after) s.after(box, task(), now, { told: Boolean(S.report) }); SCN.show($('[data-hd-body]'), task(), now, { first });
  };
  function paint({ all = true, from = null } = {}) {
    const held = nameOf(document.activeElement); const set = (name, text) => { const box = $(`[data-hd-${name}]`); if (box && box.innerHTML !== text) box.innerHTML = text; };
    const box = $('[data-hd-stage]'); const spots = MO.take(box); if (from && !MO.reduced()) spots.set(from.name, from); MO.patch(box, stageHtml()); dressed(); MO.settle(box, spots); MO.patch($('[data-hd-foot]'), footHtml()); if (all) { set('goals', goalsHtml()); set('coach', coachHtml()); }
    if (held && !root().contains(document.activeElement)) { const b = $(held) || $('[data-hd-do="check"]:not(:disabled)'); if (b && !b.disabled) b.focus({ preventScroll: true }); }
  }
  /* The student moved something: what was said belongs to the old arrangement. */
  const PAST = 60;
  function set(state, { quiet = false, past = true, sound = 'snug', from = null } = {}) {
    if (past) { S.past = [...S.past, S.now].slice(-PAST); S.ahead = []; } calm(); mute(); S.now = state; const told = S.report || S.asked || S.note; S.note = null; S.report = null; S.solved = false; S.asked = false; paint({ all: Boolean(told), from }); saveSoon(); if (sound && SND) SND.play(sound); if (!quiet) say(stage().says(task(), S.now));
  }
  function apply(r, what) { if (!r) return; if (r.pick !== undefined) S.pick = r.pick; if (r.state) set(r.state, { sound: stage().sound ? stage().sound(what) : 'snug' }); else { if (SND && r.pick) SND.play('tap'); paint({ all: false }); } }
  /* One step back, and forward again. */
  function undo(way = -1) { const [out, into] = way < 0 ? ['past', 'ahead'] : ['ahead', 'past']; if (!playable() || !S[out].length) return; const to = S[out][S[out].length - 1]; S[out] = S[out].slice(0, -1); S[into] = [...S[into], S.now]; S.pick = ''; set(to, { past: false, sound: 'off' }); }

  // ───────── the switches, tried one after the other
  let demo = 0; const calm = () => { clearTimeout(demo); demo = 0; if (S) S.demo = null; };
  /* After a check Perflw flips the switches the way the check did, so the student sees what was tried. The arrangement stays as it is. */
  function tryAll() {
    const t = task(); if (t.kind !== 'circuit' || MO.reduced() || !S.now.wires.length) return; const ways = HT.waysOf(t); if (ways.length < 2) return; const mine = S; let i = 0;
    const step = () => { if (S !== mine || !root()) return; if (i === ways.length) { S.demo = null; paint({ all: false }); return; } S.demo = ways[i]; i += 1; if (SND) SND.play('flip'); paint({ all: false }); demo = setTimeout(step, 620); }; demo = setTimeout(step, 260);
  }

  // ───────── reading the task aloud (listen.js)
  const ear = on => { const b = $('[data-hd-ear]'); if (b) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Stop reading' : 'Read the task aloud'); } };
  function mute() { if (!LI || !LI.at().reading) return; LI.stop(); ear(false); }
  async function hear() {
    if (!LI) return; if (LI.at().reading) { mute(); return; } const mine = S; const all = await LI.voices(); if (S !== mine || !root()) return; if (!all.length) { H.toast('Windows has no voice to read with. Add one in Windows Settings, Time & language, Speech.'); return; }
    const words = S.asked || S.solved || S.report ? [...root().querySelectorAll('[data-hd-coach] p')] : [...root().querySelectorAll('.lab-task h1, .lab-task > p:not(.lr-kicker)')]; ear(true); LI.read(words.map(el => ({ el })), { wait: 60, done: () => ear(false), fail: () => { ear(false); H.toast('The computer could not read this aloud. Is there a sound output?'); } });
  }

  function check() {
    if (!playable()) return; calm(); mute(); const t = task(); S.report = rules().judge(t, S.now); S.solved = HT.solvedBy(S.report.results); S.asked = false; S.note = null; S.pick = ''; S.tries += 1; const first = S.solved && !(t.own ? S.board.solved : isDone(t));
    if (S.solved) { if (t.own) S.board.solved = true; if (S.again) remembered(t); else save({ done: true }); } paint(); if (t.kind === 'atoms') SCN.react($('[data-hd-stage]'), t, S.now); if (t.kind === 'circuit') tryAll();
    const box = $('[data-hd-stage]'); if (!MO.reduced()) box.animate(S.solved ? [{ boxShadow: 'inset 0 0 0 3px var(--right)' }, { boxShadow: 'inset 0 0 0 1px var(--hair)' }] : [0, -5, 4, -2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: S.solved ? 1100 : 300, easing: 'ease-out' }); const dots = $('[data-hd-dots]'); if (dots) dots.innerHTML = dotsHtml(); if (!t.own) $('[data-hd-count]').textContent = `${doneCount()} of ${N}`; const who = $('[data-hd-who] .sc-who'); if (who) SC.play(who, S.solved ? ['clap', 'show'] : ['shrug', 'show']);
    if (SND) SND.play(S.solved ? (first ? 'win' : 'right') : 'wrong'); say(S.solved ? `It works. ${t.learned}` : `Not yet. ${S.report.say}`); if (!S.solved) return;
    const next = $('[data-hd-next]'); if (next) next.focus({ preventScroll: true }); const RD = window.PerflwLearningRound; if (first && RD && !MO.reduced()) RD.sparks($('[data-hd-goals]'), 26, 2, root());
  }

  /* Done again from memory: when it comes back depends on whether a solution was needed. Counted once each time it is opened. */
  function remembered(t) {
    if (S.days) return; const step = K.again && K.again[t.id] ? K.again[t.id].step : 1; const to = S.peeked ? 0 : Math.min(step + 1, PZ.DAYS.length - 1); S.days = PZ.DAYS[to]; K.again = { ...K.again, [t.id]: PZ.nextTime(to, Date.now()) };
    window.learningData.handsAgain({ id: t.id, known: !S.peeked }).catch(error => H.toast(error.message || 'This could not be saved.', { error: true }));
  }

  // ───────── going somewhere
  function arrive() { if (S.hub) { const b = $('[data-hd-next]') || $('[data-hd-title]'); if (b) b.focus({ preventScroll: true }); return; } dressed({ first: true }); const text = $('[data-hd-text]'); const b = text || $('[data-hd-title]'); if (b) b.focus({ preventScroll: true }); }
  function repaint(way) { mute(); const box = root(); box.dataset.tone = S.hub ? 3 : toneOf(S.task); box.innerHTML = insideHtml(); arrive(); const body = $('[data-hd-body]'); if (body && !MO.reduced()) body.animate([{ opacity: 0, transform: way ? `translateX(${44 * way}px)` : 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); }
  function go(to, how) { if (!HT.ALL[to] || (!S.hub && !how && S.task === HT.ALL[to])) return; const way = S.hub || S.task.own || how ? 1 : to > indexOf(S.task.id) ? 1 : -1; calm(); save(); open(to, how); repaint(way); if (SND) SND.play('flow'); say(`${S.task.title}. ${S.task.task.join(' ')}`); }
  function hub(won = '') { calm(); save(); S = { hub: true, won }; repaint(0); if (SND) SND.play(won ? 'win' : 'flow'); say(won || 'All tasks'); }
  const repeat = () => { const [first] = due(); if (first) go(indexOf(first.id), { again: true }); else hub(); };
  function next() { const t = task(); if (S.again) { repeat(); return; } if (t.n < t.of) { go(indexOf(t.id) + 1); return; } const f = HT.FIELDS[t.fieldAt]; hub(f.tasks.every(isDone) ? f.won : ''); }
  function make(kind) { const board = HT.cleanBoard({ id: `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, kind, title: '', text: '' }); save(); openBoard(board, { edit: true }); S.kept = ''; repaint(1); if (SND) SND.play('flow'); }
  function removeBoard() {
    const { board } = S; clearTimeout(timer); const at = K.boards.indexOf(board); if (at < 0) { S = { hub: true, won: '' }; repaint(0); return; } K.boards = K.boards.filter(b => b !== board); S = { hub: true, won: '' }; repaint(0); const gone = window.learningData.handsOwnRemove({ id: board.id }).catch(error => { K.boards.splice(at, 0, board); if (S && S.hub) repaint(0); H.toast(error.message || 'It could not be deleted.', { error: true }); });
    H.toast(`“${board.title}” is deleted.`, { action: { label: 'Undo', run: () => gone.then(() => window.learningData.handsOwn({ item: { ...board } })).then(() => { if (!K.boards.includes(board)) K.boards.splice(at, 0, board); if (S && S.hub) repaint(0); }).catch(error => H.toast(error.message, { error: true })) } });
  }
  /* The text of a board changed: the board is a new one. */
  function wrote(text) { S.board.text = text; S.board.solved = false; const t = HT.boardTask(S.board, turns); Object.assign(S, { task: t, now: t.trouble ? null : HT.KINDS[t.kind].begin(t), pick: '', report: null, solved: false, asked: false, note: null, tries: 0, past: [], ahead: [] }); paint(); saveSoon(); }
  function edit(on) { S.edit = on; $('[data-hd-write]').innerHTML = writeHtml(); if (!on) { S.now = playable() ? rules().begin(task()) : null; S.report = null; S.solved = false; paint(); } const b = on ? $('[data-hd-text]') : $('[data-hd-do="edit"]'); if (b) b.focus({ preventScroll: true }); }
  /* Another arrangement in place of the student's, which can come back. Strata says it, because a message would cover the scene. */
  function replace(state, words, whole = false) { S.pick = ''; if (JSON.stringify(state) !== JSON.stringify(S.now)) set(state); S.report = null; S.solved = false; S.asked = false; S.note = { words, whole }; paint(); }

  // ───────── the pointer
  let held = null; let quiet = 0; // what is being dragged; a click that only ends a drag does nothing
  const letGo = () => { if (held && held.ghost) held.ghost.remove(); held = null; const r = root(); if (r) { r.classList.remove('dragging'); for (const o of r.querySelectorAll('.over, .held')) o.classList.remove('over', 'held'); } };
  function pointers(box) {
    const at = e => { const el = document.elementFromPoint(e.clientX, e.clientY); return { x: e.clientX, y: e.clientY, el }; };
    box.addEventListener('pointerdown', e => { quiet = 0; if (!S || S.hub || e.button || !playable() || !e.target.closest('[data-hd-stage]')) return; const what = stage().grab(task(), e.target); if (!what) return; held = { what, x: e.clientX, y: e.clientY, moved: false, card: e.target.closest('.hd-chip, .hd-card'), id: e.pointerId, task: S.task }; });
    window.addEventListener('pointermove', e => {
      if (!held || e.pointerId !== held.id) return; if (!S || S.task !== held.task || !root()) { letGo(); return; } if (!held.moved) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return; held.moved = true; S.pick = ''; root().classList.add('dragging'); calm(); if (held.card && S.task.kind !== 'connect') { const r = held.card.getBoundingClientRect(); const g = held.card.cloneNode(true); g.removeAttribute('data-hd-do'); g.className += ' ghost'; g.style.setProperty('width', `${r.width}px`); g.style.setProperty('left', `${r.left}px`); g.style.setProperty('top', `${r.top}px`); root().append(g); held.ghost = g; held.card.classList.add('held'); } }
      if (held.ghost) held.ghost.style.setProperty('translate', `${e.clientX - held.x}px ${e.clientY - held.y}px`); const to = stage().drag(task(), S.now, held.what, at(e), root()); if (to) { set(to, { quiet: true, past: !held.kept, sound: stage().sound ? stage().sound('drag') : 'snug' }); if (held) held.kept = true; } const over = root().querySelector('.over'); const now = at(e).el; const drop = now && now.closest('[data-hd-drop], .hd-dot, .hd-card'); if (over && over !== drop) over.classList.remove('over'); if (drop && root().contains(drop)) drop.classList.add('over');
    });
    window.addEventListener('pointerup', e => { if (!held || e.pointerId !== held.id) return; const h = held; const spot = at(e); const g = h.ghost && h.ghost.getBoundingClientRect(); const from = g ? { name: h.card.dataset.flip, left: g.left, top: g.top } : null; letGo(); if (!h.moved || !S || S.task !== h.task || !root()) return; quiet = Date.now(); const to = stage().drop(task(), S.now, h.what, spot, root()); if (to) set(to, { from, sound: stage().sound ? stage().sound('drop') : 'snug' }); else { paint({ all: false, from }); say(stage().says(task(), S.now)); } });
    window.addEventListener('pointercancel', () => { const on = held; letGo(); if (on && S && !S.hub && root()) paint({ all: false }); });
  }
  let wired = null;
  function mount() {
    const box = root(); if (!S || !box) return; if (!wired) { wired = true; pointers(document); }
    if (!box.hdReady) { box.hdReady = true; box.addEventListener('input', e => { if (!S || !S.board) return; if (e.target.matches('[data-hd-text]')) { e.stopPropagation(); wrote(e.target.value); } else if (e.target.matches('[data-hd-name]')) { e.stopPropagation(); S.board.title = e.target.value.trim().slice(0, HT.BOARD.title) || HT.MAKE[S.board.kind].title; saveSoon(); } }); }
    arrive();
  }

  // ───────── clicks and keys
  function close() { calm(); mute(); letGo(); save(); S = null; after.leave(); }
  function click(event) {
    if (!S) return false; const b = event.target.closest('[data-hd-do]'); if (!b) return Boolean(event.target.closest('[data-hands]')); if (Date.now() - quiet < 60 && b.closest('[data-hd-stage]')) return true; const v = b.dataset.v; const what = b.dataset.hdDo;
    switch (what) {
      case 'check': check(); break; case 'next': next(); break; case 'to': go(Number(v)); break; case 'hub': hub(); break; case 'leave': close(); break; case 'poke': SC.poke(b); break; case 'make': make(v); break; case 'remove': removeBoard(); break; case 'edit': edit(true); break; case 'cover': edit(false); break;
      case 'board': { const board = K.boards.find(x => x.id === v); if (board) { openBoard(board); repaint(1); if (SND) SND.play('flow'); say(board.title); } break; }
      case 'talk': { const talk = K.talks.find(t => t.id === v) || null; const list = K.talks; S = null; after.talk({ talk, from: talk ? {} : TALK.STARTERS[Number(v)], list }); break; }
      case 'example': { const area = $('[data-hd-text]'); area.value = HT.MAKE[S.board.kind].example; wrote(area.value); area.focus(); break; }
      case 'hint': { const t = task(); S.hint = S.hint < t.hints.length ? S.hint + 1 : 1; S.told = Math.max(S.told, S.hint); S.asked = true; S.note = null; paint(); say(t.hints[S.hint - 1]); break; }
      case 'undo': undo(); break; case 'hear': hear(); break; case 'again': repeat(); break;
      case 'reset': replace(rules().begin(task()), 'Everything is back at the start.'); break; case 'solution': S.peeked = true; replace(rules().solve(task()), 'This is one way to do it. Look at it, then check it.', true); break;
      default: if (playable()) { if (S.demo) calm(); apply(stage().press(task(), S.now, what, v, { pick: S.pick }), what); } break;
    }
    return true;
  }
  function key(event) {
    if (!S || !$('[data-hd-body]')) return false; const take = () => { event.preventDefault(); event.stopPropagation(); return true; }; const el = event.target; const writing = el.matches && el.matches('textarea, input');
    if (event.key === 'Escape') { if (held) { letGo(); paint({ all: false }); } else if (!S.hub && S.pick) { S.pick = ''; paint({ all: false }); } else if (writing) { const b = $('[data-hd-do="check"]:not(:disabled)'); if (b) b.focus(); else el.blur(); } else close(); return take(); }
    if (S.hub || writing && !(event.key === 'Enter' && (event.ctrlKey || event.metaKey))) return false; if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { if (!event.repeat) check(); return take(); } if (!writing && (event.ctrlKey || event.metaKey) && !event.altKey && /^[zy]$/i.test(event.key)) { undo(event.key.toLowerCase() === 'y' || event.shiftKey ? 1 : -1); return take(); } if (event.ctrlKey || event.metaKey || event.altKey || !playable()) return false;
    if (event.key.toLowerCase() === 'l' && !event.repeat && !task().own) { hear(); return take(); }
    const by = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key]; if (by && el.closest('[data-hd-stage]')) { const to = stage().arrow(task(), S.now, stage().grab(task(), el), by); if (to && stage().grab(task(), el)) { S.pick = ''; if (JSON.stringify(to) !== JSON.stringify(S.now)) set(to, { sound: stage().sound ? stage().sound('drag') : 'snug' }); return take(); } return false; }
    // Parts of a drawing are no real buttons: Enter and Space press them.
    if ((event.key === 'Enter' || event.key === ' ') && el.closest('svg [data-hd-do]')) { if (!event.repeat) click({ target: el }); return take(); } return false;
  }
  window.addEventListener('resize', () => { if (S && !S.hub && $('[data-hd-stage]')) dressed(); });

  // ───────── its card on the Learning page
  function cardHtml() {
    const n = doneCount(); const at = K ? goOn() : -1; const dots = HT.FIELDS.map(f => { const done = f.tasks.filter(isDone).length; return `<i class="${done === f.tasks.length ? 'on' : done ? 'some' : ''}"></i>`; }).join('');
    return `<button class="lab-card" type="button" data-ln="hands" data-tone="2"><span class="lab-card-i">${ICON.hand}</span><span class="lab-card-t"><strong>Hands-on lab</strong><span>${n && at >= 0 ? `Next: ${esc(HT.ALL[at].title)}` : 'Run a market, keep the books, wire lamps, balance atoms, practice a talk, or make your own board.'}</span></span><span class="lab-card-n"><span class="lab-card-d" aria-hidden="true">${dots}</span><small>${n === N ? 'All tasks solved' : n ? `${n} of ${N} solved` : `${N} tasks`}</small></span></button>`;
  }
  const drop = () => { calm(); mute(); letGo(); if (S) save(); S = null; };
  window.PerflwHands = {
    init: (helpers, hooks) => { H = helpers; after = hooks; }, load, begin, html, mount, click, key, cardHtml, active: () => Boolean(S), playing: () => Boolean(S), subjectId: () => null,
    at: () => (S ? { hub: Boolean(S.hub), id: S.hub ? '' : S.task.id, own: Boolean(S.board), solved: Boolean(S.solved), again: Boolean(S.again), trying: Boolean(S.demo), now: S.now || null, pick: S.pick || '' } : null), forget: drop, settle: drop, reset: () => { clearTimeout(timer); calm(); mute(); letGo(); S = null; K = null; loading = null; owner += 1; },
  };
})();
