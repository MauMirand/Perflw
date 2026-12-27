/* What the companion knows without any AI (ADR-033): the day, what is due, what comes next in Learning, and what it cannot do. Perflw has
   these facts, so it works the answer out itself: exact, at once, also when no AI runs. A small model got half of them wrong and said that
   it had moved a schedule. Everything this file does not recognise for sure goes to the AI. Pure, so it is tested without a window.

   data: { now, clock(minutes), events, todos, routine, tomorrow: { events, todos }, soon, study, page }
     now       minutes since midnight
     events    [{ start, end, title, place }] in minutes          todos [{ title, time (minutes or null), done }]     routine [{ title, done }]
     soon      [{ title, days, when, project, projectId }] open things with a date; days from today, negative when it has passed
     study     [{ id, name, next, empty }] subjects with the words of their next step, as Learning shows them; empty: no file or question yet
     page      { kind, id, title }
   Loaded by the renderer (window.PerflwCompanionAnswers), by the chat engine (claims) and by unit tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwCompanionAnswers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LATE = 21 * 60;  // suggestions end here …
  const NIGHT = 23 * 60; // … or here, when it is already evening
  const SLOT = 45;       // minutes for a to-do without a time
  const REST = 15;       // and what is left free after it
  const DAYS = 14;       // how far "soon" looks

  const line = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  const safe = text => line(text).replace(/([\\`*_[\]<>#|~])/g, '\\$1'); // a title is shown as it was typed, not as Markdown
  const some = (list, n = 3) => { const names = list.slice(0, n).map(safe); const more = list.length - names.length; return `${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}`; };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const inTime = minutes => (minutes < 60 ? plural(minutes, 'minute') : `${plural(Math.floor(minutes / 60), 'hour')}${minutes % 60 ? ` ${plural(minutes % 60, 'minute')}` : ''}`);
  const list = rows => rows.map(r => `- ${r}`).join('\n');

  function sortDay(d) {
    const open = d.todos.filter(t => !t.done); const byStart = (a, b) => a.start - b.start;
    return { going: d.events.filter(e => e.start <= d.now && e.end > d.now).sort(byStart), later: d.events.filter(e => e.start > d.now).sort(byStart),
      late: open.filter(t => t.time != null && t.time < d.now), timed: open.filter(t => t.time != null && t.time >= d.now).sort((a, b) => a.time - b.time), free: open.filter(t => t.time == null), routine: d.routine.filter(r => !r.done) };
  }
  const span = (d, e) => `${d.clock(e.start)} to ${d.clock(e.end)}`;

  /* The rest of the day in order. A to-do without a time gets the next free place, marked as an idea. */
  function plan(d) {
    const day = sortDay(d); const rows = []; const busy = [];
    for (const e of [...day.going, ...day.later]) { rows.push({ at: e.start, text: `**${span(d, e)}** ${safe(e.title)}${e.place ? `, ${safe(e.place)}` : ''}` }); busy.push([e.start, e.end]); }
    for (const t of day.timed) { rows.push({ at: t.time, text: `**${d.clock(t.time)}** ${safe(t.title)}` }); busy.push([t.time, t.time + SLOT]); }
    const end = d.now > LATE - 60 ? NIGHT : LATE; const left = []; let from = Math.ceil((d.now + 5) / 15) * 15; let ideas = 0;
    for (const t of [...day.late, ...day.free]) {
      for (let hit = true; hit;) { hit = false; for (const [a, b] of busy) if (from < b && from + SLOT > a) { from = Math.ceil(b / 15) * 15; hit = true; } }
      if (from + SLOT > end) { left.push(t.title); continue; }
      rows.push({ at: from, text: `**${d.clock(from)}** ${safe(t.title)} (idea)` }); ideas += 1; from += SLOT + REST;
    }
    const more = [left.length ? `No room left today for ${some(left)}. Tomorrow is fine too.` : '', day.routine.length ? `Any time: ${some(day.routine.map(r => r.title), 4)}.` : ''].filter(Boolean);
    if (!rows.length) return ['Nothing else is planned for today.', ...more].join('\n\n');
    return ['Here is the rest of your day.', list(rows.sort((a, b) => a.at - b.at).map(r => r.text)), ...more, ideas ? 'The times marked as an idea are mine. Nothing is changed in your day.' : ''].filter(Boolean).join('\n\n');
  }
  function first(d) {
    const day = sortDay(d); const next = [...day.later.map(e => ({ at: e.start, title: e.title, event: true })), ...day.timed.map(t => ({ at: t.time, title: t.title }))].sort((a, b) => a.at - b.at)[0]; const passed = d.soon.filter(s => s.days < 0); const wait = next ? next.at - d.now : Infinity;
    const free = day.late[0] ? `**${safe(day.late[0].title)}**. You planned it for ${d.clock(day.late[0].time)} and it is still open.` : passed[0] ? `**${safe(passed[0].title)}**${passed[0].project ? ` in ${safe(passed[0].project)}` : ''}. It was due on ${passed[0].when}.` : day.free[0] ? `**${safe(day.free[0].title)}**.` : '';
    const then = next ? ` ${wait <= 0 ? 'Now' : `In ${inTime(wait)}`}: ${safe(next.title)}, ${d.clock(next.at)}.` : '';
    if (day.going[0]) return `**${safe(day.going[0].title)}** goes on until ${d.clock(day.going[0].end)}. ${free ? `After that, start with ${free}` : next ? `After that: ${safe(next.title)}, ${d.clock(next.at)}.` : 'After that you are free.'}`;
    if (next && wait <= 15) return `Get ready for **${safe(next.title)}**. It ${next.event ? 'starts' : 'is planned'} ${wait <= 0 ? 'now' : `in ${inTime(wait)}`}, at ${d.clock(next.at)}.`;
    if (free) return `Start with ${free}${then}`;
    if (next) return `Nothing has to be done right now.${then}`;
    if (day.routine[0]) return `Your to-dos are done. From your routine, **${safe(day.routine[0].title)}** is still open.`;
    return 'Everything for today is done.';
  }
  /* "I have only 30 minutes": what is late or open, one thing, and what ends the time by itself. */
  function short(d, minutes) {
    const day = sortDay(d); const next = [...day.later, ...day.timed.map(t => ({ title: t.title, start: t.time }))].sort((a, b) => a.start - b.start)[0]; const one = day.late[0] || day.free[0] || day.timed[0]; const rest = day.routine.map(r => r.title);
    const pick = one ? `Take one thing: **${safe(one.title)}**.${rest.length ? ` Or something small from your routine: ${some(rest, 2)}.` : ''}` : rest.length ? `Take something small from your routine: ${some(rest, 2)}.` : 'Nothing is open today, so a short round in Learning is a good use of it.';
    return `${pick}${next && next.start - d.now < minutes ? ` You have only ${inTime(next.start - d.now)} until ${safe(next.title)}.` : ''}`;
  }
  function open(d) {
    const todos = d.todos.filter(t => !t.done).map(t => `${safe(t.title)}${t.time != null ? `, ${d.clock(t.time)}` : ''}`); const day = sortDay(d); const to = day.later.map(e => `${safe(e.title)}, ${span(d, e)}`); const rest = day.routine.map(r => safe(r.title));
    const parts = [todos.length && `To do:\n${list(todos)}`, to.length && `Still to come:\n${list(to)}`, rest.length && `Routine:\n${list(rest)}`].filter(Boolean); return parts.length ? parts.join('\n\n') : 'Nothing is open today. Everything is done.';
  }
  function tomorrow(d) {
    const rows = [...d.tomorrow.events.map(e => ({ at: e.start, text: `**${span(d, e)}** ${safe(e.title)}${e.place ? `, ${safe(e.place)}` : ''}` })), ...d.tomorrow.todos.filter(t => !t.done).map(t => ({ at: t.time == null ? 9999 : t.time, text: t.time == null ? safe(t.title) : `**${d.clock(t.time)}** ${safe(t.title)}` }))].sort((a, b) => a.at - b.at);
    return rows.length ? `Tomorrow:\n\n${list(rows.map(r => r.text))}` : 'Nothing is planned for tomorrow yet.';
  }
  const dueLine = (s, own) => `${s.days < 0 ? `Was due on ${s.when}` : s.days === 0 ? 'Today' : s.days === 1 ? 'Tomorrow' : s.when}: **${safe(s.title)}**${!own && s.project ? `, ${safe(s.project)}` : ''}`;
  function due(d) {
    const own = d.page.kind === 'project'; const rows = d.soon.filter(s => s.days <= DAYS && (!own || s.projectId === d.page.id)); if (!rows.length) return `Nothing ${own ? 'on this page ' : ''}is due in the next two weeks, as far as the dates say.`;
    return `${list(rows.slice(0, 6).map(s => dueLine(s, own)))}${rows.length > 6 ? `\n\nAnd ${rows.length - 6} more in the next two weeks.` : ''}`;
  }
  function neediest(d) {
    const rows = d.soon.filter(s => s.projectId && s.days <= DAYS); if (!rows.length) return 'No project has something due in the next two weeks, as far as the dates say.';
    const top = rows[0]; const more = rows.filter(s => s.projectId === top.projectId).length - 1; const when = top.days < 0 ? `was due on ${top.when}` : top.days === 0 ? 'is due today' : top.days === 1 ? 'is due tomorrow' : `is due on ${top.when}`;
    return `**${safe(top.project)}**. ${safe(top.title)} ${when}${more > 0 ? `, and ${more} more ${more === 1 ? 'thing has' : 'things have'} a date in the next two weeks` : ''}.`;
  }
  function study(d) {
    const all = d.study.filter(s => s.next); const rows = all.filter(s => !s.empty); if (all.length && !rows.length) return 'There is nothing to learn from yet. Add a file to a topic, and it becomes pages with questions.';
    if (d.page.kind === 'subject') { const own = all.find(s => s.id === d.page.id); return own && own.empty ? 'This subject has nothing to learn from yet. Add a file to a topic, and it becomes pages with questions.' : own ? `**${safe(own.next)}**. The card on this page starts it.` : null; }
    return rows.length ? `Your subjects go on here:\n\n${list(rows.slice(0, 6).map(s => `**${safe(s.name)}** ${safe(s.next)}`))}` : null;
  }
  const ABOUT = 'I am with you on every page. This I can do:\n\n- Plan your day, say what comes first and what is due\n- Explain the page or the text you selected, with an example or in simple words\n- Write down a to-do: “add call the registrar to tomorrow at 9 am”\n\nThe rest of my answers come from the small AI on this computer. It can be wrong, so check what matters. I cannot move, change or delete anything.';

  // ───────── what is asked
  const DAY_WORDS = '(?:today|now|right now|this (?:morning|afternoon|evening)|tonight)'; const HERE = /\b(?:here|this (?:page|topic|subject|file))\b/i;
  const ASKED = [
    ['plan', new RegExp(`^(?:can you |could you |help me )?(?:to )?(?:plan|organi[sz]e) (?:out )?(?:(?:the rest of )?my (?:day|afternoon|evening|morning)|today)(?: (?:for me|please|${DAY_WORDS}))?$`)],
    ['first', new RegExp(`^what (?:should|do|can|must) i (?:do|start with|work on)(?: (?:first|next|now|right now))+(?: (?:here|${DAY_WORDS}))?$`)],
    ['tomorrow', /^(?:what(?:'s| is) (?:due|on|planned|happening|up)(?: for)?|what do i have(?: to do)?(?: on)?|what(?:'s| is) my plan(?: for)?) tomorrow$/],
    ['short', /^i (?:only )?have (?:only |just )?(?:about )?(\d{1,3}) ?(?:minutes?|mins?)\b/],
    ['open', new RegExp(`^what(?:'s| is) (?:still )?(?:open|left|not done)(?: to do)?(?: (?:for |on )?${DAY_WORDS})?$|^what do i (?:still )?have to do(?: ${DAY_WORDS})?$`)],
    ['due', /^what(?:'s| is) (?:due|coming up)(?: (?:next|soon|this week|today))?(?: here| on this page)?$|^(?:what are )?my (?:next )?deadlines$/],
    ['neediest', /^which project needs me(?: (?:first|most|now))?$/],
    ['study', /^what (?:should|do|can) i (?:study|learn|review)(?: (?:first|next|now|today))+(?: here)?$/],
    ['about', /^(?:what can you do|who are you|help)(?: for me| here)?$/],
  ];
  const WORK = { plan, first, short, open, tomorrow, due, neediest, study, about: () => ABOUT };

  // ───────── what it cannot do
  const MOVE = /^(?:move|reschedule|postpone|shift|push|delay)\b/; const ALTER = /^(?:delete|remove|cancel|rename|edit|change|update|mark|tick|check off|untick|finish|complete|set)\b/; const MAKE = /^(?:create|make|schedule|book|add|put|set up|plan)\b/;
  const THING = /\b(?:schedules?|class(?:es)?|events?|meetings?|appointments?|calendar|to-?\s?dos?|tasks?|routine|projects?|topics?|subjects?|milestones?|deadlines?|due dates?|reminders?|alarms?|timer|theme)\b/;
  const WRITING = /\b(?:sentences?|paragraphs?|text|wording|words?|summary|answer|essay|story|poem|quiz|questions?|examples?|table|study plan)\b/;
  const WHEN = /\b(?:to|at|on|by|for|until)\s+(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|noon|midnight|today|tonight|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/;
  const bare = title => line(title).toLowerCase();
  /* "Move the study group to 6 PM", "delete my history class": nothing here may be done by an AI that only says so. → words, or null */
  function change(said, d) {
    const ask = said.replace(/^(?:hey |hi )?(?:rondo[, ]+)?(?:please |can you |could you |would you |i want you to |i need you to )*/, ''); const other = /\b(?:later|earlier|another (?:time|day)|moved|cancell?ed|shorter|longer)\b/.test(ask); const verb = MOVE.test(ask) ? 'move' : ALTER.test(ask) ? 'alter' : MAKE.test(ask) ? 'make' : /^(?:could|can|should|would) (?:the |my )/.test(said) && other ? 'ask' : ''; if (!verb || WRITING.test(ask)) return null;
    const named = rows => rows.find(r => bare(r.title).length > 2 && ask.includes(bare(r.title))); const event = named([...d.events, ...d.tomorrow.events]); const todo = named([...d.todos, ...d.tomorrow.todos, ...d.routine]); const task = named(d.soon); const known = event || todo || task;
    if (verb === 'ask' && !event) return null; if (verb === 'make' ? !(THING.test(ask) && WHEN.test(ask)) : !(known || THING.test(ask))) return null;
    const how = verb === 'make' ? 'On Today, click an hour to make a schedule. For a to-do, write “add … to today”.' : event ? `On Today, drag **${safe(event.title)}** to its new time, or click it to change or delete it.` : todo ? `On Today, click **${safe(todo.title)}** to change it, or tick it when it is done.`
      : task && task.project ? `**${safe(task.title)}** is on the page of ${safe(task.project)}. You can change it there.` : /\b(?:theme|sound)\b/.test(ask) ? 'You find that in Settings.' : 'On Today, drag a schedule to move it, or click it to change it. Tasks and topics are changed on their own page.';
    return `I cannot do that for you, and nothing was changed. ${how}`;
  }

  /* → the answer as Markdown, or null: ask the AI. selected: the student means a piece of text, so nothing here fits. */
  function answer(message, data, { selected = false } = {}) {
    const said = line(message).toLowerCase().replace(/[’]/g, "'").replace(/^(?:please )/, '').replace(/[?!. ]+$/, ''); if (!said || said.length > 200 || selected) return null;
    const d = { events: [], todos: [], routine: [], soon: [], study: [], page: {}, ...data, tomorrow: { events: [], todos: [], ...(data && data.tomorrow) } }; const hit = ASKED.find(([, words]) => words.test(said));
    if (!hit) return change(said, d); let name = hit[0];
    if (d.page.kind === 'project' && name === 'first') name = d.soon.some(s => s.projectId === d.page.id) ? 'due' : ''; // on the page of a project "next" means the project
    else if (HERE.test(said) && ['study', 'subject'].includes(d.page.kind) && name !== 'study') name = name === 'about' ? name : '';
    return name ? WORK[name](d, Number((hit[1].exec(said) || [])[1]) || 0) : null;
  }

  /* Whether an answer of the AI begins by saying that it changed something: it never can. */
  const CLAIM = /^\W*(?:(?:ok(?:ay)?|sure|done|alright|all right|got it|great|of course)\b[\s,.!:]*)?(?:i(?:['’]ve| have)?\s+)?(?:now |just |successfully )?(?:added|moved|changed|updated|deleted|removed|scheduled|rescheduled|renamed|marked)\b/i;
  const claims = text => { const said = String(text || ''); return CLAIM.test(said) && /^\W*(?:ok|sure|done|al(?:l )?right|got it|great|of course|i\b)/i.test(said); };

  return { answer, claims };
});
