'use strict';
/* One color per subject and project, the same on every page (sidebar, Today, Calendar, Learning). Pure logic: no DOM.
   A tone is a number from 1 to COUNT; styles.css turns it into colors through [data-tone="n"].
   The map { id: tone } is saved with the other interface preferences, so a color never changes once it is given. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwTones = factory();
})(globalThis, function () {
  const COUNT = 8;
  /* Any stored value → a clean map: unknown shapes and tones out of range are dropped. */
  function clean(raw) {
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [id, tone] of Object.entries(raw)) if (Number.isInteger(tone) && tone >= 1 && tone <= COUNT) out[id] = tone;
    }
    return out;
  }
  /* Gives every id without a tone the least used one (the lowest number on a tie). Returns the same map when nothing is new. */
  function assign(map, ids) {
    const fresh = [...new Set(ids)].filter(id => typeof id === 'string' && id && !(id in map));
    if (!fresh.length) return map;
    const next = { ...map };
    const used = Array(COUNT + 1).fill(0);
    for (const tone of Object.values(next)) used[tone]++;
    for (const id of fresh) {
      let best = 1;
      for (let tone = 2; tone <= COUNT; tone++) if (used[tone] < used[best]) best = tone;
      next[id] = best; used[best]++;
    }
    return next;
  }
  return Object.freeze({ COUNT, clean, assign });
});
