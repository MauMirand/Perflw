'use strict';
/* The three cards under the day (To do, Continue learning, Routine) and the To do column of the week.
   Only HTML from what renderer.js hands over; the clicks, the lists and the dragging stay in renderer.js and calendar-drag.js. */
(function () {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // First steps for a routine that is still empty: one click adds one.
  const STEPS = ['Review yesterday’s notes', 'Plan tomorrow', '30 minute walk', 'Read 10 pages', 'Tidy my desk', 'Drink water'];
  let T = null; // renderer.js: icon, dot, tile, toneOf, todosFor, todoRow, routine, routineDone, subjects, nextText, canPlay, learning, dayName, longDate
  const count = (done, total) => (total ? `<span class="t-count">${done} of ${total}</span>` : '');
  const meter = (id, done, total) => `<span class="t-meter" aria-hidden="true"><i data-bar="today:${id}" data-pct="${total ? Math.round(done / total * 100) : 0}"></i></span>`;
  const card = (id, title, extra, body, { open = '', today = true } = {}) => `<section class="t-card" data-card="${id}" aria-label="${title}">
        <header class="t-card-head">${today ? `<button class="t-grip" type="button" data-action="home-grip" data-id="${id}" aria-label="Move ${title} column" aria-describedby="home-move-hint">${T.icon('grip')}</button>` : ''}<h2>${open ? `<button class="t-open" type="button" data-go="${open}">${title}${T.icon('right')}</button>` : title}</h2>${extra}</header>${body}</section>`;
  const add = (form, id, words, label) => `<form class="t-add" data-form="${form}" aria-label="${label}"><span class="t-add-ic" aria-hidden="true">${T.icon('plus')}</span><input class="t-add-input" id="${id}" name="text" maxlength="500" placeholder="${words}" autocomplete="off" aria-label="${label}"></form>`;

  /* What is planned on the days after this one, for a day with nothing left to do. */
  function ahead(day) {
    const rows = [];
    for (let i = 1; i <= 7 && rows.length < 3; i++) { const next = T.addDays(day, i); for (const r of T.todosFor(next)) if (!r.done && rows.length < 3) rows.push({ day: next, r }); }
    return rows;
  }
  function todo(day, today) {
    const rows = T.todosFor(day); const ticks = rows.filter(r => r.tick); const done = ticks.filter(r => r.done).length; const open = rows.length > done; const next = open ? [] : ahead(day);
    return card('todo', 'To do', count(done, ticks.length), `${ticks.length ? meter('todo', done, ticks.length) : ''}
          <ul class="t-todos">${rows.map(T.todoRow).join('')}</ul>
          ${open ? '' : `<p class="t-empty">${rows.length ? 'Everything here is done.' : 'Nothing to do yet.'}</p>`}
          ${next.length ? `<div class="t-ahead"><h3>Coming up</h3>${next.map(x => `<button type="button" data-action="open-day" data-day="${x.day}"><span>${esc(x.r.title)}</span><small>${esc(T.dayName(x.day))}</small></button>`).join('')}</div>` : ''}
          ${add('home-plan', 'home-plan-input', today ? 'Add to today' : 'Add a to-do', `Add a to-do for ${today ? 'today' : esc(T.longDate(day))}`)}`, { today });
  }
  /* The last three subjects. One that can be played leads: a subject without questions has nothing to continue. */
  function subjectsHtml() {
    const list = T.subjects(); if (!list.length) return '';
    if (T.canPlay(list[0].id) === false) { const at = list.findIndex(s => T.canPlay(s.id)); if (at > 0) list.unshift(...list.splice(at, 1)); }
    const words = s => `<strong>${esc(s.name)}</strong><small data-ln-next="${esc(s.id)}">${esc(T.nextText(s.id))}</small>`;
    const row = s => `<li><button class="t-next-row" type="button" data-action="home-subject" data-id="${esc(s.id)}">${T.tile(s)}<span class="t-next-main">${words(s)}</span>${T.icon('right')}</button></li>`;
    const first = s => `<li class="t-next-first" data-tone="${T.toneOf(s.id)}"><button class="t-next-row" type="button" data-action="home-subject" data-id="${esc(s.id)}"><span class="t-next-main">${words(s)}</span></button><button class="t-play" type="button" data-action="home-play" data-id="${esc(s.id)}" aria-label="${T.canPlay(s.id) === false ? 'Open' : 'Play a round of'} ${esc(s.name)}">${T.canPlay(s.id) === false ? 'Open' : `${T.icon('play')}Play`}</button></li>`;
    return first(list[0]) + list.slice(1).map(row).join('');
  }
  /* What comes next is known a moment after Today is shown. The card changes only if another subject leads then. */
  function relearn() {
    const box = document.querySelector('.t-next'); if (!box) return;
    const html = subjectsHtml(); const made = document.createElement('ul'); made.innerHTML = html; const lead = ul => { const b = ul.querySelector('.t-play'); return b ? b.dataset.id + b.textContent : ''; };
    if (lead(made) !== lead(box)) box.replaceChildren(...made.children);
  }
  function learn() {
    const list = subjectsHtml();
    return card('learn', 'Continue learning', '', list ? `<ul class="t-next">${list}</ul>${T.moreSubjects()}`
      : `<p class="t-empty">Add a file of a subject, and Perflw turns it into short rounds of questions.</p><button class="t-start" type="button" data-action="new" data-value="learning">${T.icon('plus')}Add a subject</button>`, { open: 'learning' });
  }
  function routine() {
    const list = T.routine(); const done = list.filter(T.routineDone).length; const left = STEPS.filter(s => !list.some(r => r.text === s));
    return card('routine', 'Routine', count(done, list.length), `${list.length ? `${meter('routine', done, list.length)}<ul class="t-todos">${list.map(r => `<li class="t-todo${T.routineDone(r) ? ' done' : ''}" data-id="${r.id}" data-flip="${r.id}">
          <input type="checkbox" class="check" data-action="toggle-routine" data-id="${r.id}" aria-label="Mark “${esc(r.text)}” done" ${T.routineDone(r) ? 'checked' : ''}><span class="t-todo-text">${esc(r.text)}</span></li>`).join('')}</ul>`
      : '<p class="t-empty">Small things you do every day. They come back each morning.</p>'}
          ${list.length < 3 ? `<div class="t-steps" role="group" aria-label="Ideas for your routine">${left.slice(0, 6 - list.length).map(s => `<button type="button" data-action="routine-step" data-value="${esc(s)}">${T.icon('plus')}${esc(s)}</button>`).join('')}</div>` : ''}
          ${add('home-routine', 'home-routine-input', 'Add a daily step', 'Add a step to your routine')}`, { open: 'routine' });
  }
  const CARDS = { todo, learn, routine };
  const columns = (order, day) => order.map(id => CARDS[id](day, true)).join('');

  /* One day of the week in the To do column: up to two lines, the first things that are still open, and a way to add one. */
  function weekCell(day, adding) {
    const all = T.todosFor(day); const open = all.filter(r => !r.done); const list = open.length ? open : all; const shown = list.slice(0, list.length > 2 ? 1 : 2); const more = list.length - shown.length;
    const line = r => {
      const box = r.tick ? `<input type="checkbox" class="check" ${r.entry ? `data-action="toggle-linked" data-kind="${r.entry.kind}"` : 'data-action="toggle-plan"'} data-id="${esc(r.id)}" aria-label="Mark “${esc(r.title)}” done" ${r.done ? 'checked' : ''}>` : `<span class="wk-mark" aria-hidden="true">${T.icon('calendar')}</span>`;
      const does = r.plan ? `data-action="chip" data-id="${esc(r.id)}" data-day="${day}" title="${esc(`${r.title}${r.time ? `, ${T.fmtTime(r.time)}` : ''}`)}"` : `data-action="open-project" data-id="${esc(r.entry.projectId)}" title="${esc(`${T.kindName(r.entry.kind)}, ${r.entry.project}`)}"`;
      return `<div class="wk-todo${r.done ? ' done' : ''}">${box}<span class="event-chip${r.plan ? '' : ' linked'}${r.done ? ' done' : ''}" role="button" tabindex="0" data-todo="${esc(r.id)}" ${does}>${r.plan ? '' : T.dot(r.entry.projectId)}${esc(r.title)}</span></div>`;
    };
    const name = esc(T.longDate(day));
    return `<div class="wk-tasks${list.length ? '' : ' none'}">${shown.map(line).join('')}
        ${adding ? `<form class="wk-add-form" data-form="week-plan" data-day="${day}"><input class="t-add-input" id="week-plan-input" name="text" maxlength="500" placeholder="To do" autocomplete="off" aria-label="Add a to-do on ${name}"></form>`
          : more > 0 ? `<button class="wk-more" type="button" data-action="open-day" data-day="${day}" aria-label="${more} more on ${name}">${more} more</button>` : ''}
        ${adding ? '' : `<button class="wk-add" type="button" data-action="week-add" data-day="${day}" aria-label="Add a to-do on ${name}" title="Add a to-do">${T.icon('plus')}${list.length ? '' : '<span>Add</span>'}</button>`}</div>`;
  }
  function weekHead(days) {
    const ticks = days.flatMap(d => T.todosFor(d)).filter(r => r.tick); const done = ticks.filter(r => r.done).length;
    return `<span class="wk-todo-head"><strong>To do</strong>${count(done, ticks.length)}</span>`;
  }
  window.PerflwTodayCards = { init: tools => { T = tools; }, columns, todo, relearn, weekCell, weekHead };
})();
