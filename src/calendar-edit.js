'use strict';
/* What a person does to a schedule on Today, besides dragging it: undo, duplicate, copy and paste, color, delete, the menu of a
   right-click and the keys. Every change of a schedule goes through save(): it shows at once, is stored as one step
   (workspace saveEvents) and can be undone. The rules are in calendar-model.js, the rows in schedule-blocks.js. */
(function () {
  const api = window.workspaceData; const M = window.PerflwCalendarModel; const SB = window.PerflwSchedules;
  if (!api || !SB) return;
  let H = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FIELDS = ['title', 'starts_at', 'ends_at', 'project_id', 'task_id', 'theme', 'event_type', 'location', 'notes', 'image_name', 'series_id'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const clock = m => H.fmtTime(hhmm(m));
  const history = M.createHistory();
  let copied = null; let dropToast = null; let line = Promise.resolve();
  let pointer = { x: -1, y: -1 };

  // ───────────────────────── words
  const longDay = day => { const [, m, d] = day.split('-').map(Number); return `${DAYS[M.weekdayOf(day)]}, ${MONTHS[m - 1]} ${d}`; };
  const shortDay = day => { const [, m, d] = day.split('-').map(Number); return `${DAYS[M.weekdayOf(day)].slice(0, 3)}, ${MONTHS[m - 1].slice(0, 3)} ${d}`; };
  /* "9:00 – 10:30 AM": the half of the day is said once when both ends share it. */
  function range(start, end) {
    const a = clock(start); const b = clock(end % M.DAY_MIN); const half = / [AP]M$/.exec(a);
    return `${half && b.endsWith(half[0]) ? a.slice(0, -3) : a} – ${b}`;
  }
  const names = rows => (rows.length > 1 ? `${rows[0].title} and ${rows.length - 1} more` : rows[0].title);
  const clash = (place, except) => { const rows = M.overlapping(SB.on(place.day), place, except); return rows.length ? `Overlaps ${names(rows)}` : ''; };

  // ───────────────────────── saving
  const blockOf = id => $(`.time-body [data-sb-block="${CSS.escape(id)}"], .time-body [data-ev="${CSS.escape(id)}"]`);
  /* Shows the page again after a change. What moved slides from its old place to the new one, except the block that was just
     dropped by hand: it already is where it should be. */
  function repaint(still = null, focus = null) {
    if (!H.onTime()) return;
    const spots = new Map(); const keyOf = el => el.dataset.sbBlock || el.dataset.ev; const all = () => $$('.time-body [data-sb-block], .time-body [data-ev]');
    const held = focus || (document.activeElement && document.activeElement.closest('.time-body') ? keyOf(document.activeElement) : null);
    const slides = !window.PerflwMotion.reduced();
    if (slides) for (const el of all()) { const r = el.getBoundingClientRect(); spots.set(keyOf(el), { left: r.left, top: r.top }); }
    H.repaint();
    if (slides) {
      const moves = [];
      for (const el of all()) { const was = spots.get(keyOf(el)); if (keyOf(el) === still || !was) continue; const r = el.getBoundingClientRect(); const x = was.left - r.left; const y = was.top - r.top; if (Math.abs(x) + Math.abs(y) >= 1) moves.push([el, x, y]); }
      for (const [el, x, y] of moves) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    const again = held ? blockOf(held) : null; if (again) again.focus({ preventScroll: true });
  }
  const clean = row => Object.fromEntries(['id', ...FIELDS].filter(k => row[k] !== undefined).map(k => [k, row[k]]));
  /* The opposite of a change, taken from the rows as they are now. */
  function opposite({ put = [], remove = [] }) {
    const back = { put: [], remove: [] };
    for (const row of put) {
      const old = SB.row(row.id);
      if (!old) back.remove.push(row.id); else back.put.push(Object.fromEntries(Object.keys(row).map(k => [k, old[k] ?? null])));
    }
    for (const id of remove) { const old = SB.row(id); if (old) back.put.push({ ...old }); }
    return back;
  }
  async function apply(change, { restore = false, still = null, focus = null } = {}) {
    const back = opposite(change);
    SB.patch(change); repaint(still, focus);
    const linked = [...(change.put || []), ...back.put].some(row => row.project_id || (SB.row(row.id) || {}).project_id);
    const sent = line.then(() => api.saveEvents({ put: (change.put || []).map(clean), remove: change.remove || [], restore }));
    line = sent.catch(() => {});
    try { await sent; }
    catch (error) { SB.patch(back); repaint(); H.toast(error.message || 'The change could not be saved.', { error: true }); throw error; }
    if (linked) await H.projectsChanged();
  }
  /* One change of the calendar. `change` is { put, remove }: rows with the fields that change, and ids. `say` is the message with
     Undo in it, `more` a second offer { label, run } beside it, `key` joins quick presses of the same key into one step. */
  async function save(change, { say = '', more = null, key = null, still = null, focus = null } = {}) {
    const back = opposite(change);
    await apply(change, { still, focus });
    const step = history.push({ key, undo: () => apply(back, { restore: true }), redo: () => apply(change, { restore: true }) });
    if (say) tell(say, step, more);
  }
  function tell(say, step, more = null) {
    if (dropToast) dropToast();
    dropToast = H.toast(say, { timeout: more ? 8000 : 5200, actions: [{ label: 'Undo', run: () => (history.isLast(step) ? undo() : null) }, ...(more ? [more] : [])] });
  }
  async function walk(way) {
    if (dropToast) { dropToast(); dropToast = null; }
    let step = null; try { step = await history[way](); } catch { return; /* apply() has said why */ }
    H.announce(step ? (way === 'undo' ? 'Undone.' : 'Done again.') : `Nothing to ${way}.`);
  }
  const undo = () => walk('undo'); const redo = () => walk('redo');

  // ───────────────────────── the changes
  const fresh = (row, times, more = {}) => ({ ...row, id: crypto.randomUUID(), user_id: undefined, series_id: null, ...times, ...more });
  /* A schedule to another time or day: by drag, by key or from the menu. `copy` leaves the first one where it is. */
  async function move(id, place, { copy = false, key = null, still = false, focus = null } = {}) {
    const row = SB.row(id); if (!row) return;
    const was = M.spanOf(row); const times = M.timesFor(row, place);
    if (!copy && was.day === place.day && was.start === place.start && was.end === place.end) { repaint(); return; }
    const over = clash(place, [id]); const hint = over ? ` ${over}.` : '';
    if (copy) { const made = fresh(row, times); await save({ put: [made] }, { say: `${row.title} copied to ${when(was, place)}.${hint}`, still: still ? made.id : null, focus }); return; }
    const later = M.reach(SB.events(), row, 'later').filter(r => r.id !== id);
    const more = later.length ? { label: 'Later ones too', run: () => save({ put: later.map(r => ({ id: r.id, ...M.follow(r, was, place) })) }, { say: `${later.length + 1} of ${row.title} changed.` }) } : null;
    const say = was.day === place.day && was.start === place.start ? `${row.title} ends at ${clock(place.end % M.DAY_MIN)}.${hint}` : `${row.title} moved to ${when(was, place)}.${hint}`;
    await save({ put: [{ id, ...times }] }, { say, more, key, still: still ? id : null, focus });
  }
  const when = (was, place) => (was.day === place.day ? clock(place.start) : was.start === place.start ? longDay(place.day) : `${longDay(place.day)}, ${clock(place.start)}`);
  const duplicate = id => {
    const row = SB.row(id); if (!row) return null; const s = M.spanOf(row); const length = s.end - s.start;
    // Right after the first one, or beside it at the end of the day.
    return move(id, { day: s.day, ...(s.end + length <= M.DAY_MIN ? { start: s.end, end: s.end + length } : { start: s.start, end: s.end }) }, { copy: true });
  };
  async function remove(id, scope = 'one') {
    const row = SB.row(id); if (!row) return;
    const rows = M.reach(SB.events(), row, scope); const later = scope === 'one' ? M.reach(SB.events(), row, 'later').filter(r => r.id !== id) : [];
    const more = later.length ? { label: 'Later ones too', run: () => save({ remove: later.map(r => r.id) }, { say: `${later.length} more deleted.` }) } : null;
    await save({ remove: rows.map(r => r.id) }, { say: rows.length > 1 ? `${rows.length} of ${row.title} deleted.` : `${row.title} deleted.`, more });
  }
  /* A color belongs to the whole of a repeating schedule. Without one it follows its project or subject. */
  async function paint(id, tone) {
    const row = SB.row(id); if (!row) return; const theme = tone ? `tone-${tone}` : 'light-blue';
    await save({ put: M.reach(SB.events(), row, 'all').map(r => ({ id: r.id, theme })) }, { say: `${row.title} has a new color.` });
  }
  function copy(id) { const row = SB.row(id); if (!row) return; copied = { ...row }; if (dropToast) dropToast(); dropToast = H.toast(`${row.title} copied. Press Ctrl+V over a time.`); }
  /* Under the pointer when it is over the calendar, otherwise on the day that is open, at its own time. */
  async function paste(spot = null) {
    if (!copied) return; const s = M.spanOf(copied); const at = spot || (window.PerflwCalendarDrag ? window.PerflwCalendarDrag.spot(pointer.x, pointer.y) : null);
    const day = at ? at.day : H.selected(); const to = at && at.minute != null ? M.moveTo(s, Math.floor(at.minute / M.SNAP) * M.SNAP) : { start: s.start, end: s.end };
    const made = fresh(copied, M.timesFor(copied, { day, ...to })); const over = clash({ day, ...to }, []);
    await save({ put: [made] }, { say: `${copied.title} added on ${longDay(day)}, ${clock(to.start)}.${over ? ` ${over}.` : ''}`, focus: made.id });
  }
  /* A to-do gets an hour: a schedule with its name. A task of a project stays linked to it, as "Plan open tasks" does. */
  async function planTodo(todo, place) {
    const linked = { project_id: todo.projectId || null, ...(todo.kind === 'task' ? { task_id: todo.id, event_type: 'Task schedule' } : {}) }; const over = clash(place, []);
    const row = { id: crypto.randomUUID(), title: todo.title.slice(0, 180), project_id: null, task_id: null, theme: 'light-blue', event_type: 'Event', location: '', notes: '', image_name: null, series_id: null, ...linked, starts_at: M.stampOf(place.day, place.start), ends_at: M.stampOf(place.day, place.end) };
    await save({ put: [row] }, { say: `${todo.title} planned at ${clock(place.start)}.${over ? ` ${over}.` : ''}`, still: row.id });
  }
  /* A to-do to another day, or to another time of its day. `H.setTodo` stores it wherever the to-do lives. */
  async function moveTodo(todo, to, say) {
    const back = { day: todo.day, time: todo.time || null };
    try { await H.setTodo(todo.id, to); } catch { repaint(); return; }
    tell(say, history.push({ undo: () => H.setTodo(todo.id, back), redo: () => H.setTodo(todo.id, to) }));
  }

  // ───────────────────────── the menu of a right-click
  function menuEl() {
    let el = $('#cal-menu');
    if (!el) { el = document.createElement('div'); el.id = 'cal-menu'; el.className = 'menu cal-menu'; el.setAttribute('role', 'menu'); el.tabIndex = -1; el.hidden = true; document.body.append(el); }
    return el;
  }
  let menu = null; // { items, back }
  const menuItem = (label, run, { key = '', danger = false } = {}) => ({ label, run, key, danger });
  function openMenu(x, y, { title, items, tone = undefined }, back = null) {
    closeMenu(); menu = { items, back }; const el = menuEl();
    const dots = tone === undefined ? '' : `<div class="cal-tones" role="group" aria-label="Color"><button type="button" class="cal-tone auto${tone ? '' : ' on'}" data-tone-pick="0" aria-label="Color of its project or subject" title="Color of its project or subject"></button>${Array.from({ length: 8 }, (_, i) => `<button type="button" class="cal-tone${tone === i + 1 ? ' on' : ''}" data-tone="${i + 1}" data-tone-pick="${i + 1}" aria-label="Color ${i + 1}"></button>`).join('')}</div>`;
    el.setAttribute('aria-label', title);
    el.innerHTML = `<p class="cal-menu-title">${esc(title)}</p>${items.map((it, i) => `<button type="button" role="menuitem" class="menu-item${it.danger ? ' danger' : ''}" data-cal="${i}">${esc(it.label)}${it.key ? `<kbd>${it.key}</kbd>` : ''}</button>`).join('')}${dots}`;
    el.hidden = false;
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8))}px`;
    $('.menu-item', el).focus({ preventScroll: true });
  }
  function closeMenu(refocus = false) {
    if (!menu) return; const back = menu.back; menu = null; menuEl().hidden = true;
    const el = refocus && back ? blockOf(back) : null; if (el) el.focus({ preventScroll: true });
  }
  function blockMenu(id, x, y) {
    const row = SB.row(id); if (!row) return; const s = M.spanOf(row); const pick = /^tone-([1-8])$/.exec(row.theme || ''); const series = M.reach(SB.events(), row, 'later').length > 1;
    const by = n => () => move(id, { ...s, day: M.addDays(s.day, n) });
    openMenu(x, y, { title: `${row.title}, ${range(s.start, s.end)}`, tone: pick ? Number(pick[1]) : 0, items: [
      menuItem('Edit', () => SB.edit(id, x, y), { key: 'Enter' }), menuItem('Duplicate', () => duplicate(id), { key: 'Ctrl D' }), menuItem('Copy', () => copy(id), { key: 'Ctrl C' }),
      menuItem('Move to the next day', by(1)), menuItem('Move to the next week', by(7)),
      menuItem('Delete', () => remove(id), { key: 'Del', danger: true }), ...(series ? [menuItem('Delete this and later ones', () => remove(id, 'later'), { danger: true })] : [])
    ] }, id);
    menuEl().dataset.for = id;
  }
  function onContextMenu(event) {
    if (!event.target.closest('.time-body') || (SB.isOpen() && SB.dirty())) return;
    const block = event.target.closest('[data-sb-block], [data-ev]'); const id = block && (block.dataset.sbBlock || block.dataset.ev);
    if (id && SB.row(id)) { event.preventDefault(); event.stopImmediatePropagation(); SB.close(); blockMenu(id, event.clientX, event.clientY); return; }
    if (block || !copied || event.target.closest('.event-chip, .t-todo')) return; // schedule-blocks.js opens a new schedule there
    const spot = window.PerflwCalendarDrag.spot(event.clientX, event.clientY); if (!spot) return;
    event.preventDefault(); event.stopImmediatePropagation(); const { clientX: x, clientY: y } = event;
    const start = spot.minute == null ? 9 * 60 : Math.min(Math.floor(spot.minute / M.SNAP) * M.SNAP, M.DAY_MIN - 60);
    openMenu(x, y, { title: longDay(spot.day), items: [menuItem('New schedule', () => SB.openNew({ day: spot.day, start, end: start + 60 }, x, y)), menuItem(`Paste ${copied.title}`, () => paste(spot), { key: 'Ctrl V' })] });
  }
  function onMenuClick(event) {
    if (!menu) return;
    const tone = event.target.closest('#cal-menu [data-tone-pick]'); if (tone) { const id = menu.back; closeMenu(true); paint(id, Number(tone.dataset.tonePick)).catch(() => {}); return; }
    const item = event.target.closest('#cal-menu [data-cal]'); if (!item) return;
    const run = menu.items[Number(item.dataset.cal)].run; closeMenu(true); Promise.resolve(run()).catch(() => {});
  }
  function onMenuKey(event) {
    const stops = $$('button', menuEl()); const at = stops.indexOf(document.activeElement); const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopImmediatePropagation(); closeMenu(true); }
    else if (step) { event.preventDefault(); event.stopImmediatePropagation(); stops[(at + step + stops.length) % stops.length].focus(); }
  }

  // ───────────────────────── keys
  /* On a schedule: arrows move it, Shift with an arrow changes its end, and the usual letters. Anywhere on Today: undo, paste and
     one letter for each view. A field that is being typed in keeps all of its keys. */
  function onKey(event) {
    if (menu) { onMenuKey(event); return; }
    if (!H.onTime() || SB.isOpen() || !H.free()) return;
    const t = event.target; if (t.closest && t.closest('input:not([type="checkbox"]), textarea, select, [contenteditable="true"]')) return;
    const command = (event.ctrlKey || event.metaKey) && !event.altKey; const letter = event.key.toLowerCase(); const done = work => { event.preventDefault(); event.stopImmediatePropagation(); Promise.resolve(work()).catch(() => {}); };
    if (command && letter === 'z') { done(event.shiftKey ? redo : undo); return; }
    if (command && letter === 'y') { done(redo); return; }
    if (command && letter === 'v' && copied) { done(() => paste()); return; }
    const el = t.closest ? t.closest('.time-body [data-sb-block], .time-body [data-ev]') : null; const id = el && el === t ? el.dataset.sbBlock || el.dataset.ev : null; const row = id && SB.row(id);
    if (row) {
      const s = M.spanOf(row);
      if (command && letter === 'd') { done(() => duplicate(id)); return; }
      if (command && letter === 'c') { done(() => copy(id)); return; }
      if (event.key === 'Delete' || event.key === 'Backspace') { done(() => remove(id)); return; }
      if (command || event.altKey) return;
      const month = H.range() === 'month'; const across = { ArrowLeft: -1, ArrowRight: 1 }[event.key] || 0; const down = { ArrowUp: -1, ArrowDown: 1 }[event.key] || 0;
      let place = null;
      if (month) place = { ...s, day: M.addDays(s.day, across + 7 * down) };
      else if (across && event.shiftKey) place = { day: s.day, ...M.resizeTo(s, 'end', s.end + across * M.SNAP) };
      else if (across) place = { day: s.day, ...M.moveTo(s, s.start + across * M.SNAP) };
      else if (H.range() === 'week') place = { ...s, day: M.addDays(s.day, down) };
      if (across || down) { if (place && H.shows(place.day)) done(() => move(id, place, { key: `keys-${id}`, focus: id })); else event.preventDefault(); return; }
    }
    if (command || event.altKey || event.shiftKey) return;
    const plain = { d: () => H.show('day'), w: () => H.show('week'), m: () => H.show('month'), t: () => H.today(), n: () => SB.create(H.selected()) }[letter];
    if (plain) { done(plain); return; }
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && (t === document.body || t.matches('h1'))) done(() => H.shift(event.key === 'ArrowLeft' ? -1 : 1));
  }

  function init(helpers) {
    H = helpers;
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('pointerdown', event => { if (menu && !event.target.closest('#cal-menu')) closeMenu(); }, true);
    document.addEventListener('pointermove', event => { pointer = { x: event.clientX, y: event.clientY }; }, { passive: true });
    document.addEventListener('click', onMenuClick);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', () => closeMenu());
  }
  window.PerflwCalendarEdit = { init, save, move, moveTodo, planTodo, remove, undo, redo, clash, range, clock, longDay, shortDay, hhmm, closeMenu, reset: () => { history.clear(); copied = null; closeMenu(); } };
})();
