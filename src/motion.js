/* Shared interaction motion (renderer). One place decides whether motion is allowed and holds the moves that more than
   one page uses: the way from one screen to the next, bars that continue from their last value, lists that slide to their
   new places, and the highlight that glides between tabs and menu entries.

   Rules: motion only explains a change that has already happened. State, focus and text are always correct at once,
   so nothing waits for an animation, and with reduced motion every call below just leaves the final state.
   The page's CSP blocks style="…" in markup, so markup carries data attributes and fill() applies them.

   Loaded by the renderer (window.PerflwMotion) and by unit tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwMotion = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  const FAR = 900; // px: a row that moved further than this was not "the same row sliding"

  /* The setting in Perflw wins; on "Follow system" the system setting decides. */
  function reduced() {
    const c = document.body.classList;
    if (c.contains('motion-off')) return true;
    if (c.contains('motion-on')) return false;
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  }
  const percent = value => { const n = Number(value); return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0; };

  /* [data-pct="62"] gets that width. With data-bar="name" the bar remembers its value, so after a repaint it moves on
     from what was on screen instead of jumping. [data-depth] sets --depth (file trees). */
  const shown = new Map();
  function fill(scope) {
    if (!scope) return;
    for (const el of scope.querySelectorAll('[data-pct]')) {
      const to = percent(el.dataset.pct); const name = el.dataset.bar;
      el.style.width = `${to}%`;
      if (!name) continue;
      const from = shown.has(name) ? shown.get(name) : 0;
      shown.set(name, to);
      if (from !== to && !reduced()) el.animate([{ width: `${from}%` }, { width: `${to}%` }], { duration: 420, easing: EASE });
    }
    for (const el of scope.querySelectorAll('[data-depth]')) el.style.setProperty('--depth', String(Number(el.dataset.depth) || 0));
  }

  /* Rows keep their identity through data-flip. take() before the repaint, settle() after it. */
  function take(scope) {
    const spots = new Map();
    if (scope && !reduced()) for (const el of scope.querySelectorAll('[data-flip]')) { const r = el.getBoundingClientRect(); if (r.height) spots.set(el.dataset.flip, { left: r.left, top: r.top }); }
    return spots;
  }
  /* Pure: how far a row has to come from, or null when it should not move. */
  function offset(before, after) {
    if (!before || !after) return null;
    const x = before.left - after.left; const y = before.top - after.top; const far = Math.abs(x) + Math.abs(y);
    return far < 1 || far > FAR ? null : { x, y };
  }
  function settle(scope, spots) {
    if (!scope || !spots || !spots.size || reduced()) return;
    const moves = [];
    for (const el of scope.querySelectorAll('[data-flip]')) { const by = offset(spots.get(el.dataset.flip), el.getBoundingClientRect()); if (by) moves.push([el, by]); }
    for (const [el, by] of moves) el.animate([{ transform: `translate(${by.x}px, ${by.y}px)` }, { transform: 'none' }], { duration: 240, easing: EASE });
  }

  /* The highlight of a menu or a tab strip slides from the old entry to the new one, under the labels.
     `box` is the positioned element that holds the entries, `from` the old entry's rect, `el` the new entry. */
  function glide(box, from, el) {
    if (!box || !from || !from.width || !el || reduced()) return;
    const to = el.getBoundingClientRect(); const base = box.getBoundingClientRect();
    if (!to.width || (Math.abs(from.left - to.left) < 1 && Math.abs(from.top - to.top) < 1)) return;
    for (const old of box.querySelectorAll(':scope > .glide-mark')) old.remove();
    const mark = document.createElement('i'); mark.className = 'glide-mark'; mark.setAttribute('aria-hidden', 'true');
    const at = r => ({ left: `${r.left - base.left + box.scrollLeft}px`, top: `${r.top - base.top + box.scrollTop}px`, width: `${r.width}px`, height: `${r.height}px` });
    Object.assign(mark.style, at(to), { borderRadius: getComputedStyle(el).borderRadius });
    box.append(mark); el.classList.add('gliding');
    const run = mark.animate([at(from), at(to)], { duration: 220, easing: EASE });
    run.onfinish = run.oncancel = () => { mark.remove(); el.classList.remove('gliding'); };
  }
  /* Every tab strip on a page: remember the chosen pill, then glide to the new one after the repaint. */
  const stripName = (el, i) => el.getAttribute('aria-label') || `strip-${i}`;
  function takeStrips(scope) {
    const strips = new Map();
    if (scope && !reduced()) scope.querySelectorAll('.toggle-track').forEach((track, i) => { const on = track.querySelector('.toggle-pill.active'); if (on) strips.set(stripName(track, i), on.getBoundingClientRect()); });
    return strips;
  }
  function settleStrips(scope, strips) {
    if (!scope || !strips || !strips.size) return;
    scope.querySelectorAll('.toggle-track').forEach((track, i) => glide(track, strips.get(stripName(track, i)), track.querySelector('.toggle-pill.active')));
  }

  /* From one screen to the next, with the browser's view transitions: it keeps a picture of the old screen, `update` changes
     the page, and styles.css ("Moving between screens") moves the picture out and the new screen in. Runs `update` at once when
     motion is off. The promise resolves when the new screen is there, not when it stops moving.
       kind   how the screens relate, and so the way they move:
              down, up     places in the menu            next, prev   the same thing beside it (a day, a question)
              in, out      one level deeper, or back    theme      the same screen in other colors
       parts  { name: selector } of what moves; everything else on screen stays live and in place
       lead   { from, to } elements or selectors: a name on both screens that travels to its new place and size
       box    { from, to } the same for a surface: a day of the month that grows into the day's own page
       at     element or selector the zoom starts from or ends in (looked up in the screen that shows it) */
  let running = null; let named = [];
  const pick = x => (typeof x === 'string' ? document.querySelector(x) : x && x.isConnected ? x : null);
  const name = (el, value) => { if (el) { el.style.viewTransitionName = value; named.push(el); } };
  const unname = () => { for (const el of named) el.style.viewTransitionName = ''; named = []; };
  function change(update, { kind = 'in', parts = { page: '#main-panel' }, lead = null, box = null, at = null } = {}) {
    if (reduced() || document.hidden || !document.startViewTransition) { update(); return Promise.resolve(); }
    const root = document.documentElement;
    const label = end => { if (kind !== 'theme') name(pick('.wm-bar'), 'window'); for (const [key, selector] of Object.entries(parts)) name(pick(selector), key); if (lead) name(pick(lead[end]), 'lead'); if (box) name(pick(box[end]), 'box'); };
    // The zoom starts at the middle of the item, measured inside the moving part.
    const aim = () => {
      const el = pick(at); const area = pick(Object.values(parts)[0]); if (!el || !area) return false;
      const a = el.getBoundingClientRect(); const b = area.getBoundingClientRect();
      root.style.setProperty('--at-x', `${a.left + a.width / 2 - b.left}px`); root.style.setProperty('--at-y', `${a.top + a.height / 2 - b.top}px`);
      return true;
    };
    unname(); root.style.setProperty('--at-x', '50%'); root.style.setProperty('--at-y', '30%');
    label('from'); const aimed = aim();
    const run = document.startViewTransition({ types: [kind], update: () => { unname(); update(); label('to'); if (!aimed) aim(); } });
    running = run;
    const over = () => { if (running === run) { running = null; unname(); } };
    run.ready.catch(() => {}); run.finished.then(over, over);
    return run.updateCallbackDone;
  }
  /* The moving parts are pictures, so a press on them would hit nothing. It ends the motion and goes to what is really there,
     both the press (a drag on the hours starts with it) and the click. */
  if (typeof document !== 'undefined') {
    let caught = false;
    const under = event => { const el = document.elementFromPoint(event.clientX, event.clientY); return el && el !== event.target ? el : null; };
    const same = event => ({ bubbles: true, cancelable: true, view: window, clientX: event.clientX, clientY: event.clientY, button: event.button, buttons: event.buttons, detail: event.detail });
    document.addEventListener('pointerdown', event => {
      if (!event.isTrusted) return;
      caught = Boolean(running) && named.some(el => event.target.contains(el));
      if (running) running.skipTransition();
      const el = caught && under(event); if (!el) return;
      event.stopImmediatePropagation();
      if (!el.dispatchEvent(new PointerEvent('pointerdown', { ...same(event), pointerId: event.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary }))) event.preventDefault();
    }, true);
    document.addEventListener('dragenter', () => { if (running) running.skipTransition(); }, true); // a file dropped on the page
    document.addEventListener('click', event => {
      if (!caught || !event.isTrusted) return;
      caught = false; const el = under(event); if (!el) return;
      event.stopImmediatePropagation();
      const stop = el.closest('button, a[href], input, select, textarea, [tabindex]'); if (stop) stop.focus({ preventScroll: true });
      el.dispatchEvent(new MouseEvent('click', same(event)));
    }, true);
  }

  /* Plays a leaving animation (a CSS class), then calls done. Never waits longer than `max`. */
  function leave(el, className, done, max = 220) {
    if (reduced() || !el.isConnected) { done(); return; }
    let over = false; const end = () => { if (!over) { over = true; done(); } };
    el.classList.add(className);
    el.addEventListener('animationend', event => { if (event.target === el) end(); });
    setTimeout(end, max);
  }

  /* Keeps Tab inside an open dialog. */
  function holdTab(event, box) {
    if (event.key !== 'Tab') return;
    const stops = [...box.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
    if (!stops.length) return;
    const first = stops[0]; const last = stops[stops.length - 1]; const at = document.activeElement;
    if (!box.contains(at)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && at === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && at === last) { event.preventDefault(); first.focus(); }
  }

  return { reduced, fill, take, settle, offset, glide, takeStrips, settleStrips, change, leave, holdTab, percent, forget: () => shown.clear() };
});
