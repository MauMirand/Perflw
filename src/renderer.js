'use strict';
/* Perflw renderer — planner design (Calendar, Whim, Routine, Activities, Analytics, Chat, Home, Settings) */
(() => {
  // ───────────────────────── helpers
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const MON3 = MONTHS.map(m => m.slice(0, 3));
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const PREFS_KEY = 'perflw-ui-v2';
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
  const DEFAULT_PREFS = { collapsed: false, calView: 'week', weekStart: 0, timeFormat: '12', motion: 'auto', view: 'home', chatCat: 'work', chatOutput: true, homeLayout: null, pins: [], tones: {} };
  let prefs = { ...DEFAULT_PREFS };
  try { prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { /* storage unavailable */ }
  delete prefs.navGroups; // the folding menu groups of the earlier sidebar
  const TN = window.PerflwTones;
  prefs.tones = TN.clean(prefs.tones);
  prefs.pins = Array.isArray(prefs.pins) ? prefs.pins.filter(p => p && typeof p.id === 'string' && ['subject', 'project'].includes(p.kind)) : [];
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };
  // Shared motion helpers and the one "is motion allowed" check live in motion.js.
  const MO = window.PerflwMotion;
  const reduceMotion = () => MO.reduced();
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
  // Project pages (upper project tabs and the block editor) live in projects.js. Calendar stays its own page.
  const PJ = window.PerflwProjects || null;
  const SB = window.PerflwSchedules || null;
  const TL = window.PerflwDayTimeline || null;
  const LN = window.PerflwLearning || null;
  // Today page card order (pure layout rules) lives in home-layout.js.
  const HL = window.PerflwHomeLayout;

  // ───────────────────────── state
  const now = new Date();
  const S = {
    user: null, version: '',
    view: 'calendar', selected: iso(now), year: now.getFullYear(), month: now.getMonth(),
    items: { plan: [], whim: [], routine: [], activity: [], learning: [] },
    chats: [], archivedChats: [], showArchived: false, activeChat: null, messages: {},
    pending: null, // the page being opened while the old one fades (120 ms); the menu already shows it
    justTicked: null, editing: null, renamingChat: false, editingProfile: false, justAdded: null, planTime: '', scrollToMorning: true,
    lastToday: iso(now)
  };

  // ───────────────────────── toasts / confirm
  const TOASTS_MAX = 3;
  function toast(message, { error = false, action = null, timeout = 4200 } = {}) {
    const stack = $('#toasts');
    // The same message again replaces the old one; more than three at once would cover the page.
    const open = () => $$('.toast:not(.leaving)', stack);
    for (const old of open()) if (!action && old.firstChild.textContent === String(message) && !old.querySelector('button')) old.dispatchEvent(new Event('toast-drop'));
    for (const old of open().slice(0, Math.max(0, open().length - (TOASTS_MAX - 1)))) old.dispatchEvent(new Event('toast-drop'));
    const box = document.createElement('div');
    box.className = `toast${error ? ' error' : ''}`;
    box.setAttribute('role', error ? 'alert' : 'status');
    const text = document.createElement('span'); text.textContent = message; box.append(text);
    let timer;
    const close = () => { clearTimeout(timer); if (!box.classList.contains('leaving')) MO.leave(box, 'leaving', () => box.remove()); };
    const wait = ms => { clearTimeout(timer); timer = setTimeout(close, ms); };
    if (action) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = action.label;
      button.addEventListener('click', async () => {
        if (box.classList.contains('leaving')) return;
        close();
        try { await action.run(); } catch { /* api() has already shown why */ }
      });
      box.append(button);
    }
    box.addEventListener('toast-drop', close);
    // Reading it or reaching for Undo keeps it open.
    for (const type of ['mouseenter', 'focusin']) box.addEventListener(type, () => clearTimeout(timer));
    for (const type of ['mouseleave', 'focusout']) box.addEventListener(type, () => wait(1600));
    stack.append(box);
    wait(timeout);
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
  async function logout() {
    closeLayers();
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
    if (SB) SB.reset();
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
    S.view =['calendar','whim','routine','learning','activities','analytics','chat','home','settings','automation','agents','skills'].includes(prefs.view) ? prefs.view : 'calendar';
    S.scrollToMorning = true;
    renderAll(true);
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
  let swapTimer = null;
  const PAGE_ORDER = ['home', 'calendar', 'routine', 'activities', 'analytics', 'learning', 'whim', 'automation', 'agents', 'skills', 'chat', 'settings'];
  const navView = () => S.pending || S.view;
  /* Opens a page. `then` runs once the page is on screen, for anything that opens on top of it. */
  function go(view, { focus, force = false, then = null } = {}) {
    // Leaving the Agents or Skills page with unsaved file or settings edits asks first.
    if (!force && AF && view !== S.view && (S.view === 'agents' || S.view === 'skills') && AF.hasUnsaved()) {
      confirmDialog({ title: 'Discard unsaved changes?', text: 'Your edits have not been saved.' }).then(ok => { if (ok) { AF.discardUnsaved(); go(view, { focus, force: true, then }); } });
      return;
    }
    closeLayers();
    cancelHomeDrag(true); // a Today card held mid-drag goes back without saving
    const stage = $('#stage');
    clearTimeout(swapTimer);
    if (view === S.view && !focus) {
      // Back to the page still on screen before the other one opened: stay here.
      if (S.pending) { S.pending = null; stage.className = 'stage'; renderSidebar(); }
      if (then) then();
      return;
    }
    if (PJ && S.view === 'whim' && view !== 'whim') PJ.flush(); // project edits stay in their tab; this only saves them
    const from = PAGE_ORDER.indexOf(S.view); const to = PAGE_ORDER.indexOf(view);
    const apply = () => {
      if (SB) SB.close();
      S.pending = null;
      S.view = view; S.editing = null; S.renamingChat = false; S.editingProfile = false;
      prefs.view = view; savePrefs();
      if (view === 'calendar') S.scrollToMorning = true;
      renderAll(true, from === to ? '' : from < to ? 'from-below' : 'from-above');
      $('#main-panel').scrollTop = 0;
      if (focus) focusLater(focus);
      if (then) then();
    };
    if (view === S.view || reduceMotion()) { apply(); return; }
    // The menu answers the click at once; the page follows after its short fade.
    S.pending = view; renderSidebar();
    stage.className = 'stage view-out';
    swapTimer = setTimeout(apply, 120);
  }
  function focusLater(id) { requestAnimationFrame(() => { const el = document.getElementById(id); if (el) el.focus(); }); }

  function renderAll(animate = false, direction = '') {
    renderSidebar();
    renderStage(animate, direction);
  }
  function rerender({ focus } = {}) {
    const panel = $('#main-panel');
    const grid = $('.timegrid-scroll');
    const active = document.activeElement;
    const restore = active && active.dataset && active.dataset.action && active.dataset.id ? `[data-action="${active.dataset.action}"][data-id="${CSS.escape(active.dataset.id)}"]` : null;
    const keep = { main: panel.scrollTop, grid: grid ? grid.scrollTop : null, list: $('.plan-list') ? $('.plan-list').scrollTop : null, msgs: $('.chat-messages') ? $('.chat-messages').scrollTop : null };
    const stage = $('#stage'); const rows = MO.take(stage); const strips = MO.takeStrips(stage);
    renderSidebar(false);
    renderStage(false);
    panel.scrollTop = keep.main;
    const newGrid = $('.timegrid-scroll'); if (newGrid && keep.grid !== null) newGrid.scrollTop = keep.grid;
    const newList = $('.plan-list'); if (newList && keep.list !== null) newList.scrollTop = keep.list;
    MO.settle(stage, rows); MO.settleStrips(stage, strips);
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
  function toneOf(id) {
    if (!(id in prefs.tones)) { prefs.tones = TN.assign(prefs.tones, [id]); savePrefs(); }
    return prefs.tones[id];
  }
  const dot = id => `<span class="dot" data-tone="${toneOf(id)}" aria-hidden="true"></span>`;
  /* The menu has one entry per area. Pages that belong to an area light its entry, and the open area lists its own pages below it. */
  const AREAS = { home: ['home', 'routine'], calendar: ['calendar', 'activities', 'analytics'], learning: ['learning'], whim: ['whim'], chat: ['chat'], automation: ['automation', 'agents', 'skills'] };
  const areaOf = view => Object.keys(AREAS).find(a => AREAS[a].includes(view)) || view;
  function navItem(view, label, iconName, { tag = '', sub = false } = {}) {
    const here = navView() === view; const active = sub ? here : areaOf(navView()) === view;
    return `<button class="nav-item${sub ? ' nav-sub' : ''}${active ? ' active' : ''}" type="button" data-go="${view}"${here ? ' aria-current="page"' : ''}>${sub ? '' : icon(iconName)}<span>${esc(label)}</span>${tag ? `<small class="nav-item-tag">${esc(tag)}</small>` : ''}</button>`;
  }
  function navIcon(view, label, iconName) {
    const here = navView() === view; const active = areaOf(navView()) === view || here;
    return `<button class="nav-icon-btn${active ? ' active' : ''}" type="button" data-go="${view}" data-tip="${esc(label)}" aria-label="${esc(label)}"${here ? ' aria-current="page"' : ''}>${icon(iconName)}</button>`;
  }
  function chatRows() {
    const pool = (S.showArchived ? S.archivedChats : S.chats).filter(c => catOf(c) === chatCat());
    const archivedCount = S.archivedChats.filter(c => catOf(c) === chatCat()).length;
    return `<button class="nav-item nav-sub" type="button" data-action="new-chat"><span>New session</span>${icon('plus', 'class="nav-end"')}</button>
      ${pool.slice(0, 6).map(c => `<button class="nav-item nav-sub${navView() === 'chat' && S.activeChat === c.id ? ' active' : ''}" type="button" data-action="side-chat" data-id="${c.id}" title="${esc(c.title)}"><span class="nav-clip">${esc(c.title)}</span></button>`).join('')}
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
    const tones = TN.assign(prefs.tones, all.map(x => x.id));
    if (tones !== prefs.tones) { prefs.tones = tones; savePrefs(); }
    const pinned = prefs.pins.map(p => all.find(x => x.id === p.id && x.kind === p.kind)).filter(Boolean);
    const recent = all.filter(x => !pinned.includes(x)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, Math.max(0, 5 - pinned.length));
    return { pinned, recent };
  }
  function shortcutRow(x, pinned) {
    return `<li class="side-pin" data-flip="pin-${esc(x.id)}"><button class="nav-item" type="button" data-action="${x.kind === 'subject' ? 'home-subject' : 'open-project'}" data-id="${esc(x.id)}" title="${esc(x.name)}">${dot(x.id)}<span class="nav-clip">${esc(x.name)}</span></button>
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
  function renderSidebar(animate = false) {
    const nav = $('#sidebar'); const area = areaOf(navView());
    nav.classList.toggle('collapsed', prefs.collapsed);
    const toggle = $('#sidebar-toggle');
    toggle.setAttribute('aria-label', prefs.collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    toggle.setAttribute('aria-expanded', String(!prefs.collapsed));
    toggle.title = `${prefs.collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl+B)`;
    $('.side-settings', nav).classList.toggle('active', navView() === 'settings');
    if (S.user) { paintAvatar($('#side-avatar'), S.user.image, S.user.displayName); $('#side-user').textContent = S.user.displayName || ''; }
    const swoop = animate ? ' swoop-in' : '';
    const { pinned, recent } = shortcuts();
    const automate = [['automation', 'Workflows', 'flow'], ['agents', 'Agents', 'agent'], ['skills', 'Skills', 'skill']];
    const html = prefs.collapsed ? `
      <div class="nav-collapsed${swoop}">
        ${navIcon('home', 'Today', 'home')}
        ${navIcon('calendar', 'Calendar', 'calendar')}
        ${navIcon('learning', 'Learning', 'learning')}
        ${navIcon('whim', 'Projects', 'folder')}
        ${navIcon('chat', 'Chat', 'chat')}
        ${area === 'automation' ? automate.map(([v, label, ic]) => `<button class="nav-icon-btn${navView() === v ? ' active' : ''}" type="button" data-go="${v}" data-tip="${label}" aria-label="${label}"${navView() === v ? ' aria-current="page"' : ''}>${icon(ic)}</button>`).join('') : navIcon('automation', 'Automate', 'flow')}
      </div>` : `
      <div class="nav-expanded${swoop}">
        <div class="nav-main">
          ${navItem('home', 'Today', 'home')}
          ${navItem('calendar', 'Calendar', 'calendar')}
          ${navItem('learning', 'Learning', 'learning', { tag: LN && LN.profile() !== 'study' ? LN.profile() : '' })}
          ${navItem('whim', 'Projects', 'folder')}
          ${navItem('chat', 'Chat', 'chat')}
          ${area === 'chat' ? `<div class="nav-subs" role="group" aria-label="Chat sessions">${chatRows()}</div>` : ''}
          ${navItem('automation', 'Automate', 'flow')}
          ${area === 'automation' ? `<div class="nav-subs" role="group" aria-label="Automate">${automate.map(([v, label]) => navItem(v, label, '', { sub: true })).join('')}</div>` : ''}
        </div>
        ${pinned.length ? `<section class="side-group" aria-label="Pinned"><h2 class="side-label">Pinned</h2><ul>${pinned.map(x => shortcutRow(x, true)).join('')}</ul></section>` : ''}
        ${recent.length ? `<section class="side-group" aria-label="Recent"><h2 class="side-label">Recent</h2><ul>${recent.map(x => shortcutRow(x, false)).join('')}</ul></section>` : ''}
      </div>`;
    const body = $('#sidebar-body');
    if (html === sidebarHtml && body.firstElementChild) return; // nothing new: keep focus and running motion
    sidebarHtml = html;
    const old = $('.nav-item.active:not(.nav-sub), .nav-icon-btn.active', body); const from = old && !animate ? old.getBoundingClientRect() : null;
    body.innerHTML = html;
    if (from) MO.glide(body.firstElementChild, from, $('.nav-item.active:not(.nav-sub), .nav-icon-btn.active', body));
  }
  let sidebarTimer = null;
  function toggleSidebar() {
    clearTimeout(sidebarTimer);
    const flip = () => { prefs.collapsed = !prefs.collapsed; savePrefs(); renderSidebar(!reduceMotion()); };
    if (reduceMotion()) { flip(); return; }
    const body = $('#sidebar-body').firstElementChild;
    if (body) body.className = `${body.className.replace(' swoop-in', '')} swoop-out`;
    sidebarTimer = setTimeout(flip, 90);
  }

  const VIEWS = {
    calendar: { render: renderCalendar },
    whim: { title: 'Projects', subtitle: 'Keep every idea and project in one place.', render: () => (PJ ? PJ.render() : '<p class="empty">Projects are unavailable.</p>'), mount: () => { if (PJ) PJ.mount(); } },
    routine: { title: 'Routine', subtitle: 'Your daily checklist. Ticks reset each day.', render: () => renderList('routine') },
    learning: { title: 'Learning', subtitle: 'Subjects you are studying.', render: () => (LN ? LN.render() : '<p class="empty">Learning is unavailable.</p>'), mount: () => { if (LN) LN.mount(); } },
    activities: { title: 'Activities', subtitle: 'Log what you did and when.', render: () => renderList('activity') },
    analytics: { title: 'Analytics', subtitle: 'A quick look at how your days are going.', render: renderAnalytics },
    chat: { title: 'Chat', subtitle: 'Conversations with their own model, workflow and skills.', render: renderChat, mount: () => { if (CH) CH.mount(); } },
    home: { title: 'Today', render: renderHome },
    settings: { title: 'Settings', subtitle: 'Manage your preferences for this workspace.', render: renderSettings },
    ...(AF ? AF.views : {})
  };
  function renderStage(animate, direction = '') {
    const stage = $('#stage');
    const view = VIEWS[S.view] || VIEWS.calendar;
    // A Today card is held or settling: repaint after the drop instead of pulling the page out from under it.
    if (homeDrag && homeDrag.lifted && S.view === 'home') { homeDrag.dirty = true; return; }
    stage.className = `stage${animate && !reduceMotion() ? ` view-in ${direction}` : ''}`.trim();
    if (S.view !== 'learning') document.body.classList.remove('focus-study', 'focus-quiz'); // the sidebar is back
    stage.innerHTML = view.render();
    if (view.mount) view.mount(stage);
    applyDynamic(stage);
    if (SB && S.view === 'calendar') SB.mount(stage);
    if (S.justAdded) { const el = stage.querySelector(`[data-id="${CSS.escape(S.justAdded)}"]`); if (el) el.classList.add('item-in'); S.justAdded = null; }
    if (S.justTicked) { const el = stage.querySelector(`.check[data-id="${CSS.escape(S.justTicked)}"]`); if (el) el.classList.add('just-ticked'); S.justTicked = null; }
    if (S.view === 'calendar' && S.scrollToMorning) {
      const grid = $('.timegrid-scroll', stage);
      if (grid) { const row = grid.querySelector('[data-hour="6"]'); const allDay = grid.querySelector('[data-hour="all"]'); if (row && allDay) grid.scrollTop += row.getBoundingClientRect().top - grid.getBoundingClientRect().top; S.scrollToMorning = false; }
    }
    if (S.view === 'chat') { const msgs = $('.chat-messages', stage); if (msgs) msgs.scrollTop = msgs.scrollHeight; }
    const editor = stage.querySelector('[data-autofocus]');
    if (editor) { editor.focus(); if (editor.select) editor.select(); }
  }
  const pageHead = (title, subtitle, extra = '') => `<header class="page-head"><div><h1 tabindex="-1">${esc(title)}</h1><p class="subtitle">${esc(subtitle)}</p></div>${extra}</header>`;

  // ───────────────────────── calendar
  function calLabel() {
    const cv = prefs.calView;
    if (cv === 'month') return `${MONTHS[S.month]} ${S.year}`;
    if (cv === 'day') return longDate(S.selected);
    const days = weekDays(); const a = parse(days[0]); const b = parse(days[6]);
    // The year only shows when it is not this one.
    const year = b.getFullYear() === new Date().getFullYear() ? '' : `, ${b.getFullYear()}`;
    return a.getMonth() === b.getMonth() ? `${MONTHS[a.getMonth()]} ${a.getDate()} to ${b.getDate()}${year}` : `${MON3[a.getMonth()]} ${a.getDate()} to ${MON3[b.getMonth()]} ${b.getDate()}${year}`;
  }
  function weekDays() {
    const sel = parse(S.selected);
    const offset = (sel.getDay() - prefs.weekStart + 7) % 7;
    const start = iso(new Date(sel.getFullYear(), sel.getMonth(), sel.getDate() - offset));
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  function selectDate(day) {
    const d = parse(day);
    S.selected = day; S.year = d.getFullYear(); S.month = d.getMonth(); S.editing = null; S.calFocus = null;
  }
  /* Opens Calendar on a date and marks the linked project record (schedule, task, milestone or deadline) there. */
  function openCalendar(day, ref) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day || '')) return;
    selectDate(day); S.calFocus = ref || null; S.scrollToMorning = true;
    if (S.view === 'calendar') rerenderCalendar(); else go('calendar');
  }
  // Project records for a day. They are read from the project tables, never copied into plans.
  const linkedFor = day => (PJ ? PJ.entriesFor(day) : []);
  const LINK_KIND = { schedule: 'Schedule', task: 'Task', milestone: 'Milestone', deadline: 'Deadline' };
  const linkChip = e => `<span class="event-chip linked${e.done ? ' done' : ''}${S.calFocus === e.id ? ' focus' : ''}" role="button" tabindex="0" data-action="open-project" data-id="${esc(e.projectId)}" title="${esc(`${LINK_KIND[e.kind]} · ${e.project}`)}">${e.time ? `${esc(fmtTime(e.time))} ` : ''}${esc(e.title)}</span>`;
  function shiftPeriod(direction) {
    const cv = prefs.calView;
    if (cv === 'month') {
      let m = S.month + direction, y = S.year;
      if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
      S.month = m; S.year = y;
      const sel = parse(S.selected);
      if (sel.getMonth() !== m || sel.getFullYear() !== y) {
        // A new month opens on today when today is in it, otherwise on its 1st (not on the same day number).
        const now = parse(todayISO());
        S.selected = now.getMonth() === m && now.getFullYear() === y ? todayISO() : iso(new Date(y, m, 1));
      }
    } else selectDate(addDays(S.selected, direction * (cv === 'week' ? 7 : 1)));
    rerenderCalendar();
    const body = $('.cal-body'); if (body && !reduceMotion()) body.className = `cal-body ${direction > 0 ? 'cal-next' : 'cal-prev'}`;
  }
  let calTimer = null;
  function switchCalView(cv) {
    if (prefs.calView === cv) return;
    clearTimeout(calTimer);
    const apply = () => { prefs.calView = cv; savePrefs(); S.scrollToMorning = true; const d = parse(S.selected); S.year = d.getFullYear(); S.month = d.getMonth(); rerender(); };
    const body = $('.cal-body');
    if (!body || reduceMotion()) { apply(); return; }
    body.className = 'cal-body cal-out';
    calTimer = setTimeout(() => { apply(); const next = $('.cal-body'); if (next && !reduceMotion()) next.className = 'cal-body cal-in'; }, 100);
  }
  function rerenderCalendar() { rerender(); }

  function renderCalendar() {
    const cv = prefs.calView;
    const pill = (name, label) => `<button class="toggle-pill${cv === name ? ' active' : ''}" type="button" data-action="cal-view" data-value="${name}" aria-pressed="${cv === name}">${label}</button>`;
    let body = '';
    if (cv === 'month') body = renderMonth();
    else if (cv === 'week') body = renderWeek();
    else body = renderDay();
    const away = cv === 'month' ? !(S.year === new Date().getFullYear() && S.month === new Date().getMonth()) : cv === 'week' ? !weekDays().includes(todayISO()) : S.selected !== todayISO();
    return `
      <div class="cal-layout cal-${cv}">
        <header class="cal-head">
          <h1 class="cal-label" tabindex="-1" aria-live="polite">${esc(calLabel())}</h1>
          <div class="cal-nav">
            <button class="icon-btn" type="button" data-action="cal-prev" aria-label="Previous ${cv}">${icon('left')}</button>
            <button class="icon-btn" type="button" data-action="cal-next" aria-label="Next ${cv}">${icon('right')}</button>
            <button class="today-btn${away ? '' : ' here'}" type="button" data-action="cal-today">Today</button>
          </div>
          <div class="cal-toolbar-right">
            <button class="icon-btn timer-btn${SB && SB.timerRunning() ? ' running' : ''}" type="button" data-action="timer" aria-label="Timer" aria-haspopup="dialog" title="Timer">${icon('clock')}</button>
            <div class="toggle-track" role="group" aria-label="Calendar view">${pill('day', 'Day')}${pill('week', 'Week')}${pill('month', 'Month')}</div>
            <button class="btn cal-new-btn" type="button" data-action="cal-new" title="New schedule on the selected day (or drag across empty hours)">${icon('plus')}New</button>
          </div>
        </header>
        <section class="cal-area" aria-label="Calendar"><div class="cal-body">${body}</div></section>
        ${cv === 'week' ? '' : renderPlanPanel()}
      </div>`;
  }
  function dowOrder() { return Array.from({ length: 7 }, (_, i) => (i + prefs.weekStart) % 7); }
  function renderMonth() {
    const first = new Date(S.year, S.month, 1);
    const offset = (first.getDay() - prefs.weekStart + 7) % 7;
    const today = todayISO();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(S.year, S.month, 1 - offset + i);
      const key = iso(d);
      const plans = S.items.plan.filter(p => p.day === key);
      const n = plans.length;
      const linked = linkedFor(key);
      const cls = ['cell', d.getMonth() !== S.month ? 'outside' : '', key === today ? 'today' : '', key === S.selected ? 'selected' : ''].filter(Boolean).join(' ');
      const dots = plans.slice(0, 5).map(() => '<span class="cell-dot"></span>').join('')
        + linked.slice(0, 3).map(e => `<span class="cell-dot linked" data-tone="${toneOf(e.projectId)}"></span>`).join('')
        // Schedules show by title (below); only those beyond the two titles get a dot each.
        + Array.from({ length: Math.min(3, Math.max(0, (SB ? SB.unlinkedCount(key) : 0) - 2)) }, () => '<span class="cell-dot sched"></span>').join('');
      cells.push(`<button class="${cls}" type="button" data-action="pick-day" data-day="${key}" aria-label="${esc(`${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${n ? `, ${n} ${n === 1 ? 'plan' : 'plans'}` : ''}${linked.length ? `, ${linked.length} from projects` : ''}`)}" aria-pressed="${key === S.selected}">
        <span>${d.getDate()}</span>
        ${SB ? SB.eventsFor(key).slice(0, 2).map(e => `<span class="cell-ev" data-tone="${eventTone(e)}" title="${esc(e.title)}">${esc(e.title)}</span>`).join('') : ''}
        <span class="cell-foot"><span class="cell-count">${n ? `${n} ${n === 1 ? 'plan' : 'plans'}` : ''}</span><span class="cell-dots">${dots}</span></span>
      </button>`);
    }
    return `<div class="dow-row" aria-hidden="true">${dowOrder().map(i => `<div class="dow">${DAYS[i].slice(0, 3)}</div>`).join('')}</div>
      <div class="month-grid">${cells.join('')}</div>
      <p class="hint month-hint">Tip: double-click a day to open it in Day view, or use New to add a schedule.</p>`;
  }
  function chip(plan) {
    return `<span class="event-chip${plan.doneOn ? ' done' : ''}" role="button" tabindex="0" data-action="chip" data-id="${plan.id}" data-day="${plan.day}" title="${esc(`${plan.time ? fmtTime(plan.time) + ' · ' : ''}${plan.text}`)}">${plan.time ? `${esc(fmtTime(plan.time))} ` : ''}${esc(plan.text)}</span>`;
  }
  function hourRows(days, { single = false } = {}) {
    const rows = [];
    const sorted = Object.fromEntries(days.map(day => [day, plansFor(day)]));
    rows.push(`<div class="time-row" data-hour="all"><div class="time-label">All day</div>${days.map(day => {
      const list = sorted[day].filter(p => !p.time);
      return `<div class="slot" role="button" tabindex="-1" data-action="slot" data-day="${day}" data-time="" aria-label="Add an all-day plan on ${esc(longDate(day))}">${list.map(chip).join('')}${linkedFor(day).filter(e => !e.time).map(linkChip).join('')}</div>`;
    }).join('')}</div>`);
    // Timed hours: click for a 1-hour schedule, drag for any length, right-click to set one (schedule-blocks.js).
    const hours = [];
    for (let h = 0; h < 24; h++) {
      hours.push(`<div class="time-row" data-hour="${h}"><div class="time-label">${hourLabel(h)}</div>${days.map(day => {
        const list = sorted[day].filter(p => p.time && Number(p.time.slice(0, 2)) === h);
        const linked = linkedFor(day).filter(e => e.time && Number(e.time.slice(0, 2)) === h && !(SB && e.kind === 'schedule'));
        return `<div class="slot" role="button" tabindex="-1" data-action="${SB ? 'tslot' : 'slot'}" data-day="${day}" data-time="${pad(h)}:00" aria-label="${SB ? 'Add a schedule' : 'Add a plan'} at ${hourLabel(h)} on ${esc(longDate(day))}">${list.map(chip).join('')}${linked.map(linkChip).join('')}</div>`;
      }).join('')}</div>`);
    }
    rows.push(`<div class="tg-hours">${hours.join('')}${SB ? SB.layerHtml(days) : ''}</div>`);
    return rows.join('');
  }
  /* Week view: seven rows, one per day, with the hours running across. The hours fit what is planned (8 AM to 5 PM or more). */
  function renderWeek() {
    const days = weekDays(); const today = todayISO(); const now = nowMinutes(); const here = days.includes(today);
    const live = SB && here ? SB.liveOn(today) : null;
    const timed = days.flatMap(day => timedItems(day).filter(i => i.end != null)); if (live) timed.push(SB.spanOf(live));
    const ax = TL.axis(timed, { from: 8, to: 17, now: here ? now : null });
    const hours = Array.from({ length: ax.to - ax.from }, (_, i) => ax.from + i);
    const labels = TL.ticks(ax, 12).map(t => `<span data-x="${t.at}">${hourLabel(t.hour)}</span>`).join('');
    const row = day => {
      const d = parse(day); const on = day === today;
      const todos = todoToday(day); const open = todos.filter(r => !r.done); const list = open.length ? open : todos;
      const chipOf = r => (r.plan ? `<span class="event-chip${r.done ? ' done' : ''}" role="button" tabindex="0" data-action="chip" data-id="${esc(r.id)}" data-day="${day}" title="${esc(`${r.time ? `${fmtTime(r.time)} · ` : ''}${r.title}`)}">${r.time ? `<small>${esc(fmtTime(r.time))}</small> ` : ''}${esc(r.title)}</span>`
        : `<span class="event-chip linked${r.done ? ' done' : ''}${S.calFocus === r.id ? ' focus' : ''}" role="button" tabindex="0" data-action="open-project" data-id="${esc(r.entry.projectId)}" title="${esc(`${LINK_KIND[r.entry.kind]} · ${r.entry.project}`)}">${dot(r.entry.projectId)}${r.time ? `<small>${esc(fmtTime(r.time))}</small> ` : ''}${esc(r.title)}</span>`);
      const shown = list.length > 3 ? 2 : 3; const busy = timedItems(day).some(i => i.end != null) || (on && live);
      return `<div class="wk-row${on ? ' today' : ''}${day === S.selected ? ' selected' : ''}" data-day="${day}">
          <button class="wk-day" type="button" data-action="open-day" data-day="${day}" aria-label="Open ${esc(longDate(day))}"><strong>${DAYS[d.getDay()]}</strong><span>${on ? 'Today' : `${MONTHS[d.getMonth()]} ${d.getDate()}`}</span></button>
          <div class="wk-lane">${hours.map(h => `<div class="slot" role="button" tabindex="-1" data-action="tslot" data-day="${day}" data-time="${pad(h)}:00" aria-label="Add a schedule at ${hourLabel(h)} on ${esc(longDate(day))}"></div>`).join('')}
            ${busy || todos.length ? '' : '<span class="wk-none">Nothing planned</span>'}${SB ? SB.rowHtml(day, ax) : ''}
            ${on ? `<div class="wk-now" data-x="${TL.place(now, ax)}"><span class="now-pill">${esc(fmtTime(hhmmOf(now)).replace(/ [AP]M$/, ''))}</span><span class="sr-only">Now</span></div>` : ''}</div>
          <div class="wk-tasks">${list.slice(0, shown).map(chipOf).join('')}${list.length > shown ? `<button class="wk-more" type="button" data-action="open-day" data-day="${day}">and ${list.length - shown} more</button>` : ''}</div>
        </div>`;
    };
    return `<div class="wk"><div class="wk-head" aria-hidden="true"><span></span><div class="wk-hours">${labels}</div><span>Tasks</span></div>
      <div class="tg-hours wk-rows">${days.map(row).join('')}</div></div>`;
  }
  function renderDay() {
    const today = todayISO();
    const strip = Array.from({ length: 7 }, (_, i) => addDays(S.selected, i - 3)).map(day => {
      const d = parse(day);
      return `<button class="day-pill${day === S.selected ? ' selected' : ''}${day === today ? ' today' : ''}" type="button" data-action="pick-day" data-day="${day}" aria-pressed="${day === S.selected}" aria-label="${esc(longDate(day))}"><span class="dp-dow">${DAYS[d.getDay()].slice(0, 3)}</span><span class="dp-num">${d.getDate()}</span></button>`;
    }).join('');
    return `<div class="day-strip">${strip}</div>
      <div class="timegrid day-grid">
        <div class="timegrid-scroll">${hourRows([S.selected], { single: true })}</div>
      </div>`;
  }
  /* Right-hand panel: the selected day as a timeline. Plans, schedules and project records share one column in time
     order (anytime items above it); each row has a coloured block on the spine and a card (no hour numbers: owner call). Ordering lives in day-timeline.js. */
  const TL_SUN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M4.7 15.3 6 14M14 6l1.3-1.3"/></svg>';
  const TL_MOON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 12.6A6 6 0 0 1 7.4 4.5a6 6 0 1 0 8.1 8.1z"/></svg>';
  const minuteOfStamp = stamp => { const d = new Date(stamp); return Number.isFinite(d.getTime()) ? d.getHours() * 60 + d.getMinutes() : null; };
  const hhmmOf = minutes => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  function timelineItems(day) {
    const items = [];
    plansFor(day).forEach(p => items.push({ kind: 'plan', plan: p, tone: 0, start: TL ? TL.minutesOf(p.time) : null, end: null }));
    if (SB) for (const e of SB.events()) {
      if (e.project_id || SB.dayOf(e) !== day) continue;
      const start = minuteOfStamp(e.starts_at); if (start == null) continue;
      const endStamp = e.ends_at ? Date.parse(e.ends_at) : NaN;
      const end = Number.isFinite(endStamp) ? Math.min(24 * 60, start + Math.round((endStamp - Date.parse(e.starts_at)) / 60000)) : null;
      items.push({ kind: 'schedule', event: e, tone: eventTone(e), start, end });
    }
    for (const e of linkedFor(day)) items.push({ kind: 'linked', entry: e, tone: toneOf(e.projectId), start: TL ? TL.minutesOf(e.time) : null, end: null });
    return items;
  }
  function timelineCard(it) {
    if (it.kind === 'plan') {
      const p = it.plan;
      if (S.editing === p.id) {
        return `<form class="plan tl-card" data-form="edit-plan" data-id="${p.id}">
          <div class="plan-main"><input class="field plan-edit" name="text" maxlength="500" value="${esc(p.text)}" aria-label="Plan text" data-autofocus>
          <input class="field plan-edit field-time" name="time" type="time" value="${esc(p.time || '')}" aria-label="Plan time"></div>
          <button class="icon-btn sm" type="submit" aria-label="Save plan">${icon('right')}</button>
        </form>`;
      }
      return `<div class="plan tl-card${p.doneOn ? ' done' : ''}" data-id="${p.id}">
        <div class="plan-main">
          <button class="plan-text" type="button" data-action="edit" data-id="${p.id}" title="Click to edit">${esc(p.text)}</button>
          ${p.time ? `<span class="plan-time">${esc(fmtTime(p.time))}</span>` : ''}
        </div>
        <input type="checkbox" class="check" data-action="toggle-plan" data-id="${p.id}" aria-label="Mark “${esc(p.text)}” done" ${p.doneOn ? 'checked' : ''}>
        <button class="icon-btn sm tl-remove" type="button" data-action="remove" data-id="${p.id}" data-label="Plan" aria-label="Remove “${esc(p.text)}”">${icon('x')}</button>
      </div>`;
    }
    if (it.kind === 'schedule') {
      const e = it.event; const minutes = it.end != null && it.end > it.start ? it.end - it.start : null;
      const when = `${fmtTime(hhmmOf(it.start))}${minutes ? ` – ${fmtTime(hhmmOf(it.end % (24 * 60)))} (${TL.duration(minutes)})` : ''}`;
      return `<button class="tl-card tl-sched" type="button" data-sb-open="${esc(e.id)}" title="Edit schedule"><span class="linked-main"><strong>${esc(e.title)}</strong><small>${esc(when)}</small></span></button>`;
    }
    const e = it.entry;
    return `<button class="linked-row tl-card${e.done ? ' done' : ''}${S.calFocus === e.id ? ' focus' : ''}" type="button" data-action="open-project" data-id="${esc(e.projectId)}" data-ref="${esc(e.id)}" title="Open ${esc(e.project)}"><span class="linked-main"><strong>${esc(e.title)}</strong><small>${LINK_KIND[e.kind]}${e.time ? ` · ${esc(fmtTime(e.time))}` : ''} · ${esc(e.project)}</small></span>${icon('right')}</button>`;
  }
  const timelineGlyph = it => (it.kind === 'plan' ? (it.plan.doneOn ? '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 10.5 3.2 3L15 6.5"/></svg>' : '') : it.kind === 'schedule' ? icon('calendar') : icon('whim'));
  function timelineRow(it, size) {
    const key = it.kind === 'plan' ? it.plan.id : it.kind === 'schedule' ? it.event.id : it.entry.id;
    return `<li class="tl-row${size ? ` ${size}` : ''}" data-flip="${esc(key)}"><span class="tl-rail"><span class="tl-block" data-tone="${it.tone}" aria-hidden="true">${timelineGlyph(it)}</span></span>${timelineCard(it)}</li>`;
  }
  function renderPlanPanel() {
    const plans = plansFor(S.selected);
    const isToday = S.selected === todayISO();
    const d = parse(S.selected);
    const done = plans.filter(p => p.doneOn).length;
    const pct = plans.length ? Math.round(done / plans.length * 100) : 0;
    const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
    const items = timelineItems(S.selected);
    const tl = TL ? TL.build(items, isToday ? nowMin : null) : { anytime: items, rows: [], nowAt: -1 };
    const nowRow = `<li class="tl-now" role="presentation"><span class="tl-now-time">${esc(fmtTime(hhmmOf(nowMin)))}</span><span class="sr-only">Now</span></li>`;
    const size = r => (r.minutes == null ? '' : r.minutes <= 20 ? 'short' : r.minutes >= 50 ? 'long' : '');
    const timed = tl.rows.map((r, i) => `${i === tl.nowAt ? nowRow : ''}${timelineRow(r.item, size(r))}`).join('') + (tl.nowAt === tl.rows.length && tl.rows.length ? nowRow : '');
    const body = items.length ? `
        ${tl.anytime.length ? `<div class="tl-label">Anytime</div><ul class="tl tl-anytime" role="list">${tl.anytime.map(it => timelineRow(it, 'anytime')).join('')}</ul>` : ''}
        ${tl.rows.length ? `<ol class="tl tl-timed" role="list" aria-label="Timeline"><li class="tl-cap" aria-hidden="true">${TL_SUN}</li>${timed}<li class="tl-cap" aria-hidden="true">${TL_MOON}</li></ol>` : ''}`
      : '<p class="empty">Nothing planned for this day yet.</p>';
    return `<aside class="plan-col" aria-label="Plans for ${esc(longDate(S.selected))}">
      <h2>${isToday ? 'Today’s plan' : `${DAYS[d.getDay()]}’s plan`}</h2>
      <p class="plan-date">${esc(longDate(S.selected))}</p>
      <div class="plan-card tl-card-wrap">
        ${plans.length ? `<div class="progress" aria-label="${done} of ${plans.length} plans done"><div class="progress-track"><div class="progress-fill" data-pct="${pct}" data-bar="plans:${S.selected}"></div></div><span>${done}/${plans.length}</span></div>` : ''}
        <div class="plan-list">${body}
          <div class="tl-foot">
            ${isToday && TL ? `<p class="tl-eod">End of day: ${esc(TL.untilEndOfDay(nowMin))} left</p>` : ''}
            <button class="tl-create" type="button" data-action="cal-new">${icon('plus')}Create event</button>
          </div>
        </div>
      </div>
    </aside>`;
  }
  /* Keeps the now line and "End of day" current without disturbing an edit in progress. */
  function refreshPlanPanel() {
    const col = $('.plan-col');
    if (!col || S.view !== 'calendar' || S.selected !== todayISO() || S.editing || col.contains(document.activeElement)) return;
    const list = $('.plan-list', col); const top = list ? list.scrollTop : 0;
    col.outerHTML = renderPlanPanel();
    const next = $('.plan-col'); applyDynamic(next);
    const nextList = $('.plan-list', next); if (nextList) nextList.scrollTop = top;
  }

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

  // ───────────────────────── Today
  /* Today answers "what is going on and what is next" in one line, shows the day as one timeline and lists what to do.
     The columns below (To do, Continue learning, Routine) keep the order the person gives them. */
  const THEME_TONE = { 'light-blue': 2, gold: 1, 'maroon-red': 4 };
  /* A schedule takes the color of its project, else of the subject it is named after, else of its own theme. */
  function eventTone(e) {
    if (e.project_id) return toneOf(e.project_id);
    const title = String(e.title || '').toLowerCase();
    const subject = LN && LN.list().find(x => x.name && title.includes(x.name.toLowerCase()));
    return subject ? toneOf(subject.id) : THEME_TONE[e.theme] || 2;
  }
  /* Everything on a day that has a time: schedules (with a length) and timed plans, tasks and milestones (moments). */
  function timedItems(day) {
    const items = [];
    if (SB) for (const e of SB.events()) {
      if (SB.dayOf(e) !== day) continue;
      const { start, end } = SB.spanOf(e);
      const project = e.project_id && PJ ? PJ.list().find(x => x.id === e.project_id) : null;
      items.push({ kind: 'schedule', id: e.id, title: e.title, sub: e.location || (project && project.name) || '', start, end, tone: eventTone(e) });
    }
    for (const p of plansFor(day)) if (p.time) items.push({ kind: 'plan', id: p.id, title: p.text, sub: '', start: TL.minutesOf(p.time), end: null, done: !!p.doneOn, tone: 0 });
    for (const e of linkedFor(day)) if (e.time && e.kind !== 'schedule') items.push({ kind: 'linked', id: e.id, projectId: e.projectId, title: e.title, sub: e.project, start: TL.minutesOf(e.time), end: null, done: !!e.done, tone: toneOf(e.projectId) });
    return items.filter(x => x.start != null);
  }
  const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const checkable = e => e.kind === 'task' || e.kind === 'milestone';
  function todoToday(today) {
    const rows = [
      ...plansFor(today).map(p => ({ plan: p, id: p.id, title: p.text, time: p.time || '', done: !!p.doneOn, tick: true })),
      ...linkedFor(today).filter(e => e.kind !== 'schedule').map(e => ({ entry: e, id: e.id, title: e.title, time: e.time || '', done: !!e.done, tick: checkable(e) }))
    ];
    // Open things first, the timed ones in time order; what is done moves below.
    return rows.map((r, i) => ({ r, i })).sort((a, b) => a.r.done - b.r.done || (a.r.time ? 0 : 1) - (b.r.time ? 0 : 1) || a.r.time.localeCompare(b.r.time) || a.i - b.i).map(x => x.r);
  }
  function rightNow(today) {
    const open = todoToday(today).filter(r => r.tick && !r.done).length;
    return TL.rightNow(timedItems(today), nowMinutes(), { open, clock: m => fmtTime(hhmmOf(m)) });
  }
  function focusButton() {
    const running = SB && SB.timerRunning();
    return running
      ? `<button class="btn btn-quiet focus-btn running" type="button" data-action="focus-stop" title="Stop the timer and keep the time">${icon('stop')}<span>Stop focus</span><span class="focus-time" data-focus-time>${esc(SB.elapsed())}</span></button>`
      : `<button class="btn focus-btn" type="button" data-action="focus-start" title="Start a timer for what is going on now">${icon('play')}<span>Start focus</span></button>`;
  }
  function todayHead(today) {
    const at = rightNow(today);
    return `<header class="today-head"><div class="today-now"><p class="today-date">${esc(longDate(today))}</p><h1 tabindex="-1">${esc(at.title)}</h1><p class="today-next">${esc(at.line)}</p></div>
        <div class="today-actions">${HL.isDefault(prefs.homeLayout) ? '' : HOME_RESET}${SB ? focusButton() : ''}</div></header>`;
  }
  /* The day as one line. Schedules are blocks at their real length, moments are flags; the lilac mark is now. */
  function dayLine(today) {
    const items = timedItems(today); const now = nowMinutes();
    const room = Math.max(720, ($('#main-panel').clientWidth || 1100) - 96);
    const label = i => Math.min(34, (Math.max(i.title.length * 7.6, (i.sub.length + 9) * 6.8) + 30) / room * 100);
    const d = TL.dayLine(items, now, { label });
    const block = b => `<button class="dl-block${b.running ? ' running' : ''}${b.lanes > 1 ? ' tight' : ''}" type="button" data-tone="${b.item.tone}" data-sb-open="${esc(b.item.id)}" data-x="${b.left}" data-w="${b.width}" data-lane="${b.lane}" data-lanes="${b.lanes}" title="${esc(`${b.item.title}, ${fmtTime(hhmmOf(b.item.start))} to ${fmtTime(hhmmOf(b.item.end % 1440))}${b.item.sub ? `, ${b.item.sub}` : ''}`)}">${b.running ? `<span class="dl-gone" data-w="${b.gone * 100}" aria-hidden="true"></span>` : ''}<strong>${esc(b.item.title)}</strong>${b.item.sub ? `<span>${esc(b.item.sub)}</span>` : ''}</button>`;
    const flag = f => `<button class="dl-flag${f.item.done ? ' done' : ''}${f.flip ? ' flip' : ''}" type="button" data-tone="${f.item.tone}" data-level="${Math.min(2, f.level)}" ${f.item.kind === 'linked' ? `data-action="open-project" data-id="${esc(f.item.projectId)}"` : `data-action="home-day" data-day="${today}"`} data-x="${f.left}"><span class="dl-label"><strong>${esc(f.item.title)}</strong><span>${esc(fmtTime(hhmmOf(f.item.start)))}${f.item.done ? ', done' : f.item.sub ? `, ${esc(f.item.sub)}` : ''}</span></span></button>`;
    const covered = d.flags.some(f => f.level === d.levels - 1 && d.now >= f.from - 3 && d.now <= f.to + 3);
    return `<section class="day-line lv-${Math.min(3, d.levels)}" aria-label="Your day from ${hourLabel(d.axis.from)} to ${hourLabel(d.axis.to % 24)}"><div class="dl-in"><div class="dl-track">
        <div class="dl-base" aria-hidden="true"><span data-w="${d.now}"></span></div>
        ${d.flags.map(flag).join('')}${d.blocks.map(block).join('')}
        <div class="dl-now${covered ? ' low' : ''}" data-x="${d.now}"><span class="now-pill">${esc(fmtTime(hhmmOf(now)).replace(/ [AP]M$/, ''))}</span><span class="sr-only">Now</span></div>
        <div class="dl-hours" aria-hidden="true">${TL.ticks(d.axis, 8).map(t => `<span data-x="${t.at}">${hourLabel(t.hour)}</span>`).join('')}</div>
        ${items.length ? '' : '<p class="dl-empty">Nothing is scheduled today.</p>'}
      </div></div></section>`;
  }
  function renderHome() {
    const today = todayISO();
    const rows = todoToday(today); const ticks = rows.filter(r => r.tick);
    const routine = S.items.routine; const rDone = routine.filter(routineDone).length;
    const todoRow = r => `<li class="t-todo${r.done ? ' done' : ''}${r.entry ? ' td-proj' : ''}" ${r.entry ? `data-ref="${esc(r.id)}"` : `data-id="${esc(r.id)}"`} data-flip="${esc(r.id)}">
        ${r.tick ? `<input type="checkbox" class="check" ${r.entry ? `data-action="toggle-linked" data-kind="${r.entry.kind}"` : 'data-action="toggle-plan"'} data-id="${esc(r.id)}" aria-label="Mark “${esc(r.title)}” done" ${r.done ? 'checked' : ''}>` : `<span class="td-ic" aria-hidden="true">${icon('calendar')}</span>`}
        <span class="t-todo-text">${esc(r.title)}${r.entry ? `<button class="td-from" type="button" data-action="open-project" data-id="${esc(r.entry.projectId)}" title="Open project">${dot(r.entry.projectId)}${esc(r.entry.project)}</button>` : ''}</span>
        ${r.time ? `<span class="t-todo-time">${esc(fmtTime(r.time))}</span>` : r.tick ? '' : `<span class="t-todo-time">${LINK_KIND[r.entry.kind]}</span>`}
      </li>`;
    const subjects = LN ? LN.list().slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))).slice(0, 4) : [];
    const count = (done, total) => (total ? `<span class="t-count">${done} of ${total}</span>` : '');
    const col = (id, title, extra, body, open = '') => `<section class="t-card" data-card="${id}" aria-label="${title}">
        <header class="t-card-head"><button class="t-grip" type="button" data-action="home-grip" data-id="${id}" aria-label="Move ${title} column" aria-describedby="home-move-hint">${icon('grip')}</button><h2>${open ? `<button class="t-open" type="button" data-go="${open}">${title}${icon('right')}</button>` : title}</h2>${extra}</header>${body}</section>`;
    const cols = {
      todo: col('todo', 'To do', count(ticks.filter(r => r.done).length, ticks.length), `
          <ul class="t-todos">${rows.map(todoRow).join('')}</ul>
          <form class="t-add" data-form="home-plan" aria-label="Add a to-do for today"><span class="t-add-ic" aria-hidden="true">${icon('plus')}</span><input class="t-add-input" id="home-plan-input" name="text" maxlength="500" placeholder="Add to today" autocomplete="off" aria-label="Add a to-do for today"></form>`),
      learn: col('learn', 'Continue learning', '', subjects.length ? `<ul class="t-next">${subjects.map(sub => `<li><button class="t-next-row" type="button" data-action="home-subject" data-id="${esc(sub.id)}">${dot(sub.id)}<span class="t-next-main"><strong>${esc(sub.name)}</strong><small data-ln-next="${esc(sub.id)}">${esc(LN.nextText(sub.id))}</small></span>${icon('right')}</button></li>`).join('')}</ul>${LN.loadNext(subjects.map(x => x.id))}`
        : '<p class="t-empty">No subjects yet. <button class="link-btn" type="button" data-action="new" data-value="learning">Add one</button> and upload your study files.</p>', 'learning'),
      routine: col('routine', 'Routine', count(rDone, routine.length), routine.length ? `<ul class="t-todos">${routine.map(r => `<li class="t-todo${routineDone(r) ? ' done' : ''}" data-id="${r.id}" data-flip="${r.id}">
          <input type="checkbox" class="check" data-action="toggle-routine" data-id="${r.id}" aria-label="Mark “${esc(r.text)}” done" ${routineDone(r) ? 'checked' : ''}><span class="t-todo-text">${esc(r.text)}</span></li>`).join('')}</ul>`
        : '<p class="t-empty">No routine yet. <button class="link-btn" type="button" data-action="new" data-value="routine">Add a step</button></p>', 'routine')
    };
    return `<div class="today-page">${todayHead(today)}${dayLine(today)}
      <p id="home-move-hint" class="sr-only">Arrow keys change the place of this column. Moves save at once.</p>
      <div class="today-cols">${HL.normalize(prefs.homeLayout).map(id => cols[id]).join('')}</div>
    </div>`;
  }
  /* The headline, the now mark and the timer follow the clock without touching the lists. */
  function refreshToday() {
    const page = $('.today-page'); if (!page || S.view !== 'home' || homeDrag) return;
    for (const [selector, html] of [['.today-head', todayHead(todayISO())], ['.day-line', dayLine(todayISO())]]) {
      const old = $(selector, page); if (!old || old.contains(document.activeElement)) continue;
      const left = selector === '.day-line' ? old.scrollLeft : 0;
      old.outerHTML = html; const next = $(selector, page); applyDynamic(next); next.scrollLeft = left;
    }
  }
  /* Start focus: a timer named after the running schedule, else the next open to-do. With nothing to name it, the timer panel asks. */
  async function startFocus(button) {
    if (!SB) return;
    const today = todayISO(); const at = rightNow(today);
    const event = at.kind === 'running' ? SB.events().find(e => e.id === at.item.id) : null;
    const next = event ? null : todoToday(today).find(r => r.tick && !r.done);
    if (!event && !next) { SB.toggleTimer(button); return; }
    const started = await SB.startFocus(event ? { title: event.title, projectId: event.project_id || null } : { title: next.title, projectId: next.entry ? next.entry.projectId : null });
    if (started) toast(`Focus on “${event ? event.title : next.title}” started.`);
  }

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
  /* The click that follows a drag must not open the link or button under the pointer. */
  function swallowClick() {
    const stop = event => { event.preventDefault(); event.stopPropagation(); };
    document.addEventListener('click', stop, true);
    setTimeout(() => document.removeEventListener('click', stop, true), 0);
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
          ${row('Theme', 'Appearance for this workspace', '<span class="setting-value">Dark</span>')}
          ${row('Profile banner', u.coverImage ? 'Using your uploaded image' : 'Gradient shown on your profile', `<div class="toggle-track" role="group" aria-label="Banner style">${themes.map(t => `<button class="toggle-pill${!u.coverImage && u.coverTheme === t ? ' active' : ''}" type="button" data-action="cover-theme" data-value="${t}" aria-pressed="${!u.coverImage && u.coverTheme === t}"><span class="swatch" data-theme="${t}"></span>${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`)}
          ${row('Banner image', 'Upload a PNG, JPG or WebP up to 5 MB', `<button class="btn btn-sm btn-ghost" type="button" data-action="cover-image">Upload</button>`)}
          ${row('Reduce motion', 'Auto follows your system setting', pills('motion', prefs.motion, [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]))}
        </section>
        <section class="settings-section" aria-label="Calendar"><h2>Calendar</h2>
          ${row('Week starts on', 'First day shown on the calendar', pills('week-start', prefs.weekStart, [[0, 'Sunday'], [1, 'Monday']]))}
          ${row('Time format', 'How plan times are displayed', pills('time-format', prefs.timeFormat, [['12', '12-hour'], ['24', '24-hour']]))}
          ${row('Calendar view', 'Layout the calendar opens in; it also follows the last view you picked', pills('cal-view', prefs.calView, [['day', 'Day'], ['week', 'Week'], ['month', 'Month']]))}
        </section>
        <section class="settings-section" aria-label="Account"><h2>Account</h2>
          ${row('Email', 'Used to sign in on this computer', `<span class="setting-value">${esc(u.email)}</span>`)}
          ${row('Profile photo', 'Shown in the sidebar', `<button class="btn btn-sm btn-ghost" type="button" data-action="change-photo">Change</button>`)}
          ${row('Sign out', 'Your data stays saved on this computer', `<button class="btn btn-sm btn-ghost" type="button" data-action="logout">${icon('logout')}Sign out</button>`)}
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
    renderSidebar(false);
    if (S.view !== 'chat') return;
    const aside = $('.chat-list'); if (aside) aside.outerHTML = chatListHtml();
    const active = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat);
    const title = $('.chat-title'); if (title && active) title.textContent = active.title;
  }
  function renderChat() {
    const cat = chatCat(); const showOut = prefs.chatOutput !== false;
    const active = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat) || null;
    const archived = active && S.archivedChats.some(c => c.id === active.id);
    const tabs = `<div class="toggle-track chat-cats" role="tablist" aria-label="Category">${CHAT_CATS.map(([key, label]) => `<button class="toggle-pill${key === cat ? ' active' : ''}" type="button" role="tab" aria-selected="${key === cat}" data-action="chat-cat" data-value="${key}">${label}</button>`).join('')}</div>`;
    const top = `<header class="chat-top"><h1 tabindex="-1">Chat</h1>${tabs}<span class="chat-top-space"></span>
        <button class="icon-btn${showOut ? ' active' : ''}" type="button" data-action="toggle-output" aria-pressed="${showOut}" aria-label="${showOut ? 'Hide' : 'Show'} output panel" title="${showOut ? 'Hide' : 'Show'} output panel">${icon('panel')}</button>
        <button class="btn btn-sm" type="button" data-action="new-chat">${icon('plus')}New session</button></header>`;
    let pane;
    if (!active) {
      const first = ((S.user && S.user.displayName) || '').trim().split(/\s+/)[0];
      const recent = S.chats.filter(c => catOf(c) === cat).slice(0, 6);
      pane = `<div class="chat-pane chat-start">
          <div class="chat-start-body">
            <h2 class="chat-hello">What are we working on${first ? `, ${esc(first)}` : ''}?</h2>
            <p class="chat-hello-sub">New sessions are filed under ${esc(catLabel(cat))}. Pick up a recent one or start typing below.</p>
            ${recent.length ? `<div class="chat-recent">${recent.map(c => `<button class="chat-recent-item" type="button" data-action="open-chat" data-id="${c.id}">${icon('chat')}<span><strong>${esc(c.title)}</strong><small>${esc(stamp(c.updated_at))}</small></span></button>`).join('')}</div>` : ''}
          </div>
          <div class="chat-foot">
            <form class="chat-composer chat-card" data-form="chat-start">
              <textarea class="field field-area chat-card-input" id="chat-input" name="content" rows="2" maxlength="8000" placeholder="Make impactful sessions with our chat" aria-label="Message" data-autofocus></textarea>
              <div class="chat-bar">
                <button class="chat-plus" type="button" data-action="start-pop" data-pop="add" aria-label="Add skills, commands or session settings" title="Skills, commands and session settings">${icon('plus')}</button>
                <span class="chat-bar-space"></span>
                <button class="chat-chip" type="button" data-action="start-pop" data-pop="workflow" title="Run every message through one of your workflows">${icon('flow')}<span class="chat-chip-text">Set Workflow</span></button>
                <button class="chat-chip" type="button" data-action="start-pop" data-pop="model" title="Choose the model for this session">${icon('model')}<span class="chat-chip-text">Model Switch</span></button>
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
        ${archived ? '<p class="chat-note">This conversation is archived. Unarchive it to keep writing.</p>' : `<form class="chat-composer chat-card" data-form="chat"><textarea class="field field-area chat-card-input" id="chat-input" name="content" rows="2" maxlength="8000" placeholder="Make impactful sessions with our chat" aria-label="Message"></textarea><div class="chat-bar"><span class="chat-bar-space"></span><button class="icon-btn solid chat-send" type="submit" aria-label="Send message">${icon('send')}</button></div></form>`}</div>`;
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
    S.activeChat = id; S.renamingChat = false; followCat(id);
    if (!S.messages[id]) {
      try { S.messages[id] = await api(() => window.workspaceData.chatMessages(id)); } catch { /* shown; not kept, so opening the chat again tries again */ }
    }
    rerender({ focus: 'chat-input' });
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
    menu.style.left = `${prefs.collapsed ? rect.right + 12 : rect.left}px`;
    menu.style.top = `${Math.max(8, prefs.collapsed ? Math.min(rect.top - 6, window.innerHeight - menu.offsetHeight - 10) : rect.top - menu.offsetHeight - 8)}px`;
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
    if (kind === 'plan') { selectDate(todayISO()); S.planTime = ''; const open = () => { if (SB) SB.create(todayISO()); }; if (S.view === 'calendar' && !S.pending) { rerenderCalendar(); open(); } else go('calendar', { then: open }); return; }
    if (kind === 'chat') { newChat(); return; }
    if (kind === 'whim' && PJ) { PJ.create(); return; }
    if (kind === 'learning') { go('learning', { then: () => { if (LN) LN.create(); } }); return; }
    const view = LIST[kind].view;
    if (S.view === view && !S.pending) focusLater('list-input'); else go(view, { focus: 'list-input' });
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
    const pages = [['home', 'Today', 'home'], ['calendar', 'Calendar', 'calendar'], ['learning', 'Learning', 'learning'], ['whim', 'Projects', 'folder'], ['routine', 'Routine', 'routine'], ['chat', 'Chat', 'chat'], ['automation', 'Workflows', 'flow'], ['agents', 'Agents', 'agent'], ['skills', 'Skills', 'skill'], ['settings', 'Settings', 'settings']];
    const adds = [['plan', 'New schedule'], ['whim', 'New project'], ['learning', 'New subject'], ['routine', 'New routine step'], ['chat', 'New conversation']];
    const results = [];
    for (const [view, label, ic] of pages) if (!q || label.toLowerCase().includes(q)) results.push({ icon: ic, text: label, kind: 'Page', run: () => { if (view === 'learning' && LN) LN.home(); go(view); } });
    if (q) {
      for (const p of S.items.plan) if (p.text.toLowerCase().includes(q)) results.push({ icon: 'calendar', text: p.text, kind: `Plan · ${longDate(p.day)}${p.time ? ` · ${fmtTime(p.time)}` : ''}`, run: () => { selectDate(p.day); if (S.view === 'calendar') rerenderCalendar(); else go('calendar'); } });
      // Calendar schedules (exams, classes): by title, location or details.
      if (SB) for (const e of SB.events()) if (!e.live && [e.title, e.location, e.notes].some(t => String(t || '').toLowerCase().includes(q))) {
        const day = SB.dayOf(e);
        results.push({ icon: 'calendar', text: e.title, kind: `Schedule · ${longDate(day)} · ${clockOf(e.starts_at)}${e.location ? ` · ${e.location}` : ''}`, run: () => { selectDate(day); if (S.view === 'calendar') rerenderCalendar(); else go('calendar'); } });
      }
      if (PJ) for (const p of PJ.list()) if (p.name.toLowerCase().includes(q)) results.push({ icon: 'folder', text: p.name, kind: 'Project', run: () => PJ.open(p.id) });
      if (LN) for (const s of LN.list()) if (s.name.toLowerCase().includes(q)) results.push({ icon: 'learning', text: s.name, kind: `Subject · ${LN.profile()}`, run: () => { LN.open(s.id); if (S.view === 'learning') rerender(); else go('learning'); } });
      for (const [kind, ic, label] of [['routine', 'routine', 'Routine'], ['activity', 'activities', 'Activity']])
        for (const item of S.items[kind]) if (item.text.toLowerCase().includes(q)) results.push({ icon: ic, text: item.text, kind: kind === 'activity' ? `${label} · ${stamp(item.createdAt)}` : label, run: () => go(LIST[kind].view) });
      for (const c of [...S.chats, ...S.archivedChats]) if (c.title.toLowerCase().includes(q)) results.push({ icon: 'chat', text: c.title, kind: S.archivedChats.includes(c) ? 'Conversation · archived' : 'Conversation', run: () => { S.showArchived = S.archivedChats.includes(c); S.activeChat = c.id; if (S.view === 'chat') openChat(c.id); else { go('chat'); openChat(c.id); } } });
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
      case 'focus-start': await startFocus(button); break;
      case 'focus-stop': if (SB) await SB.stopFocus(); break;
      case 'home-reset': {
        const before = prefs.homeLayout;
        prefs.homeLayout = null; savePrefs(); rerender();
        const first = $('.today-page .t-grip'); if (first) first.focus({ preventScroll: true });
        announce('Today layout reset.');
        toast('Layout reset.', { action: { label: 'Undo', run: () => { prefs.homeLayout = before; savePrefs(); if (S.view === 'home') rerender(); announce('Today layout restored.'); } } });
        break;
      }
      case 'cal-prev': shiftPeriod(-1); break;
      case 'cal-next': shiftPeriod(1); break;
      case 'cal-today': selectDate(todayISO()); S.scrollToMorning = true; rerenderCalendar(); break;
      case 'cal-view':
        if (S.view === 'settings') { prefs.calView = button.dataset.value; savePrefs(); rerender(); }
        else switchCalView(button.dataset.value);
        break;
      case 'cal-new': if (SB) SB.create(S.selected || todayISO()); break;
      case 'timer': if (SB) SB.toggleTimer(button); break;
      case 'pick-day':
        if (event.detail >= 2 && prefs.calView !== 'day') { selectDate(button.dataset.day); switchCalView('day'); renderSidebar(false); break; }
        selectDate(button.dataset.day); rerenderCalendar(); break;
      case 'open-day': selectDate(button.dataset.day); switchCalView('day'); break;
      case 'slot':
        if (event.target.closest('.event-chip')) break;
        selectDate(button.dataset.day); rerenderCalendar();
        break;
      case 'tslot': break; // mouse and keyboard on timed hours are handled by schedule-blocks.js
      case 'chip': selectDate(button.dataset.day); S.editing = id; if (prefs.calView === 'week') switchCalView('day'); else rerenderCalendar(); break; // plans are edited in the side panel
      case 'edit': S.editing = id; rerender(); break;
      case 'cancel-edit': S.editing = null; rerender(); break;
      case 'remove': await removeItem(id, button.dataset.label || 'Item').catch(() => {}); break;
      case 'open-project': if (PJ) PJ.open(id); break;
      case 'home-day': selectDate(button.dataset.day); go('calendar'); break;
      case 'home-subject': if (LN) { LN.open(id); go('learning'); } break;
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
      case 'motion': prefs.motion = button.dataset.value; savePrefs(); applyMotionPref(); rerender(); break;
      case 'week-start': prefs.weekStart = Number(button.dataset.value); savePrefs(); rerender(); break;
      case 'time-format': prefs.timeFormat = button.dataset.value; savePrefs(); rerender(); break;
      case 'logout': await logout(); break;
      case 'new': startNew(button.dataset.value); break;
      case 'chat-cat': {
        prefs.chatCat = button.dataset.value; savePrefs();
        const current = [...S.chats, ...S.archivedChats].find(c => c.id === S.activeChat);
        if (current && catOf(current) !== chatCat()) { S.activeChat = null; S.renamingChat = false; }
        rerender(); break;
      }
      case 'toggle-output': prefs.chatOutput = prefs.chatOutput === false; savePrefs(); rerender(); break;
      case 'side-archived': S.showArchived = !S.showArchived; renderSidebar(false); break;
      case 'start-pop': { try { const chatId = await startChat(); if (CH) { await CH.open(chatId); CH.openPop(button.dataset.pop); } } catch { /* shown */ } break; }
      case 'side-chat': followCat(id); S.activeChat = id; if (!S.messages[id]) { try { S.messages[id] = await api(() => window.workspaceData.chatMessages(id)); } catch { /* shown */ } } go('chat', { focus: 'chat-input', force: true }); break;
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
      await createItem({ kind: 'plan', text: textValue, day: todayISO() }, { focus: 'home-plan-input' }).catch(() => {});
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
      if (goButton) { if (goButton.dataset.go === 'learning' && LN) LN.home(); go(goButton.dataset.go); return; }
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
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') { event.preventDefault(); toggleSidebar(); }
    });
    document.addEventListener('focusout', event => {
      const form = event.target.closest && event.target.closest('[data-form="edit-plan"]');
      if (!form) return;
      if (event.relatedTarget && form.contains(event.relatedTarget)) return;
      setTimeout(() => { if (form.isConnected && S.editing === form.dataset.id) form.requestSubmit(); }, 0);
    });
    bindHomeDrag();
    $('#sidebar-toggle').addEventListener('click', toggleSidebar);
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
    setInterval(() => { if (!dayTurned()) { refreshPlanPanel(); refreshToday(); } }, 60000);
  }
  /* A new day: the date card, ticks and Today move on. Text being typed is never repainted away; the next minute tries again.
     Returns true when the day changed (or is waiting to). */
  const DATED = ['calendar', 'home', 'routine', 'activities', 'analytics', 'whim'];
  function dayTurned() {
    const today = todayISO();
    if (today === S.lastToday) return false;
    if (!S.user || document.body.classList.contains('is-auth')) { S.lastToday = today; return true; }
    const at = document.activeElement; const stage = $('#stage'); const inside = !!at && stage.contains(at);
    const writing = inside && (at.isContentEditable || (at.matches('input:not([type="checkbox"]):not([type="radio"]), textarea') && at.value !== at.defaultValue));
    if (writing || S.editing || S.editingProfile || S.pending || homeDrag || dropConfirm || (SB && SB.isOpen())) return true;
    const followed = S.selected === S.lastToday; S.lastToday = today;
    if (followed) selectDate(today); // looking at "today" keeps showing today
    if (DATED.includes(S.view)) rerender({ focus: (inside && at.id) || undefined }); else renderSidebar();
    return true;
  }

  // ───────────────────────── boot
  async function boot() {
    if (AF) AF.init({ esc, icon, toast, confirmDialog, go, stamp, closeLayers });
    if (CH) CH.init({ esc, icon, toast, confirmDialog, go, stamp, state: () => S, rerender, repaintLists });
    if (SB) SB.init({ api, toast, confirmDialog, fmtTime, calFocus: () => S.calFocus, projects: () => (PJ ? PJ.list() : []),
      planById: id => S.items.plan.find(p => p.id === id) || null,
      tone: eventTone,
      timerChanged: () => { refreshToday(); },
      changed: async () => { if (PJ && S.user) await PJ.load(S.user.id); if (S.view === 'calendar') rerenderCalendar(); else if (S.view === 'home') rerender(); } });
    if (PJ) PJ.init({ icon, toast, confirmDialog, go, stamp, api, rerender, pageHead, fmtTime, openCalendar, view: () => S.view });
    if (LN) LN.init({ icon, toast, confirmDialog, reduceMotion, toneOf, view: () => S.view, refreshNav: () => renderSidebar(false) });
    applyMotionPref();
    initWindowControls();
    bindAuth();
    bindWorkspace();
    if (!window.account) { showScene('login-page'); return; }
    try { await route(await window.account.state()); }
    catch (error) { showScene('login-page'); toast(error.message || 'Could not open your account.', { error: true }); }
  }
  boot();
})();
