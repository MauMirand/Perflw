'use strict';
/* What can happen to a schedule on the calendar: it moves, gets longer or shorter, repeats, and every change can be undone.
   Pure rules, shared by the renderer (window.PerflwCalendarModel) and the tests: no DOM, no storage.
   A day is 'YYYY-MM-DD' and a time is minutes since midnight, both on this computer's clock. A row is a schedule as the
   store gives it ({ id, title, starts_at, ends_at, series_id, … }); times are stored as instants. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwCalendarModel = factory();
})(globalThis, function () {
  const DAY_MIN = 24 * 60;
  const SNAP = 15;      // minutes: the step of a drag, and the shortest schedule
  const FINE = 5;       // the step with Shift held
  const MAX_REPEATS = 200;
  const pad = n => String(n).padStart(2, '0');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const isDay = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Days are counted in UTC, so a change of the clock never makes a day longer or shorter.
  const utc = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (day, n) => new Date(utc(day) + n * 86400000).toISOString().slice(0, 10);
  const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);
  const weekdayOf = day => new Date(utc(day)).getUTCDay();
  const stampOf = (day, minute) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 0, minute).toISOString(); };

  /* Where a schedule stands: its day and its minutes there. One without an end is half an hour, one past midnight ends at 12 AM. */
  function spanOf(row) {
    const s = new Date(row.starts_at); const start = s.getHours() * 60 + s.getMinutes();
    const length = row.ends_at ? Math.round((Date.parse(row.ends_at) - s.getTime()) / 60000) : 30;
    return { day: isoOf(s), start, end: clamp(start + length, start + SNAP, DAY_MIN) };
  }

  // ── dragging
  const snapTo = (minute, step = SNAP) => Math.round(minute / step) * step;
  /* The block keeps its length and stays inside the day. `minute` is where its start is dragged to. */
  function moveTo(span, minute, step = SNAP) {
    const length = span.end - span.start; const start = clamp(snapTo(minute, step), 0, DAY_MIN - length);
    return { start, end: start + length };
  }
  /* One end follows the pointer, the other stays. */
  function resizeTo(span, edge, minute, step = SNAP) {
    const at = snapTo(minute, step);
    return edge === 'start' ? { start: clamp(at, 0, span.end - SNAP), end: span.end } : { start: span.start, end: clamp(at, span.start + SNAP, DAY_MIN) };
  }
  /* A new schedule drawn from `from` to `to`, in either direction, from step to step. */
  function drawn(from, to, step = SNAP) {
    const start = Math.floor(Math.min(from, to) / step) * step; const end = Math.ceil(Math.max(from, to) / step) * step;
    return { start, end: Math.min(DAY_MIN, Math.max(end, start + SNAP)) };
  }
  /* The stored times for a new place. A schedule without an end stays one, and one that runs past midnight keeps its real
     length, unless its length is what changed. */
  function timesFor(row, { day, start, end }) {
    const old = spanOf(row); const startsAt = stampOf(day, start); const same = end - start === old.end - old.start;
    if (same && !row.ends_at) return { starts_at: startsAt, ends_at: null };
    if (same && old.end === DAY_MIN) return { starts_at: startsAt, ends_at: new Date(Date.parse(startsAt) + Date.parse(row.ends_at) - Date.parse(row.starts_at)).toISOString() };
    return { starts_at: startsAt, ends_at: stampOf(day, end) };
  }
  /* The schedules of a day that would run at the same time. */
  const overlapping = (rows, { day, start, end }, except = []) => rows.filter(r => {
    if (except.includes(r.id)) return false;
    const s = spanOf(r); return s.day === day && s.start < end && s.end > start;
  });

  // ── repeating
  /* Rules a person can choose. `until` is the day the panel starts with. */
  const RULES = [
    { id: '', label: 'Does not repeat' },
    { id: 'day', label: 'Every day', weeks: 4 },
    { id: 'weekday', label: 'Every weekday', weeks: 8 },
    { id: 'week', label: 'Every week', weeks: 16 },
    { id: 'weeks2', label: 'Every 2 weeks', weeks: 16 },
    { id: 'month', label: 'Every month', weeks: 52 }
  ];
  const untilFor = (rule, day) => addDays(day, 7 * ((RULES.find(r => r.id === rule) || {}).weeks || 0));
  /* The days of a repeating schedule, its own day first. `days` are the weekdays (0 is Sunday) of a weekly one, so that a class on
     Monday, Wednesday and Friday is one schedule. A month without the date (the 31st) is left out. */
  function repeatDays(day, { every = '', days = [], until = '' } = {}) {
    if (!isDay(day)) return [];
    if (!every || !isDay(until) || until <= day) return [day];
    const out = [day]; const add = d => { if (d > day && d <= until && out.length < MAX_REPEATS) out.push(d); };
    if (every === 'month') {
      const [y, m, d] = day.split('-').map(Number);
      for (let n = 1; n <= 240; n++) {
        const first = new Date(Date.UTC(y, m - 1 + n, 1)); const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d));
        if (first.toISOString().slice(0, 10) > until) break;
        if (next.getUTCMonth() === first.getUTCMonth()) add(next.toISOString().slice(0, 10));
      }
      return out;
    }
    const wanted = every === 'weekday' ? [1, 2, 3, 4, 5] : every === 'day' ? [0, 1, 2, 3, 4, 5, 6] : days.length ? days : [weekdayOf(day)];
    const monday = addDays(day, -((weekdayOf(day) + 6) % 7)); const step = every === 'weeks2' ? 2 : 1;
    for (let d = addDays(day, 1); d <= until && out.length < MAX_REPEATS; d = addDays(d, 1)) {
      if (wanted.includes(weekdayOf(d)) && Math.floor(daysBetween(monday, d) / 7) % step === 0) add(d);
    }
    return out;
  }
  /* The rows of one repeating schedule that a change reaches: 'one', 'later' (this one and those after it) or 'all'. */
  function reach(rows, row, scope) {
    if (!row.series_id || scope === 'one') return [row];
    const mine = rows.filter(r => r.series_id === row.series_id);
    return scope === 'all' ? mine : mine.filter(r => r.starts_at >= row.starts_at);
  }
  /* The same move for the others of a series: as many days on as this one went, at the same time of day. */
  function follow(row, before, after) {
    const was = spanOf(row); const day = addDays(was.day, daysBetween(before.day, after.day));
    return timesFor(row, { day, start: after.start, end: after.end });
  }

  // ── undo
  /* Steps back and forward. A step is { undo, redo }, two functions that each return a promise. Steps run one after another, and
     one that fails leaves the list as it was. `key` joins quick presses (four times the right arrow) into one step. */
  function createHistory({ limit = 60, now = () => Date.now(), joinMs = 1500 } = {}) {
    let past = []; let future = []; let line = Promise.resolve();
    const queue = work => { const run = line.then(work); line = run.catch(() => {}); return run; };
    const turn = (from, to, way) => queue(async () => {
      const step = from().pop(); if (!step) return null;
      try { await step[way](); } catch (error) { from().push(step); throw error; }
      step.at = 0; to().push(step); return step;
    });
    return {
      push(step) {
        const last = past[past.length - 1]; const at = now(); future = [];
        if (step.key && last && last.key === step.key && at - last.at < joinMs) { last.redo = step.redo; last.at = at; return last; }
        const entry = { ...step, at }; past.push(entry); if (past.length > limit) past = past.slice(-limit); return entry;
      },
      undo: () => turn(() => past, () => future, 'undo'),
      redo: () => turn(() => future, () => past, 'redo'),
      canUndo: () => past.length > 0, canRedo: () => future.length > 0,
      /* Is this the last thing that happened? Only then may its message still offer to undo it. */
      isLast: step => past[past.length - 1] === step,
      clear() { past = []; future = []; }
    };
  }

  return { DAY_MIN, SNAP, FINE, MAX_REPEATS, RULES, isDay, addDays, daysBetween, weekdayOf, stampOf, spanOf, snapTo, moveTo, resizeTo, drawn, timesFor, overlapping, untilFor, repeatDays, reach, follow, createHistory };
});
