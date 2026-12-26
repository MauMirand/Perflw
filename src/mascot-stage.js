/* Keeps the two characters in the page moving (ADR-025): takes what mascot-moves.js says for a moment, has mascots.js draw it, and
   changes only the attributes that are different from the moment before. One clock for all of them, and it stops when nobody moves.

   run(el, act, { who, hat, prop, turned, delay, then }): plays act = { ms, f(seconds), end } in the element; the drawing stays as act.end.
   set(el, channels, { … }): puts it there without a movement. now(el): how it stands. busy(el): whether it moves. */
(function () {
  'use strict';
  const MC = window.PerflwMascots; const NS = 'http://www.w3.org/2000/svg'; const acts = new Map(); const drawn = new WeakMap(); const stand = new WeakMap(); let clock = 0;

  function build(v) {
    const e = document.createElementNS(NS, v.tag); for (const k in v.at) e.setAttribute(k, v.at[k]); if (v.raw) e.innerHTML = v.raw; for (const kid of v.kids) e.appendChild(build(kid)); drawn.set(e, v); return e;
  }
  function patch(e, v) {
    const old = drawn.get(e); if (!old || old.tag !== v.tag || old.kids.length !== v.kids.length || old.raw !== v.raw || old.at.class !== v.at.class) { e.replaceWith(build(v)); return; }
    for (const k in v.at) if (old.at[k] !== v.at[k]) e.setAttribute(k, v.at[k]); for (const k in old.at) if (!(k in v.at)) e.removeAttribute(k);
    if (v.kids.length) { const kids = [...e.childNodes]; v.kids.forEach((kid, i) => patch(kids[i], kid)); } drawn.set(e, v);
  }
  function set(el, channels, { who, ...look } = {}) {
    const v = MC.draw(who, channels, look); const own = el.firstElementChild; stand.set(el, channels); if (own && drawn.has(own)) patch(own, v); else el.replaceChildren(build(v));
  }
  function tick(time) {
    clock = 0;
    for (const [el, act] of acts) {
      if (!el.isConnected) { acts.delete(el); continue; } if (act.start === null) act.start = time + act.delay; const t = time - act.start; if (t < 0) continue;
      if (t < act.ms) { set(el, act.f(t / 1000), act); continue; } acts.delete(el); set(el, act.end, act); if (act.then) act.then();
    }
    if (acts.size && !clock) clock = requestAnimationFrame(tick);
  }
  function run(el, { ms, f, end }, { delay = 0, then = null, ...more } = {}) { set(el, f(0), more); acts.set(el, { ms, f, end, delay, then, start: null, ...more }); if (!clock) clock = requestAnimationFrame(tick); }
  window.PerflwStage = { run, set, stop: el => acts.delete(el), now: el => stand.get(el) || null, busy: el => acts.has(el) };
})();
