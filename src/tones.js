'use strict';
/* One color per subject and project, the same on every page (sidebar, Today, Calendar, Learning). Pure logic: no DOM.
   A tone is a number from 1 to COUNT; styles.css turns it into colors through [data-tone="n"].
   The map { id: tone } is saved with the other interface preferences, so a color stays once it is given. Two subjects never share one
   while there are enough (ADR-024): settle() ends a repeat, and a subject that takes another one's color gives its own in return. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwTones = factory();
})(globalThis, function () {
  const NAMES = ['Orange', 'Blue', 'Teal', 'Pink', 'Yellow', 'Lime', 'Sky', 'Purple', 'Brown', 'Gray'];
  const COUNT = NAMES.length;
  const ORDER = [1, 2, 3, 8, 5, 4, 7, 6, 9, 10]; // the first ones given are the ones furthest apart
  const PICK = new RegExp(`^tone-([1-9]|${COUNT})$`);
  /* 'tone-4', chosen for one schedule → 4; anything else → 0. */
  const picked = theme => { const m = PICK.exec(theme || ''); return m ? Number(m[1]) : 0; };
  /* Any stored value → a clean map: unknown shapes and tones out of range are dropped. */
  function clean(raw) {
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [id, tone] of Object.entries(raw)) if (Number.isInteger(tone) && tone >= 1 && tone <= COUNT) out[id] = tone;
    }
    return out;
  }
  function usedBy(map, ids) {
    const used = Array(COUNT + 1).fill(0);
    for (const id of ids) if (map[id]) used[map[id]]++;
    return used;
  }
  const rarest = used => ORDER.reduce((best, tone) => (used[tone] < used[best] ? tone : best));
  const real = ids => [...new Set(ids)].filter(id => typeof id === 'string' && id);
  /* Gives every id without a tone the one its peers use least. Without peers, everything in the map counts. Returns the same map when nothing is new. */
  function assign(map, ids, peers = Object.keys(map)) {
    const fresh = real(ids).filter(id => !(id in map));
    if (!fresh.length) return map;
    const next = { ...map }; const used = usedBy(next, peers);
    for (const id of fresh) { next[id] = rarest(used); used[next[id]]++; }
    return next;
  }
  /* All subjects there are, the oldest first: each has a tone, and nobody has the tone of an older one while another tone is free. */
  function settle(map, subjects) {
    const ids = real(subjects); let next = map; const taken = new Set();
    const free = () => ORDER.find(tone => !taken.has(tone) && !ids.some(id => next[id] === tone));
    for (const id of ids) {
      if (id in next && taken.has(next[id]) && free()) next = { ...next, [id]: free() };
      if (id in next) taken.add(next[id]);
    }
    return assign(next, ids, ids);
  }
  const holder = (map, tone, subjects, id) => subjects.find(x => x !== id && map[x] === tone) || null;
  /* A subject gets the tone a person chose. The subject that had it takes the old one, so both keep a color of their own. */
  function choose(map, id, tone, subjects) {
    if (!Number.isInteger(tone) || tone < 1 || tone > COUNT || map[id] === tone) return map;
    const other = holder(map, tone, subjects, id); const next = { ...map, [id]: tone };
    if (other) { if (map[id]) next[other] = map[id]; else delete next[other]; }
    return settle(next, subjects);
  }
  return Object.freeze({ COUNT, NAMES, clean, assign, settle, choose, holder, picked });
});
