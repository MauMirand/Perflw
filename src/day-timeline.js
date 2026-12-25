'use strict';
/* Time on the Today page: the hours a line shows, where a minute stands on it and the sentence that says what is going on
   right now. Pure rules, shared by the renderer and the tests.
   Items carry minutes since midnight: start (null = anytime), end (null = a point in time). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwDayTimeline = factory();
})(globalThis, function () {
  const DAY_MIN = 24 * 60;
  const minutesOf = hhmm => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
    if (!m) return null;
    const v = Number(m[1]) * 60 + Number(m[2]);
    return v >= 0 && v < DAY_MIN ? v : null;
  };
  const hasLength = i => i.end != null && i.end > i.start;
  /* Whole hours to show so that every item fits: `from` to `to` (hours) unless something lies outside them. */
  function axis(items, { from = 8, to = 20, now = null } = {}) {
    let a = from * 60; let b = to * 60;
    for (const i of items) { if (i.start == null) continue; a = Math.min(a, i.start); b = Math.max(b, hasLength(i) ? i.end : i.start + 30); }
    if (now != null) { a = Math.min(a, now); b = Math.max(b, now + 30); }
    return { from: Math.floor(a / 60), to: Math.min(24, Math.ceil(b / 60)) };
  }
  const place = (minute, ax) => (minute - ax.from * 60) / ((ax.to - ax.from) * 60) * 100;
  /* Hour labels: every hour, or every second or third one when there are more hours than `room` labels. */
  function ticks(ax, room = 12) {
    const step = [1, 2, 3, 4].find(n => (ax.to - ax.from) / n <= room) || 6;
    const out = [];
    for (let h = ax.from; h < ax.to; h++) if (h % step === (step > 1 && ax.from % 2 ? 1 % step : 0)) out.push({ hour: h, at: place(h * 60, ax) });
    return out;
  }
  const inWords = minutes => {
    const m = Math.max(1, Math.round(minutes)); const h = Math.floor(m / 60); const r = m % 60;
    return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', r ? `${r} minute${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
  };
  /* What is going on now and what comes next. Items: { title, start, end, done }. `open` is how many to-dos are left today.
     kind: running (item = the schedule), soon (item starts within the hour), free (item starts later), open, done, empty. */
  function rightNow(items, now, { open = 0, clock = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` } = {}) {
    const timed = items.filter(i => i.start != null && !i.done).sort((a, b) => a.start - b.start);
    const running = timed.filter(i => hasLength(i) && now >= i.start && now < i.end).sort((a, b) => a.end - b.end)[0] || null;
    const next = timed.find(i => i.start > now && i !== running) || null;
    const verb = i => (hasLength(i) ? 'starts' : 'is planned');
    const then = next ? `${next.title} ${verb(next)} at ${clock(next.start)}.` : '';
    const left = open ? `${open} thing${open === 1 ? '' : 's'} left to do` : '';
    if (running) return { kind: 'running', item: running, title: `${inWords(running.end - now)} left of ${running.title}`, line: then ? `Then ${then}` : left ? `${left[0].toUpperCase()}${left.slice(1)} today.` : 'Nothing scheduled after it.' };
    if (next && next.start - now <= 60) return { kind: 'soon', item: next, title: `${next.title} ${hasLength(next) ? 'starts ' : ''}in ${inWords(next.start - now)}`, line: left ? `${left[0].toUpperCase()}${left.slice(1)} today.` : 'Everything else is done.' };
    if (next) return { kind: 'free', item: next, title: `Free until ${clock(next.start)}`, line: `Then ${next.title}.` };
    if (open) return { kind: 'open', item: null, title: left, line: 'Nothing else is scheduled today.' };
    if (items.length) return { kind: 'done', item: null, title: 'Everything is done for today', line: 'Nothing else is scheduled.' };
    return { kind: 'empty', item: null, title: 'Your day is open', line: 'Add a to-do below, or click an hour for a schedule.' };
  }
  return { minutesOf, axis, place, ticks, inWords, rightNow };
});
