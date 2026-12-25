'use strict';
/* The floating shapes behind Learning (window.PerflwDrift, ADR-016). They lie behind the whole window, in the color of the subject and
   only a little off the page. What moves them is in drift-model.js; this file draws it.

   What it costs is kept small on purpose, because it never ends: about ten elements, moved with `transform` only, 20 frames a second
   while they just float and more only after a touch. Nothing runs while another page, another window or a test covers them, with
   Reduce motion they stand still, and when the computer cannot keep up they rest for a while. */
(function () {
  const M = window.PerflwDriftModel; const MO = window.PerflwMotion;
  const CALM = 50; const QUICK = 16;           // ms between two frames
  const LATE = 140; const TIRED = 6; const REST = 12000; // that many frames in a row that much too late: rest
  const ART = {
    disc: '<circle cx="50" cy="50" r="46"/>',
    square: '<rect x="7" y="7" width="86" height="86" rx="28"/>',
    half: '<path d="M50 18a44 44 0 0 1 44 44v2a12 12 0 0 1-12 12H18A12 12 0 0 1 6 64v-2a44 44 0 0 1 44-44Z"/>',
    tri: '<path d="M41 14c4-7 14-7 18 0l34 58c4 7-1 15-9 15H16c-8 0-13-8-9-15Z"/>',
    pill: '<rect x="3" y="31" width="94" height="38" rx="19"/>',
    blob: '<path d="M55 6c19 1 34 13 38 31 4 18-5 32-19 42-14 11-33 17-49 8C9 78 4 61 8 43 12 24 34 5 55 6Z"/>',
    loop: '<g class="line"><path d="M58 11A40 40 0 0 1 56 89"/><path d="M42 89A40 40 0 0 1 44 11"/></g>',
    ring: '<g class="line thin"><path d="M55 9a41 41 0 0 1 36 36"/><path d="M91 55a41 41 0 0 1-36 36"/><path d="M45 91A41 41 0 0 1 9 55"/><path d="M9 45A41 41 0 0 1 45 9"/></g>',
  };
  let layer = null; let shapes = []; let els = []; let w = 0; let h = 0; let on = false;
  let timer = 0; let frame = 0; let last = 0; let due = 0; let tired = 0; let restUntil = 0;
  const mouse = { x: 0, y: 0, at: 0, px: 0, py: 0, pat: 0, moved: false };

  function build() {
    layer = document.getElementById('drift'); if (!layer || !M) return false;
    w = window.innerWidth; h = window.innerHeight; shapes = M.field(w, h, 11);
    layer.innerHTML = shapes.map(s => `<i class="dr"><i class="dr-body"><svg viewBox="0 0 100 100">${ART[s.kind]}</svg><svg class="dr-tint" viewBox="0 0 100 100">${ART[s.kind]}</svg></i></i>`).join('');
    els = [...layer.children]; els.forEach((el, i) => { const s = shapes[i]; el.style.width = el.style.height = `${s.size}px`; el.style.setProperty('--dr-near', s.z.toFixed(2)); }); draw(); return true;
  }
  function draw() { for (let i = 0; i < els.length; i += 1) { const s = shapes[i]; els[i].style.transform = `translate3d(${(s.x - s.size / 2).toFixed(2)}px, ${(s.y - s.size / 2).toFixed(2)}px, 0) rotate(${s.r.toFixed(2)}deg)`; } }

  // ───────── the clock: one timer that asks for one frame, so a fast screen does not mean more work
  const awake = () => on && !document.hidden && document.hasFocus() && !MO.reduced();
  const covered = () => document.body.classList.contains('focus-quiz'); // a test or the notes: a solid page over the whole window
  function plan(ms) { clearTimeout(timer); due = performance.now() + ms; timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, ms); }
  function wake() { if (!awake()) { stop(); return; } if (performance.now() < restUntil) return; if (!last) last = performance.now(); if (due - performance.now() > QUICK || !timer) plan(0); }
  function stop() { clearTimeout(timer); cancelAnimationFrame(frame); timer = 0; last = 0; tired = 0; }
  function tick() {
    if (!awake()) { stop(); return; }
    if (covered()) { last = 0; plan(700); return; }
    const t = performance.now(); const dt = Math.min(0.1, Math.max(0.001, (t - (last || t - CALM)) / 1000)); last = t;
    tired = t - due > LATE ? tired + 1 : 0; if (tired >= TIRED) { stop(); restUntil = t + REST; timer = setTimeout(() => { timer = 0; wake(); }, REST); return; }
    if (mouse.moved) { const gone = Math.max(0.008, (mouse.at - mouse.pat) / 1000); if (mouse.pat && gone < 0.3) M.brush(shapes, mouse.x, mouse.y, (mouse.x - mouse.px) / gone, (mouse.y - mouse.py) / gone); Object.assign(mouse, { px: mouse.x, py: mouse.y, pat: mouse.at, moved: false }); }
    const lively = M.step(shapes, dt, w, h); draw(); plan(lively ? QUICK : CALM);
  }

  // ───────── what the app tells them
  /* Shows them behind this page, in the colors of a subject (tone 0 to 8), or takes them away. */
  function show(yes, tone = 0) {
    on = Boolean(yes); if (on && !layer && !build()) { on = false; return; } if (!layer) return;
    layer.hidden = !on; if (!on) { stop(); return; }
    layer.dataset.tone = String(tone || 0); wake();
  }
  const spot = at => { if (at && at.getBoundingClientRect) { const r = at.getBoundingClientRect(); if (r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return at && Number.isFinite(at.x) ? at : { x: w / 2, y: h / 2 }; };
  /* The color comes up in a shape and goes again. With `sway` the shape also gives like jelly. */
  function tint(index, kind, wait, power, sway) {
    const body = els[index].firstElementChild; const over = body.lastElementChild; over.setAttribute('class', `dr-tint ${kind}`);
    for (const a of over.getAnimations()) a.cancel(); const top = kind === 'touch' ? 0.35 + power * 0.4 : 0.5 + power * 0.5;
    over.animate([{ opacity: 0 }, { opacity: top, offset: 0.28 }, { opacity: 0 }], { duration: kind === 'touch' ? 760 : 1250, delay: wait, easing: 'ease-out' });
    if (sway) body.animate([{ transform: 'none' }, { transform: 'scale(1.13, .9)', offset: 0.22 }, { transform: 'scale(.93, 1.08)', offset: 0.5 }, { transform: 'scale(1.04, .98)', offset: 0.75 }, { transform: 'none' }], { duration: 860, delay: wait, easing: 'ease-out' });
  }
  /* A wave of color from a place: 'right', 'wrong' or 'touch'. */
  function wave(kind, at, force = 1) {
    if (!on || !shapes.length || document.hidden) return; const p = spot(at);
    if (MO.reduced()) { els.forEach((_, i) => tint(i, kind, 0, 0.6, false)); return; } // the color alone, nothing moves
    for (const m of M.wave(shapes, p.x, p.y, (kind === 'touch' ? 70 : 130) * force)) tint(m.index, kind, m.wait, m.power, true); wake();
  }
  function touch(x, y) { if (!on || !shapes.length || !awake()) return; for (const m of M.bump(shapes, x, y)) if (m.power > 0.04) tint(m.index, 'touch', 0, m.power, true); wake(); }
  function flow(dx, dy = 0) { if (!on || !shapes.length || !awake()) return; M.flow(shapes, dx, dy); wake(); }

  window.addEventListener('pointerdown', event => touch(event.clientX, event.clientY), { passive: true, capture: true });
  window.addEventListener('pointermove', event => { if (!on) return; mouse.x = event.clientX; mouse.y = event.clientY; mouse.at = performance.now(); mouse.moved = true; }, { passive: true });
  window.addEventListener('resize', () => { if (!layer) return; M.fit(shapes, w, h, window.innerWidth, window.innerHeight); w = window.innerWidth; h = window.innerHeight; draw(); });
  document.addEventListener('visibilitychange', () => wake()); window.addEventListener('focus', () => wake()); window.addEventListener('blur', () => stop());

  window.PerflwDrift = { show, wave, touch, flow, state: () => ({ on, running: Boolean(timer), shapes: shapes.map(s => ({ x: s.x, y: s.y })) }) };
})();
