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

  /* Brings `box` to what `html` says and keeps every element that is still there, so colors, sizes and places go on from where they are
     instead of starting anew, and the focus stays. Elements that change their order need a data-key or data-flip. What the page itself
     changes is left alone: the style of an element, and everything inside a [data-keep] of the same name. */
  function patch(box, html) {
    const t = document.createElement('template'); const svg = box.namespaceURI === 'http://www.w3.org/2000/svg'; t.innerHTML = svg ? `<svg>${html}</svg>` : html; match(box, svg ? t.content.firstChild : t.content);
  }
  const keyOf = el => (el.nodeType === 1 ? el.dataset.key || el.dataset.flip || '' : '');
  function match(old, now) {
    const want = new Set([...now.childNodes].map(keyOf).filter(Boolean)); const keyed = new Map(); for (const el of [...old.childNodes]) { const key = keyOf(el); if (key && want.has(key)) keyed.set(key, el); else if (key) el.remove(); }
    let at = old.firstChild; // everything before it is done
    for (const el of [...now.childNodes]) {
      let mine = keyed.get(keyOf(el)) || null; if (!keyOf(el)) { mine = at; while (mine && keyOf(mine)) mine = mine.nextSibling; } if (!mine || mine.nodeName !== el.nodeName) { old.insertBefore(el, at); continue; }
      // An element that is moved starts its animations anew and loses the focus, so one that is in its place stays there.
      if (mine === at) at = at.nextSibling; else old.insertBefore(mine, at); if (mine.nodeType !== 1) { if (mine.data !== el.data) mine.data = el.data; continue; } if (mine.dataset.keep && mine.dataset.keep === el.dataset.keep) continue;
      for (const a of [...mine.attributes]) if (a.name !== 'style' && !el.hasAttribute(a.name)) mine.removeAttribute(a.name); for (const a of el.attributes) if (mine.getAttribute(a.name) !== a.value) mine.setAttribute(a.name, a.value); match(mine, el);
    }
    while (at) { const gone = at; at = at.nextSibling; gone.remove(); }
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

  /* From one screen to the next. `update` changes the page at once, in the same moment as the click, and then the new screen
     settles into its place. Only position, size and opacity move, which the graphics card does by itself: nothing waits for the
     motion, everything can be clicked while it runs, and work that arrives meanwhile does not make it stutter.
       kind   how the screens relate, and so where the new one comes from:
              down, up     places in the menu            next, prev   the same thing beside it (a day, a question)
              in, out      one level deeper, or back    theme      the same screen in other colors
       parts  { page, head, side } selectors: `page` is what moves (required), `head` a title that fades over in its place,
              `side` the menu, which slides back in when the new screen shows it again
       at     element or selector the zoom starts from or ends in (looked up in the screen that shows it)
       lead   { from, to } elements or selectors: a name on both screens that travels to its new place and size
       box    { from, to } the same for a surface: a day of the month that grows into the day's own page */
  const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const COMES = { down: 'translateY(44px)', up: 'translateY(-44px)', next: 'translateX(76px)', prev: 'translateX(-76px)', in: 'scale(0.92)', out: 'scale(1.06)' };
  const pick = x => (typeof x === 'string' ? document.querySelector(x) : x && x.isConnected ? x : null);
  const rectOf = x => { const el = pick(x); const r = el && el.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
  let moving = [];
  const play = (el, frames, options, end = null) => {
    const run = el.animate(frames, { easing: SETTLE, ...options }); moving.push(run);
    run.onfinish = run.oncancel = () => { moving = moving.filter(x => x !== run); if (end) end(); };
  };
  function change(update, { kind = 'in', parts = { page: '#main-panel' }, lead = null, box = null, at = null } = {}) {
    if (reduced() || document.hidden) { update(); return Promise.resolve(); }
    if (kind === 'theme') return reveal(update, at);
    for (const run of [...moving]) run.cancel(); // a new move starts from the finished screen
    const was = { at: rectOf(at), lead: lead && rectOf(lead.from), size: lead && fontOf(lead.from), box: box && rectOf(box.from), side: rectOf(parts.side) };
    update();
    const page = pick(parts.page); if (!page) return Promise.resolve();
    const id = `move-${kind}`; const area = page.getBoundingClientRect(); const spot = was.at || rectOf(at);
    if (spot) page.style.transformOrigin = `${spot.left + spot.width / 2 - area.left}px ${spot.top + spot.height / 2 - area.top}px`;
    // A part of the page that starts larger than its place must not make the page scroll for a moment.
    const panel = kind === 'out' && page.id !== 'main-panel' ? page.closest('#main-panel') : null; if (panel) panel.style.overflowY = 'hidden';
    play(page, [{ transform: COMES[kind] }, { transform: 'none' }], { id, duration: 340 }, () => { page.style.transformOrigin = ''; if (panel) panel.style.overflowY = ''; });
    play(page, [{ opacity: 0.3 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); // never empty, so nothing flickers
    const head = parts.head && pick(parts.head); if (head) play(head, [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 240 });
    const side = parts.side && !was.side && rectOf(parts.side) ? pick(parts.side) : null; if (side) play(side, [{ opacity: 0, transform: 'translateX(-64px)' }, { opacity: 1, transform: 'none' }], { duration: 320 });
    const to = lead && was.lead ? pick(lead.to) : null;
    if (to) {
      const now = to.getBoundingClientRect(); const scale = was.size / fontOf(to) || 1;
      to.style.transformOrigin = '0 0';
      play(to, [{ transform: `translate(${was.lead.left - now.left}px, ${was.lead.top - now.top}px) scale(${scale})` }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(0.3, 0.1, 0.1, 1)' }, () => { to.style.transformOrigin = ''; });
    }
    if (box && was.box) grow(was.box, pick(box.to));
    return Promise.resolve();
  }
  const fontOf = x => { const el = pick(x); return el ? parseFloat(getComputedStyle(el).fontSize) : 0; };
  /* An empty copy of the surface grows or shrinks from its old place to the new one and dissolves over the content that is there. */
  function grow(from, el) {
    const to = rectOf(el); if (!to) return;
    const look = getComputedStyle(el); const copy = document.createElement('i'); copy.className = 'move-box'; copy.setAttribute('aria-hidden', 'true');
    Object.assign(copy.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, backgroundColor: look.backgroundColor, backgroundImage: look.backgroundImage, backgroundSize: 'cover', backgroundPosition: 'center' });
    document.body.append(copy);
    play(copy, [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 1 }, { opacity: 0.85, offset: 0.35 }, { transform: 'none', opacity: 0 }], { duration: 360 }, () => copy.remove());
  }

  /* Another color theme needs both screens at once, so it is the one move that uses the browser's view transition: the new
     colors open in a circle from the middle of `at` (styles.css, vtReveal). */
  let running = null;
  function reveal(update, at) {
    if (!document.startViewTransition) { update(); return Promise.resolve(); }
    const r = rectOf(at); const root = document.documentElement;
    root.style.setProperty('--at-x', r ? `${r.left + r.width / 2}px` : '50%'); root.style.setProperty('--at-y', r ? `${r.top + r.height / 2}px` : '50%');
    const run = document.startViewTransition(update); running = run;
    const over = () => { if (running === run) running = null; };
    run.ready.catch(() => {}); run.finished.then(over, over);
    return run.updateCallbackDone;
  }
  /* While the colors change the screen is a picture, so a press on it would hit nothing. It ends the motion and goes to what is
     really there, both the press and the click. */
  if (typeof document !== 'undefined') {
    let caught = false;
    const under = event => { const el = document.elementFromPoint(event.clientX, event.clientY); return el && el !== event.target ? el : null; };
    const same = event => ({ bubbles: true, cancelable: true, view: window, clientX: event.clientX, clientY: event.clientY, button: event.button, buttons: event.buttons, detail: event.detail });
    document.addEventListener('pointerdown', event => {
      if (!event.isTrusted) return;
      caught = Boolean(running);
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

  return { reduced, fill, take, settle, patch, offset, glide, takeStrips, settleStrips, change, leave, holdTab, percent, forget: () => shown.clear() };
});
