'use strict';
/* The sidebar opens and closes (renderer.js writes what is in it).
     The button and the icons stay where they are: a closed sidebar is the same list, cut off after its icons.
     Resting on the button of a closed sidebar shows it over the page; leaving takes it away, a click keeps it.
     Its edge is held to make it wider or narrower, pulled in to close it, and clicked to open or close it.
   The page gets its new width at once and its parts then slide from where they were, so nothing is laid out again while it moves. */
(function () {
  const RAIL = 68; const MIN = 200; const MAX = 360; const WIDTH = 236;
  const SHUT = 150;       // px: pulled in further than this, it closes
  const REST_MS = 140; const LEAVE_MS = 260;
  const MOVE = { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }; // the same as .side-clip in styles.css
  const MO = window.PerflwMotion;
  let H = null; let timer = null; let under = null; let held = null; let shutHere = false; // closed with the button and still on it: it is not shown again right away
  const $ = (selector, root = document) => root.querySelector(selector);
  const nav = () => $('#sidebar');
  const closed = () => !!H.prefs().collapsed;
  const widthOf = value => (Number.isFinite(value) ? Math.max(MIN, Math.min(MAX, Math.round(value))) : WIDTH);
  const peeking = () => nav().classList.contains('peek');

  function paint() {
    const el = nav(); const shut = closed(); const width = widthOf(H.prefs().sideWidth);
    el.classList.toggle('collapsed', shut); if (!shut) unpeek();
    el.style.setProperty('--side-w', `${width}px`);
    const button = $('#sidebar-toggle'); const says = shut ? 'Open sidebar' : 'Close sidebar';
    button.setAttribute('aria-label', says); button.setAttribute('aria-expanded', String(!shut)); button.title = `${says} (Ctrl+B)`;
    const edge = $('#side-edge'); edge.setAttribute('aria-valuenow', String(shut ? RAIL : width)); edge.title = shut ? 'Click or pull to open' : 'Pull to resize, click to close';
  }

  // ───────────────────────── the page beside it
  /* The parts of the page that are on screen, with where they are. A part as wide as the page is taken apart, because its left side
     moves and its right side does not. A timeline, a month or anything else that scrolls or is made of many pieces stays whole. */
  function partsOf(panel) {
    const area = panel.getBoundingClientRect(); const out = new Map();
    const walk = (el, depth) => {
      for (const child of el.children) {
        if (out.size > 60) return; const r = child.getBoundingClientRect();
        if (!(r.width && r.height) || r.bottom < area.top || r.top > area.bottom) continue;
        const wide = r.width > area.width * .5; const many = child.childElementCount;
        if (!wide || !many) { out.set(child, { left: r.left, width: r.width, right: r.right }); continue; }
        const whole = many > 24 || getComputedStyle(child).overflowX !== 'visible';
        if (whole || depth > 8) out.set(child, { left: r.left, width: r.width, right: r.right, whole }); else walk(child, depth + 1);
      }
    };
    walk(panel, 0); return out;
  }
  /* From where it was to where it is: something whole is also drawn as wide as it was, so what it holds starts in its old place. */
  function slide(el, was) {
    const now = el.getBoundingClientRect(); if (!now.width) return null; const left = was.left - now.left; const right = was.right - now.right;
    if (was.whole) return Math.abs(left) + Math.abs(right) < 2 ? null : [{ transformOrigin: '0 0', transform: `translateX(${left}px) scaleX(${was.width / now.width})` }, { transformOrigin: '0 0', transform: 'none' }];
    const by = now.width > innerWidth * .4 && getComputedStyle(el).textAlign === 'center' ? (left + right) / 2 : left;
    return Math.abs(by) < 1 ? null : [{ translate: `${by}px 0` }, { translate: '0 0' }];
  }
  function set(shut) {
    if (shut === closed()) return;
    const panel = $('#main-panel'); const before = MO.reduced() || document.hidden ? null : partsOf(panel);
    const rows = before && [...nav().querySelectorAll('.side-body :is(.nav-item, .side-label)')].map(el => [el, el.getBoundingClientRect()]);
    clearTimeout(timer); const prefs = H.prefs(); prefs.collapsed = shut; H.save(); paint(); hideTip();
    if (before) {
      const by = (shut ? RAIL : widthOf(prefs.sideWidth)) - (shut ? widthOf(prefs.sideWidth) : RAIL); clearTimeout(under); panel.classList.toggle('side-under', by > 0);
      if (by > 0) { panel.style.setProperty('--side-by', `${by}px`); under = setTimeout(() => panel.classList.remove('side-under'), MOVE.duration + 40); }
      const moves = []; for (const [el, was] of before) { const frames = slide(el, was); if (frames) moves.push([el, frames]); }
      for (const [el, frames] of moves) el.animate(frames, MOVE);
      for (const [el, was] of rows) { const now = el.getBoundingClientRect(); if (was.height && now.height && was.top !== now.top) el.animate([{ translate: `0 ${was.top - now.top}px` }, { translate: '0 0' }], MOVE); }
      $('.side-settings').animate([{ opacity: 0 }, { opacity: 1 }], MOVE); // the one icon that changes places
    }
    H.announce(shut ? 'Sidebar closed.' : 'Sidebar open.');
  }
  const toggle = () => set(!closed());

  // ───────────────────────── a look at it while it is closed
  function peek() { if (closed() && !held) { hideTip(); nav().classList.add('peek'); document.body.classList.add('side-peek'); } }
  function unpeek() { clearTimeout(timer); nav().classList.remove('peek'); document.body.classList.remove('side-peek'); }
  function onOver(event) {
    if (!closed()) return; const t = event.target; if (!t.closest) return;
    if (!t.closest('#sidebar-toggle')) shutHere = false;
    if (t.closest('#sidebar-toggle') && !peeking()) { if (shutHere) return; clearTimeout(timer); timer = setTimeout(peek, REST_MS); return; }
    if (peeking()) { clearTimeout(timer); if (!t.closest('#sidebar, .brand, .menu')) timer = setTimeout(unpeek, LEAVE_MS); return; }
    if (!t.closest('#sidebar-toggle')) clearTimeout(timer);
    showTip(t);
  }
  /* The name of an icon, beside it. */
  function showTip(t) {
    const el = t.closest('#sidebar :is([data-tip], .nav-item)'); if (!el || el.getAttribute('aria-expanded') === 'true') { hideTip(); return; }
    const tip = $('#side-tip'); const r = el.getBoundingClientRect(); tip.textContent = el.dataset.tip || el.textContent.trim();
    tip.style.left = `${RAIL + 6}px`; tip.style.top = `${r.top + r.height / 2}px`; tip.classList.add('on');
  }
  const hideTip = () => $('#side-tip').classList.remove('on');

  // ───────────────────────── its edge
  function onDown(event) {
    if (event.button !== 0 || !event.target.closest || !event.target.closest('#side-edge')) return;
    event.preventDefault(); held = { x0: event.clientX, x: event.clientX, from: closed() ? RAIL : widthOf(H.prefs().sideWidth), was: widthOf(H.prefs().sideWidth), moved: false, raf: 0 };
    $('#side-edge').setPointerCapture(event.pointerId); unpeek(); hideTip();
  }
  function onMove(event) {
    if (!held) return; held.x = event.clientX; if (!held.moved && Math.abs(held.x - held.x0) < 4) return;
    if (!held.moved) { held.moved = true; document.body.classList.add('side-sizing'); }
    if (!held.raf) held.raf = requestAnimationFrame(() => {
      if (!held) return; held.raf = 0; const prefs = H.prefs(); const want = held.from + held.x - held.x0; const shut = want < SHUT;
      if (shut !== closed()) { document.body.classList.remove('side-sizing'); set(shut); document.body.classList.toggle('side-sizing', !shut); }
      prefs.sideWidth = shut ? held.was : widthOf(want); if (!shut) paint(); // closed by hand, it opens again as wide as it was
    });
  }
  function onUp() {
    if (!held) return; const h = held; held = null; cancelAnimationFrame(h.raf); document.body.classList.remove('side-sizing');
    if (h.moved) H.save(); else toggle();
  }
  function onEdgeKey(event) {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key]; const prefs = H.prefs();
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); return; }
    if (!step) return; event.preventDefault();
    if (closed()) { if (step > 0) set(false); return; }
    const next = widthOf(prefs.sideWidth) + step; if (next < MIN) { set(true); return; }
    prefs.sideWidth = widthOf(next); H.save(); paint();
  }

  /* helpers: prefs() the saved settings (collapsed, sideWidth), save(), announce(text). */
  function init(helpers) {
    H = helpers; paint();
    $('#sidebar-toggle').addEventListener('click', event => { shutHere = !closed() && event.currentTarget.matches(':hover'); toggle(); });
    document.addEventListener('pointerover', onOver); document.documentElement.addEventListener('pointerleave', () => { if (closed()) { hideTip(); clearTimeout(timer); if (peeking()) timer = setTimeout(unpeek, LEAVE_MS); } });
    document.addEventListener('focusin', event => { if (closed() && !peeking() && event.target.matches(':focus-visible')) showTip(event.target); });
    document.addEventListener('focusout', hideTip); document.addEventListener('pointerdown', hideTip, true);
    const edge = $('#side-edge'); edge.addEventListener('pointerdown', onDown); edge.addEventListener('pointermove', onMove); edge.addEventListener('pointerup', onUp); edge.addEventListener('pointercancel', onUp); edge.addEventListener('keydown', onEdgeKey);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && peeking()) { unpeek(); event.stopPropagation(); } }, true);
  }
  window.PerflwSidebar = { init, paint, toggle, open: () => !closed() || peeking(), limits: { RAIL, MIN, MAX, WIDTH } };
})();
