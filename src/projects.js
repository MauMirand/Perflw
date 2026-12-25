'use strict';
/* Projects — the upper tab strip over open project pages, and the block editor inside each page.
   Rules (blocks, edit operations, undo, tab state, dated entries) live in project-model.js; this file is the DOM side.
   Its helpers: project-format.js (formatting, links, copy and paste, several blocks at once), project-views.js (the facts under the
   title, the board and the timeline) and project-planner.js (free time on Today, pages to start from).
   Storage goes through window.workspaceData (preload → main → workspace.js), scoped to the signed-in account.
   Linked records also show on Today; helpers.openDay(day, recordId) opens that day there. */
(function () {
  const M = window.PerflwProjectModel; const RT = window.PerflwRichText; const L = window.PerflwProjectPlan;
  const F = window.PerflwProjectFormat; const V = window.PerflwProjectViews; const PL = window.PerflwProjectPlanner;
  const api = window.workspaceData;
  if (!M || !RT || !L || !F || !V || !PL || !api) return;
  let H = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const STATUSES = [['planned', 'Planned'], ['active', 'Active'], ['on-hold', 'On hold'], ['completed', 'Completed']];
  const LINKED = ['schedule', 'tasks', 'milestones', 'related'];
  const SAVE_DELAY = 900;
  const GRADIENTS = [['aurora', 'Aurora'], ['dusk', 'Dusk'], ['tide', 'Tide'], ['ember', 'Ember'], ['slate', 'Slate']];
  const EMOJI = ['😀', '😎', '🚀', '💡', '📌', '📚', '🎯', '🛠️', '🧠', '🌱', '🔥', '⭐', '🎨', '🏠', '💼', '🧪', '📈', '✈️', '🎵', '🍀', '🌍', '🧩', '📝', '✅', '🗓️', '💬', '🔒', '❤️', '🏃', '☕'];
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ICONS = {
    grip: '<g fill="currentColor" stroke="none"><circle cx="7.5" cy="5" r="1.2"/><circle cx="12.5" cy="5" r="1.2"/><circle cx="7.5" cy="10" r="1.2"/><circle cx="12.5" cy="10" r="1.2"/><circle cx="7.5" cy="15" r="1.2"/><circle cx="12.5" cy="15" r="1.2"/></g>',
    link: '<path d="M8.5 11.5a3 3 0 0 0 4.2 0l3-3a3 3 0 0 0-4.2-4.2l-1 1"/><path d="M11.5 8.5a3 3 0 0 0-4.2 0l-3 3a3 3 0 0 0 4.2 4.2l1-1"/>',
    image: '<rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="m4 15 4-4 3 3 2-2 3 3"/>',
    flag: '<path d="M5 17V3.5M5 4h9l-1.8 3L14 10H5"/>',
    twist: '<polyline points="8,5 13,10 8,15"/>',
    smile: '<circle cx="10" cy="10" r="7"/><path d="M7 11.8c.8 1.1 1.8 1.7 3 1.7s2.2-.6 3-1.7"/><circle cx="7.6" cy="8.4" r=".6" fill="currentColor"/><circle cx="12.4" cy="8.4" r=".6" fill="currentColor"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="10" r="1.4"/><circle cx="10" cy="10" r="1.4"/><circle cx="15" cy="10" r="1.4"/></g>',
    note: '<path d="M5 3.5h7l3 3V16a.5.5 0 0 1-.5.5h-9.5A.5.5 0 0 1 4.5 16V4a.5.5 0 0 1 .5-.5z"/><path d="M7.5 9.5h5M7.5 12.5h3.5"/>',
    folderplus: '<path d="M2.5 6a1.5 1.5 0 0 1 1.5-1.5h3.2l1.6 1.8H16a1.5 1.5 0 0 1 1.5 1.5v6.7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M10 9.2v4M8 11.2h4"/>'
  };
  const ic = name => (ICONS[name] ? `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>` : H.icon(name));
  const today = () => M.localDay(new Date());
  function dayLabel(day) {
    const [y, m, d] = String(day).split('-').map(Number); // the year only where it is needed: next January is clear in December
    return `${MON[m - 1]} ${d}${y !== new Date().getFullYear() && Math.abs(L.daysBetween(today(), day)) > 180 ? `, ${y}` : ''}`;
  }

  // ───────────────────────── state
  const P = { user: null, status: 'idle', error: '', list: [], tabs: M.emptyTabs(), pages: new Map(), linked: { tasks: [], events: [], milestones: [] }, entries: [], byDay: new Map(), menu: null, drag: null, pendingFocus: null, pop: false, repo: null };
  const tabsKey = () => `perflw-project-tabs:${P.user}`;
  function readTabs() { try { return M.cleanTabs(JSON.parse(localStorage.getItem(tabsKey()) || 'null')); } catch { return M.emptyTabs(); } }
  function setTabs(next) { P.tabs = next; try { localStorage.setItem(tabsKey(), JSON.stringify(next)); } catch { /* tabs simply start closed next time */ } }
  const projectOf = id => P.list.find(p => p.id === id) || null;
  const activePage = () => (P.tabs.active ? P.pages.get(P.tabs.active) || null : null);
  const inView = () => H.view() === 'whim' && !!$('.pj-root');
  function nameOf(id) {
    const page = P.pages.get(id);
    if (page && page.status === 'ready') return page.name.trim() || 'Untitled';
    const project = projectOf(id);
    return project ? project.name : 'Project';
  }
  function rebuildEntries() {
    P.entries = M.calendarEntries({ projects: P.list, ...P.linked });
    P.byDay = new Map();
    for (const entry of P.entries) { if (!P.byDay.has(entry.day)) P.byDay.set(entry.day, []); P.byDay.get(entry.day).push(entry); }
  }
  function resetState() {
    for (const page of P.pages.values()) clearTimeout(page.timer);
    Object.assign(P, { status: 'idle', error: '', list: [], tabs: M.emptyTabs(), pages: new Map(), linked: { tasks: [], events: [], milestones: [] }, entries: [], byDay: new Map(), menu: null, drag: null, pendingFocus: null, pop: false, repo: null });
    const menu = $('#pj-menu'); if (menu) menu.hidden = true;
    const pop = $('#pj-pop'); if (pop) pop.hidden = true;
  }
  async function load(userId) {
    if (P.user !== userId) { resetState(); P.user = userId; P.tabs = readTabs(); }
    P.status = 'loading';
    try {
      const [list, tasks, events, milestones] = await Promise.all([api.projects(false), api.tasks(), api.events(), api.milestones()]);
      P.list = list; P.linked = { tasks, events, milestones }; P.status = 'ready'; P.error = '';
      setTabs(M.pruneTabs(P.tabs, list.map(p => p.id)));
    } catch (error) { P.status = 'error'; P.error = error.message || 'Projects could not be loaded.'; }
    rebuildEntries();
  }
  async function reloadLists() {
    try {
      const [list, tasks, events, milestones] = await Promise.all([api.projects(false), api.tasks(), api.events(), api.milestones()]);
      P.list = list; P.linked = { tasks, events, milestones };
      rebuildEntries();
    } catch { /* the lists keep their last known state */ }
  }

  // ───────────────────────── page state, history and saving
  function snapshot(page) { return JSON.stringify({ name: page.name, description: page.description, pstatus: page.pstatus, targetDate: page.targetDate, blocks: page.blocks }); }
  function ensurePage(id) {
    let page = P.pages.get(id);
    if (page) return page;
    page = { id, status: 'loading', error: '', view: V.viewOf(id), name: '', description: '', pstatus: 'active', targetDate: '', cover: null, coverPos: 50, coverImage: null, icon: '', blocks: [], tasks: [], milestones: [], events: [], images: {},
      dirty: false, rev: 0, pending: null, saveError: '', timer: null, history: M.createHistory(), snap: '', burst: null };
    P.pages.set(id, page);
    loadPage(page);
    return page;
  }
  async function loadPage(page) {
    try {
      const data = await api.projectPage(page.id);
      page.name = data.project.name; page.description = data.project.description || '';
      page.pstatus = STATUSES.some(([key]) => key === data.project.status) ? data.project.status : 'active';
      page.targetDate = data.project.target_date ? M.localDay(data.project.target_date) || '' : '';
      page.cover = data.project.cover || null; page.icon = data.project.icon || '';
      page.coverPos = Number.isFinite(data.project.cover_pos) ? data.project.cover_pos : 50;
      page.coverImage = data.project.cover_image || null;
      for (const block of data.blocks) if (block.image && block.data && block.data.imageName) page.images[block.data.imageName] = block.image;
      page.blocks = M.cleanBlocks(data.blocks);
      page.tasks = data.tasks; page.milestones = data.milestones; page.events = data.events;
      page.snap = snapshot(page); page.status = 'ready';
    } catch (error) { page.status = 'error'; page.error = error.message || 'This project could not be opened.'; }
    if (P.pages.get(page.id) === page && P.tabs.active === page.id && inView()) opening(paint);
  }
  /* Every edit goes through here. `key` groups a run of typing into one undo step; null marks a structural change. */
  function change(page, key, apply) {
    const at = Date.now();
    const sameBurst = key && page.burst && page.burst.key === key && at - page.burst.at < 1200;
    if (!sameBurst) page.history.record(page.snap);
    apply();
    page.snap = snapshot(page);
    page.burst = key ? { key, at } : null;
    touch(page);
  }
  function touch(page) {
    page.dirty = true; page.rev++; page.saveError = '';
    clearTimeout(page.timer);
    page.timer = setTimeout(() => save(page), SAVE_DELAY);
    paintSave(page);
  }
  function save(page) {
    clearTimeout(page.timer); page.timer = null;
    if (!page.pending) page.pending = runSave(page).finally(() => { page.pending = null; paintSave(page); });
    return page.pending;
  }
  async function runSave(page) {
    while (page.status === 'ready' && page.dirty) {
      const rev = page.rev;
      const project = { name: page.name.trim().slice(0, M.LIMITS.name) || 'Untitled', description: page.description.slice(0, M.LIMITS.description), status: page.pstatus, targetDate: page.targetDate ? M.toStamp(page.targetDate) : null, cover: page.cover, coverPos: page.coverPos, icon: page.icon };
      paintSave(page, true);
      try {
        const result = await api.saveProjectPage(page.id, { project, blocks: page.blocks.map(b => ({ id: b.id, type: b.type, text: b.text, data: b.data })) });
        page.saveError = '';
        if (page.rev === rev) page.dirty = false;
        const entry = projectOf(page.id);
        if (entry) { Object.assign(entry, { name: project.name, description: project.description, status: project.status, target_date: project.targetDate, icon: page.icon, cover: page.cover, cover_pos: page.coverPos, cover_image: page.coverImage, updated_at: result.updatedAt }); rebuildEntries(); }
        // The deadline feeds Today and "Next up"; forms inside other linked blocks are left untouched.
        if (page.metaChanged) { page.metaChanged = false; paintLinked(page, ['related']); }
      } catch (error) { page.saveError = error.message || 'The page could not be saved.'; break; }
    }
    return !page.dirty;
  }
  /* True when nothing unsaved is left: either the save went through or the user chose to discard. */
  async function settle(page) {
    if (!page || page.status !== 'ready') return true;
    if (page.dirty || page.pending) await save(page);
    if (!page.dirty) return true;
    return H.confirmDialog({ title: 'Discard unsaved changes?', text: `“${nameOf(page.id)}” has edits that could not be saved${page.saveError ? ` (${page.saveError})` : ''}. Closing it now discards them.`, ok: 'Discard' });
  }
  async function settleAll() {
    for (const page of [...P.pages.values()]) if (!(await settle(page))) return false;
    return true;
  }
  function flush() { closeMenu(); for (const page of P.pages.values()) if (page.dirty && !page.pending) save(page); }
  function restore(page, snap) {
    const state = JSON.parse(snap);
    Object.assign(page, { name: state.name, description: state.description, pstatus: state.pstatus, targetDate: state.targetDate, blocks: M.cleanBlocks(state.blocks), snap, burst: null });
    touch(page);
    const focus = captureFocus();
    paint();
    restoreFocus(focus);
  }
  function undo(page) { const snap = page.history.undo(page.snap); if (snap) restore(page, snap); }
  function redo(page) { const snap = page.history.redo(page.snap); if (snap) restore(page, snap); }

  // ───────────────────────── tabs
  /* From one tab to another: projects lie side by side in the order of their tabs, and a project is a level below the overview.
     Its name travels from the card, or from the row that was clicked elsewhere in the app, to the top of its page. */
  const tabOrder = id => (id ? P.tabs.open.indexOf(id) + 1 : 0);
  const cardName = id => `.proj-card[data-id="${CSS.escape(id)}"] .proj-name`;
  const cardArt = id => `.proj-card[data-id="${CSS.escape(id)}"] .proj-art`;
  const TITLE = '.pj-title';
  function show(from = null) {
    const old = P.shown; const id = P.tabs.active;
    if (H.view() !== 'whim') {
      const lead = id && from ? { from: from.querySelector('strong, .nav-clip') || from, to: TITLE } : null;
      H.go('whim', id ? { how: { kind: 'in', at: from, lead } } : {}); return;
    }
    if (!inView()) { H.rerender(); return; }
    if (old === undefined || old === id) { paint(); return; }
    const how = old && id ? { kind: tabOrder(id) >= tabOrder(old) ? 'next' : 'prev' }
      : id ? { kind: 'in', at: `.proj-card[data-id="${CSS.escape(id)}"]`, lead: { from: cardName(id), to: TITLE }, box: { from: cardArt(id), to: '.pj-cover' } }
        : { kind: 'out', at: `.proj-card[data-id="${CSS.escape(old)}"]`, lead: { from: TITLE, to: cardName(old) }, box: { from: '.pj-cover', to: cardArt(old) } };
    window.PerflwMotion.change(() => { opening(paint); const panel = $('#main-panel'); if (panel) panel.scrollTop = 0; }, { ...how, parts: { page: '.pj-body' } });
  }
  function open(id, { focusTitle = false, from = null } = {}) {
    if (!projectOf(id)) { H.toast('That project is no longer available.', { error: true }); return; }
    flush();
    setTabs(M.openTab(P.tabs, id));
    P.pendingFocus = focusTitle ? 'title' : null;
    show(from);
  }
  function activate(id) {
    flush();
    if (P.tabs.active !== id) setTabs(M.activateTab(P.tabs, id));
    show();
  }
  async function closeTab(id) {
    if (!(await settle(P.pages.get(id)))) return;
    const page = P.pages.get(id);
    if (page) { clearTimeout(page.timer); P.pages.delete(id); }
    setTabs(M.closeTab(P.tabs, id));
    if (inView()) { paint(); const tab = $('.pj-tabs [aria-selected="true"]'); if (tab) tab.focus(); }
  }
  async function createProject(name, focusTitle) {
    try {
      const id = await H.api(() => api.createProject(name, {}));
      await reloadLists();
      open(id, { focusTitle });
    } catch { /* toast shown */ }
  }
  async function deleteProject(id) {
    const name = nameOf(id);
    if (!(await H.confirmDialog({ title: 'Delete this project?', text: `“${name}” and its page will be permanently deleted. Linked tasks, milestones and schedules are kept without a project.` }))) return;
    try {
      const page = P.pages.get(id);
      if (page) { clearTimeout(page.timer); page.dirty = false; P.pages.delete(id); }
      await H.api(() => api.deleteProject(id));
      setTabs(M.pruneTabs(M.closeTab(P.tabs, id), P.list.filter(p => p.id !== id).map(p => p.id)));
      await reloadLists();
      if (inView()) paint();
      H.toast('Project deleted.');
    } catch { /* toast shown */ }
  }

  // ───────────────────────── rendering
  function tabIcon(id) {
    const page = P.pages.get(id);
    const icon = page && page.status === 'ready' ? page.icon : (projectOf(id) || {}).icon;
    return icon ? `<span class="pj-tab-emoji" aria-hidden="true">${esc(icon)}</span>` : H.icon('page');
  }
  function tabsHtml() {
    const tab = id => {
      const name = nameOf(id); const active = P.tabs.active === id; const page = P.pages.get(id);
      return `<div class="proj-tab pj-tab${active ? ' active' : ''}${page && page.dirty ? ' dirty' : ''}" data-tab="${esc(id)}">
        <button class="pj-tab-main" type="button" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-pj="tab" data-id="${esc(id)}" title="${esc(name)}">${tabIcon(id)}<span class="proj-tab-label">${esc(name)}</span><span class="pj-tab-dot" aria-hidden="true"></span></button>
        <button class="pj-tab-x" type="button" data-pj="tab-close" data-id="${esc(id)}" aria-label="Close ${esc(name)}">${H.icon('x')}</button>
      </div>`;
    };
    const home = P.tabs.active === null;
    return `<div class="proj-tabs pj-tabs" role="tablist" aria-label="Open projects">
      <button class="proj-tab pj-tab-home${home ? ' active' : ''}" type="button" role="tab" aria-selected="${home}" tabindex="${home ? 0 : -1}" data-pj="tab-home">${H.icon('folder')}<span>Projects</span></button>
      ${P.tabs.open.map(tab).join('')}
    </div>`;
  }
  function entryRow(entry, withProject) {
    const kind = { schedule: 'Schedule', task: 'Task', milestone: 'Milestone', deadline: 'Deadline' }[entry.kind];
    return `<div class="up-row pj-up${entry.done ? ' done' : ''}">
      <button class="pj-date" type="button" data-pj="open-cal" data-day="${entry.day}" data-ref="${esc(entry.id)}" title="Open this day">${H.icon('calendar')}${esc(dayLabel(entry.day))}${entry.time ? `, ${esc(H.fmtTime(entry.time))}` : ''}</button>
      <span class="up-text">${esc(entry.title)}</span>
      <span class="pj-kind">${kind}</span>
      ${withProject ? `<button class="link-btn pj-up-project" type="button" data-pj="open" data-id="${esc(entry.projectId)}">${esc(entry.project)}</button>` : ''}
    </div>`;
  }
  /* The strip on top of a project's card is the cover of its page: the uploaded image, the chosen gradient or the built-in one. */
  function tileLook(p) {
    const cover = coverOf({ id: p.id, cover: p.cover, coverImage: p.cover_image });
    return cover ? (cover.kind === 'image' ? ' has-img' : ` has-g g-${cover.name}`) : '';
  }
  function tileMeta(p) {
    const status = (STATUSES.find(([key]) => key === p.status) || STATUSES[1])[1];
    return p.target_date ? `${status}, due ${dayLabel(p.target_date)}` : `${status}, edited ${H.stamp(p.updated_at || p.created_at).replace(/^(Today|Yesterday)/, word => word.toLowerCase())}`;
  }
  function overviewHtml() {
    let body;
    if (P.status === 'loading' || P.status === 'idle') body = '<div class="pj-state" role="status"><span class="spinner" aria-hidden="true"></span><p>Loading projects…</p></div>';
    else if (P.status === 'error') body = `<div class="pj-state error" role="alert"><p>${esc(P.error)}</p><button class="btn btn-sm btn-ghost" type="button" data-pj="reload">Try again</button></div>`;
    else if (!P.list.length) body = `<div class="proj-none">${H.icon('folder')}<p>No projects yet</p><small>A project page holds your notes, tasks, milestones and dates in one place.</small></div>`;
    else body = `<div class="proj-grid">${P.list.map(p => `<div class="proj-card" data-id="${esc(p.id)}">
        <button class="proj-tile" type="button" data-pj="open" data-id="${esc(p.id)}" aria-label="Open ${esc(p.name)}">
          <span class="proj-art${tileLook(p)}" data-pj-tile="${esc(p.id)}">${p.icon ? `<span class="pj-tab-emoji" aria-hidden="true">${esc(p.icon)}</span>` : ''}</span>
          <span class="proj-name" title="${esc(p.name)}">${esc(p.name)}</span>
          <span class="proj-meta">${esc(tileMeta(p))}</span>
        </button>
        <button class="icon-btn proj-x" type="button" data-pj="delete-project" data-id="${esc(p.id)}" aria-label="Delete project ${esc(p.name)}">${H.icon('x')}</button>
      </div>`).join('')}</div>`;
    const recent = P.tabs.recent.map(projectOf).filter(Boolean).slice(0, 4);
    // With only a few projects the cards above already show them all.
    const recentHtml = recent.length && P.list.length > 6 ? `<section class="proj-section" aria-label="Recently opened"><h2 class="proj-h">Recently opened</h2><div class="recent-grid">${recent.map(p => `<button class="recent-card" type="button" data-pj="open" data-id="${esc(p.id)}"><span class="recent-ic">${H.icon('folder')}</span><span class="recent-text"><strong>${esc(p.name)}</strong><small>${P.tabs.open.includes(p.id) ? 'Open in a tab' : `Edited ${esc(H.stamp(p.updated_at || p.created_at))}`}</small></span></button>`).join('')}</div></section>` : '';
    const start = today();
    const upcoming = P.entries.filter(e => e.day >= start && !e.done).slice(0, 6);
    const upcomingHtml = upcoming.length ? `<section class="proj-section up-card" aria-label="Upcoming"><h2 class="proj-h">Upcoming</h2>${upcoming.map(e => entryRow(e, true)).join('')}</section>` : '';
    return `${H.pageHead('Projects', 'Keep every idea and project in one place.', `<button class="btn proj-new" type="button" data-pj="new-project">${H.icon('plus')}<span>New project</span></button>`)}
      <div class="list-wrap proj-wrap">
        ${body}${recentHtml}${upcomingHtml}
      </div>`;
  }
  // The HTML parser drops one newline right after <textarea>, so every value is written with a leading one.
  const area = (attrs, value) => `<textarea rows="1" ${attrs}>\n${esc(value)}</textarea>`;
  /* A line of text with its formatting (rich-text.js). It grows by itself, so opening a page never measures it. */
  const textLine = (block, placeholder, extra = '', attrs = '', rich = M.richOf(block)) => `<pj-line class="pj-text${extra ? ` ${extra}` : ''}" contenteditable="plaintext-only" role="textbox" aria-multiline="true" data-pj-text ${attrs} data-ph="${esc(placeholder)}" aria-label="${esc((M.TYPE[block.type] || {}).label || 'Block')}">${RT.inner(rich.text, rich.marks)}</pj-line>`;
  function linkedHtml(page, block) {
    const row = (kind, record, day, time, done) => `<div class="pj-lrow${done ? ' done' : ''}" data-ref="${esc(record.id)}">
      ${kind === 'schedule' ? `<span class="pj-lrow-ic">${H.icon('calendar')}</span>` : `<input type="checkbox" class="check" data-pj-done="${kind}" data-id="${esc(record.id)}" aria-label="Mark “${esc(record.title)}” done" ${done ? 'checked' : ''}>`}
      <span class="pj-lrow-text">${esc(record.title)}</span>
      ${day ? `<button class="pj-date" type="button" data-pj="open-cal" data-day="${day}" data-ref="${esc(record.id)}" title="Open this day">${H.icon('calendar')}${esc(dayLabel(day))}${time ? `, ${esc(H.fmtTime(time))}` : ''}</button>` : ''}
      <button class="icon-btn sm" type="button" data-pj="del-linked" data-kind="${kind}" data-id="${esc(record.id)}" aria-label="Delete “${esc(record.title)}”">${H.icon('x')}</button>
    </div>`;
    const card = (label, iconHtml, meta, rows, empty, form) => `<section class="pj-card pj-linked" aria-label="${label}">
      <header class="pj-linked-head"><span class="pj-linked-title">${iconHtml}${label}</span><span class="pj-linked-meta">${esc(meta)}</span></header>
      ${rows || `<p class="empty">${empty}</p>`}
      ${form}
    </section>`;
    if (block.type === 'tasks') {
      const done = page.tasks.filter(t => t.completed_at).length;
      return card('Tasks', H.icon('routine'), page.tasks.length ? `${done} of ${page.tasks.length} done` : '',
        page.tasks.map(t => row('task', t, t.due_at ? M.localDay(t.due_at) : null, null, !!t.completed_at)).join(''), 'No tasks linked to this project yet.',
        `<form class="pj-linked-form" data-pjform="task"><input class="field" name="title" maxlength="180" placeholder="Add a task…" aria-label="New task" autocomplete="off"><input class="field field-date" type="date" name="day" aria-label="Due date (optional)"><button class="btn btn-sm" type="submit">Add</button></form>`);
    }
    if (block.type === 'milestones') {
      const done = page.milestones.filter(m => m.completed_at).length;
      return card('Milestones', ic('flag'), page.milestones.length ? `${done} of ${page.milestones.length} reached` : '',
        page.milestones.map(m => row('milestone', m, M.localDay(m.due_at), null, !!m.completed_at)).join(''), 'No milestones yet.',
        `<form class="pj-linked-form" data-pjform="milestone"><input class="field" name="title" maxlength="180" placeholder="Add a milestone…" aria-label="New milestone" autocomplete="off"><input class="field field-date" type="date" name="day" aria-label="Milestone date" required><button class="btn btn-sm" type="submit">Add</button></form>`);
    }
    if (block.type === 'schedule') {
      return card('Schedule', H.icon('calendar'), page.events.length ? `${page.events.length} on the calendar` : '',
        page.events.map(e => row('schedule', e, M.localDay(e.starts_at), M.localTime(e.starts_at), false)).join(''), 'Nothing scheduled for this project yet.',
        `<form class="pj-linked-form" data-pjform="schedule"><input class="field" name="title" maxlength="180" placeholder="Add a schedule…" aria-label="New schedule" autocomplete="off"><input class="field field-date" type="date" name="day" aria-label="Date" required><input class="field field-time" type="time" name="time" value="09:00" aria-label="Start time" required><button class="btn btn-sm" type="submit">Add</button></form>`);
    }
    const tasksDone = page.tasks.filter(t => t.completed_at).length;
    const milestonesDone = page.milestones.filter(m => m.completed_at).length;
    const start = today();
    const next = P.entries.find(e => e.projectId === page.id && e.day >= start && !e.done);
    const total = page.tasks.length + page.milestones.length;
    const pct = total ? Math.round((tasksDone + milestonesDone) / total * 100) : 0;
    const stat = (label, value) => `<div class="pj-stat"><span>${label}</span>${value}</div>`;
    return `<section class="pj-card pj-related" aria-label="Project data">
      ${stat('Status', `<strong>${esc((STATUSES.find(([key]) => key === page.pstatus) || STATUSES[1])[1])}</strong>`)}
      ${stat('Deadline', page.targetDate ? `<button class="pj-date" type="button" data-pj="open-cal" data-day="${page.targetDate}" data-ref="deadline:${esc(page.id)}" title="Open this day">${H.icon('calendar')}${esc(dayLabel(page.targetDate))}</button>` : '<strong class="muted">Not set</strong>')}
      ${stat('Tasks', `<strong>${tasksDone}/${page.tasks.length}</strong>`)}
      ${stat('Milestones', `<strong>${milestonesDone}/${page.milestones.length}</strong>`)}
      ${stat('Next up', next ? `<button class="pj-date" type="button" data-pj="open-cal" data-day="${next.day}" data-ref="${esc(next.id)}" title="Open this day">${H.icon('calendar')}${esc(dayLabel(next.day))}, ${esc(next.title)}</button>` : '<strong class="muted">Nothing scheduled</strong>')}
      <div class="progress pj-progress" aria-label="${pct}% of tasks and milestones done"><div class="progress-track"><div class="progress-fill" data-pj-w="${pct}"></div></div><span>${pct}%</span></div>
    </section>`;
  }
  function contentHtml(page, block, numbers) {
    const data = block.data || {};
    switch (block.type) {
      case 'paragraph': return textLine(block, "Write, or type '/' for blocks and '@' for a link");
      case 'h1': return textLine(block, 'Heading 1');
      case 'h2': return textLine(block, 'Heading 2');
      case 'h3': return textLine(block, 'Heading 3');
      case 'bullet': case 'numbered': case 'todo': {
        const items = M.itemsOf(block); const labels = block.type === 'numbered' ? M.itemLabels(items.map(item => item.level), numbers[block.id] || 1) : null;
        return `<div class="pj-items">${items.map((item, i) => {
          const lead = block.type === 'bullet' ? `<span class="pj-mark" aria-hidden="true">${'•◦▪'[item.level % 3]}</span>`
            : labels ? `<span class="pj-mark num" aria-hidden="true">${labels[i]}</span>`
            : `<input type="checkbox" class="check pj-check" data-pj-check data-line="${i}" aria-label="Done" ${item.checked ? 'checked' : ''}>`;
          return `<div class="pj-item${block.type === 'todo' && item.checked ? ' checked' : ''}" data-item="${i}"${item.level ? ` data-level="${item.level}"` : ''}>${lead}${textLine(block, block.type === 'todo' ? 'To-do' : 'List item', '', `data-line="${i}"`, item)}</div>`;
        }).join('')}</div>`;
      }
      case 'toggle': return `<button class="pj-twist${data.open ? ' open' : ''}" type="button" data-pj="toggle-open" aria-expanded="${!!data.open}" aria-label="${data.open ? 'Collapse' : 'Expand'} details">${ic('twist')}</button>
        <div class="pj-stack">${textLine(block, 'Toggle')}${data.open ? area(`class="pj-sub" data-pj-data="body" maxlength="${M.LIMITS.text}" placeholder="Details shown when open…" aria-label="Toggle details"`, data.body || '') : ''}</div>`;
      case 'quote': return textLine(block, 'Quote');
      case 'callout': return `<button class="pj-callout-icon" type="button" data-pj="callout-icon" aria-label="Change icon" title="Change icon">${esc(data.icon || M.CALLOUT_ICONS[0])}</button>${textLine(block, 'Callout')}`;
      case 'divider': return '<hr class="pj-rule">';
      case 'code': return area(`class="pj-text pj-code" data-pj-text maxlength="${M.LIMITS.text}" placeholder="Code" aria-label="Code" spellcheck="false" autocapitalize="off"`, block.text);
      case 'bookmark': return `<div class="pj-card pj-bm"><span class="pj-bm-ic">${ic('link')}</span>
        <div class="pj-stack">${textLine(block, 'Link title')}<input class="pj-url" type="url" data-pj-data="url" value="${esc(data.url || '')}" maxlength="2000" placeholder="https://…" aria-label="Link address" spellcheck="false"></div>
        <button class="btn btn-sm btn-ghost" type="button" data-pj="open-link" ${/^https?:\/\/\S+$/i.test(data.url || '') ? '' : 'disabled'}>Open</button></div>`;
      case 'image': {
        const src = data.imageName ? page.images[data.imageName] : null;
        if (!src) return `<button class="pj-card pj-pick" type="button" data-pj="pick-image">${ic('image')}<span>${data.imageName ? 'Image unavailable, choose another' : 'Choose an image'}</span></button>`;
        return `<figure class="pj-figure"><img src="${esc(src)}" alt="${esc(block.text || 'Project image')}">${textLine(block, 'Add a caption…', 'pj-caption')}</figure>`;
      }
      case 'table': {
        const rows = Array.isArray(data.rows) && data.rows.length ? data.rows : [['']];
        return `<div class="pj-table-wrap"><table class="pj-table"><tbody>${rows.map((cells, r) => `<tr${r === 0 ? ' class="head"' : ''}>${(Array.isArray(cells) ? cells : ['']).map((cell, c) => `<td>${area(`data-pj-cell data-r="${r}" data-c="${c}" maxlength="2000" aria-label="Row ${r + 1}, column ${c + 1}"`, cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <div class="pj-table-tools">${[['row+', '+ Row'], ['col+', '+ Column'], ['row-', '− Row'], ['col-', '− Column']].map(([op, label]) => `<button class="pj-chip" type="button" data-pj="table-op" data-op="${op}">${label}</button>`).join('')}</div>`;
      }
      case 'schedule': case 'tasks': case 'milestones': case 'related': return linkedHtml(page, block);
      default: return `<div class="pj-card pj-unknown">This block type (“${esc(block.type)}”) is not supported in this version. It is kept as it is.</div>`;
    }
  }
  function blockHtml(page, block, numbers) {
    const known = !!M.TYPE[block.type];
    const hasText = known && M.isText(block.type) && !(block.type === 'image' && !(block.data.imageName && page.images[block.data.imageName]));
    return `<div class="pj-block t-${known ? block.type : 'unknown'}" role="listitem" data-block="${esc(block.id)}"${hasText ? '' : ' tabindex="-1"'}>
      <div class="pj-gutter">
        <button class="pj-grip" type="button" tabindex="-1" data-pj="block-add" aria-label="Insert a block below" title="Insert below">${H.icon('plus')}</button>
        <button class="pj-grip pj-handle" type="button" tabindex="-1" draggable="true" data-pj="block-menu" aria-haspopup="menu" aria-label="Block actions. Drag to move" title="Drag to move, click for actions">${ic('grip')}</button>
      </div>
      <div class="pj-content">${contentHtml(page, block, numbers)}</div>
    </div>`;
  }
  function blocksHtml(page) {
    if (!page.blocks.length) return '<button class="pj-ghost" type="button" data-pj="add-end">Write something, or type \'/\' for lists, tables and more</button>';
    const numbers = M.numbering(page.blocks); const html = page.blocks.map(block => blockHtml(page, block, numbers));
    rest = P.opening && html.length > 1.5 * FIRST ? { id: page.id, html: html.splice(FIRST) } : null;
    if (rest) requestAnimationFrame(() => requestAnimationFrame(() => writeRest()));
    return html.join('');
  }
  /* A long page opens without a wait: more than a screen of it is written in the click, the rest in the frames after it. A key or
     a press writes all of it first, so nobody ever works on half a page. */
  const FIRST = 40; let rest = null;
  function opening(work) { P.opening = true; try { work(); } finally { P.opening = false; } }
  function writeRest(all = false) {
    const box = $('.pj-blocks'); if (!rest || !box || P.tabs.active !== rest.id) { rest = null; return; }
    const made = document.createElement('template'); made.innerHTML = rest.html.splice(0, all ? rest.html.length : FIRST).join(''); const list = [...made.content.children];
    if (rest.html.length) requestAnimationFrame(() => writeRest()); else rest = null;
    box.append(made.content); list.forEach(dress);
  }
  function pageHtml(page) {
    if (page.status === 'loading') return '<div class="pj-state" role="status"><span class="spinner" aria-hidden="true"></span><p>Opening project…</p></div>';
    if (page.status === 'error') return `<div class="pj-state error" role="alert"><p>${esc(page.error)}</p><div class="pj-state-actions"><button class="btn btn-sm" type="button" data-pj="retry-page">Try again</button><button class="btn btn-sm btn-ghost" type="button" data-pj="tab-close" data-id="${esc(page.id)}">Close tab</button></div></div>`;
    const cover = coverOf(page);
    const chips = [];
    if (!page.icon) chips.push(`<button class="pj-add-chip" type="button" data-pj="icon-open">${ic('smile')}Add icon</button>`);
    if (!cover) chips.push(`<button class="pj-add-chip" type="button" data-pj="cover-add">${ic('image')}Add cover</button>`);
    return `<article class="pj-page${cover ? '' : ' no-cover'}" data-page="${esc(page.id)}" data-view="${page.view}">
      ${coverHtml(page, cover)}
      <div class="pj-column">
        <header class="pj-head">
          ${page.icon ? `<button class="pj-icon" type="button" data-pj="icon-open" aria-haspopup="dialog" aria-label="Change page icon" title="Change icon">${esc(page.icon)}</button>` : ''}
          ${chips.length ? `<div class="pj-add-row">${chips.join('')}</div>` : ''}
          ${area(`class="pj-title" data-pj-title maxlength="${M.LIMITS.name}" placeholder="Untitled" aria-label="Project title"`, page.name)}
          ${area(`class="pj-desc" data-pj-desc maxlength="${M.LIMITS.description}" placeholder="Add a description…" aria-label="Project description"`, page.description)}
          ${V.factsHtml(page)}
          <span class="pj-save" role="status" aria-live="polite"></span>
        </header>
        ${V.barHtml(page)}
        <div class="pj-main">${mainHtml(page)}</div>
      </div>
      ${page.view === 'page' ? todoHtml(page) : ''}
    </article>`;
  }
  /* What stands under the title: the written page, or the same project as a board or a timeline. */
  const mainHtml = page => (page.view === 'page' ? `<div class="pj-blocks" role="list" tabindex="-1" aria-label="Page content">${blocksHtml(page)}</div>
          ${PL.startHtml(page)}<div class="pj-tail" data-pj="tail" aria-hidden="true"></div>` : V.viewHtml(page));
  function paintMain(page) {
    const main = $('.pj-main'); if (!main || P.tabs.active !== page.id) return; closeMenu(); F.close();
    const article = main.closest('.pj-page'); article.dataset.view = page.view; opening(() => { main.innerHTML = mainHtml(page); }); dress(main); V.mounted(page);
    const old = $('.pj-todo', article); if (page.view !== 'page') { if (old) old.remove(); } else if (!old) { article.insertAdjacentHTML('beforeend', todoHtml(page)); dress($('.pj-todo')); alignTodo(); }
  }
  // ───────────────────────── To Do panel: the project's tasks as cards (same task rows as the Tasks block and Today)
  const todoKey = () => `perflw-project-todo:${P.user}`;
  function todoPrefs() { try { return M.cleanTodoPrefs(JSON.parse(localStorage.getItem(todoKey()) || 'null')); } catch { return M.cleanTodoPrefs(null); } }
  function setTodoPrefs(patch) { try { localStorage.setItem(todoKey(), JSON.stringify({ ...todoPrefs(), ...patch })); } catch { /* the default view is used next time */ } }
  function todoDue(card) {
    if (!card.day) return '';
    const label = card.due === 'today' ? 'Today' : card.due === 'overdue' ? `Overdue, ${dayLabel(card.day)}` : dayLabel(card.day);
    return `<span class="pj-todo-due${card.due ? ` due-${card.due}` : ''}" title="Due ${esc(dayLabel(card.day))}">${H.icon('calendar')}${esc(label)}</span>`;
  }
  function todoCardHtml(page, card, extra = '') {
    const tf = name => `data-tf="${name}:${esc(card.id)}"`;
    if (page.todoEdit === card.id) {
      return `<li class="pj-todo-card editing" data-todo="${esc(card.id)}">
        <form class="pj-todo-form" data-pjform="todo-edit" data-id="${esc(card.id)}" aria-label="Edit task">
          <input class="field" name="title" maxlength="180" value="${esc(card.title)}" aria-label="Task title" autocomplete="off" required ${tf('title')}>
          <div class="pj-todo-fields">
            <select class="field" name="priority" aria-label="Priority" ${tf('priority')}>${M.PRIORITIES.map(([key, label]) => `<option value="${key}"${card.priority === key ? ' selected' : ''}>${label}</option>`).join('')}</select>
            <input class="field field-date" type="date" name="day" value="${esc(card.day || '')}" aria-label="Due date (optional)" ${tf('day')}>
          </div>
          <textarea class="field pj-todo-notes" name="notes" maxlength="2000" rows="2" placeholder="Add a comment…" aria-label="Comment" ${tf('notes')}>${esc(card.note)}</textarea>
          <div class="pj-todo-actions">
            <button class="icon-btn sm danger" type="button" data-pj="todo-del" data-id="${esc(card.id)}" aria-label="Delete “${esc(card.title)}”" title="Delete" ${tf('del')}>${H.icon('trash')}</button>
            <span class="pj-todo-gap"></span>
            <button class="btn btn-sm btn-ghost" type="button" data-pj="todo-cancel" data-id="${esc(card.id)}" ${tf('cancel')}>Cancel</button>
            <button class="btn btn-sm" type="submit" ${tf('save')}>Save</button>
          </div>
        </form>
      </li>`;
    }
    const meta = [`<span class="pj-prio p-${card.priority}">${esc(card.priorityLabel)}</span>`, todoDue(card),
      !card.done && !card.schedules ? `<button class="pj-todo-plan" type="button" data-pj="plan-task" data-id="${esc(card.id)}" title="Find free time on Today" ${tf('plan')}>${H.icon('clock')}Plan</button>` : '',
      card.schedules ? `<span title="${card.schedules} linked schedule${card.schedules === 1 ? '' : 's'} on Today">${H.icon('clock')}${card.schedules}</span>` : '',
    ].filter(Boolean).join('');
    return `<li class="pj-todo-card p-${card.priority}${card.done ? ' done' : ''}" data-todo="${esc(card.id)}"${extra}>
      <div class="pj-todo-row">
        <input type="checkbox" class="check" data-pj-done="task" data-id="${esc(card.id)}" aria-label="Mark “${esc(card.title)}” done" ${card.done ? 'checked' : ''} ${tf('done')}>
        <button class="pj-todo-name" type="button" data-pj="todo-edit" data-id="${esc(card.id)}" title="Edit task" ${tf('edit')}>${esc(card.title)}</button>
      </div>
      ${card.note ? `<button class="pj-todo-comment" type="button" data-pj="todo-edit" data-id="${esc(card.id)}" title="Edit comment" ${tf('comment')}>${ic('note')}<span>${esc(card.note)}</span></button>` : ''}
      <div class="pj-todo-meta">${meta}</div>
    </li>`;
  }
  function todoHtml(page) {
    const prefs = todoPrefs();
    const cards = M.todoCards(page.tasks, page.events, { ...prefs, today: today() });
    const progress = M.todoProgress(page.tasks);
    const hidden = prefs.hideDone ? progress.done : 0;
    const add = page.todoAdd
      ? `<form class="pj-todo-form pj-todo-new" data-pjform="todo-new" aria-label="New task"><input class="field" name="title" maxlength="180" placeholder="Task name, then Enter" aria-label="New task" autocomplete="off" data-tf="new"></form>`
      : `<button class="pj-todo-add" type="button" data-pj="todo-add" data-tf="add">${H.icon('plus')}Add New</button>`;
    return `<aside class="pj-todo" aria-label="To Do">
      <header class="pj-todo-head">
        <h2 class="pj-todo-title">To Do</h2>
        ${progress.total ? `<span class="pj-todo-count" title="${progress.done} of ${progress.total} tasks done">${progress.done}/${progress.total}</span>` : ''}
        <button class="icon-btn sm pj-todo-more" type="button" data-pj="todo-menu" aria-haspopup="menu" aria-label="To Do options" title="Options" data-tf="menu">${ic('more')}</button>
      </header>
      ${progress.total ? `<div class="pj-todo-meter" role="progressbar" aria-label="Tasks done" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.done}" aria-valuetext="${progress.done} of ${progress.total} done"><i data-pj-w="${progress.pct}"></i></div>` : ''}
      ${cards.length ? `<ul class="pj-todo-list">${cards.map(card => todoCardHtml(page, card)).join('')}</ul>`
        : `<p class="pj-todo-empty">${hidden ? `${hidden} done task${hidden === 1 ? '' : 's'} hidden.` : 'No tasks yet.'}</p>`}
      ${add}
    </aside>`;
  }
  /* Wide pages: the panel's top lines up with the page title (the icon and chip row above the title vary). */
  function alignTodo() {
    const todo = $('.pj-todo'); const title = $('[data-pj-title]'); const column = $('.pj-column');
    if (!todo || !title || !column) return;
    const beside = getComputedStyle(todo.closest('.pj-page')).display === 'grid';
    const top = el => { let y = 0; for (let x = el; x; x = x.offsetParent) y += x.offsetTop; return y; }; // the place in the layout, also while the page is still moving
    todo.style.marginTop = beside ? `${Math.max(0, top(title) - top(column))}px` : '';
  }
  function paintTodo(page, focusKey = null) {
    if (page.view === 'board') { V.paintBoard(page, focusKey); return; }
    const el = $('.pj-todo'); if (!el || P.tabs.active !== page.id || !inView()) return;
    const a = document.activeElement;
    const key = focusKey || (a && a.closest && a.closest('.pj-todo') && a.dataset.tf) || null;
    el.outerHTML = todoHtml(page);
    const box = $('.pj-todo'); dress(box); alignTodo();
    if (!key) return;
    const target = $(`.pj-todo [data-tf="${CSS.escape(key)}"]`) || $('.pj-todo [data-tf="add"], .pj-todo [data-tf="new"]');
    if (target) { target.focus(); if (target.select && target.matches('input:not([type="checkbox"]):not([type="date"])')) target.select(); }
  }
  function openTodoMenu(page, anchor) {
    const prefs = todoPrefs();
    const set = patch => { setTodoPrefs(patch); paintTodo(page, 'menu'); };
    openMenu({ mode: 'block', blockId: null, label: 'To Do options', returnTo: anchor, items: [
      { label: prefs.hideDone ? 'Show done tasks' : 'Hide done tasks', section: 'Show', run: () => set({ hideDone: !prefs.hideDone }) },
      { label: 'Due date', hint: prefs.sort === 'due' ? '✓' : '', section: 'Sort by', run: () => set({ sort: 'due' }) },
      { label: 'Priority', hint: prefs.sort === 'priority' ? '✓' : '', section: 'Sort by', run: () => set({ sort: 'priority' }) },
      { label: 'Open Today', section: 'More', run: () => { flush(); H.openDay(today()); } }
    ] }, anchor);
  }
  async function submitTodoNew(page, form) {
    const input = form.elements.title;
    const title = String(input.value || '').trim();
    if (!title) { page.todoAdd = false; paintTodo(page, 'add'); return; }
    input.disabled = true;
    try {
      const id = await H.api(() => api.createTask(title, null, page.id));
      if (page.todoAdd === 'doing') await H.api(() => api.setTaskStage(id, 'doing'));
      await refreshLinked(page);
      paintTodo(page, 'new');
    } catch { input.disabled = false; input.focus(); }
  }
  async function submitTodoEdit(page, form) {
    const id = form.dataset.id;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    if (!title) { form.elements.title.focus(); return; }
    const day = String(data.get('day') || '');
    const priority = M.priorityOf(String(data.get('priority') || 'normal'));
    const notes = String(data.get('notes') || '').trim();
    $$('input, select, button', form).forEach(el => { el.disabled = true; });
    try {
      await H.api(() => api.updateTask(id, { title, dueAt: day ? M.toStamp(day) : null, priority, notes }));
      page.todoEdit = null;
      await refreshLinked(page);
      paintTodo(page, `edit:${id}`);
    } catch { $$('input, select, button', form).forEach(el => { el.disabled = false; }); form.elements.title.focus(); }
  }
  function defaultGradient(id) { let n = 0; for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return GRADIENTS[n % GRADIENTS.length][0]; }
  /* null cover = a built-in gradient picked from the page id; 'none' = no cover; 'g:<name>' = a chosen gradient; otherwise an uploaded image. */
  function coverOf(page) {
    if (page.cover === 'none') return null;
    if (page.cover && page.cover.startsWith('g:') && GRADIENTS.some(([key]) => key === page.cover.slice(2))) return { kind: 'gradient', name: page.cover.slice(2) };
    if (page.cover && !page.cover.startsWith('g:') && page.coverImage) return { kind: 'image', src: page.coverImage };
    return { kind: 'gradient', name: defaultGradient(page.id) };
  }
  function coverHtml(page, cover) {
    if (!cover) return '';
    const repo = P.repo && P.repo.id === page.id;
    const tools = repo
      ? '<span class="pj-cover-hint">Drag the image to reposition</span><button class="pj-cover-btn" type="button" data-pj="repo-save">Save position</button><button class="pj-cover-btn ghost" type="button" data-pj="repo-cancel">Cancel</button>'
      : `<button class="pj-cover-btn" type="button" data-pj="cover-menu" aria-haspopup="menu">Change cover</button>${cover.kind === 'image' ? '<button class="pj-cover-btn" type="button" data-pj="repo-start">Reposition</button>' : ''}`;
    const art = cover.kind === 'image' ? `<img class="pj-cover-img" src="${esc(cover.src)}" alt="" draggable="false" data-pj-pos="${clampN(Number(page.coverPos) || 0, 0, 100)}">` : '';
    return `<div class="pj-cover ${cover.kind === 'image' ? 'photo' : `g-${esc(cover.name)}`}${repo ? ' repositioning' : ''}" role="img" aria-label="Page cover">${art}<div class="pj-cover-tools">${tools}</div></div>`;
  }
  function innerHtml() {
    const id = P.tabs.active;
    return `<div class="pj-tabbar">${tabsHtml()}</div><div class="pj-body">${id ? pageHtml(ensurePage(id)) : overviewHtml()}</div>`;
  }
  function render() { return `<div class="pj-root">${innerHtml()}</div>`; }
  function fit(el) { if (!el.scrollHeight) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
  function dress(root) {
    $$('textarea', root).forEach(fit);
    $$('[data-pj-w]', root).forEach(el => { el.style.width = `${el.dataset.pjW}%`; });
    $$('[data-pj-pos]', root).forEach(el => { el.style.objectPosition = `50% ${el.dataset.pjPos}%`; });
    $$('.proj-art.has-img[data-pj-tile]', root).forEach(el => {
      const p = projectOf(el.dataset.pjTile); if (!p || !p.cover_image) return;
      el.style.backgroundImage = `url("${p.cover_image}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = `50% ${Number(p.cover_pos) || 50}%`;
    });
  }
  function mount() {
    const root = $('.pj-root'); if (!root) return;
    dress(root);
    const page = activePage();
    if (page) paintSave(page);
    alignTodo(); if (page && page.status === 'ready') V.mounted(page);
    const active = $('.pj-tabs .active', root); if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (P.pendingFocus === 'title') { const title = $('[data-pj-title]', root); if (title) { title.focus(); title.select(); P.pendingFocus = null; } }
  }
  function paint() { const root = $('.pj-root'); if (!root) return; closeMenu(); closePop(); F.close(); PL.close(); root.innerHTML = innerHtml(); P.shown = P.tabs.active; mount(); }
  function paintBlocks(page) { const box = $('.pj-blocks'); if (!box || P.tabs.active !== page.id) return; box.innerHTML = blocksHtml(page); dress(box); PL.paintStart(page); F.repaint(); }
  function paintBlock(page, id) {
    const el = blockEl(id); const block = page.blocks.find(b => b.id === id);
    if (!el || !block) return;
    el.outerHTML = blockHtml(page, block, M.numbering(page.blocks));
    dress(blockEl(id));
  }
  function paintLinked(page, types = LINKED) {
    if (P.tabs.active !== page.id || !inView()) return;
    const focus = captureFocus();
    for (const block of page.blocks) if (types.includes(block.type)) paintBlock(page, block.id);
    restoreFocus(focus);
    paintTodo(page); V.refresh(page);
  }
  function paintSave(page, saving = false) {
    const tab = $(`.pj-tab[data-tab="${CSS.escape(page.id)}"]`);
    if (tab) tab.classList.toggle('dirty', page.dirty);
    if (P.tabs.active !== page.id) return;
    const el = $('.pj-save'); if (!el) return;
    const state = saving || (page.pending && !page.saveError) ? 'saving' : page.saveError ? 'error' : page.dirty ? 'unsaved' : 'saved';
    if (el.dataset.state === state) return;
    el.dataset.state = state;
    el.title = state === 'error' ? page.saveError : '';
    el.innerHTML = state === 'saving' ? 'Saving…' : state === 'unsaved' ? 'Unsaved changes' : state === 'saved' ? 'Saved'
      : 'Not saved <button class="link-btn" type="button" data-pj="save-now">Retry</button>';
  }
  const blockEl = id => { const find = () => $(`.pj-blocks [data-block="${CSS.escape(id)}"]`); const el = find(); if (el || !rest) return el; writeRest(true); return find(); };
  function focusBlock(id, offset = null, atEnd = false, line = null) {
    const el = id ? blockEl(id) : null; if (!el) return;
    const fields = $$('[data-pj-text]', el);
    const field = line != null ? (fields[line] || fields[fields.length - 1]) : (atEnd ? fields[fields.length - 1] : fields[0]);
    if (field) { field.focus(); const at = offset == null ? (atEnd ? field.value.length : 0) : Math.min(offset, field.value.length); field.setSelectionRange(at, at); }
    else el.focus();
    el.scrollIntoView({ block: 'nearest' });
  }
  function captureFocus() {
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest('.pj-root')) return null;
    let sel = null; try { sel = typeof a.selectionStart === 'number' ? a.selectionStart : null; } catch { /* not a text field */ }
    if (a.matches('[data-pj-title]')) return { q: '[data-pj-title]', sel };
    if (a.matches('[data-pj-desc]')) return { q: '[data-pj-desc]', sel };
    if (a.matches('[data-pj-prop]')) return { q: `[data-pj-prop="${a.dataset.pjProp}"]` };
    const block = a.closest('[data-block]'); if (!block) return null;
    const base = `.pj-blocks [data-block="${CSS.escape(block.dataset.block)}"]`;
    if (a === block) return { q: base };
    if (a.matches('[data-pj-text]')) return { q: `${base} [data-pj-text]${a.dataset.line != null ? `[data-line="${a.dataset.line}"]` : ''}`, sel };
    if (a.matches('[data-pj-cell]')) return { q: `${base} [data-pj-cell][data-r="${a.dataset.r}"][data-c="${a.dataset.c}"]`, sel };
    if (a.dataset.pjData) return { q: `${base} [data-pj-data="${a.dataset.pjData}"]`, sel };
    if (a.name) return { q: `${base} [name="${a.name}"]`, sel };
    return { q: base };
  }
  function restoreFocus(focus) {
    if (!focus) return;
    const el = $(focus.q); if (!el) return;
    el.focus();
    if (focus.sel != null && el.setSelectionRange) { try { el.setSelectionRange(focus.sel, focus.sel); } catch { /* not a text field */ } }
  }

  // ───────────────────────── page look: cover, icon
  function setLook(page, patch) {
    Object.assign(page, patch);
    const entry = projectOf(page.id); if (entry) entry.icon = page.icon;
    touch(page);
    closePop();
    paint();
  }
  async function pickCover(page) {
    try {
      const picked = await H.api(() => window.account.pickImage());
      if (!picked) return;
      page.images[picked.imageName] = picked.image;
      setLook(page, { cover: picked.imageName, coverImage: picked.image, coverPos: 50 });
    } catch { /* toast shown */ }
  }
  function openCoverMenu(page, anchor) {
    const cover = coverOf(page);
    const items = [{ label: 'Upload an image…', section: 'Cover', run: () => pickCover(page) }];
    if (cover && cover.kind === 'image') items.push({ label: 'Reposition', section: 'Cover', run: () => startRepo(page) });
    items.push({ label: 'Remove cover', section: 'Cover', danger: true, run: () => setLook(page, { cover: 'none', coverImage: null }) });
    for (const [key, label] of GRADIENTS) items.push({ label, section: 'Gradients', run: () => setLook(page, { cover: `g:${key}`, coverImage: null }) });
    openMenu({ mode: 'block', blockId: null, label: 'Cover options', items }, anchor);
  }
  function popEl() {
    let el = $('#pj-pop');
    if (!el) { el = document.createElement('div'); el.id = 'pj-pop'; el.className = 'pj-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choose a page icon'); el.hidden = true; document.body.append(el); }
    return el;
  }
  function closePop(refocus = false) {
    if (!P.pop) return;
    P.pop = false;
    const el = $('#pj-pop'); if (el) el.hidden = true;
    if (refocus) { const t = $('[data-pj="icon-open"]'); if (t) t.focus(); }
  }
  function openIconPop(page, anchor) {
    closeMenu();
    const el = popEl();
    el.innerHTML = `<div class="pj-pop-head"><strong>Page icon</strong>${page.icon ? '<button class="pj-pop-clear" type="button" data-pj="icon-clear">Remove</button>' : ''}</div>
      <div class="pj-emoji-grid">${EMOJI.map(e => `<button class="pj-emoji" type="button" data-pj="icon-pick" data-emoji="${esc(e)}" aria-label="Use ${esc(e)}">${esc(e)}</button>`).join('')}</div>`;
    el.hidden = false; P.pop = true;
    const rect = anchor.getBoundingClientRect();
    el.style.left = `${clampN(rect.left, 10, window.innerWidth - el.offsetWidth - 10)}px`;
    el.style.top = `${clampN(rect.bottom + 8, 10, window.innerHeight - el.offsetHeight - 10)}px`;
    const first = $('.pj-emoji', el); if (first) first.focus();
  }
  function startRepo(page) { P.repo = { id: page.id, y: Number(page.coverPos) || 0, drag: null }; paint(); }
  function endRepo(save) {
    const repo = P.repo; if (!repo) return;
    P.repo = null;
    const page = P.pages.get(repo.id);
    if (save && page && Math.round(repo.y) !== page.coverPos) { page.coverPos = Math.round(repo.y); touch(page); }
    if (inView()) paint();
  }
  function repoDown(event) {
    const img = P.repo && event.target.closest && event.target.closest('.pj-cover.repositioning .pj-cover-img'); if (!img) return;
    const box = img.parentElement; const w = box.clientWidth, h = box.clientHeight;
    const nw = img.naturalWidth || w, nh = img.naturalHeight || h;
    const overflow = Math.max(1, nh * Math.max(w / nw, h / nh) - h);
    P.repo.drag = { startY: event.clientY, y: P.repo.y, overflow, img };
    event.preventDefault();
    if (img.setPointerCapture) { try { img.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ } }
  }
  function repoMove(event) {
    const d = P.repo && P.repo.drag; if (!d) return;
    P.repo.y = clampN(d.y - (event.clientY - d.startY) / d.overflow * 100, 0, 100);
    d.img.style.objectPosition = `50% ${P.repo.y}%`;
  }
  function repoUp() { if (P.repo) P.repo.drag = null; }

  // ───────────────────────── block editing
  const indexOf = (page, id) => page.blocks.findIndex(b => b.id === id);
  function structural(page, blocks, focusId, offset = null, atEnd = false, line = null) {
    change(page, null, () => { page.blocks = blocks; });
    paintBlocks(page);
    focusBlock(focusId, offset, atEnd, line);
  }
  function insertAfter(page, index, type = 'paragraph', text = '') {
    const block = M.createBlock(type, text);
    structural(page, M.insertAt(page.blocks, index + 1, block), block.id, text.length);
    return block;
  }
  function removeBlock(page, index) {
    const neighbour = page.blocks[index - 1] || page.blocks[index + 1];
    structural(page, M.removeAt(page.blocks, index), neighbour ? neighbour.id : null, null, true);
    if (!neighbour) { const title = $('[data-pj-title]'); if (title) title.focus(); }
  }
  function moveBlock(page, index, to) {
    const id = page.blocks[index].id;
    const next = M.move(page.blocks, index, to);
    if (next === page.blocks) return;
    const focus = captureFocus();
    change(page, null, () => { page.blocks = next; });
    paintBlocks(page);
    if (focus) restoreFocus(focus); else focusBlock(id);
  }
  function reorder(page, blocks) { if (blocks === page.blocks) return; change(page, null, () => { page.blocks = blocks; }); paintBlocks(page); }
  function setType(page, index, type) { settleType(page, M.changeType(page.blocks, index, type), page.blocks[index].id); }
  /* Shows blocks after one of them got a new type. A block with nothing to type in gets a paragraph after it, so writing can continue. */
  function settleType(page, blocks, id, offset = null) {
    const index = blocks.findIndex(b => b.id === id); let focusId = id;
    if (!M.isText(blocks[index].type)) {
      if (index === blocks.length - 1) blocks = [...blocks, M.createBlock('paragraph')];
      focusId = blocks[index + 1].id;
    }
    structural(page, blocks, focusId, focusId === id ? offset : 0, focusId === id && offset === null);
  }
  /* A block chosen from the "/" menu. The typed word goes away; a line that is empty then becomes the block, otherwise the block
     comes after it. `at` is where the word stands: { line (in a list), from, to }. */
  function insertType(page, id, at, type) {
    const index = indexOf(page, id); if (index < 0) return; const block = page.blocks[index]; const created = M.createBlock(type); const around = parts => [...page.blocks.slice(0, index), ...parts, ...page.blocks.slice(index + 1)];
    if (at.line != null) {
      const items = M.itemsOf(block); const rest = RT.splice(items[at.line], at.from, at.to); const alone = !rest.text.trim();
      const kept = alone ? items.filter((_, i) => i !== at.line) : items.map((item, i) => (i === at.line ? { ...item, ...rest } : item)); const cut = alone ? at.line : kept.length; const above = kept.slice(0, cut); const below = kept.slice(cut);
      settleType(page, around([...(above.length ? [M.withItems(block, above)] : []), created, ...(below.length ? [M.withItems(above.length ? M.createBlock(block.type) : block, below)] : [])]), created.id); return;
    }
    const rest = RT.splice(M.richOf(block), at.from, at.to); const start = rest.text.lastIndexOf('\n', at.from - 1) + 1; const end = rest.text.indexOf('\n', start); const line = rest.text.slice(start, end < 0 ? undefined : end);
    if (line.trim()) { settleType(page, around([M.withRich(block, rest), created]), created.id); return; }
    const turned = M.turnLine(around([M.withRich(block, rest)]), index, start, type); settleType(page, turned.blocks, turned.focus);
  }

  // ───────────────────────── menus (slash insert and block actions)
  function menuEl() {
    let el = $('#pj-menu');
    if (!el) { el = document.createElement('div'); el.id = 'pj-menu'; el.className = 'menu pj-menu'; el.setAttribute('role', 'menu'); el.tabIndex = -1; el.hidden = true; document.body.append(el); }
    return el;
  }
  function closeMenu(refocus = false) {
    const menu = P.menu; if (!menu) return;
    P.menu = null;
    const el = $('#pj-menu'); if (el) el.hidden = true;
    if (refocus && menu.returnTo && menu.returnTo.isConnected) menu.returnTo.focus();
    else if (refocus) focusBlock(menu.blockId, null, true);
  }
  function paintMenu() {
    const menu = P.menu; const el = menuEl();
    let last = null;
    el.setAttribute('aria-label', menu.label || (menu.mode === 'slash' ? 'Insert block' : 'Block actions'));
    el.innerHTML = menu.items.length ? menu.items.map((item, i) => {
      const head = item.section && item.section !== last ? `<div class="pj-menu-label">${esc(item.section)}</div>` : '';
      last = item.section || last;
      return `${head}<button class="menu-item${i === menu.index ? ' active' : ''}${item.danger ? ' danger' : ''}" type="button" role="menuitem" tabindex="-1" data-menu="${i}"${item.sign ? ` data-sign="${esc(item.sign)}"` : ''}><span>${esc(item.label)}</span>${item.hint ? `<small>${esc(item.hint)}</small>` : ''}</button>`;
    }).join('') : '<p class="pj-menu-empty">No matching blocks</p>';
    const active = $('.menu-item.active', el); if (active) active.scrollIntoView({ block: 'nearest' });
  }
  /* Under its anchor, or above it when there is no room. A menu that follows typing stands at the caret. */
  function placeMenu(el, anchor) {
    const rect = (P.menu && P.menu.mode === 'slash' && anchor === document.activeElement && anchor.read && caretBox()) || anchor.getBoundingClientRect();
    const height = Math.min(el.offsetHeight, 320);
    const below = rect.bottom + 6 + height <= window.innerHeight - 8;
    el.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${below ? rect.bottom + 6 : Math.max(8, rect.top - height - 6)}px`;
  }
  function openMenu(menu, anchor) {
    P.menu = { index: 0, ...menu, anchor };
    const el = menuEl();
    paintMenu();
    el.hidden = false;
    placeMenu(el, anchor);
    if (menu.mode === 'block') el.focus();
  }
  /* A scroll moves the menu with its block instead of closing it: focusing a new block or typing near the bottom
     scrolls the page by itself, and that scroll event arrives a frame after the menu opened. The menu closes only
     when its block has left the visible part of the page. */
  function followMenu(event) {
    const menu = P.menu; if (!menu || event.target.id === 'pj-menu') return;
    const anchor = menu.anchor; const el = $('#pj-menu');
    const box = anchor && anchor.isConnected ? anchor.getBoundingClientRect() : null;
    const view = ($('.main-panel') || document.documentElement).getBoundingClientRect();
    if (!el || !box || box.bottom < view.top || box.top > view.bottom) { closeMenu(); return; }
    placeMenu(el, anchor);
  }
  function typeItems(page, id, query, section) {
    return M.searchTypes(query).map(t => ({ label: t.label, sign: t.sign, section, run: () => { const index = indexOf(page, id); if (index >= 0) setType(page, index, t.type); } }));
  }
  /* The menus that follow what is typed: "/word" for blocks and "@name" for a link to a project or subject. */
  function openTyped(blockId, items, field) {
    if (P.menu && P.menu.mode === 'slash' && P.menu.blockId === blockId) { P.menu.items = items; P.menu.index = 0; P.menu.anchor = field; paintMenu(); placeMenu(menuEl(), field); return; }
    openMenu({ mode: 'slash', blockId, items }, field);
  }
  const lineNo = field => (field.dataset.line == null ? null : Number(field.dataset.line));
  function followTyping(page, id, field, text, caret) {
    const before = text.slice(text.lastIndexOf('\n', caret - 1) + 1, caret); const slash = /(?:^|\s)\/([^\s/]*)$/.exec(before); const mention = !slash && /(?:^|\s)@([^\s@]*)$/.exec(before);
    const at = m => ({ line: lineNo(field), from: caret - m[1].length - 1, to: caret });
    if (slash) {
      const query = slash[1].toLowerCase(); const items = M.searchTypes(query).map(t => ({ label: t.label, sign: t.sign, hint: t.typed || '', run: () => insertType(page, id, at(slash), t.type) }));
      if (query && 'today date'.includes(query)) items.push({ label: 'Date of today', hint: dayLabel(today()), run: () => typeIn(page, id, at(slash), { text: `${dayLabel(today())} `, marks: [] }) });
      openTyped(id, items, field); return;
    }
    const found = mention ? F.find(mention[1]) : [];
    if (found.length) openTyped(id, found.map(x => ({ label: x.name, section: x.kind === 'Project' ? 'Projects' : 'Subjects', run: () => typeIn(page, id, at(mention), RT.join({ text: x.name, marks: [[0, x.name.length, 'a', x.href]] }, { text: ' ', marks: [] })) })), field);
    else if (P.menu && P.menu.mode === 'slash') closeMenu();
  }
  /* Puts formatted text in the place of a typed word. */
  function typeIn(page, id, at, rich) {
    const holder = blockEl(id); const field = holder && $(`[data-pj-text]${at.line == null ? '' : `[data-line="${at.line}"]`}`, holder); if (!field || !field.read) return;
    field.focus(); field.apply(RT.splice(field.read(), at.from, at.to, rich), at.from + rich.text.length);
  }
  function openBlockMenu(page, id, anchor) {
    const at = () => indexOf(page, id);
    openMenu({ mode: 'block', blockId: id, items: [
      { label: 'Duplicate', hint: 'Ctrl+D', run: () => { const i = at(); const blocks = M.duplicate(page.blocks, i); structural(page, blocks, blocks[i + 1].id, null, true); } },
      { label: 'Move up', hint: 'Alt+Shift+↑', run: () => { moveBlock(page, at(), at() - 1); focusBlock(id, null, true); } },
      { label: 'Move down', hint: 'Alt+Shift+↓', run: () => { moveBlock(page, at(), at() + 1); focusBlock(id, null, true); } },
      { label: 'Copy as Markdown', run: () => copyMarkdown(page, [page.blocks[at()]]) },
      { label: 'Delete', danger: true, run: () => removeBlock(page, at()) },
      ...typeItems(page, id, '', 'Turn into')
    ] }, anchor);
  }
  const openTypes = (page, id, anchor) => openMenu({ mode: 'block', blockId: id, label: 'Turn into', items: typeItems(page, id, '', 'Turn into').filter((_, i) => M.isText(M.BLOCK_TYPES[i].type)) }, anchor);
  async function copyMarkdown(page, blocks, title = false) {
    const text = (title ? `# ${nameOf(page.id)}\n\n${page.description.trim() ? `${page.description.trim()}\n\n` : ''}` : '') + window.PerflwProjectMarkdown.toMarkdown(blocks, page);
    try { await H.api(() => window.chatData.copyText(text)); H.toast('Copied as Markdown.'); } catch { /* toast shown */ }
  }
  function chooseMenu(index) {
    const menu = P.menu; if (!menu) return;
    const item = menu.items[index];
    closeMenu();
    if (item) item.run();
  }
  function menuKey(event) {
    const menu = P.menu;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(menu.mode === 'block'); return true; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.items.length) { menu.index = (menu.index + (event.key === 'ArrowDown' ? 1 : -1) + menu.items.length) % menu.items.length; paintMenu(); }
      return true;
    }
    if (event.key === 'Enter' || (event.key === 'Tab' && menu.mode === 'slash')) {
      event.preventDefault();
      if (menu.items.length) chooseMenu(menu.index); else closeMenu();
      return true;
    }
    if (menu.mode === 'block') { if (event.key === 'Tab') closeMenu(true); event.preventDefault(); return true; }
    return false;
  }

  // ───────────────────────── linked records (tasks, milestones, schedules) — stored once, shown here and on Today
  async function refreshLinked(page) {
    const data = await api.projectData(page.id);
    page.tasks = data.tasks; page.milestones = data.milestones; page.events = data.events;
    const others = list => list.filter(record => record.project_id !== page.id);
    P.linked = { tasks: [...others(P.linked.tasks), ...data.tasks], events: [...others(P.linked.events), ...data.events], milestones: [...others(P.linked.milestones), ...data.milestones] };
    rebuildEntries();
    paintLinked(page);
  }
  async function submitLinked(page, form) {
    const kind = form.dataset.pjform;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim();
    const day = String(data.get('day') || '');
    if (!title) { form.elements.title.focus(); return; }
    if (kind !== 'task' && !day) { form.elements.day.focus(); return; }
    const blockId = form.closest('[data-block]').dataset.block;
    try {
      if (kind === 'task') await H.api(() => api.createTask(title, day ? M.toStamp(day) : null, page.id));
      else if (kind === 'milestone') await H.api(() => api.createMilestone(title, M.toStamp(day), page.id));
      else {
        const start = M.toStamp(day, String(data.get('time') || '09:00'));
        await H.api(() => api.createEvent(title, start, new Date(Date.parse(start) + 3600000).toISOString(), page.id));
      }
      await refreshLinked(page);
      const input = $(`.pj-blocks [data-block="${CSS.escape(blockId)}"] [name="title"]`); if (input) input.focus();
    } catch { /* toast shown */ }
  }
  async function deleteLinked(page, kind, id) {
    const label = { task: 'task', milestone: 'milestone', schedule: 'schedule' }[kind];
    if (!(await H.confirmDialog({ title: `Delete this ${label}?`, text: `It is removed from this project and from Today.` }))) return;
    try {
      if (kind === 'task') await H.api(() => api.deleteTask(id, 'delete-task-schedules'));
      else if (kind === 'milestone') await H.api(() => api.deleteMilestone(id));
      else await H.api(() => api.deleteEvent(id));
      await refreshLinked(page);
    } catch { /* toast shown */ }
  }

  // ───────────────────────── events
  async function onClick(event) {
    const item = event.target.closest('#pj-menu [data-menu]');
    if (item) { event.preventDefault(); chooseMenu(Number(item.dataset.menu)); return; }
    if (P.menu && !event.target.closest('#pj-menu')) closeMenu();
    if (P.pop && !event.target.closest('#pj-pop') && !event.target.closest('[data-pj="icon-open"]')) closePop();
    const lowerEdge = event.target.closest && event.target.closest('.pj-block');
    if (lowerEdge && event.target === lowerEdge && event.clientY > lowerEdge.getBoundingClientRect().bottom - 14) {
      const pg = activePage(); const at = pg ? indexOf(pg, lowerEdge.dataset.block) : -1;
      if (pg && at >= 0) { insertAfter(pg, at); return; }
    }
    const link = event.target.closest('.pj-blocks pj-line a[href]');
    if (link) { event.preventDefault(); if (getSelection().isCollapsed) F.openPlace(link.getAttribute('href')); return; }
    const el = event.target.closest('[data-pj]');
    if (!el || !(el.closest('.pj-root') || el.closest('#pj-pop') || el.closest('#pj-plan'))) return;
    const page = activePage();
    const holder = el.closest('[data-block]');
    const id = holder ? holder.dataset.block : null;
    const index = page && id ? indexOf(page, id) : -1;
    const block = index >= 0 ? page.blocks[index] : null;
    if (page && page.status === 'ready' && (V.click(el, page) || PL.click(el, page))) return;
    switch (el.dataset.pj) {
      case 'todo-menu': if (page && page.status === 'ready') openTodoMenu(page, el); break;
      case 'todo-add': if (page) { page.todoAdd = el.dataset.stage || true; page.todoEdit = null; paintTodo(page, 'new'); } break;
      case 'todo-edit': if (page) { page.todoEdit = el.dataset.id; page.todoAdd = false; paintTodo(page, `${el.matches('.pj-todo-comment') ? 'notes' : 'title'}:${el.dataset.id}`); } break;
      case 'todo-cancel': if (page) { page.todoEdit = null; paintTodo(page, `edit:${el.dataset.id}`); } break;
      case 'todo-del': if (page) { const tid = el.dataset.id; await deleteLinked(page, 'task', tid); if (!page.tasks.some(t => t.id === tid)) { page.todoEdit = null; paintTodo(page, 'add'); } } break;
      case 'cover-menu': if (page) openCoverMenu(page, el); break;
      case 'cover-add': if (page) setLook(page, { cover: null }); break;
      case 'repo-start': if (page) startRepo(page); break;
      case 'repo-save': endRepo(true); break;
      case 'repo-cancel': endRepo(false); break;
      case 'icon-open': if (page) { if (P.pop) closePop(); else openIconPop(page, el); } break;
      case 'icon-pick': if (page) setLook(page, { icon: el.dataset.emoji || '' }); break;
      case 'icon-clear': if (page) setLook(page, { icon: '' }); break;
      case 'tab-home': activate(null); break;
      case 'tab': activate(el.dataset.id); break;
      case 'tab-close': await closeTab(el.dataset.id); break;
      case 'new-project': await createProject('Untitled', true); break;
      case 'open': open(el.dataset.id); break;
      case 'delete-project': await deleteProject(el.dataset.id); break;
      case 'reload': await load(P.user); paint(); break;
      case 'retry-page': P.pages.delete(P.tabs.active); paint(); break;
      case 'save-now': if (page) save(page); break;
      case 'open-cal': flush(); H.openDay(el.dataset.day, el.dataset.ref); break;
      case 'open-link': if (block && window.chatData) H.api(() => window.chatData.openExternal(block.data.url)).catch(() => {}); break;
      case 'add-end': if (page) insertAfter(page, page.blocks.length - 1); break;
      case 'tail': if (page) {
        const last = page.blocks[page.blocks.length - 1];
        if (last && last.type === 'paragraph' && !last.text) focusBlock(last.id, 0);
        else insertAfter(page, page.blocks.length - 1);
        break;
      }
      case 'block-add': if (block) { const created = insertAfter(page, index, 'paragraph', '/'); const field = $('[data-pj-text]', blockEl(created.id)); if (field) followTyping(page, created.id, field, '/', 1); } break;
      case 'block-menu': if (block) openBlockMenu(page, id, el); break;
      case 'toggle-open': if (block) { change(page, null, () => { block.data = { ...block.data, open: !block.data.open }; }); paintBlock(page, id); focusBlock(id, null, true); } break;
      case 'callout-icon': if (block) {
        const icons = M.CALLOUT_ICONS; const next = icons[(icons.indexOf(block.data.icon) + 1) % icons.length];
        change(page, null, () => { block.data = { ...block.data, icon: next }; });
        el.textContent = next;
        break;
      }
      case 'pick-image': if (block) {
        try {
          const picked = await H.api(() => window.account.pickImage());
          if (!picked) break;
          page.images[picked.imageName] = picked.image;
          change(page, null, () => { block.data = { ...block.data, imageName: picked.imageName }; });
          paintBlock(page, id); focusBlock(id);
        } catch { /* toast shown */ }
        break;
      }
      case 'table-op': if (block) {
        const rows = (Array.isArray(block.data.rows) && block.data.rows.length ? block.data.rows : [['']]).map(r => r.slice());
        const cols = rows[0].length; const op = el.dataset.op;
        if (op === 'row+' && rows.length < 40) rows.push(Array(cols).fill(''));
        else if (op === 'col+' && cols < 8) rows.forEach(r => r.push(''));
        else if (op === 'row-' && rows.length > 1) rows.pop();
        else if (op === 'col-' && cols > 1) rows.forEach(r => r.pop());
        else break;
        change(page, null, () => { block.data = { ...block.data, rows }; });
        paintBlock(page, id);
        const again = $(`[data-pj="table-op"][data-op="${CSS.escape(op)}"]`, blockEl(id)); if (again) again.focus();
        break;
      }
      case 'del-linked': if (page) await deleteLinked(page, el.dataset.kind, el.dataset.id); break;
      default: break;
    }
  }
  /* Typing in the text of a block, or in one item of a list. */
  function onText(event, page, index, block, t) {
    const { id } = block; const line = lineNo(t); let rich = t.read ? t.read() : { text: t.value, marks: [] };
    if (rich.text.length > M.LIMITS.text) { rich = RT.part(rich, 0, M.LIMITS.text); if (t.load) { t.load(rich); t.setSelectionRange(rich.text.length); } }
    const write = value => Object.assign(block, line === null ? M.withRich(block, value) : M.withItems(block, M.itemsOf(block).map((item, i) => (i === line ? { ...item, text: value.text.replace(/\n/g, ' '), marks: value.marks } : item))));
    const kind = event.inputType || ''; const format = kind.startsWith('format');
    change(page, format || kind === 'insertFromPaste' || kind === 'deleteByCut' ? null : `${id}:text`, () => write(rich)); // a format, a paste and a cut are undone on their own
    if (!t.read) { fit(t); return; } if (format) return;
    PL.sync(page);
    const typed = !event.inputType || event.inputType.startsWith('insert'); const caret = t.selectionStart;
    if (typed && event.inputType !== 'insertFromPaste') {
      const start = rich.text.lastIndexOf('\n', caret - 1) + 1; const end = rich.text.indexOf('\n', start); const text = rich.text.slice(start, end < 0 ? undefined : end); const hit = block.type === 'paragraph' ? M.shortcut(text) : null; const drop = hit ? text.length - hit.text.length : 0;
      if (hit && (!event.inputType || caret - start === drop)) { closeMenu(); const turned = M.turnLine(page.blocks, index, caret, hit.type, drop); settleType(page, turned.blocks, turned.focus, 0); return; }
      const auto = RT.autoformat(rich, caret); // **bold** becomes bold; Ctrl+Z brings the typed signs back
      if (auto) { t.load(auto); t.setSelectionRange(auto.caret); if (auto.closed) t.pending = []; change(page, null, () => write(auto)); return; }
    }
    followTyping(page, id, t, rich.text, caret);
  }
  function onInput(event) {
    const t = event.target;
    if (!t.closest || !t.closest('.pj-root')) return;
    const page = activePage(); if (!page || page.status !== 'ready') return;
    if (t.matches('[data-pj-title]')) {
      if (t.value.includes('\n')) t.value = t.value.replace(/\n+/g, ' ');
      change(page, 'title', () => { page.name = t.value; });
      fit(t);
      const label = $(`.pj-tab[data-tab="${CSS.escape(page.id)}"] .proj-tab-label`); if (label) label.textContent = nameOf(page.id);
      return;
    }
    if (t.matches('[data-pj-desc]')) { change(page, 'desc', () => { page.description = t.value; }); fit(t); return; }
    const holder = t.closest('[data-block]'); if (!holder) return;
    const id = holder.dataset.block; const index = indexOf(page, id); if (index < 0) return;
    const block = page.blocks[index];
    if (t.matches('[data-pj-text]')) { onText(event, page, index, block, t); return; }
    if (t.matches('[data-pj-cell]')) {
      const r = Number(t.dataset.r), c = Number(t.dataset.c);
      change(page, `${id}:cell:${r}:${c}`, () => { const rows = block.data.rows.map(row => row.slice()); rows[r][c] = t.value; block.data = { ...block.data, rows }; });
      $$('textarea', t.closest('tr')).forEach(fit);
      return;
    }
    if (t.dataset.pjData) {
      const key = t.dataset.pjData;
      change(page, `${id}:${key}`, () => { block.data = { ...block.data, [key]: t.value }; });
      if (t.tagName === 'TEXTAREA') fit(t);
      if (key === 'url') { const button = $('[data-pj="open-link"]', holder); if (button) button.disabled = !/^https?:\/\/\S+$/i.test(t.value); }
    }
  }
  async function onChange(event) {
    const t = event.target;
    if (!t.closest || !t.closest('.pj-root')) return;
    const page = activePage(); if (!page || page.status !== 'ready') return;
    if (t.matches('[data-pj-prop]')) {
      const key = t.dataset.pjProp;
      change(page, null, () => { page[key] = t.value; });
      page.metaChanged = true;
      paintLinked(page, ['related']); PL.paintStart(page);
      return;
    }
    if (t.matches('[data-pj-check]')) {
      const holder = t.closest('[data-block]'); const block = page.blocks[indexOf(page, holder.dataset.block)];
      if (!block) return;
      const line = Number(t.dataset.line) || 0;
      const checks = M.checksOf(block); checks[line] = t.checked;
      change(page, null, () => { block.data = { ...block.data, checks, checked: !!checks[0] }; });
      const item = t.closest('.pj-item'); if (item) item.classList.toggle('checked', t.checked);
      return;
    }
    if (t.matches('[data-pj-done]')) {
      try { await H.api(() => api.setCompleted(t.dataset.pjDone, t.dataset.id, t.checked)); await refreshLinked(page); }
      catch { t.checked = !t.checked; }
    }
  }
  function onSubmit(event) {
    const form = event.target.closest && event.target.closest('[data-pjform]');
    if (!form) return;
    event.preventDefault();
    if (form.dataset.pjform === 'new-project') {
      const name = String(new FormData(form).get('name') || '').trim();
      if (!name) { form.elements.name.focus(); return; }
      createProject(name, false);
      return;
    }
    const page = activePage();
    if (!page || page.status !== 'ready') return;
    if (form.dataset.pjform === 'todo-new') submitTodoNew(page, form);
    else if (form.dataset.pjform === 'todo-edit') submitTodoEdit(page, form);
    else submitLinked(page, form);
  }
  /* The caret in the first (-1) or last (1) visible line of a text. */
  function caretBox() { const s = getSelection(); if (!s.rangeCount) return null; const r = s.getRangeAt(0).cloneRange(); r.collapse(false); return r.getClientRects()[0] || null; }
  function onEdge(field, direction) {
    const text = field.value; const at = direction < 0 ? field.selectionStart : field.selectionEnd; if (direction < 0 ? text.slice(0, at).includes('\n') : text.slice(at).includes('\n')) return false;
    const box = caretBox(); if (!box) return true; const area = field.getBoundingClientRect(); const near = parseFloat(getComputedStyle(field).lineHeight) * 0.75 || 16;
    return direction < 0 ? box.top - area.top < near : area.bottom - box.bottom < near;
  }
  /* Up and down go from block to block like in one long text: the caret keeps its place from the left. */
  function edgeMove(event, page, index, field, direction) {
    const before = field.selectionStart;
    if (field.selectionEnd !== before) return;
    const fields = field.dataset.line != null ? $$('[data-pj-text]', field.closest('[data-block]')) : [];
    const sibling = fields[fields.indexOf(field) + direction] || null; const from = field.read ? caretBox() : null;
    const keep = target => {
      if (!from || !target || !target.read || !target.value) return; const area = target.getBoundingClientRect(); const half = parseFloat(getComputedStyle(target).lineHeight) / 2 || 12;
      const spot = document.caretPositionFromPoint(clampN(from.left, area.left + 1, area.right - 1), direction < 0 ? area.bottom - half : area.top + half); if (spot && target.contains(spot.offsetNode)) getSelection().collapse(spot.offsetNode, spot.offset);
    };
    const leave = () => {
      if (sibling) { sibling.focus(); const at = direction < 0 ? sibling.value.length : 0; sibling.setSelectionRange(at, at); sibling.scrollIntoView({ block: 'nearest' }); keep(sibling); return; }
      const target = page.blocks[index + direction];
      if (target) { focusBlock(target.id, null, direction < 0); keep(document.activeElement); }
      else if (direction < 0) { const title = $('[data-pj-title]'); if (title) { title.focus(); title.setSelectionRange(title.value.length, title.value.length); } }
    };
    if (field.read) { if (onEdge(field, direction)) { event.preventDefault(); leave(); } return; }
    if (direction < 0 ? before === 0 : before === field.value.length) { event.preventDefault(); leave(); return; }
    // A text field (code): still on the first or last visual line when the caret did not move.
    requestAnimationFrame(() => { if (document.activeElement === field && field.selectionStart === before && field.selectionEnd === before) leave(); });
  }
  function onKey(event) {
    if (P.menu && menuKey(event)) return;
    if (event.key === 'Escape' && P.pop) { event.preventDefault(); event.stopPropagation(); closePop(true); return; }
    if (event.key === 'Escape' && P.repo) { event.preventDefault(); event.stopPropagation(); endRepo(false); return; }
    const t = event.target;
    const lost = t === document.body && inView(); // nothing has the focus, for example after an undo that began on a button
    if (!t.closest || !(lost || t.closest('.pj-root'))) return;
    const key = event.key; const mod = event.ctrlKey || event.metaKey;
    if (t.closest('.pj-tabs') && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      const tabs = $$('.pj-tabs [role="tab"]'); const at = tabs.indexOf(t.closest('[role="tab"]'));
      if (at >= 0) { event.preventDefault(); tabs[(at + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length].focus(); }
      return;
    }
    if (t.closest('.pj-tabs') && key === 'Delete' && t.dataset.pj === 'tab') { event.preventDefault(); closeTab(t.dataset.id); return; }
    const page = activePage(); if (!page || page.status !== 'ready') return;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (mod && !event.altKey && lower === 's') { event.preventDefault(); save(page); return; }
    if (lost && !(mod && (lower === 'z' || lower === 'y'))) return;
    if (V.key(event, page)) return;
    if (t.closest('.pj-todo, .pj-board')) {
      if (key === 'Escape' && t.closest('[data-pjform="todo-new"]')) { event.preventDefault(); event.stopPropagation(); page.todoAdd = false; paintTodo(page, 'add'); }
      else if (key === 'Escape' && t.closest('[data-pjform="todo-edit"]')) { event.preventDefault(); event.stopPropagation(); const tid = page.todoEdit; page.todoEdit = null; paintTodo(page, `edit:${tid}`); }
      return;
    }
    const native = t.closest('[data-pjform]') || t.matches('input:not([type="checkbox"]), select');
    if (!native && mod && !event.altKey && lower === 'z') { event.preventDefault(); if (event.shiftKey) redo(page); else undo(page); return; }
    if (!native && mod && !event.altKey && lower === 'y') { event.preventDefault(); redo(page); return; }
    if (t.matches('[data-pj-title]') || t.matches('[data-pj-desc]')) {
      const last = t.matches('[data-pj-desc]');
      if ((key === 'Enter' && !event.shiftKey && !event.isComposing && !last) || (key === 'ArrowDown' && t.selectionStart === t.value.length && t.selectionEnd === t.value.length)) {
        event.preventDefault();
        if (!last) { const desc = $('[data-pj-desc]'); if (key === 'ArrowDown' && desc) { desc.focus(); return; } }
        if (!page.blocks.length) insertAfter(page, -1); else focusBlock(page.blocks[0].id);
      } else if (last && key === 'ArrowUp' && t.selectionStart === 0 && t.selectionEnd === 0) { event.preventDefault(); const title = $('[data-pj-title]'); if (title) title.focus(); }
      return;
    }
    if (F.key(event, page)) return;
    const holder = t.closest('[data-block]'); if (!holder) return;
    const id = holder.dataset.block; const index = indexOf(page, id); if (index < 0) return;
    const block = page.blocks[index];
    if (event.altKey && event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) { event.preventDefault(); moveBlock(page, index, index + (key === 'ArrowDown' ? 1 : -1)); return; }
    if (mod && lower === 'd' && !native) { event.preventDefault(); const blocks = M.duplicate(page.blocks, index); structural(page, blocks, blocks[index + 1].id, null, true); return; }
    if (mod && key === '/') { event.preventDefault(); openBlockMenu(page, id, $('.pj-handle', holder) || holder); return; }
    if (mod && key === 'Enter' && !native) { event.preventDefault(); insertAfter(page, index); return; }
    if (mod && event.shiftKey && key === 'Backspace' && !native) { event.preventDefault(); removeBlock(page, index); return; }
    if (t === holder) {
      if (key === 'ArrowUp' || key === 'ArrowDown') { event.preventDefault(); const target = page.blocks[index + (key === 'ArrowDown' ? 1 : -1)]; if (target) focusBlock(target.id, null, key === 'ArrowUp'); }
      else if (key === 'Backspace' || key === 'Delete') { event.preventDefault(); removeBlock(page, index); }
      else if (key === 'Enter') { event.preventDefault(); insertAfter(page, index); }
      return;
    }
    if (!t.matches('[data-pj-text]') || event.isComposing) return;
    const start = t.selectionStart, end = t.selectionEnd;
    if (key === 'Enter' && !event.shiftKey && !mod) {
      // Text, quotes and callouts keep typing in the same group: Enter is a new line. Lists add an item to their group.
      // An empty last line ends a quote or a callout.
      if (['quote', 'callout'].includes(block.type) && start === t.value.length && t.value.endsWith('\n')) {
        event.preventDefault(); const after = M.createBlock(); const blocks = page.blocks.slice(); blocks.splice(index, 1, M.withRich(block, RT.part(t.read(), 0, start - 1)), after); structural(page, blocks, after.id, 0); return;
      }
      if (['code', 'paragraph', 'quote', 'callout'].includes(block.type)) return;
      event.preventDefault();
      if (t.dataset.line != null) {
        const result = M.listEnter(page.blocks, index, Number(t.dataset.line), start, end);
        structural(page, result.blocks, result.focus, result.offset, false, result.line);
        return;
      }
      if (block.type === 'image' || block.type === 'bookmark') { insertAfter(page, index); return; }
      const result = M.split(page.blocks, index, start, end);
      structural(page, result.blocks, result.focus, result.offset);
    } else if (key === 'Backspace' && start === 0 && end === 0 && !mod && t.dataset.line != null) {
      event.preventDefault();
      const result = M.listBack(page.blocks, index, Number(t.dataset.line));
      if (result.blocks === page.blocks) { focusBlock(result.focus, result.offset); return; }
      structural(page, result.blocks, result.focus, result.offset, false, result.line);
    } else if (key === 'Backspace' && start === 0 && end === 0 && !mod) {
      const result = M.mergeBack(page.blocks, index);
      if (result.blocks === page.blocks && result.focus === id) return;
      event.preventDefault();
      if (result.blocks === page.blocks) focusBlock(result.focus, result.offset);
      else structural(page, result.blocks, result.focus, result.offset, false, result.line);
    } else if (key === 'Tab' && !mod && !event.altKey && M.isList(block.type)) {
      event.preventDefault(); const line = Number(t.dataset.line); const blocks = M.listLevel(page.blocks, index, line, event.shiftKey ? -1 : 1);
      if (blocks !== page.blocks) structural(page, blocks, id, start, false, line);
    } else if (key === 'ArrowUp' && !event.shiftKey && !mod && !event.altKey) edgeMove(event, page, index, t, -1);
    else if (key === 'ArrowDown' && !event.shiftKey && !mod && !event.altKey) edgeMove(event, page, index, t, 1);
    else if (key === 'Tab' && !event.shiftKey && block.type === 'code') { event.preventDefault(); t.setRangeText('  ', start, end, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  function clearDrop() { $$('.pj-block.drop-before, .pj-block.drop-after, .pj-block.dragging').forEach(el => el.classList.remove('drop-before', 'drop-after', 'dragging')); }
  function bindDrag() {
    document.addEventListener('dragstart', event => {
      const handle = event.target.closest && event.target.closest('.pj-handle'); if (!handle) return;
      const holder = handle.closest('[data-block]');
      closeMenu(); const chosen = F.picked();
      P.drag = holder.dataset.block; P.dragged = chosen.includes(P.drag) ? chosen : [P.drag];
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', '');
      event.dataTransfer.setDragImage(holder, 12, 12);
      for (const id of P.dragged) blockEl(id).classList.add('dragging');
    });
    document.addEventListener('dragover', event => {
      if (!P.drag) return;
      const holder = event.target.closest && event.target.closest('.pj-blocks [data-block]'); if (!holder) return;
      event.preventDefault();
      const rect = holder.getBoundingClientRect(); const after = event.clientY > rect.top + rect.height / 2;
      $$('.pj-block.drop-before, .pj-block.drop-after').forEach(el => { if (el !== holder) el.classList.remove('drop-before', 'drop-after'); });
      holder.classList.toggle('drop-before', !after); holder.classList.toggle('drop-after', after);
    });
    document.addEventListener('drop', event => {
      if (!P.drag) return;
      const holder = event.target.closest && event.target.closest('.pj-blocks [data-block]');
      const page = activePage(); const dragged = P.drag; P.drag = null;
      if (holder && page) {
        event.preventDefault();
        const to = indexOf(page, holder.dataset.block) + (holder.classList.contains('drop-after') ? 1 : 0); clearDrop();
        const next = to < 0 ? page.blocks : M.moveAll(page.blocks, P.dragged, to);
        if (next !== page.blocks) { reorder(page, next); if (P.dragged.length === 1) focusBlock(dragged, null, true); }
      } else clearDrop();
    });
    document.addEventListener('dragend', () => { P.drag = null; clearDrop(); });
  }

  function init(helpers) {
    document.addEventListener('scroll', event => {
      const scroller = event.target; const bar = $('.pj-tabbar');
      if (bar && scroller && scroller.nodeType === 1 && scroller.contains(bar)) bar.classList.toggle('scrolled', scroller.scrollTop > 24);
    }, true);
    H = helpers;
    const tools = { H, api, ic, page: activePage, projects: () => P.list, events: () => P.linked.events, menu: () => P.menu, indexOf, blockEl, focusBlock, structural, reorder, change, onEdge, open, flush, fit: dress, openMenu, closeMenu, refreshLinked, paintMain, paintTodo, dayLabel, today, todoCardHtml, copyMarkdown, deleteProject, projectOf, repaint: () => { const focus = captureFocus(); paint(); restoreFocus(focus); },
      openTypes: (id, anchor) => { const page = activePage(); if (page) openTypes(page, id, anchor); } };
    for (const kind of ['keydown', 'pointerdown', 'click', 'paste']) document.addEventListener(kind, () => { if (rest) writeRest(true); }, true); // before every other listener
    F.init(tools); V.init(tools); PL.init(tools);
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', repoDown);
    document.addEventListener('pointermove', repoMove);
    document.addEventListener('pointerup', repoUp);
    document.addEventListener('scroll', followMenu, true);
    bindDrag();
    let resize = 0;
    window.addEventListener('resize', () => { cancelAnimationFrame(resize); resize = requestAnimationFrame(() => { const root = $('.pj-root'); if (root) { closeMenu(); $$('textarea', root).forEach(fit); alignTodo(); } }); });
    window.addEventListener('beforeunload', flush);
  }

  window.PerflwProjects = {
    ready: () => true,
    init, load, render, mount, flush, settleAll, open, activate,
    create: () => createProject('Untitled', true),
    showHome: () => { flush(); if (P.tabs.active !== null) setTabs(M.activateTab(P.tabs, null)); },
    reset: () => { resetState(); P.user = null; },
    list: () => P.list,
    entriesFor: day => P.byDay.get(day) || [],
    hasUnsaved: () => [...P.pages.values()].some(page => page.dirty)
  };
})();
