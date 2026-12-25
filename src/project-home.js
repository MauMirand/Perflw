'use strict';
/* The Projects page: every project as a card with its progress and its next task, a card to start from a template, and three displays
   under them: what is due next (can be ticked and added to), how far each project is, and the next two weeks.
   The numbers come from project-home-model.js; projects.js hands over its tools in init() and handles opening and deleting. */
(function () {
  const M = window.PerflwProjectModel; const L = window.PerflwProjectPlan; const HM = window.PerflwProjectHomeModel;
  if (!M || !L || !HM) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STATUS = { planned: 'Planned', active: 'Active', 'on-hold': 'On hold', completed: 'Completed' };
  const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; const LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let C = null; let addTo = null; // the project the next quick task goes to
  const dateOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
  const dot = id => `<span class="dot" data-tone="${C.H.toneOf(id)}" aria-hidden="true"></span>`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  /* Three parts of one line: done, being worked on, still to do. The words beside it say the same. */
  const bar = s => `<span class="po-bar" aria-hidden="true">${s.done ? `<i class="done" data-pj-w="${s.done / s.total * 100}"></i>` : ''}${s.doing ? `<i class="doing" data-pj-w="${s.doing / s.total * 100}"></i>` : ''}</span>`;
  /* The strip on top of a card is the cover of its page: the uploaded image, the chosen gradient or the built-in one. */
  function look(p) { const cover = C.coverOf({ id: p.id, cover: p.cover, coverImage: p.cover_image }); return cover ? (cover.kind === 'image' ? ' has-img' : ` has-g g-${cover.name}`) : ''; }
  function meta(p) {
    const status = STATUS[p.status] || STATUS.active; const day = p.target_date ? M.localDay(p.target_date) : null;
    return day ? `${status}, due ${C.dayLabel(day)}` : `${status}, edited ${C.H.stamp(p.updated_at || p.created_at).replace(/^(Today|Yesterday)/, word => word.toLowerCase())}`;
  }
  function cardHtml(p, stand) {
    const s = stand.get(p.id); const next = p.status === 'completed' ? null : L.nextTask(C.linked().tasks.filter(t => t.project_id === p.id), C.today());
    const line = next ? `<span class="po-next"><b>Next</b><span>${esc(next.title)}</span></span>` : s ? '<span class="po-next all">All tasks are done</span>' : `<span class="po-next none">${p.status === 'completed' ? 'Finished' : 'No tasks yet'}</span>`;
    return `<div class="proj-card" data-id="${esc(p.id)}">
        <button class="proj-tile" type="button" data-pj="open" data-id="${esc(p.id)}" aria-label="Open ${esc(p.name)}">
          <span class="proj-art${look(p)}" data-pj-tile="${esc(p.id)}">${p.icon ? `<span class="pj-tab-emoji" aria-hidden="true">${esc(p.icon)}</span>` : ''}</span>
          <span class="po-body"><span class="proj-name" title="${esc(p.name)}">${esc(p.name)}</span>
          <span class="proj-meta">${esc(meta(p))}</span>
          <span class="po-foot">${line}${s ? `<span class="po-count">${bar(s)}${s.done} of ${s.total}</span>` : ''}</span></span>
        </button>
        <button class="icon-btn proj-x" type="button" data-pj="delete-project" data-id="${esc(p.id)}" aria-label="Delete project ${esc(p.name)}">${C.H.icon('x')}</button>
      </div>`;
  }
  const startHtml = none => `<section class="po-start${none ? ' proj-none' : ''}" aria-label="Start from a template"><h2>${none ? 'No projects yet' : 'Start something new'}</h2><p>${none ? 'A project page holds your notes, tasks and dates in one place. Start with one of these, or with an empty page.' : 'The page gets its sections, and the tasks get their dates.'}</p>
      <div class="po-kinds">${L.TEMPLATES.map(t => `<button class="po-kind" type="button" data-pj="new-from" data-id="${t.id}" title="${esc(t.about)}"><span aria-hidden="true">${t.icon}</span>${esc(t.name)}</button>`).join('')}</div></section>`;

  function dueHtml() {
    const list = C.projects(); const { tasks, milestones } = C.linked(); const today = C.today(); const due = HM.dueNext({ projects: list, tasks, milestones, today });
    const open = list.filter(p => p.status !== 'completed'); if (!open.some(p => p.id === addTo)) addTo = open.length ? open[0].id : null;
    const row = r => `<li class="po-due${r.late ? ' late' : ''}" data-flip="due:${esc(r.id)}"><input type="checkbox" class="check" data-po-done="${r.kind}" data-id="${esc(r.id)}" aria-label="Mark “${esc(r.title)}” done">
        <button class="po-due-name" type="button" data-pj="open" data-id="${esc(r.projectId)}" title="Open ${esc(r.project)}"><strong>${esc(r.title)}</strong><small>${dot(r.projectId)}${esc(r.project)}</small></button>
        ${r.day ? `<button class="po-when" type="button" data-pj="open-cal" data-day="${r.day}" data-ref="${esc(r.id)}" title="Open ${esc(C.dayLabel(r.day))}">${esc(L.away(r.day, today))}</button>` : '<span class="po-when none">No date</span>'}</li>`;
    return `<section class="po-panel po-dues" aria-label="Due next"><header><h2>Due next</h2>${due.total > due.rows.length ? `<span>${due.rows.length} of ${due.total}</span>` : ''}</header>
      ${due.rows.length ? `<ul>${due.rows.map(row).join('')}</ul>` : `<p class="po-none">${tasks.some(t => t.project_id) ? 'Everything is done. Add the next task when you know it.' : 'The next tasks of your projects wait here. Add the first one.'}</p>`}
      ${addTo ? `<form class="po-add" data-po-form="task">${C.H.icon('plus')}<input name="title" maxlength="180" placeholder="Add a task" aria-label="New task" autocomplete="off">${open.length > 1 ? `<select name="project" aria-label="Project">${open.map(p => `<option value="${esc(p.id)}"${p.id === addTo ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}<input type="date" name="day" aria-label="Due date (optional)"></form>` : ''}</section>`;
  }
  function standHtml(stand) {
    const rows = C.projects().filter(p => stand.has(p.id)).slice(0, 5);
    const row = p => { const s = stand.get(p.id); const rest = [s.doing && `${s.doing} doing`, s.todo && `${s.todo} to do`].filter(Boolean).join(', ') || 'All done';
      return `<li><button class="po-stand" type="button" data-pj="open-board" data-id="${esc(p.id)}" title="Open the board"><span class="po-stand-name">${dot(p.id)}<strong>${esc(p.name)}</strong><small>${s.done} of ${s.total}</small></span>${bar(s)}<small>${rest}</small></button></li>`; };
    return `<section class="po-panel po-stands" aria-label="Where things stand"><header><h2>Where things stand</h2></header>
      ${rows.length ? `<ul>${rows.map(row).join('')}</ul>` : '<p class="po-none">A project with tasks shows here how much is done, being worked on and left.</p>'}</section>`;
  }
  function weeksHtml() {
    const days = HM.fortnight(C.entries(), C.today()); const total = days.reduce((n, d) => n + d.count, 0);
    const cell = (d, i) => { const at = dateOf(d.day); const says = `${LONG[at.getDay()]}, ${C.dayLabel(d.day)}${d.count ? `, ${d.titles.join(', ')}` : ', nothing planned'}`;
      return `<button class="po-day${i === 0 ? ' today' : ''}${d.count ? ' has' : ''}${d.deadline ? ' end' : ''}" type="button" data-pj="open-cal" data-day="${d.day}" aria-label="${esc(says)}" title="${esc(d.titles.slice(0, 6).join('\n') || 'Nothing planned')}"><small>${WEEK[at.getDay()]}</small><strong>${at.getDate()}</strong><span>${d.projects.map(dot).join('')}</span></button>`; };
    return `<section class="po-panel po-weeks" aria-label="Next two weeks"><header><h2>Next two weeks</h2><span>${total ? plural(total, 'thing') + ' planned' : 'Nothing planned yet'}</span></header><div class="po-days">${days.map(cell).join('')}</div></section>`;
  }
  const displays = stand => `${weeksHtml()}${dueHtml()}${standHtml(stand)}`;
  function html() {
    const list = C.projects(); const stand = HM.standing(C.linked().tasks);
    // With one or two projects the card to start something new stands beside them, with more it is a line of its own at the end.
    const few = list.length < 3;
    return `<div class="proj-grid n-${few ? list.length : 'many'}">${list.map(p => cardHtml(p, stand)).join('')}${few ? startHtml(!list.length) : ''}</div>${list.length ? `<div class="po-row">${displays(stand)}</div>` : ''}${few ? '' : startHtml(false)}`;
  }

  // ───────── changes without leaving the page
  async function repaint(focus) {
    await C.reload(); const root = $('.proj-wrap'); if (!root || !$('.po-row', root)) return; const MO = window.PerflwMotion; const spots = MO.take($('.po-dues')); const held = focus && $('.po-add select') ? $('.po-add select').value : null; if (held) addTo = held;
    root.innerHTML = html(); C.fit(root); MO.settle($('.po-dues'), spots); if (focus) { const el = $(focus); if (el) el.focus({ preventScroll: true }); }
  }
  async function onChange(event) {
    const t = event.target; if (!t.matches) return;
    if (t.matches('.po-add select')) { addTo = t.value; return; }
    if (!t.matches('[data-po-done]')) return; const kind = t.dataset.poDone; const id = t.dataset.id; const name = $('strong', t.closest('.po-due')).textContent; t.closest('.po-due').classList.add('gone'); t.disabled = true;
    try { await C.H.api(() => C.api.setCompleted(kind, id, true)); } catch { t.checked = false; t.disabled = false; t.closest('.po-due').classList.remove('gone'); return; }
    setTimeout(() => repaint('.po-add [name="title"]'), 260);
    C.H.toast(`“${name}” is done.`, { action: { label: 'Undo', run: async () => { await C.H.api(() => C.api.setCompleted(kind, id, false)); await repaint(); } } });
  }
  async function onSubmit(event) {
    const form = event.target.closest && event.target.closest('[data-po-form="task"]'); if (!form) return; event.preventDefault();
    const title = form.elements.title.value.trim(); if (!title) { form.elements.title.focus(); return; } const day = form.elements.day.value; const id = form.elements.project ? form.elements.project.value : addTo;
    try { await C.H.api(() => C.api.createTask(title, day ? M.toStamp(day) : null, id)); } catch { return; }
    addTo = id; await repaint('.po-add [name="title"]');
  }
  function init(tools) { C = tools; document.addEventListener('change', onChange); document.addEventListener('submit', onSubmit); }
  window.PerflwProjectHome = { init, html };
})();
