'use strict';
/* Learning — subjects kept per learning profile (study / personal).
   Learning: the next round, the days in a row and one card per subject. A click opens the subject's path (ADR-015): its topics in
   order with a ring for the level, and the card of the chosen one with Play, Teach it, Read and the questions missed there.
   learning-path.js draws both, learning-round.js plays the rounds. From here also the study page (the file, key points, notes and
   chat) and, through learning-quiz.js, tests and benchmarks.
   Storage goes through window.learningData (preload → main → workspace.js), scoped to the signed-in account. */
(function () {
  const api = window.learningData;
  if (!api) return;
  const PROFILE_KEY = 'perflw.learning.profile';
  const SIDE_KEY = 'perflw.learning.sidePanel'; // 'closed' when the AI side panel of the topic viewer is collapsed
  const PROFILES = { study: 'study', personal: 'personal' };
  const TYPES = [['major', 'Major'], ['minor', 'Minor']];
  let H = null;
  const L = { status: 'idle', error: '', profile: 'study', subjects: [], page: null, topic: null, viewer: null };
  const TM = window.PerflwTopicModel;
  if (!TM) return;
  const LP = window.PerflwLearningPath; const RD = window.PerflwLearningRound; const LS = window.PerflwLesson; const LAB = window.PerflwLab; const HANDS = window.PerflwHands; const TALK = window.PerflwTalk; const DR = window.PerflwDrift;
  const T = new Map();   // subjectId → { rows, files } | { error } — topic lists loaded so far
  const TS = { editing: null, uploading: false, fileOver: false, fresh: new Set(), drag: null, sel: new Set(), anchor: null };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  try { if (localStorage.getItem(PROFILE_KEY) === 'personal') L.profile = 'personal'; } catch { /* storage unavailable */ }
  let sideOpen = true;
  try { sideOpen = localStorage.getItem(SIDE_KEY) !== 'closed'; } catch { /* the panel simply starts open */ }
  const PANEL_ICON = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5"/><path d="M12.5 4v12"/></svg>';

  const subject = id => L.subjects.find(s => s.id === id) || null;
  const typeLabel = type => (type === 'minor' ? 'Minor' : 'Major');
  /* ADR-006 / D2: the subject summary is computed from assessments and study sessions. Until a subject has evidence, the old
     manual value stays visible, read-only and labelled, and is never used in a calculation. */
  const summaries = new Map(); // subjectId → { text } filled from learningData.learningSummary
  function studyTime(seconds) {
    const m = Math.round((seconds || 0) / 60); if (!m) return 'No timed study yet';
    const h = Math.floor(m / 60), r = m % 60; return `${h ? `${h}h` : ''}${h && r ? ' ' : ''}${r ? `${r}m` : ''} studied`;
  }
  function earlierEstimate(s) { return s.mastery || s.minutes ? `Earlier self-estimate (entered manually): ${s.mastery}% mastery, ${spent(s.minutes)}` : 'Not assessed yet. No timed study yet'; }
  function summaryText(s) {
    const c = summaries.get(s.id);
    if (!c) return earlierEstimate(s);
    return c.hasEvidence ? `${c.proficientPlus} of ${c.total} topic${c.total === 1 ? '' : 's'} Proficient or better, ${studyTime(c.studySeconds)}` : `${earlierEstimate(s)}${c.studySeconds ? `, ${studyTime(c.studySeconds)}` : ''}`;
  }
  /* What comes next in each subject and the days in a row (learning:pulse). Known texts show at once; loadNext() fills in the rest. */
  const paths = new Map(); // subjectId → { topics, due, next, finalDone, soon }
  const pulse = { ready: false, days: 0, streak: 0, week: [], today: false };
  const nextText = id => LP.nextWords(paths.get(id)) || '\u00a0';
  const PLAYED = ['learn', 'topic', 'teach', 'review', 'mix', 'sprint'];
  const canPlay = id => (paths.has(id) ? PLAYED.includes((nextOf(id) || {}).kind) : null); // null: not known yet
  async function loadPulse(ids) {
    const p = await api.learningPulse({ subjectIds: ids });
    Object.assign(pulse, { ready: true, days: p.days, streak: p.streak, week: p.week, today: p.today });
    for (const path of p.subjects) { paths.set(path.subjectId, path); standings.set(path.subjectId, path.topics.map(t => ({ topicId: t.id, level: t.level, items: t.items }))); }
    for (const id of ids) for (const el of document.querySelectorAll(`[data-ln-next="${CSS.escape(id)}"]`)) el.textContent = nextText(id);
    if (window.PerflwTodayCards) window.PerflwTodayCards.relearn();
  }
  function loadNext(ids) { if (ids.length) loadPulse(ids).catch(() => {}); return ''; }
  async function loadSummary(id) {
    if (!api.learningSummary) return;
    try { summaries.set(id, await api.learningSummary({ subjectId: id })); } catch { return; }
    for (const el of document.querySelectorAll(`[data-ln-summary="${CSS.escape(id)}"]`)) { const s = subject(id); if (s) el.textContent = summaryText(s); }
  }
  function spent(minutes) {
    if (!minutes) return 'No time spent yet';
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return `${h ? `${h}h` : ''}${h && m ? ' ' : ''}${m ? `${m}m` : ''} spent`;
  }
  const initial = name => esc((String(name).trim()[0] || '?').toUpperCase());
  function art(s, cls) {
    return s.image
      ? `<span class="${cls} ln-art has-img" data-ln-img="${esc(s.image)}" aria-hidden="true"></span>`
      : `<span class="${cls} ln-art" data-tone="${H.toneOf(s.id)}" aria-hidden="true"><b>${initial(s.name)}</b></span>`;
  }

  // ───────── data
  async function load() {
    L.status = 'loading';
    try { L.subjects = await api.subjects(L.profile); L.status = 'ready'; L.error = ''; H.tones.settle(); }
    catch (error) { L.status = 'error'; L.error = error.message || 'Subjects could not be loaded.'; }
    if (L.page && !subject(L.page)) L.page = null;
  }
  function reset() {
    closeMenu(); closeDialog({ instant: true }); T.clear(); if (window.PerflwAnnotate) window.PerflwAnnotate.reset();
    Object.assign(TS, { editing: null, uploading: false, fileOver: false, drag: null, anchor: null }); TS.fresh.clear(); TS.sel.clear();
    Object.assign(L, { status: 'idle', error: '', subjects: [], page: null, topic: null, viewer: null }); FP.clear(); standings.clear(); missed.clear(); paths.clear(); pulse.ready = false; forgetPlayers(); if (LAB) LAB.reset(); if (HANDS) HANDS.reset(); if (TALK) TALK.reset(); if (PDFV) PDFV.reset();
    if (window.PerflwLearningStudy) window.PerflwLearningStudy.reset();
    if (window.PerflwQuiz) window.PerflwQuiz.forget();
  }
  const visible = () => H && H.view() === 'learning' && $('.ln-root');
  function paint() {
    const root = visible(); if (!root) return;
    root.outerHTML = render();
    if (PDFV) PDFV.sweep();
    mount();
  }

  /* Between the subjects, a subject and its study page: a level deeper or back, and the subject's name travels along. */
  const PAGE_NAME = '.ln-page-head h1';
  const pocketName = id => `[data-ln-subject="${CSS.escape(id)}"] .ln-pocket-title`;
  const move = (kind, id, lead) => (visible() ? window.PerflwMotion.change(paint, { kind, lead, at: `[data-ln-subject="${CSS.escape(id)}"]`, parts: { page: '#main-panel', side: '#sidebar' } }) : null);

  // ───────── rendering
  const pocket = s => LP.subjectHtml(s, paths.get(s.id), { art: art(s, 'ln-thumb'), tone: H.toneOf(s.id), dots, fresh: L.fresh === s.id });
  const dots = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4.5" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="15.5" cy="10" r="1.6"/></svg>';
  // ───────── topics: rendering (order, levels and numbers come from topic-model.js)
  const UPLOAD = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 13V3.5M6 7.5l4-4 4 4M4 13.5v2.5h12v-2.5"/></svg>';
  const PENCIL = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.5 3.5a1.5 1.5 0 0 1 2 2L6 15l-3 .8.8-3L13.5 3.5z"/></svg>';
  const GRIP = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="7.5" cy="5" r="1.3"/><circle cx="12.5" cy="5" r="1.3"/><circle cx="7.5" cy="10" r="1.3"/><circle cx="12.5" cy="10" r="1.3"/><circle cx="7.5" cy="15" r="1.3"/><circle cx="12.5" cy="15" r="1.3"/></svg>';
  const INDENT = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5h12M9 10h7M9 15h7M4 9l2.5 2.5L4 14"/></svg>';
  const OUTDENT = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5h12M9 10h7M9 15h7M6.5 9 4 11.5 6.5 14"/></svg>';
  const BM = window.PerflwBenchmarks;
  const topicsOf = id => T.get(id) || null;
  const levelOf = (subjectId, topicId) => { const row = (standings.get(subjectId) || []).find(r => String(r.topicId) === String(topicId)); return row ? row.level : 'not_assessed'; };
  const nextOf = id => { const p = paths.get(id); return p && p.next ? p.next : null; };
  const pathTopic = (subjectId, topicId) => { const p = paths.get(subjectId); return (p && p.topics.find(t => String(t.id) === String(topicId))) || null; };
  /* The line under a topic's name: its level, and "Next" for the one the path goes on with. */
  const levelWords = (topicId, level) => { const n = nextOf(L.page); const next = n && n.topicId === topicId && n.kind !== 'write'; return `${next ? '<b class="lp-next">Next</b>' : ''}<span>${level === 'not_assessed' ? 'Not started' : BM.LEVELS[level]}</span>`; };
  const fileOf = (data, row) => (row.fileId ? data.files.find(f => f.id === row.fileId) : null);
  function topicRow(data, row, nums, counts) {
    const editing = TS.editing === row.id;
    const fresh = TS.fresh.has(row.id) ? ' ln-new' : '';
    const on = TS.sel.has(row.id); const carried = !on && TS.carried && TS.carried.has(row.id); // a subtopic moving with its selected topic
    const title = editing
      ? `<input class="field ln-topic-edit" data-ln-topic-edit="${esc(row.id)}" maxlength="${TM.LIMITS.title}" value="${esc(row.title)}" aria-label="Rename ${row.kind === 'milestone' ? 'milestone' : 'topic'}">`
      : row.kind === 'milestone'
        ? `<span class="ln-topic-title" data-ln="topic-rename" data-id="${esc(row.id)}" title="Rename">${esc(row.title)}</span>`
        : `<span class="ln-topic-title" title="Double-click to read">${esc(row.title)}</span>`;
    const actions = `<span class="ln-row-actions">
        ${row.kind === 'topic' ? `<button class="icon-btn sm" type="button" data-ln="topic-rename" data-id="${esc(row.id)}" aria-label="Rename ${esc(row.title)}" title="Rename (F2)">${PENCIL}</button>` : ''}
        ${row.kind === 'topic' ? `<button class="icon-btn sm" type="button" data-ln="topic-level" data-id="${esc(row.id)}" aria-label="${row.level ? 'Make it a topic' : 'Make it a subtopic'}" title="${row.level ? 'Make topic (Alt+←)' : 'Make subtopic (Alt+→)'}">${row.level ? OUTDENT : INDENT}</button>` : ''}
        <button class="icon-btn sm" type="button" data-ln="topic-delete" data-id="${esc(row.id)}" aria-label="Delete ${esc(row.title)}" title="Delete">${H.icon('x')}</button>
      </span>`;
    if (row.kind === 'milestone') {
      const n = counts.get(row.id) || 0;
      return `<li class="ln-milestone${fresh}${on ? ' selected' : ''}" draggable="${!editing}" tabindex="0" data-topic="${esc(row.id)}" aria-label="Milestone ${esc(row.title)}, ${n} topic${n === 1 ? '' : 's'}${on ? ', selected' : ''}. Alt+arrows move it.">
        <span class="ln-grip" aria-hidden="true">${GRIP}</span>${title}<span class="ln-ms-count">${n} topic${n === 1 ? '' : 's'}</span>${actions}</li>`;
    }
    const file = fileOf(data, row);
    const num = nums.get(row.id);
    const chosen = L.topic === row.id; const level = levelOf(L.page, row.id);
    return `<li class="ln-topic lvl-${row.level}${fresh}${on ? ' selected' : carried ? ' carried' : ''}${chosen ? ' chosen' : ''}" draggable="${!editing}" tabindex="0" data-topic="${esc(row.id)}"${chosen ? ' aria-current="true"' : ''} aria-label="${num} ${esc(row.title)}, ${BM.LEVELS[level]}${on ? ', selected' : ''}. Enter opens it, Space or Ctrl+click selects, F2 renames, Alt+arrows move it, Alt+left/right change its level.">
      <span class="ln-grip" aria-hidden="true">${GRIP}</span><span class="lp-at" data-ln-ring="${esc(row.id)}">${LP.ring(level, row.level ? 34 : 42, `<span class="ln-num">${num}</span>`)}</span>
      <span class="lp-name">${title}<span class="ln-level lv-${level}" data-ln-level="${esc(row.id)}">${levelWords(row.id, level)}</span></span>
      ${file ? `<span class="ln-file-chip" title="From ${esc(file.name)}">${esc(file.type.toUpperCase())}</span>` : ''}${actions}</li>`;
  }
  function topicsSection(s) {
    const data = topicsOf(s.id);
    let list;
    if (!data) list = '<p class="ln-soon">Loading topics…</p>';
    else if (data.error) list = `<p class="ln-soon">${esc(data.error)} <button class="link-btn" type="button" data-ln="topics-retry" data-id="${esc(s.id)}">Try again</button></p>`;
    else {
      const nums = TM.numbers(data.rows), counts = TM.segmentCounts(data.rows);
      TS.carried = TS.sel.size && L.page === s.id ? new Set(TM.blocksOf(data.rows, [...TS.sel])) : null;
      list = data.rows.length
        ? `<ol class="ln-topic-list" data-ln-list="${esc(s.id)}">${data.rows.map(row => topicRow(data, row, nums, counts)).join('')}</ol>`
        : `<div class="ln-topics-empty"><p>No topics yet. Drop a PDF, Word, PowerPoint or image file here.</p><p class="ln-soon">Each file becomes one topic. Its headings and pictures show in the key points.</p><button class="btn ln-upload" type="button" data-ln="upload" data-id="${esc(s.id)}"${TS.uploading ? ' disabled' : ''}>${TS.uploading ? 'Reading file…' : 'Add files'}</button></div>`;
    }
    const files = data && data.files && data.files.length
      ? `<div class="ln-files" aria-label="Uploaded files"><span class="ln-files-label">${data.files.length === 1 ? 'File' : 'Files'}</span>${data.files.map(f => `<span class="ln-file" title="${esc(f.name)}, ${f.topics} topic${f.topics === 1 ? '' : 's'}">${esc(f.name)}</span>`).join('')}</div>` : '';
    const empty = !(data && data.rows && data.rows.length);
    return `<section class="ln-topics${TS.fileOver ? ' file-over' : ''}${empty ? ' none' : ''}" data-ln-topics="${esc(s.id)}" aria-labelledby="ln-topics-page">
      <div class="ln-topics-head">
        <h2 id="ln-topics-page">Path</h2>
        ${TS.sel.size && L.page === s.id ? `<span class="ln-topics-actions ln-sel-bar" role="toolbar" aria-label="Selected topics">
          <span class="ln-sel-count" aria-live="polite">${TS.sel.size} selected</span>
          <button class="btn btn-sm btn-ghost" type="button" data-ln="sel-clear" title="Clear selection (Esc)">Clear</button>
          <button class="btn btn-sm btn-danger" type="button" data-ln="sel-delete" data-id="${esc(s.id)}" title="Delete selected (Delete)">Delete</button>
        </span>` : empty ? '' : `<button class="ln-add-ms" type="button" data-ln="milestone-menu" data-id="${esc(s.id)}" aria-haspopup="menu" title="Group topics under Prelim, Midterm, Finals or your own name">Add milestone</button>`}
      </div>
      ${list}
      ${empty ? '' : finalStop(s)}
      ${files}
      <div class="ln-drop-hint" aria-hidden="true">${UPLOAD}<span>Drop to add topics</span></div>
    </section>`;
  }
  function finalStop(s) {
    const p = paths.get(s.id); const ready = p && p.next.kind === 'final';
    return `<button class="lp-stop${L.topic === 'final' ? ' chosen' : ''}${p && p.finalDone ? ' done' : ''}" type="button" data-ln="stop-final" aria-pressed="${L.topic === 'final'}"><span class="lp-at"><span class="lp-flag">${p && p.finalDone ? LP.ICON.check : LP.ICON.flag}</span></span><span class="lp-name"><span class="ln-topic-title">Final exam</span><span class="ln-level">${ready ? '<b class="lp-next">Next</b>' : ''}<span>${p && p.finalDone ? 'Taken' : 'The end of the path'}</span></span></span></button>`;
  }
  /* ───────── the questions missed in the chosen topic (running cycle, newest answer per question) */
  const missed = new Map(); // subjectId → { topics: [{ topicId, answered, correct, missed: [...] }] } | { error }
  const missedOf = (subjectId, topicId) => { const d = missed.get(subjectId); return (d && d.topics && d.topics.find(t => String(t.topicId) === String(topicId))) || { answered: 0, correct: 0, missed: [] }; };
  /* The chosen topic: what the student clicked, else the one the path goes on with, else the topic with the most misses, else the first. */
  function chosenTopic(subjectId) {
    const d = topicsOf(subjectId); const topics = d && d.rows ? d.rows.filter(r => r.kind === 'topic') : []; if (!topics.length) return null;
    const next = nextOf(subjectId); const own = (L.topic && topics.find(t => t.id === L.topic)) || (next && next.topicId && topics.find(t => t.id === next.topicId)); if (own) return own;
    return topics.filter(t => missedOf(subjectId, t.id).missed.length).sort((a, b) => missedOf(subjectId, b.id).missed.length - missedOf(subjectId, a.id).missed.length)[0] || topics[0];
  }
  function sourceLink(subjectId, source) {
    const d = topicsOf(subjectId); const file = source && d && d.files ? d.files.find(f => f.id === source.fileId) : null; const text = BM.place(source, file);
    if (!text) return '';
    return file ? `<button class="src-link" type="button" data-ln="source" data-id="${esc(subjectId)}" data-file="${esc(file.id)}" data-page="${Number.isInteger(source.page) ? source.page : ''}" data-text="${esc(source.quote || source.section || '')}" title="Open this part of the file">${H.icon('page')}<span>${esc(text)}</span></button>` : '';
  }
  const answerPair = q => { const { mine, right } = window.PerflwStudyGuide.answers(q); const half = x => `<span>${esc(x.label)}${x.text ? ` <b>${esc(x.text)}</b>` : ''}</span>`; return `<p class="qa">${half(mine)}${right ? half(right) : ''}</p>`; };
  /* The card beside the path: the chosen topic and what to do with it, then what was missed there. */
  function missedHtml(s) {
    if (L.topic === 'final') return LP.finalCard(paths.get(s.id));
    const t = chosenTopic(s.id); const data = missed.get(s.id);
    if (!t) return '';
    const m = missedOf(s.id, t.id); const n = m.missed.length; const shown = L.allMissed ? m.missed : m.missed.slice(0, 3);
    const line = !data ? '' : data.error ? esc(data.error) : !m.answered ? '' : !n ? `${m.answered === 1 ? 'Your one answer is' : `All ${m.answered} answers are`} correct.` : `${m.correct} of ${m.answered} correct. ${n === 1 ? 'Here is the one you missed.' : `Here are the ${n} you missed.`}`;
    const more = `${line ? `<div class="ln-missed-head"><p class="ln-missed-line">${line}</p>${n ? `<button class="link-btn" type="button" data-ln="practice-missed" data-id="${esc(t.id)}">${n === 1 ? 'Play it' : 'Play these'}</button>` : ''}</div>` : ''}
      ${n ? `<ul class="ln-missed-list">${shown.map(q => `<li><h3>${esc(q.prompt.replace('_____', '…'))}</h3>${answerPair(q)}${q.explanation ? `<p class="why">${esc(q.explanation)}</p>` : ''}${sourceLink(s.id, q.source)}</li>`).join('')}</ul>${n > shown.length ? `<button class="link-btn" type="button" data-ln="missed-all">Show ${n - shown.length} more</button>` : ''}` : ''}`;
    return LP.topicCard(pathTopic(s.id, t.id), t, { more, friend, ai: aiOn, writing: writing.has(t.id), reading: Boolean(hold && hold.subjectId === s.id && [null, t.id].includes(hold.arg.topicId || null)), busy: starting });
  }
  /* On the page of a subject Rondo is already there as the companion, so Strata stands on the card of the topic: nobody is there twice. */
  const FOR_TELL = { wonder: 'point', look: 'point', aha: 'show', fetch: 'show', cheer: 'cheer', clap: 'clap', nod: 'nod', wave: 'wave', read: 'read' };
  const friend = (who, move) => { const co = window.PerflwCompanion; const twice = who === 'ask' && L.page && co && co.on(); return window.PerflwGuide.figure({ pictures: () => H.pictures.get() }, twice ? 'tell' : who, twice ? FOR_TELL[move] || 'wait' : move); };
  let aiOn = null; // ai:status: { available, reason }. With it the Question Writer and the other helpers are offered
  const writing = new Set(); // topics the Question Writer works on now
  /* The levels and the missed questions of a subject, read together; the parts of the page that show them are patched in place. */
  async function loadProgress(subjectId) {
    if (api.aiStatus) api.aiStatus().then(ai => { const was = JSON.stringify(aiOn); aiOn = ai; if (JSON.stringify(ai) !== was) paintMissed(subjectId); }).catch(() => {}); // a model may take a moment to answer: the page does not wait for it
    const [, wrong] = await Promise.all([loadPulse([subjectId]).catch(() => null), api.learningMistakes({ subjectId }).catch(error => ({ error: error.message || 'The missed questions could not be loaded.' }))]);
    missed.set(subjectId, wrong);
    paintProgress(subjectId);
  }
  function paintProgress(subjectId) {
    if (!visible()) return;
    if (L.viewer && L.viewer.subjectId === subjectId) { paintCallout(); return; }
    const s = subject(subjectId); if (!s || L.page !== subjectId) return;
    const line = $('[data-ln-line]'); if (line) line.textContent = standingLine(subjectId);
    for (const el of $$('[data-ln-level]')) { const level = levelOf(subjectId, el.dataset.lnLevel); el.className = `ln-level lv-${level}`; el.innerHTML = levelWords(el.dataset.lnLevel, level); }
    for (const el of $$('[data-ln-ring]')) { const level = levelOf(subjectId, el.dataset.lnRing); const ring = el.firstElementChild; if (ring && ring.dataset.level !== level) LP.setRing(ring, level); }
    const stop = $('.lp-stop'); if (stop) { const h = document.createElement('div'); h.innerHTML = finalStop(s); stop.replaceWith(h.firstElementChild); }
    const box = $('[data-ln-missed]'); if (box) { box.innerHTML = missedHtml(s); greet(box); }
    markChosen(); window.PerflwMotion.fill($('.ln-page'));
  }
  function standingLine(subjectId) {
    const d = topicsOf(subjectId); const levels = standings.get(subjectId);
    if (!d || !d.rows || !levels) return '\u00a0';
    const rows = d.rows.filter(r => r.kind === 'topic').map(r => { const own = levels.find(x => String(x.topicId) === String(r.id)); return { title: r.title, level: own ? own.level : 'not_assessed', items: own ? own.items : 0 }; });
    return BM.standing(rows);
  }
  function markChosen() {
    const t = L.page && L.topic !== 'final' && chosenTopic(L.page);
    for (const el of $$('[data-ln-list] [data-topic]')) { const on = Boolean(t && el.dataset.topic === t.id); el.classList.toggle('chosen', on); if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); }
  }
  function chooseTopic(id) {
    const s = subject(L.page); if (!s || (L.topic === id && !TS.sel.size)) return;
    L.topic = id; L.allMissed = false; markChosen(); const stop = $('.lp-stop'); if (stop) { stop.classList.toggle('chosen', id === 'final'); stop.setAttribute('aria-pressed', String(id === 'final')); }
    const box = $('[data-ln-missed]'); if (box) { box.innerHTML = missedHtml(s); box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); window.PerflwGuide.greet(box); }
  }
  const standings = new Map(); // subjectId → [{ topicId, level, items }]
  /* The Learning page. The part above the subjects waits for the pulse; its place is kept, so nothing jumps. */
  function homeTop() {
    if (!L.subjects.length) return LP.emptyHtml(friend);
    if (!pulse.ready) return '<div class="lp-hero wait" aria-hidden="true"></div><div class="lp-days wait" aria-hidden="true"></div>';
    const s = LP.lead(L.subjects, paths);
    return `${s ? LP.heroHtml(s, paths.get(s.id), H.toneOf(s.id), friend) : `<section class="lp-hero none"><div class="lp-hero-text"><h2>Add a file to play your first round</h2><p class="lp-what">Open a subject, or drop a file on New subject.</p></div></section>`}${LP.daysHtml(pulse)}`;
  }
  const homeGrid = () => `${L.subjects.map(pocket).join('')}${LP.newHtml(TS.uploading)}`;
  function listView() {
    let body;
    if (L.status === 'loading' || L.status === 'idle') body = '<p class="empty">Loading subjects…</p>';
    else if (L.status === 'error') body = `<p class="empty">${esc(L.error)} <button class="link-btn" type="button" data-ln="retry">Try again</button></p>`;
    else body = `<div class="lp-home" data-lp-top>${homeTop()}</div><section class="ln-section" aria-label="Subjects">${L.subjects.length ? '<h2 class="lp-h">Subjects</h2>' : ''}<div class="ln-grid" data-lp-grid>${homeGrid()}</div></section><section class="ln-section" aria-label="Practice" data-lab-home>${LAB.cardHtml()}${HANDS.cardHtml()}</section>`;
    const other = L.profile === 'study' ? 'personal' : 'study';
    return `<div class="ln-root ln-layout"><div class="ln-main">
        <header class="ln-head">
          <h1 tabindex="-1">Learning</h1>
          <button class="ln-profile" type="button" data-ln="profile" aria-label="Learning profile: ${L.profile}. Switch to ${other}" title="Switch to ${other}">${PROFILES[L.profile]}</button>
        </header>
        ${body}
      </div></div>`;
  }
  /* The pulse of every subject arrived: only the parts that show it change, and the focus stays where it is. */
  function paintHome() {
    const top = $('[data-lp-top]'); const grid = $('[data-lp-grid]'); if (!visible() || !top || L.page || L.viewer) return;
    const at = document.activeElement; const held = at && grid.contains(at) && (at.closest('[data-ln-subject]') || {}).dataset; const inner = held && at.dataset.ln;
    const lead = LP.lead(L.subjects, paths); if (DR && lead) DR.show(true, H.toneOf(lead.id));
    top.innerHTML = homeTop(); grid.innerHTML = homeGrid(); images(grid); greet(top);
    if (held) { const card = $(`[data-ln-subject="${CSS.escape(held.lnSubject)}"]`); const el = card && (inner ? card.querySelector(`[data-ln="${inner}"]`) : card); if (el) el.focus({ preventScroll: true }); }
  }
  /* The characters of a page wave once, when what they stand beside is known; a later repaint leaves them still. */
  let greeting = false;
  function greet(root) { if (greeting) { greeting = false; window.PerflwGuide.greet(root); } }
  const images = root => $$('[data-ln-img]', root).forEach(el => { el.style.backgroundImage = `url("${el.dataset.lnImg}")`; });
  function pageView(s) {
    return `<div class="ln-root ln-page" data-tone="${H.toneOf(s.id)}">
      <header class="ln-page-head">
        <button class="back-btn" type="button" data-ln="back">${H.icon('left')}<span>Learning</span></button>
        <div class="ln-title-row">${art(s, 'ln-page-art')}<h1 tabindex="-1">${esc(s.name)}</h1></div>
        <p class="ln-page-line">${typeLabel(s.type)} subject. <span data-ln-line>${esc(standingLine(s.id))}</span></p>
        <p class="ln-desc" data-ln-summary="${esc(s.id)}"${s.mastery || s.minutes ? '' : ' hidden'}>${esc(summaryText(s))}</p>
        ${s.description ? `<p class="ln-desc">${esc(s.description)}</p>` : ''}
        <div class="ln-head-actions">
          <button class="btn btn-quiet" type="button" data-ln="sprint" data-id="${esc(s.id)}" title="As many right answers as you can in 60 seconds">${LP.ICON.bolt}Sprint</button>
          <button class="btn btn-quiet" type="button" data-ln="benchmarks" data-id="${esc(s.id)}">Benchmarks</button>
          <button class="btn btn-quiet ln-upload" type="button" data-ln="upload" data-id="${esc(s.id)}" title="Each file becomes a topic"${TS.uploading ? ' disabled' : ''}>${TS.uploading ? 'Reading file…' : 'Add files'}</button>
          <button class="icon-btn" type="button" data-ln="menu" data-id="${esc(s.id)}" aria-label="More for ${esc(s.name)}" aria-haspopup="menu" title="More">${dots}</button>
        </div>
      </header>
      <div class="ln-page-grid">${topicsSection(s)}<section class="ln-missed lp-card" data-ln-missed aria-label="Chosen topic">${missedHtml(s)}</section></div>
      <div data-qz-host></div>
    </div>`;
  }
  function render() {
    const on = player(); if (on) return on.html();
    const v = L.viewer ? subject(L.viewer.subjectId) : null;
    if (v) return viewerView(v);
    const s = L.page ? subject(L.page) : null;
    return s ? pageView(s) : listView();
  }
  function mount() {
    const root = $('.ln-root'); if (!root) return; greeting = !L.viewer;
    images(root);
    $$('[data-ln-w]', root).forEach(el => { el.style.width = `${el.dataset.lnW}%`; });
    for (const el of $$('[data-ln-summary]', root)) loadSummary(el.dataset.lnSummary);
    window.PerflwMotion.fill(root);
    const quiz = $('[data-qz-host]', root); const quizSubject = quiz && L.page ? subject(L.page) : null;
    if (quiz && quizSubject && window.PerflwQuiz) window.PerflwQuiz.mount(quiz, quizSubject);
    if (quizSubject) { markChosen(); loadProgress(L.page); }
    const playing = player();
    if (!L.page && !L.viewer && !playing && L.status === 'ready') Promise.all([LAB.load(), HANDS.load()]).then(paintLab).catch(() => {});
    if (!L.page && !L.viewer && !playing && L.status === 'ready') loadPulse(L.subjects.map(x => x.id)).then(paintHome).catch(() => {});
    const lead = !L.page && pulse.ready ? LP.lead(L.subjects, paths) : null; const own = L.page || (lead && lead.id);
    if (DR) DR.show(!L.viewer && playing !== LAB && playing !== HANDS && playing !== TALK, own ? H.toneOf(own) : 0); // the floating shapes; an open file is read without them
    document.body.classList.toggle('focus-study', Boolean(L.viewer) || Boolean(playing && playing.playing())); // the study page, a lesson and a round fill the window (styles.css); when it is over, the sidebar is back
    if (!quiz) document.body.classList.remove('focus-quiz');
    if (window.PerflwCompanion) window.PerflwCompanion.sync(); // from the study page to a lesson no class of the body changes
    if (playing) { playing.mount(); return; }
    if (L.focus) { const el = $(L.focus, root); if (el) el.focus(); L.focus = null; }
    if (L.viewer) { const box = $('[data-ln-doc]', root); if (box && PDFV) paintDoc(box); else annotate(); syncStudy(); mountSession(); if (!missed.has(L.viewer.subjectId)) loadProgress(L.viewer.subjectId); }
  }

  // ───────── topic viewer: top bar (Learning · subject), topic navigator, the file itself, and two side panels
  /* PDFs (and the PDF copy Office makes of Word/PowerPoint files) open in Chromium's PDF viewer at the topic's page.
     Markdown/text files, and Word/PowerPoint files without a copy, are drawn here from their kept text. */
  const PDFV = window.PerflwPdfViewer || null; // in-app PDF viewer (learning-pdf.js)
  const ANN = window.PerflwAnnotate || null;   // study marks on the open file (learning-annotate.js)
  /* The study toolbar follows the file shown in the pane (none while a file is loading or has no page to mark). */
  function annotate() {
    const wrap = $('[data-ln-doc-wrap]'); if (!ANN || !wrap || !L.viewer) return;
    const t = currentTopic(); ANN.show(wrap, t && t.fileId ? t.fileId : null);
  }
  const FP = new Map(); // fileId → { url, text, preview, type, name } | { error } — what the main process said to show
  const norm = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function viewerRows() { const d = topicsOf(L.viewer.subjectId); return d && d.rows ? d : null; }
  function currentTopic() { const d = viewerRows(); return d ? d.rows.find(r => r.id === L.viewer.topicId) || null : null; }
  function navHtml() {
    const d = viewerRows();
    if (!d) return '<p class="ln-soon ln-nav-note">Loading topics…</p>';
    if (!d.rows.length) return '<p class="ln-soon ln-nav-note">No topics yet.</p>';
    const nums = TM.numbers(d.rows);
    let html = ''; let open = false;
    const start = title => { html += `${open ? '</div>' : ''}<div class="ln-nav-seg">${title != null ? `<div class="ln-nav-ms">${esc(title)}</div>` : ''}`; open = true; };
    if (d.rows[0].kind !== 'milestone') start(null);
    for (const r of d.rows) {
      if (r.kind === 'milestone') { start(r.title); continue; }
      const active = r.id === L.viewer.topicId;
      html += `<button class="ln-nav-topic lvl-${r.level}${active ? ' active' : ''}" type="button" data-ln="viewer-topic" data-id="${esc(r.id)}"${active ? ' aria-current="true"' : ''} title="${esc(r.title)}"><span class="ln-num">${nums.get(r.id)}</span><span class="ln-nav-title">${esc(r.title)}</span></button>`;
    }
    return `${html}${open ? '</div>' : ''}`;
  }
  function inlineMd(text) {
    return esc(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  }
  /* Markdown files, and the kept text of Word/PowerPoint files, as a page. Lines that are a topic title become headings. */
  function readerHtml(info, titles) {
    const lines = String(info.text || '').split(/\r?\n/);
    const out = []; let list = null; let fence = null; let para = [];
    const flushPara = () => { if (para.length) { out.push(`<p>${inlineMd(para.join(' '))}</p>`); para = []; } };
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const raw of lines) {
      if (fence !== null) { if (/^\s*(```|~~~)/.test(raw)) { out.push(`<pre><code>${esc(fence.join('\n'))}</code></pre>`); fence = null; } else fence.push(raw); continue; }
      const line = raw.trimEnd();
      if (/^\s*(```|~~~)/.test(line)) { flushPara(); closeList(); fence = []; continue; }
      if (!line.trim()) { flushPara(); closeList(); continue; }
      const h = info.type === 'md' && line.match(/^(#{1,3})\s+(.+?)\s*#*$/);
      if (h) { flushPara(); closeList(); out.push(`<h${h[1].length} data-anchor>${inlineMd(h[2])}</h${h[1].length}>`); continue; }
      if (titles.has(norm(line))) { flushPara(); closeList(); out.push(`<h2 data-anchor>${inlineMd(line.trim())}</h2>`); continue; }
      const bullet = line.match(/^\s*[-*•]\s+(.+)$/), numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (bullet || numbered) {
        flushPara(); const kind = bullet ? 'ul' : 'ol';
        if (list !== kind) { closeList(); out.push(`<${kind}>`); list = kind; }
        out.push(`<li>${inlineMd((bullet || numbered)[1])}</li>`); continue;
      }
      if (info.type !== 'md') { closeList(); out.push(`<p>${inlineMd(line)}</p>`); continue; }
      closeList(); para.push(line.trim());
    }
    if (fence !== null) out.push(`<pre><code>${esc(fence.join('\n'))}</code></pre>`);
    flushPara(); closeList();
    return out.join('') || '<p class="ln-soon">This file has no readable text.</p>';
  }
  function docHtml() {
    const t = currentTopic();
    if (!viewerRows()) return '<div class="ln-doc-state"><span class="spinner" aria-hidden="true"></span><p>Loading…</p></div>';
    if (!t) return '<div class="ln-doc-state"><p>Choose a topic in the bar above.</p></div>';
    if (!t.fileId) return '<div class="ln-doc-state"><p>This topic has no file.</p></div>';
    const info = FP.get(t.fileId);
    if (!info) return '<div class="ln-doc-state"><span class="spinner" aria-hidden="true"></span><p>Opening the file…</p></div>';
    if (info.error) return `<div class="ln-doc-state"><p>${esc(info.error)}</p><button class="btn btn-sm btn-ghost" type="button" data-ln="viewer-reload">Try again</button></div>`;
    if (info.url) return PDFV ? '<div class="ln-doc-state"><span class="spinner" aria-hidden="true"></span><p>Opening the file…</p></div>'
      : `<iframe class="ln-pdf" src="${esc(info.url)}#page=${shownPage(t)}&toolbar=0&navpanes=0&view=FitH" title="${esc(info.name)}"></iframe>`;
    if (info.image) return `<figure class="ln-image-view"><img src="${esc(info.image)}" alt="${esc(info.name)}"></figure>`;
    const office = info.type === 'docx' ? 'Word' : info.type === 'pptx' ? 'PowerPoint' : '';
    if (office && info.preview === 'pending') return `<div class="ln-doc-state"><span class="spinner" aria-hidden="true"></span><p>Making an exact copy with Microsoft ${office}…</p><small>This takes a few seconds the first time.</small></div>`;
    const d = viewerRows();
    const titles = new Set(d.rows.filter(r => r.fileId === t.fileId).map(r => norm(r.title)));
    const notice = office ? `<div class="ln-doc-notice">Showing the text only: Microsoft ${office} could not make an exact copy of this file. <button class="link-btn" type="button" data-ln="viewer-retry" data-id="${esc(t.fileId)}">Try again</button></div>` : '';
    return `${notice}<article class="ln-reader">${readerHtml(info, titles)}</article>`;
  }
  /* The page is the file: the bar says which topic it is, the side panel explains it, and the tools stand under the page. The other
     topics of the subject are a menu behind the title (ADR-023). */
  function viewerView(s) {
    return `<div class="ln-root ln-viewer" data-tone="${H.toneOf(s.id)}">
      <div class="focus-bar ln-viewer-bar">
        <button class="back-btn ln-subject-chip" type="button" data-ln="viewer-subject" title="Back to the subject page (Esc)">${H.icon('left')}${H.tile(s)}<span>${esc(s.name)}</span></button>
        <strong data-ln-studying>${titleHtml()}</strong>
        <span class="focus-end"><span class="ln-session" data-qz-session="bar"></span><button class="btn" type="button" data-ln="quiz-me">Quiz me</button>
          <button class="ln-side-open" type="button" data-ln="side-toggle" aria-label="${sideOpen ? 'Hide' : 'Show'} key points and chat" title="${sideOpen ? 'Hide' : 'Show'} key points and chat" aria-expanded="${sideOpen}">${PANEL_ICON}</button></span>
      </div>
      <div class="ln-viewer-body${sideOpen ? '' : ' side-off'}">
        <nav class="ln-nav" id="ln-nav" aria-label="Topics" hidden>${navHtml()}</nav>
        <div class="ln-doc-wrap" data-ln-doc-wrap><div class="ln-doc" data-ln-doc>${docHtml()}</div><div class="ln-foot" data-ln-foot><span class="ln-foot-tools" data-ann-bar></span><span class="ln-foot-page" data-pdfv-page></span><span class="ln-foot-zoom" data-pdfv-zoom></span></div></div>
        <aside class="ln-side" aria-label="Key points and chat"${sideOpen ? '' : ' inert'}>${Study ? Study.html(studyContext()) : ''}</aside>
      </div>
    </div>`;
  }
  const DOWN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg>';
  /* With one topic the title is only a title. */
  function titleHtml() {
    const t = currentTopic(); if (!t) return ''; const d = viewerRows(); const many = d && d.rows.filter(r => r.kind === 'topic').length > 1; const open = Boolean($('.ln-nav:not([hidden])'));
    return many ? `<button class="ln-title-btn" type="button" data-ln="topics-menu" aria-expanded="${open}" aria-controls="ln-nav" title="Show the topics of this subject"><span>${esc(t.title)}</span>${DOWN}</button>` : `<span class="ln-title-only" title="${esc(t.title)}">${esc(t.title)}</span>`;
  }
  function topicsMenu(open) {
    const nav = $('.ln-nav'); const button = $('.ln-title-btn'); if (!nav || nav.hidden === !open) return; nav.hidden = !open; if (button) button.setAttribute('aria-expanded', String(open));
    if (open) { if (button) nav.style.left = `${Math.max(12, button.getBoundingClientRect().left - nav.parentElement.getBoundingClientRect().left)}px`; const row = $('.ln-nav-topic.active', nav) || $('.ln-nav-topic', nav); if (row) { row.scrollIntoView({ block: 'nearest' }); row.focus({ preventScroll: true }); } } else if (button && nav.contains(document.activeElement)) button.focus({ preventScroll: true });
  }
  /* The guide of the side panel brings up what was missed in this topic. */
  function paintCallout() { if (Study) Study.guide(); }
  /* The bar follows the open topic; the session clock belongs to learning-quiz.js. */
  function mountSession() {
    const s = L.viewer && subject(L.viewer.subjectId); const t = currentTopic();
    const title = $('[data-ln-studying]'); if (title) title.innerHTML = titleHtml();
    const box = $('.ln-session'); if (!s || !box || !window.PerflwQuiz) return;
    box.dataset.topic = t ? t.id : ''; window.PerflwQuiz.mountSession(box, s);
  }
  /* The AI side panel collapses to the right from one fixed button at the end of the viewer bar, which never moves
     while the panel is used. Only classes change, so the file, the thread and a streaming reply stay as they are. */
  function toggleSide(force = null) {
    const body = $('.ln-viewer-body'); if (!body) return;
    const next = force === null ? !sideOpen : Boolean(force);
    if (next === sideOpen) return;
    sideOpen = next;
    try { localStorage.setItem(SIDE_KEY, sideOpen ? 'open' : 'closed'); } catch { /* remembered for this session only */ }
    const side = $('.ln-side', body); const button = $('.ln-side-open');
    if (!sideOpen && side && side.contains(document.activeElement) && button) button.focus({ preventScroll: true });
    body.classList.toggle('side-off', !sideOpen);
    if (side) side.inert = !sideOpen;
    if (button) {
      const label = `${sideOpen ? 'Hide' : 'Show'} key points and chat`;
      button.setAttribute('aria-expanded', String(sideOpen)); button.setAttribute('aria-label', label); button.title = label;
    }
  }
  /* The notes and Ask panels (learning-study.js) follow the open topic. */
  const Study = window.PerflwLearningStudy || null;
  function studyContext() {
    const t = L.viewer ? currentTopic() : null;
    // The topic list's numbers for this file's topics (by title), so the notes panel numbers match the navigator.
    const d = t ? viewerRows() : null; const nums = d ? TM.numbers(d.rows) : null;
    const topicNumbers = d ? d.rows.filter(r => r.kind === 'topic' && r.fileId === t.fileId).map(r => [norm(r.title), nums.get(r.id)]) : [];
    return { subjectId: L.viewer.subjectId, topicId: t ? t.id : null, fileId: t ? t.fileId : null, pictures: () => H.pictures.get(), missed: missedNow, retry: (q, at) => playMissed(L.viewer.subjectId, [q], at), topicTitle: t ? t.title : '', topicPage: t ? (jumpedTo(t) || t.page) : null, jumped: Boolean(t && jumpedTo(t)), topicNumbers, mountNotes: box => { const s = L.viewer && subject(L.viewer.subjectId); if (s && window.PerflwQuiz) window.PerflwQuiz.mountSession(box, s); }, openTopic: openTopicMatch, toast: (text, options) => H.toast(text, options) };
  }
  /* null: not read yet. */
  function missedNow() { const v = L.viewer; const d = v && missed.get(v.subjectId); return d && !d.error ? missedOf(v.subjectId, v.topicId).missed : null; }
  function syncStudy() {
    if (!L.viewer || !$('.ln-viewer')) return;
    if (Study) Study.sync(studyContext());
  }
  /* A section or source in the study panels: the topic with that title (the open file first), else the open file's
     topic at or before that page. */
  function openTopicMatch(match) {
    const d = L.viewer && viewerRows(); if (!d || !match) return;
    const t = currentTopic();
    const fileId = match.fileId || (t && t.fileId) || null;
    const topics = d.rows.filter(r => r.kind === 'topic' && (!fileId || r.fileId === fileId));
    if (!topics.length) { H.toast('That file is no longer in this subject.', { error: true }); return; }
    const key = norm(match.title);
    const page = Number.isInteger(match.page) && match.page > 0 ? match.page : null;
    // The topic with that title in that file; else the file's topic at or before that page; else the file's first topic.
    const hit = topics.find(r => norm(r.title) === key)
      || (page ? topics.filter(r => Number.isInteger(r.page) && r.page <= page).sort((a, b) => b.page - a.page)[0] : null)
      || (t && t.fileId === fileId ? t : topics[0]);
    L.viewer.jump = { fileId, page, text: String(match.text || match.title || ''), heading: String(match.heading || '') };
    if (hit.id !== L.viewer.topicId) openViewer(L.viewer.subjectId, hit.id, true);
    else { paintViewer('doc'); syncStudy(); }
  }
  /* Where the open file is shown at the moment: the topic's page, or the page a notes/source click asked for. */
  const jumpedTo = t => { const j = L.viewer && L.viewer.jump; return j && j.fileId === t.fileId && j.page ? j.page : null; };
  function shownPage(t) {
    const j = L.viewer && L.viewer.jump;
    if (j && j.fileId === t.fileId && j.page) return j.page;
    return Number.isInteger(t.page) && t.page > 0 ? t.page : 1;
  }
  /* Text pages: the block that holds the clicked key point (or source text) is scrolled to and highlighted. */
  function findText(reader, text) {
    const want = norm(text).slice(0, 80); if (!want) return null;
    const words = want.split(' ').filter(w => w.length > 3).slice(0, 8);
    let best = null; let bestScore = 0;
    for (const el of $$('p, li, h1, h2, h3, td, pre', reader)) {
      const has = norm(el.textContent);
      if (has.includes(want.slice(0, 40))) return el;
      const score = words.filter(w => has.includes(w)).length;
      if (score > bestScore) { best = el; bestScore = score; }
    }
    return bestScore >= Math.max(2, Math.ceil(words.length * 0.6)) ? best : null;
  }
  /* After the document paints: scroll a text page to the topic's heading. */
  function settleDoc() {
    const box = $('[data-ln-doc]'); const t = currentTopic(); if (!box || !t) return;
    const reader = $('.ln-reader', box); if (!reader) return;
    const j = L.viewer.jump;
    const spot = j && j.fileId === t.fileId && j.text ? findText(reader, j.text) : null;
    if (spot) {
      spot.scrollIntoView({ block: 'center' });
      $$('.ln-spot', reader).forEach(el => el.classList.remove('ln-spot'));
      spot.classList.add('ln-spot');
      return;
    }
    const hit = $$('[data-anchor]', reader).find(h => norm(h.textContent) === norm(t.title));
    if (hit) hit.scrollIntoView({ block: 'start' }); else box.scrollTop = 0;
  }
  function paintViewer(part = 'all') {
    if (!L.viewer || !visible() || !$('.ln-viewer')) return;
    if (part === 'all' || part === 'nav') { const nav = $('.ln-nav'); if (nav) { const top = nav.scrollTop; nav.innerHTML = navHtml(); nav.scrollTop = top; } }
    if (part === 'all' || part === 'doc') { const box = $('[data-ln-doc]'); if (box) paintDoc(box); }
  }
  /* The open file: a PDF goes to the in-app viewer, which keeps the document and only scrolls when the same file is
     shown again; anything else is drawn as HTML. */
  function paintDoc(box) {
    const t = currentTopic(); const info = t && t.fileId ? FP.get(t.fileId) : null;
    if (PDFV && info && info.url && !info.error) {
      const j = L.viewer.jump; const jumped = j && j.fileId === t.fileId;
      // A notes/source click lands on its exact text; a topic click on the topic's heading on its page.
      PDFV.show(box, t.fileId, { page: shownPage(t), text: jumped && j.text ? j.text : t.title, heading: jumped ? j.heading : '' });
      annotate();
      return;
    }
    if (PDFV) PDFV.release(box);
    box.innerHTML = docHtml(); settleDoc(); annotate();
  }
  async function loadFile(fileId, force = false) {
    if (!fileId || (!force && FP.has(fileId) && !FP.get(fileId).error)) return;
    if (force) FP.delete(fileId);
    try { FP.set(fileId, await api.filePreview(fileId)); }
    catch (error) { FP.set(fileId, { error: error.message || 'The file could not be opened.' }); }
    const t = L.viewer && currentTopic();
    if (t && t.fileId === fileId) paintViewer('doc');
  }
  async function openViewer(subjectId, topicId, keepJump = false) {
    if (!subject(subjectId)) return;
    closeMenu();
    const before = L.viewer && L.viewer.subjectId === subjectId ? currentTopic() : null;
    const jump = keepJump && L.viewer ? L.viewer.jump || null : null;
    L.viewer = { subjectId, topicId, jump }; L.page = subjectId;
    if ($('.ln-viewer')) {
      topicsMenu(false); paintViewer('nav'); paintCallout(); mountSession();
      const t = currentTopic();
      const info = t && t.fileId ? FP.get(t.fileId) : null;
      // Same text page: scroll to the heading. A PDF already open in the viewer just scrolls to the topic's page.
      if (before && t && before.fileId === t.fileId && info && !info.url && $('.ln-reader')) settleDoc();
      else paintViewer('doc');
      syncStudy();
    } else await move('in', subjectId, { from: PAGE_NAME, to: '.ln-subject-chip span' });
    await ensureTopics(subjectId);
    const t = currentTopic(); paintCallout(); mountSession();
    if (t && t.fileId) loadFile(t.fileId);
    if (t && t.fileId && window.PerflwQuiz) window.PerflwQuiz.noteVisit({ subjectId, fileId: t.fileId, section: t.title }); // D13: a study session records what was opened
    syncStudy();
  }
  /* Learn: open the subject's first topic in the viewer, or warn when nothing has been uploaded yet. */
  async function learn(subjectId, button) {
    if (button) button.disabled = true;
    try {
      await ensureTopics(subjectId);
      const d = topicsOf(subjectId);
      if (!d || d.error) { H.toast((d && d.error) || 'Topics could not be loaded.', { error: true }); return; }
      const first = d.rows.find(r => r.kind === 'topic');
      // No topics yet: open the subject page, where Upload topics is, instead of a dead-end error.
      if (!first) { openPage(subjectId); H.toast('Upload your notes here first: each file becomes a topic.'); return; }
      openViewer(subjectId, first.id);
    } finally { if (button && button.isConnected) button.disabled = false; }
  }
  /* The workspace of learning-quiz.js opens over the subject page. */
  function openQuiz(subjectId, what, id) { hold = null; const s = subject(subjectId); if (s && window.PerflwQuiz) window.PerflwQuiz.open(s, what, id); }
  /* A source link: the study page at that slide or page, with the text marked. */
  async function openSource({ subjectId, fileId, page, text }) {
    await ensureTopics(subjectId);
    const d = topicsOf(subjectId); const rows = d && d.rows ? d.rows.filter(r => r.kind === 'topic' && r.fileId === fileId) : [];
    if (!rows.length) { H.toast('That file is no longer in this subject.', { error: true }); return; }
    const row = (page && rows.filter(r => Number.isInteger(r.page) && r.page <= page).sort((a, b) => b.page - a.page)[0]) || rows[0];
    L.viewer = { subjectId, topicId: row.id, jump: { fileId, page: page || null, text: text || '', heading: '' } };
    openViewer(subjectId, row.id, true);
  }
  function closeViewer(to) {
    const id = L.viewer ? L.viewer.subjectId : null;
    L.viewer = null;
    if (to === 'subject' && id && subject(id)) { L.page = id; L.focus = '.ln-page-head h1'; move('out', id, { from: '.ln-subject-chip span', to: PAGE_NAME }); ensureTopics(id); }
    else { L.page = null; L.focus = id ? `[data-ln-subject="${CSS.escape(id)}"]` : null; move('out', id || ''); }
  }

  // ───────── lessons and rounds (learning-lesson.js and learning-round.js play them; one of them at a time)
  const player = () => [LS, RD, LAB, HANDS, TALK].find(p => p && p.active()) || null;
  const forgetPlayers = () => { for (const p of [LS, RD, LAB, HANDS, TALK]) if (p) p.forget(); };
  /* The coding lab (lab.js, ADR-034) and the hands-on lab (hands.js, ADR-038) belong to no subject. They open from their cards on the
     Learning page. */
  async function openLab(at, which = LAB) {
    if (starting) return; starting = true;
    try { await which.load(); if (!visible() || L.page || L.viewer) return; closeMenu(); forgetPlayers(); which.begin(); window.PerflwMotion.change(paint, { kind: 'in', at: at && at.isConnected ? at : null }); }
    catch (error) { H.toast(error.message || 'The lab could not open.', { error: true }); }
    finally { starting = false; }
  }
  /* From Search: to the Learning page first, then into the lab. */
  function toLab(which = LAB) { if (!which || which.active()) return; L.page = null; L.viewer = null; forgetPlayers(); setTimeout(() => openLab(null, which), 0); }
  const labHooks = { leave: () => { L.focus = '[data-ln="lab"]'; window.PerflwMotion.change(paint, { kind: 'out' }); } };
  const handsHooks = { leave: () => { L.focus = '[data-ln="hands"]'; window.PerflwMotion.change(paint, { kind: 'out' }); }, talk: what => { TALK.begin(what); window.PerflwMotion.change(paint, { kind: 'next' }); } };
  /* A talk is opened from the hands-on lab and leads back to it. */
  const talkHooks = { leave: handsHooks.leave, hub: () => { HANDS.begin({ hub: true }); window.PerflwMotion.change(paint, { kind: 'next' }); }, again: () => { if (HANDS.active() && HANDS.at().hub) { HANDS.begin({ hub: true }); paint(); } } };
  function paintLab() { const box = $('[data-lab-home]'); if (box) box.innerHTML = LAB.cardHtml() + HANDS.cardHtml(); }
  let starting = false;
  /* The questions are chosen first (or, for `kind: 'learn'`, the pages of the lesson are made), then the round comes up over whatever page
     asked for it, Today included. `own`: it was waited for
     (holdRound), so it only comes when the person is still where they pressed Play. Choosing takes a moment on a busy computer. */
  async function startRound(subjectId, arg, at = null, own = null) {
    const s = subject(subjectId); if (!s || starting || !RD) return; starting = true; if (at) at.classList.add('busy');
    try {
      const lesson = arg.kind === 'learn'; const from = spot(); const round = lesson ? await api.lessonOpen({ subjectId, topicId: arg.topicId, part: arg.part }) : await api.roundStart({ subjectId, ...arg });
      if (own ? hold !== own || own.place !== placeNow() : round.waiting && from !== spot()) { // gone somewhere else in the meantime
        if (own && hold === own) hold = null; paintMissed(subjectId); if (!round.waiting && !lesson) api.roundFinish({ assessmentId: round.assessment.id, verdicts: {} }).catch(() => {}); return;
      }
      if (round.waiting) { holdRound(subjectId, arg, at); return; }
      if (round.empty) { hold = null; H.toast('This file has no text to learn from, for example only pictures. Open it to read it.'); if (visible() && L.page === subjectId) loadProgress(subjectId); return; }
      const on = player(); hold = null; L.reading = L.viewer ? { subjectId, topicId: L.viewer.topicId } : on ? L.reading : null; round.back = L.reading ? 'the file' : '';
      closeMenu(); L.page = subjectId; L.viewer = null; L.topic = round.topicId || L.topic; L.allMissed = false; TS.editing = null; TS.sel.clear(); document.body.classList.remove('focus-quiz'); if (PDFV) PDFV.sweep();
      forgetPlayers(); (lesson ? LS : RD).begin(round, s); const how = { kind: on ? 'next' : 'in', at: at && at.isConnected ? at : null };
      if (H.view() === 'learning') window.PerflwMotion.change(paint, how); else H.go('learning', { how });
    } catch (error) { hold = null; H.toast(error.message || 'That could not start.', { error: true }); if (visible() && L.page === subjectId) loadProgress(subjectId); }
    finally { starting = false; if (at && at.isConnected) at.classList.remove('busy'); }
  }
  /* Play on a file that is still being read, right after it was added. The card says so and the round starts by itself when there is
     something to play. Going somewhere else in the meantime takes it back. */
  let hold = null; // { subjectId, arg, place, since }
  const spot = () => JSON.stringify([H.view(), L.page, L.topic, L.viewer && L.viewer.topicId]);
  const placeNow = () => (visible() ? JSON.stringify([L.page, L.topic, L.viewer && L.viewer.topicId]) : '');
  function holdRound(subjectId, arg, at) {
    if (hold && hold.subjectId === subjectId && hold.place === placeNow()) { askAgain(hold); return; }
    const reading = L.viewer && L.viewer.subjectId === subjectId && visible(); // "Quiz me" beside the open file stays there
    if (!reading) {
      if (H.view() !== 'learning') H.go('learning', { before: () => { aimAt(subjectId); ensureTopics(subjectId); }, how: { kind: 'in', at } });
      else if (L.page !== subjectId || player()) openPage(subjectId);
      if (arg.topicId) chooseTopic(arg.topicId);
    }
    hold = { subjectId, arg, place: placeNow(), since: Date.now() }; paintMissed(subjectId);
    H.toast(`Your file is still being read. ${arg.kind === 'learn' ? 'Your pages open by themselves' : 'The round starts by itself'}.`); askAgain(hold);
  }
  function askAgain(own) {
    setTimeout(() => {
      if (hold !== own) return;
      if (own.place !== placeNow() || player()) { hold = null; paintMissed(own.subjectId); return; }
      if (starting || dialog || TS.editing) askAgain(own); else startRound(own.subjectId, own.arg, $('.lp-card .lp-play'), own);
    }, Date.now() - own.since < 20000 ? 500 : 2000);
  }
  /* The next thing of a subject: a round, or its page when something else comes first (a file, a question, the final exam). */
  async function playNext(subjectId, at = null, known = null) {
    if (!subject(subjectId)) return;
    let n = known; if (!n) { if (!paths.has(subjectId)) await loadPulse([subjectId]).catch(() => {}); n = nextOf(subjectId); }
    if (n && PLAYED.includes(n.kind)) { startRound(subjectId, { kind: n.kind, ...(n.topicId ? { topicId: n.topicId } : {}), ...(n.kind === 'topic' && n.part ? { part: n.part } : {}) }, at); return; }
    forgetPlayers();
    if (H.view() !== 'learning') { H.go('learning', { before: () => { aimAt(subjectId); L.topic = n && n.kind === 'final' ? 'final' : null; ensureTopics(subjectId); }, how: { kind: 'in', at } }); return; }
    openPage(subjectId); if (n && n.kind === 'final') chooseTopic('final');
  }
  const playMissed = (subjectId, list, at) => startRound(subjectId, { kind: 'missed', only: list.map(q => q.questionId).filter(Boolean) }, at);
  /* The pre-test needs questions of every topic, so the missing ones are made first. */
  async function pretest(subjectId, at) {
    if (at) at.disabled = true;
    let waiting = 0; try { ({ waiting } = await api.roundStock({ subjectId })); } catch { /* the pre-test says what is missing */ }
    if (at && at.isConnected) at.disabled = false;
    if (waiting) { H.toast('Your file is still being read. Try the pre-test again in a moment.'); return; }
    openQuiz(subjectId, 'diagnostic');
  }
  async function aiMore(subjectId, topicId) {
    if (writing.has(topicId)) return; writing.add(topicId); paintMissed(subjectId);
    try {
      const out = await api.questionsGenerate({ subjectId, topicId, types: ['choice'], dimensions: ['understanding', 'application'], count: 6 });
      H.toast(out.saved.length ? `${out.saved.length} new question${out.saved.length === 1 ? '' : 's'} in this topic. Play to meet them.` : 'The Question Writer found nothing new in this file.', { later: true });
    } catch (error) { H.toast(error.message || 'The Question Writer could not finish.', { error: true, later: true }); }
    writing.delete(topicId); if (visible() && L.page === subjectId) loadProgress(subjectId);
  }
  function paintMissed(subjectId) { const box = $('[data-ln-missed]'); const s = subject(subjectId); if (box && s && L.page === subjectId) box.innerHTML = missedHtml(s); }
  /* What the round player asks for when it is over. */
  const roundHooks = {
    leave: end => { const id = L.page; const file = L.reading; L.reading = null; if (!id || !subject(id)) { L.page = null; paint(); return; } if (file && file.subjectId === id) openViewer(id, file.topicId); else openPage(id, { back: true }); if (end && end.empty) say('The round is closed. Nothing was counted.'); },
    done: () => { if (visible()) window.PerflwMotion.change(paint, { kind: 'next' }); },
    next: (id, n) => playNext(id, null, n),
    final: id => { openPage(id); chooseTopic('final'); },
  };
  /* What the lesson player asks for. The round after a part of a lesson asks about that part. */
  const lessonHooks = {
    leave: () => { const id = L.page; if (!id || !subject(id)) { L.page = null; paint(); return; } openPage(id, { back: true }); },
    play: (id, { topicId, part }, at) => startRound(id, { kind: 'topic', topicId, part }, at),
    open: (id, arg, at) => startRound(id, { kind: 'learn', ...arg }, at),
    source: place => { LS.forget(); openSource(place); },
  };
  const say = text => { if (H.announce) H.announce(text); };

  // ───────── topics: data and actions
  async function ensureTopics(subjectId, force = false) {
    if (!force && T.has(subjectId) && !T.get(subjectId).error) return;
    try { T.set(subjectId, await api.topics(subjectId)); }
    catch (error) { T.set(subjectId, { error: error.message || 'Topics could not be loaded.' }); }
    paintTopics(subjectId);
  }
  /* Repaints only the topic areas that show this subject (page section and/or preview panel). */
  function paintTopics(subjectId) {
    const s = subject(subjectId); if (!s || !visible()) return;
    pruneSelection(subjectId);
    const section = $(`.ln-topics[data-ln-topics="${CSS.escape(subjectId)}"]`);
    if (section && L.page === subjectId) {
      const holder = document.createElement('div'); holder.innerHTML = topicsSection(s);
      // A save that comes back must not close a name that is being typed: the field leaves the page here, which looks like the end of it.
      const field = `[data-ln-topic-edit="${CSS.escape(TS.editing || '')}"]`; const held = TS.editing && section.querySelector(field); const typing = TS.editing;
      if (held) TS.editing = null; const caret = held && [held.value, held.selectionStart, held.selectionEnd];
      section.replaceWith(holder.firstElementChild);
      const again = held && $(field); if (again) { TS.editing = typing; TS.focus = null; [again.value] = caret; again.focus(); again.setSelectionRange(caret[1], caret[2]); }
      const box = $('[data-ln-missed]'); if (box) box.innerHTML = missedHtml(s);
      const line = $('[data-ln-line]'); if (line) line.textContent = standingLine(subjectId);
      const add = $('.ln-page-head [data-ln="upload"]'); if (add) { add.disabled = TS.uploading; add.textContent = TS.uploading ? 'Reading file…' : 'Add files'; }
      markChosen(); window.PerflwMotion.fill($('.ln-page'));
    }
    if (L.viewer && L.viewer.subjectId === subjectId) { paintViewer('nav'); syncStudy(); }
    if (TS.focus) { const el = $(TS.focus); if (el) { el.focus(); if (el.select && TS.focus.includes('edit')) el.select(); } TS.focus = null; }
    if (TS.fresh.size) { const ids = [...TS.fresh]; setTimeout(() => { ids.forEach(id => TS.fresh.delete(id)); $$('.ln-new').forEach(el => el.classList.remove('ln-new')); }, 900); }
  }
  const rowSel = id => `[data-topic="${CSS.escape(id)}"]`;
  function setTopics(subjectId, data, focus) {
    T.set(subjectId, { rows: data.rows, files: data.files });
    if (focus) TS.focus = focus;
    paintTopics(subjectId);
  }
  function pruneSelection(subjectId) { const d = topicsOf(subjectId); if (!d || !d.rows) return; const live = new Set(d.rows.map(r => r.id)); for (const id of [...TS.sel]) if (!live.has(id)) TS.sel.delete(id); }
  async function topicCall(subjectId, work, focus) {
    try { const data = await work(); setTopics(subjectId, data, typeof focus === 'function' ? focus(data) : focus); return data; }
    catch (error) { H.toast(error.message || 'Topics could not be saved.', { error: true }); await ensureTopics(subjectId, true); return null; }
  }
  /* Topics come from files; this adds milestones. A custom milestone opens straight into rename. */
  async function addMilestone(subjectId, title, rename = false) {
    const data = await topicCall(subjectId, () => api.addTopic(subjectId, { kind: 'milestone', title }), data => {
      (data.added || []).forEach(id => TS.fresh.add(id));
      return data.added && data.added[0] ? rowSel(data.added[0]) : null;
    });
    if (rename && data && data.added && data.added[0]) startRename(data.added[0]);
  }
  /* Optimistic reorder / level change: show the new order at once, then save the whole order. */
  async function commitOrder(subjectId, rows, focusId) {
    const data = topicsOf(subjectId); if (!data || !data.rows) return;
    if (rows === data.rows || rows.map(r => `${r.id}:${r.level}`).join() === data.rows.map(r => `${r.id}:${r.level}`).join()) return;
    setTopics(subjectId, { rows, files: data.files }, focusId ? rowSel(focusId) : null);
    await topicCall(subjectId, () => api.saveTopicOrder(subjectId, rows.map(r => ({ id: r.id, level: r.level }))), focusId ? rowSel(focusId) : null);
  }
  function moveTopic(subjectId, id, beforeId) { const d = topicsOf(subjectId); if (d && d.rows) commitOrder(subjectId, TM.moveBefore(d.rows, id, beforeId), id); }
  function stepTopic(subjectId, id, dir) { const d = topicsOf(subjectId); if (d && d.rows) commitOrder(subjectId, TM.step(d.rows, id, dir), id); }
  function levelTopic(subjectId, id, level) {
    const d = topicsOf(subjectId); if (!d || !d.rows) return;
    const row = d.rows.find(r => r.id === id); if (!row || row.kind !== 'topic') return;
    if (level === undefined) level = row.level ? 0 : 1;
    const next = TM.setLevel(d.rows, id, level);
    if (level === 1 && next === d.rows) { H.toast(TM.blockOf(d.rows, id).length > 1 ? 'A topic with subtopics cannot become a subtopic.' : 'A subtopic needs a topic above it.'); return; }
    if (level === 1 && next.find(r => r.id === id).level === 0) { H.toast('A subtopic needs a topic above it.'); return; }
    commitOrder(subjectId, next, id);
  }
  async function deleteTopic(subjectId, id) {
    const d = topicsOf(subjectId); if (!d || !d.rows) return;
    const ids = TM.blockOf(d.rows, id); const row = d.rows.find(r => r.id === id); if (!row) return;
    if (ids.length > 1) {
      const n = TM.numbers(d.rows).get(id);
      const ok = await H.confirmDialog({ title: 'Delete topic?', text: `Topic ${n} “${row.title}” and its ${ids.length - 1} subtopic${ids.length === 2 ? '' : 's'} will be deleted. This cannot be undone.` });
      if (!ok) return;
    }
    const index = d.rows.findIndex(r => r.id === id);
    const neighbour = d.rows.slice(index + ids.length).find(Boolean) || d.rows.slice(0, index).pop();
    await topicCall(subjectId, () => api.deleteTopics(subjectId, ids), neighbour ? rowSel(neighbour.id) : '.ln-page-head [data-ln="upload"]');
  }
  /* Multi-select on the subject page: Ctrl/Cmd+click toggles a row, Shift+click selects a range, a click on a row's
     free space selects only it. Space toggles the focused row, Shift+↑/↓ extends, Ctrl+A selects all, Esc clears. */
  function selectRow(subjectId, id, { toggle = false, range = false } = {}) {
    const d = topicsOf(subjectId); if (!d || !d.rows) return;
    if (range && TS.anchor && d.rows.some(r => r.id === TS.anchor)) {
      const ids = d.rows.map(r => r.id); const a = ids.indexOf(TS.anchor); const b = ids.indexOf(id);
      if (!toggle) TS.sel.clear();
      ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => TS.sel.add(x));
    } else if (toggle) { if (TS.sel.has(id)) TS.sel.delete(id); else TS.sel.add(id); TS.anchor = id; }
    else { TS.sel.clear(); TS.sel.add(id); TS.anchor = id; }
    TS.focus = rowSel(id); paintTopics(subjectId);
  }
  function clearSelection(subjectId, focusId) {
    if (!TS.sel.size) return false;
    TS.sel.clear(); TS.anchor = null; if (focusId) TS.focus = rowSel(focusId); paintTopics(subjectId);
    return true;
  }
  async function deleteSelected(subjectId) {
    const d = topicsOf(subjectId); if (!d || !d.rows || !TS.sel.size) return;
    const ids = TM.blocksOf(d.rows, [...TS.sel]);
    const topics = d.rows.filter(r => ids.includes(r.id) && r.kind === 'topic').length; const milestones = ids.length - topics;
    const parts = [topics ? `${topics} topic${topics === 1 ? '' : 's'}` : '', milestones ? `${milestones} milestone${milestones === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
    if (ids.length > 1) {
      const ok = await H.confirmDialog({ title: `Delete ${parts}?`, text: `The selected ${parts} will be deleted, with any subtopics under them. A file goes too once none of its topics are left. This cannot be undone.` });
      if (!ok) return;
    }
    const last = d.rows.findIndex(r => r.id === ids[ids.length - 1]);
    const neighbour = d.rows.slice(last + 1).find(r => !ids.includes(r.id)) || d.rows.slice(0, last).reverse().find(r => !ids.includes(r.id));
    TS.sel.clear(); TS.anchor = null;
    await topicCall(subjectId, () => api.deleteTopics(subjectId, ids), neighbour ? rowSel(neighbour.id) : '.ln-page-head [data-ln="upload"]');
  }
  function startRename(id) {
    TS.editing = id; TS.focus = `[data-ln-topic-edit="${CSS.escape(id)}"]`;
    paintTopics(L.page);
  }
  async function finishRename(input, save) {
    const id = input.dataset.lnTopicEdit; if (TS.editing !== id) return;
    TS.editing = null;
    const d = topicsOf(L.page); const row = d && d.rows && d.rows.find(r => r.id === id);
    const title = input.value.trim();
    if (!save || !row || !title || title === row.title) { TS.focus = rowSel(id); paintTopics(L.page); return; }
    row.title = TM.cleanTitle(title); // shown at once; the saved list replaces it
    await topicCall(L.page, () => api.renameTopic(id, title), rowSel(id));
  }
  /* Upload topics: with no files, the button opens the file picker; dropped files are read one after another. */
  async function upload(subjectId, files = null) {
    if (TS.uploading) return;
    TS.uploading = true; paintTopics(subjectId);
    let firstAdded = null;
    try {
      for (const job of files ? [...files] : [null]) {
        try {
          const result = job ? await api.importDroppedTopics(subjectId, job) : await api.uploadTopics(subjectId);
          if (!result) continue;
          result.added.forEach(id => TS.fresh.add(id));
          if (!firstAdded && result.added.length) firstAdded = result.added[0];
          const file = result.files.find(f => f.id === result.fileId);
          const name = file ? file.name : 'the file';
          T.set(subjectId, { rows: result.rows, files: result.files });
          H.toast(`Added ${name}. Press Learn to go through it page by page.${result.note ? ` ${result.note}` : ''}`, { timeout: 6000 });
        } catch (error) { H.toast(`${job && job.name ? `${job.name}: ` : ''}${error.message || 'The file could not be added.'}`, { error: true }); }
      }
    } finally {
      TS.uploading = false; TS.focus = firstAdded ? rowSel(firstAdded) : null; if (firstAdded) L.topic = firstAdded;
      paintTopics(subjectId);
      if (firstAdded && L.page === subjectId) loadProgress(subjectId); // the path has a new stop
    }
  }
  function openMilestoneMenu(anchor, subjectId) {
    const d = topicsOf(subjectId); const used = new Set(d && d.rows ? d.rows.filter(r => r.kind === 'milestone').map(r => r.title.toLowerCase()) : []);
    openMenu(anchor, subjectId, TM.MILESTONES.map(name => `<button class="menu-item" type="button" role="menuitem" data-ln="add-milestone" data-id="${esc(subjectId)}" data-value="${esc(name)}">${esc(name)}${used.has(name.toLowerCase()) ? '<small>added</small>' : ''}</button>`).join('')
      + `<button class="menu-item" type="button" role="menuitem" data-ln="custom-milestone" data-id="${esc(subjectId)}">Custom name…</button>`);
  }

  // drag and drop (rows are <li draggable>; a topic carries its subtopics)
  function dropTarget(event) {
    const list = event.target.closest && event.target.closest('[data-ln-list]'); if (!list || !TS.drag) return null;
    const subjectId = list.dataset.lnList; const d = topicsOf(subjectId); if (!d || !d.rows) return null;
    const rowEl = event.target.closest('[data-topic]');
    if (!rowEl) return { list, subjectId, beforeId: null, el: null, after: true };
    const rect = rowEl.getBoundingClientRect(); const after = event.clientY > rect.top + rect.height / 2;
    const id = rowEl.dataset.topic; let beforeId = id;
    if (after) {
      const moving = d.rows.find(r => r.id === TS.drag.id);
      const target = d.rows.find(r => r.id === id);
      const skipChildren = moving && !(moving.kind === 'topic' && moving.level === 1) && target.kind === 'topic' && target.level === 0;
      const block = skipChildren ? TM.blockOf(d.rows, id) : [id];
      const next = d.rows[d.rows.findIndex(r => r.id === block[block.length - 1]) + 1];
      beforeId = next ? next.id : null;
    }
    return { list, subjectId, beforeId, el: rowEl, after };
  }
  function clearDrop() { $$('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after')); }
  function onDragStart(event) {
    const row = event.target.closest && event.target.closest('[data-topic]');
    if (!row || !row.closest('[data-ln-list]')) return;
    const subjectId = row.closest('[data-ln-list]').dataset.lnList;
    const many = TS.sel.has(row.dataset.topic) && TS.sel.size > 1;
    TS.drag = { id: row.dataset.topic, subjectId, ids: many ? [...TS.sel] : null };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', row.dataset.topic);
    const d = topicsOf(subjectId);
    for (const id of many ? TM.blocksOf(d.rows, TS.drag.ids) : TM.blockOf(d.rows, row.dataset.topic)) { const el = $(rowSel(id)); if (el) el.classList.add('dragging'); }
  }
  // Files dragged in from outside the app: drop anywhere on the Topics card to upload them.
  const hasFiles = event => !TS.drag && visible() && event.dataTransfer && [...event.dataTransfer.types].includes('Files');
  const fileCard = event => (event.target.closest ? event.target.closest('.ln-topics, [data-lp-new]') : null);
  function setFileOver(card) {
    TS.fileOver = Boolean(card);
    $$('.ln-topics.file-over, .lp-new.file-over').forEach(el => { if (el !== card) el.classList.remove('file-over'); });
    if (card) card.classList.add('file-over');
  }
  function onFileDragOver(event) {
    const card = fileCard(event);
    event.preventDefault(); // never let a file drop navigate the window
    event.dataTransfer.dropEffect = card && !TS.uploading ? 'copy' : 'none';
    setFileOver(card && !TS.uploading ? card : null);
  }
  function onDragLeave(event) {
    if (!TS.fileOver) return;
    const card = fileCard(event);
    if (card && !card.contains(event.relatedTarget)) setFileOver(null);
  }
  function onDragOver(event) {
    if (hasFiles(event)) { onFileDragOver(event); return; }
    const target = dropTarget(event); if (!target || target.subjectId !== TS.drag.subjectId) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'move';
    clearDrop();
    if (target.el) target.el.classList.add(target.after ? 'drop-after' : 'drop-before');
    else { const last = target.list.lastElementChild; if (last) last.classList.add('drop-after'); }
  }
  function onDrop(event) {
    if (hasFiles(event)) {
      event.preventDefault();
      const card = fileCard(event); setFileOver(null);
      if (card && !TS.uploading && event.dataTransfer.files.length) { if (card.dataset.lnTopics) upload(card.dataset.lnTopics, event.dataTransfer.files); else subjectFrom([...event.dataTransfer.files]); }
      return;
    }
    const target = dropTarget(event); if (!target || target.subjectId !== TS.drag.subjectId) return;
    event.preventDefault(); clearDrop();
    const { id, ids } = TS.drag; TS.drag = null;
    if (ids) { const d = topicsOf(target.subjectId); if (d && d.rows) commitOrder(target.subjectId, TM.moveManyBefore(d.rows, ids, target.beforeId), id); }
    else moveTopic(target.subjectId, id, target.beforeId);
  }
  /* A file dropped on New subject: the subject takes its name and opens with it. The name can be changed at any time. */
  async function subjectFrom(files) {
    const name = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'New subject';
    try { const saved = await api.createSubject(L.profile, { name, type: 'major', description: '', imageName: null }); L.subjects.push(saved); if (H.refreshNav) H.refreshNav(); openPage(saved.id); await upload(saved.id, files); }
    catch (error) { H.toast(error.message || 'The subject could not be created.', { error: true }); }
  }
  function onDragEnd() { TS.drag = null; clearDrop(); $$('.dragging').forEach(el => el.classList.remove('dragging')); }

  // ───────── navigation between list, preview and page
  /* Preview changes only the panel and the pockets' selected state, never the grid itself, so the second click
     of a double-click lands on the same pocket element and the dblclick event still fires. */
  /* `still`: something else opens over the page right away, and that is the move to show. */
  /* The next paint shows this subject's page, never a topic left open earlier. */
  function aimAt(id) {
    if (L.page !== id) { L.topic = null; L.allMissed = false; }
    L.page = id; L.viewer = null; L.focus = '.ln-page-head h1'; forgetPlayers();
    TS.editing = null; TS.sel.clear(); TS.anchor = null;
  }
  function openPage(id, { still = false, back: returns = false } = {}) {
    if (!subject(id)) return;
    closeMenu(); aimAt(id);
    if (still) paint(); else if (returns) window.PerflwMotion.change(paint, { kind: 'out', parts: { page: '#main-panel', side: '#sidebar' } }); else move('in', id, { from: pocketName(id), to: PAGE_NAME });
    ensureTopics(id);
  }
  function back() {
    const id = L.page; L.page = null; L.focus = id ? `[data-ln-subject="${CSS.escape(id)}"]` : null;
    move('out', id || '', { from: PAGE_NAME, to: pocketName(id || '') });
  }
  async function switchProfile() {
    L.profile = L.profile === 'study' ? 'personal' : 'study';
    try { localStorage.setItem(PROFILE_KEY, L.profile); } catch { /* ignore */ }
    L.page = null; L.viewer = null; L.focus = '[data-ln="profile"]';
    L.status = 'loading'; paint(); if (H.refreshNav) H.refreshNav();
    await load(); paint();
  }

  // ───────── ⋯ menu
  let menu = null;
  function closeMenu() {
    if (!menu) return;
    const { el, anchor } = menu; menu = null; el.remove();
    if (anchor && anchor.isConnected) anchor.setAttribute('aria-expanded', 'false');
  }
  const editItems = id => `<button class="menu-item" type="button" role="menuitem" data-ln="edit" data-id="${esc(id)}">${H.icon('edit')}Edit</button>
      <button class="menu-item danger" type="button" role="menuitem" data-ln="delete" data-id="${esc(id)}">${H.icon('trash')}Delete</button>`;
  function openMenu(anchor, id, html = null) {
    if (menu && menu.id === id && menu.anchor === anchor) { closeMenu(); return; }
    closeMenu();
    const el = document.createElement('div');
    el.className = 'menu ln-menu'; el.setAttribute('role', 'menu');
    el.innerHTML = html || editItems(id);
    document.body.append(el);
    const r = anchor.getBoundingClientRect();
    const left = Math.min(window.innerWidth - el.offsetWidth - 8, r.left);
    el.style.left = `${Math.max(8, left)}px`;
    el.style.top = `${Math.min(window.innerHeight - el.offsetHeight - 8, r.bottom + 6)}px`;
    anchor.setAttribute('aria-expanded', 'true');
    menu = { el, anchor, id };
    $('.menu-item', el).focus();
  }

  // ───────── create / edit dialog
  let dialog = null;
  /* Closing plays the panel back toward where it came from; instant (a reset, a new dialog) removes it at once.
     A timer, not animationend, removes it, so reduced motion (no animation at all) still cleans up. */
  const DIALOG_OUT_MS = 170;
  function closeDialog({ instant = false } = {}) {
    if (!dialog) return;
    const { el, previous } = dialog; dialog = null;
    if (instant || !el.isConnected) el.remove();
    else {
      // A closing panel is no longer the dialog: it drops its form hook and ids so a new panel never collides with it.
      el.classList.add('closing');
      el.querySelectorAll('[data-ln-form], [id]').forEach(node => { node.removeAttribute('data-ln-form'); node.removeAttribute('id'); });
      el.querySelectorAll('[data-ln]').forEach(node => node.removeAttribute('data-ln'));
      setTimeout(() => el.remove(), DIALOG_OUT_MS);
    }
    if (previous && previous.isConnected) previous.focus({ preventScroll: true });
  }
  function hoursOf(minutes) { return Math.floor((minutes || 0) / 60); }
  function openDialog(id = null) {
    closeMenu(); closeDialog({ instant: true });
    const s = id ? subject(id) : null;
    const draft = { imageName: s ? s.imageName : null, image: s ? s.image : null, type: s ? s.type : 'major', tone: s ? H.toneOf(s.id) : H.tones.next() };
    const el = document.createElement('div');
    el.className = 'overlay ln-overlay';
    // New subject: image, name, type and description. Mastery and time spent start at 0 and are edited later.
    el.innerHTML = `<form class="confirm-box ln-dialog" role="dialog" aria-modal="true" aria-labelledby="ln-dialog-title" data-ln-form novalidate>
      <h2 id="ln-dialog-title" class="ln-dialog-title">${s ? 'Edit Subject' : 'New Subject'}</h2>
      <div class="ln-dialog-head">
        <div class="ln-image-slot">
          <button class="ln-image-pick" type="button" data-ln="pick-image" data-ln-preview aria-label="Choose image" title="Choose image"></button>
          <button class="ln-image-clear" type="button" data-ln="clear-image" aria-label="Remove image" title="Remove image">${H.icon('x')}</button>
        </div>
        <div class="ln-dialog-fields">
          <label class="ln-field"><span>Subject name</span><input class="field" name="name" maxlength="120" required autocomplete="off" value="${esc(s ? s.name : '')}"></label>
          <div class="ln-field"><span id="ln-type-label">Subject type</span>
            <div class="toggle-track ln-type-track" role="radiogroup" aria-labelledby="ln-type-label"><span class="ln-type-thumb" aria-hidden="true"></span>${TYPES.map(([v, label]) => `<button class="toggle-pill" type="button" role="radio" data-ln="type" data-value="${v}">${label}</button>`).join('')}</div>
          </div>
        </div>
      </div>
      ${false ? `<div class="ln-field-row">
        <label class="ln-field"><span>Mastery %</span><input class="field" name="mastery" type="number" min="0" max="100" step="1" inputmode="numeric" value="${s.mastery}"></label>
        <div class="ln-field"><span id="ln-time-label">Time spent</span>
          <span class="ln-time" role="group" aria-labelledby="ln-time-label">
            <input class="field" name="hours" type="number" min="0" step="1" inputmode="numeric" aria-label="Hours" value="${hoursOf(s.minutes)}"><small>h</small>
            <input class="field" name="minutes" type="number" min="0" max="59" step="1" inputmode="numeric" aria-label="Minutes" value="${s.minutes % 60}"><small>m</small>
          </span>
        </div>
      </div>` : ''}
      <div class="ln-field"><span id="ln-tone-label">Color</span>
        <div class="ln-tones" role="radiogroup" aria-labelledby="ln-tone-label">${window.PerflwTones.NAMES.map((name, i) => { const of = subject(H.tones.holder(i + 1, id)); return `<button class="ln-tone" type="button" role="radio" data-ln="tone" data-value="${i + 1}" data-tone="${i + 1}" aria-label="${name}${of ? `, now the color of ${esc(of.name)}` : ''}" title="${name}">${of ? initial(of.name) : ''}</button>`; }).join('')}</div>
        <p class="ln-tone-note" data-ln-tone-note aria-live="polite"></p></div>
      <label class="ln-field"><span>Description</span><textarea class="field field-area" name="description" rows="4" maxlength="2000">${esc(s ? s.description : '')}</textarea></label>
      <p class="ln-error" role="alert" data-ln-error></p>
      <div class="confirm-actions"><button class="btn btn-ghost" type="button" data-ln="cancel">Cancel</button><button class="btn" type="submit">${s ? 'Save' : 'Create'}</button></div>
    </form>`;
    const previous = document.activeElement;
    document.body.append(el);
    const form = $('form', el);
    // The panel grows out of what opened it (the + pocket, or the subject being edited) and returns there on close.
    const from = (id ? $(`[data-ln-subject="${CSS.escape(id)}"]`) : $('[data-ln="create"]')) || previous;
    if (from && from.isConnected && from !== document.body) {
      const r = from.getBoundingClientRect();
      form.style.transformOrigin = `${Math.round(r.left + r.width / 2 - form.offsetLeft)}px ${Math.round(r.top + r.height / 2 - form.offsetTop)}px`;
    }
    [...form.children].forEach((child, i) => child.style.setProperty('--i', i));
    dialog = { el, id, draft, previous, busy: false };
    paintDraft();
    requestAnimationFrame(() => { if (dialog && dialog.el === el) el.classList.add('ready'); }); // thumb slides only after the first paint
    $('input[name="name"]', el).focus({ preventScroll: true });
  }
  /* Restarts a one-shot CSS animation class on an element. */
  function replay(node, cls) { if (!node) return; node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  function paintDraft() {
    if (!dialog) return;
    const { el, draft } = dialog;
    const box = $('[data-ln-preview]', el);
    box.classList.toggle('has-img', !!draft.image);
    box.style.backgroundImage = draft.image ? `url("${draft.image}")` : '';
    box.innerHTML = `<span class="ln-image-icon">${H.icon(draft.image ? 'edit' : 'plus')}</span>`;
    box.setAttribute('aria-label', draft.image ? 'Change image' : 'Choose image'); box.title = box.getAttribute('aria-label');
    // A new or removed image pops in place; the first paint does not.
    if ('shown' in dialog && dialog.shown !== (draft.image || null)) replay(box, 'swap');
    dialog.shown = draft.image || null;
    $('.ln-image-slot', el).classList.toggle('has-img', !!draft.image);
    $('[data-ln="clear-image"]', el).hidden = !draft.image;
    let active = null;
    $$('[data-ln="type"]', el).forEach(b => { const on = b.dataset.value === draft.type; if (on) active = b; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    // The picked color is marked. A color of another subject is exchanged for this one's.
    const taken = subject(H.tones.holder(draft.tone, dialog.id));
    $$('.ln-tone', el).forEach(b => { const on = Number(b.dataset.value) === draft.tone; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    $('[data-ln-tone-note]', el).textContent = taken ? `${taken.name} has this color. ${dialog.id ? 'The two swap.' : 'It gets a new one.'}` : '';
    // One thumb slides between Major and Minor instead of two backgrounds swapping.
    const thumb = $('.ln-type-thumb', el);
    if (thumb && active) { thumb.style.width = `${active.offsetWidth}px`; thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`; }
  }
  function whole(value, label, max) {
    const text = String(value).trim();
    if (!/^\d+$/.test(text) || Number(text) > max) throw new Error(`${label} must be a whole number from 0 to ${max}.`);
    return Number(text);
  }
  async function submitDialog() {
    if (!dialog || dialog.busy) return;
    const { el, id, draft } = dialog;
    const form = $('form', el);
    const error = $('[data-ln-error]', el);
    let payload;
    try {
      const name = form.name.value.trim();
      if (!name) { form.name.focus(); replay(form.name, 'invalid'); throw new Error('Give the subject a name.'); }
      // Mastery and time are computed from assessments and study sessions (ADR-006): not typed here, and left untouched in the columns.
      payload = { name, type: draft.type, description: form.description.value, imageName: draft.imageName };
    } catch (problem) { error.textContent = problem.message; replay(error, 'shake'); return; }
    dialog.busy = true; error.textContent = '';
    const submit = $('button[type="submit"]', el); submit.disabled = true;
    try {
      const saved = id ? await api.updateSubject(id, payload) : await api.createSubject(L.profile, payload);
      if (id) L.subjects = L.subjects.map(s => (s.id === id ? saved : s)); else L.subjects.push(saved);
      H.tones.choose(saved.id, draft.tone);
      closeDialog();
      if (!id) { L.fresh = saved.id; L.focus = `[data-ln-subject="${CSS.escape(saved.id)}"]`; }
      paint(); H.refreshNav();
      L.fresh = null; // the new pocket pops in once, not on every repaint
      H.toast(id ? 'Subject saved.' : 'Subject created.');
    } catch (problem) {
      if (dialog) { dialog.busy = false; submit.disabled = false; error.textContent = problem.message || 'The subject could not be saved.'; replay(error, 'shake'); }
    }
  }
  async function pickImage() {
    if (!dialog) return;
    try {
      const picked = await api.pickImage();
      if (picked && dialog) { dialog.draft.imageName = picked.imageName; dialog.draft.image = picked.image; paintDraft(); }
    } catch (problem) { if (dialog) $('[data-ln-error]', dialog.el).textContent = problem.message || 'That image could not be used.'; }
  }
  async function remove(id) {
    closeMenu();
    const s = subject(id); if (!s) return;
    const ok = await H.confirmDialog({ title: 'Delete subject?', text: `“${s.name}” and its details will be deleted. This cannot be undone.` });
    if (!ok) return;
    try {
      await api.deleteSubject(id);
      L.subjects = L.subjects.filter(x => x.id !== id);
      T.delete(id);
      if (window.PerflwLearningStudy) window.PerflwLearningStudy.forget(id);
      if (L.viewer && L.viewer.subjectId === id) L.viewer = null;
      if (L.page === id) L.page = null;
      paint();
      H.toast('Subject deleted.');
    } catch (problem) { H.toast(problem.message || 'The subject could not be deleted.', { error: true }); }
  }

  // ───────── events (bound once on the document, like the other modules)
  function onClick(event) {
    const on = player(); if (on && visible() && on.click(event)) return;
    if (L.viewer && !event.target.closest('.ln-nav, .ln-title-btn')) topicsMenu(false);
    if (menu && !event.target.closest('.ln-menu') && !event.target.closest('[data-ln="menu"]')) closeMenu();
    if (dialog && event.target === dialog.el) { closeDialog(); return; }
    // Topic rows on the subject page: a click chooses the topic (its missed questions show beside the list), Ctrl/Cmd/Shift+click selects.
    const rowEl = L.page && event.target.closest ? event.target.closest('[data-ln-list] [data-topic]') : null;
    if (rowEl && !event.target.closest('.ln-row-actions, input')) {
      const multi = event.ctrlKey || event.metaKey; const range = event.shiftKey;
      if (multi || range) { event.preventDefault(); selectRow(L.page, rowEl.dataset.topic, { toggle: multi, range }); return; }
      if (TS.sel.size) clearSelection(L.page, rowEl.dataset.topic);
      if (rowEl.classList.contains('ln-topic')) { chooseTopic(rowEl.dataset.topic); return; }
    }
    if (L.page && TS.sel.size && !event.target.closest('[data-ln-list], .ln-sel-bar, .overlay, .menu')) clearSelection(L.page);
    const control = event.target.closest('[data-ln]');
    if (control) {
      const id = control.dataset.id;
      switch (control.dataset.ln) {
        case 'sel-clear': clearSelection(L.page); return;
        case 'sel-delete': deleteSelected(id); return;
        case 'create': openDialog(); return;
        case 'menu': event.stopPropagation(); openMenu(control, id, `<button class="menu-item" type="button" role="menuitem" data-ln="learn" data-id="${esc(id)}">${H.icon('page')}Read the files</button><button class="menu-item" type="button" role="menuitem" data-ln="start-session" data-id="${esc(id)}">${H.icon('clock')}Start a study session</button>${editItems(id)}`); return;
        case 'benchmarks': openQuiz(id, 'home'); return;
        case 'practice-missed': playMissed(L.page, missedOf(L.page, id).missed, control); return;
        case 'missed-all': { L.allMissed = true; const box = $('[data-ln-missed]'); if (box) box.innerHTML = missedHtml(subject(L.page)); return; }
        case 'source': openSource({ subjectId: id, fileId: control.dataset.file, page: Number(control.dataset.page) || null, text: control.dataset.text }); return;
        case 'quiz-me': { const v = L.viewer; if (v) startRound(v.subjectId, { kind: 'topic', topicId: v.topicId }, control); return; }
        case 'topics-menu': topicsMenu($('.ln-nav').hidden); return;
        case 'upload': upload(id || L.page); return;
        case 'milestone-menu': openMilestoneMenu(control, id); return;
        case 'add-milestone': closeMenu(); addMilestone(id, control.dataset.value); return;
        case 'custom-milestone': closeMenu(); addMilestone(id, 'New milestone', true); return;
        case 'topic-rename': if (!TS.editing) startRename(id); return;
        case 'topic-open': openViewer(control.dataset.subject || L.page, id); return;
        case 'learn': closeMenu(); learn(id, control); return;
        case 'start-session': closeMenu(); if (window.PerflwQuiz) window.PerflwQuiz.startSession(subject(id)).then(() => learn(id)).catch(error => H.toast(error.message, { error: true })); return;
        case 'viewer-topic': L.viewer.jump = null; openViewer(L.viewer.subjectId, id); return;
        case 'side-toggle': toggleSide(); return;
        case 'viewer-subject': closeViewer('subject'); return;
        case 'viewer-reload': { const t = currentTopic(); if (t && t.fileId) { FP.delete(t.fileId); if (PDFV) PDFV.forget(t.fileId); paintViewer('doc'); loadFile(t.fileId, true); } return; }
        case 'viewer-retry': FP.set(id, { ...(FP.get(id) || {}), preview: 'pending', url: null }); paintViewer('doc'); api.retryPreview(id).catch(() => loadFile(id, true)); return;
        case 'topic-level': levelTopic(L.page, id); return;
        case 'topic-delete': deleteTopic(L.page, id); return;
        case 'topics-retry': ensureTopics(id, true); return;
        case 'edit': openDialog(id); return;
        case 'delete': remove(id); return;
        case 'play-next': playNext(id, control); return;
        case 'lab': openLab(control); return;
        case 'hands': openLab(control, HANDS); return;
        case 'lesson': startRound(L.page, { kind: 'learn', topicId: id }, control); return;
        case 'play': { const t = pathTopic(L.page, id); startRound(L.page, { kind: 'topic', topicId: id, ...(t && t.lesson && t.lesson.ask ? { part: t.lesson.ask } : {}) }, control); return; }
        case 'teach': startRound(L.page, { kind: 'teach', topicId: id }, control); return;
        case 'wall': if (window.PerflwBricks) window.PerflwBricks.play({ days: pulse.days, streak: pulse.streak, tone: Number(document.getElementById('drift').dataset.tone) || 0, fall: false }); return;
        case 'sprint': startRound(id, { kind: 'sprint' }, control); return;
        case 'stop-final': chooseTopic('final'); return;
        case 'final-open': { const p = paths.get(L.page); openQuiz(L.page, p && p.finalDone ? 'home' : 'final'); return; }
        case 'pretest': pretest(L.page, control); return;
        case 'write': openQuiz(L.page, 'bank'); return;
        case 'ai-more': aiMore(L.page, id); return;
        case 'back': back(); return;
        case 'profile': switchProfile(); return;
        case 'retry': load().then(paint); return;
        case 'cancel': closeDialog(); return;
        case 'pick-image': pickImage(); return;
        case 'clear-image': if (dialog) { dialog.draft.imageName = null; dialog.draft.image = null; paintDraft(); } return;
        case 'type': if (dialog) { dialog.draft.type = control.dataset.value; paintDraft(); } return;
        case 'tone': if (dialog) { dialog.draft.tone = Number(control.dataset.value); paintDraft(); } return;
        default: return;
      }
    }
    const card = event.target.closest('[data-ln-subject]');
    if (card && !L.page) openPage(card.dataset.lnSubject);
  }
  function onDblClick(event) {
    const topic = L.page && event.target.closest('[data-ln-list] .ln-topic');
    if (topic && !event.target.closest('.ln-row-actions, input')) openViewer(L.page, topic.dataset.topic);
  }
  function onKey(event) {
    if (dialog) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeDialog(); return; }
      if (event.key === 'Tab') {
        const items = $$('button:not([disabled]):not([hidden]), input, textarea', dialog.el).filter(x => x.tabIndex !== -1);
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (dialog && ['ArrowLeft', 'ArrowRight'].includes(event.key) && event.target.dataset && event.target.dataset.ln === 'tone') {
        event.preventDefault(); const n = window.PerflwTones.COUNT; dialog.draft.tone = ((dialog.draft.tone - 1 + (event.key === 'ArrowRight' ? 1 : n - 1)) % n) + 1; paintDraft(); $('.ln-tone.active', dialog.el).focus(); return;
      }
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && event.target.dataset && event.target.dataset.ln === 'type') {
        event.preventDefault();
        dialog.draft.type = dialog.draft.type === 'major' ? 'minor' : 'major'; paintDraft();
        $(`[data-ln="type"][data-value="${dialog.draft.type}"]`, dialog.el).focus();
      }
      return;
    }
    if (menu) {
      const items = $$('.menu-item', menu.el); const at = items.indexOf(document.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); const a = menu.anchor; closeMenu(); if (a && a.isConnected) a.focus(); return; }
      if (event.key === 'ArrowDown') { event.preventDefault(); items[(at + 1) % items.length].focus(); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); return; }
      return;
    }
    if (!visible()) return;
    const on = player(); if (on && !document.querySelector('.overlay:not([hidden])')) { on.key(event); return; }
    // Rename field: Enter saves, Escape cancels
    if (event.target.dataset && event.target.dataset.lnTopicEdit) {
      if (event.key === 'Enter') { event.preventDefault(); finishRename(event.target, true); }
      else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finishRename(event.target, false); }
      return;
    }
    // Focused topic row: Alt+↑/↓ move, Alt+→/← subtopic/topic, Enter or F2 rename, Delete removes
    const topicEl = event.target.matches && event.target.matches('[data-topic]') ? event.target : null;
    if (topicEl && L.page) {
      const id = topicEl.dataset.topic;
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) { event.preventDefault(); stepTopic(L.page, id, event.key === 'ArrowUp' ? -1 : 1); return; }
      if (event.altKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) { event.preventDefault(); levelTopic(L.page, id, event.key === 'ArrowRight' ? 1 : 0); return; }
      if (event.key === 'F2') { event.preventDefault(); startRename(id); return; }
      if (event.key === 'Enter') { event.preventDefault(); if (topicEl.classList.contains('ln-milestone')) startRename(id); else openViewer(L.page, id); return; }
      if (event.key === 'Delete') { event.preventDefault(); if (TS.sel.size && (TS.sel.has(id) || TS.sel.size > 1)) deleteSelected(L.page); else deleteTopic(L.page, id); return; }
      if (event.key === ' ' && !event.altKey) { event.preventDefault(); selectRow(L.page, id, { toggle: true }); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault(); const d = topicsOf(L.page); if (d && d.rows) { d.rows.forEach(r => TS.sel.add(r.id)); TS.focus = rowSel(id); paintTopics(L.page); } return;
      }
      if (event.key === 'Escape' && TS.sel.size) { event.preventDefault(); event.stopPropagation(); clearSelection(L.page, id); return; }
      if (event.shiftKey && !event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        const rows = $$('[data-topic]', topicEl.parentElement); const next = rows[rows.indexOf(topicEl) + (event.key === 'ArrowUp' ? -1 : 1)];
        if (next) { event.preventDefault(); if (!TS.anchor) TS.anchor = id; selectRow(L.page, next.dataset.topic, { range: true }); }
        return;
      }
      if (!event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        const rows = $$('[data-topic]', topicEl.parentElement); const i = rows.indexOf(topicEl);
        const next = rows[i + (event.key === 'ArrowUp' ? -1 : 1)]; if (next) { event.preventDefault(); next.focus(); if (next.classList.contains('ln-topic')) chooseTopic(next.dataset.topic); }
        return;
      }
    }
    const card = event.target.closest && event.target.closest('[data-ln-subject]');
    if (card && event.target === card && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      const id = card.dataset.lnSubject;
      openPage(id);
      return;
    }
    const listed = event.target.closest && event.target.closest('.ln-nav-topic');
    if (listed && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); const all = $$('.ln-nav-topic'); const to = all[all.indexOf(listed) + (event.key === 'ArrowDown' ? 1 : -1)]; if (to) to.focus(); return; }
    if (event.key === 'Escape' && event.target.matches && event.target.matches('[data-ls-input]')) return; // the Ask field blurs first
    if (event.key === 'Escape' && document.querySelector('[data-qz-host]:not([hidden])')) return; // the open Learning Cycle handles its own Escape (picker first, then the overlay)
    if (event.key === 'Escape' && !document.querySelector('.overlay:not([hidden]):not(.ln-overlay)')) {
      if (L.viewer && $('.ln-nav:not([hidden])')) { event.preventDefault(); topicsMenu(false); }
      else if (L.viewer) { event.preventDefault(); closeViewer('subject'); }
      else if (L.page && TS.sel.size) { event.preventDefault(); clearSelection(L.page); }
      else if (L.page) { event.preventDefault(); back(); }
    }
  }
  function onInput(event) {
    if (dialog && dialog.el.contains(event.target)) { $('[data-ln-error]', dialog.el).textContent = ''; event.target.classList.remove('invalid'); }
  }
  function onSubmit(event) {
    if (!event.target.matches('[data-ln-form]')) return;
    event.preventDefault(); submitDialog();
  }
  function onFocusOut(event) {
    if (event.target.dataset && event.target.dataset.lnTopicEdit && TS.editing === event.target.dataset.lnTopicEdit) finishRename(event.target, true);
  }

  function init(helpers) {
    H = helpers; if (RD) RD.init(helpers, roundHooks); if (LS) LS.init(helpers, lessonHooks); if (LAB) LAB.init(helpers, labHooks); if (HANDS) HANDS.init(helpers, handsHooks); if (TALK) TALK.init(helpers, talkHooks);
    if (window.PerflwQuiz) window.PerflwQuiz.init({ ...helpers, openSource, openStudy: id => learn(id), upload: id => upload(id), refreshPage: id => loadProgress(id) });
    document.addEventListener('click', onClick);
    document.addEventListener('dblclick', onDblClick);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', onInput);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', onDragEnd);
    document.addEventListener('dragleave', onDragLeave);
    // Office finished (or failed) a PDF copy: show it if that file is open.
    // Word's copy also brings each topic's page, so the open subject's topics reload first.
    if (api.onPreviewChanged) api.onPreviewChanged(async fileId => {
      const open = L.viewer ? L.viewer.subjectId : L.page;
      if (open && T.has(open)) await ensureTopics(open, true);
      if (PDFV) PDFV.forget(fileId);
      if (FP.has(fileId)) loadFile(fileId, true);
    });
    window.addEventListener('resize', closeMenu);
  }

  /* Sidebar / rail / search click on Learning: always the main page (subjects), never a subject page or topic
     left open. Already on Learning: repaint in place. From another view: the state is reset and go() renders it. */
  function home() {
    closeMenu(); closeDialog({ instant: true });
    const on = player(); if (on && on.playing()) on.settle(); else forgetPlayers();
    if (!L.page && !L.viewer) { if (on && visible()) window.PerflwMotion.change(paint, { kind: 'out' }); return; } // from Search while a lab or a round is open
    const id = L.page || ''; const lead = L.viewer ? null : { from: PAGE_NAME, to: pocketName(id) };
    L.page = null; L.viewer = null; TS.editing = null;
    move('out', id, lead);
  }

  window.PerflwLearning = {
    init, load, reset, render, mount, home, nextText, canPlay, loadNext, summaryText: sub => summaryText(sub),
    profile: () => L.profile,
    list: () => L.subjects.slice(),
    lab: () => toLab(), hands: () => toLab(HANDS),
    open: id => { if (subject(id)) { aimAt(id); ensureTopics(id); } }, // from Today, a shortcut or a link in a project
    /* For the companion: what is open, in words. play: the path has a round to go on with. */
    nexts: () => L.subjects.map(s => ({ id: s.id, name: s.name, next: LP.nextWords(paths.get(s.id)), empty: ['add', 'write'].includes((nextOf(s.id) || {}).kind) })), // empty: nothing to learn from yet
    where: () => {
      const on = player(); const playing = Boolean(on && on.playing()); const titleOf = (id, topicId) => { const d = topicsOf(id); const row = d && d.rows ? d.rows.find(r => r.id === topicId) : null; return row ? row.title : ''; };
      if (L.viewer) return { kind: 'study', id: L.viewer.subjectId, title: titleOf(L.viewer.subjectId, L.viewer.topicId) || 'Study page', playing };
      const s = L.page ? subject(L.page) : null; if (!s) return { kind: 'learning', title: 'Learning', playing };
      const t = L.topic === 'final' ? null : chosenTopic(s.id); return { kind: 'subject', id: s.id, title: s.name, topic: t ? t.title : '', play: canPlay(s.id) === true, playing };
    },
    openSide: () => toggleSide(true),
    toast: (text, error = false) => H.toast(text, error ? { error: true } : undefined),
    play: (id, at) => playNext(id, at),
    create: () => openDialog()
  };
})();
