/* Quizzes and exams on the subject page: question bank, pre-test, practice with feedback, timed final exam, results, attempts and
   the pre-vs-final report (first working slice of LS-008 to LS-013, LS-023, LS-024, LS-034).
   One self-contained module: it renders into [data-qz-host] and listens on that element only (no document-level keys).
   Data goes through window.learningData (journey*, questions*, assessment*, exam*, mastery*). Answer keys never reach this file
   while an assessment is open; the main process strips them (src/learning-ipc.js) and enforces the exam deadline. */
(function () {
  'use strict';
  const D = () => window.learningData;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const LEVELS = window.PerflwBenchmarks.LEVELS;
  const QC = window.PerflwQuestionCards; const TYPES = QC.TYPES; // the question bank as cards (question-cards.js)
  const KIND_LABEL = { diagnostic: 'Pre-test', practice: 'Practice', final: 'Final exam', retention: 'Retention check' };
  const svg = (d, extra = '') => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
  const ICON = {
    back: svg('<path d="m10 3.5-4.5 4.5 4.5 4.5"/>'), next: svg('<path d="m6 3.5 4.5 4.5L6 12.5"/>'), down: svg('<path d="m4 6.2 4 4 4-4"/>'),
    check: svg('<path d="m3.5 8.4 3 3 6-6.8"/>'), cross: svg('<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>'), part: svg('<circle cx="8" cy="8" r="4.6"/><path d="M8 3.4a4.6 4.6 0 0 0 0 9.2z" fill="currentColor"/>'),
    wait: svg('<circle cx="8" cy="8" r="5.2"/><path d="M8 5v3.2l2 1.3"/>'), file: svg('<path d="M4 2.5h5.2L12 5.3v8.2H4z"/><path d="M9 2.5v3h3"/>'),
  };
  const DIMENSIONS = ['recognition', 'recall', 'understanding', 'application'];
  const PH = window.PerflwCyclePhases; // the cycle's 13 stages as four phases (cycle-phases.js)
  const BM = window.PerflwBenchmarks; const BC = window.PerflwBenchCharts; // sentences and charts (benchmarks.js, benchmark-charts.js)
  let H = { toast: () => {}, announce: () => {} };
  const states = new Map(); // subjectId → state, so a re-render of the page keeps the quiz where it was

  function stateOf(subject) {
    if (!states.has(subject.id)) states.set(subject.id, { mode: 'home', subjectId: subject.id, name: subject.name, topics: [], questions: [], loading: true, hint: false, expanded: false, evalTab: 'diagnostic', evalCache: {}, allQuestions: [], setup: { count: 2, types: ['choice', 'truefalse', 'matching', 'explain', 'essay'] }, ai: { available: false, reason: 'Checking…' }, retention: null, schedule: [], due: 0, targeted: [], study: { active: null, notes: [], summary: null, base: 0, t0: 0 }, journey: null, assessments: [], form: { type: 'choice' }, errors: '', busy: false, exam: { count: 50, test: false, multiplier: 1 } });
    return states.get(subject.id);
  }
  /* Screen-reader announcements go through the app's polite live region (#sr-live), the same one the Home cards use. */
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const clock = seconds => { const s = Math.max(0, Math.round(seconds)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
  const minutes = seconds => (seconds == null ? 'untimed' : `${Math.round(seconds / 60)} min`);
  const fail = (S, error) => { S.errors = error && error.message ? error.message : String(error); S.busy = false; paint(S); };
  const words = text => (String(text || '').trim().match(/\S+/g) || []).length;

  async function load(S) {
    const [topics, questions, journeys, assessments] = await Promise.all([
      D().topics(S.subjectId), D().questionsList({ subjectId: S.subjectId, status: 'active' }),
      D().journeyList({ subjectId: S.subjectId }), D().assessmentList({ subjectId: S.subjectId }),
    ]);
    S.topics = (topics.rows || []).filter(r => r.kind === 'topic');
    S.periods = periodsOf(topics.rows || []); restoreScope(S); S.overview = null;
    S.files = topics.files || [];
    S.questions = questions; S.assessments = assessments;
    S.journey = journeys.filter(j => j.status !== 'archived').pop() || null; // before the reads below, which belong to it
    S.allQuestions = await D().questionsList({ subjectId: S.subjectId });
    S.ai = typeof D().aiStatus === 'function' ? await D().aiStatus().catch(error => ({ available: false, reason: error.message })) : { available: false, reason: 'AI is not available in this build.' };
    S.schedule = S.journey && typeof D().scheduleList === 'function' ? await D().scheduleList({ subjectId: S.subjectId }) : [];
    S.retention = S.journey && typeof D().retentionStatus === 'function' ? await D().retentionStatus({ journeyId: S.journey.id }) : null;
    if (typeof D().reviewDue === 'function') S.due = (await D().reviewDue({ subjectId: S.subjectId })).count;
    S.targeted = S.journey && typeof D().notesList === 'function' ? await D().notesList({ journeyId: S.journey.id, kind: 'targeted_note' }) : [];
    if (typeof D().studyActive === 'function') {
      const act = await D().studyActive();
      S.study.active = act && act.session.subjectId === S.subjectId ? act : null;
      S.study.notes = S.study.active ? await D().studyNotes({ sessionId: S.study.active.session.id }) : [];
      if (S.study.active) { S.study.base = S.study.active.elapsedSeconds || 0; S.study.t0 = Date.now(); }
    }
    if (!S.kindChosen) S.evalTab = S.assessments.some(a => a.kind === 'diagnostic' && ['submitted', 'graded'].includes(a.status)) ? 'practice' : 'diagnostic';
    // Topics added after the cycle began (a new period, a new upload) join the running cycle, so a scope can include them.
    if (S.journey && S.journey.status === 'active') {
      const own = new Set((S.journey.topicIds || []).map(String)); const missing = S.topics.filter(t => !own.has(String(t.id)));
      if (missing.length) { try { S.journey = await D().journeyUpdate({ journeyId: S.journey.id, topicIds: [...own, ...missing.map(t => String(t.id))] }); } catch { /* the cycle keeps its topics */ } }
    }
  }
  /* Periods are the topic list's milestones (Prelim, Midterm, Prefi, Finals, or the student's own): each owns the topics below it. */
  function periodsOf(rows) {
    const out = []; let cur = null;
    for (const r of rows) {
      if (r.kind === 'milestone') { cur = { id: String(r.id), title: r.title, topicIds: [] }; out.push(cur); }
      else if (r.kind === 'topic' && cur) cur.topicIds.push(String(r.id));
    }
    return out.filter(x => x.topicIds.length);
  }
  // ───────── topic scope: which topics the next test draws from (empty = the entire subject). Remembered per subject in this profile.
  const scopeKey = S => `perflw-scope:${accountKey}:${S.subjectId}`;
  function restoreScope(S) {
    if (!S.scopeSel) { let saved = []; try { saved = JSON.parse(localStorage.getItem(scopeKey(S)) || '[]'); } catch { saved = []; } S.scopeSel = new Set(Array.isArray(saved) ? saved.map(String) : []); }
    const live = new Set(S.topics.map(t => String(t.id)));
    for (const id of [...S.scopeSel]) if (!live.has(id)) S.scopeSel.delete(id);
  }
  function saveScope(S) { try { localStorage.setItem(scopeKey(S), JSON.stringify([...S.scopeSel])); } catch { /* kept for this session only */ } }
  const scopeIds = S => (S.scopeSel && S.scopeSel.size ? [...S.scopeSel] : null);
  const inScope = (S, q) => !S.scopeSel || !S.scopeSel.size || S.scopeSel.has(String(q.topicId));
  function scopeLabel(S) {
    const sel = S.scopeSel; if (!sel || !sel.size) return 'Entire subject';
    const full = (S.periods || []).filter(p => p.topicIds.every(id => sel.has(id)));
    const covered = new Set(full.flatMap(p => p.topicIds));
    if (full.length && covered.size === sel.size) return full.map(p => p.title).join(' + ');
    if (sel.size === 1) { const t = S.topics.find(x => String(x.id) === [...sel][0]); return t ? t.title : '1 topic'; }
    return `${sel.size} topics`;
  }

  // ───────── rendering
  const hostOf = S => document.querySelector(`[data-qz-host][data-subject="${CSS.escape(S.subjectId)}"]`);
  const VIEWS = { setup: setupView, history: historyView, templates: templatesView, notes: notesView, bank: bankView, add: addView, quiz: quizView, grade: gradeView, results: resultsView, examSetup: examSetupView, report: reportView, schedule: scheduleView };
  /* The workspace of a subject: it covers the main panel. A bar on top (back, sections, Take a test), the page under it.
     Answering a test and reading the notes fill the whole window instead ("focus"): no sidebar, their own bar. */
  const FOCUS_MODES = ['quiz', 'notes'];
  const TEST_KINDS = [['diagnostic', 'Pre-test'], ['practice', 'Practice'], ['final', 'Final exam']];
  function cycleFrame() {
    return `<div class="qz-cycle" role="region" aria-labelledby="qz-cycle-title">
      <div class="qz-bar" data-qz-bar><button class="back-btn" type="button" data-qz="collapse" title="Back to the subject (Esc)">${ICON.back}<span data-qz-name></span></button>
        <div class="qz-tabs qz-sections" role="tablist" aria-label="Sections" data-qz-sections></div><div class="qz-scope" data-qz-scope></div></div>
      <div class="qz-cycle-content" data-qz-content></div>
    </div>`;
  }
  /* The title block of a workspace page. */
  const head = ({ kicker = '', title, sub = '', actions = '', focus = false }) => `<header class="qz-top"><div class="qz-top-text">${kicker ? `<p class="qz-kicker">${kicker}</p>` : ''}<h1 id="qz-cycle-title" tabindex="-1"${focus ? ' data-qz-focus' : ''}>${title}</h1>${sub ? `<p class="qz-sub">${sub}</p>` : ''}</div>${actions ? `<div class="qz-top-actions">${actions}</div>` : ''}</header>`;
  const day = iso => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
  const longDay = iso => new Date(iso || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  function placeOverlay(host) {
    const panel = document.getElementById('main-panel'); if (!panel || !host) return;
    const r = panel.getBoundingClientRect(); const under = Math.min(0, parseFloat(getComputedStyle(panel).marginLeft) || 0); // what of it is under the opening sidebar (sidebar.js)
    Object.assign(host.style, { position: 'fixed', top: `${r.top}px`, left: `${r.left - under}px`, width: `${r.width + under}px`, height: `${r.height}px` });
  }
  /* The overlay follows the main panel: window resizes, and the sidebar collapsing or expanding (which moves and resizes the panel
     with an animation). After each change it re-measures for a few frames, so it tracks the animation and settles on the end. */
  const followPanel = () => { for (const S of states.values()) if (S.expanded) placeOverlay(hostOf(S)); };
  let settling = 0;
  function settle() {
    if (![...states.values()].some(S => S.expanded)) return;
    const start = !settling; settling = 30; // about half a second at 60 fps
    if (start) { const tick = () => { followPanel(); if (--settling > 0) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
  }
  let watchedPanel = null;
  function watchPanel() {
    const panel = document.getElementById('main-panel'); if (!panel || panel === watchedPanel) return;
    watchedPanel = panel;
    if (typeof ResizeObserver === 'function') new ResizeObserver(settle).observe(panel);
  }
  window.addEventListener('resize', settle);
  // A move without a size change (an ancestor of the panel sliding) is caught here; hovers and other transitions are ignored.
  const movesPanel = event => { const panel = document.getElementById('main-panel'); return !!panel && event.target instanceof Element && event.target.contains(panel); };
  document.addEventListener('transitionrun', event => { if (movesPanel(event)) settle(); }, true);
  document.addEventListener('transitionend', event => { if (movesPanel(event)) settle(); }, true);
  const SECTIONS = [['home', 'Benchmarks'], ['bank', 'Question bank'], ['schedule', 'Schedule']];
  const sectionOf = mode => (['bank', 'add', 'templates'].includes(mode) ? 'bank' : mode === 'schedule' ? 'schedule' : 'home');
  const sectionTabs = S => SECTIONS.map(([k, l]) => `<button class="qz-tab${sectionOf(S.mode) === k ? ' on' : ''}" type="button" role="tab" aria-selected="${sectionOf(S.mode) === k}" data-qz="${k}">${l}</button>`).join('');
  /* Take a test: starts the chosen kind (pre-test sheet, practice set, or the exam setup). */
  async function resumeOrTake(S, kind) {
    const open = resumable(S, kind); if (!open) return take(S, kind);
    const got = await D().assessmentGet({ assessmentId: open.id });
    return openQuiz(S, got.status === 'draft' ? await D().assessmentStart({ assessmentId: got.id }) : got);
  }
  /* A practice set on one topic. With `skill` it asks that skill when the bank has questions for it. */
  async function practiceTopic(S, topicId, skill = '') {
    const topic = S.topics.find(t => String(t.id) === String(topicId)); if (!topic) throw new Error('That topic is no longer in this subject.');
    const pool = S.questions.filter(q => String(q.topicId) === String(topicId));
    if (!pool.length) { S.mode = 'bank'; S.bankFilter = { ...(S.bankFilter || {}), topicId: String(topicId) }; paint(S); H.toast(`${topic.title} has no questions yet. Add some first.`); return; }
    const aimed = skill ? pool.filter(q => q.dimension === skill) : [];
    // A set of 3 or fewer questions on the one skill is too short to move it, so the topic's other questions join.
    await begin(S, 'practice', `Practice: ${topic.title}`.slice(0, 120), { topicIds: [String(topicId)], count: Math.min(10, aimed.length > 3 ? aimed.length : pool.length), ...(aimed.length > 3 ? { dimensions: [skill] } : {}) });
  }
  /* Pre-test length: 2 per topic in scope. Kept small on purpose: the final exam avoids questions seen in the pre-test. */
  function pretestCount(S) {
    const ids = scopeIds(S); const nTopics = ids ? ids.length : S.topics.length;
    return Math.min(40, Math.max(1, nTopics * 2));
  }
  async function take(S, kind) {
    const nTopics = scopeIds(S) ? scopeIds(S).length : S.topics.length;
    if (kind === 'diagnostic') { S.setup = { ...S.setup, count: pretestCount(S) }; S.mode = 'setup'; paint(S); }
    else if (kind === 'practice') await begin(S, 'practice', 'Practice', { count: Math.min(10, Math.max(5, nTopics * 3)) });
    else { S.exam = { ...S.exam, retakeOf: undefined, preview: null }; S.mode = 'examSetup'; paint(S); await refreshPreview(S); }
  }
  /* Bar widths and chart positions: set here because the page's CSP blocks style="…" in markup. */
  function dress(root) {
    window.PerflwMotion.fill(root);
    BC.place(root); climb(root);
  }
  /* On Benchmarks the round one walks up to its step: from the start the first time, then from where it last stood. */
  const stood = new Map();
  function climb(root) {
    const el = root.querySelector('[data-climber]'); if (!el) return; const stairs = el.parentElement; const at = Number(stairs.dataset.at); const topic = stairs.dataset.topic; const from = stood.has(topic) ? stood.get(topic) : 0; stood.set(topic, at);
    if (from === at || window.PerflwMotion.reduced()) return; const steps = [...stairs.querySelectorAll('.bm-step')]; const spot = k => [steps[k].offsetLeft - steps[at].offsetLeft, steps[k].offsetTop - steps[at].offsetTop]; const path = []; const way = at > from ? 1 : -1;
    for (let k = from; k !== at; k += way) { const [x, y] = spot(k); const [nx, ny] = spot(k + way); path.push(`translate(${x}px, ${y}px)`, `translate(${(x + nx) / 2}px, ${Math.min(y, ny) - 26}px)`); }
    el.animate([...path, 'none'].map(transform => ({ transform, easing: 'ease-in-out' })), { duration: 300 * Math.abs(at - from) + 60, delay: 180, fill: 'backwards' });
  }
  /* Focus: the sidebar steps aside and the page fills the window (styles.css, body.focus-quiz). */
  const syncFocus = S => document.body.classList.toggle('focus-quiz', Boolean(S.expanded && FOCUS_MODES.includes(S.mode) && hostOf(S)));
  /* Benchmarks, the question bank and the schedule stand side by side (the tabs in the bar). A test, its setup and the notes are
     a level below them, and the workspace itself is a level below the subject page. Returns how a change of screen moves (motion.js). */
  const SIDES = ['home', 'bank', 'schedule'];
  const WHOLE = { page: '[data-qz-host]:not([hidden]) .qz-cycle', side: '#sidebar' };
  function wayTo(S) {
    if (S.entering) return { kind: 'in', parts: WHOLE };
    const from = SIDES.indexOf(S.shown); const to = SIDES.indexOf(S.mode);
    if (from >= 0 && to >= 0) return { kind: from < to ? 'next' : 'prev', parts: { page: '[data-qz-content]' } };
    return { kind: to >= 0 ? 'out' : from >= 0 ? 'in' : 'next', parts: WHOLE };
  }
  /* Draws the screen. Another screen than the one shown comes in with its movement; what is painted meanwhile is drawn with it. */
  function paint(S) {
    if (S.moving) return;
    if (!S.expanded || !hostOf(S) || (S.shown === S.mode && !S.entering)) { draw(S); return; }
    S.moving = true;
    window.PerflwMotion.change(() => { S.moving = false; draw(S); }, wayTo(S));
  }
  function draw(S) {
    paintSessions(S);
    const host = hostOf(S); if (!host) return;
    const entered = S.entering; S.entering = false;
    const body = (VIEWS[S.mode] || homeView)(S);
    host.hidden = !S.expanded; syncFocus(S);
    if (S.expanded) placeOverlay(host);
    if (!host.querySelector('.qz-cycle')) host.innerHTML = cycleFrame();
    const cycle = host.querySelector('.qz-cycle'); cycle.classList.toggle('qz-focus', FOCUS_MODES.includes(S.mode)); cycle.dataset.mode = S.mode;
    host.querySelector('[data-qz-name]').textContent = S.name || 'Back';
    paintBar(S);
    const main = host.querySelector('[data-qz-content]'); const at = document.activeElement;
    const held = main.contains(at) ? (at.id === 'qz-cycle-title' ? '#qz-cycle-title' : at.dataset.qz ? `[data-qz="${at.dataset.qz}"]${at.dataset.id ? `[data-id="${CSS.escape(at.dataset.id)}"]` : ''}` : '') : null;
    main.innerHTML = `<section class="qz" aria-label="Quizzes and exams">${S.errors ? `<p class="qz-error" role="alert">${esc(S.errors)}</p>` : ''}${body}</section>`;
    dress(main);
    if (S.shown !== S.mode) { S.shown = S.mode; main.scrollTop = 0; }
    if (S.mode === 'quiz') { const key = main.querySelector('.qz-choice.right'); if (key) key.scrollIntoView({ block: 'nearest' }); } // the sheet below may cover it in a low window
    runFx(S);
    // The page was drawn again: focus goes to what the view asks for, else back to where it was, else to the title.
    const focus = host.querySelector('[data-qz-focus]') || ((held !== null || entered) && ((held && main.querySelector(held)) || main.querySelector('#qz-cycle-title')));
    if (focus) focus.focus({ preventScroll: true });
    if (S.mode === 'home' || S.mode === 'results') paintEval(S).catch(() => {});
  }
  const btn = (action, label, extra = '', cls = 'btn btn-sm') => `<button class="${cls}" type="button" data-qz="${action}" ${extra}>${label}</button>`;
  const ghost = (action, label, extra = '') => btn(action, label, extra, 'btn btn-sm btn-ghost');
  const big = (action, label, extra = '') => btn(action, label, extra, 'btn');
  const quiet = (action, label, extra = '') => btn(action, label, extra, 'btn btn-quiet');

  /* Take a test (owner, 2026-11-26 for the topic picker): the kind, then the entire subject, whole periods (Prelim, Midterm, Prefi,
     Finals) or single topics. An unfinished test of the kind is offered first. */
  function scopeView(S) {
    const button = `<button class="btn btn-quiet qz-scope-btn" type="button" data-qz="scope" aria-haspopup="dialog" aria-expanded="${!!S.scopeOpen}">Take a test${ICON.down}</button>`;
    if (!S.scopeOpen) return button;
    const sel = S.scopeSel || new Set(); const count = id => S.questions.filter(q => String(q.topicId) === String(id)).length;
    const n = S.questions.filter(q => inScope(S, q)).length; const open = resumable(S, S.evalTab);
    const kinds = TEST_KINDS.map(([k, l]) => `<button class="qz-tab${k === S.evalTab ? ' on' : ''}" type="button" role="tab" aria-selected="${k === S.evalTab}" data-qz-cytab="${k}">${l}</button>`).join('');
    const periods = (S.periods || []).map(p => { const on = p.topicIds.every(id => sel.has(id)); const qn = p.topicIds.reduce((a, id) => a + count(id), 0);
      return `<button class="qz-chip-btn${on ? ' on' : ''}" type="button" data-qz="scope-period" data-id="${esc(p.id)}" aria-pressed="${on}">${esc(p.title)}<span>${qn}</span></button>`; }).join('');
    const grouped = new Set((S.periods || []).flatMap(p => p.topicIds));
    const row = t => `<label class="qz-scope-topic"><input class="check" type="checkbox" data-qz-scope-topic="${esc(t.id)}"${sel.has(String(t.id)) ? ' checked' : ''}><span>${esc(t.title)}</span><span class="qz-scope-n">${count(t.id)}</span></label>`;
    const byId = new Map(S.topics.map(t => [String(t.id), t]));
    const groups = (S.periods || []).map(p => `<p class="qz-scope-h">${esc(p.title)}</p>${p.topicIds.map(id => byId.get(id)).filter(Boolean).map(row).join('')}`).join('');
    const loose = S.topics.filter(t => !grouped.has(String(t.id)));
    const take = open
      ? `<button class="btn btn-sm btn-ghost" type="button" data-qz-take-new${n ? '' : ' disabled'} title="The unfinished one stays">New</button><button class="btn btn-sm" type="button" data-qz-take title="${esc(`${open.title || ''} (${open.status === 'draft' ? 'not started' : 'in progress'})`)}">Resume</button>`
      : `<button class="btn btn-sm" type="button" data-qz-take${n ? '' : ' disabled'}>Start</button>`;
    return `${button}<div class="qz-scope-pop" role="dialog" aria-label="Take a test">
      <div class="qz-tabs" role="tablist" aria-label="Kind of test">${kinds}</div>
      <div class="qz-scope-chips"><button class="qz-chip-btn${sel.size ? '' : ' on'}" type="button" data-qz="scope-all" aria-pressed="${!sel.size}">Entire subject<span>${S.questions.length}</span></button>${periods}</div>
      <div class="qz-scope-list">${groups}${loose.length ? `${groups ? '<p class="qz-scope-h">Other topics</p>' : ''}${loose.map(row).join('')}` : ''}</div>
      <div class="qz-scope-foot"><span role="status">${n ? `${BM.plural(n, 'question')} in ${esc(scopeLabel(S))}` : S.questions.length ? 'No questions in the chosen topics' : 'Add questions in the Question bank first'}</span><span class="qz-row">${take}</span></div></div>`;
  }
  function scopeChanged(S, focusSel) {
    saveScope(S); paintBar(S);
    if (S.mode === 'setup') paint(S);
    const host = hostOf(S); const el = focusSel && host && host.querySelector(focusSel); if (el) el.focus();
  }
  /* The newest unfinished test of a kind (left mid-way, or made but not started): Take Test resumes it. */
  const isRound = a => Boolean(a.round || (a.config && a.config.round)); // learning-round.js plays those
  const resumable = (S, kind) => S.assessments.filter(a => a.kind === kind && !isRound(a) && ['in_progress', 'draft'].includes(a.status)).pop() || null;
  function paintBar(S) {
    const host = hostOf(S); if (!host) return;
    host.querySelector('[data-qz-sections]').innerHTML = sectionTabs(S);
    const box = host.querySelector('[data-qz-scope]'); const list = box.querySelector('.qz-scope-list'); const top = list ? list.scrollTop : 0;
    box.innerHTML = scopeView(S);
    const next = box.querySelector('.qz-scope-list'); if (next) next.scrollTop = top; // the list keeps its place while topics are ticked
  }

  /* First-use hint on the journey hub (LS-029): dismissible, remembered per account in this browser profile. */
  let accountKey = 'anonymous';
  try { if (window.account && window.account.state) window.account.state().then(st => { const u = st && (st.user || st); accountKey = String((u && (u.id || u.email)) || 'anonymous'); }).catch(() => {}); } catch { /* keep the shared key */ }
  const hintKey = () => `perflw-learning-hint:${accountKey}`;
  const hintDismissed = () => { try { return localStorage.getItem(hintKey()) === '1'; } catch { return false; } };
  const hintView = S => (S.loading || hintDismissed() || S.assessments.length || S.questions.length > 12 ? '' : `<div class="qz-hint" role="note"><p><strong>How this works.</strong> Write a few questions for your topics, take a pre-test to see where you stand, study the weak topics, practice, then take a final exam. Your levels come from your own answers.</p>${ghost('hint-dismiss', 'Got it')}</div>`);

  /* Where an answer comes from: a link to the slide, page or section of the student's own file (plain text when the file is gone). */
  function srcLink(S, source) {
    if (!source) return '';
    const file = (S.files || []).find(f => String(f.id) === String(source.fileId)); const text = BM.place(source, file);
    if (!text) return '';
    return file ? `<button class="src-link" type="button" data-qz="source" data-file="${esc(file.id)}" data-page="${Number.isInteger(source.page) ? source.page : ''}" data-text="${esc(source.quote || source.section || '')}" title="Open this part of the file">${ICON.file}<span>${esc(text)}</span></button>` : `<p class="src-link gone">${ICON.file}<span>${esc(text)}</span></p>`;
  }
  /* What a test was about, for a column label: "Genetics" for "Practice: Genetics", else its kind. */
  function testLabel(a) {
    if (/^Practice: missed/i.test(a.title || '')) return 'Missed ones';
    const about = /^(?:Practice|Pre-test)\s*[:·]\s*(.+)$/.exec(a.title || ''); const kind = KIND_LABEL[a.kind] || a.kind;
    return a.kind === 'practice' && about ? about[1][0].toUpperCase() + about[1].slice(1) : a.attempt > 1 ? `${kind} ${a.attempt}` : kind;
  }
  /* Benchmarks: where every topic stands against Proficient, every test of the cycle, and the final exam. */
  function homeView(S) {
    const kicker = `${esc(S.name || '')}, ${longDay()}`;
    if (S.loading) return `${head({ kicker, title: 'Benchmarks' })}<p class="ln-soon" role="status">Loading your benchmarks…</p>`;
    if (!S.topics.length) return `${head({ kicker, title: 'No topics yet', sub: 'Add your files first. Each file becomes a topic, and its questions are tested here.' })}`;
    if (!S.overview && !S.overviewLoading) loadOverview(S);
    const O = S.overview; const report = O && O.report;
    if (S.journey && !O) return `${head({ kicker, title: 'Benchmarks' })}<p class="ln-soon" role="status">Loading your benchmarks…</p>`;
    const blank = { level: 'not_assessed', items: 0, dimensions: Object.fromEntries(DIMENSIONS.map(d => [d, { score: null, items: 0 }])) };
    const topics = report && report.topics.length ? report.topics : S.topics.map(t => ({ topicId: t.id, title: t.title, pre: blank, post: blank }));
    const tested = topics.some(t => t.post.items > 0); const nx = BM.next(topics);
    const open = S.assessments.filter(a => !isRound(a) && ['in_progress', 'draft'].includes(a.status)).pop();
    const has = id => S.questions.some(q => String(q.topicId) === String(id));
    const main = !S.questions.length ? big('bank', 'Add questions')
      : !tested ? big('start', 'Take the pre-test')
        : nx.topic ? (has(nx.topic.topicId) ? big('practice-topic', nx.skill ? `Practice ${nx.skill}` : 'Practice', `title="${esc(nx.action)}" data-id="${esc(nx.topic.topicId)}" data-skill="${nx.skill || ''}"`) : big('bank', 'Add questions', `title="For ${esc(nx.topic.title)}"`))
          : big('exam', 'Set up the exam');
    const sub = tested ? esc(nx.text) : S.questions.length ? 'The pre-test shows where you stand before you study.' : 'Write or generate questions from your files first, then take the pre-test.';
    const chosen = topics.find(t => String(t.topicId) === String(S.benchTopic)) || nx.topic || topics[0];
    const past = O && O.history ? (O.history.find(j => S.journey && j.id === S.journey.id) || { assessments: [] }).assessments.filter(a => !a.excluded && !isRound(a) && a.percent != null) : [];
    const mark = O && O.exam && O.exam.passMark ? Math.round(O.exam.passMark * 1000) / 10 : null;
    const E = O && O.evaluation;
    return `${head({ kicker, title: esc(BM.headline(topics)), sub, actions: `${open ? quiet('resume', `Resume ${esc((KIND_LABEL[open.kind] || 'test').toLowerCase())}`, `data-id="${esc(open.id)}"`) : ''}${main}` })}
      <section class="ln-phases" data-qz-eval data-subject="${esc(S.subjectId)}" aria-label="Your learning cycle"></section>
      ${S.questions.length ? '' : genBanner(S)}${hintView(S)}${O && O.error ? `<p class="qz-error" role="alert">${esc(O.error)}</p>` : ''}
      <div class="bm-grid${topics.length > 1 ? '' : ' single'}">
        <section class="bm-box bm-stand" aria-labelledby="bm-h1">${topics.length > 1 ? BC.topicList(topics, chosen.topicId) : ''}
          <div class="bm-climb"><div class="bm-h"><h2 id="bm-h1">${esc(chosen.title)}</h2><span>${chosen.post.items ? `${BM.LEVELS[chosen.post.level]}, ${BM.plural(chosen.post.items, 'answer')}` : 'Not assessed yet'}</span></div>${BC.stairs(chosen, (who, move) => `<div class="sc-who ${who}" data-qz="poke" data-who="${who}" data-move="${move}" data-hat="" data-prop="">${window.PerflwMascots.svg(who, window.PerflwMoves.endOf(move))}</div>`)}</div>
          <div class="bm-one">${BC.skillRings(chosen)}</div></section>
        <section class="bm-box bm-all" aria-labelledby="bm-h3"><div class="bm-h"><h2 id="bm-h3">Your tests</h2>${mark != null && past.length ? `<span class="bm-key">Final exam pass mark, ${mark}%</span>` : ''}</div>
          ${past.length ? BC.testBars(past.slice(-8).map(a => ({ id: a.id, label: testLabel(a), date: day(a.submittedAt), percent: Math.round(a.percent) })), mark) : `<div class="bm-none"><i></i><i></i><i></i><i></i></div><p>Every test you take becomes a column here. Rounds are not tests.</p>${S.questions.length ? `<div class="qz-row">${quiet('start', 'Take the pre-test')}</div>` : ''}`}</section>
        <section class="bm-box bm-exam" aria-labelledby="bm-h4"><h2 id="bm-h4">Final exam</h2>${examBox(S, O)}</section>
      </div>
      <div class="bm-more">${S.journey && S.targeted.length ? ghost('notes', `Targeted notes (${new Set(S.targeted.map(n => String(n.topicId))).size})`) : ''}${tested ? ghost('report', 'Compare as a table') : ''}${S.assessments.length ? ghost('history', 'All tests') : ''}${cycleDone(S) && !(O && O.final) ? ghost('newcycle', 'Start the next cycle', 'title="The numbers start at zero; this cycle stays as it was"') : ''}${E ? `<span class="ln-soon">${BM.plural(E.studySessions, 'study session')}, ${BM.plural(E.studyMinutes, 'minute')}, ${BM.plural(E.notes, 'note')} this cycle</span>` : ''}</div>`;
  }
  /* The final exam: what it asks for, or how it went, with the one step that comes next. */
  function examBox(S, O) {
    const P = O && O.exam; const F = O && O.final; const ready = examOpen(S, O);
    if (F) {
      const e = F.exam || {}; const R = S.retention;
      const how = e.passed == null ? `${F.percent}%.` : `${e.passed ? 'Passed' : 'Not passed'} with ${e.percent}%. The pass mark was ${e.passMarkPercent}%.`;
      const later = e.passed === false ? 'Review the topics below the pass mark, then take it again.' : R && R.eligible ? 'A week has passed. A short check shows what you still know.' : R && R.eligibleOn ? `The retention check opens on ${longDay(R.eligibleOn)}. Mastered needs 70% recall there.` : '';
      return `<p class="${e.passed === false ? 'qz-fail' : e.passed ? 'qz-pass' : ''}" role="status">${how}</p><p>${later}</p><div class="qz-row">${R && R.eligible ? big('retention', 'Take the retention check') : ''}${quiet('results', 'See the result', `data-id="${esc(F.id)}"`)}${quiet('newcycle', 'Start the next cycle', 'title="The numbers start at zero; this cycle stays as it was"')}</div>`;
    }
    const min = (P && P.min) || 50; const count = P ? P.count || 0 : 0;
    if (!P || !P.timeLimitSeconds && !P.passMark) {
      const approved = S.questions.filter(q => q.review === 'approved').length;
      return `${BC.wall(approved, min)}<p>${approved < min ? `${approved} of ${min} approved questions. ${min - approved} more to go.` : `You have ${approved} approved questions, enough for the exam.`} A test final is a shorter run with what you have.</p><div class="qz-row">${approved >= min ? '' : quiet('bank', 'Add questions')}${approved ? quiet('exam', 'Set up a test final') : ''}</div>`;
    }
    return `<p>${BM.plural(count, 'question')}${P.timeLimitSeconds ? ` in ${Math.round(P.timeLimitSeconds / 60)} minutes` : ''}. ${ready ? 'It is open now.' : 'It opens after a Review session.'} Mastered needs 80% on a topic here, and 70% recall a week later.</p><div class="qz-row">${ready ? quiet('exam', 'Set up the exam') : quiet('review', 'Start a Review session')}</div>`;
  }
  /* A cycle can end once a final was handed in, a test final included (a subject may have fewer than 50 questions). */
  const cycleDone = S => Boolean(S.journey && ['report', 'final_exam', 'retention'].includes(S.journey.stage) && S.assessments.some(a => a.kind === 'final' && ['submitted', 'graded'].includes(a.status)));
  /* The final opens after a Review session (D9); without a pre-test there is nothing to review against. */
  const examOpen = (S, O) => Boolean((O && O.evaluation && O.evaluation.ready) || !S.assessments.some(a => a.kind === 'diagnostic' && ['submitted', 'graded'].includes(a.status)));
  const fmt = n => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toString());
  /* The data behind Benchmarks and the four phases; read once per load, drawn again when it arrives. The evaluation is read with
     `peek`: looking at the page does not count as a step of the cycle. */
  async function loadOverview(S) {
    S.overviewLoading = true; const id = S.journey && S.journey.id;
    try {
      if (!id) S.overview = {};
      else {
        const scope = { subjectId: S.subjectId, journeyId: id };
        const [report, evaluation, history, exam] = await Promise.all([
          D().masteryReport({ journeyId: id }), D().journeyEvaluation({ journeyId: id, peek: true }), D().learningHistory({ subjectId: S.subjectId }),
          S.questions.length ? D().examPreview({ ...scope, config: { count: 50 } }).catch(() => null) : null,
        ]);
        const last = S.assessments.filter(a => a.kind === 'final' && ['submitted', 'graded'].includes(a.status) && !(a.config && a.config.test)).pop();
        const shown = last ? await D().assessmentResults({ assessmentId: last.id }).catch(() => null) : null;
        S.overview = { report, evaluation, history, exam, final: shown ? { id: last.id, exam: shown.exam, percent: shown.exam ? shown.exam.percent : 0 } : null };
      }
    } catch (error) { S.overview = { report: null, evaluation: null, history: null, exam: null, final: null, error: error.message }; }
    S.overviewLoading = false;
    if (S.mode === 'home') paint(S); else paintEval(S).catch(() => {});
  }

  const SCHED_KIND = { session: 'Study session', practice: 'Practice', retention: 'Retention check', final: 'Final exam' };
  const pad2 = n => String(n).padStart(2, '0');
  const localInput = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const when = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const minutesOf = x => (x.endsAt ? Math.max(1, Math.round((Date.parse(x.endsAt) - Date.parse(x.startsAt)) / 60000)) : null);
  function scheduleView(S) {
    const edit = S.schedEdit ? S.schedule.find(x => x.id === S.schedEdit) : null;
    const kind = edit ? edit.kind : (S.schedForm && S.schedForm.kind) || 'session';
    const nowMs = Date.now();
    const rowOf = x => {
      const due = Date.parse(x.startsAt) <= nowMs + 15 * 60000 && Date.parse(x.endsAt || x.startsAt) >= nowMs;
      const mins = minutesOf(x);
      return `<li class="qz-sched-row${x.id === S.schedEdit ? ' editing' : ''}"><div><p class="qz-q-prompt">${esc(SCHED_KIND[x.kind] || x.kind)}</p><p class="ln-soon">${esc(when(x.startsAt))}${mins ? `, ${mins} min` : ''}</p></div>
        <span class="qz-row">${due && x.kind !== 'session' ? btn('sched-start', 'Start', `data-kind="${esc(x.kind)}"`) : ''}${ghost('sched-edit', 'Edit', `data-id="${esc(x.id)}"`)}${ghost('sched-cancel', 'Remove', `data-id="${esc(x.id)}"`)}</span>
        ${S.confirmSched === x.id ? `<span class="qz-confirm" role="alert">Remove this from your schedule? ${btn('sched-remove-yes', 'Remove', `data-id="${esc(x.id)}"`)} ${ghost('sched-remove-no', 'Keep')}</span>` : ''}</li>`;
    };
    const upcoming = S.schedule.filter(x => Date.parse(x.endsAt || x.startsAt) >= nowMs);
    const past = S.schedule.filter(x => Date.parse(x.endsAt || x.startsAt) < nowMs);
    return `${head({ kicker: esc(S.name || ''), title: 'Schedule', sub: 'Plan study sessions, practice, retention checks and the final. Each one also shows on Today.' })}
      <form class="qz-form qz-sched-form" data-qz-form="schedule" novalidate><p class="qz-journey-title"><strong>${edit ? 'Edit scheduled item' : 'Add to the schedule'}</strong></p><span class="qz-opt-row">
        <label class="ln-field"><span>What</span><select class="field" name="kind">${Object.entries(SCHED_KIND).map(([k, v]) => `<option value="${k}"${k === kind ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="ln-field"><span>Starts</span><input class="field" name="startsAt" type="datetime-local" required value="${edit ? esc(localInput(edit.startsAt)) : ''}" data-qz-focus></label>
        <label class="ln-field"><span>Duration (minutes)</span><input class="field" name="minutes" type="number" min="5" max="600" step="5" value="${edit ? esc(minutesOf(edit) || 45) : 45}"></label></span>
        <div class="qz-row"><button class="btn btn-sm" type="submit">${edit ? 'Save changes' : 'Add to schedule'}</button>${edit ? ghost('sched-new', 'Cancel') : ''}</div></form>
      <p class="qz-journey-title"><strong>Upcoming</strong></p>${upcoming.length ? `<ul class="qz-list qz-sched-list" aria-label="Upcoming">${upcoming.map(rowOf).join('')}</ul>` : '<p class="ln-soon">Nothing scheduled.</p>'}
      ${past.length ? `<p class="qz-journey-title"><strong>Past</strong></p><ul class="qz-list qz-sched-list" aria-label="Past">${past.map(rowOf).join('')}</ul>` : ''}`;
  }

  /* A running study session. `bar`: the clock and End session (or Start session) in the study bar. `notes`: the session's own notes,
     at the top of the Notes tab. Both are drawn into [data-qz-session] boxes that other modules place. */
  function sessionView(S, part) {
    const st = S.study; const a = st.active;
    if (part === 'bar') return a ? `<span class="focus-clock" role="timer" aria-label="Time studied"><i aria-hidden="true"></i><span data-qz-study-time>${a.elapsedSeconds == null ? 'Clock stopped' : clock(st.base + (Date.now() - st.t0) / 1000)}</span></span>${btn('study-end', 'End session', '', 'btn btn-quiet')}` : btn('study-start', 'Start session', 'title="Time this study session"', 'btn btn-quiet');
    if (!a) return '';
    const notes = st.notes.map(n => `<li class="qz-note"><p>${esc(n.text || '(empty)')}</p><p class="qz-row">${ghost('check-note', 'Check my note', S.ai.available ? `data-id="${esc(n.id)}" title="The AI reads your note and your file and suggests gaps; it never changes your note"` : `disabled title="${esc(S.ai.reason)}"`)}</p>${(n.aiHelp || []).map(h => `<div class="qz-help"><p class="ln-soon">Suggestion from the AI${h.provenance ? ` (${esc(h.provenance.model)})` : ''}</p><p>${esc(h.text)}</p></div>`).join('')}</li>`).join('');
    return `<section class="qz-session" aria-label="Notes from this session"><form class="qz-form" data-qz-form="note" novalidate><label class="ln-field"><span>Note for this session</span><textarea class="field field-area" name="text" rows="3" maxlength="20000">${esc(st.draft || '')}</textarea></label>
        <div class="qz-row"><button class="btn btn-sm" type="submit">Add note</button></div></form>${notes ? `<ul class="qz-notes">${notes}</ul>` : ''}</section>`;
  }
  function paintSessions(S) {
    for (const el of document.querySelectorAll(`[data-qz-session][data-subject="${CSS.escape(S.subjectId)}"]`)) {
      const typing = el.querySelector('textarea') === document.activeElement && document.activeElement;
      el.innerHTML = sessionView(S, el.dataset.qzSession);
      const field = typing && el.querySelector('textarea'); if (field) { field.focus({ preventScroll: true }); field.setSelectionRange(field.value.length, field.value.length); }
    }
    syncStudyTimer(S);
  }
  /* Draws the session into a box of the study page and listens there. */
  function mountSession(el, subject) {
    if (!el || !D() || typeof D().studyActive !== 'function') return;
    const S = stateOf(subject); el.dataset.subject = subject.id;
    if (!el.dataset.qzBound) {
      el.dataset.qzBound = '1';
      el.addEventListener('click', event => onClick(S, event)); el.addEventListener('submit', event => onSubmit(S, event));
      el.addEventListener('input', event => { if (event.target.name === 'text') S.study.draft = event.target.value; }); // a repaint keeps what was typed
    }
    paintSessions(S);
    if (S.loading && !S.sessionRead) { S.sessionRead = true; load(S).then(() => { S.loading = false; paintSessions(S); }).catch(() => {}).finally(() => { S.sessionRead = false; }); }
  }

  /* D13: notes opened during a study session count as visited (the retake gate reads them). */
  async function visitNotes(S) {
    if (!S.study.active || !S.notesShown || !S.notesShown.length) return;
    try { await D().studyVisit({ sessionId: S.study.active.session.id, materials: S.notesShown.map(n => n.id) }); } catch { /* the notes stay readable */ }
  }
  function setupView(S) {
    const types = ['choice', 'truefalse', 'matching', 'explain', 'essay'];
    const chosen = S.setup.types; const usable = S.questions.filter(q => chosen.includes(q.type) && q.review === 'approved' && inScope(S, q));
    const want = Math.max(1, Math.min(40, Number(S.setup.count) || 1));
    const short = usable.length < want;
    const presets = [5, 10, 20].filter(n => n <= 40).map(n => `<button class="qz-chip-btn${want === n ? ' on' : ''}" type="button" data-qz="setup-count" data-n="${n}" aria-pressed="${want === n}">${n}</button>`).join('');
    const chips = types.map(t => `<label class="qz-toggle${chosen.includes(t) ? ' on' : ''}"><input type="checkbox" name="type" value="${t}"${chosen.includes(t) ? ' checked' : ''}><span>${esc(TYPES[t])}</span></label>`).join('');
    const status = usable.length ? (short ? `Only ${usable.length} approved question${usable.length === 1 ? '' : 's'} match, so the pre-test will have ${usable.length}.` : `${usable.length} approved questions match.`) : 'No approved question matches. Pick other types or add questions in the Question bank.';
    return `<form class="qz-form qz-sheet" data-qz-form="setup" novalidate>
      ${head({ kicker: `Pre-test${scopeIds(S) ? `, ${esc(scopeLabel(S))}` : ''}`, title: 'Where do you stand?', sub: 'Answer everything first. Right and wrong show after you submit.' })}
      <div class="qz-sheet-row"><span class="qz-sheet-label">Questions</span><div class="qz-sheet-ctl">${presets}<input class="field qz-num" name="count" type="number" min="1" max="40" value="${esc(want)}" aria-label="How many questions (1–40)" data-qz-focus></div></div>
      <div class="qz-sheet-row"><span class="qz-sheet-label">Types</span><div class="qz-sheet-ctl qz-wrap" role="group" aria-label="Question types">${chips}</div></div>
      <p class="${usable.length ? 'qz-sheet-note' : 'qz-error'}" role="status">${status}</p>
      <div class="qz-sheet-foot">${ghost('home', 'Cancel')}<button class="btn qz-go" type="submit"${usable.length ? '' : ' disabled'}>Start pre-test</button></div></form>`;
  }
  function historyView(S) {
    const blocks = S.history.map(j => {
      const rows = j.assessments.map(x => `<tr${x.excluded ? ' class="qz-excluded"' : ''}><th scope="row">${esc((x.submittedAt || x.startedAt || '').slice(0, 10) || '—')}</th><td>${esc(KIND_LABEL[x.kind] || x.kind)}${x.attempt > 1 ? ` (attempt ${x.attempt})` : ''}</td><td>${x.excluded ? `${esc(x.status.replace('_', ' '))}, not counted` : `${x.score} of ${x.max} (${x.percent}%)`}</td><td>${x.levels ? x.levels.map(l => `${esc(l.title || l.topicId)}: ${esc(LEVELS[l.level])}`).join(', ') : '—'}</td></tr>`).join('');
      return `<section aria-label="Cycle ${j.cycle}"><p class="qz-journey-title"><strong>Cycle ${j.cycle}</strong>, ${esc(j.title)}, ${esc(j.status)}</p>${rows ? `<table class="qz-table" tabindex="0"><caption>Every assessment, with your levels right after it</caption><thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Score</th><th scope="col">Levels after it</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="ln-soon">Nothing taken in this cycle yet.</p>'}</section>`;
    }).join('');
    return `${head({ kicker: esc(S.name || ''), title: 'All tests', sub: "Earlier cycles stay as they were. Each cycle's numbers start at zero.", actions: quiet('home', 'Back to Benchmarks'), focus: true })}${blocks || '<p class="ln-soon">Nothing taken yet.</p>'}`;
  }
  /* A targeted note is Markdown the app wrote. chat-render.js escapes everything before it adds tags; charts and embeds are
     off. The note's own "# title" is dropped because the title is already shown above it. */
  function noteHtml(text) {
    const body = String(text || '').replace(/^\s*#\s+[^\n]*\n+/, '');
    if (!body.trim()) return '<p>(empty)</p>';
    const R = window.PerflwRender;
    return R ? R.markdown(body, { visuals: false }).html : `<p>${esc(body)}</p>`;
  }
  /* The newest note of each topic, weakest topic first (the order they were written in). Every version stays in the cycle, and
     opening the page counts them all as read. */
  function notesOf(S) {
    const by = new Map(); for (const n of S.notesShown || []) { by.delete(String(n.topicId)); by.set(String(n.topicId), n); }
    return [...by].map(([id, n]) => ({ ...n, topic: (S.topics.find(t => String(t.id) === id) || {}).title || String(n.title || '').replace(/^Targeted note: /, '') }));
  }
  function notesView(S) {
    const notes = notesOf(S); const at = Math.min(S.noteAt || 0, Math.max(0, notes.length - 1)); const n = notes[at]; const next = notes[at + 1];
    const has = n && S.questions.some(q => String(q.topicId) === String(n.topicId));
    const nav = notes.map((x, i) => `<button class="rd-item${i === at ? ' on' : ''}" type="button" data-qz="note-open" data-id="${i}"${i === at ? ' aria-current="true"' : ''}><span class="rd-n">${i < at ? ICON.check : i + 1}</span><span>${esc(x.topic)}</span></button>`).join('');
    return `<div class="focus-bar"><button class="back-btn" type="button" data-qz="collapse">${ICON.back}<span>${esc(S.name || 'Back')}</span></button><strong>${n ? `Reading ${esc(n.topic)}` : 'Your notes'}</strong><span class="focus-end">${has ? btn('practice-topic', 'Quiz me', `data-id="${esc(n.topicId)}"`, 'btn') : ''}</span></div>
      <div class="rd"><nav class="rd-nav" aria-label="Targeted notes"><h2>Your notes</h2><p>From the questions you missed</p>${nav}</nav>
        <div class="rd-page"><article class="rd-text">${n ? `<h1 id="qz-cycle-title" tabindex="-1" data-qz-focus>${esc(n.topic)}</h1><div class="qz-md md">${noteHtml(n.text)}</div>` : '<h1 id="qz-cycle-title" tabindex="-1" data-qz-focus>No notes yet</h1><p>Take a test first. The notes are written from the questions you miss.</p>'}
          <div class="rd-foot">${next ? quiet('note-open', `Next: ${esc(next.topic)}${ICON.next}`, `data-id="${at + 1}"`) : has ? quiet('practice-topic', `Practice ${esc(n.topic)}${ICON.next}`, `data-id="${esc(n.topicId)}"`) : ''}</div></article></div></div>`;
  }

  /* One-click question writing (owner, 2026-11-27): every topic in the current scope, 5 questions each, from the file's sections and
     key points and the student's own notes. While it runs the button reads "Skewing." → "Skewing.." → "Skewing..." */
  const GEN_TYPES = ['choice', 'truefalse', 'explain']; const GEN_DIMS = ['recognition', 'recall', 'understanding'];
  function genButton(S) {
    const g = S.gen || {}; const running = !!g.running;
    const label = running ? `Skewing${'.'.repeat(g.dots || 1)}` : 'Generate questions';
    const why = S.ai.available ? `Writes every question your files and notes support for each topic in ${scopeLabel(S)}, up to 25 per topic, one per fact, skipping facts that already have a question. Drafts wait for your review.` : S.ai.reason;
    return `<button class="btn qz-go qz-gen${running ? ' running' : ''}" type="button" data-qz="ai-quick" aria-busy="${running}" ${S.ai.available && !running ? '' : 'disabled'} title="${esc(why)}"><span class="qz-gen-spark" aria-hidden="true"></span><span data-qz-gen-label>${label}</span></button>`;
  }
  function genBanner(S) {
    const g = S.gen; if (!g) return '';
    if (g.running) return `<p class="qz-gen-status" role="status" data-qz-gen-status>Writing questions, topic ${g.i} of ${g.total}${g.topic ? `: ${esc(g.topic)}` : ''}. You can keep working.</p>`;
    if (!g.saved.length) return `<p class="qz-gen-status" role="status">${g.exhausted === g.total && !g.error ? 'Every fact in these topics already has a question. Add a file or notes for more.' : `No usable questions this time${g.error ? `: ${esc(g.error)}` : ''}. Try again, or add a file or notes to the topic.`}</p>`;
    const left = S.allQuestions.filter(q => g.saved.includes(q.id) && q.review === 'unreviewed').length;
    return `<div class="qz-gen-done" role="status"><span><strong>${g.saved.length} new question${g.saved.length === 1 ? '' : 's'}</strong>${left ? `, ${left} waiting for your review (practice can use them now; tests need approval)` : ', all reviewed'}</span>${left ? `<span class="qz-row">${btn('ai-approve-all', `Approve all ${left}`)}${S.mode === 'bank' ? '' : ghost('bank', 'Review')}</span>` : ''}</div>`;
  }
  function startDots(S) {
    clearInterval(S.genTick);
    S.genTick = setInterval(() => {
      if (!S.gen || !S.gen.running) { clearInterval(S.genTick); return; }
      S.gen.dots = (S.gen.dots % 3) + 1;
      const el = hostOf(S) && hostOf(S).querySelectorAll('[data-qz-gen-label]'); if (el) el.forEach(x => { x.textContent = `Skewing${'.'.repeat(S.gen.dots)}`; });
    }, 420);
  }
  async function quickGenerate(S) {
    if (S.gen && S.gen.running) return;
    const ids = scopeIds(S) || S.topics.map(t => String(t.id));
    S.gen = { running: true, i: 0, total: ids.length, saved: [], rejected: 0, dots: 1, error: '' };
    startDots(S); paint(S); say('Writing questions.');
    for (const id of ids) {
      S.gen.i++; S.gen.topic = (S.topics.find(t => String(t.id) === id) || {}).title || '';
      const st = hostOf(S) && hostOf(S).querySelector('[data-qz-gen-status]'); if (st) st.textContent = `Writing questions, topic ${S.gen.i} of ${S.gen.total}: ${S.gen.topic}. You can keep working.`;
      try { const out = await D().questionsGenerate({ subjectId: S.subjectId, topicId: id, types: GEN_TYPES, dimensions: GEN_DIMS, count: 25 }); S.gen.saved.push(...out.saved.map(q => q.id)); S.gen.rejected += out.rejected.length; if (out.exhausted) S.gen.exhausted = (S.gen.exhausted || 0) + 1; }
      catch (error) { S.gen.error = error.message; }
    }
    S.gen.running = false; clearInterval(S.genTick);
    await load(S); if (S.mode !== 'quiz') paint(S);
    H.toast(S.gen.saved.length ? `${S.gen.saved.length} new question${S.gen.saved.length === 1 ? '' : 's'} ready for your review.` : 'No usable questions this time.');
  }
  // ───────── the question bank: every question its own card (question-cards.js)
  const answersKey = () => `perflw-bank-answers:${accountKey}`; // 'hidden': the answers stay in their pockets until one is asked for
  const answersHidden = () => { try { return localStorage.getItem(answersKey()) === 'hidden'; } catch { return false; } };
  const waiting = S => S.allQuestions.filter(q => q.status === 'active' && q.review === 'unreviewed').length;
  function sourceOf(S, q) {
    const source = (q.source || [])[0]; const file = source && (S.files || []).find(f => String(f.id) === String(source.fileId));
    return file ? { text: BM.place(source, file), file: file.id, page: Number.isInteger(source.page) ? source.page : '', quote: source.quote || source.section || '' } : null;
  }
  const deck = (S, list, extra = {}) => `<ul class="qz-qlist qp-list">${list.map(q => QC.card(q, { source: sourceOf(S, q), confirm: S.confirmDelete === q.id, ...extra })).join('')}</ul>`;
  function bankView(S) {
    const f = S.bankFilter || {}; const list = QC.pick(S.allQuestions, f); const n = waiting(S); const hidden = answersHidden(); const groups = QC.groups(list, S.topics);
    const select = (name, label, rows) => `<select class="field" name="${name}" aria-label="${label}">${rows.map(([v, l]) => `<option value="${esc(v)}"${String(f[name] || '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const more = `<details class="qp-more"><summary>More ways to add</summary><div class="qp-ways">
      <section><h2>From your files, without AI</h2><p>Drafts from the sections and key points of your files. You choose which ones to keep.</p><div class="qz-row">${quiet('templates', 'See the drafts')}</div></section>
      <section role="group" aria-label="Write questions with AI"><h2>With AI, for one topic</h2><p>${S.ai.available ? 'Each draft quotes your file and waits for your review.' : esc(S.ai.reason)}</p><div class="qz-row"><select class="field" data-qz-ai-topic aria-label="Topic">${S.topics.map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select><input class="field" data-qz-ai-count type="number" min="1" max="25" value="25" aria-label="How many"><button class="btn btn-quiet" type="button" data-qz="ai-generate"${S.ai.available ? ' title="Drafts from your file, each quoting it; they wait for your review"' : ` disabled title="${esc(S.ai.reason)}"`}>Write them</button></div></section></div></details>`;
    return `${head({ kicker: esc(S.name || ''), title: 'Question bank', sub: `${BM.plural(list.length, 'question')}${n && f.show !== 'review' ? `, ${n} waiting for your review` : ''}`, actions: `${quiet('add', 'Add question')}${genButton(S)}` })}${genBanner(S)}
      <form class="qp-bar" data-qz-form="bank-filter" novalidate>${select('topicId', 'Topic', [['', 'All topics'], ...S.topics.map(t => [t.id, t.title])])}${select('type', 'Type', [['', 'All types'], ...Object.entries(QC.TYPES)])}${select('show', 'Which ones', [['', 'In use'], ['review', `Waiting for review${n ? ` (${n})` : ''}`], ['retired', 'Retired and rejected']])}
        <button class="btn btn-quiet qp-eye" type="button" data-qz="bank-answers" aria-pressed="${hidden}" title="Hide them to test yourself, then press a card">${hidden ? 'Show answers' : 'Hide answers'}</button></form>${more}
      <div class="qp-deck${hidden ? ' hidden-answers' : ''}" data-qz-deck>${!list.length ? `<p class="qp-empty">${S.allQuestions.length ? 'No questions here. Choose another topic or type.' : 'No questions yet. Write one with Add question, or let your files give the drafts.'}</p>`
        : groups.map(g => `<section>${groups.length > 1 ? `<h2 class="qp-topic">${esc(g.title)}<span>${g.questions.length}</span></h2>` : ''}${deck(S, g.questions)}</section>`).join('')}</div>`;
  }

  function templatesView(S) {
    const T = S.templates || { drafts: [], analysed: 0, files: 0 };
    const empty = !T.files ? 'These topics have no file yet. Upload a file as a topic and its analysis will give drafts here.' : !T.analysed ? 'Your files are still being analysed. Try again in a moment.' : 'No more drafts: everything useful is already in your bank.';
    return `${head({ kicker: 'Question bank', title: 'Drafts from your files', sub: 'Made from the sections and key points, without AI. Only what you add is kept.', actions: `${quiet('bank', 'Back', T.drafts.length ? '' : 'data-qz-focus')}${T.drafts.length ? big('tpl-all', `Add all ${T.drafts.length}`) : ''}` })}
      ${T.drafts.length ? `<div class="qp-deck">${deck(S, T.drafts, { draft: true })}</div>` : `<p class="qp-empty">${empty}</p>`}`;
  }

  function addView(S) {
    const f = S.form; const type = f.type;
    const topicOptions = S.topics.map(t => `<option value="${esc(t.id)}"${String(f.topicId) === String(t.id) ? ' selected' : ''}>${esc(t.title)}</option>`).join('');
    const typeOptions = ['choice', 'truefalse', 'matching', 'explain', 'essay'].map(k => `<option value="${k}"${type === k ? ' selected' : ''}>${TYPES[k]}</option>`).join('');
    const text = (name, label, value, max = 500) => `<label class="ln-field"><span>${label}</span><input class="field" name="${name}" maxlength="${max}" value="${esc(value || '')}"></label>`;
    let fields = '';
    if (type === 'choice') {
      fields = [0, 1, 2, 3].map(i => `<label class="ln-field qz-opt"><span>Option ${i + 1}</span><span class="qz-opt-row"><input class="field" name="opt${i}" maxlength="500" value="${esc((f.opts || [])[i] || '')}"><label class="qz-correct"><input type="radio" name="correct" value="${i}"${Number(f.correct || 0) === i ? ' checked' : ''}> Correct</label></span></label>`).join('');
    } else if (type === 'truefalse') {
      fields = `${text('statement', 'Statement', f.statement, 2000)}<fieldset class="qz-fs"><legend>The statement is</legend><label><input type="radio" name="tf" value="true"${f.tf !== 'false' ? ' checked' : ''}> True</label> <label><input type="radio" name="tf" value="false"${f.tf === 'false' ? ' checked' : ''}> False</label></fieldset>`;
    } else if (type === 'matching') {
      fields = `<p class="ln-soon">Write 2 to 4 pairs. The right side is shuffled when you take the quiz. An extra right item that matches nothing is allowed.</p>`
        + [0, 1, 2, 3].map(i => `<span class="qz-opt-row"><input class="field" name="left${i}" maxlength="500" placeholder="Left ${i + 1}" aria-label="Left item ${i + 1}" value="${esc((f.left || [])[i] || '')}"><input class="field" name="right${i}" maxlength="500" placeholder="Matches ${i + 1}" aria-label="Right item ${i + 1}" value="${esc((f.right || [])[i] || '')}"></span>`).join('')
        + text('extra', 'Extra right item (optional)', f.extra);
    } else {
      fields = [0, 1].map(i => text(`crit${i}`, `What a good answer covers (${i + 1})`, (f.crit || [])[i])).join('')
        + (type === 'essay' ? `<span class="qz-opt-row"><label class="ln-field"><span>Minimum words</span><input class="field" name="minWords" type="number" min="0" max="5000" value="${esc(f.minWords == null ? 0 : f.minWords)}"></label><label class="ln-field"><span>Maximum words</span><input class="field" name="maxWords" type="number" min="1" max="5000" value="${esc(f.maxWords == null ? 500 : f.maxWords)}"></label></span>` : '');
    }
    const dims = DIMENSIONS.map(d => `<option value="${d}"${(f.dimension || (type === 'explain' ? 'recall' : type === 'essay' ? 'understanding' : 'recognition')) === d ? ' selected' : ''}>${d[0].toUpperCase()}${d.slice(1)}</option>`).join('');
    return `${head({ kicker: 'Question bank', title: S.editId ? 'Edit question' : 'Add question', sub: S.editId ? 'Past tests keep the version they used.' : '' })}<form class="qz-form" data-qz-form="add" novalidate>
      <label class="ln-field"><span>Type</span><select class="field" name="type" data-qz-type>${typeOptions}</select></label>
      <label class="ln-field"><span>Topic</span><select class="field" name="topicId">${topicOptions}</select></label>
      <label class="ln-field"><span>Question</span><textarea class="field field-area" name="prompt" rows="2" maxlength="2000" data-qz-focus>${esc(f.prompt || '')}</textarea></label>
      ${fields}
      <span class="qz-opt-row"><label class="ln-field"><span>Skill tested</span><select class="field" name="dimension">${dims}</select></label>
        <label class="ln-field"><span>Difficulty</span><select class="field" name="difficulty">${[1, 2, 3].map(d => `<option value="${d}"${Number(f.difficulty || 2) === d ? ' selected' : ''}>${['', 'Easy', 'Medium', 'Hard'][d]}</option>`).join('')}</select></label></span>
      <label class="ln-field"><span>Explanation (shown after you answer)</span><textarea class="field field-area" name="explanation" rows="2" maxlength="2000">${esc(f.explanation || '')}</textarea></label>
      <div class="qz-row"><button class="btn btn-sm" type="submit"${S.busy ? ' disabled' : ''}>${S.editId ? 'Save changes' : 'Save question'}</button>${ghost('bank', S.editId ? 'Cancel' : 'Done')}</div>
    </form>`;
  }

  // ───────── answering
  const hasAnswer = a => a && (a.dontKnow || (a.response && ((a.response.choice || []).length || (a.response.pairs || []).length || typeof a.response.value === 'boolean' || (a.response.text || '').trim())));
  /* One answer row: a letter badge, the answer, and after checking the words that say what it was. */
  function control(item, answer, locked, fb) {
    const q = item.question; const p = q.payload || {}; const r = (answer && answer.response) || {}; const dis = locked ? ' disabled' : '';
    const graded = Boolean(fb && fb.status === 'graded');
    const row = ({ kind, name, value, badge, text, picked, right }) => {
      const state = graded ? (right ? ' right' : picked ? ' wrong' : ' rest') : '';
      const word = !graded ? '' : right ? 'Correct answer' : picked ? 'Your answer' : '';
      return `<label class="qz-choice${state}${picked ? ' picked' : ''}"><input type="${kind}" name="${name}" value="${esc(value)}"${picked ? ' checked' : ''}${dis}><kbd>${badge}</kbd><span class="qz-choice-text">${esc(text)}</span>${word ? `<em class="qz-mark">${word}</em>` : ''}</label>`;
    };
    if (q.type === 'choice') {
      const picked = new Set(r.choice || []); const correct = new Set((fb && fb.key && fb.key.correct) || []);
      return `<div role="${p.multiple ? 'group' : 'radiogroup'}" aria-label="Answers" class="qz-choices">${(p.options || []).map((o, i) => row({ kind: p.multiple ? 'checkbox' : 'radio', name: 'choice', value: o.id, badge: 'ABCDEFGH'[i], text: o.text, picked: picked.has(o.id), right: correct.has(o.id) })).join('')}</div>`;
    }
    if (q.type === 'truefalse') return `<div role="radiogroup" aria-label="True or false" class="qz-choices">${['true', 'false'].map(v => row({ kind: 'radio', name: 'tf', value: v, badge: v === 'true' ? 'T' : 'F', text: v === 'true' ? 'True' : 'False', picked: typeof r.value === 'boolean' && r.value === (v === 'true'), right: Boolean(fb && fb.key && fb.key.correct === (v === 'true')) })).join('')}</div>`;
    if (q.type === 'matching') return matchView(p, r, graded ? fb : null, locked);
    if (q.type === 'essay' || q.type === 'explain') {
      const max = p.maxWords; const min = q.type === 'essay' ? p.minWords : 0;
      return `<textarea class="field field-area" name="text" rows="${q.type === 'essay' ? 10 : 5}" maxlength="20000" aria-label="Your answer" placeholder="Write it in your own words"${dis}>${esc(r.text || '')}</textarea><p class="qz-count ln-soon" data-qz-count>${words(r.text)} words${max ? `, aim for ${min ? `${min} to ` : 'up to '}${max}` : ''}</p>`;
    }
    return `<p class="ln-soon">This question type (${esc(TYPES[q.type] || q.type)}) is not supported here. Skip it.</p>`;
  }
  /* Matching: click a word on the left, then its meaning on the right. The answer itself lives in hidden selects, so reading, saving
     and checking it work as for every other question. A pair carries the same number on both sides. */
  function matchView(p, r, fb, locked) {
    const given = new Map(r.pairs || []); const truth = new Map((fb && fb.key && fb.key.pairs) || []);
    const text = id => ((p.right || []).find(x => x.id === id) || {}).text || '';
    const left = p.left || []; const numberOf = new Map(left.map((l, i) => [l.id, i + 1]));
    const taken = new Map([...given].map(([l, x]) => [x, numberOf.get(l)]));
    const selects = left.map(l => `<select name="match:${esc(l.id)}" tabindex="-1" aria-hidden="true"${locked ? ' disabled' : ''}><option value=""></option>${(p.right || []).map(o => `<option value="${esc(o.id)}"${given.get(l.id) === o.id ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`).join('');
    const words = left.map((l, i) => {
      const ok = fb && given.get(l.id) === truth.get(l.id); const state = fb ? (ok ? ' right' : ' wrong') : given.has(l.id) ? ' set' : '';
      const note = fb ? (ok ? 'Correct' : `Answer: ${text(truth.get(l.id))}`) : '';
      return `<button class="qz-match${state}" type="button" data-qz-left="${esc(l.id)}" aria-pressed="false"${locked ? ' disabled' : ''}><kbd>${i + 1}</kbd><span class="qz-choice-text">${esc(l.text)}</span>${note ? `<em class="qz-mark">${esc(note)}</em>` : ''}</button>`;
    }).join('');
    const meanings = (p.right || []).map(o => `<button class="qz-match${taken.has(o.id) ? ' set' : ''}" type="button" data-qz-right="${esc(o.id)}"${locked ? ' disabled' : ''}><kbd>${taken.get(o.id) || ''}</kbd><span class="qz-choice-text">${esc(o.text)}</span></button>`).join('');
    return `<div class="qz-pairs" role="group" aria-label="Match each word with its meaning"><div class="qz-pair-col">${words}</div><div class="qz-pair-col">${meanings}</div><span hidden>${selects}</span></div>`;
  }
  /* A click on a word picks it up; a click on a meaning puts them together. A meaning already used moves to the new word. */
  function pickPair(form, button) {
    const box = button.closest('.qz-pairs'); const lefts = [...box.querySelectorAll('[data-qz-left]')];
    if (button.dataset.qzLeft) {
      const on = button.getAttribute('aria-pressed') !== 'true';
      lefts.forEach(b => b.setAttribute('aria-pressed', String(b === button && on))); return false;
    }
    const selects = [...form.querySelectorAll('select[name^="match:"]')]; const of = b => selects.find(x => x.name === `match:${b.dataset.qzLeft}`);
    const held = lefts.find(b => b.getAttribute('aria-pressed') === 'true') || lefts.find(b => !of(b).value); if (!held) return false;
    for (const x of selects) if (x.value === button.dataset.qzRight) x.value = '';
    of(held).value = button.dataset.qzRight;
    lefts.forEach(b => b.setAttribute('aria-pressed', 'false'));
    showPairs(form); const rest = lefts.find(b => !of(b).value); if (rest) { rest.setAttribute('aria-pressed', 'true'); rest.focus({ preventScroll: true }); }
    return true;
  }
  /* The numbers on both sides follow the selects. */
  function showPairs(form) {
    const numbers = new Map();
    form.querySelectorAll('[data-qz-left]').forEach((b, i) => { const v = form.elements[`match:${b.dataset.qzLeft}`].value; b.classList.toggle('set', Boolean(v)); if (v) numbers.set(v, i + 1); });
    form.querySelectorAll('[data-qz-right]').forEach(b => { const n = numbers.get(b.dataset.qzRight); b.classList.toggle('set', Boolean(n)); b.querySelector('kbd').textContent = n || ''; });
  }

  /* What the sheet under a checked answer says: the verdict, why, and where it is in the student's file. */
  /* A right second try scores half of the points; it is still right. */
  const isRight = f => f.status === 'graded' && f.score >= f.max * (f.attempt === 2 ? 0.5 : 1);
  function verdictOf(f) {
    if (f.status === 'pending') return { tone: 'wait', word: 'Compare with the model answer' };
    if (isRight(f)) return { tone: 'right', word: f.attempt === 2 ? 'Right on the second try' : 'Correct' };
    return { tone: 'wrong', word: f.category === 'not_known' ? 'Now you know' : f.score > 0 ? 'Partly right' : 'Not quite' };
  }
  function feedbackView(S, item, f) {
    const q = item.question; const p = q.payload || {}; const v = verdictOf(f); const name = id => ((p.right || []).find(x => x.id === id) || {}).text || '';
    let key = '';
    if (q.type === 'choice') key = (f.key.correct || []).map(id => (p.options.find(o => o.id === id) || {}).text).join(', ');
    else if (q.type === 'truefalse') key = f.key.correct ? 'True' : 'False';
    else if (q.type === 'matching') key = (f.key.pairs || []).map(([l, r]) => `${(p.left.find(x => x.id === l) || {}).text}: ${name(r)}`).join('; ');
    else key = f.key.modelAnswer || '';
    const covers = (f.key.rubric || []).length ? `<ul class="qz-covers" aria-label="A good answer covers">${f.key.rubric.map(c => `<li>${ICON.check}<span>${esc(c.criterion)}</span></li>`).join('')}</ul>` : '';
    const why = f.explanation ? `<p>${esc(f.explanation)}</p>` : v.tone === 'right' ? '' : `<p>${esc(key)}</p>`;
    return `<div class="qz-feedback ${v.tone}" role="status"><strong class="qz-verdict">${v.word}</strong>${v.tone === 'wait' ? `${key ? `<p>${esc(key)}</p>` : ''}${covers}${f.explanation && f.explanation !== key ? why : ''}` : why}${f.attempt === 2 && v.tone === 'right' ? '<p class="ln-soon">The second try counts half.</p>' : ''}${srcLink(S, (f.source || [])[0])}</div>`;
  }

  /* Quizzes (practice) reveal the result the moment the answer is complete: one pick for single-answer choice and true/false, every
     pair chosen for matching, or "I don't know". Written and multiple-answer questions keep a Check button. Tests and exams
     (pre-test, final) do not reveal anything until everything is answered and submitted. */
  const instantType = item => { const q = item.question; return (q.type === 'choice' && !(q.payload && q.payload.multiple)) || q.type === 'truefalse' || q.type === 'matching'; };
  const completeNow = (item, response) => {
    if (response.dontKnow) return true;
    const q = item.question;
    if (q.type === 'choice') return !(q.payload && q.payload.multiple) && (response.choice || []).length === 1;
    if (q.type === 'truefalse') return typeof response.value === 'boolean';
    if (q.type === 'matching') return (response.pairs || []).length === ((q.payload && q.payload.left) || []).length;
    return false;
  };
  const markFx = (S, item) => { const c = S.quiz.checked[item.id]; if (c && c.status === 'graded') S.quiz.fx = { id: item.id, kind: isRight(c) ? 'right' : 'wrong' }; };
  async function autoCheck(S) {
    const Q = S.quiz; if (!Q || Q.checking) return; Q.checking = true;
    try {
      if (!(await saveNow(S))) { paint(S); return; }
      const item = Q.assessment.items[Q.index];
      Q.checked[item.id] = await D().assessmentCheck({ assessmentId: Q.assessment.id, itemId: item.id }); markFx(S, item); paint(S);
      say(Q.checked[item.id].status === 'graded' ? (isRight(Q.checked[item.id]) ? 'Correct.' : 'Not quite.') : 'Compare with the model answer.');
    } catch (error) { fail(S, error); } finally { Q.checking = false; }
  }
  function quizView(S) {
    const Q = S.quiz; const items = Q.assessment.items; const item = items[Q.index]; const answer = Q.answers[item.id]; const q = item.question;
    const answered = items.filter(i => hasAnswer(Q.answers[i.id])).length;
    const last = Q.index === items.length - 1; const kind = Q.assessment.kind;
    const practice = kind === 'practice'; const checked = Q.checked[item.id];
    const topic = (S.topics.find(t => String(t.id) === String(item.topicId)) || {}).title || '';
    const result = it => { const c = Q.checked[it.id]; return !c ? null : c.status !== 'graded' ? 'pending' : isRight(c) ? 'right' : 'wrong'; };
    const rights = items.filter(it => result(it) === 'right').length; const wrongs = items.filter(it => result(it) === 'wrong').length;
    let streak = 0; if (practice) for (let i = Q.index; i >= 0 && result(items[i]) === 'right'; i--) streak++;
    const fx = Q.fx && Q.fx.id === item.id ? Q.fx.kind : ''; // 'right' | 'wrong' just now: play the motion once
    // "How sure are you?" removed from the play screen (owner, 2026-11-26); confidence stays optional in the data.
    const segs = items.map((it, i) => {
      const r = practice ? result(it) : null; const done = hasAnswer(Q.answers[it.id]);
      const state = r || (done ? 'done' : 'todo');
      const say = { right: 'correct', wrong: 'missed', pending: 'to compare', done: 'answered', todo: 'not answered' }[state];
      return `<button class="qz-seg ${state}${i === Q.index ? ' current' : ''}${Q.flags.has(it.id) ? ' flagged' : ''}${fx && i === Q.index ? ` fx-${fx}` : ''}" type="button" data-qz="jump" data-i="${i}" aria-label="Question ${i + 1}, ${say}${Q.flags.has(it.id) ? ', flagged' : ''}"${i === Q.index ? ' aria-current="step"' : ''}><span class="qz-seg-line" aria-hidden="true"></span></button>`;
    }).join('');
    const tally = practice
      ? `<span class="qz-pill ok${fx === 'right' ? ' bump' : ''}">${ICON.check}${rights} correct</span><span class="qz-pill no${fx === 'wrong' ? ' bump' : ''}">${ICON.cross}${wrongs} missed</span>`
      : `<span class="qz-pill">${answered} answered</span>`;
    const timer = Q.left != null ? `<span class="qz-timer" data-qz-timer role="timer" aria-label="Time left">${clock(Q.left)}</span>` : '';
    const enter = Q.shownIndex == null || Q.shownIndex === Q.index ? '' : Q.shownIndex < Q.index ? ' enter-next' : ' enter-prev';
    Q.shownIndex = Q.index;
    const verdict = checked && checked.status === 'graded' ? (isRight(checked) ? 'right' : 'wrong') : '';
    const onward = last ? big('submit', practice ? 'See results' : 'Submit') : big('next', `Next question${ICON.next}`);
    const primary = practice && !checked ? (instantType(item) ? '' : big('check', 'Check')) : onward;
    const prev = Q.index ? btn('prev', 'Back', '', 'btn btn-quiet') : '';
    const keys = checked ? '' : q.type === 'truefalse' ? 'Press T or F, or click an answer.' : q.type === 'choice' ? `Press A to ${'ABCDEFGH'[Math.max(0, ((q.payload && q.payload.options) || []).length - 1)]}, or click an answer.` : q.type === 'matching' ? 'Click a word, then its meaning.' : 'Ctrl+Enter when you are done.';
    const unsure = `<label class="btn btn-quiet qz-dk${answer && answer.dontKnow ? ' on' : ''}"><input type="checkbox" name="dontKnow" form="qz-answer"${answer && answer.dontKnow ? ' checked' : ''}>I don’t know</label>`;
    const foot = Q.confirm
      ? `<div class="qz-foot ask" role="alert"><div class="qz-foot-in"><p><strong>${BM.plural(items.length - answered, 'question')} without an answer.</strong></p><div class="qz-row">${btn('back-quiz', 'Go back', '', 'btn btn-quiet')}${big('submit-now', 'Submit anyway')}</div></div></div>`
      : checked
        ? `<div class="qz-foot ${verdictOf(checked).tone}${fx ? ' rise' : ''}"><div class="qz-foot-in">${feedbackView(S, item, checked)}<div class="qz-row">${prev}${checked.retryable ? btn('retry', 'Try again for half', `data-item="${esc(item.id)}"`, 'btn btn-quiet') : ''}${primary}</div></div></div>`
        : `<div class="qz-foot"><div class="qz-foot-in"><p class="qz-keys">${keys}</p><div class="qz-row">${prev}${unsure}${primary}</div></div></div>`;
    const title = Q.assessment.title || KIND_LABEL[kind] || kind;
    return `<div class="qz-play${fx ? ` fx-${fx}` : ''}" data-qz-play>
      <div class="focus-bar"><button class="back-btn" type="button" data-qz="leave" title="${kind === 'final' ? 'Leave. The exam clock keeps running.' : 'Leave. Your answers are saved.'}">${ICON.back}<span>Leave</span></button><strong class="qz-head">${esc(title)}${Q.assessment.config && Q.assessment.config.test ? ' (test)' : ''}</strong>
        <span class="focus-end">${timer}<button class="flag-btn${Q.flags.has(item.id) ? ' on' : ''}" type="button" data-qz="flag" aria-pressed="${Q.flags.has(item.id)}" title="Flag it to come back to it (F)">${Q.flags.has(item.id) ? 'Flagged' : 'Flag for later'}</button><span class="qz-save" aria-live="polite">${esc(Q.saveText || (answered ? 'Saved' : ''))}</span></span></div>
      <div class="qz-stage"><div class="qz-col">
        <div class="qz-segs" role="group" aria-label="Questions">${segs}</div>
        <div class="qz-count-row"><span>Question ${Q.index + 1} of ${items.length}</span><span class="qz-tally">${streak >= 2 ? `<span class="qz-streak${fx === 'right' ? ' pop' : ''}" role="status">${streak} in a row</span>` : ''}${tally}</span></div>
        <form id="qz-answer" class="qz-card${enter}${verdict ? ` is-${verdict}` : ''}${fx ? ` fx-${fx}` : ''}" data-qz-form="answer" novalidate tabindex="-1">
          <p class="qz-meta">${esc(TYPES[q.type] || '')}${topic ? `, ${esc(topic)}` : ''}</p>
          ${q.type === 'truefalse' && q.payload && q.payload.statement && QC.asks(q) === q.prompt ? `<p class="qz-ask">${esc(q.prompt)}</p>` : ''}
          <h1 id="qz-cycle-title" class="qz-prompt" tabindex="-1" data-qz-focus>${esc(q.type === 'truefalse' && q.payload && q.payload.statement ? q.payload.statement : q.prompt)}</h1>
          ${control(item, answer, Boolean(checked), checked)}
        </form></div></div>
      ${foot}
    </div>`;
  }
  /* Motion after a check (owner: "addicting and satisfying" when right, "intense" when wrong). Runs once per check; reduced motion
     keeps only the colours. Right: the row pops, a check draws itself, a burst of sparks, the segment fills, the counter bumps.
     Wrong: the row and card shake, a red flash pulses over the screen, the counter bumps; the right answer is then outlined. */
  const calm = () => window.PerflwMotion.reduced(); // the setting in Perflw wins over the system's
  function runFx(S) {
    const Q = S.quiz; if (S.mode !== 'quiz' || !Q || !Q.fx) return;
    const fx = Q.fx; Q.fx = null; // once
    const host = hostOf(S); if (!host || calm()) return;
    if (fx.kind === 'right') {
      const row = host.querySelector('.qz-choice.right.picked, .qz-choice.right') || host.querySelector('.qz-card');
      burst(row, 22); const seg = host.querySelector('.qz-seg.current'); if (seg) burst(seg, 8, true);
    }
  }
  function burst(el, n, small) {
    if (!el) return;
    const box = document.createElement('span'); box.className = `qz-burst${small ? ' small' : ''}`; box.setAttribute('aria-hidden', 'true');
    const colors = ['var(--right)', 'var(--now)', 'var(--text)', 'var(--dim)'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'); const a = (Math.PI * 2 * i) / n + Math.random() * 0.6; const d = (small ? 18 : 46) + Math.random() * (small ? 14 : 46);
      p.style.setProperty('--x', `${Math.cos(a) * d}px`); p.style.setProperty('--y', `${Math.sin(a) * d}px`); p.style.setProperty('--c', colors[i % colors.length]);
      p.style.setProperty('--s', `${(small ? 3 : 4) + Math.random() * (small ? 2 : 4)}px`); p.style.animationDelay = `${Math.random() * 60}ms`;
      box.appendChild(p);
    }
    el.appendChild(box); setTimeout(() => box.remove(), 1000);
  }

  function gradeView(S) {
    const rows = S.grade.items.map((item, n) => {
      const q = item.snapshot;
      const checks = (q.payload.rubric || []).map(c => `<label class="qz-crit"><input type="checkbox" name="${esc(item.id)}:${esc(c.id)}"><span class="qz-tick" aria-hidden="true">${ICON.check}</span><span>${esc(c.criterion)}</span></label>`).join('');
      return `<fieldset class="qz-grade-card"><legend class="sr-only">${esc(q.prompt)}</legend><p class="qz-meta">Written answer ${n + 1} of ${S.grade.items.length}</p><h2 class="qz-grade-q">${esc(q.prompt)}</h2>
        <div class="qz-grade-cols"><div><p class="qz-ov-h">Your answer</p><p class="qz-yours">${esc((item.answer && item.answer.response && item.answer.response.text) || '—')}</p></div>${q.payload.modelAnswer ? `<div><p class="qz-ov-h">Model answer</p><p class="qz-model">${esc(q.payload.modelAnswer)}</p></div>` : ''}</div>
        <p class="qz-ov-h">Tick what your answer covered</p><div class="qz-choices">${checks}</div></fieldset>`;
    }).join('');
    return `<form class="qz-form qz-sheet wide" data-qz-form="grade" novalidate>${head({ kicker: esc(S.grade.assessment.title || KIND_LABEL[S.grade.assessment.kind] || ''), title: 'Mark your written answers', sub: 'Tick what your answer covered. This is how the app learns where you are.' })}${rows}
      <div class="qz-sheet-foot">${ghost('ai-grade', 'Grade with AI', S.ai.available ? 'title="The AI rates each point; you can accept or adjust it"' : `disabled title="${esc(S.ai.reason)}"`)}<button class="btn qz-go" type="submit" data-qz-focus>Save my grades</button></div></form>`;
  }

  function answerText(q, response) {
    const r = response || {}; const p = q.payload || {};
    if (q.type === 'choice') return (r.choice || []).map(id => (p.options.find(o => o.id === id) || {}).text).filter(Boolean).join(', ') || '—';
    if (q.type === 'truefalse') return typeof r.value === 'boolean' ? (r.value ? 'True' : 'False') : '—';
    if (q.type === 'matching') return (r.pairs || []).map(([l, rt]) => `${(p.left.find(x => x.id === l) || {}).text} → ${(p.right.find(x => x.id === rt) || {}).text}`).join('; ') || '—';
    return (r.text || '').trim() || '—';
  }
  function correctText(q) {
    const p = q.payload || {};
    if (q.type === 'choice') return (p.correct || []).map(id => (p.options.find(o => o.id === id) || {}).text).join(', ');
    if (q.type === 'truefalse') return p.correct ? 'True' : 'False';
    if (q.type === 'matching') return (p.pairs || []).map(([l, rt]) => `${(p.left.find(x => x.id === l) || {}).text} → ${(p.right.find(x => x.id === rt) || {}).text}`).join('; ');
    return p.modelAnswer || (p.rubric || []).map(c => c.criterion).join('; ');
  }
  /* The final's own numbers: points, pass mark, time. */
  function examLine(R) {
    const e = R.assessment.exam; const t = R.assessment.totals; if (!e) return '';
    return `${fmt(t.score)} of ${fmt(t.max)} points.${e.passMarkPercent != null ? ` The pass mark ${e.passed == null ? 'is' : 'was'} ${e.passMarkPercent}%.` : ''}${e.timeUsedSeconds != null ? ` You used ${clock(e.timeUsedSeconds)}${e.timeLimitSeconds ? ` of ${clock(e.timeLimitSeconds)}` : ''}.` : ''}${e.provisional ? ' Provisional: some written answers are not graded yet.' : ''}`;
  }
  function attemptsTable(R) {
    if (!R.attempts || !R.attempts.length) return '';
    const rows = R.attempts.map(a => `<tr><th scope="row">${a.attempt}${a.result.test ? ' (test)' : ''}</th><td>${a.result.percent}%</td><td>${a.result.passMarkPercent == null ? '—' : `${a.result.passMarkPercent}%`}</td><td>${a.result.passed === null ? '—' : a.result.passed ? 'Passed' : 'Not passed'}</td><td>${a.result.timeUsedSeconds == null ? '—' : clock(a.result.timeUsedSeconds)}</td><td>${a.topics.map(t => `${esc(t.title || t.topicId)} ${t.percent == null ? '—' : `${t.percent}%`}`).join(', ')}</td></tr>`).join('');
    return `<table class="qz-table" tabindex="0"><caption>Every final attempt, side by side</caption><thead><tr><th scope="col">Attempt</th><th scope="col">Score</th><th scope="col">Pass mark</th><th scope="col">Result</th><th scope="col">Time</th><th scope="col">By topic</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  /* The kinds of mistakes, in words and counts. (Which topics are weak is in "By topic" beside it.) */
  function analysisBlock(R) {
    const A = R.analysis; const kinds = A ? Object.entries(A.byCategory) : [];
    if (!kinds.some(([k]) => k !== 'incorrect')) return ''; // "Incorrect" alone repeats the list of questions
    return `<section class="qz-analysis" aria-labelledby="rs-h3"><h2 id="rs-h3">Your mistakes</h2><ul class="qz-cats" aria-label="Mistake categories">${kinds.map(([k, n]) => `<li><span>${esc(A.labels[k] || k)}</span><b>${n}</b></li>`).join('')}</ul></section>`;
  }
  function retakeBlock(R) {
    const g = R.retake; if (!g || !g.failed) return '';
    const rows = g.topics.map(x => `<li><strong>${esc(x.title || x.topicId)}</strong>, ${x.percent}%: ${x.missingSections.length ? `open ${BM.plural(x.missingSections.length, 'section')} (${esc(x.missingSections.join(', '))})` : 'all sections opened'}${x.missingNotes.length ? `, read ${BM.plural(x.missingNotes.length, 'targeted note')}` : ''}</li>`).join('');
    return `<section class="qz-retake" role="status"><h2>${g.ready ? 'Ready to retake' : 'Before you retake'}</h2><p>${g.ready ? 'You reviewed everything below the pass mark.' : `Start a Review session, open each section in the study page and read each targeted note. The pass mark was ${g.passMarkPercent}%.`}</p><ul>${rows}</ul>${g.ready ? '' : `<div class="qz-row">${quiet('review', 'Start a Review session')}</div>`}</section>`;
  }
  function aiGradeBlock(i, a) {
    const f = a.feedback || {}; const reasons = f.reasons || {};
    const crit = (a.criteria || []).map(c => `<li>${esc((i.snapshot.payload.rubric || []).find(r => r.id === c.id)?.criterion || c.id)}: <strong>${esc(c.verdict)}</strong>${reasons[c.id] ? `. ${esc(reasons[c.id])}` : ''}</li>`).join('');
    return `<div class="qz-feedback"><p><span class="qz-chip">AI grade, provisional</span> confidence ${esc(f.confidence || 'low')}${f.provenance ? `, ${esc(f.provenance.model)}` : ''}</p><ul class="qz-cats">${crit}</ul>
      <p class="qz-row">${btn('accept-grade', 'Accept', `data-item="${esc(i.id)}"`)}${ghost('adjust-grade', 'Adjust', `data-item="${esc(i.id)}"`)}</p></div>`;
  }
  /* Results: what was right, the missed questions opened with their answers, and what it changed. */
  function resultsView(S) {
    const R = S.results; const items = R.assessment.items; const t = R.assessment.totals; const kind = R.assessment.kind; const e = R.assessment.exam;
    const secondTry = i => Boolean(i.answer && i.answer.attempt === 2 && i.answer.score != null && i.answer.score >= i.maxScore * 0.5); // right, for half of the points
    const right = items.filter(i => i.answer && i.answer.score != null && (i.answer.score >= i.maxScore || secondTry(i))).length;
    const pct = t.max ? Math.round((t.score / t.max) * 100) : 0;
    const state = i => { const a = i.answer || {}; return a.gradeStatus === 'pending' ? 'pending' : a.score >= i.maxScore ? 'ok' : a.dontKnow ? 'dk' : a.score > 0 ? 'part' : 'no'; };
    const missed = R.analysis ? R.analysis.items.filter(i => i.category && i.category !== 'guess' && i.questionId) : [];
    // Topics of this test, weakest first; one of them shows its skills.
    const share = new Map(); for (const i of items) { const x = share.get(String(i.topicId)) || { score: 0, max: 0, n: 0 }; x.score += (i.answer && i.answer.score) || 0; x.max += i.maxScore; x.n += 1; share.set(String(i.topicId), x); }
    const topics = ((R.report && R.report.topics) || []).filter(x => share.has(String(x.topicId))).map(x => ({ ...x, ...share.get(String(x.topicId)) })).sort((a, b) => a.score / a.max - b.score / b.max);
    const chosen = topics.find(x => String(x.topicId) === String(S.resultTopic)) || topics[0];
    const byTopic = topics.length > 1 ? `<ul class="rs-topics" aria-label="By topic">${topics.map(x => { const on = x === chosen; const p = x.max ? Math.round((x.score / x.max) * 100) : 0; return `<li><button class="rs-topic${on ? ' on' : ''}" type="button" data-qz="result-topic" data-id="${esc(x.topicId)}" aria-pressed="${on}"><span class="rs-topic-name">${esc(x.title)}</span><span class="rs-topic-n">${fmt(x.score)} of ${fmt(x.max)}</span><span class="qz-ov-bar" aria-hidden="true"><i data-pct="${p}" data-bar="qz-result:${esc(R.assessment.id)}:${esc(x.topicId)}"></i></span><span class="rs-topic-level">${esc(LEVELS[x.post.level])}</span></button></li>`; }).join('')}</ul>` : '';
    const review = items.map(i => {
      const a = i.answer || {}; const st = state(i); const q = i.snapshot; const open = st !== 'ok';
      const word = { pending: 'Waiting for a grade', dk: 'You did not know this one', ok: 'Correct', part: secondTry(i) ? 'Right on the second try' : 'Partly correct', no: 'Missed' }[st];
      const title = q.type === 'truefalse' && q.payload && q.payload.statement ? q.payload.statement : q.prompt;
      return `<li class="qz-rev ${st}"><details${open ? ' open' : ''}><summary><span class="qz-rev-mark" role="img" aria-label="${word}">${{ pending: ICON.wait, dk: ICON.cross, ok: ICON.check, part: ICON.part, no: ICON.cross }[st]}</span><span class="qz-rev-q">${esc(title)}</span><span class="qz-rev-skill">${esc(BM.SKILLS[i.dimension] || '')}</span></summary>
        <div class="qz-rev-body">${a.gradeStatus === 'provisional' ? aiGradeBlock(i, a) : ''}<p class="qa"><span>${st === 'dk' ? 'You did not know' : `You answered <b>${esc(answerText(q, a.response))}</b>`}</span><span>${['explain', 'essay'].includes(q.type) ? 'Model answer' : 'Correct'} <b>${esc(correctText(q))}</b></span></p>${st === 'part' ? `<p class="ln-soon">${fmt(a.score)} of ${fmt(i.maxScore)} points${a.attempt === 2 ? ', second try' : ''}</p>` : ''}${q.explanation ? `<p class="why">${esc(q.explanation)}</p>` : ''}${srcLink(S, (q.source || [])[0])}</div></details></li>`;
    }).join('');
    // Buttons: go over the misses, then the one next step of the cycle.
    const failed = kind === 'final' && e && e.passed === false;
    const nx = R.report ? BM.next(R.report.topics.filter(x => topics.length !== 1 || String(x.topicId) !== String(topics[0].topicId))) : null;
    const nextOne = nx && nx.topic && S.questions.some(q => String(q.topicId) === String(nx.topic.topicId)) ? nx.topic : null;
    const again = missed.length ? quiet('practice-these', missed.length === 1 ? 'Try the missed one' : `Practice the ${missed.length} you missed`, 'title="A practice set of exactly the questions you missed"') : '';
    const main = failed ? big('retake', 'Retake the final', `data-id="${esc(R.assessment.id)}"${R.retake && !R.retake.ready ? ' disabled title="Review the topics below first"' : ''}`)
      : kind === 'diagnostic' && missed.length && R.assessment.journeyId ? big('notes-make', 'Make my notes', 'title="One note per weak topic, written from your own mistakes"')
        : kind === 'practice' && nextOne ? big('practice-topic', `Next: ${esc(nextOne.title)}`, `data-id="${esc(nextOne.topicId)}" data-skill="${nx.skill || ''}"`)
          : big('home', 'See your benchmarks');
    const title = e ? `${e.passed == null ? 'Done' : e.passed ? 'Passed' : 'Not passed'}, ${e.percent}%` : right === items.length ? 'Everything correct' : `${right} of ${items.length} correct`;
    const moved = R.moved ? `${R.moved} ` : ''; const sub = e ? `${examLine(R)}${moved ? ` ${moved}` : ''}` : moved || (Number.isInteger(t.score) && t.score === right ? '' : `${fmt(t.score)} of ${fmt(t.max)} points, ${pct}%.`);
    return `<div class="qz-results">${head({ kicker: `${esc(S.name || '')}, ${esc((KIND_LABEL[kind] || 'test').toLowerCase())}${e && e.test ? ' (test)' : ''} on ${longDay(R.assessment.submittedAt)}`, title: esc(title), sub: esc(sub.trim()), actions: `${again}${main}`, focus: true })}
      <div class="rs-grid">
        <section aria-labelledby="rs-h1"><h2 id="rs-h1">Questions</h2><ol class="qz-reviews">${review}</ol></section>
        <aside class="rs-side">${byTopic ? `<section aria-labelledby="rs-h0"><h2 id="rs-h0">By topic</h2>${byTopic}</section>` : ''}${chosen ? `<section aria-labelledby="rs-h2"><div class="bm-h"><h2 id="rs-h2">${esc(chosen.title)} by skill</h2><span>${BM.plural(chosen.post.items, 'answer')}</span></div>${BC.skillMeters(chosen, 'result')}</section>` : ''}
          ${analysisBlock(R)}<button class="rs-all" type="button" data-qz="home">See all benchmarks${ICON.next}</button></aside></div>
      ${retakeBlock(R)}${attemptsTable(R)}</div>`;
  }

  function examSetupView(S) {
    const E = S.exam; const P = E.preview;
    const stat = (k, v) => `<div class="qz-sheet-stat"><span>${k}</span><strong>${v}</strong></div>`;
    const preview = !P ? '<p class="qz-sheet-note" role="status">Checking the questions…</p>'
      : P.ok ? `<div class="qz-sheet-stats" aria-hidden="true">${stat('Questions', `${P.count} <small>of ${P.available}</small>`)}${stat('Time limit', P.timeLimitSeconds == null ? 'None' : minutes(P.timeLimitSeconds))}${stat('Pass mark', `${Math.round(P.passMark * 1000) / 10}%`)}${stat('Difficulty', P.meanDifficulty)}</div>
        <p class="qz-sheet-note sr-only" role="status">${P.count} question${P.count === 1 ? '' : 's'} (${P.available} available), time limit ${P.timeLimitSeconds == null ? 'none' : minutes(P.timeLimitSeconds)}, pass mark ${Math.round(P.passMark * 1000) / 10}%, average difficulty ${P.meanDifficulty}</p>`
        : `<p class="qz-error" role="status">${esc(P.problem)}</p>`;
    const time = [[1, 'Normal'], [1.5, '×1.5'], [2, '×2'], [0, 'No limit']].map(([v, l]) => `<option value="${v}"${Number(E.multiplier) === v ? ' selected' : ''}>${l === '×1.5' || l === '×2' ? `Extra time ${l}` : l === 'No limit' ? 'No time limit' : l}</option>`).join('');
    return `<form class="qz-form qz-sheet" data-qz-form="exam" novalidate>
      ${head({ kicker: `Final exam${E.retakeOf ? ', retake' : ''}${scopeIds(S) ? `, ${esc(scopeLabel(S))}` : ''}`, title: E.retakeOf ? 'Second chance' : 'Show what you know', sub: `${E.retakeOf ? 'Questions from earlier finals are avoided when enough others exist.' : 'Questions you saw in your pre-test are avoided.'} The clock starts when you press Start and cannot be paused.` })}
      <div class="qz-sheet-row"><span class="qz-sheet-label">Questions</span><div class="qz-sheet-ctl"><input class="field qz-num" name="count" type="number" min="1" max="100" value="${esc(E.count)}" aria-label="Questions (${P ? P.min : 50}–${P ? P.max : 100})"><span class="qz-sheet-hint">${P ? P.min : 50}–${P ? P.max : 100}${E.test ? ', any number for a test final' : ''}</span></div></div>
      <div class="qz-sheet-row"><span class="qz-sheet-label">Time</span><div class="qz-sheet-ctl"><select class="field" name="multiplier" aria-label="Time">${time}</select></div></div>
      <div class="qz-sheet-row"><span class="qz-sheet-label">Mode</span><div class="qz-sheet-ctl"><label class="qz-toggle${E.test ? ' on' : ''}"><input type="checkbox" name="test"${E.test ? ' checked' : ''}><span>Test final, a short practice run</span></label></div></div>
      ${preview}
      <div class="qz-sheet-foot">${ghost('home', 'Cancel')}<button class="btn qz-go" type="submit" data-qz-focus${P && P.ok ? '' : ' disabled'}>Start</button></div>
    </form>`;
  }

  function reportView(S) {
    const R = S.report;
    const change = (a, b) => (a === 'not_assessed' || b === 'not_assessed' ? 'Not comparable' : BM.rank(b) > BM.rank(a) ? 'Improved' : BM.rank(b) < BM.rank(a) ? 'Lower' : 'Same');
    const rows = R.topics.map(t => {
      const dims = DIMENSIONS.filter(d => t.improvement[d] && t.improvement[d].delta !== null).map(d => `${d} ${t.improvement[d].delta >= 0 ? '+' : ''}${Math.round(t.improvement[d].delta * 100)} points`).join(', ');
      return `<tr><th scope="row">${esc(t.title || t.topicId)}</th><td>${esc(LEVELS[t.pre.level])} (${t.pre.items})</td><td>${esc(LEVELS[t.post.level])} (${t.post.items})</td><td>${change(t.pre.level, t.post.level)}</td><td>${dims ? esc(dims) : 'Not enough items on both sides'}</td></tr>`;
    }).join('');
    return `${head({ kicker: `${esc(S.name || '')}, cycle ${R.cycle}`, title: 'Pre-test and now', sub: 'A change needs a level on both sides. A skill change needs at least 2 answers in that skill in the pre-test and in the final.', actions: quiet('home', 'Back to Benchmarks'), focus: true })}${R.provisional ? '<p class="ln-soon">Provisional: some counted grades are not final yet.</p>' : ''}
      <table class="qz-table" tabindex="0"><caption>Pre-test vs now, by topic (answers counted in brackets)</caption><thead><tr><th scope="col">Topic</th><th scope="col">Pre-test</th><th scope="col">Now</th><th scope="col">Change</th><th scope="col">By skill</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ───────── answers
  function readResponse(form, item) {
    const q = item.question; const out = {}; const get = n => form.elements[n];
    if (q.type === 'choice') out.choice = [...form.querySelectorAll('input[name="choice"]:checked')].map(i => i.value);
    else if (q.type === 'truefalse') { const c = form.querySelector('input[name="tf"]:checked'); if (c) out.value = c.value === 'true'; }
    else if (q.type === 'matching') out.pairs = [...form.querySelectorAll('select[name^="match:"]')].filter(s => s.value).map(s => [s.name.slice(6), s.value]);
    else out.text = get('text') ? get('text').value : '';
    const conf = form.querySelector('input[name="confidence"]:checked'); if (conf) out.confidence = Number(conf.value);
    if (get('dontKnow') && get('dontKnow').checked) out.dontKnow = true;
    return out;
  }
  async function saveNow(S) {
    const Q = S.quiz; if (!Q || !Q.dirty) return true;
    const item = Q.assessment.items[Q.index]; const response = Q.dirty; Q.dirty = null; clearTimeout(Q.timer);
    Q.saveText = 'Saving…'; setSave(S);
    try {
      await D().assessmentSaveAnswer({ itemId: item.id, response });
      Q.answers[item.id] = { response, confidence: response.confidence, dontKnow: Boolean(response.dontKnow) };
      Q.saveText = 'Saved'; setSave(S); return true;
    } catch (error) {
      if (/Time is up/.test(error.message)) { await finishExam(S); return false; }
      Q.dirty = response; Q.saveText = 'Not saved. Press Next to retry.'; setSave(S); S.errors = error.message; return false;
    }
  }
  const setSave = S => { const el = hostOf(S) && hostOf(S).querySelector('.qz-save'); if (el && S.quiz) el.textContent = S.quiz.saveText || ''; };
  function onAnswerChange(S, form) {
    const Q = S.quiz; if (!Q) return; const item = Q.assessment.items[Q.index];
    Q.dirty = readResponse(form, item); Q.saveText = ''; clearTimeout(Q.timer);
    if (Q.assessment.kind === 'practice' && !Q.checked[item.id] && completeNow(item, Q.dirty)) { autoCheck(S); return; } // quiz: reveal at once
    Q.timer = setTimeout(() => saveNow(S), 600);
    const count = form.querySelector('[data-qz-count]'); if (count && Q.dirty.text != null) count.textContent = `${words(Q.dirty.text)} words`;
  }

  // ───────── study session clock: shown once a second, heartbeat every minute (the last activity closes a forgotten session)
  function syncStudyTimer(S) {
    const st = S.study; const shown = () => document.querySelector(`[data-qz-session][data-subject="${CSS.escape(S.subjectId)}"] [data-qz-study-time]`);
    if (!st.active || !shown()) { if (st.tick) { clearInterval(st.tick); st.tick = null; } return; }
    if (st.tick) return;
    let beats = 0;
    st.tick = setInterval(() => {
      const el = st.active && shown();
      if (!el) { clearInterval(st.tick); st.tick = null; return; }
      if (st.active.elapsedSeconds != null) el.textContent = clock(st.base + (Date.now() - st.t0) / 1000);
      if (++beats % 60 === 0) D().studyTouch({ sessionId: st.active.session.id }).catch(() => {});
    }, 1000);
  }
  /* D13: the viewer reports each topic or section the student opens; during a study session it is stored once. */
  const visitQueue = new Map();
  function noteVisit({ subjectId, fileId, section }) {
    const S = states.get(subjectId); if (!S || !S.study.active || !D() || typeof D().studyVisit !== 'function') return;
    const key = `${fileId}\u0000${section}`; const queue = visitQueue.get(S.study.active.session.id) || { sent: new Set(), pending: [] };
    visitQueue.set(S.study.active.session.id, queue);
    if (queue.sent.has(key)) return;
    queue.sent.add(key); queue.pending.push({ fileId, section: String(section || '').slice(0, 200) });
    clearTimeout(queue.timer);
    queue.timer = setTimeout(() => {
      const sections = queue.pending.splice(0);
      if (S.study.active && sections.length) D().studyVisit({ sessionId: S.study.active.session.id, sections }).catch(() => { sections.forEach(x => queue.sent.delete(`${x.fileId}\u0000${x.section}`)); });
    }, 1500);
  }

  // ───────── timer (timed finals; the main process enforces the deadline, this only shows and auto-submits)
  function stopTimer(S) { if (S.quiz && S.quiz.tick) { clearInterval(S.quiz.tick); S.quiz.tick = null; } }
  function startTimer(S) {
    const Q = S.quiz; stopTimer(S);
    if (Q.left == null) return;
    Q.deadline = Date.now() + Q.left * 1000; Q.warned = { 300: Q.left <= 300, 60: Q.left <= 60 };
    Q.tick = setInterval(() => {
      if (S.mode !== 'quiz' || !S.quiz) { stopTimer(S); return; }
      const left = Math.max(0, Math.ceil((Q.deadline - Date.now()) / 1000)); Q.left = left;
      const el = hostOf(S) && hostOf(S).querySelector('[data-qz-timer]'); if (el) el.textContent = clock(left);
      for (const mark of [300, 60]) if (left <= mark && !Q.warned[mark]) { Q.warned[mark] = true; say(mark === 300 ? '5 minutes left.' : '1 minute left.'); H.toast(mark === 300 ? '5 minutes left.' : '1 minute left.'); }
      if (left === 0) { stopTimer(S); finishExam(S); }
    }, 1000);
  }
  async function finishExam(S) {
    stopTimer(S);
    try { await saveNow(S); } catch { /* the deadline passed: what was saved is submitted */ }
    try { const submitted = await D().assessmentSubmit({ assessmentId: S.quiz.assessment.id }); H.toast("Time is up. Your saved answers were submitted."); await afterSubmit(S, submitted); }
    catch (error) { try { await showResults(S, S.quiz.assessment.id); } catch { fail(S, error); } }
  }

  // ───────── actions
  async function openQuiz(S, assessment, index = 0) {
    stopTimer(S);
    const answers = {}; for (const i of assessment.items) if (i.answer) answers[i.id] = i.answer;
    const first = assessment.items.findIndex(i => !hasAnswer(i.answer));
    S.quiz = { assessment, index: index || Math.max(0, first), answers, dirty: null, saveText: '', confirm: false, flags: new Set(), checked: {}, left: assessment.secondsLeft == null ? null : assessment.secondsLeft };
    if (assessment.kind === 'practice') await recheck(S.quiz);
    S.mode = 'quiz'; S.errors = ''; paint(S); startTimer(S);
  }
  /* A practice set that was left and is opened again: what was already revealed stays revealed and locked. A second try that is not
     right yet stays open. Written answers are left alone, since they may not have been checked. */
  async function recheck(Q) {
    for (const item of Q.assessment.items) {
      const a = Q.answers[item.id]; if (!hasAnswer(a) || !instantType(item) || !completeNow(item, { ...(a.response || {}), dontKnow: a.dontKnow })) continue;
      const c = await D().assessmentCheck({ assessmentId: Q.assessment.id, itemId: item.id }).catch(() => null);
      if (c && (c.attempt !== 2 || isRight(c))) Q.checked[item.id] = c;
    }
  }
  async function showResults(S, assessmentId) {
    stopTimer(S);
    const assessment = await D().assessmentResults({ assessmentId });
    const attempts = assessment.kind === 'final' ? await D().examAttempts({ subjectId: S.subjectId, journeyId: assessment.journeyId || undefined }) : [];
    let retake = null; if (assessment.kind === 'final' && assessment.exam && assessment.exam.passed === false) { try { retake = await D().assessmentRetakeStatus({ assessmentId }); } catch { /* shown without the list */ } }
    let report = null; let moved = '';
    if (assessment.journeyId) {
      try {
        const [rep, history] = await Promise.all([D().masteryReport({ journeyId: assessment.journeyId }), D().learningHistory({ subjectId: S.subjectId })]);
        const change = BM.around(history.find(j => j.id === assessment.journeyId), assessmentId); report = rep;
        moved = change.before.length ? BM.moved(change.before, change.after) : assessment.kind === 'diagnostic' ? BM.standing(rep.topics.map(x => ({ title: x.title, level: x.post.level, items: x.post.items }))) : '';
      } catch { /* the results stand without the levels */ }
    }
    let analysis = null; try { analysis = await D().assessmentAnalysis({ assessmentId }); } catch { /* the analysis is a bonus */ }
    try { await load(S); } catch { /* the Status card keeps its last data */ } // the Status card and the subject card show this attempt
    S.results = { assessment, report, moved, attempts, analysis, retake }; S.resultTopic = null; S.mode = 'results'; S.errors = ''; paint(S);
  }
  async function advance(S, submitted) {
    // The journey moves on when a pre-test or a final is submitted (spec §2.2).
    try {
      if (!submitted.journeyId) return;
      const stage = submitted.kind === 'diagnostic' ? 'diagnostic' : submitted.kind === 'final' ? 'report' : null;
      if (stage) { await D().journeyUpdate({ journeyId: submitted.journeyId, stage }); if (S.journey) S.journey.stage = stage; }
    } catch { /* the stage is informational; a failure here must not block the results */ }
  }
  async function afterSubmit(S, submitted) {
    stopTimer(S);
    await advance(S, submitted);
    if (submitted.status === 'graded') { await showResults(S, submitted.id); return; }
    S.grade = { assessment: submitted, items: submitted.items.filter(i => i.answer && i.answer.gradeStatus === 'pending' && ['explain', 'essay'].includes(i.snapshot.type)) };
    S.mode = 'grade'; S.errors = ''; paint(S);
  }
  async function begin(S, kind, title, config, extra = {}) {
    if (['diagnostic', 'practice', 'final'].includes(kind) && !config.only && !config.topicIds && scopeIds(S)) {
      config = { ...config, topicIds: scopeIds(S) }; title = `${title}: ${scopeLabel(S)}`.slice(0, 120);
    }
    const journey = S.journey || await D().journeyCreate({ subjectId: S.subjectId });
    const made = await D().assessmentCreate({ subjectId: S.subjectId, journeyId: journey.id, kind, title, config, ...extra });
    const started = await D().assessmentStart({ assessmentId: made.assessment.id });
    if (kind === 'diagnostic') await D().journeyUpdate({ journeyId: journey.id, stage: 'pretest' });
    if (kind === 'final') await D().journeyUpdate({ journeyId: journey.id, stage: 'final_exam' });
    S.journey = journey;
    if (made.available < made.requested) H.toast(`Only ${made.available} question${made.available === 1 ? '' : 's'} available, so this has ${made.available}.`);
    await openQuiz(S, started); say(`${KIND_LABEL[kind]} started.`);
  }
  async function refreshPreview(S) {
    const E = S.exam; E.preview = null; paint(S);
    try {
      E.preview = await D().examPreview({ subjectId: S.subjectId, journeyId: S.journey ? S.journey.id : undefined, retakeOf: E.retakeOf, config: { count: Number(E.count) || 1, test: E.test, timeMultiplier: Number(E.multiplier), topicIds: scopeIds(S) || undefined } });
    } catch (error) { E.preview = { ok: false, problem: error.message, min: 50, max: 100 }; }
    if (S.mode === 'examSetup') paint(S);
  }
  const move = (S, delta) => { S.quiz.index = Math.min(S.quiz.assessment.items.length - 1, Math.max(0, S.quiz.index + delta)); S.quiz.confirm = false; paint(S); };

  async function onClick(S, event) {
    const pair = event.target.closest('[data-qz-left], [data-qz-right]');
    if (pair) { const form = pair.closest('form'); if (pickPair(form, pair)) onAnswerChange(S, form); return; }
    const cytab = event.target.closest('[data-qz-cytab]');
    if (cytab) { S.evalTab = cytab.dataset.qzCytab; S.kindChosen = true; paintBar(S); const b = hostOf(S).querySelector(`[data-qz-cytab="${S.evalTab}"]`); if (b) b.focus(); return; }
    if (S.scopeOpen && !event.target.closest('.qz-scope')) { S.scopeOpen = false; paintBar(S); }
    if (event.target.closest('[data-qz-take-new]')) { S.errors = ''; S.scopeOpen = false; try { await take(S, S.evalTab); } catch (error) { fail(S, error); } return; }
    if (event.target.closest('[data-qz-take]')) { S.errors = ''; S.scopeOpen = false; try { await resumeOrTake(S, S.evalTab); } catch (error) { fail(S, error); } return; }
    const phase = event.target.closest('[data-qz-ph]'); if (phase) { phaseAction(S, phase.dataset.qzPh); return; }
    const target = event.target.closest('[data-qz]'); if (!target) return;
    const action = target.dataset.qz; S.errors = '';
    try {
      if (action === 'collapse') { collapse(S); return; }
      if (action === 'bench-topic') { S.benchTopic = target.dataset.id; paint(S); return; }
      if (action === 'poke') { window.PerflwScenes.poke(target); return; }
      if (action === 'q-peek') { const up = target.closest('.qp').classList.toggle('up'); target.setAttribute('aria-expanded', String(up)); return; }
      if (action === 'bank-answers') { // no new drawing: the slips move
        const hide = !answersHidden(); try { localStorage.setItem(answersKey(), hide ? 'hidden' : ''); } catch { /* until the page is drawn again */ }
        const page = hostOf(S).querySelector('[data-qz-deck]'); page.classList.toggle('hidden-answers', hide); page.querySelectorAll('.qp.up').forEach(li => { li.classList.remove('up'); li.querySelector('.qp-peek').setAttribute('aria-expanded', 'false'); });
        target.setAttribute('aria-pressed', String(hide)); target.textContent = hide ? 'Show answers' : 'Hide answers'; return;
      }
      if (action === 'result-topic') { S.resultTopic = target.dataset.id; paint(S); return; }
      if (action === 'practice-topic') { target.disabled = true; await practiceTopic(S, target.dataset.id, target.dataset.skill); return; }
      if (action === 'source') { stopTimer(S); if (H.openSource) H.openSource({ subjectId: S.subjectId, fileId: target.dataset.file, page: Number(target.dataset.page) || null, text: target.dataset.text }); return; }
      if (action === 'review') { await startSession(S, { kind: 'review' }); if (H.openStudy) H.openStudy(S.subjectId); return; }
      if (action === 'study-start') { target.disabled = true; await startSession(S, { topicId: (target.closest('[data-qz-session]') || target).dataset.topic }); return; }
      if (action === 'setup-count') { S.setup = { ...S.setup, count: Number(target.dataset.n) }; paint(S); return; }
      if (action === 'scope') { S.scopeOpen = !S.scopeOpen; paintBar(S); if (S.scopeOpen) { const f = hostOf(S).querySelector('.qz-scope-pop button'); if (f) f.focus(); } return; }
      if (action === 'scope-done') { S.scopeOpen = false; paintBar(S); const b = hostOf(S).querySelector('[data-qz="scope"]'); if (b) b.focus(); return; }
      if (action === 'scope-all') { S.scopeSel.clear(); scopeChanged(S, '[data-qz="scope-all"]'); return; }
      if (action === 'scope-period') {
        const p = (S.periods || []).find(x => x.id === target.dataset.id); if (!p) return;
        const on = p.topicIds.every(id => S.scopeSel.has(id)); for (const id of p.topicIds) { if (on) S.scopeSel.delete(id); else S.scopeSel.add(id); }
        scopeChanged(S, `[data-qz="scope-period"][data-id="${CSS.escape(p.id)}"]`); return;
      }
      if (action === 'add') { S.editId = null; S.form = { type: (S.form && S.form.type) || 'choice', topicId: S.form && S.form.topicId }; S.mode = 'add'; paint(S); }
      else if (action === 'schedule') { const from = S.mode; await load(S); if (S.mode !== from) return; S.schedEdit = null; S.confirmSched = null; S.mode = 'schedule'; paint(S); }
      else if (action === 'sched-edit') { S.schedEdit = target.dataset.id; S.confirmSched = null; paint(S); }
      else if (action === 'sched-new') { S.schedEdit = null; paint(S); }
      else if (action === 'sched-cancel') { S.confirmSched = target.dataset.id; paint(S); }
      else if (action === 'sched-remove-no') { S.confirmSched = null; paint(S); }
      else if (action === 'sched-remove-yes') { await D().scheduleCancel({ scheduleId: target.dataset.id }); if (S.schedEdit === target.dataset.id) S.schedEdit = null; S.confirmSched = null; await load(S); paint(S); H.toast('Removed from your calendar.'); }
      else if (action === 'sched-start') {
        const kind = target.dataset.kind;
        if (kind === 'practice') { target.disabled = true; await begin(S, 'practice', 'Practice', { count: 8 }); }
        else if (kind === 'final') { S.exam = { ...S.exam, retakeOf: undefined, preview: null }; S.mode = 'examSetup'; paint(S); await refreshPreview(S); }
        else if (kind === 'retention') { target.disabled = true; await begin(S, 'retention', 'Retention check', { count: 8 }); }
      }
      else if (action === 'history') { S.history = await D().learningHistory({ subjectId: S.subjectId }); S.mode = 'history'; paint(S); }
      else if (action === 'retention') { target.disabled = true; await begin(S, 'retention', 'Retention check', { count: 8 }); }
      else if (action === 'notes') { S.notesShown = S.targeted; S.noteAt = 0; S.mode = 'notes'; paint(S); await visitNotes(S); }
      else if (action === 'note-open') { S.noteAt = Number(target.dataset.id); paint(S); hostOf(S).querySelector('.rd-page').scrollTop = 0; }
      else if (action === 'notes-make') {
        target.disabled = true;
        S.notesShown = await D().notesTargeted({ journeyId: S.results.assessment.journeyId, assessmentId: S.results.assessment.id, useAi: S.ai.available });
        await load(S); S.mode = 'notes'; paint(S); say('Targeted notes written.'); await visitNotes(S);
      }
      else if (action === 'practice-these') {
        const ids = S.results.analysis.items.filter(i => i.category && i.category !== 'guess' && i.questionId).map(i => i.questionId);
        target.disabled = true; await begin(S, 'practice', 'Practice: missed questions', { only: ids, count: ids.length });
      }
      else if (action === 'check-note') {
        target.disabled = true; H.toast('The AI is reading your note…');
        await D().studyCheckNote({ materialId: target.dataset.id });
        S.study.notes = await D().studyNotes({ sessionId: S.study.active.session.id }); paint(S);
      }
      else if (action === 'study-end') {
        const sum = await D().studyEnd({ sessionId: S.study.active.session.id });
        S.study.active = null; S.study.notes = []; await load(S); paint(S);
        H.toast(`Session saved: ${sum.durationSeconds == null ? 'no time entry' : clock(sum.durationSeconds)}${sum.topics.length ? `, ${sum.topics.join(', ')}` : ''}, ${BM.plural(sum.notes, 'note')}.`); say('Study session saved.');
      }
      else if (action === 'bank') { const from = S.mode; await load(S); if (S.mode !== from) return; S.editId = null; S.bankFilter = S.bankFilter || {}; S.confirmDelete = null; S.mode = 'bank'; paint(S); } // a click made during the reload wins
      else if (action === 'hint-dismiss') { try { localStorage.setItem(hintKey(), '1'); } catch { /* the hint may return next time */ } paint(S); }
      else if (action === 'ai-quick') { quickGenerate(S).catch(error => fail(S, error)); }
      else if (action === 'ai-approve-all') {
        const ids = S.allQuestions.filter(q => S.gen && S.gen.saved.includes(q.id) && q.review === 'unreviewed').map(q => q.id);
        for (const id of ids) await D().questionsReview({ questionId: id, review: 'approved' });
        await load(S); paint(S); H.toast(`${ids.length} question${ids.length === 1 ? '' : 's'} approved: tests can use them now.`);
      }
      else if (action === 'ai-generate') {
        const host = hostOf(S); target.disabled = true; H.toast('Writing questions… this can take a minute.');
        const out = await D().questionsGenerate({ subjectId: S.subjectId, topicId: host.querySelector('[data-qz-ai-topic]').value, count: Number(host.querySelector('[data-qz-ai-count]').value) || 5 });
        await load(S); S.mode = 'bank'; S.bankFilter = S.bankFilter || {}; paint(S);
        H.toast(`${out.saved.length} draft${out.saved.length === 1 ? '' : 's'} saved for your review${out.rejected.length ? `; ${out.rejected.length} rejected (${out.rejected[0].reason})` : ''}.`);
      }
      else if (action === 'q-approve' || action === 'q-reject') { await D().questionsReview({ questionId: target.dataset.id, review: action === 'q-approve' ? 'approved' : 'rejected' }); await load(S); paint(S); }
      else if (action === 'ai-grade') {
        target.disabled = true; H.toast('The AI is grading your answers…');
        for (const item of S.grade.items) await D().assessmentAiGrade({ itemId: item.id });
        await showResults(S, S.grade.assessment.id);
      }
      else if (action === 'accept-grade') { await D().assessmentAcceptGrade({ itemId: target.dataset.item }); await showResults(S, S.results.assessment.id); }
      else if (action === 'adjust-grade') {
        const item = S.results.assessment.items.find(i => i.id === target.dataset.item);
        S.grade = { assessment: S.results.assessment, items: [item] }; S.mode = 'grade'; paint(S);
      }
      else if (action === 'templates') { S.templates = await D().questionsTemplates({ subjectId: S.subjectId }); S.mode = 'templates'; paint(S); }
      else if (action === 'tpl-skip') { S.templates.drafts = S.templates.drafts.filter(d => d.id !== target.dataset.id); paint(S); }
      else if (action === 'tpl-accept' || action === 'tpl-all') {
        const picked = action === 'tpl-all' ? S.templates.drafts : S.templates.drafts.filter(d => d.id === target.dataset.id);
        for (const draft of picked) await D().questionsSave({ question: draft });
        S.templates.drafts = S.templates.drafts.filter(d => !picked.includes(d)); await load(S); paint(S); H.toast(`${picked.length} question${picked.length === 1 ? '' : 's'} added to your bank.`);
      }
      else if (action === 'edit') { const x = S.allQuestions.find(y => y.id === target.dataset.id); S.editId = x.id; S.form = questionToForm(x); S.mode = 'add'; paint(S); }
      else if (action === 'retire' || action === 'restore') {
        const x = S.allQuestions.find(y => y.id === target.dataset.id);
        if (action === 'retire') await D().questionsRetire({ questionId: x.id });
        else await D().questionsSave({ question: { ...x, status: 'active' } });
        await load(S); paint(S);
      }
      else if (action === 'delete') { S.confirmDelete = target.dataset.id; paint(S); }
      else if (action === 'delete-no') { S.confirmDelete = null; paint(S); }
      else if (action === 'delete-yes') { await D().questionsDelete({ questionId: target.dataset.id }); S.confirmDelete = null; await load(S); paint(S); H.toast('Question deleted.'); }
      else if (action === 'newcycle') {
        const parent = S.journey; const next = await D().journeyCreate({ subjectId: S.subjectId, parentId: parent.id });
        S.journey = next; await load(S); S.journey = next; paint(S); H.toast(`Cycle ${next.cycle} started. Its statistics start at zero; cycle ${parent.cycle} stays as it was.`);
      }
      else if (action === 'home') { stopTimer(S); S.mode = 'home'; paint(S); await load(S); if (S.mode === 'home') paint(S); } // switch first: a slow reload must not undo a later click
      else if (action === 'start') {
        S.setup = { ...S.setup, count: pretestCount(S) }; S.mode = 'setup'; paint(S);
        if (S.journey && S.journey.stage === 'material') { try { await D().journeyUpdate({ journeyId: S.journey.id, stage: 'pretest_setup' }); S.journey.stage = 'pretest_setup'; } catch { /* informational */ } }
      }
      else if (action === 'exam') { S.exam = { ...S.exam, retakeOf: undefined, preview: null }; S.mode = 'examSetup'; paint(S); await refreshPreview(S); }
      else if (action === 'retake') { S.exam = { ...S.exam, retakeOf: target.dataset.id, preview: null }; S.mode = 'examSetup'; paint(S); await refreshPreview(S); }
      else if (action === 'report') { S.report = await D().masteryReport({ journeyId: S.journey.id }); S.mode = 'report'; paint(S); }
      else if (action === 'resume') {
        const got = await D().assessmentGet({ assessmentId: target.dataset.id });
        await openQuiz(S, got.status === 'draft' ? await D().assessmentStart({ assessmentId: got.id }) : got);
      } else if (action === 'results') await showResults(S, target.dataset.id);
      else if (action === 'prev' || action === 'next') { if (await saveNow(S)) move(S, action === 'next' ? 1 : -1); else paint(S); }
      else if (action === 'jump') { if (await saveNow(S)) { S.quiz.index = Number(target.dataset.i); S.quiz.confirm = false; paint(S); } }
      else if (action === 'flag') { const id = S.quiz.assessment.items[S.quiz.index].id; if (S.quiz.flags.has(id)) S.quiz.flags.delete(id); else S.quiz.flags.add(id); paint(S); }
      else if (action === 'check') {
        if (!(await saveNow(S))) { paint(S); return; }
        const item = S.quiz.assessment.items[S.quiz.index];
        S.quiz.checked[item.id] = await D().assessmentCheck({ assessmentId: S.quiz.assessment.id, itemId: item.id }); markFx(S, item); paint(S);
      }
      else if (action === 'retry') {
        const item = S.quiz.assessment.items[S.quiz.index];
        await D().assessmentRetry({ assessmentId: S.quiz.assessment.id, itemId: item.id });
        delete S.quiz.checked[item.id]; paint(S); say('Second try: it counts half.');
      }
      else if (action === 'leave') { stopTimer(S); await saveNow(S); S.mode = 'home'; paint(S); await load(S); if (S.mode === 'home') paint(S); }
      else if (action === 'back-quiz') { S.quiz.confirm = false; paint(S); }
      else if (action === 'submit') {
        if (!(await saveNow(S))) { paint(S); return; }
        const Q = S.quiz; const open = Q.assessment.items.filter(i => !hasAnswer(Q.answers[i.id])).length;
        if (open && !Q.confirm) { Q.confirm = true; paint(S); } else await afterSubmit(S, await D().assessmentSubmit({ assessmentId: Q.assessment.id }));
      } else if (action === 'submit-now') await afterSubmit(S, await D().assessmentSubmit({ assessmentId: S.quiz.assessment.id }));
    } catch (error) { fail(S, error); }
  }

  /* Keyboard (spec §3.3). Attached to the host element only; letter keys are ignored while a text field has focus. */
  async function onKey(S, event) {
    if (event.key === 'Escape' && S.scopeOpen) { event.preventDefault(); event.stopPropagation(); S.scopeOpen = false; paintBar(S); const b = hostOf(S).querySelector('[data-qz="scope"]'); if (b) b.focus(); return; }
    if (event.key === 'Escape' && S.expanded && S.mode !== 'quiz') { event.preventDefault(); collapse(S); return; }
    if (S.mode !== 'quiz' || !S.quiz) return;
    const typing = /^(TEXTAREA|SELECT)$/.test(event.target.tagName) || (event.target.tagName === 'INPUT' && event.target.type === 'text');
    const host = hostOf(S); const key = event.key;
    if (event.ctrlKey && key === 'Enter') { event.preventDefault(); const b = host.querySelector('[data-qz="check"], [data-qz="next"], [data-qz="submit"]'); if (b) b.click(); return; }
    if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
    const item = S.quiz.assessment.items[S.quiz.index]; const locked = S.quiz.checked[item.id];
    if (key === 'ArrowRight') { event.preventDefault(); const b = host.querySelector('[data-qz="next"]'); if (b) b.click(); }
    else if (key === 'ArrowLeft') { event.preventDefault(); const b = host.querySelector('[data-qz="prev"]'); if (b && !b.disabled) b.click(); }
    else if (/^[fF]$/.test(key) && item.question.type !== 'truefalse') { event.preventDefault(); const b = host.querySelector('[data-qz="flag"]'); if (b) b.click(); }
    else if (!locked) {
      let input = null;
      if (item.question.type === 'truefalse' && /^[tTfF]$/.test(key)) input = host.querySelector(`input[name="tf"][value="${/[tT]/.test(key) ? 'true' : 'false'}"]`);
      else if (item.question.type === 'choice') {
        const inputs = [...host.querySelectorAll('input[name="choice"]')]; const index = /^[1-9]$/.test(key) ? Number(key) - 1 : /^[a-hA-H]$/.test(key) ? key.toLowerCase().charCodeAt(0) - 97 : -1;
        input = inputs[index] || null;
      }
      if (input) { event.preventDefault(); input.checked = input.type === 'checkbox' ? !input.checked : true; input.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  }

  function readAdd(form, type) {
    const f = form.elements; const q = { subjectId: undefined, topicId: f.topicId.value, type, prompt: f.prompt.value, dimension: f.dimension.value, difficulty: Number(f.difficulty.value), explanation: f.explanation.value };
    if (type === 'choice') {
      const opts = [0, 1, 2, 3].map(i => ({ id: `o${i}`, text: f[`opt${i}`].value })).filter(o => o.text.trim());
      q.payload = { options: opts, correct: [`o${form.querySelector('input[name="correct"]:checked').value}`], multiple: false };
    } else if (type === 'truefalse') q.payload = { statement: f.statement.value, correct: form.querySelector('input[name="tf"]:checked').value === 'true', requireJustification: false };
    else if (type === 'matching') {
      const rows = [0, 1, 2, 3].map(i => ({ i, left: f[`left${i}`].value, right: f[`right${i}`].value })).filter(r => r.left.trim() || r.right.trim());
      const extra = f.extra.value.trim();
      q.payload = { left: rows.map(r => ({ id: `l${r.i}`, text: r.left })), right: [...rows.map(r => ({ id: `r${r.i}`, text: r.right })), ...(extra ? [{ id: 'rx', text: extra }] : [])], pairs: rows.map(r => [`l${r.i}`, `r${r.i}`]) };
    } else {
      q.payload = { rubric: [0, 1].map(i => ({ id: `c${i}`, criterion: f[`crit${i}`].value, points: 1 })).filter(c => c.criterion.trim()) };
      if (type === 'essay') Object.assign(q.payload, { minWords: Number(f.minWords.value), maxWords: Number(f.maxWords.value) });
    }
    return q;
  }
  function questionToForm(x) {
    const p = x.payload || {}; const f = { type: x.type, topicId: x.topicId, prompt: x.prompt, explanation: x.explanation, dimension: x.dimension, difficulty: x.difficulty };
    if (x.type === 'choice') Object.assign(f, { opts: (p.options || []).map(o => o.text), correct: Math.max(0, (p.options || []).findIndex(o => (p.correct || []).includes(o.id))) });
    else if (x.type === 'truefalse') Object.assign(f, { statement: p.statement, tf: String(p.correct) });
    else if (x.type === 'matching') {
      const pairs = new Map((p.pairs || []).map(([l, r]) => [l, r])); const used = new Set(pairs.values());
      Object.assign(f, { left: (p.left || []).map(l => l.text), right: (p.left || []).map(l => ((p.right || []).find(r => r.id === pairs.get(l.id)) || {}).text || ''), extra: ((p.right || []).find(r => !used.has(r.id)) || {}).text || '' });
    } else Object.assign(f, { crit: (p.rubric || []).map(c => c.criterion), minWords: p.minWords, maxWords: p.maxWords });
    return f;
  }
  function captureAdd(form, type) {
    const f = form.elements; const typed = { type, topicId: f.topicId.value, prompt: f.prompt.value, explanation: f.explanation.value, dimension: f.dimension.value, difficulty: Number(f.difficulty.value) };
    const radio = name => { const c = form.querySelector(`input[name="${name}"]:checked`); return c ? c.value : undefined; };
    if (type === 'choice') Object.assign(typed, { opts: [0, 1, 2, 3].map(i => f[`opt${i}`].value), correct: Number(radio('correct') || 0) });
    else if (type === 'truefalse') Object.assign(typed, { statement: f.statement.value, tf: radio('tf') });
    else if (type === 'matching') Object.assign(typed, { left: [0, 1, 2, 3].map(i => f[`left${i}`].value), right: [0, 1, 2, 3].map(i => f[`right${i}`].value), extra: f.extra.value });
    else Object.assign(typed, { crit: [0, 1].map(i => f[`crit${i}`].value), ...(type === 'essay' ? { minWords: f.minWords.value, maxWords: f.maxWords.value } : {}) });
    return typed;
  }

  async function onSubmit(S, event) {
    const form = event.target.closest('[data-qz-form]'); if (!form) return;
    event.preventDefault(); const kind = form.dataset.qzForm;
    try {
      if (kind === 'add') {
        const type = form.elements.type.value; const q = readAdd(form, type); q.subjectId = S.subjectId; if (S.editId) q.id = S.editId;
        S.form = captureAdd(form, type); S.busy = true; // keep everything typed, so a rejected question comes back as entered
        await D().questionsSave({ question: q });
        const wasEdit = Boolean(S.editId); S.editId = null; S.form = { type, topicId: form.elements.topicId.value }; await load(S); S.busy = false; S.errors = ''; S.mode = wasEdit ? 'bank' : 'add'; paint(S); H.toast(wasEdit ? 'Question updated.' : 'Question saved.');
      } else if (kind === 'grade') {
        for (const item of S.grade.items) {
          const verdicts = {}; for (const c of item.snapshot.payload.rubric || []) verdicts[c.id] = form.elements[`${item.id}:${c.id}`].checked ? 'met' : 'missing';
          await D().assessmentGrade({ itemId: item.id, verdicts, grader: 'self' });
        }
        await showResults(S, S.grade.assessment.id);
      } else if (kind === 'setup') {
        const f = form.elements; const types = [...form.querySelectorAll('input[name="type"]:checked')].map(i => i.value);
        S.setup = { count: Number(f.count.value) || 1, types };
        if (!types.length) throw new Error('Choose at least one question type.');
        await begin(S, 'diagnostic', 'Pre-test', { count: Math.min(40, S.setup.count), types });
      } else if (kind === 'schedule') {
        const f = form.elements; if (!f.startsAt.value) throw new Error('Choose when it starts.');
        const minutes = Number(f.minutes.value || 45);
        if (!Number.isFinite(minutes) || minutes < 5 || minutes > 600) throw new Error('Duration must be 5 to 600 minutes.');
        const startsAt = new Date(f.startsAt.value); const endsAt = new Date(startsAt.getTime() + minutes * 60000);
        const times = { kind: f.kind.value, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
        if (S.schedEdit) { await D().scheduleUpdate({ scheduleId: S.schedEdit, ...times }); S.schedEdit = null; await load(S); paint(S); H.toast('Schedule updated.'); }
        else {
          if (!S.journey) S.journey = await D().journeyCreate({ subjectId: S.subjectId });
          S.schedForm = { kind: f.kind.value };
          await D().scheduleCreate({ journeyId: S.journey.id, ...times }); await load(S); paint(S); H.toast('Added to your schedule.');
        }
      } else if (kind === 'note') {
        const text = form.elements.text.value;
        await D().studySideNote({ sessionId: S.study.active.session.id, text }); S.study.draft = '';
        S.study.notes = await D().studyNotes({ sessionId: S.study.active.session.id }); paint(S); H.toast('Note added.');
      } else if (kind === 'exam') {
        const E = S.exam; if (!E.preview || !E.preview.ok) return;
        await begin(S, 'final', E.retakeOf ? 'Final exam (retake)' : 'Final exam', { count: Number(E.count), test: E.test, timeMultiplier: Number(E.multiplier) }, E.retakeOf ? { retakeOf: E.retakeOf } : {});
      }
    } catch (error) { fail(S, error); }
  }

  function mount(host, subject) {
    if (!host || !D() || typeof D().journeyList !== 'function') return;
    const S = stateOf(subject);
    host.dataset.subject = subject.id;
    if (!host.dataset.qzBound) {
      host.dataset.qzBound = '1';
      host.addEventListener('click', event => onClick(S, event));
      host.addEventListener('submit', event => onSubmit(S, event));
      host.addEventListener('keydown', event => onKey(S, event));
      host.addEventListener('change', event => {
        if (S.mode === 'setup' && event.target.form && event.target.form.dataset.qzForm === 'setup') {
          const f = event.target.form.elements; S.setup = { count: Number(f.count.value) || 1, types: [...event.target.form.querySelectorAll('input[name="type"]:checked')].map(i => i.value) }; paint(S); return;
        }
        if (S.mode === 'bank' && event.target.form && event.target.form.dataset.qzForm === 'bank-filter') {
          const f = event.target.form.elements; S.bankFilter = { topicId: f.topicId.value, type: f.type.value, show: f.show.value }; paint(S); return;
        }
        if (event.target.matches('[data-qz-scope-topic]')) { const id = event.target.dataset.qzScopeTopic; if (event.target.checked) S.scopeSel.add(id); else S.scopeSel.delete(id); scopeChanged(S, `[data-qz-scope-topic="${CSS.escape(id)}"]`); return; }
        if (event.target.matches('[data-qz-type]')) { const form = event.target.form; S.form = { type: event.target.value, topicId: form.elements.topicId.value, prompt: form.elements.prompt.value }; paint(S); return; }
        if (S.mode === 'examSetup' && event.target.form && event.target.form.dataset.qzForm === 'exam') {
          const f = event.target.form.elements; Object.assign(S.exam, { count: f.count.value, test: f.test.checked, multiplier: Number(f.multiplier.value) }); refreshPreview(S); return;
        }
        const form = event.target.form; if (form && form.dataset.qzForm === 'answer') { if (event.target.name.startsWith('match:')) showPairs(form); onAnswerChange(S, form); }
      });
      host.addEventListener('input', event => { const form = event.target.closest('[data-qz-form="answer"]'); if (form && event.target.matches('textarea')) onAnswerChange(S, form); });
    }
    if (S.mode === 'home') { if (!S.questions.length && !S.assessments.length) S.loading = true; paint(S); load(S).then(() => { S.loading = false; paint(S); }).catch(error => { S.loading = false; fail(S, error); }); }
    else { paint(S); if (S.mode === 'quiz') startTimer(S); }
  }

  // ───────── the four phases (subject page): Prepare, Learn, Practice, Prove, each with where it stands and its next step
  const evalHostOf = S => document.querySelector(`[data-qz-eval][data-subject="${CSS.escape(S.subjectId)}"]`);
  /* The newest submitted test of a kind: how many answers were right. Read once per test. */
  async function scoreOf(S, kind) {
    const last = S.assessments.filter(a => a.kind === kind && ['submitted', 'graded'].includes(a.status) && !(kind === 'final' && a.config && a.config.test)).pop(); if (!last) return null;
    const known = S.evalCache[last.id]; if (known && known.status === last.status) return known;
    const r = await D().assessmentResults({ assessmentId: last.id });
    const correct = r.items.filter(i => i.answer && i.answer.score != null && i.answer.score >= i.maxScore).length;
    return (S.evalCache[last.id] = { id: last.id, status: last.status, correct, total: r.items.length, exam: r.exam || null });
  }
  async function paintEval(S) {
    const el = evalHostOf(S); if (!el) return;
    let pre = null; let final = null;
    try { [pre, final] = await Promise.all([scoreOf(S, 'diagnostic'), scoreOf(S, 'final')]); } catch { /* the boxes show without the numbers */ }
    if (!S.overview && !S.overviewLoading && S.journey) { loadOverview(S); return; } // draws the boxes when it is there
    const R = S.retention; const j = S.journey; const E = S.overview && S.overview.evaluation;
    const boxes = PH.boxes({
      stage: j && j.stage, finished: Boolean(j && ['completed', 'done'].includes(j.status)), topics: S.topics.length, questions: S.questions.length,
      open: { diagnostic: !pre && Boolean(resumable(S, 'diagnostic')), practice: Boolean(resumable(S, 'practice')), final: Boolean(resumable(S, 'final')) },
      pre, notes: new Set(S.targeted.map(n => String(n.topicId))).size, mistakes: pre ? pre.total - pre.correct : 0, due: S.due, ready: Boolean(E && E.ready),
      short: Math.max(0, ((S.overview && S.overview.exam && S.overview.exam.min) || 50) - S.questions.filter(q => q.review === 'approved').length),
      final: final && final.exam ? { passed: final.exam.passed, percent: final.exam.percent } : null, retention: R ? { eligible: R.eligible, on: R.eligible ? '' : day(R.eligibleOn) } : null,
    });
    S.finalId = final && final.id; const was = el.contains(document.activeElement) && document.activeElement.dataset.qzPh;
    el.innerHTML = `<ol class="ph-row">${boxes.map(b => `<li class="ph ${b.state}${b.action && b.quiet ? ' offer' : ''}"${b.state === 'now' ? ' aria-current="step"' : ''}><span class="ph-name">${esc(b.label)}${b.state === 'done' ? `<span class="ph-tick" role="img" aria-label="Done">${ICON.check}</span>` : ''}</span><span class="ph-text">${esc(b.text)}</span>${b.action ? `<button class="btn btn-sm${b.quiet ? ' btn-ghost' : ''}" type="button" data-qz-ph="${esc(b.action.id)}">${esc(b.action.label)}</button>` : ''}</li>`).join('')}</ol>`;
    if (was) { const b = el.querySelector(`[data-qz-ph="${was}"]`) || el.querySelector('[data-qz-ph]'); if (b) b.focus({ preventScroll: true }); }
  }
  /* The step a phase offers. */
  function phaseAction(S, id) {
    const open = then => expand(S, then); const go = mode => async () => { S.mode = mode; paint(S); };
    const read = () => { S.expanded = false; S.mode = 'home'; syncFocus(S); if (H.openStudy) H.openStudy(S.subjectId); }; // the study page takes the place of this one
    if (id === 'upload') { collapse(S); if (H.upload) H.upload(S.subjectId); }
    else if (id === 'study') read();
    else if (id === 'review') startSession(S, { kind: 'review' }).then(read).catch(error => H.toast(error.message, { error: true }));
    else if (id === 'bank') { S.bankFilter = S.bankFilter || {}; open(go('bank')); }
    else if (id === 'notes') open(async () => { S.notesShown = S.targeted; S.noteAt = 0; S.mode = 'notes'; paint(S); await visitNotes(S); });
    else if (id === 'make-notes') open(async () => {
      S.notesShown = await D().notesTargeted({ journeyId: S.journey.id, useAi: S.ai.available });
      S.noteAt = 0; S.mode = 'notes'; S.overview = null; await load(S); paint(S); say('Targeted notes written.'); await visitNotes(S);
    });
    else if (id === 'final-results') open(() => showResults(S, S.finalId));
    else if (id === 'retention') open(() => begin(S, 'retention', 'Retention check', { count: 8 }));
    else open(() => resumeOrTake(S, id)); // diagnostic, practice, final
  }
  function collapse(S) {
    stopTimer(S); S.expanded = false; S.scopeOpen = false; S.entering = false;
    if (['quiz', 'notes'].includes(S.mode)) S.mode = 'home';
    window.PerflwMotion.change(() => { const host = hostOf(S); if (host) host.hidden = !S.expanded; syncFocus(S); }, { kind: 'out', parts: { page: '#main-panel', side: '#sidebar' } });
    if (H.refreshPage) H.refreshPage(S.subjectId); // levels and missed questions may have changed
    paintEval(S).then(() => { const b = document.querySelector('.ln-page-head h1'); if (b) b.focus({ preventScroll: true }); });
  }
  /* Opens the workspace over the subject page and runs `then`. A failure is shown there, not lost. */
  function expand(S, then) {
    S.entering = !S.expanded; S.expanded = true; S.errors = ''; watchPanel(); // the first paint brings it in
    return Promise.resolve(then ? then() : null).then(() => { if (S.entering) paint(S); }).catch(error => { if (!hostOf(S) || !hostOf(S).querySelector('.qz-cycle-content section')) S.mode = 'home'; fail(S, error); });
  }
  /* Starts a timed study session. A review session is what opens the final exam (D9), so it moves the cycle to its last step before it. */
  async function startSession(S, { topicId, kind = 'main' } = {}) {
    if (S.loading) { await load(S); S.loading = false; }
    if (S.study.active) { H.toast('A study session is already running.'); return; }
    await D().studyStart({ subjectId: S.subjectId, journeyId: S.journey ? S.journey.id : undefined, topicId: topicId || undefined, kind });
    if (kind === 'review' && S.journey && PH.phaseOf(S.journey.stage).id !== 'prove') { try { await D().journeyUpdate({ journeyId: S.journey.id, stage: 'final_learning' }); } catch { /* the stage is informational */ } }
    S.overview = null; await load(S); paint(S); say('Study session started.');
  }
  /* For the rest of Learning: open the workspace of a subject page that is on screen. */
  function open(subject, what = 'home', id = '') {
    const S = stateOf(subject);
    expand(S, async () => {
      if (S.loading) { S.mode = 'home'; paint(S); }
      await load(S); S.loading = false; // rounds, files and questions change on the subject page while this one is closed
      if (['diagnostic', 'practice', 'final'].includes(what)) await resumeOrTake(S, what);
      else if (what === 'home') { S.mode = 'home'; S.overview = null; if (S.topics.length) await loadOverview(S); else paint(S); } // one page, complete, instead of a loading line first
      else { S.mode = what; S.overview = null; paint(S); }
    });
  }

  window.PerflwQuiz = {
    mount, mountSession, noteVisit, open,
    startSession: (subject, options) => startSession(stateOf(subject), options),
    forget: () => { for (const S of states.values()) stopTimer(S); states.clear(); document.body.classList.remove('focus-quiz'); },
    init: helpers => { H = { ...H, ...helpers }; },
  };
})();
