'use strict';
/* Calendar side panel ("Today's Plan") as a day timeline: pure ordering rules, shared by the renderer and the tests.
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
  return { DAY_MIN, minutesOf, build, duration, untilEndOfDay };
});
