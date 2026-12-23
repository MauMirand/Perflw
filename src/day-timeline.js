'use strict';
/* Time on the Today and Calendar pages: the side panel's order, the hour axis, the day timeline and the sentence that
   says what is going on right now. Pure rules, shared by the renderer and the tests.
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
  /* Anytime items first (in the given order); timed items by start, then end. Each timed row says whether it opens
     a new hour (for the hour label), and nowAt is the index of the first timed row that starts after `now`
     (timed.length when all have started; -1 when `now` is null, i.e. not today). */
  function build(items = [], now = null) {
    const list = Array.isArray(items) ? items : [];
    const anytime = list.filter(i => i && i.start == null);
    const timed = list.filter(i => i && i.start != null)
      .map((item, order) => ({ item, order }))
      .sort((a, b) => a.item.start - b.item.start || (a.item.end ?? a.item.start) - (b.item.end ?? b.item.start) || a.order - b.order)
      .map(x => x.item);
    let lastHour = null;
    const rows = timed.map(item => {
      const hour = Math.floor(item.start / 60);
      const row = { item, hour, newHour: hour !== lastHour, minutes: item.end != null && item.end > item.start ? item.end - item.start : null };
      lastHour = hour;
      return row;
    });
    const nowAt = now == null ? -1 : (() => { const i = rows.findIndex(r => r.item.start > now); return i < 0 ? rows.length : i; })();
    return { anytime, rows, nowAt };
  }
  /* "45 min", "1 hr", "1 hr 30 min" */
  function duration(minutes) {
    if (!(minutes > 0)) return '';
    const h = Math.floor(minutes / 60); const m = Math.round(minutes % 60);
    return [h ? `${h} hr${h === 1 ? '' : 's'}` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
  }
  /* Time left until midnight, e.g. "14 hrs 44 min". */
  const untilEndOfDay = now => duration(Math.max(0, DAY_MIN - now)) || '0 min';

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
  /* Lanes for items that overlap: each cluster gets as many lanes as it needs. */
  function lanes(items) {
    const list = [...items].sort((a, b) => a.start - b.start || b.end - a.end).map(item => ({ item, lane: 0, lanes: 1 }));
    let cluster = []; let until = -1;
    const close = () => { const n = Math.max(1, ...cluster.map(x => x.lane + 1)); cluster.forEach(x => { x.lanes = n; }); cluster = []; };
    for (const x of list) {
      if (x.item.start >= until && cluster.length) close();
      const used = cluster.filter(y => y.item.end > x.item.start).map(y => y.lane);
      while (used.includes(x.lane)) x.lane++;
      cluster.push(x); until = Math.max(until, x.item.end);
    }
    if (cluster.length) close();
    return list;
  }
  /* The day as one line: items with a length are blocks, moments are flags. Positions are percent of the axis.
     `label(item)` gives the flag's estimated width in percent, so flags that would cover each other move one row up. */
  function dayLine(items, now = null, { from = 8, to = 20, label = () => 14 } = {}) {
    const timed = items.filter(i => i.start != null);
    const ax = axis(timed, { from, to, now });
    const blocks = lanes(timed.filter(hasLength)).map(x => ({ ...x, left: place(x.item.start, ax), width: place(x.item.end, ax) - place(x.item.start, ax),
      gone: now == null ? 0 : Math.max(0, Math.min(1, (now - x.item.start) / (x.item.end - x.item.start))), running: now != null && now >= x.item.start && now < x.item.end }));
    // A flag's label stands right of its mark, or left of it when it would run past the end of the line.
    const rows = [];
    const flags = timed.filter(i => !hasLength(i)).sort((a, b) => a.start - b.start).map(item => {
      const left = place(item.start, ax); const wide = label(item); const flip = left + wide > 100 && left - wide >= 0;
      const spot = { item, left, flip, from: flip ? left - wide : left, to: flip ? left : left + wide };
      spot.level = rows.findIndex(row => row.every(f => f.to <= spot.from || f.from >= spot.to));
      if (spot.level < 0) { spot.level = rows.length; rows.push([]); }
      rows[spot.level].push(spot);
      return spot;
    });
    return { axis: ax, blocks, flags, levels: Math.max(1, rows.length), now: now == null ? null : place(now, ax) };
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
    if (next) return { kind: 'free', item: next, title: `Free until ${clock(next.start)}`, line: `Then ${then}` };
    if (open) return { kind: 'open', item: null, title: left, line: 'Nothing else is scheduled today.' };
    if (items.length) return { kind: 'done', item: null, title: 'Everything is done for today', line: 'Nothing else is scheduled.' };
    return { kind: 'empty', item: null, title: 'Your day is open', line: 'Add a to-do below, or a schedule in Calendar.' };
  }
  return { DAY_MIN, minutesOf, build, duration, untilEndOfDay, axis, place, ticks, lanes, dayLine, inWords, rightNow };
});
