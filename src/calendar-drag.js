'use strict';
/* Dragging on Today. What can be held: a schedule (to another time or day), one of its ends (longer or shorter), an empty time
   (a new schedule), a to-do (onto an hour, or onto another day) and the dot of a to-do with a time.
     Ctrl or Alt   leaves a copy behind          Shift   steps of 5 minutes instead of 15          Esc   puts it back
     the arrows beside the date, held over      the next or the previous day, week or month
     the end of the line, held over             more hours, or the rest of a line that is wider than the window
   The page is measured once when something is picked up and again after it changed, never while the pointer moves. The rules are
   in calendar-model.js; saving is in calendar-edit.js. */
(function () {
  const M = window.PerflwCalendarModel; const SB = window.PerflwSchedules; const CE = window.PerflwCalendarEdit;
  if (!M || !SB || !CE) return;
  const SLOP = 4;          // px before a press becomes a drag
  const HOLD_MS = 520;     // held over an arrow or an end this long, then again and again
  const AGAIN_MS = 640;
  const EDGE = 44;         // px at the top and bottom of the page that scroll it
  let H = null; let G = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const idOf = el => el.dataset.sbBlock || el.dataset.ev;
  const inside = (r, x, y, by = 0) => x >= r.left - by && x <= r.right + by && y >= r.top - by && y <= r.bottom + by;

  // ───────────────────────── where things are
  function measure() {
    const lines = $$('.time-body .tg-col').map(el => {
      const r = el.getBoundingClientRect(); const row = el.closest('.wk-row, .dl-track').getBoundingClientRect(); const scroller = el.closest('.day-line, .time-body').getBoundingClientRect();
      return { el, day: el.dataset.sbDay, from: Number(el.dataset.from) * 60, to: Number(el.dataset.to) * 60, left: r.left, right: r.right, top: row.top, bottom: row.bottom, seenLeft: Math.max(r.left, scroller.left), seenRight: Math.min(r.right, scroller.right), rowLeft: row.left, rowRight: row.right };
    });
    const cells = $$('.time-body .cell').map(el => { const r = el.getBoundingClientRect(); return { el, day: el.dataset.day, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
    const arrows = [['time-prev', -1], ['time-next', 1]].map(([name, step]) => { const el = $(`.today-when [data-action="${name}"]`); return el ? { el, step, ...boxOf(el) } : null; }).filter(Boolean);
    const list = $('.today-cols'); const panel = $('#main-panel');
    return { lines, cells, arrows, list: list ? boxOf(list) : null, panel: boxOf(panel) };
  }
  const boxOf = el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  const near = (rows, y) => rows.reduce((best, r) => { const far = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; return !best || far < best.far ? { r, far } : best; }, null);
  const minuteOn = (line, x) => line.from + (x - line.left) / (line.right - line.left) * (line.to - line.from);
  /* The day and minute under a point of the page, for pasting and the menu; null outside the calendar. A day of the month has no minute. */
  function spot(x, y) {
    if (x < 0) return null;
    const at = measure(); const line = at.lines.find(r => inside(r, x, y)); if (line) return { day: line.day, minute: minuteOn(line, x) };
    const cell = at.cells.find(r => inside(r, x, y)); return cell ? { day: cell.day, minute: null } : null;
  }

  // ───────────────────────── picking up
  function onDown(event) {
    if (G || event.button !== 0 || !H.onTime() || SB.isOpen()) return;
    const t = event.target; if (!t.closest || !t.closest('.time-body')) return;
    const g = { x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, pid: event.pointerId, lifted: false, copy: false, fine: false, place: null };
    const block = t.closest('[data-sb-block], [data-ev]'); const slot = t.closest('.tg-hours .slot'); const todo = t.closest('[data-todo]');
    if (block) {
      const row = SB.row(idOf(block)); if (!row) return; // the running timer has no place of its own to go to
      const edge = t.closest('.tb-edge'); Object.assign(g, { kind: block.dataset.ev ? 'day' : edge ? edge.dataset.edge : 'move', id: row.id, title: row.title, tone: block.dataset.tone, from: M.spanOf(row) });
    } else if (todo && !t.closest('input, .t-todo-x, .t-edit')) {
      const item = H.todo(todo.dataset.todo); const kind = todo.matches('.dl-dot') ? 'dot' : 'todo'; if (!item || (kind === 'dot' && item.kind !== 'plan')) return;
      Object.assign(g, { kind, todo: item, id: item.id, title: item.title });
    } else if (slot) Object.assign(g, { kind: 'new', title: 'New schedule' });
    else return;
    G = g; G.at = measure();
    if (g.kind === 'new') { event.preventDefault(); const line = G.at.lines.find(l => l.day === slot.dataset.day); if (!line) { G = null; return; } g.day = line.day; g.anchor = Math.max(line.from, Math.min(line.to - 1, minuteOn(line, g.x0))); }
    if (g.kind === 'move') { const line = G.at.lines.find(l => l.day === g.from.day); g.grab = line ? minuteOn(line, g.x0) - g.from.start : 0; }
    document.addEventListener('pointermove', onMove, true); document.addEventListener('pointerup', onUp, true); document.addEventListener('pointercancel', cancel, true);
    document.addEventListener('scroll', stale, true); window.addEventListener('blur', cancel);
  }
  const stale = () => { if (G) { G.at = null; G.dirty = true; } };
  function sourceEl() {
    if (!G.id) return null; const id = CSS.escape(G.id);
    return G.todo ? $(`.time-body [data-todo="${id}"]:not(.dl-dot)`) : $(`.time-body :is([data-sb-block="${id}"], [data-ev="${id}"])`);
  }
  function lift() {
    G.lifted = true; G.hold = null; const chip = document.createElement('div'); chip.className = 'cal-held'; chip.setAttribute('aria-hidden', 'true'); chip.innerHTML = '<strong></strong><small></small>'; document.body.append(chip); G.chip = chip;
    if (G.kind !== 'dot' && G.kind !== 'day') { const el = document.createElement('div'); el.className = 'tblock ghost'; el.dataset.lanes = '1'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = '<strong></strong><small></small>'; if (G.tone) el.dataset.tone = G.tone; $('strong', el).textContent = G.title; G.ghost = el; }
    document.body.classList.add('cal-dragging'); if (G.kind === 'start' || G.kind === 'end' || G.kind === 'new') document.body.classList.add('cal-sizing');
    CE.closeMenu(); window.getSelection().removeAllRanges(); mark(); G.raf = requestAnimationFrame(tick);
  }
  const mark = () => { const el = sourceEl(); if (el) el.classList.toggle('lifting', !G.copy && G.kind !== 'todo'); };

  // ───────────────────────── while it is held
  function onMove(event) {
    if (!G || event.pointerId !== G.pid) return;
    G.x = event.clientX; G.y = event.clientY; keysOf(event);
    if (!G.lifted) { if (Math.hypot(G.x - G.x0, G.y - G.y0) < SLOP) return; lift(); }
    event.preventDefault(); G.dirty = true;
  }
  function keysOf(event) {
    const copy = (event.ctrlKey || event.altKey || event.metaKey) && (G.kind === 'move' || G.kind === 'day'); const fine = event.shiftKey;
    if (copy !== G.copy || fine !== G.fine) { G.copy = copy; G.fine = fine; G.dirty = true; if (G.lifted) mark(); }
  }
  function tick(now) {
    if (!G || !G.lifted) return;
    if (G.dirty) { G.dirty = false; if (!G.at) G.at = measure(); follow(); }
    held(now); scrollPage();
    G.raf = requestAnimationFrame(tick);
  }
  /* What would happen if it were let go now: `place` is where it goes, `drop` is what kind of place that is. */
  function follow() {
    const { at, x, y, kind } = G; const step = G.fine ? M.FINE : M.SNAP; let place = null; let drop = 'time'; let over = null;
    if (at.lines.length && kind !== 'day') {
      const best = near(at.lines, y); const line = best.r; const m = minuteOn(line, x);
      // On the name of a day, or on an arrow, it keeps its time.
      if (kind === 'move') { const own = (x < line.left - 12 && line.rowLeft < line.left - 40) || at.arrows.some(a => inside(a, x, y, 8)); place = { day: line.day, ...(own ? { start: G.from.start, end: G.from.end } : M.moveTo(G.from, m - G.grab, step)) }; over = line; }
      else if (kind === 'start' || kind === 'end') { over = at.lines.find(l => l.day === G.from.day) || line; place = { day: G.from.day, ...M.resizeTo(G.from, kind, minuteOn(over, x), step) }; }
      else if (kind === 'new') { over = at.lines.find(l => l.day === G.day) || line; place = { day: G.day, ...M.drawn(G.anchor, Math.max(over.from, Math.min(over.to, minuteOn(over, x))), step) }; }
      else if (kind === 'dot') { over = line; const start = M.moveTo({ start: 0, end: M.SNAP }, m, step).start; place = { day: line.day, start, end: start }; }
      else if (inside({ left: line.left, right: line.right, top: line.top, bottom: line.bottom }, x, y, 10)) { over = line; const start = Math.floor(Math.max(0, m) / step) * step; place = { day: line.day, ...M.moveTo({ start: 0, end: 60 }, start, step) }; }
      else if (best.far < 1 && line.rowRight > line.right + 40) { drop = 'day'; place = { day: line.day }; over = line; }
      else if (at.list && y > at.list.top) { drop = 'day'; place = { day: H.selected() }; }
      if (kind === 'todo' && drop === 'day' && place.day === G.todo.day) { place = null; over = null; }
      if (kind === 'todo' && drop === 'day' && !['plan', 'task'].includes(G.todo.kind)) place = null; // a milestone or a deadline is moved in its project
    } else if (at.cells.length) { const best = near(at.cells.filter(c => x >= c.left - 4 && x <= c.right + 4), y) || near(at.cells, y); if (kind === 'day') { place = { ...G.from, day: best.r.day }; drop = 'day'; over = best.r; } }
    G.place = place; G.drop = drop; show(place, drop, over);
  }
  function show(place, drop, over) {
    const same = G.shown === over && over; if (!same) { $$('.drop-here').forEach(el => el.classList.remove('drop-here')); if (over && drop === 'day') (over.el.closest('.wk-row') || over.el).classList.add('drop-here'); G.shown = over; }
    const timed = place && place.start != null; const ghost = G.ghost;
    if (ghost) {
      if (timed && over && drop === 'time') {
        if (ghost.parentNode !== over.el) over.el.append(ghost);
        const pct = m => (Math.max(over.from, Math.min(over.to, m)) - over.from) / (over.to - over.from) * 100;
        ghost.style.left = `calc(${pct(place.start)}% + 2px)`; ghost.style.width = `calc(${pct(place.end) - pct(place.start)}% - 4px)`; ghost.style.top = '1px'; ghost.style.height = 'calc(100% - 2px)';
        $('small', ghost).textContent = CE.range(place.start, place.end);
      } else ghost.remove();
    }
    if (G.kind === 'dot' && over) { const el = $(`.dl-dot[data-todo="${CSS.escape(G.id)}"]`); if (el) el.style.left = `${Math.max(0, Math.min(100, (place.start - over.from) / (over.to - over.from) * 100))}%`; }
    // The label beside the pointer says where it would go. The name is in it while there is no block on a line to read it from.
    const chip = G.chip; const named = !ghost || !ghost.isConnected; const days = $$('.time-body .tg-col').length !== 1;
    const clash = timed && drop === 'time' && G.kind !== 'dot' ? CE.clash(place, G.copy || !SB.row(G.id) ? [] : [G.id]) : '';
    const time = !timed ? '' : G.kind === 'dot' ? CE.clock(place.start) : CE.range(place.start, place.end);
    const words = !place ? '' : drop === 'day' ? CE.longDay(place.day) : `${days ? `${CE.shortDay(place.day)}, ` : ''}${time}`;
    $('strong', chip).textContent = named ? G.title : words; $('small', chip).textContent = [named ? words : '', G.copy ? 'Copy' : '', clash].filter(Boolean).join('. ');
    chip.classList.toggle('named', named); const w = chip.offsetWidth; const h = chip.offsetHeight;
    chip.style.transform = `translate(${Math.round(Math.max(8, Math.min(G.x + 14, window.innerWidth - w - 8)))}px, ${Math.round(Math.max(8, G.y + 20 + h > window.innerHeight ? G.y - h - 12 : G.y + 20))}px)`;
  }
  /* Held over an arrow the page turns; held over an end of the line there is more of the day. */
  function held(now) {
    const { x, y, at, kind } = G; if (!at) return;
    const arrow = kind === 'start' || kind === 'end' || kind === 'new' || kind === 'dot' ? null : at.arrows.find(a => inside(a, x, y, 8)); let what = null;
    if (arrow) what = { key: `turn${arrow.step}`, run: () => H.shift(arrow.step, true) };
    else if (G.shown && G.drop === 'time' && kind !== 'day' && kind !== 'dot') {
      const line = G.shown; const way = x > line.seenRight - 10 ? 1 : x < line.seenLeft + 6 && x > line.seenLeft - 60 ? -1 : 0;
      if (way) what = { key: `edge${way}`, run: () => { const box = line.el.closest('.day-line, .time-body'); const was = box.scrollLeft; box.scrollLeft += way * 90; if (box.scrollLeft === was) return H.stretch(way); return true; } };
    }
    for (const a of at.arrows) a.el.classList.toggle('held-over', a === arrow);
    if (!what) { G.hold = null; return; }
    if (!G.hold || G.hold.key !== what.key) { G.hold = { key: what.key, next: now + HOLD_MS }; return; }
    if (now < G.hold.next) return;
    G.hold.next = now + AGAIN_MS; if (what.run()) renewed();
  }
  /* The page was written again under the pointer. */
  function renewed() { G.at = measure(); G.shown = null; G.dirty = true; mark(); }
  function scrollPage() {
    const at = G.at; if (!at || G.kind === 'dot') return; const { top, bottom } = at.panel; const by = G.y < top + EDGE && G.y > top - EDGE && !at.arrows.some(a => inside(a, G.x, G.y, 40)) ? -10 : G.y > bottom - EDGE ? 10 : 0; if (!by) return;
    const panel = $('#main-panel'); const was = panel.scrollTop; panel.scrollTop += by; if (panel.scrollTop !== was) stale();
  }

  // ───────────────────────── letting go
  function end() {
    const g = G; G = null; cancelAnimationFrame(g.raf);
    document.removeEventListener('pointermove', onMove, true); document.removeEventListener('pointerup', onUp, true); document.removeEventListener('pointercancel', cancel, true);
    document.removeEventListener('scroll', stale, true); window.removeEventListener('blur', cancel);
    if (g.chip) g.chip.remove(); if (g.ghost) g.ghost.remove();
    $$('.drop-here, .lifting, .held-over').forEach(el => el.classList.remove('drop-here', 'lifting', 'held-over'));
    document.body.classList.remove('cal-dragging', 'cal-sizing');
    return g;
  }
  /* The click that follows a drag must not open what is under the pointer. */
  function swallowClick() {
    const stop = event => { event.preventDefault(); event.stopPropagation(); };
    document.addEventListener('click', stop, true); setTimeout(() => document.removeEventListener('click', stop, true), 0);
  }
  function onUp(event) {
    if (!G || event.pointerId !== G.pid) return;
    G.x = event.clientX; G.y = event.clientY; keysOf(event);
    if (!G.lifted) {
      const g = end(); if (g.kind !== 'new') return; // a press on a schedule or a to-do is a click
      const start = Math.floor(g.anchor / M.SNAP) * M.SNAP; SB.openNew({ day: g.day, start, end: Math.min(M.DAY_MIN, start + 60) }, g.x, g.y); return;
    }
    if (!G.at) G.at = measure(); follow();
    const g = end(); swallowClick(); const { place } = g;
    if (g.kind === 'new') { SB.openNew(place, g.x, g.y); return; }
    if (!place) { H.repaint(); return; }
    let work = null;
    if (g.kind === 'dot') work = CE.hhmm(place.start) === g.todo.time ? H.repaint() : CE.moveTodo(g.todo, { day: g.todo.day, time: CE.hhmm(place.start) }, `${g.title} is at ${CE.clock(place.start)}.`);
    else if (g.kind === 'todo') work = g.drop === 'time' ? CE.planTodo(g.todo, place) : CE.moveTodo(g.todo, { day: place.day, time: g.todo.time || null }, `${g.title} moved to ${CE.longDay(place.day)}.`);
    else work = CE.move(g.id, place, { copy: g.copy, still: true });
    Promise.resolve(work).catch(() => {});
  }
  function cancel(event) { if (!G || (event && event.pointerId !== undefined && event.pointerId !== G.pid)) return; const g = end(); if (g.lifted) { swallowClick(); H.repaint(); } }
  function onKey(event) {
    if (!G) return;
    if (event.key === 'Escape' && G.lifted) { event.preventDefault(); event.stopImmediatePropagation(); cancel(); H.announce('Put back.'); return; }
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) { if (event.key === 'Alt') event.preventDefault(); keysOf(event); }
  }

  function init(helpers) {
    H = helpers;
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true); document.addEventListener('keyup', onKey, true);
    document.addEventListener('dragstart', event => { if (event.target.closest && event.target.closest('.time-body')) event.preventDefault(); });
  }
  window.PerflwCalendarDrag = { init, spot, active: () => !!(G && G.lifted), cancel: () => cancel() };
})();
