'use strict';
/* One project, three views, with nothing to set up: the written page, a board (To do, Doing, Done) and a timeline. All of them show the
   same tasks, milestones and schedules, so a change in one is a change in all. Also the facts under the title: status, deadline,
   progress and the task that comes next. The rules are in project-plan.js; projects.js hands over its tools in init(). */
(function () {
  const M = window.PerflwProjectModel; const L = window.PerflwProjectPlan; const MO = window.PerflwMotion;
  if (!M || !L || !MO) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VIEWS = [['page', 'Page'], ['board', 'Board'], ['timeline', 'Timeline']];
  const STATUSES = [['planned', 'Planned'], ['active', 'Active'], ['on-hold', 'On hold'], ['completed', 'Completed']];
  const DAY_PX = 26; const DONE_SHOWN = 20;
  let C = null; let drag = null; // a card on the board, or a bar on the timeline
  const store = 'perflw-project-views';
  const views = () => { try { const all = JSON.parse(localStorage.getItem(store) || '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; } };
  const viewOf = id => (VIEWS.some(([key]) => key === views()[id]) ? views()[id] : 'page');
  function keepView(id, view) { const all = views(); delete all[id]; if (view !== 'page') all[id] = view; try { localStorage.setItem(store, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-200)))); } catch { /* the page opens in its first view next time */ } }
  const chart = (sign, body) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${sign}">${body}</svg>`;
  const SIGNS = { page: chart('v-page', '<path d="M5 3.5h7l3 3v10H5z"/><path d="M7.5 9.5h5M7.5 12.5h3.5"/>'), board: chart('v-board', '<rect x="3" y="4" width="4" height="12" rx="1.2"/><rect x="8" y="4" width="4" height="8" rx="1.2"/><rect x="13" y="4" width="4" height="10" rx="1.2"/>'), timeline: chart('v-time', '<path d="M3 5.5h7M7 10h8M11 14.5h6"/>') };

  // ───────── the facts under the title
  const plannedFor = e => { const day = M.localDay(e.starts_at); const n = L.daysBetween(C.today(), day); return `${n === 0 ? 'today' : n === 1 ? 'tomorrow' : C.dayLabel(day)}, ${C.H.fmtTime(M.localTime(e.starts_at))}`; };
  function nextHtml(page) {
    const next = L.nextTask(page.tasks, C.today()); if (!next || page.pstatus === 'completed') return '';
    const late = next.day && next.day < C.today(); const set = page.events.filter(e => e.task_id === next.id && Date.parse(e.ends_at || e.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
    return `<div class="pj-next"><span class="pj-next-mark">Next</span><button class="pj-next-name" type="button" data-pj="next-open" data-id="${esc(next.id)}" title="Edit task">${esc(next.title)}</button>
      ${next.day ? `<span class="pj-next-when${late ? ' late' : ''}">${esc(L.away(next.day, C.today()))}</span>` : ''}
      ${set ? `<button class="pj-quiet" type="button" data-pj="open-cal" data-day="${M.localDay(set.starts_at)}" data-ref="${esc(set.id)}" title="Open this day">${C.H.icon('calendar')}Planned ${esc(plannedFor(set))}</button>` : `<button class="pj-quiet" type="button" data-pj="plan-task" data-id="${esc(next.id)}">${C.H.icon('calendar')}Plan</button>`}<button class="pj-quiet" type="button" data-pj="focus-task" data-id="${esc(next.id)}">${C.H.icon('clock')}Focus</button></div>`;
  }
  function factsHtml(page) {
    const day = page.targetDate; const late = day && day < C.today() && page.pstatus !== 'completed'; const progress = M.todoProgress(page.tasks);
    return `<div class="pj-facts"><div class="pj-chips">
      <label class="pj-fact st-${esc(page.pstatus)}"><i class="pj-status-dot" aria-hidden="true"></i><select data-pj-prop="pstatus" aria-label="Status">${STATUSES.map(([key, label]) => `<option value="${key}"${page.pstatus === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      <label class="pj-fact pj-due${late ? ' late' : ''}${day ? '' : ' unset'}">${C.H.icon('calendar')}<span>${day ? `Due ${esc(C.dayLabel(day))}, ${esc(L.away(day, C.today()))}` : 'Set a deadline'}</span><input type="date" data-pj-prop="targetDate" value="${esc(day)}" aria-label="Deadline"></label>
      ${progress.total ? `<span class="pj-fact pj-done-fact"><span class="pj-ring" role="progressbar" aria-label="Tasks done" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.done}"><i data-pj-w="${progress.pct}"></i></span>${progress.done} of ${progress.total} done</span>` : ''}
    </div>${nextHtml(page)}</div>`;
  }
  function barHtml(page) {
    const loose = page.tasks.filter(t => !t.completed_at && !page.events.some(e => e.task_id === t.id && Date.parse(e.ends_at || e.starts_at) > Date.now())).length;
    return `<div class="pj-views"><div class="toggle-track" role="tablist" aria-label="Views of this project">${VIEWS.map(([key, label]) => `<button class="toggle-pill${page.view === key ? ' active' : ''}" type="button" role="tab" aria-selected="${page.view === key}" data-pj="view" data-view="${key}">${SIGNS[key]}<span>${label}</span></button>`).join('')}</div>
      <span class="pj-gap"></span>${loose ? `<button class="pj-quiet" type="button" data-pj="plan-all" title="Give every open task a free time on Today">${C.H.icon('calendar')}Plan ${loose === 1 ? 'the open task' : `${loose} open tasks`}</button>` : ''}
      ${window.PerflwProjectRail.buttonHtml(page)}<button class="icon-btn" type="button" data-pj="page-menu" aria-haspopup="menu" aria-label="Project options" title="Options">${C.ic('more')}</button></div>`;
  }
  /* After a change in tasks or dates: the facts, the count of open tasks and the timeline. A field that is in use keeps its focus. */
  function refresh(page) {
    const facts = $('.pj-facts'); if (!facts) return; const a = document.activeElement; const prop = a && a.closest('.pj-facts') && a.dataset.pjProp;
    facts.outerHTML = factsHtml(page); C.fit($('.pj-facts')); if (prop) { const el = $(`[data-pj-prop="${prop}"]`); if (el) el.focus(); }
    const bar = $('.pj-views'); const held = a && a.closest('.pj-views') && a.dataset.pj; if (bar) bar.outerHTML = barHtml(page); if (held) { const el = $(`.pj-views [data-pj="${held}"]${held === 'view' ? '.active' : ''}`); if (el) el.focus(); }
    if (page.view === 'timeline') paintTimeline(page);
  }
  function setView(page, view) {
    if (page.view === view) return; const order = VIEWS.map(([key]) => key); const kind = order.indexOf(view) > order.indexOf(page.view) ? 'next' : 'prev';
    page.view = view; page.todoAdd = false; page.todoEdit = null; keepView(page.id, view); const strips = MO.takeStrips($('.pj-views'));
    MO.change(() => { C.paintMain(page); $('.pj-views').outerHTML = barHtml(page); }, { kind, parts: { page: '.pj-main' } }); MO.settleStrips($('.pj-views'), strips);
    const on = $('.pj-views .toggle-pill.active'); if (on) on.focus({ preventScroll: true });
  }
  const viewHtml = page => (page.view === 'board' ? boardHtml(page) : timelineHtml(page));
  /* Work that needs the sizes on screen: the timeline opens with today in view. */
  function mounted(page) { if (page.view === 'timeline') layTimeline(true); }

  // ───────── the board
  function boardHtml(page) {
    return `<section class="pj-board" aria-label="Board">${L.board(page.tasks, page.events, C.today()).map(lane => {
      const shown = lane.id === 'done' && !page.allDone ? lane.cards.slice(0, DONE_SHOWN) : lane.cards; const adding = page.todoAdd && (page.todoAdd === lane.id || (page.todoAdd === true && lane.id === 'todo'));
      return `<div class="pj-lane" data-lane="${lane.id}"><h2 class="pj-lane-head">${lane.label}<span>${lane.cards.length || ''}</span></h2>
        <ul class="pj-todo-list" aria-label="${lane.label}">${shown.map(card => C.todoCardHtml(page, card, ` data-flip="card:${esc(card.id)}" data-stage="${lane.id}" data-tf="card:${esc(card.id)}" tabindex="0" draggable="true"`)).join('')}</ul>
        ${shown.length < lane.cards.length ? `<button class="pj-todo-add" type="button" data-pj="done-all">Show all ${lane.cards.length}</button>` : ''}
        ${lane.id === 'done' ? (lane.cards.length ? '' : '<p class="pj-todo-empty">Finished tasks land here.</p>') : adding ? '<form class="pj-todo-form pj-todo-new" data-pjform="todo-new" aria-label="New task"><input class="field" name="title" maxlength="180" placeholder="Task name, then Enter" aria-label="New task" autocomplete="off" data-tf="new"></form>' : `<button class="pj-todo-add" type="button" data-pj="todo-add" data-stage="${lane.id}" data-tf="add${lane.id === 'todo' ? '' : `-${lane.id}`}">${C.H.icon('plus')}Add</button>`}</div>`;
    }).join('')}</section>`;
  }
  function paintBoard(page, focusKey = null) {
    const el = $('.pj-board'); if (!el) return; const a = document.activeElement; const key = focusKey || (a && a.closest('.pj-board') && a.dataset.tf) || null; const spots = MO.take(el);
    el.outerHTML = boardHtml(page); const box = $('.pj-board'); C.fit(box); MO.settle(box, spots); if (!key) return;
    const target = $(`[data-tf="${CSS.escape(key)}"]`, box) || $('[data-tf="add"], [data-tf="new"]', box); if (target) { target.focus({ preventScroll: true }); if (target.select && target.matches('input:not([type="checkbox"]):not([type="date"])')) target.select(); }
  }
  /* The card moves at once; when storing fails, it goes back. */
  async function moveCard(page, id, stage, keepFocus) {
    const task = page.tasks.find(t => t.id === id); if (!task || L.stageOf(task) === stage) return; const before = { completed_at: task.completed_at, started_at: task.started_at }; const now = new Date().toISOString();
    Object.assign(task, stage === 'done' ? { completed_at: now } : { completed_at: null, started_at: stage === 'doing' ? task.started_at || now : null }); paintBoard(page, keepFocus ? `card:${id}` : null);
    try { await C.H.api(() => C.api.setTaskStage(id, stage)); await C.refreshLinked(page); } catch { Object.assign(task, before); paintBoard(page); }
  }
  function boardKey(event, page, card) {
    const { key } = event; const lanes = L.STAGES.map(([id]) => id); const at = lanes.indexOf(card.dataset.stage); const id = card.dataset.todo;
    if (key === 'ArrowLeft' || key === 'ArrowRight') { const to = lanes[at + (key === 'ArrowRight' ? 1 : -1)]; if (to) moveCard(page, id, to, true); }
    else if (key === 'ArrowUp' || key === 'ArrowDown') { const list = $$('.pj-todo-card', card.closest('.pj-lane')); const next = list[list.indexOf(card) + (key === 'ArrowDown' ? 1 : -1)]; if (next) next.focus(); }
    else if (key === 'Enter') { page.todoEdit = id; page.todoAdd = false; paintBoard(page, `title:${id}`); } else return false;
    event.preventDefault(); return true;
  }

  // ───────── the timeline
  const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const dayName = day => { const [, m, d] = day.split('-').map(Number); return `${SHORT[m - 1]} ${d}`; };
  function timelineHtml(page) {
    const t = L.timeline({ tasks: page.tasks, milestones: page.milestones, events: page.events, deadline: page.targetDate, today: C.today() });
    const loose = t.loose.length ? `<div class="tl-loose"><h2>No date yet</h2>${t.loose.map(x => `<label class="tl-loose-row"><span>${esc(x.title)}</span><span class="pj-quiet">${C.H.icon('calendar')}Set a date<input type="date" data-tl-date="${esc(x.id)}" aria-label="Date for ${esc(x.title)}"></span></label>`).join('')}</div>` : '';
    if (!t.rows.length && t.deadline === null) return `<section class="pj-time empty" aria-label="Timeline"><div class="proj-none">${SIGNS.timeline}<p>Nothing has a date yet</p><small>Give a task a due date, or set the deadline of the project, and it appears here.</small></div>${loose}</section>`;
    const row = r => {
      const tag = r.kind === 'milestone' ? 'Milestone' : r.kind === 'schedule' ? 'Schedule' : ''; const when = r.from === r.to ? dayName(r.to) : `${dayName(r.from)} to ${dayName(r.to)}`;
      const bar = r.kind === 'schedule' ? r.days.map(d => `<button class="tl-dot" type="button" data-at="${d.at}" data-pj="open-cal" data-day="${d.day}" data-ref="${esc(d.id)}" title="${esc(`${r.title}, ${dayName(d.day)}, ${C.H.fmtTime(d.time)}`)}" aria-label="${esc(`${r.title}, ${dayName(d.day)}`)}"></button>`).join('')
        : r.kind === 'milestone' ? `<button class="tl-flag${r.stage === 'done' ? ' done' : ''}${r.late ? ' late' : ''}" type="button" data-at="${r.start}" data-pj="open-cal" data-day="${r.to}" data-ref="${esc(r.id)}" aria-label="${esc(`${r.title}, ${when}`)}" title="${esc(when)}"></button>`
          : `<button class="tl-bar ${r.stage}${r.late ? ' late' : ''}" type="button" data-at="${r.start}" data-to="${r.end}" data-task="${esc(r.id)}" data-pj="tl-task" data-tf="bar:${esc(r.id)}" aria-label="${esc(`${r.title}, ${when}${r.late ? ', late' : ''}. Arrow keys move the due date`)}" title="${esc(`${when}. Drag to move the due date`)}"></button>`;
      return `<div class="tl-row${r.stage === 'done' ? ' done' : ''}"><span class="tl-name" title="${esc(r.title)}">${esc(r.title)}${tag ? `<small>${tag}</small>` : ''}</span><div class="tl-lane">${bar}</div></div>`;
    };
    return `<section class="pj-time" aria-label="Timeline"><div class="tl-scroll"><div class="tl-canvas" data-days="${t.days}">
      <div class="tl-row tl-axis" aria-hidden="true"><span class="tl-name"></span><div class="tl-lane">${t.weeks.filter(w => w.at < t.days - 2).map(w => `<span class="tl-week" data-at="${w.at}">${dayName(w.day)}</span>`).join('')}</div></div>
      <div class="tl-lines" aria-hidden="true">${t.weeks.map(w => `<i data-at="${w.at}"></i>`).join('')}<i class="tl-today" data-at="${t.today}"><b>Today</b></i>${t.deadline === null ? '' : `<i class="tl-deadline" data-at="${t.deadline}"><b>Deadline</b></i>`}</div>
      ${t.rows.map(row).join('')}</div></div>${loose}</section>`;
  }
  /* The place of every bar, from its day. Written once for the whole timeline, so nothing is measured in between. */
  function layTimeline(toToday = false) {
    const canvas = $('.tl-canvas'); if (!canvas) return; const days = Number(canvas.dataset.days); const width = days * DAY_PX; canvas.style.setProperty('--tl-width', `${width}px`);
    for (const el of $$('[data-at]', canvas)) { const at = Number(el.dataset.at); el.style.left = `${at / days * 100}%`; if (el.dataset.to) el.style.width = `${(Number(el.dataset.to) - at + 1) / days * 100}%`; }
    if (toToday) { const scroll = $('.tl-scroll'); const line = $('.tl-today'); if (scroll.scrollWidth > scroll.clientWidth) scroll.scrollLeft = Math.max(0, line.offsetLeft - 120); }
  }
  function paintTimeline(page) {
    const el = $('.pj-time'); if (!el) return; const a = document.activeElement; const key = a && a.closest('.pj-time') && a.dataset.tf; const scroll = $('.tl-scroll', el); const x = scroll ? scroll.scrollLeft : null;
    el.outerHTML = timelineHtml(page); layTimeline(x === null); const next = $('.tl-scroll'); if (next && x !== null) next.scrollLeft = x; if (key) { const back = $(`[data-tf="${CSS.escape(key)}"]`); if (back) back.focus({ preventScroll: true }); }
  }
  async function setDue(page, id, day) {
    const task = page.tasks.find(t => t.id === id); if (!task || !day) return;
    try { await C.H.api(() => C.api.updateTask(id, { title: task.title, dueAt: M.toStamp(day), priority: M.priorityOf(task.priority) })); task.due_at = M.toStamp(day); await C.refreshLinked(page); } catch { paintTimeline(page); }
  }
  function onDown(event) {
    const bar = event.target.closest && event.target.closest('.tl-bar'); if (!bar || event.button !== 0) return; const canvas = bar.closest('.tl-canvas');
    drag = { bar, id: bar.dataset.task, x: event.clientX, px: bar.parentElement.clientWidth / Number(canvas.dataset.days), days: 0, moved: false }; try { bar.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  }
  function onMove(event) {
    if (!drag || !drag.bar) return; const by = event.clientX - drag.x; if (!drag.moved && Math.abs(by) < 5) return; if (!drag.moved) { drag.moved = true; drag.bar.classList.add('dragging'); }
    const days = Math.round(by / drag.px); if (days === drag.days) return; drag.days = days; const from = Number(drag.bar.dataset.at); const to = Number(drag.bar.dataset.to); const total = Number(drag.bar.closest('.tl-canvas').dataset.days); const end = to + days; const start = from === to ? end : Math.min(from, end);
    drag.bar.style.left = `${start / total * 100}%`; drag.bar.style.width = `${(end - start + 1) / total * 100}%`; const page = C.page(); drag.day = L.addDays(M.localDay(page.tasks.find(t => t.id === drag.id).due_at), days); drag.bar.dataset.hint = dayName(drag.day);
  }
  function onUp() { if (!drag || !drag.bar) return; const d = drag; drag = null; d.bar.classList.remove('dragging'); if (d.moved) { d.bar.dataset.moved = '1'; setTimeout(() => { delete d.bar.dataset.moved; }, 0); const page = C.page(); if (d.days && page) setDue(page, d.id, d.day); } }
  function openTaskMenu(page, id, anchor) {
    const task = page.tasks.find(t => t.id === id); if (!task) return; const stage = L.stageOf(task); const day = M.localDay(task.due_at);
    C.openMenu({ mode: 'block', blockId: null, label: task.title, returnTo: anchor, items: [
      ...L.STAGES.filter(([key]) => key !== stage).map(([key, label]) => ({ label: key === 'done' ? 'Mark as done' : `Move to ${label}`, run: async () => { try { await C.H.api(() => C.api.setTaskStage(id, key)); await C.refreshLinked(page); } catch { /* toast shown */ } } })),
      ...(stage === 'done' ? [] : [{ label: 'Plan a time', run: () => { const again = $(`[data-tf="bar:${CSS.escape(id)}"]`); window.PerflwProjectPlanner.openOne(page, id, again || anchor); } }]), { label: 'Open this day', run: () => { C.flush(); C.H.openDay(day, id); } }] }, anchor);
  }

  // ───────── what the page asks for. Each returns true when it was theirs.
  function openPageMenu(page, anchor) {
    const items = [{ label: 'Copy page as Markdown', run: () => C.copyMarkdown(page, page.blocks, true) }];
    if (page.targetDate) items.push({ label: 'Open the deadline on Today', run: () => { C.flush(); C.H.openDay(page.targetDate, `deadline:${page.id}`); } });
    if (page.blocks.length) for (const t of L.TEMPLATES) items.push({ label: `${t.icon} ${t.name}`, hint: 'Add to the page', section: 'Templates', run: () => window.PerflwProjectPlanner.openTemplate(page, t.id) });
    items.push({ label: 'Delete project', section: 'Project', danger: true, run: () => C.deleteProject(page.id) }); C.openMenu({ mode: 'block', blockId: null, label: 'Project options', returnTo: anchor, items }, anchor);
  }
  async function focusTask(page, id) {
    const task = page.tasks.find(t => t.id === id); const SB = window.PerflwSchedules; if (!task || !SB) return;
    if (!(await SB.startFocus({ title: task.title, projectId: page.id }))) { C.H.toast('A timer is already running. Stop it first.', { error: true }); return; }
    if (L.stageOf(task) === 'todo') { try { await C.H.api(() => C.api.setTaskStage(id, 'doing')); await C.refreshLinked(page); } catch { /* toast shown */ } } C.H.toast(`Focus on “${task.title}” started.`);
  }
  function click(el, page) {
    switch (el.dataset.pj) {
      case 'view': setView(page, el.dataset.view); return true;
      case 'page-menu': openPageMenu(page, el); return true;
      case 'done-all': page.allDone = true; paintBoard(page); return true;
      case 'tl-task': if (!el.dataset.moved) openTaskMenu(page, el.dataset.task, el); return true;
      case 'focus-task': focusTask(page, el.dataset.id); return true;
      case 'next-open': if (page.view === 'timeline') setView(page, 'page'); page.todoEdit = el.dataset.id; page.todoAdd = false; C.paintTodo(page, `title:${el.dataset.id}`); return true;
      default: return false;
    }
  }
  function key(event, page) {
    const t = event.target; if (t.matches('.pj-board .pj-todo-card')) return boardKey(event, page, t);
    if (t.matches('.pj-views [role="tab"]') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { const list = VIEWS.map(([k]) => k); const to = list[list.indexOf(page.view) + (event.key === 'ArrowRight' ? 1 : -1)]; if (to) setView(page, to); event.preventDefault(); return true; }
    if (t.matches('.tl-bar') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { const task = page.tasks.find(x => x.id === t.dataset.task); event.preventDefault(); if (task) setDue(page, task.id, L.addDays(M.localDay(task.due_at), event.key === 'ArrowRight' ? 1 : -1)); return true; }
    return false;
  }
  function init(tools) {
    C = tools;
    document.addEventListener('pointerdown', onDown); document.addEventListener('pointermove', onMove); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp);
    // A click anywhere on the deadline or on "Set a date" opens the calendar of the date field.
    document.addEventListener('click', event => { const field = event.target.closest && event.target.closest('.pj-due input, .tl-loose-row input'); if (field && field.showPicker) { try { field.showPicker(); } catch { /* the field can still be typed in */ } } });
    document.addEventListener('change', event => { const page = C.page(); if (page && event.target.dataset && event.target.dataset.tlDate) setDue(page, event.target.dataset.tlDate, event.target.value); });
    document.addEventListener('dragstart', event => { const card = event.target.closest && event.target.closest('.pj-board .pj-todo-card'); if (!card || card.classList.contains('editing')) return; drag = { card: card.dataset.todo }; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', ''); requestAnimationFrame(() => card.classList.add('dragging')); });
    document.addEventListener('dragover', event => { if (!drag || !drag.card) return; const lane = event.target.closest && event.target.closest('.pj-lane'); for (const el of $$('.pj-lane.over')) if (el !== lane) el.classList.remove('over'); if (lane) { event.preventDefault(); lane.classList.add('over'); } });
    document.addEventListener('drop', event => { if (!drag || !drag.card) return; const lane = event.target.closest && event.target.closest('.pj-lane'); const page = C.page(); if (lane && page) { event.preventDefault(); moveCard(page, drag.card, lane.dataset.lane, false); } });
    document.addEventListener('dragend', () => { if (!drag || !drag.card) return; drag = null; for (const el of $$('.pj-lane.over, .pj-todo-card.dragging')) el.classList.remove('over', 'dragging'); });
  }
  window.PerflwProjectViews = { init, viewOf, keepView, factsHtml, barHtml, viewHtml, mounted, refresh, paintBoard, click, key };
})();
