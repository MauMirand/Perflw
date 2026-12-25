'use strict';
/* Brick by brick (window.PerflwBricks, ADR-017): the reward for the first round of a day. It fills the window: a brick falls, the view
   falls with it, the wall comes up, the brick lands and closes up to its neighbour, and the words appear. The places come from
   bricks-model.js. A click or a key shows the finished wall at once, the next one closes it. With Reduce motion only the finished wall
   is shown. */
(function () {
  const M = window.PerflwBricksModel; const MO = window.PerflwMotion; const SND = window.PerflwSound;
  const FALL = 1450; const SNUG = 150; const AWAY = 18; // ms of the fall, ms until it closes up, px it lands beside its place
  const SKY = 2.9;                                      // how many windows the view falls
  const WORDS = ['You built this', 'brick by brick'];
  const KEY = 'perflw-brick'; let open = null;
  /* Once a day: the last brick that was shown is remembered on this computer. A round that ended without its last page leaves it for the next. */
  const stamp = days => `${new Date().toLocaleDateString('en-CA')} ${days}`;
  const due = days => { try { return days > 0 && localStorage.getItem(KEY) !== stamp(days); } catch { return false; } };
  const laid = days => { try { localStorage.setItem(KEY, stamp(days)); } catch { /* storage unavailable */ } };

  const make = (cls, parent, css = {}) => { const el = document.createElement('i'); el.className = cls; Object.assign(el.style, css); parent.append(el); return el; };
  const px = v => `${Math.round(v)}px`;

  /* Resolves when it is closed. */
  function play({ days = 1, streak = 1, tone = 0 } = {}) {
    if (open || !M) return Promise.resolve();
    const w = window.innerWidth; const h = window.innerHeight; const plan = M.wall(Math.max(1, days), w, h); const still = MO.reduced(); const before = document.activeElement;
    const box = document.createElement('section'); box.className = `bricks${still ? ' done' : ''}`; box.dataset.tone = String(tone); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', `${WORDS.join(' ')}. ${M.said(days, streak)}`); box.tabIndex = -1;
    const sky = make('bk-sky', box); const ground = make('bk-wall', box);
    // What rushes past: a few thin lines and faint bricks, near ones faster.
    if (!still) for (let i = 0; i < 24; i += 1) { const line = i % 3 !== 0; const y = h * (0.35 + (SKY - 0.3) * ((i * 0.618) % 1)); make(line ? 'bk-line' : 'bk-far', sky, line ? { left: px(w * ((i * 0.377 + 0.06) % 1)), top: px(y), height: px(90 + (i * 53) % 150) } : { left: px(w * ((i * 0.291 + 0.1) % 0.9)), top: px(y), width: px(plan.bw * 0.5), height: px(plan.bh * 0.5) }); }
    if (plan.floor != null) make('bk-floor', ground, { top: px(plan.floor) });
    let brick = null; const side = [];
    for (const b of plan.bricks) { const el = make(`bk ${b.state} c${(b.n * 7 + b.down) % 3}`, ground, { left: px(b.x), top: px(b.y), width: px(plan.bw), height: px(plan.bh) }); if (b.state === 'new') brick = el; else if (b.state === 'laid') side.push([el, b]); }
    const text = document.createElement('div'); text.className = 'bk-text'; text.innerHTML = `<h2>${WORDS.map(line => `<span>${line.split(' ').map(word => `<b>${word}</b>`).join(' ')}</span>`).join('')}</h2><p></p><button class="btn bk-go" type="button">Continue</button>`; text.querySelector('p').textContent = M.said(days, streak); box.append(text);
    document.body.append(box); box.focus({ preventScroll: true });

    return new Promise(resolve => {
      const runs = []; const timers = []; const run = (el, frames, options) => { const a = el.animate(frames, { fill: 'both', ...options }); runs.push(a); return a; }; const later = (fn, ms) => timers.push(setTimeout(fn, ms));
      const words = () => { if (box.classList.contains('done')) return; box.classList.add('done'); const all = [...text.querySelectorAll('b')]; all.forEach((el, i) => run(el, [{ opacity: 0, transform: 'translateY(.5em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 95, easing: 'cubic-bezier(.2,.8,.2,1)' })); [...text.children].slice(1).forEach((el, i) => run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 360, delay: 720 + i * 220 })); const go = text.querySelector('.bk-go'); go.focus({ preventScroll: true }); };
      const finish = () => { for (const t of timers.splice(0)) clearTimeout(t); for (const a of runs.splice(0)) a.finish(); words(); for (const a of runs.splice(0)) a.finish(); };
      const close = () => {
        if (!open) return; open = null; document.removeEventListener('keydown', key, true); for (const t of timers) clearTimeout(t);
        const end = () => { box.remove(); if (before && before.isConnected) before.focus({ preventScroll: true }); resolve(); };
        if (still) { end(); return; } box.classList.add('leaving'); box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.then(end, end);
      };
      const press = () => { if (box.classList.contains('done')) close(); else finish(); };
      function key(event) { if (event.key === 'Tab') { event.preventDefault(); return; } if (['Escape', 'Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); if (!event.repeat) press(); } else event.stopPropagation(); }
      open = { close, finish }; document.addEventListener('keydown', key, true); box.addEventListener('click', event => { event.stopPropagation(); press(); });
      if (still) { text.querySelector('.bk-go').focus({ preventScroll: true }); if (SND) SND.play('done'); return; }

      // The fall. The view starts slowly, gets faster and stops where the brick lands.
      const fast = 'cubic-bezier(.45, .02, .86, .62)'; const way = h * SKY; const { x, y } = plan.brick; const beside = plan.brick.n % M.ROW === 1 ? 0 : AWAY;
      run(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      run(sky, [{ transform: 'none' }, { transform: `translateY(${-way}px)` }], { duration: FALL, easing: fast });
      run(ground, [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration: FALL, easing: fast });
      // `ground` carries the brick too, so its own way is what is left: over the edge, into view, and down with the view.
      const seen = [[0, -plan.bh * 1.6, 7], [0.3, h * 0.3, -3], [0.88, h * 0.38, 2], [1, y, beside ? 3 : 0]]; const falling = brick.cloneNode(); falling.classList.add('falling'); falling.style.top = '0'; box.insertBefore(falling, text); brick.style.visibility = 'hidden';
      run(falling, seen.map(([offset, top, turn], i) => ({ offset, transform: `translate(${beside}px, ${top}px) rotate(${turn}deg) scaleY(${i === 1 || i === 2 ? 1.05 : 1})`, easing: i === 0 ? 'cubic-bezier(.2,.7,.4,1)' : i === 2 ? 'cubic-bezier(.6,0,.95,.6)' : 'linear' })), { duration: FALL });
      if (SND) SND.play('fall');
      later(() => {
        sky.classList.add('gone'); if (SND) SND.play('land'); falling.remove(); brick.style.visibility = '';
        run(box, [0, 9, -5, 3, 0].map(d => ({ transform: `translateY(${d}px)` })), { duration: 300, easing: 'ease-out' });
        run(brick, [{ transform: `translate(${beside}px, 0) rotate(${beside ? 3 : 0}deg) scale(1.03, .9)` }, { transform: `translate(${beside}px, -5px) rotate(${beside ? 1 : 0}deg)`, offset: 0.45 }, { transform: `translate(${beside}px, 0)` }], { duration: SNUG, easing: 'ease-out' });
        for (const [el, b] of side) if (b.down === 1) run(el, [{ transform: 'none' }, { transform: 'translateY(4px)' }, { transform: 'none' }], { duration: 240, delay: Math.min(5, Math.abs(b.x - x) / plan.bw) * 34 });
        for (let i = 0; i < 10; i += 1) { const to = i % 2 ? 1 : -1; const bit = make('bk-bit', ground, { left: px(x + plan.bw * (to > 0 ? 0.96 : 0.04)), top: px(y + plan.bh - 6) }); const far = 40 + (i * 29) % 110; run(bit, [{ transform: 'none', opacity: 1 }, { transform: `translate(${to * far * 0.7}px, ${-18 - (i * 17) % 46}px) rotate(${to * 90}deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(${to * far}px, ${10 + (i * 7) % 16}px) rotate(${to * 190}deg)`, opacity: 0 }], { duration: 560 + (i * 37) % 200, easing: 'ease-out' }); }
      }, FALL);
      // It closes up to the brick beside it, and the row gives a little.
      later(() => {
        if (beside) { run(brick, [{ transform: `translateX(${beside}px)` }, { transform: 'none' }], { duration: 130, easing: 'cubic-bezier(.5,0,.9,.5)' }); later(() => { if (SND) SND.play('snug'); for (const [el, b] of side) if (b.down === 0) run(el, [{ transform: 'none' }, { transform: `translateX(${-7 / b.near}px)` }, { transform: 'none' }], { duration: 260, delay: (b.near - 1) * 38, easing: 'ease-out' }); }, 125); }
        if (plan.full) for (const el of [brick, ...side.filter(([, b]) => b.down === 0).map(([e]) => e)]) el.classList.add('full'); // seven: the row is done
      }, FALL + SNUG + 90);
      later(() => { words(); if (SND) SND.play('built'); }, FALL + SNUG + 420);
    });
  }
  window.PerflwBricks = { play, due, laid, isOpen: () => Boolean(open), finish: () => { if (open) open.finish(); }, close: () => { if (open) open.close(); } };
})();
