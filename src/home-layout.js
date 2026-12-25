'use strict';
/* Today page columns — in what order To do, Continue learning and Routine stand. Pure logic: no DOM.
   Loaded by the renderer (script tag → window.PerflwHomeLayout) and by the tests (require).
   A layout is a list of ids; every known column appears exactly once. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwHomeLayout = factory();
})(globalThis, function () {
  const CARDS = Object.freeze(['todo', 'learn', 'routine']);

  /* Any stored value → a valid order. Unknown ids and repeats are dropped (the first place wins) and missing columns
     return at the end. The layout of the earlier Today page ({ main, side }) had other cards, so it starts over. */
  function normalize(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const kept = list.filter((id, i) => CARDS.includes(id) && list.indexOf(id) === i);
    return [...kept, ...CARDS.filter(id => !kept.includes(id))];
  }
  /* Moves one column to a position (counted after the column is taken out). */
  function move(layout, id, index) {
    const base = normalize(layout);
    if (!CARDS.includes(id)) return base;
    const next = base.filter(x => x !== id);
    const at = Math.max(0, Math.min(next.length, Number.isFinite(index) ? Math.trunc(index) : next.length));
    next.splice(at, 0, id);
    return next;
  }
  const isDefault = layout => normalize(layout).every((id, i) => id === CARDS[i]);
  return Object.freeze({ CARDS, normalize, move, isDefault });
});
