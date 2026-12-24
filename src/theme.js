'use strict';
/* The color theme of this computer. The choice is part of the interface settings (localStorage), and this file is the first script of
   the page, so the window opens in the right colors. themes.css holds the colors; the list below holds names and order.

   Loaded by the page (window.PerflwTheme) and by unit tests (require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PerflwTheme = api; api.apply(api.saved()); }
})(typeof self !== 'undefined' ? self : this, function () {
  const PREFS_KEY = 'perflw-ui-v2';
  const LIST = [
    { id: 'black', name: 'Black', mode: 'dark' },
    { id: 'midnight', name: 'Midnight', mode: 'dark' },
    { id: 'forest', name: 'Forest', mode: 'dark' },
    { id: 'daylight', name: 'Daylight', mode: 'light' },
    { id: 'paper', name: 'Paper', mode: 'light' }
  ];
  const find = id => LIST.find(t => t.id === id) || LIST[0];
  const clean = id => find(id).id;
  function saved(storage = globalThis.localStorage) {
    try { return clean(JSON.parse(storage.getItem(PREFS_KEY) || '{}').theme); } catch { return LIST[0].id; }
  }
  function apply(id, el = document.documentElement) {
    const theme = find(id);
    el.dataset.theme = theme.id; el.dataset.mode = theme.mode;
    return theme;
  }
  return { PREFS_KEY, LIST, clean, saved, apply };
});
