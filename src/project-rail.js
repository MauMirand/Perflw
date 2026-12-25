'use strict';
/* The side of a project page: the tasks (To Do) and, under them, the headings of the page to jump to. One button hides the side, so
   the page gets the whole width. projects.js hands over its tools in init() and draws the tasks. */
(function () {
  const M = window.PerflwProjectModel; if (!M) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'perflw-project-side'; const LEVEL = { h1: 1, h2: 2, h3: 3 };
  const SIGN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.4"/><path d="M12.5 4v12"/></svg>';
  let C = null; let timer = 0; let frame = 0; let still = 0;
  const shown = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
  /* The headings of a page. With fewer than two there is nothing to jump between. */
  function headings(page) {
    const list = page.blocks.filter(b => LEVEL[b.type]).map(b => ({ id: b.id, level: LEVEL[b.type], text: M.richOf(b).text.trim() })).filter(h => h.text);
    if (list.length < 2) return [];
    const top = Math.min(...list.map(h => h.level)); return list.map(h => ({ ...h, level: h.level - top }));
  }
  function outlineHtml(page) {
    const list = headings(page);
    return `<nav class="pj-outline" aria-label="On this page"${list.length ? '' : ' hidden'}><h2>On this page</h2>${list.map(h => `<button type="button" data-pj="jump" data-id="${esc(h.id)}" data-deep="${h.level}">${esc(h.text)}</button>`).join('')}</nav>`;
  }
  const html = (page, todo) => (page.view === 'page' && shown() ? `<div class="pj-rail">${todo}${outlineHtml(page)}</div>` : '');
  const buttonHtml = page => (page.view === 'page' ? `<button class="icon-btn pj-side" type="button" data-pj="side" aria-pressed="${shown()}" aria-label="Tasks and headings beside the page" title="${shown() ? 'Hide the side, for a wider page' : 'Show tasks and headings beside the page'}">${SIGN}</button>` : '');

  /* The heading that is being read: the last one above the upper part of the window. */
  function mark() {
    const nav = $('.pj-outline:not([hidden])'); if (!nav || performance.now() < still) return; let on = null;
    for (const b of $$('button', nav)) { const el = C.blockEl(b.dataset.id); if (el && el.getBoundingClientRect().top < 170) on = b; }
    light(nav, on);
  }
  function light(nav, on) { for (const b of $$('button', nav)) { b.classList.toggle('on', b === on); b.setAttribute('aria-current', String(b === on)); } }
  const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(mark); };
  /* Called on every change of the page; the list is only drawn again when a heading changed. */
  function sync(page) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const nav = $('.pj-outline'); if (!nav || C.page() !== page) return; const box = document.createElement('div'); box.innerHTML = outlineHtml(page);
      const words = el => $$('button', el).map(b => [b.dataset.id, b.dataset.deep, b.textContent].join()).join('|');
      if (words(box) !== words(nav)) { nav.replaceWith(box.firstChild); mark(); }
    }, 250);
  }
  function jump(button) {
    const el = C.blockEl(button.dataset.id); const panel = $('#main-panel'); if (!el || !panel) return; const calm = window.PerflwMotion.reduced();
    light($('.pj-outline'), button); still = performance.now() + (calm ? 0 : 600);
    panel.scrollTo({ top: panel.scrollTop + el.getBoundingClientRect().top - 110, behavior: calm ? 'auto' : 'smooth' });
    el.classList.add('found'); setTimeout(() => el.classList.remove('found'), 1200);
  }
  function click(el, page) {
    if (el.dataset.pj === 'jump') { jump(el); return true; }
    if (el.dataset.pj !== 'side') return false;
    try { localStorage.setItem(KEY, shown() ? 'off' : 'on'); } catch { return true; }
    C.paintSide(page); const again = $('.pj-side'); if (again) again.focus({ preventScroll: true }); return true;
  }
  function init(tools) { C = tools; document.addEventListener('scroll', event => { if (event.target.id === 'main-panel') soon(); }, true); }
  window.PerflwProjectRail = { init, html, buttonHtml, shown, sync, click, mark: soon };
})();
