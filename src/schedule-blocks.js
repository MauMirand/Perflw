'use strict';
/* Time blocks on the Today page: schedules (the `events` table) drawn at their real length. A day is one line of hours, a week is
   seven of them, and time always runs across (a .tg-col with data-from and data-to, in hours).
   This file holds the schedules, draws them and has the panel that names and edits one. Dragging is in calendar-drag.js, the
   changes with their undo, the menu and the keys are in calendar-edit.js, the rules in calendar-model.js. */
(function () {
  const api = window.workspaceData;
  const account = window.account;
  const M = window.PerflwCalendarModel;
  if (!api) return;
  const DAY_MIN = M.DAY_MIN;
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let H = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hhmm = min => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
  const toMin = value => { const [h, m] = String(value || '0:0').split(':').map(Number); return h * 60 + m; };
  const stampOf = (day, min) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 0, min).toISOString(); };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const SVG = body => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const IC = {
    folder: SVG('<path d="M2.5 6a1.5 1.5 0 0 1 1.5-1.5h3.2l1.6 1.8H16a1.5 1.5 0 0 1 1.5 1.5v6.7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"/>'),
    list: SVG('<path d="M7 5.5h10M7 10h10M7 14.5h10"/><circle cx="3.6" cy="5.5" r=".6" fill="currentColor"/><circle cx="3.6" cy="10" r=".6" fill="currentColor"/><circle cx="3.6" cy="14.5" r=".6" fill="currentColor"/>'),
    image: SVG('<rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="m4 15 4-4 3 3 2-2 3 3"/>'),
    reset: SVG('<path d="M4 10a6 6 0 1 0 1.8-4.3"/><path d="M4 3.5v3h3"/>'),
    repeat: SVG('<path d="M4 9V8a2.5 2.5 0 0 1 2.5-2.5H16M13.5 3 16 5.5 13.5 8M16 11v1a2.5 2.5 0 0 1-2.5 2.5H4M6.5 17 4 14.5 6.5 12"/>'),
    trash: SVG('<path d="M4 6h12M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6"/>'),
    x: SVG('<path d="M5 5l10 10M15 5 5 15"/>')
  };

  // ───────────────────────── data
  const D = { events: [], tasks: [] };
  async function load() {
    try {
      const [events, tasks] = await Promise.all([api.events(), api.tasks().catch(() => [])]);
      D.events = events; D.tasks = tasks;
      await loadTimer();
    } catch (error) { D.events = []; if (H) H.toast(error.message || 'Schedules could not be loaded.', { error: true }); }
  }
  function reset() { D.events = []; D.tasks = []; T.timer = null; closePanel(); closeTimer(); }
  const spanOf = M.spanOf;
  const dayOf = e => spanOf(e).day;
  /* A change that calendar-edit.js is storing, shown at once: rows with the fields that change (or whole new ones) and ids that go. */
  function patch({ put = [], remove = [] }) {
    const rows = new Map(D.events.map(e => [e.id, e]));
    for (const id of remove) rows.delete(id);
    for (const row of put) rows.set(row.id, { ...rows.get(row.id), ...row });
    D.events = [...rows.values()].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }
  /* Schedules are also made on other pages (a project's plan, a study session). Opening Today asks for them again and paints only
     when something is different. */
  async function sync() {
    const mark = () => D.events.map(e => `${e.id}${e.starts_at}${e.ends_at}${e.title}${e.project_id}${e.theme}`).join('|');
    const was = mark(); const shown = D.events; const rows = await Promise.all([api.events(), api.tasks()]).catch(() => null);
    if (!rows || D.events !== shown) return; // changed here in the meantime: this page is ahead of the answer
    D.tasks = rows[1]; D.events = rows[0]; if (mark() !== was && !(window.PerflwCalendarDrag && window.PerflwCalendarDrag.active())) H.repaint();
  }
  /* The running timer shows up as a live block that grows with the clock (one piece per day it spans). */
  const T = { timer: null, ticks: 0 };
  const LIVE = '__timer';
  async function loadTimer() { try { T.timer = (await api.activeTimer()) || null; } catch { T.timer = null; } }
  function liveOn(day) {
    const t = T.timer; if (!t) return null;
    const from = new Date(t.started_at); const to = new Date();
    const a = iso(from); const b = iso(to);
    if (day < a || day > b) return null;
    const start = day === a ? from.getHours() * 60 + from.getMinutes() : 0;
    const end = day === b ? to.getHours() * 60 + to.getMinutes() + to.getSeconds() / 60 : DAY_MIN;
    return { id: LIVE, title: t.description, project_id: t.project_id, starts_at: stampOf(day, start), ends_at: stampOf(day, Math.max(end, start + 1)), live: true };
  }
  /* Schedules by day and by id, made once per load: the month asks for 42 days, and each date is slow to work out. */
  let index = { of: null, days: new Map(), ids: new Map() };
  function indexed() {
    if (index.of !== D.events) {
      index = { of: D.events, days: new Map(), ids: new Map() };
      for (const e of D.events) { const day = dayOf(e); if (!index.days.has(day)) index.days.set(day, []); index.days.get(day).push(e); index.ids.set(e.id, e); }
    }
    return index;
  }
  const savedOn = day => indexed().days.get(day) || [];
  const eventsOn = day => { const live = liveOn(day); return live ? [...savedOn(day), live] : savedOn(day); };
  const whenOf = e => { const { start, end } = spanOf(e); return `${H.fmtTime(hhmm(start))} – ${H.fmtTime(hhmm(end % DAY_MIN))}`; };
  const eventsFor = day => [...savedOn(day)].sort((a, b) => spanOf(a).start - spanOf(b).start).map(e => ({ id: e.id, title: e.title, project_id: e.project_id, theme: e.theme, when: whenOf(e) }));

  /* Overlapping blocks share the space: each cluster of overlaps gets as many lanes as it needs. */
  function layout(day) {
    const items = eventsOn(day).map(e => ({ e, ...spanOf(e) })).sort((a, b) => a.start - b.start || b.end - a.end);
    let cluster = []; let clusterEnd = -1;
    const finish = () => { const lanes = Math.max(1, ...cluster.map(i => i.lane + 1)); cluster.forEach(i => { i.lanes = lanes; }); cluster = []; };
    for (const item of items) {
      if (item.start >= clusterEnd && cluster.length) finish();
      const used = cluster.filter(i => i.end > item.start).map(i => i.lane);
      let lane = 0; while (used.includes(lane)) lane++;
      item.lane = lane; cluster.push(item); clusterEnd = Math.max(clusterEnd, item.end);
    }
    if (cluster.length) finish();
    return items;
  }
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const isNow = (day, start, end) => day === iso(new Date()) && nowMin() >= start && nowMin() < end;
  function blocksHtml(day) {
    const focus = H && H.calFocus ? H.calFocus() : null;
    return layout(day).map(({ e, start, end, lane, lanes }) => {
      const short = end - start < 45;
      const when = e.live ? `${H.fmtTime(hhmm(start))} – now` : `${H.fmtTime(hhmm(start))} – ${H.fmtTime(hhmm(end % DAY_MIN))}`;
      return `<div class="tblock${isNow(day, start, end) ? ' running' : ''}${e.project_id ? ' linked' : ''}${e.live ? ' timer-live' : ''}${short ? ' short' : ''}${focus === e.id ? ' focus' : ''}" role="button" tabindex="0"
        data-sb-block="${esc(e.id)}" data-tone="${H.tone ? H.tone(e) : 2}" data-start="${start}" data-end="${end}" data-lane="${lane}" data-lanes="${lanes}"
        title="${esc(`${e.title}, ${when}${e.location ? `, ${e.location}` : ''}`)}" aria-label="${esc(`${e.title}, ${when}. ${e.live ? 'Running timer. Click to open.' : 'Enter edits it, the arrow keys move it.'}`)}">
        ${e.live ? '' : '<i class="tb-edge" data-edge="start"></i><i class="tb-edge" data-edge="end"></i>'}${isNow(day, start, end) ? `<span class="tb-gone" data-gone="${(nowMin() - start) / (end - start) * 100}" aria-hidden="true"></span>` : ''}<strong>${esc(e.title)}</strong><small>${e.location ? esc(e.location) : `${esc(H.fmtTime(hhmm(start)))}<span class="tb-to"> – ${esc(e.live ? 'now' : H.fmtTime(hhmm(end % DAY_MIN)))}</span>`}</small>
      </div>`;
    }).join('');
  }
  /* The schedules of one day on a line: `from` and `to` are the hours at its two ends. Day and week use the same line. */
  const rowHtml = (day, { from, to }) => `<div class="tg-col" data-sb-day="${day}" data-from="${from}" data-to="${to}">${blocksHtml(day)}</div>`;
  const hoursOf = col => ({ from: Number(col.dataset.from) * 60, to: Number(col.dataset.to) * 60 });
  function place(el) {
    const lanes = Number(el.dataset.lanes) || 1; const lane = Number(el.dataset.lane) || 0;
    const start = Number(el.dataset.start); const end = Number(el.dataset.end); const { from, to } = hoursOf(el.closest('.tg-col'));
    const at = m => (clamp(m, from, to) - from) / (to - from) * 100;
    el.style.left = `calc(${at(start)}% + 2px)`;
    el.style.width = `calc(${at(end) - at(start)}% - 4px)`;
    el.style.top = `calc(${lane / lanes * 100}% + 1px)`;
    el.style.height = `calc(${100 / lanes}% - 2px)`;
    const gone = $('.tb-gone', el); if (gone) gone.style.width = `${gone.dataset.gone}%`;
    const e = el.dataset.sbBlock ? indexed().ids.get(el.dataset.sbBlock) : null;
    if (e && e.image) { el.classList.add('has-img'); el.style.backgroundImage = `linear-gradient(90deg, rgba(18, 18, 19, .8), rgba(18, 18, 19, .42)), url("${e.image}")`; }
  }
  /* A block too short for its name writes it beside itself, where the line is free up to the next block. */
  function beside(col) {
    const { from, to } = hoursOf(col); const px = col.clientWidth / (to - from); const blocks = $$('.tblock[data-sb-block]', col).map(el => ({ el, start: Number(el.dataset.start), end: Number(el.dataset.end) }));
    const room = blocks.map(b => {
      const name = $('strong', b.el); const long = name ? name.textContent.length * 7.4 : 0; const wide = (Math.min(b.end, to) - Math.max(b.start, from)) * px - 4;
      const next = Math.min(to, ...blocks.filter(o => o !== b && o.start >= b.start).map(o => o.start)); const free = (next - b.end) * px - 12;
      return b.el.dataset.lanes === '1' && long && wide < 92 && long + 14 > wide && free >= Math.min(74, long) ? free : 0;
    });
    blocks.forEach((b, i) => { b.el.classList.toggle('beside', room[i] > 0); if (room[i] > 0) b.el.style.setProperty('--room', `${Math.round(room[i])}px`); });
  }
  let fitting = 0; window.addEventListener('resize', () => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(() => $$('.tg-col').forEach(beside)); });
  function mount(root = document) {
    $$('.tblock[data-start]', root).forEach(place); $$('.tg-col', root).forEach(beside);
    if (P.ghost && P.open) showGhost(P.ghost.day, P.ghost.start, P.ghost.end);
  }

  // ───────────────────────── the place of a new schedule while its panel is open
  const P = { open: null, ghost: null, dirty: false, imageName: null, image: null, repeat: null, length: 60 };
  function colAt(hours, day) { return $(`.tg-col[data-sb-day="${CSS.escape(day)}"]`, hours); }
  function showGhost(day, start, end) {
    clearGhost(false);
    const hours = $('.tg-hours'); const col = hours && colAt(hours, day); if (!col) return;
    const el = document.createElement('div');
    el.className = 'tblock ghost';
    el.dataset.start = String(start); el.dataset.end = String(end);
    el.innerHTML = `<strong>${esc(P.open && P.open.title ? P.open.title : 'New schedule')}</strong><small>${esc(`${H.fmtTime(hhmm(start))} – ${H.fmtTime(hhmm(end % DAY_MIN))}`)}</small>`;
    col.append(el); place(el);
  }
  function clearGhost(forget = true) { $$('.tblock.ghost').forEach(el => el.remove()); if (forget) P.ghost = null; }

  function onPointerDown(event) {
    if (TP.open && !event.target.closest('#tm-pop, .focus-btn, .tblock.timer-live')) closeTimer();
    if (P.open && !event.target.closest('#sb-pop')) {
      // A panel with edits stays open until it is saved or cancelled; an untouched one closes.
      if (P.dirty) { nudge(); if (event.target.closest('.tg-hours')) event.preventDefault(); return; }
      closePanel();
    }
  }
  const minuteAt = event => { const at = window.PerflwCalendarDrag.spot(event.clientX, event.clientY); return at && at.minute != null ? at.minute : 9 * 60; };
  function onContextMenu(event) {
    if (!event.target.closest('.time-body')) return;
    if (P.open && P.dirty) { event.preventDefault(); return; }
    if (TP.open) closeTimer();
    const chip = event.target.closest('.event-chip[data-action="chip"]');
    const slot = event.target.closest('.tg-hours .slot');
    if (chip && H.planById) {
      const plan = H.planById(chip.dataset.id);
      if (plan) {
        event.preventDefault();
        const start = plan.time ? toMin(plan.time) : 9 * 60;
        openNew({ day: plan.day, start, end: Math.min(DAY_MIN, start + 60), title: plan.text }, event.clientX, event.clientY);
        return;
      }
    }
    if (slot) {
      event.preventDefault();
      const start = Math.floor(minuteAt(event) / M.SNAP) * M.SNAP;
      openNew({ day: slot.dataset.day, start, end: Math.min(DAY_MIN, start + 60) }, event.clientX, event.clientY);
      return;
    }
    const dayEl = event.target.closest('[data-day]');
    if (dayEl && /^\d{4}-\d{2}-\d{2}$/.test(dayEl.dataset.day)) {
      event.preventDefault();
      openNew({ day: dayEl.dataset.day, start: 9 * 60, end: 10 * 60 }, event.clientX, event.clientY);
    }
  }
  function onClick(event) {
    const add = event.target.closest('.time-body .cell-add');
    if (add) { const start = freeHour(add.dataset.day); openNew({ day: add.dataset.day, start, end: start + 60 }, event.clientX || add.getBoundingClientRect().left, event.clientY || add.getBoundingClientRect().bottom); return; }
    const block = event.target.closest('.time-body :is([data-sb-block], [data-ev])');
    if (block && !(P.open && P.dirty)) { event.preventDefault(); const r = block.getBoundingClientRect(); openEdit(block.dataset.sbBlock || block.dataset.ev, event.clientX || r.right, event.clientY || r.top); }
  }
  function onKey(event) {
    if (TP.open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeTimer(true); return; }
    if (P.open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closePanel(true); return; }
    const t = event.target;
    if (!(event.key === 'Enter' || event.key === ' ') || !t.closest) return;
    const block = t.closest('.tblock[data-sb-block]');
    if (block && t === block) { event.preventDefault(); const r = block.getBoundingClientRect(); openEdit(block.dataset.sbBlock, r.right, r.top); return; }
    // Keyboard on an hour slot: a 1-hour schedule at that hour.
    if (t.matches && t.matches('.tg-hours .slot') && t === event.target) {
      event.preventDefault();
      const r = t.getBoundingClientRect(); const start = toMin(t.dataset.time);
      openNew({ day: t.dataset.day, start, end: Math.min(DAY_MIN, start + 60) }, r.left + r.width / 2, r.top);
    }
  }

  // ───────────────────────── the panel
  function popEl() {
    let el = $('#sb-pop');
    if (!el) { el = document.createElement('form'); el.id = 'sb-pop'; el.className = 'sb-pop'; el.setAttribute('role', 'dialog'); el.noValidate = true; el.hidden = true; document.body.append(el); }
    return el;
  }
  function openNew(range, x, y) {
    P.ghost = { day: range.day, start: range.start, end: range.end };
    openPanel({ id: null, seriesId: null, title: range.title || '', day: range.day, start: range.start, end: range.end, projectId: '', taskId: '', eventType: 'Event', location: '', notes: '', imageName: null, image: null }, x, y);
  }
  /* The first free hour of a day, from the next full hour today and from 9 AM on another day. */
  function freeHour(day) {
    const first = day === iso(new Date()) ? Math.ceil(nowMin() / 60) * 60 : 9 * 60;
    for (let start = first; start <= DAY_MIN - 60; start += 30) if (!M.overlapping(savedOn(day), { day, start, end: start + 60 }).length) return start;
    return Math.min(first, DAY_MIN - 60);
  }
  function openEdit(id, x, y) {
    if (id === LIVE) { openTimer(x, y); return; }
    const e = D.events.find(ev => ev.id === id); if (!e) return;
    clearGhost();
    const { start, end } = spanOf(e);
    openPanel({ id, seriesId: e.series_id || null, title: e.title, day: dayOf(e), start, end, projectId: e.project_id || '', taskId: e.task_id || '', eventType: e.event_type || 'Event', location: e.location || '', notes: e.notes || '', imageName: e.image_name || null, image: e.image || null }, x, y);
  }
  function optionsHtml(list, current, none) {
    return `<option value="">${none}</option>${list.map(o => `<option value="${esc(o.id)}"${o.id === current ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}`;
  }
  const inWords = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);
  /* Name, when, how often, what it belongs to. Notes and the type stay folded until they are asked for. */
  function panelHtml(s) {
    const projects = (H.projects ? H.projects() : []).map(p => ({ id: p.id, label: p.name }));
    const tasks = D.tasks.filter(t => !t.completed_at || t.id === s.taskId).map(t => ({ id: t.id, label: t.title }));
    const later = s.seriesId ? M.reach(D.events, D.events.find(e => e.id === s.id), 'later').length : 0; const folded = !s.notes;
    const repeat = s.seriesId
      ? `<label class="sb-pick set">${IC.repeat}<select name="scope" aria-label="What to change">${[['one', 'Change only this one'], ['later', `Change this and later ones (${later})`], ['all', 'Change all of them']].map(([v, label]) => `<option value="${v}">${label}</option>`).join('')}</select></label>`
      : `<label class="sb-pick" title="Repeat">${IC.repeat}<select name="repeat" aria-label="Repeat">${M.RULES.map(rule => `<option value="${rule.id}">${rule.label}</option>`).join('')}</select></label>
          <div class="sb-repeat" hidden><div class="sb-days" role="group" aria-label="Days of the week"></div><label class="sb-until">until <input class="sb-field" type="date" name="until" aria-label="Repeat until"></label></div>`;
    return `<header class="sb-cover">
        <strong class="sb-heading" id="sb-heading">${s.id ? 'Edit schedule' : 'New schedule'}</strong>
        <div class="sb-cover-tools">
          <button class="sb-tool" type="button" data-sb="image" title="Add a background image" aria-label="Add a background image">${IC.image}</button>
          <button class="sb-tool" type="button" data-sb="image-reset" title="Remove the image" aria-label="Remove the image"${s.imageName ? '' : ' hidden'}>${IC.reset}</button>
          <button class="sb-tool" type="button" data-sb="close" title="Close" aria-label="Close">${IC.x}</button>
        </div>
      </header>
      <div class="sb-body">
        <input class="sb-field sb-name" name="title" maxlength="180" placeholder="Name of the schedule" aria-label="Name of the schedule" autocomplete="off" value="${esc(s.title)}">
        <div class="sb-row sb-when">
          <input class="sb-field sb-date" type="date" name="day" value="${esc(s.day)}" aria-label="Date" required>
          <input class="sb-field sb-time" type="time" name="start" step="300" value="${hhmm(s.start)}" aria-label="Start time" required>
          <span class="sb-arrow" aria-hidden="true">–</span>
          <input class="sb-field sb-time" type="time" name="end" step="300" value="${hhmm(s.end % DAY_MIN)}" aria-label="End time" required>
          <span class="sb-len"></span>
        </div>
        ${repeat}
        <div class="sb-row sb-links">
          <label class="sb-pick${s.projectId ? ' set' : ''}" title="Project">${IC.folder}<select name="projectId" aria-label="Project">${optionsHtml(projects, s.projectId, 'No project')}</select></label>
          <label class="sb-pick${s.taskId ? ' set' : ''}" title="Linked task">${IC.list}<select name="taskId" aria-label="Linked task">${optionsHtml(tasks, s.taskId, 'No task')}</select></label>
        </div>
        <input class="sb-field sb-loc" name="location" maxlength="180" placeholder="Add a location" aria-label="Location" autocomplete="off" value="${esc(s.location)}">
        <div class="sb-more"${folded ? ' hidden' : ''}>
          <textarea class="sb-field sb-notes" name="notes" maxlength="2000" rows="3" placeholder="Add useful details" aria-label="Details">${esc(s.notes)}</textarea>
          <select class="sb-field sb-type" name="eventType" aria-label="Schedule type">${['Event', 'Task schedule'].map(t => `<option${t === s.eventType ? ' selected' : ''}>${t}</option>`).join('')}</select>
        </div>
        <p class="sb-hint" role="status" hidden></p>
        <div class="sb-foot">
          ${folded ? '<button class="sb-link" type="button" data-sb="more" aria-expanded="false">Add details</button>' : ''}
          <span class="sb-gap"></span>
          ${s.id ? `<button class="sb-del" type="button" data-sb="delete" title="Delete schedule" aria-label="Delete schedule">${IC.trash}</button>` : ''}
          <button class="sb-cancel" type="button" data-sb="close">Cancel</button>
          <button class="sb-save" type="submit">Save</button>
        </div>
        <p class="sb-error" role="alert" hidden></p>
      </div>`;
  }
  /* What follows from the fields: how long it is, the days it repeats on and what it would overlap. */
  function paintPanel() {
    const el = $('#sb-pop'); if (!el || !P.open) return; const v = readForm(); const good = M.isDay(v.day) && v.end > v.start;
    $('.sb-len', el).textContent = good ? inWords(v.end - v.start) : '';
    const box = $('.sb-repeat', el); let times = 1;
    if (box) {
      const rule = v.repeat.every; const week = rule === 'week' || rule === 'weeks2'; box.hidden = !rule; $('[name="repeat"]', el).closest('.sb-pick').classList.toggle('set', !!rule);
      const own = M.isDay(v.day) ? M.weekdayOf(v.day) : -1; const from = H.weekStart ? H.weekStart() : 0;
      $('.sb-days', box).hidden = !week;
      $('.sb-days', box).innerHTML = week ? Array.from({ length: 7 }, (_, i) => (i + from) % 7).map(d => { const on = d === own || P.repeat.days.has(d); return `<button type="button" class="sb-day${on ? ' on' : ''}" data-sb-wd="${d}" aria-pressed="${on}"${d === own ? ' disabled' : ''} aria-label="${WEEKDAYS[d]}" title="${WEEKDAYS[d]}">${WEEKDAYS[d].slice(0, 2)}</button>`; }).join('') : '';
      if (rule && !P.repeat.until && M.isDay(v.day)) { $('[name="until"]', box).value = M.untilFor(rule, v.day); v.repeat.until = $('[name="until"]', box).value; }
      if (rule && good) times = M.repeatDays(v.day, v.repeat).length;
    }
    const over = good && window.PerflwCalendarEdit ? window.PerflwCalendarEdit.clash(v, P.open.id ? [P.open.id] : []) : ''; const hint = $('.sb-hint', el);
    hint.textContent = [times > 1 ? `${times} schedules${times === M.MAX_REPEATS ? ', the most at once' : ''}.` : '', over ? `${over}.` : ''].filter(Boolean).join(' '); hint.hidden = !hint.textContent;
  }
  function paintCover() {
    const cover = $('#sb-pop .sb-cover'); if (!cover) return;
    cover.classList.toggle('custom', !!P.image);
    cover.style.backgroundImage = P.image ? `url("${P.image}")` : '';
    const resetBtn = $('[data-sb="image-reset"]', cover); if (resetBtn) resetBtn.hidden = !P.imageName;
  }
  function openPanel(state, x, y) {
    const el = popEl();
    P.open = state; P.dirty = false; P.imageName = state.imageName; P.image = state.image; P.length = state.end - state.start; P.repeat = { days: new Set(), until: false };
    el.setAttribute('aria-labelledby', 'sb-heading');
    el.innerHTML = panelHtml(state);
    el.hidden = false;
    paintCover(); paintPanel();
    if (P.ghost) showGhost(P.ghost.day, P.ghost.start, P.ghost.end);
    // Next to the cursor, kept inside the window.
    const w = el.offsetWidth, h = el.offsetHeight, gap = 14;
    let left = x + gap; if (left + w > window.innerWidth - 10) left = x - w - gap;
    left = clamp(left, 10, window.innerWidth - w - 10);
    const top = Math.max(10, Math.min(y - 40, window.innerHeight - h - 10));
    el.style.left = `${left}px`; el.style.top = `${top}px`;
    el.classList.remove('sb-in'); void el.offsetWidth; el.classList.add('sb-in');
    const name = $('[name="title"]', el); name.focus(); if (state.title) name.select();
  }
  /* The panel got taller: it moves up instead of leaving the window. */
  function keepInWindow() { const el = $('#sb-pop'); el.style.top = `${Math.max(10, Math.min(parseFloat(el.style.top), window.innerHeight - el.offsetHeight - 10))}px`; }
  function closePanel(refocus = false) {
    const el = $('#sb-pop');
    const wasOpen = !!P.open;
    P.open = null; P.dirty = false;
    clearGhost();
    if (el) el.hidden = true;
    if (refocus && wasOpen) { const add = $('.today-add'); if (add) add.focus({ preventScroll: true }); }
  }
  function nudge() { const el = $('#sb-pop'); if (!el) return; el.classList.remove('sb-nudge'); void el.offsetWidth; el.classList.add('sb-nudge'); showError('Save or cancel this schedule first.'); }
  function showError(text) { const p = $('#sb-pop .sb-error'); if (!p) return; p.textContent = text; p.hidden = !text; }
  function readForm() {
    const el = $('#sb-pop'); const f = new FormData(el);
    const title = String(f.get('title') || '').trim();
    const day = String(f.get('day') || '');
    const start = toMin(f.get('start')); let end = toMin(f.get('end'));
    if (end === 0 && start > 0) end = DAY_MIN; // ending at midnight
    const repeat = { every: String(f.get('repeat') || ''), days: M.isDay(day) ? [...new Set([M.weekdayOf(day), ...P.repeat.days])] : [], until: String(f.get('until') || '') };
    return { title, day, start, end, repeat, scope: String(f.get('scope') || 'one'), projectId: String(f.get('projectId') || '') || null, taskId: String(f.get('taskId') || '') || null,
      eventType: String(f.get('eventType') || 'Event'), location: String(f.get('location') || '').trim(), notes: String(f.get('notes') || '').trim() };
  }
  async function submit(event) {
    if (event.target.id !== 'sb-pop') return;
    event.preventDefault();
    const state = P.open; if (!state) return;
    const v = readForm();
    if (!v.title) { showError('Give the schedule a name.'); $('#sb-pop [name="title"]').focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.day)) { showError('Choose a date.'); $('#sb-pop [name="day"]').focus(); return; }
    if (v.end <= v.start) { showError('The end time must be after the start time.'); $('#sb-pop [name="end"]').focus(); return; }
    if (v.repeat.every && (!M.isDay(v.repeat.until) || v.repeat.until <= v.day)) { showError('Choose a later day for the end of the repeats.'); $('#sb-pop [name="until"]').focus(); return; }
    const change = changeOf(state, v); const count = change.put.length;
    closePanel();
    const say = state.id ? (count > 1 ? `${count} schedules updated.` : 'Schedule updated.') : count > 1 ? `${v.title} added ${count} times.` : 'Schedule saved.';
    try { await window.PerflwCalendarEdit.save(change, { say, still: change.put[0].id }); if (!H.shows(v.day)) H.openDay(v.day); }
    catch { /* the message says why; what was typed is in the panel again */ openPanel({ ...state, ...v, imageName: change.put[0].image_name, image: change.put[0].image }, window.innerWidth / 2 - 220, 140); P.dirty = true; }
  }
  /* The rows that a saved panel changes: one, the repeats of a new rule, or the part of a series that was chosen. */
  function changeOf(state, v) {
    const task = v.taskId ? D.tasks.find(t => t.id === v.taskId) : null;
    const same = { title: v.title, project_id: v.projectId || (task && task.project_id) || null, task_id: v.taskId, event_type: v.eventType, location: v.location, notes: v.notes, image_name: P.imageName, image: P.image };
    const times = day => ({ starts_at: stampOf(day, v.start), ends_at: stampOf(day, v.end) });
    const old = state.id ? D.events.find(e => e.id === state.id) : null;
    if (old && old.series_id) {
      const was = spanOf(old); const place = { day: v.day, start: v.start, end: v.end }; const moved = was.day !== v.day || was.start !== v.start || was.end !== v.end;
      return { put: M.reach(D.events, old, v.scope).map(row => ({ id: row.id, ...same, ...(moved ? M.follow(row, was, place) : {}) })) };
    }
    const own = old ? M.timesFor(old, v) : times(v.day); const days = v.repeat.every ? M.repeatDays(v.day, v.repeat).slice(1) : []; const series = days.length ? crypto.randomUUID() : null;
    const theme = old ? old.theme : 'light-blue';
    return { put: [{ id: state.id || crypto.randomUUID(), theme, ...same, ...own, series_id: series }, ...days.map(day => ({ id: crypto.randomUUID(), theme, ...same, ...times(day), series_id: series }))] };
  }
  async function remove() {
    const state = P.open; if (!state || !state.id) return; const scope = readForm().scope;
    closePanel();
    try { await window.PerflwCalendarEdit.remove(state.id, scope); } catch { /* toast shown */ }
  }
  async function onPanelClick(event) {
    const wd = event.target.closest('#sb-pop [data-sb-wd]');
    if (wd) { const d = Number(wd.dataset.sbWd); if (!P.repeat.days.delete(d)) P.repeat.days.add(d); P.dirty = true; paintPanel(); const again = $(`#sb-pop [data-sb-wd="${d}"]`); if (again) again.focus(); return; }
    const btn = event.target.closest('#sb-pop [data-sb]'); if (!btn) return;
    switch (btn.dataset.sb) {
      case 'close': closePanel(true); break;
      case 'delete': await remove(); break;
      case 'more': $('#sb-pop .sb-more').hidden = false; btn.remove(); $('#sb-pop [name="notes"]').focus(); keepInWindow(); break;
      case 'image': {
        if (!account || !account.pickImage) break;
        try { const picked = await H.api(() => account.pickImage()); if (picked) { P.imageName = picked.imageName; P.image = picked.image; P.dirty = true; paintCover(); } } catch { /* toast shown */ }
        break;
      }
      case 'image-reset': P.imageName = null; P.image = null; P.dirty = true; paintCover(); break;
      default: break;
    }
  }
  function onPanelInput(event) {
    const t = event.target; if (!t.closest || !t.closest('#sb-pop')) return;
    P.dirty = true; showError('');
    // A new start takes the end with it, so the schedule keeps its length.
    if (t.name === 'start' && t.value) { const end = $('#sb-pop [name="end"]'); end.value = hhmm(Math.min(DAY_MIN - 5, toMin(t.value) + P.length)); }
    if (t.name === 'end' && t.value) { const v = readForm(); if (v.end > v.start) P.length = v.end - v.start; }
    if (t.name === 'until') P.repeat.until = !!t.value;
    if (['start', 'end', 'day', 'until', 'repeat'].includes(t.name)) { paintPanel(); keepInWindow(); }
    if (t.name === 'projectId' || t.name === 'taskId') t.closest('.sb-pick').classList.toggle('set', !!t.value);
    if (t.name === 'taskId' && t.value) {
      // A linked task brings its project with it.
      const task = D.tasks.find(x => x.id === t.value); const project = $('#sb-pop [name="projectId"]');
      if (task && task.project_id && project && [...project.options].some(o => o.value === task.project_id)) { project.value = task.project_id; project.closest('.sb-pick').classList.add('set'); }
    }
    if (t.name === 'title' && P.open) { P.open.title = t.value; const g = $('.tblock.ghost strong'); if (g) g.textContent = t.value || 'New schedule'; }
    if ((t.name === 'start' || t.name === 'end' || t.name === 'day') && P.ghost) {
      const v = readForm();
      if (v.end > v.start && /^\d{4}-\d{2}-\d{2}$/.test(v.day)) { P.ghost = { day: v.day, start: v.start, end: v.end }; showGhost(v.day, v.start, v.end); }
    }
  }

  // ───────────────────────── the timer panel (from Search or add, or from the running block)
  const TP = { open: false, busy: false };
  const nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const elapsedText = () => {
    if (!T.timer) return '0:00:00';
    const s = Math.max(0, Math.floor((Date.now() - Date.parse(T.timer.started_at)) / 1000));
    return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  };
  function tmEl() {
    let el = $('#tm-pop');
    if (!el) { el = document.createElement('form'); el.id = 'tm-pop'; el.className = 'sb-pop tm-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Timer'); el.noValidate = true; el.hidden = true; document.body.append(el); }
    return el;
  }
  function timerHtml() {
    const projects = (H.projects ? H.projects() : []).map(p => ({ id: p.id, label: p.name }));
    const t = T.timer;
    const head = `<header class="sb-cover tm-cover"><strong class="sb-heading">${t ? 'Timer running' : 'Start a timer'}</strong><div class="sb-cover-tools"><button class="sb-tool" type="button" data-tm="close" title="Close" aria-label="Close">${IC.x}</button></div></header>`;
    if (t) {
      const project = (H.projects ? H.projects() : []).find(p => p.id === t.project_id);
      return `${head}<div class="sb-body">
        <div class="tm-clock" id="tm-elapsed" aria-live="off">${elapsedText()}</div>
        <div class="tm-name">${esc(t.description)}</div>
        <p class="tm-meta">${project ? `${esc(project.name)} · ` : ''}Started ${esc(H.fmtTime(hhmm(new Date(t.started_at).getHours() * 60 + new Date(t.started_at).getMinutes())))}</p>
        <div class="sb-foot"><span class="sb-gap"></span><button class="sb-cancel" type="button" data-tm="close">Hide</button><button class="sb-save tm-stop" type="button" data-tm="stop">Stop timer</button></div>
        <p class="sb-error" role="alert" hidden></p></div>`;
    }
    return `${head}<div class="sb-body">
        <input class="sb-field sb-name" name="title" maxlength="180" placeholder="Timer block name" aria-label="Timer block name" autocomplete="off">
        <div class="sb-row sb-links">
          <label class="sb-pick" title="Project tag">${IC.folder}<select name="projectId" aria-label="Project tag">${optionsHtml(projects, '', 'No project')}</select></label>
        </div>
        <div class="sb-foot">
          <label class="tm-start-label" for="tm-start">Starts at</label>
          <input class="sb-field sb-time" id="tm-start" type="time" name="start" value="${nowHHMM()}" aria-label="Starting time" required>
          <span class="sb-gap"></span>
          <button class="sb-cancel" type="button" data-tm="close">Cancel</button>
          <button class="sb-save" type="submit">Start</button>
        </div>
        <p class="sb-error" role="alert" hidden></p></div>`;
  }
  function openTimer(x, y) {
    if (P.open) closePanel();
    const el = tmEl();
    el.innerHTML = timerHtml(); el.hidden = false; TP.open = true;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (typeof x !== 'number' || typeof y !== 'number') { const r = $('.today-actions').getBoundingClientRect(); x = r.right; y = r.bottom + 10; el.style.left = `${clamp(x - w, 10, window.innerWidth - w - 10)}px`; el.style.top = `${clamp(y, 10, window.innerHeight - h - 10)}px`; }
    else { el.style.left = `${clamp(x + 14, 10, window.innerWidth - w - 10)}px`; el.style.top = `${clamp(y - 40, 10, window.innerHeight - h - 10)}px`; }
    el.classList.remove('sb-in'); void el.offsetWidth; el.classList.add('sb-in');
    const name = $('[name="title"]', el); if (name) name.focus();
  }
  function closeTimer(refocus = false) {
    const el = $('#tm-pop'); TP.open = false; if (el) el.hidden = true;
    if (refocus) { const b = $('.focus-btn'); if (b) b.focus({ preventScroll: true }); }
  }
  function toggleTimer() { if (TP.open) closeTimer(); else openTimer(); }
  /* Start focus: the same timer, started at once with a name the page already knows. */
  async function startFocus({ title, projectId = null }) {
    if (TP.busy || T.timer) return false;
    TP.busy = true;
    try { await H.api(() => api.startTimer(title, projectId, null, '', '', null)); await loadTimer(); refreshLive(true); if (H.timerChanged) H.timerChanged(); return true; } catch { return false; /* toast shown */ } finally { TP.busy = false; }
  }
  function tmError(text) { const p = $('#tm-pop .sb-error'); if (p) { p.textContent = text; p.hidden = !text; } }
  async function startTimerFromPanel(event) {
    if (event.target.id !== 'tm-pop') return;
    event.preventDefault();
    if (TP.busy || T.timer) return;
    const f = new FormData(event.target);
    const title = String(f.get('title') || '').trim();
    if (!title) { tmError('Give the timer a name.'); $('#tm-pop [name="title"]').focus(); return; }
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(f.get('start') || ''));
    if (!m) { tmError('Choose a starting time.'); return; }
    const startMin = Number(m[1]) * 60 + Number(m[2]);
    const today = iso(new Date());
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    if (startMin > nowMin) { tmError('The starting time cannot be later than now.'); return; }
    TP.busy = true;
    try {
      await H.api(() => api.startTimer(title, String(f.get('projectId') || '') || null, null, '', '', stampOf(today, startMin)));
      await loadTimer();
      closeTimer();
      H.toast('Timer started.');
      refreshLive(true); if (H.timerChanged) H.timerChanged();
    } catch (error) { tmError(error.message || 'The timer could not be started.'); }
    finally { TP.busy = false; }
  }
  async function stopTimerFromPanel() {
    const t = T.timer; if (!t || TP.busy) return;
    await stopTimer().catch(error => tmError(error.message || 'The timer could not be stopped.'));
  }
  async function stopTimer() {
    const t = T.timer; if (!t || TP.busy) return false;
    TP.busy = true;
    try {
      await H.api(() => api.stopTimer());
      const end = Math.max(Date.now(), Date.parse(t.started_at) + 60000);
      try { await api.createEvent(t.description, t.started_at, new Date(end).toISOString(), t.project_id || null, null, 'light-blue', 'Event', '', '', null); } catch { /* the focus entry is saved even if the block is not */ }
      T.timer = null;
      closeTimer();
      await load();
      await H.changed(iso(new Date(t.started_at)));
      if (H.timerChanged) H.timerChanged();
      H.toast('Timer stopped and saved to your day.');
      return true;
    } finally { TP.busy = false; }
  }
  function onTimerClick(event) {
    const btn = event.target.closest('#tm-pop [data-tm]'); if (!btn) return;
    if (btn.dataset.tm === 'close') closeTimer(true);
    else if (btn.dataset.tm === 'stop') stopTimerFromPanel();
  }
  function onTimerInput(event) {
    const t = event.target; if (!t.closest || !t.closest('#tm-pop')) return;
    tmError(''); if (t.name === 'projectId') t.closest('.sb-pick').classList.toggle('set', !!t.value);
  }
  /* Redraw the live block (and the clock) as time passes. */
  function refreshLive(force = false) {
    const el = $('#tm-elapsed'); if (el) el.textContent = elapsedText();
    const mark = $('[data-focus-time]'); if (mark && T.timer) mark.textContent = elapsedText();
    if (T.timer ? !force && T.ticks % 15 : !$('.tblock.timer-live')) return;
    // Only the days that hold the timer change, and a block that has the keyboard keeps it.
    for (const col of $$('.tg-col')) {
      if (!liveOn(col.dataset.sbDay) && !$('.tblock.timer-live', col)) continue;
      const at = col.contains(document.activeElement) ? document.activeElement.dataset.sbBlock : null;
      col.innerHTML = blocksHtml(col.dataset.sbDay); $$('.tblock[data-start]', col).forEach(place);
      const el = at ? $(`.tblock[data-sb-block="${CSS.escape(at)}"]`, col) : null; if (el) el.focus({ preventScroll: true });
    }
    if (P.ghost && P.open) showGhost(P.ghost.day, P.ghost.start, P.ghost.end);
  }
  function tick() { T.ticks++; refreshLive(false); }
  function create(day) {
    const d = day || iso(new Date());
    const start = freeHour(d);
    openNew({ day: d, start, end: start + 60 }, Math.max(10, window.innerWidth / 2 - 280), 120);
  }

  function init(helpers) {
    H = helpers;
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('click', onClick);
    document.addEventListener('click', onPanelClick);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('input', onPanelInput);
    document.addEventListener('change', onPanelInput);
    document.addEventListener('submit', submit);
    document.addEventListener('submit', startTimerFromPanel);
    document.addEventListener('click', onTimerClick);
    document.addEventListener('input', onTimerInput);
    document.addEventListener('change', onTimerInput);
    setInterval(tick, 1000);
    document.addEventListener('keydown', event => {
      if (P.open && event.key === 'Enter' && (event.ctrlKey || event.metaKey) && event.target.closest && event.target.closest('#sb-pop')) { event.preventDefault(); popEl().requestSubmit(); }
    });
    window.addEventListener('resize', () => { if (P.open) closePanel(); if (TP.open) closeTimer(); });
  }

  window.PerflwSchedules = { init, load, reset, rowHtml, mount, spanOf, liveOn, startFocus, stopFocus: () => stopTimer().catch(() => false), elapsed: elapsedText, eventsFor, create, toggleTimer, timerRunning: () => !!T.timer, close: closePanel, isOpen: () => !!P.open, dirty: () => P.dirty, edit: openEdit, openNew, events: () => D.events, row: id => indexed().ids.get(id) || null, patch, sync, on: savedOn, dayOf };
})();
