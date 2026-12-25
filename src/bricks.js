'use strict';
/* Brick by brick (window.PerflwBricks, ADR-017): the reward for the first round of a day. It fills the page beside the sidebar: a brick
   falls, the view falls with it, the wall comes up, the brick lands and closes up to its neighbour, and the words appear. The places
   come from bricks-model.js. A click or a key shows the finished wall at once, the next one closes it, and so does going somewhere else
   in the sidebar. With Reduce motion only the finished wall is shown.
   `fall: false` is "See your wall": nothing falls, the view steps back until the whole wall can be seen. */
(function () {
  const M = window.PerflwBricksModel; const MO = window.PerflwMotion; const SND = window.PerflwSound;
  const FALL = 1450; const SNUG = 150; // ms of the fall, ms until it closes up
  const SKY = 2.9;                     // how many times its own height the view falls
  const BACK = 900;                    // ms to step back from the wall
  const WORDS = ['You built this', 'brick by brick'];
  const KEY = 'perflw-brick'; let open = null;
  /* Once a day: the last brick that was shown is remembered on this computer. A round that ended without its last page leaves it for the next. */
  const stamp = days => `${new Date().toLocaleDateString('en-CA')} ${days}`;
  const due = days => { try { return days > 0 && localStorage.getItem(KEY) !== stamp(days); } catch { return false; } };
  const laid = days => { try { localStorage.setItem(KEY, stamp(days)); } catch { /* storage unavailable */ } };

  const make = (cls, parent, css = {}) => { const el = document.createElement('i'); el.className = cls; Object.assign(el.style, css); parent.append(el); return el; };
  const px = v => `${Math.round(v)}px`;

  /* Resolves when it is closed. */
  function play({ days = 1, streak = 1, tone = 0, fall = true } = {}) {
    if (open || !M) return Promise.resolve();
    const n = Math.max(1, days); const still = MO.reduced(); const before = document.activeElement; const place = document.querySelector('.column'); const under = document.getElementById('main-panel');
    const box = document.createElement('section'); box.className = 'bricks'; box.dataset.tone = String(tone); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', `${WORDS.join(' ')}. ${M.said(days, streak)}`); box.tabIndex = -1;
    const view = document.createElement('div'); view.className = 'bk-view'; box.append(view); place.append(box); under.inert = true; // the page under it is out of reach, the sidebar is not
    let w = box.clientWidth; let h = box.clientHeight; const planOf = fall ? M.zoom : M.wall; let plan; let brick; let side;
    const sky = make('bk-sky', view); const ground = make('bk-wall', view);
    function lay() {
      plan = planOf(n, w, h); ground.replaceChildren(); side = []; view.style.setProperty('--bk-round', px(plan.round)); if (plan.floor != null) make('bk-floor', ground, { top: px(plan.floor) });
      for (const b of plan.bricks) { const el = make(`bk ${b.state} c${(((b.n * 7 + b.down) % 3) + 3) % 3}`, ground, { left: px(b.x), top: px(b.y), width: px(plan.bw), height: px(plan.bh) }); if (b.state === 'new') brick = el; else if (b.state === 'laid') side.push([el, b]); }
    }
    lay();
    const text = document.createElement('div'); text.className = 'bk-text'; text.innerHTML = `<h2>${WORDS.map(line => `<span>${line.split(' ').map(word => `<b>${word}</b>`).join(' ')}</span>`).join('')}</h2><p></p><button class="btn bk-go" type="button">${fall ? 'Continue' : 'Close'}</button>`; text.querySelector('p').textContent = M.said(days, streak); view.append(text);
    box.focus({ preventScroll: true });

    return new Promise(resolve => {
      const runs = []; const timers = []; const run = (el, frames, options) => { const a = el.animate(frames, { fill: 'both', ...options }); runs.push(a); return a; }; const later = (fn, ms) => timers.push(setTimeout(fn, ms));
      const words = () => {
        if (box.classList.contains('done')) return; box.classList.add('done'); text.querySelector('.bk-go').focus({ preventScroll: true }); if (still) return;
        [...text.querySelectorAll('b')].forEach((el, i) => run(el, [{ opacity: 0, transform: 'translateY(.5em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 95, easing: 'cubic-bezier(.2,.8,.2,1)' }));
        [...text.children].slice(1).forEach((el, i) => run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 360, delay: 720 + i * 220 }));
      };
      const finish = () => { for (const t of timers.splice(0)) clearTimeout(t); for (const a of runs.splice(0)) a.finish(); for (const el of view.querySelectorAll('.falling, .bk-bit')) el.remove(); brick.style.visibility = ''; sky.classList.add('gone'); words(); for (const a of runs.splice(0)) a.finish(); };
      const close = () => {
        if (!open) return; open = null; document.removeEventListener('keydown', key, true); document.removeEventListener('click', away, true); size.disconnect(); for (const t of timers) clearTimeout(t); under.inert = false;
        const end = () => { box.remove(); if (before && before.isConnected && !document.querySelector('.overlay:not([hidden])') && [document.body, null].includes(document.activeElement)) before.focus({ preventScroll: true }); resolve(); };
        if (still) { end(); return; } box.classList.add('leaving'); box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.then(end, end);
      };
      const press = () => { if (box.classList.contains('done')) close(); else finish(); };
      function key(event) {
        if (event.ctrlKey || event.metaKey) { if (event.key.length === 1 && event.key.toLowerCase() !== 'b') close(); return; } // Ctrl+B is the sidebar, everything else goes somewhere
        const mine = box.contains(event.target) || event.target === document.body; if (event.key === 'Tab' || (!mine && event.key !== 'Escape')) return;
        event.stopPropagation(); if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); if (!event.repeat) press(); }
      }
      const away = event => { if (event.target.closest('#sidebar') && !event.target.closest('#sidebar-toggle, #side-edge')) close(); };
      const size = new ResizeObserver(() => { if (!open || (box.clientWidth === w && box.clientHeight === h)) return; w = box.clientWidth; h = box.clientHeight; finish(); lay(); }); size.observe(box); // the window or the sidebar has another size
      open = { close, finish }; document.addEventListener('keydown', key, true); document.addEventListener('click', away, true); box.addEventListener('click', press);
      if (still) { words(); if (SND) SND.play('done'); return; }

      run(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      if (!fall) { // a step back: from the size in which it was laid to the whole wall
        const from = M.zoom(n, w, h).bw / plan.bw; const { x, y } = plan.brick; run(ground, [{ transform: `translate(${(w - plan.bw) / 2 - x}px, 0) scale(${from})` }, { transform: 'none' }], { duration: BACK, easing: 'cubic-bezier(.3,.1,.2,1)' }); ground.style.transformOrigin = `${x + plan.bw / 2}px ${y}px`;
        if (SND) SND.play('built'); later(words, BACK * 0.55); return;
      }

      // The fall. The view starts slowly, gets faster and stops where the brick lands. What rushes past: thin lines and faint bricks.
      for (let i = 0; i < 24; i += 1) { const line = i % 3 !== 0; const y = h * (0.35 + (SKY - 0.3) * ((i * 0.618) % 1)); make(line ? 'bk-line' : 'bk-far', sky, line ? { left: px(w * ((i * 0.377 + 0.06) % 1)), top: px(y), height: px(90 + (i * 53) % 150) } : { left: px(w * ((i * 0.291 + 0.1) % 0.9)), top: px(y), width: px(plan.bw * 0.26), height: px(plan.bh * 0.26) }); }
      const fast = 'cubic-bezier(.45, .02, .86, .62)'; const way = h * SKY; const { x, y } = plan.brick; const beside = side.some(([, b]) => b.near === 1) ? Math.round(plan.gap * 1.6) : 0;
      run(sky, [{ transform: 'none' }, { transform: `translateY(${-way}px)` }], { duration: FALL, easing: fast });
      run(ground, [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration: FALL, easing: fast });
      // The brick that falls is one of its own beside `ground`: over the edge, into view, and down with the view.
      const seen = [[0, -plan.bh * 1.6, 5], [0.3, h * 0.24, -2.5], [0.88, h * 0.34, 1.5], [1, y, beside ? 2 : 0]]; const falling = brick.cloneNode(); falling.classList.add('falling'); falling.style.top = '0'; falling.style.left = px(x); view.insertBefore(falling, text); brick.style.visibility = 'hidden';
      run(falling, seen.map(([offset, top, turn], i) => ({ offset, transform: `translate(${beside}px, ${top}px) rotate(${turn}deg) scaleY(${i === 1 || i === 2 ? 1.04 : 1})`, easing: i === 0 ? 'cubic-bezier(.2,.7,.4,1)' : i === 2 ? 'cubic-bezier(.6,0,.95,.6)' : 'linear' })), { duration: FALL });
      if (SND) SND.play('fall');
      later(() => {
        sky.classList.add('gone'); if (SND) SND.play('land'); falling.remove(); brick.style.visibility = '';
        run(view, [0, 10, -5, 3, 0].map(d => ({ transform: `translateY(${d}px)` })), { duration: 300, easing: 'ease-out' });
        run(brick, [{ transform: `translate(${beside}px, 0) rotate(${beside ? 2 : 0}deg) scale(1.02, .92)` }, { transform: `translate(${beside}px, -7px) rotate(${beside ? 0.7 : 0}deg)`, offset: 0.45 }, { transform: `translate(${beside}px, 0)` }], { duration: SNUG, easing: 'ease-out' });
        for (const [el, b] of side) if (b.down === 1) run(el, [{ transform: 'none' }, { transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 240, delay: Math.min(5, Math.abs(b.x - x) / plan.bw) * 34 });
        const bit = Math.max(9, Math.round(plan.bw * 0.028)); const reach = plan.bw / 190;
        for (let i = 0; i < 10; i += 1) { const to = i % 2 ? 1 : -1; const el = make('bk-bit', ground, { left: px(x + plan.bw * (to > 0 ? 0.97 : 0.01)), top: px(y + plan.bh - bit), width: px(bit), height: px(bit) }); const far = (30 + (i * 29) % 80) * reach; run(el, [{ transform: 'none', opacity: 1 }, { transform: `translate(${to * far * 0.7}px, ${(-16 - (i * 17) % 40) * reach}px) rotate(${to * 90}deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(${to * far}px, ${(6 + (i * 7) % 12) * reach}px) rotate(${to * 190}deg)`, opacity: 0 }], { duration: 560 + (i * 37) % 200, easing: 'ease-out' }); }
      }, FALL);
      // It closes up to the brick beside it, and the row gives a little.
      later(() => {
        if (beside) { run(brick, [{ transform: `translateX(${beside}px)` }, { transform: 'none' }], { duration: 130, easing: 'cubic-bezier(.5,0,.9,.5)' }); later(() => { if (SND) SND.play('snug'); for (const [el, b] of side) if (b.down === 0) run(el, [{ transform: 'none' }, { transform: `translateX(${-12 / b.near}px)` }, { transform: 'none' }], { duration: 260, delay: (b.near - 1) * 38, easing: 'ease-out' }); }, 125); }
        if (plan.full) for (const el of [brick, ...side.filter(([, b]) => b.down === 0).map(([e]) => e)]) el.classList.add('full'); // seven: the row is done
      }, FALL + SNUG + 90);
      later(() => { words(); if (SND) SND.play('built'); }, FALL + SNUG + 420);
    });
  }
  window.PerflwBricks = { play, due, laid, isOpen: () => Boolean(open), finish: () => { if (open) open.finish(); }, close: () => { if (open) open.close(); } };
})();
