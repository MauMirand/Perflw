'use strict';
/* Perflw renderer: Today (day, week and month), Routine, Activities, Analytics, Projects, Chat and Settings. */
(() => {
  // ───────────────────────── helpers
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const MON3 = MONTHS.map(m => m.slice(0, 3));
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const TH = window.PerflwTheme;
  const PREFS_KEY = TH.PREFS_KEY;
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayISO = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const longDate = s => { const d = parse(s); return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`; };
  const initials = name => (name || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

  const PATH = {
    calendar: '<rect x="3" y="4" width="14" height="14" rx="2"/><line x1="3" y1="9" x2="17" y2="9"/><line x1="7" y1="2" x2="7" y2="6"/><line x1="13" y1="2" x2="13" y2="6"/>',
    whim: '<path d="M15 10c0-3.314-2.686-6-6-6S3 6.686 3 10c0 2 .857 3.79 2.2 5h7.6A5.978 5.978 0 0 0 15 10zM7 17h6M10 14.5V17" transform="translate(1 0)"/>',
    folder: '<path d="M2 6a2 2 0 0 1 2-2h3.172a2 2 0 0 1 1.414.586l.828.828A2 2 0 0 0 10.828 6H16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6z"/>',
    model: '<rect x="4" y="4" width="12" height="12" rx="2.5"/><path d="M8 8h4v4H8zM10 2v2M10 16v2M2 10h2M16 10h2"/>',
    panel: '<rect x="3" y="4" width="14" height="12" rx="2"/><line x1="12" y1="4" x2="12" y2="16"/>',
    chatplus: '<path d="M3 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-4 3v-3H5a2 2 0 0 1-2-2V5z"/><path d="M10 6v4M8 8h4"/>',
    routine: '<path d="M7 9l3 3L18 4M17 11v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h9" transform="translate(1 0.5) scale(.95)"/>',
    learning: '<path d="M10 4 2 8l8 4 8-4-8-4z"/><path d="M5 10v4c0 1 2 2 5 2s5-1 5-2v-4"/><path d="M18 8v5"/>',
    activities: '<path d="M17.5 3.5a5 5 0 0 0-7 0L10 4.6l-.5-.6a5 5 0 0 0-7 7L10 18l7.5-7a5 5 0 0 0 0-7.5z"/>',
    analytics: '<path d="M2 2v16h16M6 13l3.5-5 3.5 3.5 4-6"/>',
    chat: '<path d="M3.5 4.5h13v9h-8l-4 3v-3h-1z"/>',
    home: '<circle cx="10" cy="10" r="3.2"/><path d="M10 2.6v1.7M10 15.7v1.7M2.6 10h1.7M15.7 10h1.7M4.8 4.8 6 6M14 14l1.2 1.2M15.2 4.8 14 6M6 14l-1.2 1.2"/>',
    pin: '<path d="M7 3.5h6l-.8 5 2.3 2.6H5.5L7.8 8.5z"/><path d="M10 11.1V17"/>',
    play: '<path d="M7 4.6v10.8L15.6 10z" fill="currentColor"/>',
    stop: '<rect x="6" y="6" width="8" height="8" rx="1.4" fill="currentColor"/>',
    settings: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M2.5 10h2M15.5 10h2M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
    clock: '<circle cx="10" cy="10" r="7.2"/><path d="M10 5.8V10l2.8 1.8"/>',
    plus: '<line x1="10" y1="4" x2="10" y2="16"/><line x1="4" y1="10" x2="16" y2="10"/>',
    x: '<line x1="5" y1="5" x2="15" y2="15"/><line x1="15" y1="5" x2="5" y2="15"/>',
    left: '<polyline points="12,5 7,10 12,15"/>',
    right: '<polyline points="8,5 13,10 8,15"/>',
    out: '<line x1="6" y1="14" x2="14" y2="6"/><polyline points="8,6 14,6 14,12"/>',
    down: '<polyline points="5,8 10,13 15,8"/>',
    grip: '<circle cx="7.5" cy="5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12.5" cy="5" r="1.3" fill="currentColor" stroke="none"/><circle cx="7.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="12.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="7.5" cy="15" r="1.3" fill="currentColor" stroke="none"/><circle cx="12.5" cy="15" r="1.3" fill="currentColor" stroke="none"/>',
    edit: '<path d="M13.5 3.5a1.5 1.5 0 0 1 2 2L6 15l-3 .8.8-3L13.5 3.5z"/>',
    image: '<rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.3"/><path d="m4 15 4-4 3 3 2-2 3 3"/>',
    camera: '<path d="M3 7a1.5 1.5 0 0 1 1.5-1.5h2L8 3.5h4l1.5 2h2A1.5 1.5 0 0 1 17 7v7.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z"/><circle cx="10" cy="10.5" r="2.8"/>',
    archive: '<path d="M3 4h14v4H3zM4.5 8v8h11V8M8.5 11h3"/>',
    trash: '<path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10"/>',
    send: '<path d="M3 10 17 3l-4 14-3-6z"/><path d="m10 11 7-8"/>',
    logout: '<path d="M8 3H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3M13 14l4-4-4-4M17 10H8"/>',
    user: '<circle cx="10" cy="7" r="3"/><path d="M4 17c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5"/>',
    search: '<circle cx="8.5" cy="8.5" r="5"/><line x1="13" y1="13" x2="17.5" y2="17.5"/>',
    page: '<path d="M5 2.5h7l3.5 3.5v11.5H5z"/><path d="M12 2.5V6h3.5"/>',
    undo: '<path d="M7 5 3 9l4 4"/><path d="M3 9h9a5 5 0 0 1 0 10h-2"/>',
    unarchive: '<path d="M3 4h14v4H3zM4.5 8v8h11V8M10 15v-5M7.8 12.2 10 10l2.2 2.2"/>',
    flow: '<rect x="2.5" y="3" width="5.5" height="5" rx="1.3"/><rect x="12" y="12" width="5.5" height="5" rx="1.3"/><path d="M8 5.5h4.7a2 2 0 0 1 2 2V12"/>',
    skill: '<path d="M10 2.8l1.9 4.1 4.5.5-3.4 3 1 4.4L10 12.5l-4 2.3 1-4.4-3.4-3 4.5-.5z"/>',
    agent: '<rect x="4" y="7" width="12" height="9.5" rx="2.6"/><path d="M10 7V4.4M7.6 11.2v1.3M12.4 11.2v1.3"/><circle cx="10" cy="3.4" r="1"/>'
  };
  const icon = (name, extra = '') => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${PATH[name] || ''}</svg>`;

  // ───────────────────────── preferences
  const DEFAULT_PREFS = { collapsed: false, sideWidth: 236, range: 'day', weekStart: 0, timeFormat: '12', motion: 'auto', sound: 'normal', pictures: true, theme: 'black', view: 'home', chatCat: 'work', chatOutput: true, homeLayout: null, pins: [], tones: {}, companion: { on: true }, reading: { voice: '', speed: 'normal' } };
  let prefs = { ...DEFAULT_PREFS };
  try { prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { /* storage unavailable */ }
  delete prefs.navGroups; // the folding menu groups of the earlier sidebar
  delete prefs.calView; // Calendar was a page of its own; Today now shows the day, the week and the month
  if (prefs.view === 'calendar') prefs.view = 'home';
  const RANGES = ['day', 'week', 'month'];
  if (!RANGES.includes(prefs.range)) prefs.range = 'day';
  prefs.theme = TH.clean(prefs.theme);
  const TN = window.PerflwTones;
  prefs.tones = TN.clean(prefs.tones);
  prefs.pins = Array.isArray(prefs.pins) ? prefs.pins.filter(p => p && typeof p.id === 'string' && ['subject', 'project'].includes(p.kind)) : [];
  if (!prefs.companion || typeof prefs.companion !== 'object') prefs.companion = { on: true };
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };
  // Shared motion helpers and the one "is motion allowed" check live in motion.js.
  const MO = window.PerflwMotion;
  const reduceMotion = () => MO.reduced();
  /* The whole window changes color at once, in a circle that opens from the picture that was pressed. */
  function chooseTheme(id) {
    const next = TH.clean(id); if (next === prefs.theme) return;
    prefs.theme = next; savePrefs();
    const root = document.documentElement;
    MO.change(() => {
      root.classList.add('recolor'); const theme = TH.apply(next); rerender(S.view === 'settings' ? { focus: `theme-${next}` } : {});
      window.windowControls.setMode(theme.mode).catch(() => {});
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('recolor')));
      announce(`${theme.name} theme`);
    }, { kind: 'theme', at: `#theme-${next} .theme-ring` });
  }
  function applyMotionPref() {
    document.body.classList.toggle('motion-off', prefs.motion === 'on');
    document.body.classList.toggle('motion-on', prefs.motion === 'off');
    document.body.classList.toggle('moves', !reduceMotion()); // styles that only make sense with their animation
  }
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applyMotionPref);
  const fmtTime = hhmm => {
    if (!hhmm) return '';
    const [h, m] = hhmm.split(':').map(Number);
    if (prefs.timeFormat === '24') return `${pad(h)}:${pad(m)}`;
    return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const hourLabel = h => prefs.timeFormat === '24' ? `${pad(h)}:00` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
  const clockOf = isoString => { const d = new Date(isoString); return fmtTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`); };
  const stamp = isoString => { const d = new Date(isoString); const day = iso(d); const label = day === todayISO() ? 'Today' : day === addDays(todayISO(), -1) ? 'Yesterday' : `${MON3[d.getMonth()]} ${d.getDate()}`; return `${label}, ${clockOf(isoString)}`; };

  // Agentic Automation lives in automation.js; it registers the Workflows and Agents views.
  const AF = window.PerflwAutomation || null;
  // Chat sessions (messages, live progress, model / workflow / skill controls) live in chat.js.
  const CH = window.PerflwChat && window.PerflwChat.ready() ? window.PerflwChat : null;
  // Rondo on every page, with a small chat beside it (companion.js).
  const CO = CH && window.PerflwCompanion ? window.PerflwCompanion : null;
  // Project pages (upper project tabs and the block editor) live in projects.js.
  const PJ = window.PerflwProjects || null;
  const SB = window.PerflwSchedules || null;
  const CE = window.PerflwCalendarEdit || null; const CD = window.PerflwCalendarDrag || null; // what happens to a schedule by key, menu and drag
  const CM = window.PerflwCalendarModel; const SD = window.PerflwSidebar;
  const TL = window.PerflwDayTimeline || null;
  const LN = window.PerflwLearning || null;
  // Today page card order (pure layout rules) lives in home-layout.js.
  const HL = window.PerflwHomeLayout;
  const TC = window.PerflwTodayCards; // the cards under the day and the To do column of the week

  // ───────────────────────── state
  const now = new Date();
  const S = {
    user: null, version: '',
    view: 'home', selected: iso(now), year: now.getFullYear(), month: now.getMonth(),
    items: { plan: [], whim: [], routine: [], activity: [], learning: [] },
    chats: [], archivedChats: [], showArchived: false, activeChat: null, messages: {},
    justTicked: null, editing: null, renamingChat: false, editingProfile: false, justAdded: null,
    lastToday: iso(now)
  };

  // ───────────────────────── toasts / confirm
  const TOASTS_MAX = 3;
  /* `later`: news of something that ran in the background. Nobody is interrupted by it in a round, a lesson or a lab; it is told afterwards. */
  let kept = []; let waiting = 0;
  function tellKept() { if ($('.focus-bar')) return; clearInterval(waiting); waiting = 0; const all = $('#main-page').hidden ? [] : kept.slice(-TOASTS_MAX); kept = []; for (const [message, how] of all) toast(message, how); }
  /* `action` is one offer { label, run }, `actions` several. Returns a function that takes the message away. */
  function toast(message, { error = false, action = null, actions = action ? [action] : [], timeout = 4200, later = false, one = false } = {}) {
    if (later && $('.focus-bar')) { kept.push([message, { error, actions, timeout }]); if (!waiting) waiting = setInterval(tellKept, 600); return () => {}; }
    const stack = $('#toasts');
    // The same message again replaces the old one (with an Undo only where just the last one counts: `one`); more than three at once would cover the page.
    const open = () => $$('.toast:not(.leaving)', stack);
    for (const old of open()) if (old.firstChild.textContent === String(message) && (one || (!actions.length && !old.querySelector('button')))) old.dispatchEvent(new Event('toast-drop'));
    for (const old of open().slice(0, Math.max(0, open().length - (TOASTS_MAX - 1)))) old.dispatchEvent(new Event('toast-drop'));
    const box = document.createElement('div');
    box.className = `toast${error ? ' error' : ''}`;
    box.setAttribute('role', error ? 'alert' : 'status');
    const text = document.createElement('span'); text.textContent = message; box.append(text);
    let timer;
    const close = () => { clearTimeout(timer); if (!box.classList.contains('leaving')) MO.leave(box, 'leaving', () => box.remove()); };
    const wait = ms => { clearTimeout(timer); timer = setTimeout(close, ms); };
    for (const offer of actions) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = offer.label;
      button.addEventListener('click', async () => {
        if (box.classList.contains('leaving')) return;
        close();
        try { await offer.run(); } catch { /* api() has already shown why */ }
      });
      box.append(button);
    }
    box.addEventListener('toast-drop', close);
    // Reading it or reaching for Undo keeps it open.
    for (const type of ['mouseenter', 'focusin']) box.addEventListener(type, () => clearTimeout(timer));
    for (const type of ['mouseleave', 'focusout']) box.addEventListener(type, () => wait(1600));
    stack.append(box);
    wait(timeout);
    return close;
  }
  async function api(task, quiet = false) {
    try { return await task(); }
    catch (error) {
      if (!quiet) toast(error.message || 'Something went wrong.', { error: true });
      throw error;
    }
  }
  let dropConfirm = null; // answers "no" to the question on screen
  function confirmDialog({ title, text, ok = 'Delete' }) {
    if (dropConfirm) dropConfirm(); // a second question replaces the first instead of leaving it unanswered
    return new Promise(resolve => {
      const overlay = $('#confirm-overlay');
      $('#confirm-title').textContent = title;
      $('#confirm-text').textContent = text;
      $('#confirm-ok').textContent = ok;
      overlay.hidden = false;
      const previous = document.activeElement;
      $('#confirm-cancel').focus();
      const finish = value => {
        dropConfirm = null;
        overlay.hidden = true; overlay.onclick = null; $('#confirm-ok').onclick = null; $('#confirm-cancel').onclick = null;
        document.removeEventListener('keydown', onKey, true);
        if (previous && previous.isConnected) previous.focus();
        resolve(value);
      };
      const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); finish(false); } else MO.holdTab(event, overlay); };
      document.addEventListener('keydown', onKey, true);
      dropConfirm = () => finish(false);
      $('#confirm-ok').onclick = () => finish(true);
      $('#confirm-cancel').onclick = () => finish(false);
      overlay.onclick = event => { if (event.target === overlay) finish(false); };
    });
  }

  // ───────────────────────── window chrome
  function setMaxIcon(maximized) {
    const button = $('[data-window="maximize"]');
    button.setAttribute('aria-label', maximized ? 'Restore' : 'Maximize');
    button.innerHTML = maximized
      ? '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="7" height="7" rx="1.5"/><path d="M4.5 4.5V3.8A1.3 1.3 0 0 1 5.8 2.5h4.4a1.3 1.3 0 0 1 1.3 1.3v4.4a1.3 1.3 0 0 1-1.3 1.3h-.7"/></svg>'
      : '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="9" height="9" rx="2"/></svg>';
  }
  function initWindowControls() {
    const controls = window.windowControls;
    if (!controls) { $$('.wm-btn').forEach(button => { button.hidden = true; }); return; }
    $$('[data-window]').forEach(button => button.addEventListener('click', () => {
      const action = button.dataset.window;
      if (action === 'minimize') controls.minimize();
      else if (action === 'maximize') controls.toggleMaximize().then(setMaxIcon).catch(() => {});
      else if (action === 'close') controls.close();
    }));
    $('.wm-drag').addEventListener('dblclick', () => controls.toggleMaximize().then(setMaxIcon).catch(() => {}));
    controls.onMaximizeChange(setMaxIcon);
    controls.isMaximized().then(setMaxIcon).catch(() => {});
    controls.version().then(v => { S.version = v; }).catch(() => {});
  }

  // ───────────────────────── auth scenes
  const SCENES = ['loading-page', 'login-page', 'register-page', 'profile-page', 'main-page'];
  let currentScene = 'loading-page';
  function showScene(id) {
    // Between Sign in and Create account only the form moves (sideways, in reading order); the brand panel stays.
    const swap = ['login-page', 'register-page'].includes(currentScene) && ['login-page', 'register-page'].includes(id) && currentScene !== id;
    SCENES.forEach(scene => { $(`#${scene}`).hidden = scene !== id; });
    const el = $(`#${id}`);
    el.classList.remove('auth-swap', 'from-left', 'from-right');
    if (swap) { void el.offsetWidth; el.classList.add('auth-swap', id === 'register-page' ? 'from-right' : 'from-left'); }
    currentScene = id;
    document.body.classList.toggle('is-auth', id !== 'main-page');
    const heading = $(`#${id} h1`);
    if (heading) heading.focus({ preventScroll: true });
  }
  function feedback(form, message) {
    const box = $('.form-feedback', form);
    box.textContent = message || '';
    box.hidden = !message;
    if (message) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
  }
  /* Submit buttons show a small spinner and stay disabled while the account call runs. */
  function busy(form, on) {
    form.classList.toggle('is-busy', on);
    const submit = $('[type=submit]', form); if (submit) { submit.disabled = on; submit.setAttribute('aria-busy', String(on)); }
  }
  /* Create account: the four password rules tick as they are met; the confirmation shows when it matches. */
  const PW_RULES = { length: v => v.length >= 12 && v.length <= 128, upper: v => /[A-Z]/.test(v), lower: v => /[a-z]/.test(v), number: v => /\d/.test(v) };
  function paintPasswordRules() {
    const form = $('#register-form'); if (!form) return;
    const value = form.password.value;
    $$('[data-rule]', form).forEach(li => { const met = PW_RULES[li.dataset.rule](value); li.classList.toggle('met', met); const state = $('.sr-only', li); if (state) state.textContent = met ? ', met' : ', not met'; });
    const match = $('[data-match]', form);
    const typed = form.confirmation.value;
    if (match) {
      match.classList.toggle('matches', !!typed && typed === value);
      // Mismatch shows once the typed confirmation stops being the start of the password (not while still typing it).
      const off = !!typed && !value.startsWith(typed);
      match.classList.toggle('mismatch', off);
      const hint = $('[data-mismatch]', form); if (hint) hint.hidden = !off;
    }
  }
  async function route(state) {
    S.user = state && state.user ? state.user : null;
    if (!S.user) { closeLayers(); showScene(state && state.hasAccounts === false ? 'register-page' : 'login-page'); return; }
    if (!S.user.profileCompleted) { prepareProfileForm(); showScene('profile-page'); return; }
    showScene('main-page');
    await loadWorkspace();
  }
  let pendingImage = null;
  function paintAvatar(element, image, name) {
    element.style.backgroundImage = image ? `url("${image}")` : '';
    element.textContent = image ? '' : initials(name);
  }
  function prepareProfileForm() {
    pendingImage = S.user.imageName ? { imageName: S.user.imageName, image: S.user.image } : null;
    $('#profile-name').value = S.user.displayName || '';
    $('#profile-bio').value = S.user.bio || '';
    paintAvatar($('#profile-preview'), pendingImage && pendingImage.image, S.user.displayName || S.user.email);
  }
  function bindAuth() {
    $$('.password-toggle').forEach(button => button.addEventListener('click', () => {
      const input = button.previousElementSibling;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      const label = show ? 'Hide password' : 'Show password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', label); button.title = label;
      input.focus({ preventScroll: true });
    }));
    // Caps Lock note under a password field while it has focus.
    $$('.auth-form input[type="password"]').forEach(input => {
      const hint = $('.caps-hint', input.closest('.auth-field'));
      const check = event => { if (hint && event.getModifierState) hint.hidden = !event.getModifierState('CapsLock'); };
      input.addEventListener('keydown', check); input.addEventListener('keyup', check);
      input.addEventListener('blur', () => { if (hint) hint.hidden = true; });
    });
    $('#register-form').addEventListener('input', paintPasswordRules);
    $$('.auth-form').forEach(form => form.addEventListener('input', () => { const box = $('.form-feedback', form); if (!box.hidden) feedback(form, ''); }));
    $$('[data-auth]').forEach(button => button.addEventListener('click', () => {
      const target = button.dataset.auth === 'register' ? 'register-page' : 'login-page';
      $$('.auth-scene form').forEach(form => feedback(form, ''));
      // The email typed on one form carries over to the other.
      const from = target === 'register-page' ? $('#login-email') : $('#register-email');
      const to = target === 'register-page' ? $('#register-email') : $('#login-email');
      if (from.value && !to.value) to.value = from.value;
      showScene(target);
    }));
    $('#login-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      feedback(form, ''); busy(form, true);
      try { await route(await window.account.login(form.email.value, form.password.value)); form.reset(); }
      catch (error) { feedback(form, error.message); }
      finally { busy(form, false); }
    });
    $('#register-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      feedback(form, ''); busy(form, true);
      try { await route(await window.account.register(form.email.value, form.password.value, form.confirmation.value)); form.reset(); paintPasswordRules(); }
      catch (error) { feedback(form, error.message); }
      finally { busy(form, false); }
    });
    $('#pick-image').addEventListener('click', async () => {
      const form = $('#profile-form');
      try {
        const picked = await window.account.pickImage();
        if (picked) { pendingImage = picked; paintAvatar($('#profile-preview'), picked.image, ''); }
      } catch (error) { feedback(form, error.message); }
    });
    $('#profile-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget; const submit = $('[type=submit]', form);
      feedback(form, ''); submit.disabled = true;
      try {
        const u = S.user;
        await route(await window.account.saveProfile(form.displayName.value, form.bio.value, pendingImage ? pendingImage.imageName : null, u.coverImageName || null, u.coverTheme || 'aurora', u.coverPosition || 'center 52%'));
      } catch (error) { feedback(form, error.message); }
      finally { submit.disabled = false; }
    });
  }
  /* What is still being typed is written first, as before a sign-out. False: something could not be saved, and that was said. */
  async function settled() { if (PJ && !(await PJ.settleAll())) return false; if (window.PerflwAnnotate) await window.PerflwAnnotate.flush(); return true; }
  const copyDone = focus => { S.copying = false; if (S.view === 'settings') rerender({ focus }); };
  async function saveCopy() {
    if (S.copying || !(await settled())) return; S.copying = 'save'; rerender();
    try { const made = await api(() => window.dataCopy.save()); if (made) { prefs.lastCopy = made.made; savePrefs(); toast(`Saved as “${made.name}”.`); } } catch { /* shown */ } finally { copyDone('copy-save'); }
  }
  async function takeCopyBack() {
    if (S.copying) return; S.copying = 'back'; rerender();
    try {
      const about = await api(() => window.dataCopy.choose()); if (!about) return; const when = `${longDate(iso(new Date(about.made)))} ${new Date(about.made).getFullYear()}, ${clockOf(about.made)}`;
      const yes = await confirmDialog({ title: 'Take back this copy?', ok: 'Take it back', text: `Perflw goes back to ${when}, for all accounts on this computer. What you have now is kept in its data folder. Perflw closes, starts again, and you sign in with the password of that day.${about.mine ? '' : ' Your account is NOT in this copy, so you could not sign in with it.'}` });
      if (!yes || !(await settled())) return; await api(() => window.dataCopy.restore()); toast('Perflw starts again…');
    } catch { /* shown */ } finally { copyDone('copy-restore'); }
  }
  async function logout() {
    closeLayers(); S.changingPassword = false;
    if (PJ && !(await PJ.settleAll())) return;
    // Study marks still waiting to be saved are written while the account is still signed in.
    if (window.PerflwAnnotate) await window.PerflwAnnotate.flush();
    let state;
    try { state = await window.account.logout(); }
    catch (error) { toast(error.message || 'You could not be signed out. Try again.', { error: true }); return; } // still signed in: keep the page as it is
    await route(state);
    MO.forget();
    S.items = { plan: [], whim: [], routine: [], activity: [], learning: [] }; S.chats = []; S.archivedChats = []; S.messages = {}; S.activeChat = null;
    if (AF) AF.reset();
    if (CH) CH.reset();
    if (PJ) PJ.reset();
    if (SB) SB.reset(); if (CE) CE.reset();
    if (LN) LN.reset();
  }

  // ───────────────────────── data
  async function loadWorkspace() {
    try {
      const [items, chats, archived] = await Promise.all([
        window.plannerData.items(), window.workspaceData.chats(false), window.workspaceData.chats(true)
      ]);
      S.items = { plan: [], whim: [], routine: [], activity: [], learning: [] };
      for (const item of items) S.items[item.kind].push(item);
      S.chats = chats; S.archivedChats = archived;
    } catch (error) { toast(error.message || 'Your workspace could not be loaded.', { error: true }); }
    if (PJ) { await PJ.load(S.user.id); S.items.whim = []; }
    if (SB) await SB.load();
    if (LN) await LN.load();
    S.view = Object.hasOwn(VIEWS, prefs.view) ? prefs.view : 'home';
    renderAll();
  }
  const plansFor = day => S.items.plan.filter(p => p.day === day).sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1; if (b.time) return 1;
    return a.createdAt.localeCompare(b.createdAt);
  });
  const routineDone = item => item.doneOn === todayISO();

  async function createItem(item, { focus } = {}) {
    const created = await api(() => window.plannerData.create(item));
    S.items[created.kind].push(created);
    S.justAdded = created.id;
    rerender({ focus });
    return created;
  }
  async function updateItem(id, changes) {
    const updated = await api(() => window.plannerData.update(id, changes));
    if (changes.doneOn) S.justTicked = id;
    const list = S.items[updated.kind];
    const index = list.findIndex(x => x.id === id);
    if (index >= 0) list[index] = updated;
    rerender();
    return updated;
  }
  async function removeItem(id, label = 'Item') {
    const item = Object.values(S.items).flat().find(x => x.id === id);
    if (!item) return;
    await api(() => window.plannerData.remove(id));
    S.items[item.kind] = S.items[item.kind].filter(x => x.id !== id);
    if (S.editing === id) S.editing = null;
    rerender();
    toast(`${label} removed.`, { action: { label: 'Undo', run: () => restoreItem(item) } });
  }
  async function restoreItem(item) {
    const created = await api(() => window.plannerData.create({ kind: item.kind, text: item.text, day: item.day, time: item.time, at: item.createdAt, position: item.position }));
    if (item.doneOn) {
      const updated = await api(() => window.plannerData.update(created.id, { doneOn: item.doneOn }));
      S.items[updated.kind].push(updated);
    } else S.items[created.kind].push(created);
    S.items[created.kind].sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt)); // back in its old place, as the store lists it
    rerender();
  }

  // ───────────────────────── navigation & rendering
  /* The order of the menu. A page further down comes up from below, one further up comes down from above. */
  const PAGE_ORDER = ['home', 'routine', 'activities', 'analytics', 'learning', 'whim', 'chat', 'automation', 'agents', 'skills', 'settings'];
  /* Opens a page. `before` sets up what it shows, `then` runs once it is on screen (for anything that opens on top of it).
     `how` replaces the menu movement when the page is a level deeper: { kind, lead, at }, see change() in motion.js. */
  function go(view, { focus, force = false, before = null, then = null, how = null } = {}) {
    // Leaving the Agents or Skills page with unsaved file or settings edits asks first.
    if (!force && AF && view !== S.view && (S.view === 'agents' || S.view === 'skills') && AF.hasUnsaved()) {
      confirmDialog({ title: 'Discard unsaved changes?', text: 'Your edits have not been saved.' }).then(ok => { if (ok) { AF.discardUnsaved(); go(view, { focus, force: true, before, then, how }); } });
      return;
    }
    closeLayers();
    cancelHomeDrag(true); // a Today card held mid-drag goes back without saving
    if (view === S.view && !focus && !before && !how) { if (then) then(); return; }
    if (PJ && S.view === 'whim' && view !== 'whim') PJ.flush(); // project edits stay in their tab; this only saves them
    const from = PAGE_ORDER.indexOf(S.view); const to = PAGE_ORDER.indexOf(view);
    const open = () => {
      if (SB) SB.close(); S.stretch = null;
      const arrives = view === 'home' && S.view !== 'home';
      S.view = view; S.editing = null; S.renamingChat = false; S.editingProfile = false;
      if (before) before();
      prefs.view = view; savePrefs();
      renderAll();
      $('#main-panel').scrollTop = 0;
      if (focus) focusLater(focus);
      if (then) then();
      if (arrives && SB) SB.sync();
    };
    if (from === to && !how) open(); else MO.change(open, how || { kind: from < to ? 'down' : 'up' });
  }
  function focusLater(id) { requestAnimationFrame(() => { const el = document.getElementById(id); if (el) el.focus(); }); }

  function renderAll() { const slide = paintSidebar(); renderStage(); slide(); }
  function rerender({ focus } = {}) {
    const panel = $('#main-panel');
    const active = document.activeElement;
    const restore = active && active.dataset && active.dataset.action && active.dataset.id ? `[data-action="${active.dataset.action}"][data-id="${CSS.escape(active.dataset.id)}"]` : null;
    const keep = { main: panel.scrollTop, msgs: $('.chat-messages') ? $('.chat-messages').scrollTop : null };
    const stage = $('#stage'); const rows = MO.take(stage); const strips = MO.takeStrips(stage);
    const slide = paintSidebar();
    renderStage();
    panel.scrollTop = keep.main;
    slide(); MO.settle(stage, rows); MO.settleStrips(stage, strips);
    if (focus) { const el = document.getElementById(focus); if (el) el.focus(); }
    else if (restore && !document.querySelector('[data-autofocus]')) { const el = document.querySelector(restore); if (el) el.focus(); }
  }
  function applyDynamic(root) {
    MO.fill(root);
    $$('[data-h]', root).forEach(el => { el.style.height = el.dataset.h; });
    $$('[data-x]', root).forEach(el => { el.style.left = `${el.dataset.x}%`; });
    $$('[data-w]', root).forEach(el => { el.style.width = `${el.dataset.w}%`; });
    $$('[data-lanes]:not(.tblock)', root).forEach(el => { el.style.setProperty('--lane', el.dataset.lane); el.style.setProperty('--lanes', el.dataset.lanes); });
    $$('[data-accent]', root).forEach(el => { el.style.borderLeftColor = el.dataset.accent; });
    $$('[data-dot]', root).forEach(el => { el.style.background = el.dataset.dot; });
    $$('[data-img]', root).forEach(el => { el.style.backgroundImage = el.dataset.img ? `url("${el.dataset.img}")` : ''; });
    $$('[data-bgpos]', root).forEach(el => { el.style.backgroundPosition = el.dataset.bgpos; });
  }

  // ───────────────────────── sidebar
  /* One color per subject and project (tones.js). Asking for a color gives one to anything new and saves it. */
  const keepTones = tones => { if (tones !== prefs.tones) { prefs.tones = tones; savePrefs(); } };
  const subjectIds = () => (LN ? LN.list() : []).map(s => s.id);
  const settleTones = () => { const projects = (PJ ? PJ.list() : []).map(p => p.id); keepTones(TN.assign(TN.settle(prefs.tones, subjectIds()), projects, [...subjectIds(), ...projects])); };
  function toneOf(id) {
    if (!(id in prefs.tones)) { settleTones(); keepTones(TN.assign(prefs.tones, [id])); }
    return prefs.tones[id];
  }
  const tile = s => `<span class="tile" data-tone="${toneOf(s.id)}" aria-hidden="true">${esc((String(s.name).trim()[0] || '?').toUpperCase())}</span>`;
  const dot = id => `<span class="dot" data-tone="${toneOf(id)}" aria-hidden="true"></span>`;
  /* The menu has one entry per area. Pages that belong to an area light its entry, and the open area lists its own pages below it. */
  const AREAS = { home: ['home', 'routine', 'activities', 'analytics'], learning: ['learning'], whim: ['whim'], chat: ['chat'], automation: ['automation', 'agents', 'skills'] };
  const areaOf = view => Object.keys(AREAS).find(a => AREAS[a].includes(view)) || view;
  function navItem(view, label, iconName, { tag = '', sub = false } = {}) {
    const here = S.view === view; const active = sub ? here : areaOf(S.view) === view;
    return `<button class="nav-item${sub ? ' nav-sub' : ''}${active ? ' active' : ''}" type="button" data-go="${view}"${here ? ' aria-current="page"' : ''}>${sub ? '' : icon(iconName)}<span>${esc(label)}</span>${tag ? `<small class="nav-item-tag">${esc(tag)}</small>` : ''}</button>`;
  }
  function chatRows() {
    const pool = (S.showArchived ? S.archivedChats : S.chats).filter(c => catOf(c) === chatCat());
    const archivedCount = S.archivedChats.filter(c => catOf(c) === chatCat()).length;
    return `<button class="nav-item nav-sub" type="button" data-action="new-chat"><span>New session</span>${icon('plus', 'class="nav-end"')}</button>
      ${pool.slice(0, 6).map(c => `<button class="nav-item nav-sub${S.view === 'chat' && S.activeChat === c.id ? ' active' : ''}" type="button" data-action="side-chat" data-id="${c.id}" title="${esc(c.title)}"><span class="nav-clip">${esc(c.title)}</span></button>`).join('')}
      ${pool.length > 6 ? `<p class="nav-empty">${pool.length - 6} more in Search</p>` : ''}
      ${pool.length ? '' : `<p class="nav-empty">No ${S.showArchived ? 'archived ' : ''}${esc(catLabel(chatCat()).toLowerCase())} sessions yet.</p>`}
      ${S.showArchived || archivedCount ? `<button class="nav-item nav-sub nav-quiet" type="button" data-action="side-archived"><span>${S.showArchived ? 'Back to active' : `Archived (${archivedCount})`}</span></button>` : ''}`;
  }
  /* Pinned subjects and projects first, then the ones worked on last. */
  function shortcuts() {
    const all = [
      ...(LN ? LN.list() : []).map(s => ({ kind: 'subject', id: s.id, name: s.name, at: s.updatedAt || s.createdAt || '' })),
      ...(PJ ? PJ.list() : []).map(p => ({ kind: 'project', id: p.id, name: p.name, at: p.updated_at || p.created_at || '' }))
    ];
    settleTones();
    const pinned = prefs.pins.map(p => all.find(x => x.id === p.id && x.kind === p.kind)).filter(Boolean);
    const recent = all.filter(x => !pinned.includes(x)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, Math.max(0, 4 - pinned.length));
    return { pinned, recent };
  }
  function shortcutRow(x, pinned) {
    return `<li class="side-pin" data-flip="pin-${esc(x.id)}"><button class="nav-item" type="button" data-action="${x.kind === 'subject' ? 'home-subject' : 'open-project'}" data-id="${esc(x.id)}" title="${esc(x.name)}">${x.kind === 'subject' ? tile(x) : dot(x.id)}<span class="nav-clip">${esc(x.name)}</span></button>
      <button class="icon-btn sm side-pin-btn${pinned ? ' on' : ''}" type="button" data-action="pin" data-kind="${x.kind}" data-id="${esc(x.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin'} ${esc(x.name)}" title="${pinned ? 'Unpin' : 'Pin'}">${icon('pin')}</button></li>`;
  }
  function togglePin(kind, id) {
    const on = prefs.pins.some(p => p.kind === kind && p.id === id);
    prefs.pins = on ? prefs.pins.filter(p => !(p.kind === kind && p.id === id)) : [...prefs.pins, { kind, id }];
    savePrefs();
    const body = $('#sidebar-body'); const rows = MO.take(body);
    renderSidebar();
    MO.settle(body, rows);
    const again = body.querySelector(`.side-pin-btn[data-id="${CSS.escape(id)}"]`); if (again) again.focus({ preventScroll: true });
    announce(on ? 'Unpinned.' : 'Pinned to the sidebar.');
  }
  let sidebarHtml = '';
  /* Draws the sidebar and returns the motion of its highlight, to be started once the rest of the page is written too: the page
     is then measured once instead of once per part. */
  function paintSidebar() {
    const nav = $('#sidebar'); const area = areaOf(S.view); SD.paint();
    $('.side-settings', nav).classList.toggle('active', S.view === 'settings');
    if (S.user) { paintAvatar($('#side-avatar'), S.user.image, S.user.displayName); $('#side-user').textContent = S.user.displayName || ''; }
    const { pinned, recent } = shortcuts();
    const automate = [['automation', 'Workflows', 'flow'], ['agents', 'Agents', 'agent'], ['skills', 'Skills', 'skill']];
    const html = `
      <div class="nav-list">
        <div class="nav-main">
          ${navItem('home', 'Today', 'home')}
          ${navItem('learning', 'Learning', 'learning', { tag: LN && LN.profile() !== 'study' ? LN.profile() : '' })}
          ${navItem('whim', 'Projects', 'folder')}
          ${navItem('chat', 'Chat', 'chat')}
          ${area === 'chat' ? `<div class="nav-subs" role="group" aria-label="Chat sessions">${chatRows()}</div>` : ''}
          ${navItem('automation', 'Automate', 'flow')}
          ${area === 'automation' ? `<div class="nav-subs" role="group" aria-label="Automate">${automate.map(([v, label]) => navItem(v, label, '', { sub: true })).join('')}</div>` : ''}
        </div>
        ${pinned.length + recent.length ? `<section class="side-group" aria-label="Shortcuts"><h2 class="side-label">Shortcuts</h2><ul>${pinned.map(x => shortcutRow(x, true)).join('')}${recent.map(x => shortcutRow(x, false)).join('')}</ul></section>` : ''}
      </div>`;
    const body = $('#sidebar-body');
    if (html === sidebarHtml && body.firstElementChild) return () => {}; // nothing new: keep focus and running motion
    sidebarHtml = html;
    const old = $('.nav-item.active:not(.nav-sub)', body); const from = old ? old.getBoundingClientRect() : null;
    body.innerHTML = html;
    return () => { if (from) MO.glide(body.firstElementChild, from, $('.nav-item.active:not(.nav-sub)', body)); };
  }
  function renderSidebar() { paintSidebar()(); }

  const VIEWS = {
    whim: { title: 'Projects', subtitle: 'Keep every idea and project in one place.', render: () => (PJ ? PJ.render() : '<p class="empty">Projects are unavailable.</p>'), mount: () => { if (PJ) PJ.mount(); } },
    routine: { title: 'Routine', subtitle: 'Your daily checklist. Ticks reset each day.', render: () => renderList('routine') },
    learning: { title: 'Learning', subtitle: 'Subjects you are studying.', render: () => (LN ? LN.render() : '<p class="empty">Learning is unavailable.</p>'), mount: () => { if (LN) LN.mount(); } },
    activities: { title: 'Activities', subtitle: 'Log what you did and when.', render: () => renderList('activity') },
    analytics: { title: 'Analytics', subtitle: 'A quick look at how your days are going.', render: renderAnalytics },
    chat: { title: 'Chat', subtitle: 'Conversations with their own model, workflow and skills.', render: renderChat, mount: stage => { if (CH) CH.mount(); const rondo = $('.chat-rondo .sc-who', stage); if (rondo) window.PerflwScenes.play(rondo, 'wave', { delay: 260 }); } },
    home: { title: 'Today', render: renderHome },
    settings: { title: 'Settings', subtitle: 'Manage your preferences for this workspace.', render: renderSettings },
    ...(AF ? AF.views : {})
  };
  function renderStage() {
    const stage = $('#stage'); const view = VIEWS[S.view];
    // A Today card is held or settling: repaint after the drop instead of pulling the page out from under it.
    if (homeDrag && homeDrag.lifted && S.view === 'home') { homeDrag.dirty = true; return; }
    if (S.view !== 'learning') { document.body.classList.remove('focus-study', 'focus-quiz'); if (window.PerflwDrift) window.PerflwDrift.show(false); if (window.PerflwBricks) window.PerflwBricks.close(); } // the sidebar is back, the shapes stay in Learning
    stage.innerHTML = view.render();
    if (window.PerflwPdfViewer) window.PerflwPdfViewer.sweep();
    if (view.mount) view.mount(stage);
    applyDynamic(stage);
    if (SB && S.view === 'home') SB.mount(stage);
    if (S.justAdded) { const el = stage.querySelector(`[data-id="${CSS.escape(S.justAdded)}"]`); if (el) el.classList.add('item-in'); S.justAdded = null; }
    if (S.justTicked) { const el = stage.querySelector(`.check[data-id="${CSS.escape(S.justTicked)}"]`); if (el) el.classList.add('just-ticked'); S.justTicked = null; }
    if (S.view === 'chat') { const msgs = $('.chat-messages', stage); if (msgs) msgs.scrollTop = msgs.scrollHeight; }
    if (CO) CO.sync();
    const editor = stage.querySelector('[data-autofocus]');
    if (editor) { editor.focus(); if (editor.select) editor.select(); }
  }
  const pageHead = (title, subtitle, extra = '') => `<header class="page-head"><div><h1 tabindex="-1">${esc(title)}</h1><p class="subtitle">${esc(subtitle)}</p></div>${extra}</header>`;

  // ───────────────────────── list views
  const LIST = {
    whim: { view: 'whim', input: 'New project', placeholder: 'Name a new project…', add: 'Add project', empty: 'No projects yet. Add the first one above.', label: 'Project' },
    routine: { view: 'routine', input: 'New routine step', placeholder: 'Add a routine step…', add: 'Add step', empty: 'No routine steps yet.', label: 'Routine step' },
    activity: { view: 'activities', input: 'New activity', placeholder: 'What did you just do?', add: 'Log it', empty: 'Nothing logged yet.', label: 'Activity' }
  };
  function listRow(kind, item) {
    const cfg = LIST[kind];
    if (S.editing === item.id) {
      return `<form class="row" data-form="edit-item" data-id="${item.id}"><input class="field" name="text" maxlength="500" value="${esc(item.text)}" aria-label="Edit ${esc(cfg.label.toLowerCase())}" data-autofocus><button class="btn btn-sm" type="submit">Save</button><button class="btn btn-sm btn-ghost" type="button" data-action="cancel-edit">Cancel</button></form>`;
    }
    const done = kind === 'routine' && routineDone(item);
    const meta = kind === 'whim' ? stamp(item.createdAt) : kind === 'activity' ? clockOf(item.createdAt) : '';
    return `<div class="row${done ? ' done' : ''}" data-id="${item.id}" data-flip="${item.id}">
      ${kind === 'routine' ? `<input type="checkbox" class="check" data-action="toggle-${kind}" data-id="${item.id}" aria-label="Mark “${esc(item.text)}” done" ${done ? 'checked' : ''}>` : ''}
      <span class="row-text">${esc(item.text)}</span>
      ${meta ? `<span class="row-meta">${esc(meta)}</span>` : ''}
      <span class="row-actions">
        <button class="icon-btn" type="button" data-action="edit" data-id="${item.id}" aria-label="Edit “${esc(item.text)}”" title="Edit">${icon('edit')}</button>
        <button class="icon-btn" type="button" data-action="remove" data-id="${item.id}" data-label="${cfg.label}" aria-label="Remove “${esc(item.text)}”" title="Remove">${icon('x')}</button>
      </span>
    </div>`;
  }
  function renderList(kind) {
    const cfg = LIST[kind];
    const view = VIEWS[cfg.view];
    let items = S.items[kind].slice();
    if (kind !== 'routine') items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else items.sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
    let body = '';
    if (!items.length) body = `<p class="empty">${esc(cfg.empty)}</p>`;
    else if (kind === 'activity') {
      let lastDay = null;
      for (const item of items) {
        const day = iso(new Date(item.createdAt));
        if (day !== lastDay) {
          lastDay = day;
          const label = day === todayISO() ? 'Today' : day === addDays(todayISO(), -1) ? 'Yesterday' : longDate(day);
          body += `<div class="group-label">${esc(label)}</div>`;
        }
        body += listRow(kind, item);
      }
    } else body = items.map(item => listRow(kind, item)).join('');
    let progress = '';
    if (kind === 'routine' && items.length) {
      const done = items.filter(routineDone).length;
      progress = `<div class="progress lg" aria-label="${done} of ${items.length} routine steps done today"><div class="progress-track"><div class="progress-fill" data-pct="${Math.round(done / items.length * 100)}" data-bar="routine"></div></div><span>${done} of ${items.length} done today</span></div>`;
    }
    return `${pageHead(view.title, view.subtitle)}
      <div class="list-wrap">
        <form class="add-row" data-form="list" data-kind="${kind}">
          <input class="field" id="list-input" name="text" maxlength="500" aria-label="${esc(cfg.input)}" placeholder="${esc(cfg.placeholder)}" autocomplete="off">
          <button class="btn" type="submit">${esc(cfg.add)}</button>
        </form>
        ${progress}
        ${body}
      </div>`;
  }


  // ───────────────────────── analytics
  function renderAnalytics() {
    const view = VIEWS.analytics;
    const today = todayISO();
    const routine = S.items.routine;
    const rDone = routine.filter(routineDone).length;
    const monthPlans = S.items.plan.filter(p => { const d = parse(p.day); return d.getFullYear() === new Date().getFullYear() && d.getMonth() === new Date().getMonth(); });
    const monthDone = monthPlans.filter(p => p.doneOn).length;
    const stats = [
      { label: 'Routine today', value: routine.length ? `${Math.round(rDone / routine.length * 100)}%` : '—', sub: routine.length ? `${rDone} of ${routine.length} steps` : 'No steps yet' },
      { label: 'Activities logged', value: S.items.activity.length, sub: `${S.items.activity.filter(a => iso(new Date(a.createdAt)) === today).length} today` },
      { label: `Plans in ${MON3[new Date().getMonth()]}`, value: monthPlans.length, sub: `${monthDone} completed` },
      { label: 'Projects', value: PJ ? PJ.list().length : 0, sub: 'Ideas and projects kept' }
    ];
    const series = (count) => Array.from({ length: 7 }, (_, i) => {
      const day = addDays(today, i - 6);
      return { day, label: i === 6 ? 'Today' : DAYS[parse(day).getDay()].slice(0, 3), value: count(day) };
    });
    const bars = list => {
      const max = Math.max(0, ...list.map(b => b.value));
      return `<div class="bars" role="img" aria-label="${esc(list.map(b => `${b.label}: ${b.value}`).join(', '))}">${list.map(b => `<div class="bar-col"><span class="bar-value">${b.value}</span><div class="bar${b.day === today ? ' today' : ''}" data-h="${max ? Math.max(4, Math.round(b.value / max * 160)) : 4}px"></div><span class="bar-label">${b.label}</span></div>`).join('')}</div>`;
    };
    const acts = series(day => S.items.activity.filter(a => iso(new Date(a.createdAt)) === day).length);
    const plansDone = series(day => S.items.plan.filter(p => p.day === day && p.doneOn).length);
    const plansTotal = series(day => S.items.plan.filter(p => p.day === day).length);
    const weekTotal = plansTotal.reduce((t, b) => t + b.value, 0); const weekDone = plansDone.reduce((t, b) => t + b.value, 0);
    return `${pageHead(view.title, view.subtitle)}
      <div class="stats">${stats.map(s => `<div class="stat"><span class="stat-label">${esc(s.label)}</span><span class="stat-value">${esc(s.value)}</span><span class="stat-sub">${esc(s.sub)}</span></div>`).join('')}</div>
      <section class="chart-card" aria-label="Activities in the last 7 days"><h2 class="section-title">Activities logged, last 7 days</h2>${bars(acts)}</section>
      <section class="chart-card" aria-label="Plans completed in the last 7 days">
        <div class="chart-head"><h2 class="section-title">Plans completed, last 7 days</h2><span class="stat-sub">${weekDone} of ${weekTotal} planned</span></div>
        ${bars(plansDone)}
      </section>`;
  }

  // ───────────────────────── Today: one page for the day, the week and the month
  /* prefs.range says how much time the page shows, S.selected is the day it stands on. The head is the same for all three:
     where in time this is, the headline and the switch. A day shows its hours as one line with the to-dos below; the week and
     the month only show time, and every day in them opens as a day. */
  const LINK_KIND = { schedule: 'Schedule', task: 'Task', milestone: 'Milestone', deadline: 'Deadline' };
  const THEME_TONE = { 'light-blue': 10, gold: 5, 'maroon-red': 4 }; // without a subject or project a schedule is gray, the last color a subject gets
  // Project records for a day. They are read from the project tables, never copied into plans.
  const linkedFor = day => (PJ ? PJ.entriesFor(day) : []);
  const hhmmOf = minutes => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const daysFrom = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  function weekDays(day = S.selected) {
    const sel = parse(day);
    const start = addDays(day, -((sel.getDay() - prefs.weekStart + 7) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  const monthDays = () => Array.from({ length: new Date(S.year, S.month + 1, 0).getDate() }, (_, i) => iso(new Date(S.year, S.month, i + 1)));
  const daysShown = () => (prefs.range === 'month' ? monthDays() : prefs.range === 'week' ? weekDays() : [S.selected]);
  function rangeTitle() {
    if (prefs.range === 'month') return `${MONTHS[S.month]} ${S.year}`;
    if (prefs.range === 'day') return longDate(S.selected);
    const days = weekDays(); const a = parse(days[0]); const b = parse(days[6]);
    // The year only shows when it is not this one.
    const year = b.getFullYear() === new Date().getFullYear() ? '' : `, ${b.getFullYear()}`;
    return a.getMonth() === b.getMonth() ? `${MONTHS[a.getMonth()]} ${a.getDate()} to ${b.getDate()}${year}` : `${MON3[a.getMonth()]} ${a.getDate()} to ${MON3[b.getMonth()]} ${b.getDate()}${year}`;
  }
  /* How far the page is from today: 0 is this day, week or month. */
  function rangeOffset() {
    const now = parse(todayISO());
    if (prefs.range === 'month') return (S.year - now.getFullYear()) * 12 + S.month - now.getMonth();
    if (prefs.range === 'week') return Math.round(daysFrom(weekDays(todayISO())[0], weekDays()[0]) / 7);
    return daysFrom(todayISO(), S.selected);
  }
  function rangeWhen(n = rangeOffset()) {
    const unit = prefs.range;
    if (unit === 'day' && Math.abs(n) <= 1) return n === 0 ? longDate(S.selected) : n > 0 ? 'Tomorrow' : 'Yesterday';
    if (Math.abs(n) <= 1) return `${n === 0 ? 'This' : n > 0 ? 'Next' : 'Last'} ${unit}`;
    return n > 0 ? `In ${n} ${unit}s` : `${-n} ${unit}s ago`;
  }
  /* What a stretch of days holds, in one sentence. */
  function rangeSum(days) {
    const schedules = SB ? days.reduce((n, day) => n + SB.on(day).length, 0) : 0;
    const open = days.reduce((n, day) => n + todosFor(day).filter(r => r.tick && !r.done).length, 0);
    const parts = [schedules && plural(schedules, 'schedule'), open && `${plural(open, 'thing')} to do`].filter(Boolean);
    return parts.length ? `${parts.join(', ')}.` : 'Nothing planned yet.';
  }
  function selectDate(day) {
    const d = parse(day);
    S.selected = day; S.year = d.getFullYear(); S.month = d.getMonth(); S.editing = null; S.calFocus = null;
  }
  /* The parts of the page that move when another day, week or month opens. The arrows and the switch stay where they are. */
  const timeParts = () => ($('#main-panel').scrollTop ? { page: '#main-panel' } : { page: '.time-body', head: '.today-title' });
  const dayMark = day => `.time-body :is(.wk-row, .cell)[data-day="${CSS.escape(day)}"]`; // a day inside the week or the month
  /* `quiet` turns the page without the movement: something is being dragged across it. */
  function shiftPeriod(direction, quiet = false) {
    const turn = quiet ? work => work() : MO.change;
    turn(() => {
      if (prefs.range === 'month') {
        const first = new Date(S.year, S.month + direction, 1); const now = parse(todayISO());
        // A new month stands on today when today is in it, otherwise on its 1st (not on the same day number).
        selectDate(now.getMonth() === first.getMonth() && now.getFullYear() === first.getFullYear() ? todayISO() : iso(first));
      } else selectDate(addDays(S.selected, direction * (prefs.range === 'week' ? 7 : 1)));
      rerender(); announce(rangeTitle());
    }, { kind: direction > 0 ? 'next' : 'prev', parts: timeParts() });
  }
  /* Day, week and month are levels: a day opens out of its place in the week or month and closes back into it. */
  function showRange(range, day = S.selected, then = null) {
    if (range === prefs.range && day === S.selected && !then) return;
    const deeper = RANGES.indexOf(range) < RANGES.indexOf(prefs.range); const same = range === prefs.range;
    MO.change(() => {
      selectDate(day); if (range !== prefs.range) S.stretch = null; prefs.range = range; savePrefs();
      if (then) then();
      $('#main-panel').scrollTop = 0; rerender(); announce(rangeTitle());
    }, same ? { kind: 'next', parts: timeParts() } : { kind: deeper ? 'in' : 'out', parts: timeParts(), at: dayMark(day),
      box: range === 'day' ? { from: dayMark(day), to: '.day-line' } : prefs.range === 'day' ? { from: '.day-line', to: dayMark(day) } : null });
  }
  function goToday() {
    const n = rangeOffset(); if (!n) { showRange('day', todayISO()); return; }
    MO.change(() => { selectDate(todayISO()); rerender(); }, { kind: n < 0 ? 'next' : 'prev', parts: timeParts() });
  }
  /* Opens the page on a day and marks the linked project record (schedule, task, milestone or deadline) there. */
  function openDay(day, ref = null) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day || '')) return;
    if (S.view === 'home') { showRange('day', day, () => { S.calFocus = ref; }); return; }
    go('home', { before: () => { selectDate(day); S.calFocus = ref; prefs.range = 'day'; } });
  }

  /* A schedule takes the color of its project, else of the subject it is named after, else of its own theme. */
  function eventTone(e) {
    const picked = TN.picked(e.theme); if (picked) return picked; // chosen for this schedule
    if (e.project_id) return toneOf(e.project_id);
    const title = String(e.title || '').toLowerCase();
    const subject = LN && LN.list().find(x => x.name && title.includes(x.name.toLowerCase()));
    return subject ? toneOf(subject.id) : THEME_TONE[e.theme] || 10;
  }
  /* Everything on a day that has a time: schedules (with a length) and timed plans, tasks and milestones (moments). */
  function timedItems(day) {
    const items = [];
    if (SB) for (const e of SB.on(day)) items.push({ id: e.id, title: e.title, ...SB.spanOf(e), tone: eventTone(e) });
    for (const p of plansFor(day)) if (p.time) items.push({ id: p.id, title: p.text, start: TL.minutesOf(p.time), end: null, done: !!p.doneOn, tone: 0 });
    for (const e of linkedFor(day)) if (e.time && e.kind !== 'schedule') items.push({ id: e.id, title: e.title, start: TL.minutesOf(e.time), end: null, done: !!e.done, tone: toneOf(e.projectId) });
    return items.filter(x => x.start != null);
  }
  const checkable = e => e.kind === 'task' || e.kind === 'milestone';
  function todosFor(day) {
    const rows = [
      ...plansFor(day).map(p => ({ plan: p, id: p.id, title: p.text, time: p.time || '', done: !!p.doneOn, tick: true })),
      ...linkedFor(day).filter(e => e.kind !== 'schedule').map(e => ({ entry: e, id: e.id, title: e.title, time: e.time || '', done: !!e.done, tick: checkable(e) }))
    ];
    // Open things first, the timed ones in time order; what is done moves below.
    return rows.map((r, i) => ({ r, i })).sort((a, b) => a.r.done - b.r.done || (a.r.time ? 0 : 1) - (b.r.time ? 0 : 1) || a.r.time.localeCompare(b.r.time) || a.i - b.i).map(x => x.r);
  }
  function rightNow(today) {
    const open = todosFor(today).filter(r => r.tick && !r.done).length;
    return TL.rightNow(timedItems(today), nowMinutes(), { open, clock: m => fmtTime(hhmmOf(m)) });
  }
  function focusButton() {
    const running = SB && SB.timerRunning();
    return running
      ? `<button class="btn btn-quiet focus-btn running" type="button" data-action="focus-stop" title="Stop the timer and keep the time">${icon('stop')}<span>Stop focus</span><span class="focus-time" data-focus-time>${esc(SB.elapsed())}</span></button>`
      : `<button class="btn focus-btn" type="button" data-action="focus-start" title="Start a timer for what is going on now">${icon('play')}<span>Start focus</span></button>`;
  }
  function todayHead() {
    const range = prefs.range; const away = rangeOffset() !== 0; const now = range === 'day' && !away ? rightNow(S.selected) : null;
    const pill = (name, label) => `<button class="toggle-pill${range === name ? ' active' : ''}" type="button" data-action="range" data-value="${name}" aria-pressed="${range === name}">${label}</button>`;
    return `<header class="today-head">
        <div class="today-when"><button class="icon-btn" type="button" data-action="time-prev" aria-label="Previous ${range}">${icon('left')}</button><span class="today-date">${esc(rangeWhen())}</span><button class="icon-btn" type="button" data-action="time-next" aria-label="Next ${range}">${icon('right')}</button>${away ? '<button class="t-link" type="button" data-action="time-today">Back to today</button>' : ''}</div>
        <div class="today-title"><h1 tabindex="-1">${esc(now ? now.title : rangeTitle())}</h1><p class="today-next">${esc(now ? now.line : rangeSum(daysShown()))}</p></div>
        <div class="today-actions"><div class="toggle-track" role="group" aria-label="Show">${pill('day', 'Day')}${pill('week', 'Week')}${pill('month', 'Month')}</div>
          <button class="icon-btn today-add" type="button" data-action="time-new" aria-label="New schedule" title="New schedule">${icon('plus')}</button>
          ${SB && (now || SB.timerRunning()) ? focusButton() : ''}</div>
      </header>`;
  }

  // ── the day
  const nowPill = minutes => `<span class="now-pill">${esc(fmtTime(hhmmOf(minutes)).replace(/ [AP]M$/, ''))}</span><span class="sr-only">Now</span>`;
  const hourSlots = (day, ax) => Array.from({ length: ax.to - ax.from }, (_, i) => ax.from + i).map(h => `<div class="slot" role="button" tabindex="-1" data-action="tslot" data-day="${day}" data-time="${pad(h)}:00" aria-label="Add a schedule at ${hourLabel(h)} on ${esc(longDate(day))}"></div>`).join('');
  const hourMarks = (ax, room) => TL.ticks(ax, room).map(t => `<span data-x="${t.at}">${hourLabel(t.hour)}</span>`).join('');
  /* The whole hours a set of days needs, so that every schedule (and the running timer) fits. */
  function hoursOf(days, from, to) {
    const today = todayISO(); const here = days.includes(today); const live = SB && here ? SB.liveOn(today) : null;
    const timed = days.flatMap(day => timedItems(day)); if (live) timed.push(SB.spanOf(live)); const more = S.stretch || { from: 24, to: 0 };
    return TL.axis(timed, { from: Math.min(from, more.from), to: Math.max(to, more.to), now: here ? nowMinutes() : null });
  }
  /* One more hour at the beginning (-1) or the end (1) of the lines, until the page is left. False when the day has no more. */
  function stretchHours(way, by = 1) {
    const line = $('.time-body .tg-col'); if (!line) return false; const at = { from: Number(line.dataset.from), to: Number(line.dataset.to) };
    const next = way < 0 ? { ...at, from: Math.max(0, at.from - by) } : { ...at, to: Math.min(24, at.to + by) }; if (next.from === at.from && next.to === at.to) return false;
    S.stretch = next; rerender(); return true;
  }
  const hourMore = (way, ax) => ((way < 0 ? ax.from > 0 : ax.to < 24) ? `<button class="hr-more ${way < 0 ? 'before' : 'after'}" type="button" data-action="hours" data-value="${way}" aria-label="Show ${way < 0 ? 'earlier' : 'later'} hours" title="${way < 0 ? 'Earlier' : 'Later'} hours">${icon(way < 0 ? 'left' : 'right')}</button>` : '');
  /* The day as one line. Schedules are blocks at their real length, a dot is a to-do with a time and the lilac mark is now.
     Click an hour for a schedule of one hour, or drag across for any length (schedule-blocks.js). */
  function dayLine(day) {
    const today = day === todayISO(); const now = nowMinutes(); const ax = hoursOf([day], 8, 20);
    const dots = timedItems(day).filter(i => i.end == null).map(i => `<i class="dl-dot${i.done ? ' done' : ''}" data-todo="${esc(i.id)}" data-tone="${i.tone}" data-x="${TL.place(i.start, ax)}" title="${esc(`${i.title}, ${fmtTime(hhmmOf(i.start))}`)}"></i>`).join('');
    return `<section class="day-line" aria-label="${today ? 'Your day' : esc(longDate(day))} from ${hourLabel(ax.from)} to ${hourLabel(ax.to % 24)}"><div class="dl-in">
        <div class="tg-hours dl-track" data-day="${day}">${hourSlots(day, ax)}${SB ? SB.rowHtml(day, ax) : ''}
          <div class="dl-base" aria-hidden="true">${today ? `<span data-w="${TL.place(now, ax)}"></span>` : ''}${dots}</div>
          ${today ? `<div class="dl-now" data-x="${TL.place(now, ax)}">${nowPill(now)}</div>` : ''}</div>
        <div class="dl-hours"><div aria-hidden="true">${hourMarks(ax, 12)}</div>${hourMore(-1, ax)}${hourMore(1, ax)}</div>
      </div></section>`;
  }
  function todoRow(r) {
    if (S.editing === r.id) return `<li class="t-todo"><form class="t-edit" data-form="edit-plan" data-id="${esc(r.id)}">
        <input class="field" name="text" maxlength="500" value="${esc(r.title)}" aria-label="To-do" data-autofocus><input class="field field-time" name="time" type="time" value="${esc(r.time)}" aria-label="Time">
        <button class="btn btn-sm btn-quiet" type="submit">Save</button></form></li>`;
    const time = r.time ? `<span class="t-todo-time">${esc(fmtTime(r.time))}</span>` : r.tick ? '' : `<span class="t-todo-time">${LINK_KIND[r.entry.kind]}</span>`;
    return `<li class="t-todo${r.done ? ' done' : ''}${r.entry ? ' td-proj' : ''}${r.entry && S.calFocus === r.id ? ' focus' : ''}" ${r.entry ? `data-ref="${esc(r.id)}"` : `data-id="${esc(r.id)}"`} data-todo="${esc(r.id)}" data-flip="${esc(r.id)}">
        ${r.tick ? `<input type="checkbox" class="check" ${r.entry ? `data-action="toggle-linked" data-kind="${r.entry.kind}"` : 'data-action="toggle-plan"'} data-id="${esc(r.id)}" aria-label="Mark “${esc(r.title)}” done" ${r.done ? 'checked' : ''}>` : `<span class="td-ic" aria-hidden="true">${icon('calendar')}</span>`}
        ${r.plan ? `<button class="t-todo-text" type="button" data-action="edit" data-id="${esc(r.id)}" title="Click to edit">${esc(r.title)}</button>` : `<span class="t-todo-text">${esc(r.title)}<button class="td-from" type="button" data-action="open-project" data-id="${esc(r.entry.projectId)}" title="Open project">${dot(r.entry.projectId)}${esc(r.entry.project)}</button></span>`}
        ${time}${r.plan ? `<button class="icon-btn sm t-todo-x" type="button" data-action="remove" data-id="${esc(r.id)}" data-label="To-do" aria-label="Remove “${esc(r.title)}”" title="Remove">${icon('x')}</button>` : ''}
      </li>`;
  }
  function renderDay() {
    const day = S.selected; const today = day === todayISO();
    // Learning and the routine belong to today; another day only has its own to-dos.
    if (!today) return `${dayLine(day)}<div class="today-cols single">${TC.todo(day, false)}</div>`;
    return `${dayLine(day)}
      <p id="home-move-hint" class="sr-only">Arrow keys change the place of this column. Moves save at once.</p>
      <div class="today-cols">${TC.columns(HL.normalize(prefs.homeLayout), day)}</div>${HL.isDefault(prefs.homeLayout) ? '' : HOME_RESET}`;
  }
  const lastSubjects = () => (LN ? LN.list().slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).slice(0, 3) : []);

  // ── the week and the month
  /* Seven rows, one per day, with the hours running across. The hours fit what is planned (8 AM to 5 PM or more). */
  function renderWeek() {
    const days = weekDays(); const today = todayISO(); const now = nowMinutes(); const ax = hoursOf(days, 8, 17);
    const row = day => {
      const d = parse(day); const on = day === today;
      return `<div class="wk-row${on ? ' today' : ''}" data-day="${day}">
          <button class="wk-day" type="button" data-action="open-day" data-day="${day}" aria-label="Open ${esc(longDate(day))}"><strong>${DAYS[d.getDay()]}</strong><span>${on ? 'Today' : `${MONTHS[d.getMonth()]} ${d.getDate()}`}</span></button>
          <div class="wk-lane">${hourSlots(day, ax)}${SB ? SB.rowHtml(day, ax) : ''}${on ? `<div class="wk-now" data-x="${TL.place(now, ax)}">${nowPill(now)}</div>` : ''}</div>
          ${TC.weekCell(day, S.weekAdd === day)}
        </div>`;
    };
    return `<div class="wk"><div class="wk-head"><span></span><div class="wk-hours"><div aria-hidden="true">${hourMarks(ax, window.innerWidth < 1180 ? 6 : 12)}</div>${hourMore(-1, ax)}${hourMore(1, ax)}</div>${TC.weekHead(days)}</div>
      <div class="tg-hours wk-rows">${days.map(row).join('')}</div></div>`;
  }
  /* A click on a day opens it. Its schedules show by name and can be opened or dragged to another day; what else is planned is one number. */
  function renderMonth() {
    const offset = (new Date(S.year, S.month, 1).getDay() - prefs.weekStart + 7) % 7; const today = todayISO();
    const weeks = Math.ceil((offset + monthDays().length) / 7);
    const cells = Array.from({ length: weeks * 7 }, (_, i) => {
      const d = new Date(S.year, S.month, 1 - offset + i); const day = iso(d);
      const events = SB ? SB.eventsFor(day) : []; const shown = events.length > 3 ? 2 : 3; const open = todosFor(day).filter(r => !r.done).length; const more = events.length - shown;
      const foot = [more > 0 && `+${more} more`, open && `${open} to do`].filter(Boolean).join(', ');
      const cls = ['cell', d.getMonth() !== S.month && 'outside', day === today && 'today', day === S.selected && 'selected'].filter(Boolean).join(' ');
      const says = [longDate(day), events.length && plural(events.length, 'schedule'), open && `${open} to do`].filter(Boolean).join(', ');
      return `<div class="${cls}" data-action="open-day" data-day="${day}"><div class="cell-top"><button class="cell-num" type="button" data-action="open-day" data-day="${day}" aria-label="${esc(says)}">${d.getDate()}</button><button class="cell-add" type="button" tabindex="-1" data-action="tslot" data-day="${day}" aria-label="New schedule on ${esc(longDate(day))}" title="New schedule">${icon('plus')}</button></div>
        ${events.slice(0, shown).map(e => `<button class="cell-ev" type="button" data-action="tslot" data-ev="${esc(e.id)}" data-tone="${eventTone(e)}" title="${esc(`${e.title}, ${e.when}`)}">${esc(e.title)}</button>`).join('')}${foot ? `<span class="cell-foot">${foot}</span>` : ''}</div>`;
    });
    return `<div class="dow-row" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<div class="dow">${DAYS[(i + prefs.weekStart) % 7].slice(0, 3)}</div>`).join('')}</div>
      <div class="month-grid">${cells.join('')}</div>`;
  }
  function renderHome() {
    const body = prefs.range === 'month' ? renderMonth() : prefs.range === 'week' ? renderWeek() : renderDay();
    return `<div class="today-page range-${prefs.range}">${todayHead()}<div class="time-body">${body}</div></div>`;
  }
  /* The headline and the now mark follow the clock without touching the lists. */
  function refreshToday() {
    const page = $('.today-page'); if (!page || S.view !== 'home' || homeDrag || (SB && SB.isOpen()) || (CD && CD.active())) return;
    const put = (old, html) => { if (!old || old.contains(document.activeElement)) return; old.outerHTML = html; };
    const line = $('.day-line', page); const left = line ? line.scrollLeft : 0;
    put($('.today-head', page), todayHead());
    if (line) put(line, dayLine(S.selected)); else if (prefs.range === 'week') put($('.wk', page), renderWeek());
    applyDynamic(page); if (SB) SB.mount(page);
    const next = $('.day-line', page); if (next) next.scrollLeft = left;
  }
  /* Start focus: a timer named after the running schedule, else the next open to-do. With nothing to name it, the timer panel asks. */
  async function startFocus() {
    if (!SB) return;
    const today = todayISO(); const at = rightNow(today);
    const event = at.kind === 'running' ? SB.events().find(e => e.id === at.item.id) : null;
    const next = event ? null : todosFor(today).find(r => r.tick && !r.done);
    if (!event && !next) { SB.toggleTimer(); return; }
    const started = await SB.startFocus(event ? { title: event.title, projectId: event.project_id || null } : { title: next.title, projectId: next.entry ? next.entry.projectId : null });
    if (started) toast(`Focus on “${event ? event.title : next.title}” started.`);
  }

  /* The to-do with this id on the days that are shown, whether it is a plan or belongs to a project. */
  function todoById(id) {
    const plan = S.items.plan.find(p => p.id === id); if (plan) return { id, kind: 'plan', title: plan.text, day: plan.day, time: plan.time || null };
    for (const day of daysShown()) { const e = linkedFor(day).find(x => x.id === id && x.kind !== 'schedule'); if (e) return { id, kind: e.kind, title: e.title, projectId: e.projectId, day, time: null }; }
    return null;
  }
  async function setTodo(id, { day, time }) {
    if (S.items.plan.some(p => p.id === id)) { await updateItem(id, { day, time }); return; }
    const task = (await api(() => window.workspaceData.tasks())).find(t => t.id === id); if (!task) return;
    const due = task.due_at ? new Date(task.due_at) : null; // the hour of the deadline stays
    await api(() => window.workspaceData.updateTask(id, { title: task.title, priority: task.priority, dueAt: CM.stampOf(day, due ? due.getHours() * 60 + due.getMinutes() : 720) }));
    await PJ.load(S.user.id); if (S.view === 'home') rerender();
  }
  /* What the calendar's own files need from this page. */
  const calendarTools = () => ({ api, toast, fmtTime, announce, todo: todoById, setTodo, repaint: () => rerender(), swallowClick, selected: () => S.selected, range: () => prefs.range, stretch: stretchHours,
    onTime: () => S.view === 'home' && !!S.user, shows: day => S.view === 'home' && !!$(`.time-body [data-day="${day}"], .time-body [data-sb-day="${day}"]`),
    free: () => !homeDrag && !dropConfirm && !(CD && CD.active()) && $('#search-overlay').hidden && $('#account-menu').hidden && !document.body.classList.contains('is-auth'),
    show: range => showRange(range), today: goToday, shift: (way, quiet) => { shiftPeriod(way, quiet); return true; }, projectsChanged: async () => { if (PJ && S.user) await PJ.load(S.user.id); } });

  // ───────────────────────── Today columns: pointer drag, keyboard moves, reset
  // Columns are moved in place (no page repaint) and the new order is saved per device in prefs.homeLayout.
  const HOME_RESET = '<button class="t-link today-reset" type="button" data-action="home-reset">Reset layout</button>';
  const HOME_TITLES = { todo: 'To do', learn: 'Continue learning', routine: 'Routine' };
  const HOME_EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';
  const HOME_SKIP = 'button:not(.t-grip), a, input, select, textarea, label, [contenteditable="true"]';
  let homeDrag = null;
  const homeRects = new WeakMap(); // settled layout boxes, read while siblings are still sliding

  function announce(message) {
    const live = $('#sr-live'); if (!live) return;
    live.textContent = '';
    setTimeout(() => { live.textContent = message; }, 40);
  }
  const homeCols = () => $('.today-page .today-cols');
  const isCard = el => !!(el && el.dataset && el.dataset.card && !el.classList.contains('t-lifted'));
  /* Keeps the Reset link in step with the saved order. */
  function syncHomeChrome() {
    if (homeDrag) return;
    const box = $('.today-actions'); if (!box) return;
    const link = box.querySelector('[data-action="home-reset"]'); const plain = HL.isDefault(prefs.homeLayout);
    if (plain && link) link.remove();
    else if (!plain && !link) box.insertAdjacentHTML('afterbegin', HOME_RESET);
  }
  /* FLIP: record boxes, change the order, then slide every column from its old box to its new one. */
  function flipHome(mutate) {
    const today = $('.today-page'); if (!today) { mutate(); return; }
    const pick = () => $$('[data-card]:not(.t-lifted), .t-ph', today);
    const first = new Map(pick().map(el => [el, el.getBoundingClientRect()]));
    first.forEach((_, el) => el.getAnimations().forEach(a => { if (a.id === 'home-flip') a.cancel(); }));
    mutate();
    syncHomeChrome();
    const scroll = $('#main-panel').scrollTop;
    for (const el of pick()) {
      const last = el.getBoundingClientRect();
      homeRects.set(el, { rect: last, scroll });
      const f = first.get(el);
      if (!f || reduceMotion()) continue;
      const dx = f.left - last.left; const dy = f.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: HOME_EASE }).id = 'home-flip';
    }
  }
  /* The box a column will rest in, ignoring a slide still in progress. */
  function layoutRect(el) {
    const sliding = el.getAnimations().some(a => a.id === 'home-flip' && a.playState === 'running');
    const cached = homeRects.get(el);
    if (!sliding || !cached) return el.getBoundingClientRect();
    const dy = cached.scroll - $('#main-panel').scrollTop;
    const r = cached.rect;
    return { left: r.left, right: r.right, width: r.width, height: r.height, top: r.top + dy, bottom: r.bottom + dy };
  }
  const nextCard = el => { let n = el.nextElementSibling; while (n && !isCard(n)) n = n.nextElementSibling; return n; };
  /* Where the held column would land under the pointer. 8px of slack stops the order flickering at a boundary. */
  function homeTarget(x, y) {
    const box = homeCols(); const area = box.getBoundingClientRect();
    if (y < area.top - 60 || y > area.bottom + 120 || x < area.left - 60 || x > area.right + 60) return null;
    const cards = [...box.children].filter(isCard);
    for (const card of cards) {
      const r = layoutRect(card);
      const slack = homeDrag.ph.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING ? 8 : -8;
      if (y > r.bottom && r.bottom < area.bottom - 1) continue; // an earlier row of a wrapped layout
      if (y < r.top || x < r.left + r.width / 2 + slack) return { before: card };
    }
    return { before: null };
  }
  function retargetHome() {
    const d = homeDrag; if (!d || !d.lifted || d.settling) return;
    const t = homeTarget(d.x, d.y); if (!t || nextCard(d.ph) === t.before) return;
    flipHome(() => homeCols().insertBefore(d.ph, t.before));
  }
  function moveLifted() {
    const d = homeDrag;
    d.el.style.transform = `translate(${d.x - d.x0}px, ${d.y - d.y0}px) scale(${reduceMotion() ? 1 : 1.015})`;
  }
  function liftHome() {
    const d = homeDrag; const el = d.el;
    if (!el.isConnected) { endHomeDrag(); return; }
    $('#stage').classList.remove('view-in'); // moved columns must not replay their entrance
    const r = el.getBoundingClientRect();
    d.lifted = true;
    d.ph = document.createElement('div');
    d.ph.className = 't-ph';
    d.ph.setAttribute('aria-hidden', 'true');
    d.ph.style.height = `${r.height}px`;
    el.before(d.ph);
    el.classList.add('t-lifted');
    el.style.width = `${r.width}px`; el.style.left = `${r.left}px`; el.style.top = `${r.top}px`;
    const placed = el.getBoundingClientRect(); // correct once if an ancestor shifts fixed boxes
    el.style.left = `${r.left + (r.left - placed.left)}px`; el.style.top = `${r.top + (r.top - placed.top)}px`;
    d.rl = r.left; d.rt = r.top;
    document.body.classList.add('home-dragging');
    try { el.setPointerCapture(d.pid); } catch { /* synthetic or finished pointer */ }
    moveLifted();
    d.raf = requestAnimationFrame(homeTick);
  }
  /* Scrolls the page while the pointer is within 48px of its top or bottom edge. */
  function homeTick() {
    const d = homeDrag; if (!d || !d.lifted || d.settling) return;
    const panel = $('#main-panel'); const pr = panel.getBoundingClientRect(); const edge = 48;
    let v = 0;
    if (d.y < pr.top + edge) v = -Math.min(18, Math.ceil((pr.top + edge - d.y) / edge * 14));
    else if (d.y > pr.bottom - edge) v = Math.min(18, Math.ceil((d.y - (pr.bottom - edge)) / edge * 14));
    if (v) { const was = panel.scrollTop; panel.scrollTop += v; if (panel.scrollTop !== was) retargetHome(); }
    d.raf = requestAnimationFrame(homeTick);
  }
  function onHomeMove(event) {
    const d = homeDrag; if (!d || event.pointerId !== d.pid || d.settling) return;
    d.x = event.clientX; d.y = event.clientY;
    if (!d.lifted) { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 4) return; liftHome(); if (!homeDrag) return; }
    event.preventDefault();
    moveLifted();
    retargetHome();
  }
  function onHomeUp(event) { if (homeDrag && event.pointerId === homeDrag.pid) dropHome(); }
  function onHomeCancel(event) { if (homeDrag && event.pointerId === homeDrag.pid) cancelHomeDrag(); }
  function unlistenHome() {
    document.removeEventListener('pointermove', onHomeMove, true);
    document.removeEventListener('pointerup', onHomeUp, true);
    document.removeEventListener('pointercancel', onHomeCancel, true);
  }
  function endHomeDrag() { unlistenHome(); homeDrag = null; }
  /* The click that follows a drag must not open the link or button under the pointer. It is told from the next one by the press
     that comes before that, not by time: on a busy computer a click soon after a drag would be lost. */
  function swallowClick() {
    const off = () => { document.removeEventListener('click', stop, true); document.removeEventListener('pointerdown', off, true); };
    const stop = event => { if (!event.isTrusted || !event.detail) return; off(); event.preventDefault(); event.stopPropagation(); };
    document.addEventListener('click', stop, true); document.addEventListener('pointerdown', off, true);
  }
  /* Glides the held column into the placeholder, then puts it back in the page flow. */
  function settleHome(instant, done) {
    const d = homeDrag; if (!d || d.settling) return;
    d.settling = true; unlistenHome(); cancelAnimationFrame(d.raf);
    let anim = null;
    const finish = () => {
      if (d.finished) return; d.finished = true;
      if (anim) anim.cancel();
      const el = d.el; const focused = el.contains(document.activeElement) ? document.activeElement : null;
      try { el.releasePointerCapture(d.pid); } catch { /* already released */ }
      d.ph.replaceWith(el);
      el.classList.remove('t-lifted');
      for (const prop of ['left', 'top', 'width', 'height', 'transform']) el.style.removeProperty(prop);
      document.body.classList.remove('home-dragging');
      homeDrag = null;
      done();
      syncHomeChrome();
      if (focused && focused.isConnected) focused.focus({ preventScroll: true });
      if (d.dirty) rerender();
    };
    d.finishNow = finish;
    if (instant || reduceMotion()) { finish(); return; }
    const to = d.ph.getBoundingClientRect();
    anim = d.el.animate([
      { transform: d.el.style.transform, width: `${d.el.offsetWidth}px`, height: `${d.el.offsetHeight}px` },
      { transform: `translate(${to.left - d.rl}px, ${to.top - d.rt}px) scale(1)`, width: `${to.width}px`, height: `${to.height}px` }
    ], { duration: 180, easing: HOME_EASE, fill: 'forwards' });
    anim.onfinish = finish;
    anim.oncancel = finish;
  }
  function dropHome() {
    const d = homeDrag; if (!d) return;
    if (!d.lifted) { endHomeDrag(); return; }
    if (d.settling) return;
    swallowClick();
    let index = 0; for (const el of homeCols().children) { if (el === d.ph) break; if (isCard(el)) index++; }
    const before = HL.normalize(prefs.homeLayout);
    const next = HL.move(before, d.id, index);
    settleHome(false, () => {
      if (next.join() === before.join()) return;
      prefs.homeLayout = next; savePrefs();
      announce(`${HOME_TITLES[d.id]} moved to position ${next.indexOf(d.id) + 1} of ${next.length}.`);
    });
  }
  /* Esc, a lost pointer, leaving the window or the page: the card returns to where it started, nothing is saved. */
  function cancelHomeDrag(instant = false) {
    const d = homeDrag; if (!d) return;
    if (!d.lifted) { endHomeDrag(); return; }
    if (d.settling) { if (instant && d.finishNow) d.finishNow(); return; }
    swallowClick();
    if (instant || reduceMotion()) d.el.before(d.ph);
    else flipHome(() => d.el.before(d.ph));
    settleHome(instant, () => {});
  }
  /* Arrow keys on a focused grip move its column one place; Home and End jump to the ends. */
  function homeKey(event) {
    const grip = event.target.closest ? event.target.closest('.today-page .t-grip') : null;
    if (!grip || homeDrag || event.altKey || event.ctrlKey || event.metaKey) return false;
    const id = grip.dataset.id;
    const cur = HL.normalize(prefs.homeLayout); const at = cur.indexOf(id);
    const moves = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: cur.length - 1 };
    if (!(event.key in moves)) return false;
    event.preventDefault();
    const to = moves[event.key];
    if (to < 0 || to >= cur.length || to === at) return true;
    const next = HL.move(cur, id, to);
    prefs.homeLayout = next; savePrefs();
    $('#stage').classList.remove('view-in');
    flipHome(() => { const box = homeCols(); for (const cid of next) box.append($(`[data-card="${cid}"]`, box)); });
    const again = $(`.today-page .t-grip[data-id="${id}"]`);
    if (again) { again.focus({ preventScroll: true }); again.closest('[data-card]').scrollIntoView({ block: 'nearest' }); }
    announce(`${HOME_TITLES[id]} moved to position ${to + 1} of ${next.length}.`);
    return true;
  }
  function bindHomeDrag() {
    document.addEventListener('pointerdown', event => {
      if (event.button !== 0 || homeDrag || S.view !== 'home' || !HL) return;
      const head = event.target.closest ? event.target.closest('.today-page .t-card-head') : null;
      if (!head || event.target.closest(HOME_SKIP)) return;
      const el = head.closest('[data-card]'); if (!el) return;
      homeDrag = { el, id: el.dataset.card, pid: event.pointerId, x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY, lifted: false, dirty: false };
      document.addEventListener('pointermove', onHomeMove, true);
      document.addEventListener('pointerup', onHomeUp, true);
      document.addEventListener('pointercancel', onHomeCancel, true);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && homeDrag && homeDrag.lifted) { event.preventDefault(); event.stopImmediatePropagation(); cancelHomeDrag(); }
    }, true);
    window.addEventListener('blur', () => cancelHomeDrag());
  }

  // ───────────────────────── settings
  /* The profile: banner, photo, name and short bio, edited in place. */
  function profileCard() {
    const u = S.user || {}; const editing = S.editingProfile;
    const profile = editing ? `
      <form class="profile-edit" data-form="profile">
        <input class="field profile-edit-name" name="displayName" maxlength="80" value="${esc(u.displayName)}" aria-label="Your name" data-autofocus required>
        <div class="profile-edit-row">
          <input class="field" name="bio" maxlength="500" value="${esc(u.bio)}" aria-label="Your bio" placeholder="Add a short bio about yourself">
          <button class="btn btn-sm" type="submit">Save</button><button class="btn btn-sm btn-ghost" type="button" data-action="cancel-profile">Cancel</button>
        </div>
      </form>` : `
      <div class="profile-name-row"><h2 class="profile-name" title="${esc(u.displayName)}">${esc(u.displayName)}</h2><button class="icon-btn" id="profile-edit-btn" type="button" data-action="edit-profile" aria-label="Edit profile" title="Edit profile">${icon('edit')}</button></div>
      ${u.bio ? `<p class="profile-bio" title="${esc(u.bio)}">${esc(u.bio)}</p>` : `<button class="link-btn profile-bio-add" type="button" data-action="edit-profile">Add a short bio</button>`}`;
    const focusLabel = { 'center 20%': 'Top', 'center 52%': 'Middle', 'center 85%': 'Bottom' }[u.coverPosition || 'center 52%'] || 'Middle';
    const coverTools = editing ? '' : `<div class="cover-tools">
            <button class="cover-btn" id="cover-image-btn" type="button" data-action="cover-image" aria-label="Change banner" title="Change banner">${icon('image')}<span>Change banner</span></button>
            ${u.coverImage ? `<button class="cover-btn" id="cover-position-btn" type="button" data-action="cover-position" aria-label="Reposition banner" title="Focus: ${focusLabel}"><span>Reposition</span></button>` : ''}
          </div>`;
    return `<section class="profile-card" aria-label="Profile">
        <div class="cover${u.coverImage ? ' has-image' : ''}" data-theme="${esc(u.coverTheme || 'aurora')}" ${u.coverImage ? `data-img="${esc(u.coverImage)}" data-bgpos="${esc(u.coverPosition || 'center 52%')}"` : ''}>${coverTools}</div>
        <div class="profile-body">
          <button class="profile-avatar" id="profile-avatar-btn" type="button" data-action="change-photo" aria-label="Change photo" title="Change photo" data-img="${esc(u.image || '')}"${editing ? ' disabled' : ''}>${u.image ? '' : `<span class="profile-initials">${esc(initials(u.displayName))}</span>`}<span class="profile-avatar-scrim" aria-hidden="true">${icon('camera')}</span></button>
          <div class="profile-info">${profile}</div>
        </div>
      </section>`;
  }
  /* The themes are one choice: arrow keys move through them and choose, as in a list of radio buttons. */
  function themeKey(event) {
    const tile = event.target.closest('.theme-tile'); const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!tile || !step) return;
    event.preventDefault();
    const at = TH.LIST.findIndex(t => t.id === prefs.theme);
    chooseTheme(TH.LIST[(at + step + TH.LIST.length) % TH.LIST.length].id);
  }
  function themeTile(t) {
    const on = t.id === prefs.theme;
    return `<button class="theme-tile" id="theme-${t.id}" type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-action="theme" data-value="${t.id}">
        <span class="theme-ring"><span class="theme-art" data-theme="${t.id}" aria-hidden="true"><span class="ta-rail"><i></i><i></i><i></i></span><span class="ta-page"><i></i><i></i><span class="ta-band"><i></i><i></i><i></i></span></span></span></span>
        <span class="theme-name">${t.name}</span></button>`;
  }
  function readingRows(pills, row) {
    const readers = window.PerflwListen.list(); if (!readers.length) return ''; const LM = window.PerflwListenModel; const now = LM.voiceFor(readers, (prefs.reading || {}).voice); const names = readers.slice(0, 5); if (!names.includes(now)) names[4] = now;
    return `${names.length > 1 ? row('Reading voice', 'Reads your lessons aloud, on this computer', pills('read-voice', now.name, names.map(v => [esc(v.name), esc(LM.labelOf(v))]))) : ''}
          ${row('Reading speed', 'How fast a lesson is read aloud', pills('read-speed', (prefs.reading || {}).speed || 'normal', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]))}`;
  }
  function renderSettings() {
    const view = VIEWS.settings;
    const u = S.user || {};
    const pills = (action, current, options) => `<div class="toggle-track" role="group">${options.map(([value, label]) => `<button class="toggle-pill${String(current) === String(value) ? ' active' : ''}" type="button" data-action="${action}" data-value="${value}" aria-pressed="${String(current) === String(value)}">${label}</button>`).join('')}</div>`;
    const row = (label, desc, control) => `<div class="setting"><div class="setting-text"><span class="setting-label">${label}</span><span class="setting-desc">${desc}</span></div>${control}</div>`;
    const themes = ['aurora', 'dusk', 'tide', 'ember'];
    return `${pageHead(view.title, view.subtitle)}
      <div class="settings-wrap">
        ${profileCard()}
        <section class="settings-section" aria-label="Appearance"><h2>Appearance</h2>
          <div class="setting setting-wide"><div class="setting-text"><span class="setting-label" id="theme-label">Color theme</span><span class="setting-desc">The colors of the whole app on this computer</span></div>
            <div class="theme-list" role="radiogroup" aria-labelledby="theme-label">${TH.LIST.map(themeTile).join('')}</div></div>
          ${row('Profile banner', u.coverImage ? 'Using your uploaded image' : 'Gradient shown on your profile', `<div class="toggle-track" role="group" aria-label="Banner style">${themes.map(t => `<button class="toggle-pill${!u.coverImage && u.coverTheme === t ? ' active' : ''}" type="button" data-action="cover-theme" data-value="${t}" aria-pressed="${!u.coverImage && u.coverTheme === t}"><span class="swatch" data-theme="${t}"></span>${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`)}
          ${row('Banner image', 'Upload a PNG, JPG or WebP up to 5 MB', `<button class="btn btn-sm btn-ghost" type="button" data-action="cover-image">Upload</button>`)}
          ${row('Reduce motion', 'Auto follows your system setting', pills('motion', prefs.motion, [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]))}
          ${row('Sounds', 'Quiet clicks for buttons, and a sound for right, wrong and the end of a round', pills('sound', prefs.sound, [['off', 'Off'], ['quiet', 'Quiet'], ['normal', 'Normal']]))}
          ${readingRows(pills, row)}
          ${row('Characters and drawings', 'Two characters study with you, and drawings show what your files say', pills('pictures', prefs.pictures !== false ? 'on' : 'off', [['on', 'On'], ['off', 'Off']]))}
          ${CO ? row('Companion', 'Rondo stays with you on every page. Drag it anywhere, click it to ask something, or press Ctrl+J', pills('companion', prefs.companion.on !== false ? 'on' : 'off', [['on', 'On'], ['off', 'Off']])) : ''}
        </section>
        <section class="settings-section" aria-label="Time"><h2>Time</h2>
          ${row('Week starts on', 'First day in the week and the month', pills('week-start', prefs.weekStart, [[0, 'Sunday'], [1, 'Monday']]))}
          ${row('Time format', 'How times are displayed', pills('time-format', prefs.timeFormat, [['12', '12-hour'], ['24', '24-hour']]))}
        </section>
        <section class="settings-section" aria-label="Account"><h2>Account</h2>
          ${row('Email', 'Used to sign in on this computer', `<span class="setting-value">${esc(u.email)}</span>`)}
          ${S.changingPassword ? `<form class="setting password-form" data-form="password" novalidate><div class="setting-text"><span class="setting-label">Change your password</span><span class="setting-desc">At least 12 characters, with a capital letter, a small letter and a number</span></div>
            ${[['current', 'Current password', 'current-password'], ['next', 'New password', 'new-password'], ['confirmation', 'New password again', 'new-password']].map(([name, label, auto]) => `<label><span>${label}</span><input class="field" type="password" name="${name}" autocomplete="${auto}" maxlength="128" required></label>`).join('')}
            <p class="form-feedback" role="alert" hidden></p><div class="password-form-do"><button class="btn btn-sm" type="submit">Save password</button><button class="btn btn-sm btn-ghost" type="button" data-action="password-close">Cancel</button></div></form>`
            : row('Password', 'Write it down in a safe place. Perflw works offline, so nobody can send you a new one', `<button class="btn btn-sm btn-ghost" id="password-change" type="button" data-action="password-open">Change</button>`)}
          ${row('Profile photo', 'Shown in the sidebar', `<button class="btn btn-sm btn-ghost" type="button" data-action="change-photo">Change</button>`)}
          ${row('Sign out', 'Your data stays saved on this computer', `<button class="btn btn-sm btn-ghost" type="button" data-action="logout">${icon('logout')}Sign out</button>`)}
        </section>
        <section class="settings-section" aria-label="Your data"><h2>Your data</h2>
          ${row('Save a copy', `Everything in Perflw on this computer, in a folder you choose. Anyone who has the folder can read it. ${prefs.lastCopy ? `Last copy: ${longDate(iso(new Date(prefs.lastCopy)))}` : 'No copy yet'}`, `<button class="btn btn-sm btn-ghost" id="copy-save" type="button" data-action="copy-save"${S.copying ? ' disabled' : ''}>${S.copying === 'save' ? 'Copying…' : 'Save a copy'}</button>`)}
          ${row('Take back a copy', 'Perflw goes back to that day. What you have now is kept too', `<button class="btn btn-sm btn-ghost" id="copy-restore" type="button" data-action="copy-restore"${S.copying ? ' disabled' : ''}>Choose a copy</button>`)}
        </section>
        <section class="settings-section" aria-label="About"><h2>About</h2>
          ${row('Version', 'Perflw', `<span class="setting-value">${esc(S.version || '—')}</span>`)}
        </section>
      </div>`;
  }


  // ───────────────────────── chat categories (Work / Learning / Personal)
  const CHAT_CATS = [['work', 'Work'], ['learning', 'Learning'], ['personal', 'Personal']];
  const chatCat = () => (CHAT_CATS.some(([key]) => key === prefs.chatCat) ? prefs.chatCat : 'work');
  const catOf = chat => (chat && chat.category) || 'work';
  const catLabel = key => (CHAT_CATS.find(([k]) => k === key) || CHAT_CATS[0])[1];
  function followCat(id) {
    const chat = [...S.chats, ...S.archivedChats].find(c => c.id === id);
    if (chat && catOf(chat) !== prefs.chatCat) { prefs.chatCat = catOf(chat); savePrefs(); }
    if (chat) S.showArchived = S.archivedChats.some(c => c.id === id);
  }

  // ───────────────────────── chat
  function chatListHtml() {
    const list = S.showArchived ? S.archivedChats : S.chats;
    const items = list.length ? list.map(c => `<button class="chat-item${c.id === S.activeChat ? ' active' : ''}" type="button" data-action="open-chat" data-id="${c.id}" aria-current="${c.id === S.activeChat}"><span class="chat-item-title">${esc(c.title)}</span><span class="chat-item-meta">${esc(stamp(c.updated_at))}</span></button>`).join('')
      : `<p class="empty">${S.showArchived ? 'No archived conversations.' : 'No conversations yet.'}</p>`;
    return `<aside class="chat-list" aria-label="Conversations">
          <div class="chat-list-head"><div class="toggle-track" role="group" aria-label="Show"><button class="toggle-pill${S.showArchived ? '' : ' active'}" type="button" data-action="chat-filter" data-value="active" aria-pressed="${!S.showArchived}">Active</button><button class="toggle-pill${S.showArchived ? ' active' : ''}" type="button" data-action="chat-filter" data-value="archived" aria-pressed="${S.showArchived}">Archived</button></div></div>
          ${items}
        </aside>`;
  }
  /* After a turn: new order and titles in the sidebar and the conversation list, without re-rendering the open conversation. */
  async function repaintLists() {
    try { await refreshChats(); } catch { return; }
    renderSidebar();
    if (S.view !== 'chat') return;
    const aside = $('.chat-list'); if (aside) aside.outerHTML = chatListHtml();
    const active = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat);
    const title = $('.chat-title'); if (title && active) title.textContent = active.title;
  }
  function renderChat() {
    const cat = chatCat(); const showOut = Boolean(S.activeChat) && prefs.chatOutput !== false; // the start page has no output yet
    const active = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat) || null;
    const archived = active && S.archivedChats.some(c => c.id === active.id);
    const tabs = `<div class="toggle-track chat-cats" role="tablist" aria-label="Category">${CHAT_CATS.map(([key, label]) => `<button class="toggle-pill${key === cat ? ' active' : ''}" type="button" role="tab" aria-selected="${key === cat}" data-action="chat-cat" data-value="${key}">${label}</button>`).join('')}</div>`;
    const top = `<header class="chat-top"><h1 tabindex="-1">Chat</h1>${tabs}<span class="chat-top-space"></span>
        ${!S.activeChat ? '' : `<button class="icon-btn${showOut ? ' active' : ''}" type="button" data-action="toggle-output" aria-pressed="${showOut}" aria-label="${showOut ? 'Hide' : 'Show'} output panel" title="${showOut ? 'Hide' : 'Show'} output panel">${icon('panel')}</button>`}
        <button class="btn btn-sm" type="button" data-action="new-chat">${icon('plus')}New session</button></header>`;
    let pane;
    if (!active) {
      const first = ((S.user && S.user.displayName) || '').trim().split(/\s+/)[0];
      const recent = S.chats.filter(c => catOf(c) === cat).slice(0, 6);
      pane = `<div class="chat-pane chat-start">
          <div class="chat-start-body">
            ${prefs.pictures !== false && window.PerflwScenes ? `<div class="chat-rondo" data-tone="0">${window.PerflwScenes.actor('ask', 'nod')}</div>` : ''}
            <h2 class="chat-hello">What are we working on${first ? `, ${esc(first)}` : ''}?</h2>
            <p class="chat-hello-sub">New sessions are filed under ${esc(catLabel(cat))}. Pick up a recent one or start typing below.</p>
            ${recent.length ? `<div class="chat-recent">${recent.map(c => `<button class="chat-recent-item" type="button" data-action="open-chat" data-id="${c.id}">${icon('chat')}<span><strong>${esc(c.title)}</strong><small>${esc(stamp(c.updated_at))}</small></span></button>`).join('')}</div>` : ''}
          </div>
          <div class="chat-foot">
            <form class="chat-composer chat-card" data-form="chat-start">
              <textarea class="field field-area chat-card-input" id="chat-input" name="content" rows="2" maxlength="8000" placeholder="Ask anything, or type / for commands" aria-label="Message" data-autofocus></textarea>
              <div class="chat-bar">
                <button class="chat-plus" type="button" data-action="start-pop" data-pop="add" aria-label="Add skills, commands or session settings" title="Skills, commands and session settings">${icon('plus')}</button>
                <span class="chat-bar-space"></span>
                <button class="chat-chip" type="button" data-action="start-pop" data-pop="workflow" title="Run every message through one of your workflows">${icon('flow')}<span class="chat-chip-text">Workflow</span></button>
                <button class="chat-chip" type="button" data-action="start-pop" data-pop="model" title="Choose the model for this session">${icon('model')}<span class="chat-chip-text">Model</span></button>
                <button class="icon-btn solid chat-send" type="submit" aria-label="Send message" title="Send (Enter)">${icon('send')}</button>
              </div>
            </form>
          </div>
        </div>`;
    } else {
      const messages = S.messages[active.id] || [];
      const moveSel = `<select class="field chat-cat-select" data-chat-move aria-label="Category"${archived ? ' disabled' : ''}>${CHAT_CATS.map(([key, label]) => `<option value="${key}"${key === catOf(active) ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
      const head = S.renamingChat
        ? `<form class="chat-head" data-form="rename-chat"><input class="field" name="title" maxlength="180" value="${esc(active.title)}" aria-label="Conversation title" data-autofocus><button class="btn btn-sm" type="submit">Save</button><button class="btn btn-sm btn-ghost" type="button" data-action="cancel-rename">Cancel</button></form>`
        : `<div class="chat-head"><span class="chat-title">${esc(active.title)}</span>${archived ? '<span class="chat-badge">Archived</span>' : ''}
            ${moveSel}
            ${archived ? '' : `<button class="icon-btn" type="button" data-action="rename-chat" aria-label="Rename conversation" title="Rename">${icon('edit')}</button>`}
            <button class="icon-btn" type="button" data-action="archive-chat" aria-label="${archived ? 'Unarchive' : 'Archive'} conversation" title="${archived ? 'Unarchive' : 'Archive'}">${icon(archived ? 'unarchive' : 'archive')}</button>
            <button class="icon-btn" type="button" data-action="delete-chat" aria-label="Delete conversation" title="Delete">${icon('trash')}</button></div>`;
      const body = messages.length
        ? messages.map(m => `<div class="msg ${esc(m.role)}">${esc(m.content)}<span class="msg-time">${esc(stamp(m.createdAt))}</span></div>`).join('')
        : '<div class="chat-empty"><p>No messages yet. Write the first one below.</p></div>';
      pane = CH ? `<div class="chat-pane">${head}${CH.pane({ chat: active, archived })}</div>` : `<div class="chat-pane">${head}<div class="chat-messages" aria-live="polite">${body}</div>
        ${archived ? '<p class="chat-note">This conversation is archived. Unarchive it to keep writing.</p>' : `<form class="chat-composer chat-card" data-form="chat"><textarea class="field field-area chat-card-input" id="chat-input" name="content" rows="2" maxlength="8000" placeholder="Ask anything, or type / for commands" aria-label="Message"></textarea><div class="chat-bar"><span class="chat-bar-space"></span><button class="icon-btn solid chat-send" type="submit" aria-label="Send message">${icon('send')}</button></div></form>`}</div>`;
    }
    const output = showOut ? `<aside class="chat-output" aria-label="Output">
        <div class="out-head"><span>Output</span><button class="icon-btn sm" type="button" data-action="toggle-output" aria-label="Hide output panel" title="Hide">${icon('x')}</button></div>
        <div class="out-body" data-chat-output>${active && CH ? CH.outputHtml(active.id) : `<p class="out-empty">${active ? 'Run details are not available.' : 'Start or open a session to see its model, workflow, skills and the details of each run here.'}</p>`}</div>
      </aside>` : '';
    return `${top}<div class="chat-layout chat-v2${showOut ? '' : ' no-output'}">${pane}${output}</div>`;
  }
  async function startChat() {
    const id = await api(() => window.workspaceData.createChat('New conversation', chatCat()));
    await refreshChats();
    S.showArchived = false; S.messages[id] = [];
    await openChat(id);
    return id;
  }
  async function openChat(id) {
    const kind = S.activeChat ? 'next' : 'in'; const same = S.activeChat === id; // sessions stand side by side, the start page above them
    S.activeChat = id; S.renamingChat = false; followCat(id);
    if (!S.messages[id]) {
      try { S.messages[id] = await api(() => window.workspaceData.chatMessages(id)); } catch { /* shown; not kept, so opening the chat again tries again */ }
    }
    const open = () => rerender({ focus: 'chat-input' });
    if (same || S.view !== 'chat') open(); else await MO.change(open, { kind, parts: { page: '.chat-layout' } });
    const msgs = $('.chat-messages'); if (msgs) msgs.scrollTop = msgs.scrollHeight;
    if (CH) CH.open(id);
  }
  async function refreshChats() {
    const [chats, archived] = await Promise.all([window.workspaceData.chats(false), window.workspaceData.chats(true)]);
    S.chats = chats; S.archivedChats = archived;
  }
  async function newChat() {
    const id = await api(() => window.workspaceData.createChat('New conversation', chatCat()));
    await refreshChats();
    S.showArchived = false; S.messages[id] = [];
    if (S.view !== 'chat') { S.activeChat = id; go('chat', { focus: 'chat-input' }); return; }
    await openChat(id);
  }

  // ───────────────────────── menus & search
  let layerOpener = null; // what had focus before search or the account menu opened
  /* `refocus` is for Escape and clicks beside the layer: focus returns to where the person was. */
  function closeLayers({ refocus = false } = {}) {
    const back = layerOpener; layerOpener = null;
    if (refocus && back && back.isConnected) back.focus({ preventScroll: true });
    const menu = $('#account-menu'); if (menu) menu.hidden = true;
    $('#side-account').setAttribute('aria-expanded', 'false');
    const overlay = $('#search-overlay'); if (overlay) overlay.hidden = true;
    if (AF) AF.closeMenu();
  }
  function openMenu(menuId, anchor, html) {
    const menu = $(`#${menuId}`);
    const wasOpen = !menu.hidden;
    closeLayers();
    if (wasOpen) { anchor.focus({ preventScroll: true }); return; }
    layerOpener = anchor;
    menu.innerHTML = html;
    const rect = anchor.getBoundingClientRect();
    menu.hidden = false;
    // Above the button when there is no room below its top edge (the account button sits at the foot of the sidebar).
    const rail = !SD.open();
    menu.style.left = `${rail ? rect.left + 58 : rect.left}px`;
    menu.style.top = `${Math.max(8, rail ? Math.min(rect.top - 6, window.innerHeight - menu.offsetHeight - 10) : rect.top - menu.offsetHeight - 8)}px`;
    applyDynamic(menu);
    anchor.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('.menu-item'); if (first) first.focus();
  }
  function openAccountMenu() {
    const u = S.user || {};
    openMenu('account-menu', $('#side-account'), `
      <div class="menu-head"><span class="avatar" data-img="${esc(u.image || '')}">${u.image ? '' : esc(initials(u.displayName))}</span><span><div class="menu-head-name">${esc(u.displayName)}</div><div class="menu-head-mail">${esc(u.email)}</div></span></div>
      <button class="menu-item" type="button" role="menuitem" data-go="settings">${icon('user')}Profile</button>
      <button class="menu-item" type="button" role="menuitem" data-go="settings">${icon('settings')}Settings</button>
      <button class="menu-item danger" type="button" role="menuitem" data-action="logout">${icon('logout')}Sign out</button>`);
  }
  function startNew(kind) {
    closeLayers();
    if (kind === 'plan') { go('home', { then: () => { if (SB) SB.create(todayISO()); } }); return; }
    if (kind === 'timer') { go('home', { then: () => { if (SB) SB.toggleTimer(); } }); return; }
    if (kind === 'chat') { newChat(); return; }
    if (kind === 'whim' && PJ) { PJ.create(); return; }
    if (kind === 'learning') { go('learning', { then: () => { if (LN) LN.create(); } }); return; }
    const view = LIST[kind].view;
    if (S.view === view) focusLater('list-input'); else go(view, { focus: 'list-input' });
  }

  /* A page asked for by name (menu or search) opens at its start: Learning on the subjects, Today on today. */
  function openPage(view) {
    if (view === 'home') { if (S.view === 'home') goToday(); else go('home', { before: () => selectDate(todayISO()) }); return; }
    if (view === 'learning' && LN) LN.home();
    go(view);
  }

  let searchResults = []; let searchIndex = 0;
  function openSearch() {
    if (dropConfirm) return; // a question on screen is answered first
    const overlay = $('#search-overlay');
    if (!overlay.hidden) { $('#search-input').select(); return; }
    const opener = document.activeElement;
    closeLayers();
    layerOpener = opener;
    overlay.hidden = false;
    const input = $('#search-input');
    input.value = '';
    runSearch('');
    input.focus();
  }
  /* Moves the marked result without rebuilding the list, wraps at both ends and keeps it in view. */
  function moveSearch(step) { markSearch(searchIndex + step); $('#search-results .search-result.active')?.scrollIntoView({ block: 'nearest' }); }
  function markSearch(index) {
    const rows = $$('#search-results .search-result'); if (!rows.length) return;
    searchIndex = (index + rows.length) % rows.length;
    rows.forEach((row, i) => { row.classList.toggle('active', i === searchIndex); row.setAttribute('aria-selected', String(i === searchIndex)); });
    $('#search-input').setAttribute('aria-activedescendant', rows[searchIndex].id);
  }
  function runSearch(query) {
    const q = query.trim().toLowerCase();
    const pages = [['home', 'Today', 'home'], ['learning', 'Learning', 'learning'], ['whim', 'Projects', 'folder'], ['routine', 'Routine', 'routine'], ['chat', 'Chat', 'chat'], ['automation', 'Workflows', 'flow'], ['agents', 'Agents', 'agent'], ['skills', 'Skills', 'skill'], ['settings', 'Settings', 'settings']];
    const adds = [['plan', 'New schedule'], ['timer', 'Start a timer'], ['whim', 'New project'], ['learning', 'New subject'], ['routine', 'New routine step'], ['chat', 'New conversation']];
    const results = [];
    for (const [view, label, ic] of pages) if (!q || label.toLowerCase().includes(q) || (view === 'home' && 'calendar week month'.includes(q))) results.push({ icon: ic, text: label, kind: 'Page', run: () => openPage(view) });
    if (q) {
      for (const p of S.items.plan) if (p.text.toLowerCase().includes(q)) results.push({ icon: 'calendar', text: p.text, kind: `To do, ${longDate(p.day)}${p.time ? `, ${fmtTime(p.time)}` : ''}`, run: () => openDay(p.day) });
      // Calendar schedules (exams, classes): by title, location or details.
      if (SB) for (const e of SB.events()) if (!e.live && [e.title, e.location, e.notes].some(t => String(t || '').toLowerCase().includes(q))) {
        const day = SB.dayOf(e);
        results.push({ icon: 'calendar', text: e.title, kind: `Schedule, ${longDate(day)}, ${clockOf(e.starts_at)}${e.location ? `, ${e.location}` : ''}`, run: () => openDay(day) });
      }
      if (PJ) for (const p of PJ.list()) if (p.name.toLowerCase().includes(q)) results.push({ icon: 'folder', text: p.name, kind: 'Project', run: () => PJ.open(p.id) });
      if (LN) for (const s of LN.list()) if (s.name.toLowerCase().includes(q)) results.push({ icon: 'learning', text: s.name, kind: `Subject, ${LN.profile()}`, run: () => go('learning', { before: () => LN.open(s.id), how: { kind: 'in' } }) });
      if (LN && 'coding lab javascript programming puzzles'.includes(q)) results.push({ icon: 'learning', text: 'Coding lab', kind: 'Practice', run: () => go('learning', { before: () => LN.lab(), how: { kind: 'in' } }) });
      if (LN && 'hands-on lab economics market accounting ledger circuits chemistry atoms boards speaking presentation report speech talk'.includes(q)) results.push({ icon: 'learning', text: 'Hands-on lab', kind: 'Practice', run: () => go('learning', { before: () => LN.hands(), how: { kind: 'in' } }) });
      for (const [kind, ic, label] of [['routine', 'routine', 'Routine'], ['activity', 'activities', 'Activity']])
        for (const item of S.items[kind]) if (item.text.toLowerCase().includes(q)) results.push({ icon: ic, text: item.text, kind: kind === 'activity' ? `${label}, ${stamp(item.createdAt)}` : label, run: () => go(LIST[kind].view) });
      for (const c of [...S.chats, ...S.archivedChats]) if (c.title.toLowerCase().includes(q)) results.push({ icon: 'chat', text: c.title, kind: S.archivedChats.includes(c) ? 'Conversation, archived' : 'Conversation', run: () => { S.showArchived = S.archivedChats.includes(c); S.activeChat = c.id; if (S.view === 'chat') openChat(c.id); else { go('chat'); openChat(c.id); } } });
    }
    if (q && AF) {
      const found = AF.search();
      for (const w of found.workflows) if (w.title.toLowerCase().includes(q)) results.push({ icon: 'flow', text: w.title, kind: 'Workflow', run: () => { AF.openWorkflow(w.id); go('automation'); } });
      for (const a of found.agents) if (a.name.toLowerCase().includes(q)) results.push({ icon: 'agent', text: a.name, kind: 'Agent', run: () => { AF.openAgent(a.id); if (S.view === 'agents') rerender(); else go('agents'); } });
      for (const k of found.skills || []) if (k.name.toLowerCase().includes(q)) results.push({ icon: 'skill', text: k.name, kind: 'Skill', run: () => { AF.openSkill(k.id); if (S.view === 'skills') rerender(); else go('skills'); } });
    }
    // Adding comes after what was found: Enter opens a match when there is one, and adds the text when there is none.
    const typed = query.trim().slice(0, 500);
    const make = adds.filter(([, label]) => !q || label.toLowerCase().includes(q)).map(([kind, label]) => ({ icon: 'plus', text: label, kind: 'Add', run: () => startNew(kind) }));
    if (q) make.push({ icon: 'plus', text: `Add “${typed}” to today’s to-do`, kind: 'Add', run: () => { createItem({ kind: 'plan', text: typed, day: todayISO() }).then(() => toast('Added to today.')).catch(() => {}); } });
    searchResults = [...(q ? [] : make), ...results.slice(0, 40), ...(q ? make : [])]; searchIndex = 0;
    paintSearch(q);
  }
  function paintSearch(q) {
    const list = $('#search-results'); const input = $('#search-input');
    if (searchResults.length) input.setAttribute('aria-activedescendant', `search-result-${searchIndex}`); else input.removeAttribute('aria-activedescendant');
    list.scrollTop = 0;
    list.innerHTML = searchResults.length ? searchResults.map((r, i) => `<li role="presentation"><button class="search-result${i === searchIndex ? ' active' : ''}" id="search-result-${i}" type="button" tabindex="-1" role="option" aria-selected="${i === searchIndex}" data-index="${i}">${icon(r.icon)}<span class="sr-text">${esc(r.text)}</span><span class="sr-kind">${esc(r.kind)}</span></button></li>`).join('')
      : `<li class="search-empty">No results for “${esc(q)}”.</li>`;
  }
  function chooseResult(index) {
    const result = searchResults[index];
    if (!result) return;
    closeLayers();
    result.run();
  }

  // ───────────────────────── actions
  async function onAction(button, event) {
    const action = button.dataset.action;
    const id = button.dataset.id;
    switch (action) {
      case 'pin': togglePin(button.dataset.kind, id); break;
      case 'home-grip': break; // the grip moves its card by drag or arrow keys; a plain click does nothing
      case 'focus-start': await startFocus(); break;
      case 'focus-stop': if (SB) await SB.stopFocus(); break;
      case 'home-reset': {
        const before = prefs.homeLayout;
        prefs.homeLayout = null; savePrefs(); rerender();
        const first = $('.today-page .t-grip'); if (first) first.focus({ preventScroll: true });
        announce('Today layout reset.');
        toast('Layout reset.', { action: { label: 'Undo', run: () => { prefs.homeLayout = before; savePrefs(); if (S.view === 'home') rerender(); announce('Today layout restored.'); } } });
        break;
      }
      case 'time-prev': shiftPeriod(-1); break;
      case 'time-next': shiftPeriod(1); break;
      case 'time-today': goToday(); break;
      case 'time-new': if (SB) SB.create(S.selected); break;
      case 'range': showRange(button.dataset.value); break;
      case 'week-add': S.weekAdd = button.dataset.day; rerender({ focus: 'week-plan-input' }); break;
      case 'routine-step': await createItem({ kind: 'routine', text: button.dataset.value }).catch(() => {}); break;
      case 'home-play': if (LN && LN.play) LN.play(id, button); else button.previousElementSibling.click(); break;
      case 'open-day': showRange('day', button.dataset.day); break;
      case 'tslot': break; // the hours and the schedules of the month are handled by schedule-blocks.js and calendar-drag.js
      case 'hours': stretchHours(Number(button.dataset.value), 2); break;
      case 'chip': showRange('day', button.dataset.day, () => { S.editing = id; }); break; // a to-do is edited in its day
      case 'edit': S.editing = id; rerender(); break;
      case 'cancel-edit': S.editing = null; rerender(); break;
      case 'remove': await removeItem(id, button.dataset.label || 'Item').catch(() => {}); break;
      case 'open-project': if (PJ) PJ.open(id, { from: button }); break;
      case 'home-subject': if (LN) go('learning', { before: () => LN.open(id), how: { kind: 'in', at: button, lead: { from: button.querySelector('strong, .nav-clip'), to: '.ln-page-head h1' } } }); break;
      case 'edit-profile': S.editingProfile = true; rerender(); break;
      case 'cancel-profile': S.editingProfile = false; rerender({ focus: 'profile-edit-btn' }); break;
      case 'cover-position': {
        const P = ['center 20%', 'center 52%', 'center 85%'];
        await saveProfile({ coverPosition: P[(P.indexOf(S.user.coverPosition || 'center 52%') + 1) % P.length] }, { focus: button.id || undefined });
        break;
      }
      case 'change-photo': await changePhoto(button.id || undefined); break;
      case 'cover-theme': await saveProfile({ coverTheme: button.dataset.value, coverImageName: null }); break;
      case 'cover-image': {
        try { const picked = await api(() => window.account.pickImage()); if (picked) await saveProfile({ coverImageName: picked.imageName }, { focus: button.id || undefined }); } catch { /* shown */ }
        break;
      }
      case 'theme': chooseTheme(button.dataset.value); break;
      case 'sound': prefs.sound = button.dataset.value; savePrefs(); window.PerflwSound.setLevel(prefs.sound); if (prefs.sound !== 'off') window.PerflwSound.ready().then(() => window.PerflwSound.play('right')); rerender(); break;
      case 'companion': prefs.companion.on = button.dataset.value === 'on'; savePrefs(); rerender(); break;
      case 'read-voice': case 'read-speed': prefs.reading = { ...prefs.reading, [action === 'read-voice' ? 'voice' : 'speed']: button.dataset.value }; savePrefs(); window.PerflwListen.sample('This is how I read your lessons.'); rerender(); break;
      case 'pictures': prefs.pictures = button.dataset.value === 'on'; savePrefs(); rerender(); break;
      case 'motion': prefs.motion = button.dataset.value; savePrefs(); applyMotionPref(); rerender(); break;
      case 'week-start': prefs.weekStart = Number(button.dataset.value); savePrefs(); rerender(); break;
      case 'time-format': prefs.timeFormat = button.dataset.value; savePrefs(); rerender(); break;
      case 'logout': await logout(); break;
      case 'password-open': S.changingPassword = true; rerender(); $('.password-form [name=current]').focus(); break;
      case 'password-close': S.changingPassword = false; rerender({ focus: 'password-change' }); break;
      case 'copy-save': await saveCopy(); break;
      case 'copy-restore': await takeCopyBack(); break;
      case 'new': startNew(button.dataset.value); break;
      case 'chat-cat': {
        prefs.chatCat = button.dataset.value; savePrefs();
        const current = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat);
        if (current && catOf(current) !== chatCat()) { S.activeChat = null; S.renamingChat = false; }
        rerender(); break;
      }
      case 'toggle-output': prefs.chatOutput = prefs.chatOutput === false; savePrefs(); rerender(); break;
      case 'side-archived': S.showArchived = !S.showArchived; renderSidebar(); break;
      case 'start-pop': { try { const chatId = await startChat(); if (CH) { await CH.open(chatId); CH.openPop(button.dataset.pop); } } catch { /* shown */ } break; }
      case 'side-chat': if (S.view === 'chat') { await openChat(id); break; } followCat(id); S.activeChat = id; if (!S.messages[id]) { try { S.messages[id] = await api(() => window.workspaceData.chatMessages(id)); } catch { /* shown */ } } go('chat', { focus: 'chat-input', force: true }); break;
      case 'new-chat': await newChat().catch(() => {}); break;
      case 'open-chat': await openChat(id); break;
      case 'chat-filter': S.showArchived = button.dataset.value === 'archived'; rerender(); break;
      case 'rename-chat': S.renamingChat = true; rerender(); break;
      case 'cancel-rename': S.renamingChat = false; rerender(); break;
      case 'archive-chat': {
        const archived = S.archivedChats.some(c => c.id === S.activeChat);
        try { await api(() => window.workspaceData.archiveChat(S.activeChat, !archived)); await refreshChats(); S.showArchived = !archived; rerender(); toast(archived ? 'Conversation restored.' : 'Conversation archived. Find it under Archived in the sidebar.'); } catch { /* shown */ }
        break;
      }
      case 'delete-chat': {
        const chat = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat); if (!chat) break;
        if (!await confirmDialog({ title: 'Delete this conversation?', text: `“${chat.title}” and its messages will be permanently deleted.` })) break;
        try { await api(() => window.workspaceData.deleteChat(chat.id)); delete S.messages[chat.id]; if (CH) CH.forget(chat.id); S.activeChat = null; await refreshChats(); rerender(); toast('Conversation deleted.'); } catch { /* shown */ }
        break;
      }
      default: break;
    }
  }
  // Only the profile form closes edit mode. A photo/banner save that lands while the
  // form is open (e.g. the image picker resolved after the pencil was clicked) keeps
  // the form and the text typed so far.
  async function saveProfile(changes, { closeEdit = false, focus } = {}) {
    const u = S.user;
    const next = { displayName: u.displayName, bio: u.bio || '', imageName: u.imageName || null, coverImageName: u.coverImageName || null, coverTheme: u.coverTheme || 'aurora', coverPosition: u.coverPosition || 'center 52%', ...changes };
    try {
      const state = await api(() => window.account.saveProfile(next.displayName, next.bio, next.imageName, next.coverImageName, next.coverTheme, next.coverPosition));
      const form = $('[data-form="profile"]');
      const draft = !closeEdit && S.editingProfile && form ? { displayName: form.displayName.value, bio: form.bio.value, active: form.contains(document.activeElement) ? document.activeElement.name : null } : null;
      S.user = state.user;
      if (closeEdit) S.editingProfile = false;
      rerender(draft ? {} : { focus });
      if (draft) {
        const again = $('[data-form="profile"]');
        if (again) {
          again.displayName.value = draft.displayName; again.bio.value = draft.bio;
          if (draft.active && again.elements[draft.active]) again.elements[draft.active].focus();
        }
      }
      return true;
    } catch { return false; }
  }
  async function changePhoto(focus) {
    try { const picked = await api(() => window.account.pickImage()); if (picked) await saveProfile({ imageName: picked.imageName }, { focus }); } catch { /* shown */ }
  }

  async function onSubmit(form) {
    const kind = form.dataset.form;
    const data = new FormData(form);
    const textValue = String(data.get('text') || '').trim();
    if (kind === 'list') {
      if (!textValue) { form.querySelector('[name=text]').focus(); return; }
      const listKind = form.dataset.kind;
      await createItem({ kind: listKind, text: textValue }, { focus: 'list-input' }).catch(() => {});
    } else if (kind === 'home-plan') {
      if (!textValue) { form.querySelector('[name=text]').focus(); return; }
      await createItem({ kind: 'plan', text: textValue, day: S.selected }, { focus: 'home-plan-input' }).catch(() => {});
    } else if (kind === 'home-routine') {
      if (!textValue) { form.querySelector('[name=text]').focus(); return; }
      await createItem({ kind: 'routine', text: textValue }, { focus: 'home-routine-input' }).catch(() => {});
    } else if (kind === 'week-plan') {
      if (!textValue) { S.weekAdd = null; rerender(); return; }
      await createItem({ kind: 'plan', text: textValue, day: form.dataset.day }, { focus: 'week-plan-input' }).catch(() => {}); // the field stays, for the next one
    } else if (kind === 'edit-plan') {
      if (!textValue) { form.querySelector('[name=text]').focus(); return; }
      S.editing = null;
      await updateItem(form.dataset.id, { text: textValue, time: String(data.get('time') || '') }).catch(() => { S.editing = form.dataset.id; });
    } else if (kind === 'edit-item') {
      if (!textValue) { form.querySelector('[name=text]').focus(); return; }
      S.editing = null;
      await updateItem(form.dataset.id, { text: textValue }).catch(() => { S.editing = form.dataset.id; }); // the form keeps what was typed
    } else if (kind === 'profile') {
      const name = String(data.get('displayName') || '').trim();
      if (!name) { form.displayName.focus(); return; }
      await saveProfile({ displayName: name, bio: String(data.get('bio') || '').trim() }, { closeEdit: true, focus: 'profile-edit-btn' });
    } else if (kind === 'password') {
      feedback(form, ''); busy(form, true);
      try { await window.account.changePassword(form.current.value, form.next.value, form.confirmation.value); S.changingPassword = false; rerender({ focus: 'password-change' }); toast('Your password is changed.'); }
      catch (error) { feedback(form, error.message); } finally { busy(form, false); }
    } else if (kind === 'rename-chat') {
      const title = String(data.get('title') || '').trim();
      if (!title) return;
      try { await api(() => window.workspaceData.renameChat(S.activeChat, title)); await refreshChats(); S.renamingChat = false; rerender(); } catch { /* shown */ }
    } else if (kind === 'chat-start') {
      const content = String(data.get('content') || '').trim();
      if (!content) return;
      form.querySelector('textarea').value = '';
      try { await startChat(); if (CH) CH.send(content); else { const message = await api(() => window.workspaceData.addChatMessage(S.activeChat, content)); (S.messages[S.activeChat] = S.messages[S.activeChat] || []).push(message); rerender({ focus: 'chat-input' }); } } catch { /* shown */ }
    } else if (kind === 'chat') {
      const content = String(data.get('content') || '').trim();
      if (!content || !S.activeChat) return;
      if (CH) { CH.submit(form); return; }
      try {
        const message = await api(() => window.workspaceData.addChatMessage(S.activeChat, content));
        (S.messages[S.activeChat] = S.messages[S.activeChat] || []).push(message);
        await refreshChats();
        rerender({ focus: 'chat-input' });
        const msgs = $('.chat-messages'); if (msgs) msgs.scrollTop = msgs.scrollHeight;
      } catch { /* shown */ }
    }
  }

  // ───────────────────────── global events
  function bindWorkspace() {
    document.addEventListener('click', event => {
      const target = event.target;
      if (!target.closest('.menu') && !target.closest('#side-account')) {
        $('#account-menu').hidden = true;
        $('#side-account').setAttribute('aria-expanded', 'false');
      }
      if (!S.user || document.body.classList.contains('is-auth')) return;
      const goButton = target.closest('[data-go]');
      if (goButton) { openPage(goButton.dataset.go); return; }
      const actionEl = target.closest('[data-action]');
      if (actionEl && actionEl.dataset.action.startsWith('toggle-')) return; // handled on change
      if (actionEl) onAction(actionEl, event);
    });
    document.addEventListener('change', async event => {
      const el = event.target;
      if (el.matches && el.matches('[data-chat-move]')) {
        const chatId = S.activeChat; if (!chatId) return;
        try { await api(() => window.workspaceData.setChatCategory(chatId, el.value)); await refreshChats(); prefs.chatCat = el.value; savePrefs(); rerender(); toast(`Moved to ${catLabel(el.value)}.`); } catch { /* shown */ }
        return;
      }
      if (el.dataset.action === 'toggle-plan') {
        const plan = S.items.plan.find(p => p.id === el.dataset.id); if (!plan) return;
        await updateItem(plan.id, { doneOn: el.checked ? plan.day : null }).catch(() => { el.checked = !el.checked; });
      } else if (el.dataset.action === 'toggle-linked') {
        // A project task or milestone ticked on Today: saved in the project tables, then the project lists reload.
        try { await api(() => window.workspaceData.setCompleted(el.dataset.kind, el.dataset.id, el.checked)); } catch { el.checked = !el.checked; return; }
        if (PJ && S.user) await PJ.load(S.user.id);
        if (S.view === 'home') rerender();
      } else if (el.dataset.action === 'toggle-routine') {
        await updateItem(el.dataset.id, { doneOn: el.checked ? todayISO() : null }).catch(() => { el.checked = !el.checked; });
      }
    });
    // The field of a day in the week closes when it is left empty or with Escape.
    const endWeekAdd = () => { if (!S.weekAdd) return; S.weekAdd = null; const form = $('.wk-add-form'); if (form) rerender(); };
    document.addEventListener('focusout', event => { if (event.target.id === 'week-plan-input' && !event.target.value.trim()) setTimeout(() => { if (document.activeElement?.id !== 'week-plan-input') endWeekAdd(); }, 180); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && event.target.id === 'week-plan-input') { event.preventDefault(); event.stopPropagation(); endWeekAdd(); } }, true);
    document.addEventListener('submit', event => {
      const form = event.target.closest('[data-form]');
      if (!form) return;
      event.preventDefault();
      onSubmit(form);
    });
    document.addEventListener('keydown', event => {
      const t = event.target;
      if (t.matches && t.matches('.event-chip') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); t.click(); return; }
      if (t.id === 'chat-input' && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); t.form.requestSubmit(); return; }
      if (S.view === 'home' && homeKey(event)) return;
      if (event.key === 'Escape') {
        if (!$('#search-overlay').hidden || !$('#account-menu').hidden) { closeLayers({ refocus: true }); return; }
        if (S.editingProfile && !S.editing && !S.renamingChat) { S.editingProfile = false; rerender({ focus: 'profile-edit-btn' }); return; }
        if (S.editing || S.renamingChat || S.editingProfile) { S.editing = null; S.renamingChat = false; S.editingProfile = false; rerender(); return; }
      }
      if (!S.user || document.body.classList.contains('is-auth')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearch(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') { event.preventDefault(); SD.toggle(); }
    });
    document.addEventListener('focusout', event => {
      const form = event.target.closest && event.target.closest('[data-form="edit-plan"]');
      if (!form) return;
      if (event.relatedTarget && form.contains(event.relatedTarget)) return;
      setTimeout(() => { if (form.isConnected && S.editing === form.dataset.id) form.requestSubmit(); }, 0);
    });
    bindHomeDrag();
    $('#side-account').addEventListener('click', openAccountMenu);
    $('#side-search').addEventListener('click', openSearch);
    $('#account-menu').addEventListener('keydown', event => {
      const items = $$('.menu-item', event.currentTarget);
      const index = items.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') { event.preventDefault(); items[(index + 1) % items.length].focus(); }
      if (event.key === 'ArrowUp') { event.preventDefault(); items[(index - 1 + items.length) % items.length].focus(); }
      if (event.key === 'Home') { event.preventDefault(); items[0].focus(); }
      if (event.key === 'End') { event.preventDefault(); items[items.length - 1].focus(); }
      if (event.key === 'Tab') closeLayers({ refocus: true }); // Tab leaves the menu from the button that opened it
    });
    const input = $('#search-input');
    input.addEventListener('input', () => runSearch(input.value));
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); moveSearch(1); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); moveSearch(-1); }
      else if (event.key === 'Tab') event.preventDefault(); // the field is the only stop; arrows choose a result
      else if (event.key === 'Enter') { event.preventDefault(); chooseResult(searchIndex); }
    });
    // Moving the pointer moves the one marked result, so Enter always opens the row that looks chosen.
    $('#search-results').addEventListener('pointermove', event => { const r = event.target.closest('.search-result'); if (r && Number(r.dataset.index) !== searchIndex) markSearch(Number(r.dataset.index)); });
    $('#search-results').addEventListener('click', event => { const r = event.target.closest('.search-result'); if (r) chooseResult(Number(r.dataset.index)); });
    $('#search-overlay').addEventListener('click', event => { if (event.target.id === 'search-overlay') closeLayers({ refocus: true }); });
    // Day rollover: refresh routine ticks, Today labels and analytics after midnight.
    setInterval(() => { if (!dayTurned()) { refreshToday(); } }, 60000);
  }
  /* A new day: the date card, ticks and Today move on. Text being typed is never repainted away; the next minute tries again.
     Returns true when the day changed (or is waiting to). */
  const DATED = ['home', 'routine', 'activities', 'analytics', 'whim'];
  function dayTurned() {
    const today = todayISO();
    if (today === S.lastToday) return false;
    if (!S.user || document.body.classList.contains('is-auth')) { S.lastToday = today; return true; }
    const at = document.activeElement; const stage = $('#stage'); const inside = !!at && stage.contains(at);
    const writing = inside && (at.isContentEditable || (at.matches('input:not([type="checkbox"]):not([type="radio"]), textarea') && at.value !== at.defaultValue));
    if (writing || S.editing || S.editingProfile || homeDrag || dropConfirm || (SB && SB.isOpen()) || (CD && CD.active())) return true;
    const followed = S.selected === S.lastToday; S.lastToday = today;
    if (followed) selectDate(today); // looking at "today" keeps showing today
    if (DATED.includes(S.view)) rerender({ focus: (inside && at.id) || undefined }); else renderSidebar();
    return true;
  }

  // ───────────────────────── the companion: what it may use of this page
  function companionTools() {
    const clock = m => fmtTime(hhmmOf(m)); const now = () => `It is ${longDate(todayISO())}, ${clock(nowMinutes())}.`;
    return {
      state: () => S, prefs: () => prefs, save: savePrefs, icon, esc, toast, announce, stamp, go, chat: CH,
      newTalk: async category => { const id = await api(() => window.workspaceData.createChat('New conversation', category)); await refreshChats(); S.messages[id] = []; repaintLists(); return id; },
      messages: async id => { if (!S.messages[id]) { try { S.messages[id] = await api(() => window.workspaceData.chatMessages(id)); } catch { /* shown; read again the next time */ } } },
      openTalk: id => { if (id) followCat(id); S.renamingChat = false; go('chat', { focus: 'chat-input', before: () => { S.activeChat = id || null; } }); },
      addTodo: async ({ text, days, time }) => { const item = await createItem({ kind: 'plan', text, day: addDays(todayISO(), days), ...(time ? { time } : {}) }); return { id: item.id, text: item.text, when: item.time ? fmtTime(item.time) : '' }; },
      dropTodo: async id => { await api(() => window.plannerData.remove(id)); S.items.plan = S.items.plan.filter(p => p.id !== id); rerender(); },
      play: id => { if (LN) LN.play(id); },
      page: {
        view: () => S.view, range: () => prefs.range, isToday: () => S.selected === todayISO(), dayName: () => longDate(S.selected), viewTitle: () => (VIEWS[S.view] ? VIEWS[S.view].title : ''),
        learning: () => (LN ? LN.where() : { kind: 'learning', title: 'Learning' }), project: () => (PJ ? PJ.where() : null),
        day: () => {
          const today = todayISO(); const minute = nowMinutes(); const eventsOn = day => (SB ? SB.on(day).map(e => ({ ...SB.spanOf(e), title: e.title, place: e.location })).sort((a, b) => a.start - b.start) : []);
          const todosOn = day => todosFor(day).filter(t => t.tick).map(t => ({ title: t.title, time: t.time ? TL.minutesOf(t.time) : null, done: t.done })); const events = eventsOn(today); const todos = todosOn(today); const routine = S.items.routine.map(r => ({ title: r.text, done: routineDone(r) }));
          const text = window.PerflwCompanionModel.dayText({ date: longDate(today), time: clock(minute), events: events.map(e => ({ title: e.title, place: e.place, when: `${clock(e.start)}${e.end ? ` to ${clock(e.end)}` : ''}`, over: Boolean(e.end) && e.end <= minute })), todos: todos.map(t => ({ ...t, time: t.time == null ? '' : clock(t.time) })), routine });
          /* The facts as they are, for the answers that need no AI (companion-answers.js). Asked for only when a question is sent. */
          const data = () => {
            const soon = []; for (let days = -30; days <= 14; days += 1) { const day = addDays(today, days); for (const e of linkedFor(day)) if (!e.done && e.kind !== 'schedule') soon.push({ title: e.title, days, when: longDate(day), project: e.project, projectId: e.projectId }); if (days >= 0) for (const p of plansFor(day)) if (!p.doneOn) soon.push({ title: p.text, days, when: longDate(day), project: '', projectId: '' }); }
            const next = addDays(today, 1); return { now: minute, clock, events: events.map(e => ({ ...e, end: e.end || e.start + 60 })), todos, routine, tomorrow: { events: eventsOn(next), todos: todosOn(next) }, soon, study: LN && LN.nexts ? LN.nexts() : [] };
          };
          return { now: now(), text, data };
        },
      },
    };
  }

  // ───────────────────────── boot
  async function boot() {
    if (AF) AF.init({ esc, icon, toast, confirmDialog, go, stamp, closeLayers });
    if (CH) CH.init({ esc, icon, toast, confirmDialog, go, stamp, state: () => S, rerender, repaintLists });
    if (SB) SB.init({ api, toast, confirmDialog, fmtTime, calFocus: () => S.calFocus, projects: () => (PJ ? PJ.list() : []),
      planById: id => S.items.plan.find(p => p.id === id) || null,
      tone: eventTone, repaint: () => rerender(), weekStart: () => prefs.weekStart, shows: day => calendarTools().shows(day), openDay: day => { if (S.view === 'home') showRange(prefs.range, day); },
      timerChanged: () => { refreshToday(); },
      changed: async () => { if (PJ && S.user) await PJ.load(S.user.id); if (S.view === 'home') rerender(); } });
    if (CE) CE.init(calendarTools()); if (CD) CD.init(calendarTools());
    if (PJ) PJ.init({ icon, toast, confirmDialog, go, stamp, api, rerender, pageHead, fmtTime, openDay, toneOf, view: () => S.view });
    window.PerflwListen.init({ prefs: () => prefs.reading || {} }); window.PerflwListen.voices();
    if (LN) LN.init({ icon, toast, confirmDialog, reduceMotion, toneOf, tile, tones: { settle: settleTones, holder: (tone, id) => TN.holder(prefs.tones, tone, subjectIds(), id), choose: (id, tone) => keepTones(TN.choose(prefs.tones, id, tone, subjectIds())), next: () => TN.settle(prefs.tones, [...subjectIds(), 'next']).next }, go, view: () => S.view, refreshNav: () => renderSidebar(), pictures: { get: () => prefs.pictures !== false, set: on => { prefs.pictures = Boolean(on); savePrefs(); } } });
    TC.init({ icon, dot, tile, toneOf, todosFor, todoRow, addDays, longDate, fmtTime, routineDone, routine: () => S.items.routine, kindName: kind => LINK_KIND[kind], subjects: lastSubjects, nextText: id => LN.nextText(id), canPlay: id => LN.canPlay(id), moreSubjects: () => LN.loadNext(lastSubjects().map(x => x.id)),
      dayName: day => (day === addDays(todayISO(), 1) ? 'Tomorrow' : DAYS[parse(day).getDay()]) });
    if (CO) CO.init(companionTools());
    applyMotionPref(); window.PerflwSound.setLevel(prefs.sound); window.windowControls.setMode(TH.LIST.find(t => t.id === prefs.theme).mode).catch(() => {});
    $('#stage').addEventListener('keydown', themeKey);
    initWindowControls();
    bindAuth();
    bindWorkspace();
    SD.init({ prefs: () => prefs, save: savePrefs, announce });
    if (!window.account) { showScene('login-page'); return; }
    window.dataCopy.restored().then(last => { if (!last) return; if (last.restored) toast(`Your copy is back. What was here before is kept in “${last.kept}”.`); else toast(`The copy could not be taken back, so everything is as it was. ${last.reason}`, { error: true }); }).catch(() => {});
    try { await route(await window.account.state()); }
    catch (error) { showScene('login-page'); toast(error.message || 'Could not open your account.', { error: true }); }
  }
  boot();
})();
