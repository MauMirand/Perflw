'use strict';
/* The parts of a project page that know the calendar: free time for a task or for all open tasks, put on Today with one click, and
   pages to start from, whose tasks get their dates counted back from the deadline. The rules are in project-plan.js. */
(function () {
  const M = window.PerflwProjectModel; const L = window.PerflwProjectPlan; const MD = window.PerflwProjectMarkdown;
  if (!M || !L || !MD) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LENGTHS = [[30, '30 min'], [60, '1 hour'], [120, '2 hours']];
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let C = null; let S = null; // the open pop-over: { page, task | null, minutes, events, anchor, off }
  const clock = at => C.H.fmtTime(M.localTime(at)); const span = x => `${clock(x.start)} to ${clock(x.end)}`;
  function dayName(day) { const n = L.daysBetween(C.today(), day); if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; const [y, m, d] = day.split('-').map(Number); return n > 1 && n < 7 ? WEEK[new Date(y, m - 1, d).getDay()] : C.dayLabel(day); }

  // ───────── free time
  function planEl() {
    let el = $('#pj-plan'); if (el) return el;
    el = document.createElement('div'); el.id = 'pj-plan'; el.className = 'pj-plan'; el.hidden = true; el.setAttribute('role', 'dialog'); document.body.append(el);
    el.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
      if (event.key !== 'Tab') return; const all = $$('button, input', el).filter(x => !x.disabled); const at = all.indexOf(document.activeElement); const to = event.shiftKey ? at <= 0 && all[all.length - 1] : at === all.length - 1 && all[0]; if (to) { event.preventDefault(); to.focus(); }
    });
    el.addEventListener('change', event => { const box = event.target.closest('[data-plan-id]'); if (!box || !S) return; if (box.checked) S.off.delete(box.dataset.planId); else S.off.add(box.dataset.planId); paintPlan(); });
    return el;
  }
  function close(back = false) { if (!S) return; const { anchor } = S; S = null; $('#pj-plan').hidden = true; if (back && anchor && anchor.isConnected) anchor.focus(); }
  async function open(page, task, anchor) {
    let events; try { events = await C.H.api(() => C.api.events()); } catch { return; } // the whole calendar, also what was added elsewhere a moment ago
    if (C.page() !== page) return; S = { page, task, minutes: S ? S.minutes : 60, events, anchor, off: new Set() }; const el = planEl(); el.setAttribute('aria-label', task ? `Time for ${task.title}` : 'Plan the open tasks'); el.hidden = false; paintPlan();
    const box = anchor.getBoundingClientRect(); el.style.left = `${Math.max(10, Math.min(box.left, window.innerWidth - el.offsetWidth - 10))}px`; const below = box.bottom + 8; el.style.top = `${below + el.offsetHeight < window.innerHeight - 10 ? below : Math.max(10, Math.min(box.top - el.offsetHeight - 8, window.innerHeight - el.offsetHeight - 10))}px`;
    const first = $('.pj-slot, .pj-plan-go', el) || $('button', el); if (first) first.focus({ preventScroll: true });
  }
  const openOne = (page, id, anchor) => { const task = page.tasks.find(t => t.id === id); if (task) open(page, task, anchor); };
  const plan = () => L.planAll({ tasks: S.page.tasks, events: S.events, projectEvents: S.page.events, minutes: S.minutes });
  function paintPlan() {
    const el = $('#pj-plan'); const a = document.activeElement; const held = a && el.contains(a) ? a.dataset.planId || a.dataset.minutes : null;
    const lengths = `<div class="pj-lengths" role="group" aria-label="How long">${LENGTHS.map(([n, label]) => `<button type="button" class="pj-length${S.minutes === n ? ' on' : ''}" data-pj="plan-length" data-minutes="${n}" aria-pressed="${S.minutes === n}">${label}</button>`).join('')}</div>`;
    if (S.task) {
      const due = S.task.due_at ? M.localDay(S.task.due_at) : null; const times = L.freeTimes({ events: S.events, until: due, minutes: S.minutes });
      el.innerHTML = `<header><strong>${esc(S.task.title)}</strong><small>${due && due >= C.today() ? `Free time until ${esc(C.dayLabel(due))}` : 'Free time in the next two weeks'}</small></header>${lengths}
        ${times.length ? `<div class="pj-slots">${times.map((x, i) => `<button type="button" class="pj-slot" data-pj="plan-slot" data-i="${i}" data-start="${x.start}" data-end="${x.end}"><strong>${esc(dayName(x.day))}</strong><span>${esc(span(x))}</span></button>`).join('')}</div>` : '<p class="pj-plan-none">There is no free time of this length. Try a shorter one.</p>'}`;
    } else {
      const list = plan(); const on = list.filter(x => !S.off.has(x.id)); const late = on.filter(x => x.late).length;
      el.innerHTML = `<header><strong>Plan the open tasks</strong><small>Free time on your calendar, in the order they are due</small></header>${lengths}
        ${list.length ? `<ul class="pj-plan-list">${list.map(x => `<li><label><input type="checkbox" class="check" data-plan-id="${esc(x.id)}"${S.off.has(x.id) ? '' : ' checked'}><span><strong>${esc(x.title)}</strong><small${x.late ? ' class="late"' : ''}>${esc(dayName(x.day))}, ${esc(span(x))}${x.late ? ', after it is due' : ''}</small></span></label></li>`).join('')}</ul>
        <footer><button type="button" class="btn btn-sm pj-plan-go" data-pj="plan-go"${on.length ? '' : ' disabled'}>Put ${on.length === 1 ? '1 task' : `${on.length} tasks`} on Today</button>${late ? `<small>${late === 1 ? 'One does' : `${late} do`} not fit before the due date.</small>` : ''}</footer>` : '<p class="pj-plan-none">Every open task has a time already.</p>'}`;
    }
    if (held) { const again = $(`[data-plan-id="${CSS.escape(held)}"], [data-minutes="${CSS.escape(held)}"]`, el); if (again) again.focus({ preventScroll: true }); }
  }
  /* Creates the schedules; Undo takes exactly these away again. */
  async function put(page, list) {
    const made = []; const undo = async () => { for (const id of made) await C.H.api(() => C.api.deleteEvent(id)); await C.refreshLinked(page); };
    try { for (const x of list) made.push(await C.H.api(() => C.api.createEvent(x.title, new Date(x.start).toISOString(), new Date(x.end).toISOString(), page.id, x.id, 'light-blue', 'Task schedule'))); } catch { /* toast shown; what was made stays and can be undone */ }
    await C.refreshLinked(page).catch(() => {}); if (!made.length) return;
    C.H.toast(made.length === 1 ? `${dayName(M.localDay(list[0].start))}, ${span(list[0])}: “${list[0].title}”.` : `${made.length} tasks are on your calendar.`, { action: { label: 'Undo', run: undo }, timeout: 7000 });
  }

  // ───────── pages to start from
  const isEmpty = page => page.view === 'page' && page.blocks.every(b => b.type === 'paragraph' && !b.text.trim());
  const deadlineOf = (page, t) => (page.targetDate && page.targetDate >= C.today() ? page.targetDate : L.addDays(C.today(), t.days));
  function startHtml(page) {
    if (!isEmpty(page) && !page.start) return ''; const t = page.start && L.template(page.start.id);
    if (!t) return `<section class="pj-start" aria-label="Start from a template"><h2>Or start with</h2><div class="pj-start-grid">${L.TEMPLATES.map(x => `<button class="pj-start-card" type="button" data-pj="start-pick" data-id="${x.id}"><span aria-hidden="true">${x.icon}</span><strong>${esc(x.name)}</strong><small>${esc(x.about)}</small></button>`).join('')}</div></section>`;
    const day = page.start.day; const tasks = L.templateTasks(t.id, C.today(), day);
    return `<section class="pj-start picked" aria-label="${esc(t.name)}"><header><span aria-hidden="true">${t.icon}</span><h2>${esc(t.name)}</h2><label class="pj-start-day">Due <input class="field field-date" type="date" data-start-day min="${C.today()}" value="${day}" aria-label="Deadline"></label></header>
      <p>The page gets its sections, and To Do gets these tasks. The dates are counted back from the deadline.</p>
      <ol class="pj-start-tasks">${tasks.map(x => `<li><span>${esc(x.title)}</span><time>${esc(C.dayLabel(x.day))}</time></li>`).join('')}</ol>
      <footer><button class="btn btn-sm" type="button" data-pj="start-use">Use this template</button><button class="btn btn-sm btn-ghost" type="button" data-pj="start-back">Back</button></footer></section>`;
  }
  function paintStart(page) {
    if (page.view !== 'page') return; const old = $('.pj-start'); const html = startHtml(page); const tail = $('.pj-tail'); if (!tail) return;
    if (!html) { if (old) old.remove(); return; } if (old) old.outerHTML = html; else tail.insertAdjacentHTML('beforebegin', html);
  }
  /* The templates leave as soon as something is written, and come back on an empty page. */
  const sync = page => { if (!page.start && !!$('.pj-start') !== isEmpty(page)) paintStart(page); };
  function openTemplate(page, id) { const t = L.template(id); if (!t) return; page.start = { id, day: deadlineOf(page, t) }; if (page.view !== 'page') return; paintStart(page); const el = $('.pj-start'); if (el) { el.scrollIntoView({ block: 'nearest' }); const go = $('[data-pj="start-use"]', el); if (go) go.focus({ preventScroll: true }); } }
  async function useTemplate(page, button) {
    const { id, day } = page.start; const t = L.template(id); const tasks = L.templateTasks(id, C.today(), day); button.disabled = true;
    try { for (const x of tasks) await C.H.api(() => C.api.createTask(x.title, M.toStamp(x.day), page.id, null, x.priority)); } catch { button.disabled = false; await C.refreshLinked(page).catch(() => {}); return; }
    page.start = null; const blocks = MD.fromMarkdown(t.page); const kept = isEmpty(page) ? [] : page.blocks; if (!page.icon) page.icon = t.icon; if (!page.targetDate || page.targetDate < C.today()) { page.targetDate = day; page.metaChanged = true; }
    C.structural(page, [...kept, ...blocks], blocks[1] ? blocks[1].id : blocks[0].id, null, true); await C.refreshLinked(page).catch(() => {}); C.repaint(); const at = $(`[data-block="${CSS.escape(blocks[0].id)}"]`); if (kept.length && at) at.scrollIntoView({ block: 'start' });
    C.H.toast(`${t.name} is ready: ${tasks.length} tasks until ${C.dayLabel(day)}.`);
  }

  function click(el, page) {
    switch (el.dataset.pj) {
      case 'plan-task': openOne(page, el.dataset.id, el); return true;
      case 'plan-all': if (S) close(true); else open(page, null, el); return true;
      case 'plan-length': if (S) { S.minutes = Number(el.dataset.minutes); paintPlan(); } return true;
      case 'plan-slot': if (S) { const x = { id: S.task.id, title: S.task.title, start: Number(el.dataset.start), end: Number(el.dataset.end) }; close(true); put(page, [x]); } return true;
      case 'plan-go': if (S) { const list = plan().filter(x => !S.off.has(x.id)); close(true); put(page, list); } return true;
      case 'start-pick': openTemplate(page, el.dataset.id); return true;
      case 'start-back': page.start = null; paintStart(page); { const first = $('.pj-start-card'); if (first) first.focus(); } return true;
      case 'start-use': useTemplate(page, el); return true;
      default: return false;
    }
  }
  /* The first emoji on the screen makes the system load its emoji font, which takes longer than all the rest of a page. That is done
     while the app has nothing to do, and not in the click that opens a project. */
  function warmEmoji() {
    const box = document.createElement('div'); box.className = 'pj-start-card pj-warm'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `<span>${[...L.TEMPLATES.map(t => t.icon), ...M.CALLOUT_ICONS].join('')}</span>`; document.body.append(box); void box.offsetWidth; box.remove();
  }

  function init(tools) {
    C = tools; requestIdleCallback(warmEmoji, { timeout: 5000 });
    document.addEventListener('pointerdown', event => { if (S && event.target.closest && !event.target.closest('#pj-plan')) close(); }, true);
    document.addEventListener('change', event => { const page = C.page(); if (page && page.start && event.target.matches && event.target.matches('[data-start-day]') && event.target.value) { page.start.day = event.target.value < C.today() ? C.today() : event.target.value; paintStart(page); $('[data-start-day]').focus(); } });
  }
  window.PerflwProjectPlanner = { init, click, close, openOne, openTemplate, startHtml, paintStart, sync };
})();
