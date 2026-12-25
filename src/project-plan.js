'use strict';
/* What a project page works out by itself: the stage of each task, what comes next, the days left, the timeline, free time for
   work on Today, and pages to start from. Pure logic: no DOM, no storage (tests load it with require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./project-model'));
  else root.PerflwProjectPlan = factory(root.PerflwProjectModel);
})(globalThis, function (M) {
  // ───────── days, as YYYY-MM-DD in local time
  const dateOf = day => { const [y, m, d] = String(day).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (day, n) => { const d = dateOf(day); d.setDate(d.getDate() + n); return M.localDay(d); };
  const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
  const ymd = day => { const [y, m, d] = String(day).split('-').map(Number); return [y, m - 1, d]; };
  /* How far away a day is, in words: "today", "in 12 days", "3 days late". */
  function away(day, today) {
    const n = daysBetween(today, day);
    if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return '1 day late';
    return n < 0 ? `${-n} days late` : n < 21 ? `in ${n} days` : `in ${Math.round(n / 7)} weeks`;
  }

  // ───────── stages: a task that has a start is being worked on
  const STAGES = Object.freeze([['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']]);
  const stageOf = task => (task.completed_at ? 'done' : task.started_at ? 'doing' : 'todo');
  function board(tasks, events, today) {
    const stage = new Map((tasks || []).map(t => [t.id, stageOf(t)])); const cards = M.todoCards(tasks, events, { today });
    return STAGES.map(([id, label]) => ({ id, label, cards: cards.filter(c => stage.get(c.id) === id) }));
  }
  /* The one task to do next: the earliest due date first, then what is already started, then the priority. */
  function nextTask(tasks, today) {
    const doing = new Set((tasks || []).filter(t => stageOf(t) === 'doing').map(t => t.id)); const open = M.todoCards(tasks, [], { hideDone: true, today });
    const far = '9999-99-99'; const rank = { high: 0, normal: 1, low: 2 };
    return open.sort((a, b) => (a.day || far).localeCompare(b.day || far) || Number(doing.has(b.id)) - Number(doing.has(a.id)) || rank[a.priority] - rank[b.priority])[0] || null;
  }

  // ───────── the timeline: every dated thing of the project from left to right
  function timeline({ tasks = [], milestones = [], events = [], deadline = '', today }) {
    const rows = []; const loose = []; const first = new Map();
    for (const e of events) if (e.task_id) { const day = M.localDay(e.starts_at); if (!first.has(e.task_id) || day < first.get(e.task_id)) first.set(e.task_id, day); }
    for (const t of tasks) {
      const day = t.due_at ? M.localDay(t.due_at) : null; const stage = stageOf(t); if (!day) { if (stage !== 'done') loose.push({ id: t.id, title: t.title }); continue; }
      const starts = [t.started_at ? M.localDay(t.started_at) : null, first.get(t.id)].filter(Boolean).sort()[0];
      rows.push({ kind: 'task', id: t.id, title: t.title, from: starts && starts < day ? starts : day, to: day, stage, priority: M.priorityOf(t.priority), late: stage !== 'done' && day < today });
    }
    for (const m of milestones) { const day = M.localDay(m.due_at); if (day) rows.push({ kind: 'milestone', id: m.id, title: m.title, from: day, to: day, stage: m.completed_at ? 'done' : 'todo', late: !m.completed_at && day < today }); }
    const meetings = new Map(); // schedules that belong to no task: the same name again and again is one row
    for (const e of events) { if (e.task_id) continue; const day = M.localDay(e.starts_at); if (!day) continue; const key = e.title.trim().toLowerCase(); if (!meetings.has(key)) meetings.set(key, { kind: 'schedule', id: e.id, title: e.title, days: [] }); meetings.get(key).days.push({ id: e.id, day, time: M.localTime(e.starts_at) }); }
    for (const row of meetings.values()) { row.days.sort((a, b) => a.day.localeCompare(b.day)); rows.push({ ...row, from: row.days[0].day, to: row.days[row.days.length - 1].day }); }
    const all = [today, ...rows.flatMap(r => [r.from, r.to]), ...(deadline ? [deadline] : [])].sort();
    const from = addDays(all[0] < addDays(today, -60) ? addDays(today, -60) : all[0], -2); const last = addDays(all[all.length - 1] < addDays(today, 14) ? addDays(today, 14) : all[all.length - 1], 3);
    const days = Math.min(730, daysBetween(from, last) + 1); const at = day => Math.max(0, Math.min(days - 1, daysBetween(from, day)));
    const weeks = []; for (let i = 0; i < days; i++) { const d = dateOf(addDays(from, i)); if (d.getDay() === 1) weeks.push({ at: i, day: M.localDay(d) }); }
    rows.sort((a, b) => a.to.localeCompare(b.to) || a.from.localeCompare(b.from) || a.title.localeCompare(b.title));
    return { from, days, weeks, today: at(today), deadline: deadline ? at(deadline) : null, loose, rows: rows.map(r => ({ ...r, start: at(r.from), end: at(r.to), ...(r.days ? { days: r.days.map(d => ({ ...d, at: at(d.day) })) } : {}) })) };
  }

  // ───────── free time
  const DAY = Object.freeze({ start: 8 * 60, end: 21 * 60 }); const STEP = 15;
  const busyOf = events => (events || []).map(e => { const from = Date.parse(e.starts_at); const to = e.ends_at ? Date.parse(e.ends_at) : from + 1800000; return [from, Math.max(to, from + 900000)]; }).filter(([from]) => Number.isFinite(from)).sort((a, b) => a[0] - b[0]);
  /* The free stretches of one day between the hours, not before `now`: [[from, to]] in milliseconds. */
  function gapsOn(day, busy, now, hours = DAY) {
    const [y, m, d] = ymd(day); const open = new Date(y, m, d, 0, hours.start).getTime(); const close = new Date(y, m, d, 0, hours.end).getTime(); const step = STEP * 60000;
    let at = Math.max(open, Math.ceil(now / step) * step); const out = [];
    for (const [from, to] of busy) { if (to <= at) continue; if (from >= close) break; if (from > at) out.push([at, from]); at = Math.max(at, Math.ceil(to / step) * step); }
    if (at < close) out.push([at, close]); return out;
  }
  const cap = (until, now) => { const today = M.localDay(new Date(now)); return !until || until < today ? addDays(today, 14) : until; };
  /* Up to `limit` free times of `minutes`, up to and including the day `until`: at most one in the morning, afternoon and evening of a day. */
  function freeTimes({ events = [], now = Date.now(), until = null, minutes = 60, limit = 4, hours = DAY } = {}) {
    const busy = busyOf(events); const last = cap(until, now); const length = minutes * 60000; const out = [];
    for (let day = M.localDay(new Date(now)); day <= last && out.length < limit; day = addDays(day, 1)) {
      const [y, m, d] = ymd(day); const taken = new Set();
      for (const [from, to] of gapsOn(day, busy, now, hours)) for (const [part, open, close] of [['morning', 0, 12], ['afternoon', 12, 17], ['evening', 17, 24]]) {
        const start = Math.max(from, new Date(y, m, d, open).getTime()); if (taken.has(part) || start >= new Date(y, m, d, close).getTime() || start + length > to) continue;
        taken.add(part); out.push({ start, end: start + length, day }); if (out.length >= limit) return out;
      }
    }
    return out;
  }
  /* A time for every open task that has none yet, in the order the tasks are due, at most `perDay` a day. The work is spread out:
     a task is planned from the day the one before it is due. A task that finds no room before its due date gets the next free
     time and is marked late. */
  function planAll({ tasks = [], events = [], projectEvents = events, now = Date.now(), minutes = 60, perDay = 2, hours = DAY } = {}) {
    const today = M.localDay(new Date(now)); const ahead = new Set(projectEvents.filter(e => e.task_id && Date.parse(e.ends_at || e.starts_at) > now).map(e => e.task_id));
    const open = M.todoCards(tasks.filter(t => !ahead.has(t.id)), [], { hideDone: true, today }); const busy = busyOf(events); const length = minutes * 60000; const used = new Map(); const out = [];
    const search = (from, to, full = false) => {
      for (let day = from; day <= to; day = addDays(day, 1)) {
        if (!full && (used.get(day) || 0) >= perDay) continue;
        const gap = gapsOn(day, busy, now, hours).find(([a, b]) => b - a >= length); if (gap) return { start: gap[0], end: gap[0] + length, day };
      }
      return null;
    };
    let before = today; // the day the task before this one is due
    for (const card of open) {
      const due = card.day && card.day >= today ? card.day : null; const far = addDays(due || today, 60);
      const slot = due ? search(before < due ? before : due, due) || search(today, due) || search(today, due, true) || search(due, far) : search(today, far); if (due) before = due;
      if (!slot) continue;
      busy.push([slot.start, slot.end + 15 * 60000]); busy.sort((a, b) => a[0] - b[0]); used.set(slot.day, (used.get(slot.day) || 0) + 1); // a short break before the next one
      out.push({ id: card.id, title: card.title, due: card.day, late: !!(card.day && slot.day > card.day), ...slot });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  // ───────── pages to start from. `at` is how much of the time until the deadline is over: 0 is today, 1 is the deadline.
  const TEMPLATES = Object.freeze([
    { id: 'essay', icon: '📝', name: 'Essay', about: 'Question, sources, outline and draft', days: 14,
      page: '## The question\nWhat do I have to answer, in one sentence?\n\n## My answer\n> 📌 Write your thesis here. Every paragraph below has to support it.\n\n## Sources\n| Source | What it says | Where I use it |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n\n## Outline\n1. Introduction\n2. First point\n    1. Evidence\n    2. What it shows\n3. Second point\n4. Conclusion\n\n## Before I hand it in\n- [ ] Every claim has a source\n- [ ] The citation style matches the instructions\n- [ ] I read it aloud once',
      tasks: [['Choose the question', 0.05, 'high'], ['Find five sources', 0.25], ['Write the outline', 0.4, 'high'], ['Write the first draft', 0.7, 'high'], ['Revise the argument', 0.85], ['Check citations and hand in', 1, 'high']] },
    { id: 'group', icon: '🤝', name: 'Group project', about: 'Who does what, meetings and decisions', days: 28,
      page: '## What we have to deliver\nCopy the instructions here, so nobody has to look for them.\n\n## Who does what\n| Name | Part | Ready by |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n|  |  |  |\n\n## Meeting notes\n- Date and who was there\n- What we decided\n- Who does what until next time\n\n## Decisions\n> ✅ One line for each decision, with the date.\n\n## Open questions\n- [ ] ',
      tasks: [['Read the instructions together and split the parts', 0.05, 'high'], ['First version of every part', 0.4, 'high'], ['Put the parts together', 0.65], ['Everyone reads the whole thing', 0.8], ['Last corrections', 0.92], ['Hand in', 1, 'high']] },
    { id: 'lab', icon: '🧪', name: 'Lab report', about: 'Method, results and discussion', days: 7,
      page: '## Aim\nWhat does the experiment test?\n\n## Hypothesis\nWhat do I expect, and why?\n\n## Method\n1. \n\n## Results\n| Trial | Measured | Unit |\n| --- | --- | --- |\n| 1 |  |  |\n| 2 |  |  |\n| 3 |  |  |\n\n## Discussion\n- What do the results show?\n- What could have gone wrong?\n- What would I change next time?\n\n## References\n- ',
      tasks: [['Write up the method', 0.15], ['Put the results in tables and graphs', 0.4, 'high'], ['Write the discussion', 0.7, 'high'], ['Check units, labels and references', 0.9], ['Hand in', 1, 'high']] },
    { id: 'exam', icon: '🎯', name: 'Exam', about: 'Topics, weak spots and practice', days: 14,
      page: '## About the exam\nDate, room, length, what is allowed.\n\n## Topics\n| Topic | How well I know it | What to do |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n|  |  |  |\n\n## Hard questions\n- Write down every question you got wrong, and the right answer.\n\n## The day before\n- [ ] Short look at the hard questions\n- [ ] Pack what I need\n- [ ] Sleep early',
      tasks: [['List every topic of the exam', 0.05, 'high'], ['Study the weakest topics', 0.35, 'high'], ['Practice test without notes', 0.55, 'high'], ['Go over the mistakes', 0.7], ['Second practice test', 0.85], ['Short review', 0.96]] },
    { id: 'talk', icon: '🎤', name: 'Presentation', about: 'Message, slides and rehearsal', days: 10,
      page: '## The one message\n> 📌 What should people remember tomorrow?\n\n## The audience\nWho listens, and what do they know already?\n\n## Slides\n1. Opening: a question or a short story\n2. The problem\n3. The main point\n4. An example\n5. What to remember\n\n## Questions people may ask\n- \n\n## Before the talk\n- [ ] It fits the time\n- [ ] The slides open on the computer there',
      tasks: [['Decide on the one message', 0.1, 'high'], ['Write the slides', 0.45, 'high'], ['Rehearse once with a timer', 0.7, 'high'], ['Fix what did not work', 0.85], ['Rehearse the whole talk', 0.95]] }
  ].map(t => Object.freeze({ ...t, tasks: Object.freeze(t.tasks.map(([title, at, priority]) => Object.freeze({ title, at, priority: priority || 'normal' }))) })));
  const template = id => TEMPLATES.find(t => t.id === id) || null;
  /* The tasks of a template with their days, counted back from the deadline. With little time left, they move closer together. */
  function templateTasks(id, today, deadline) {
    const t = template(id); if (!t) return []; const total = Math.max(0, daysBetween(today, deadline));
    return t.tasks.map(task => ({ title: task.title, priority: task.priority, day: addDays(today, Math.min(total, Math.round(total * task.at))) }));
  }

  return Object.freeze({ addDays, daysBetween, away, STAGES, stageOf, board, nextTask, timeline, freeTimes, planAll, TEMPLATES, template, templateTasks });
});
