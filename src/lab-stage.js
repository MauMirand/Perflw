/* What the code of the coding lab does, to look at (ADR-034). One stage per kind of puzzle, all with the same few functions, so another
   kind (a board to connect, another language) needs an entry here and nothing in lab.js:

     html(p)                     its part of the page
     begin(root, p, tools)       it is on the screen; tools: { live(host) } puts the student's page into `host`
     trace(p, report)            what can be played, one entry per moment, each with the `line` that did it. Empty: nothing to play.
     show(root, p, trace, k, o)  the moment after k steps; o.ms: how long the change may take, 0 for at once
     done(root, p, report, how)  the run is over: 'win', 'no' or 'free'
     fit(root, p)                the window has another size

   stateAt() is pure: the moment k follows from the steps alone, so playing, stepping and dragging back all show the same. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory({}); else root.PerflwLabStage = factory(root);
})(typeof window === 'undefined' ? globalThis : window, function (W) {
  'use strict';
  const MO = W.PerflwMotion; const SC = W.PerflwScenes; const SND = W.PerflwSound;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const STAR = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="m10 2.6 2.2 4.7 5.1.6-3.8 3.5 1 5.1L10 14l-4.5 2.5 1-5.1-3.8-3.5 5.1-.6z"/></svg>';
  const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pole" d="M6 2.5h2v19H6z"/><path class="cloth" d="M8 3.5h11.5l-3 4.2 3 4.3H8z"/></svg>';
  const GREEN = ['<svg viewBox="0 0 40 40" aria-hidden="true"><rect class="b" x="18" y="24" width="4" height="12" rx="1.5"/><circle class="a" cx="20" cy="16" r="10"/><circle class="a" cx="12.5" cy="21" r="6.5"/><circle class="a" cx="27.5" cy="21" r="6.5"/></svg>', '<svg viewBox="0 0 40 40" aria-hidden="true"><path class="b" d="M8 32c0-7 5-11 10-11 4 0 5 3 8 4s6 3 6 7z"/></svg>', '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="a" cx="15" cy="27" r="6"/><circle class="a" cx="24" cy="25" r="8"/></svg>'];

  // ───────── the world: pure parts
  const mapOf = (p, run = 0) => (p.maps ? p.maps[run] : p.map); const startOf = (p, run = 0) => { const map = mapOf(p, run); const y = map.findIndex(row => row.includes('S')); return { x: map[y].indexOf('S'), y, way: 0 }; };
  /* Where everything is after k steps. `turn` counts on past a full circle, so Rondo never spins back the long way. */
  function stateAt(p, steps, k) {
    const begin = run => ({ ...startOf(p, run), run, turn: 0, picked: [], seen: [], last: null }); let at = begin(0);
    for (const s of steps.slice(0, k)) { if (s.do === 'start') { at = begin(s.run); continue; } let by = (s.way - at.way + 4) % 4; if (by === 3) by = -1; at.turn += by * 90; if (s.do === 'move') at.seen.push(`${at.x},${at.y}`); if (s.do === 'pick') at.picked.push(`${s.x},${s.y}`); Object.assign(at, { x: s.x, y: s.y, way: s.way, last: s.do }); }
    return at;
  }
  /* A narrow map gets land on every side, a wide one only above and below. */
  const landOf = (p, run = 0) => { const map = mapOf(p, run); const w = map[0].length; const side = w <= 7 ? 1 : 0; const none = '#'.repeat(w + side * 2); return { side, top: 1, rows: [none, ...map.map(r => `${'#'.repeat(side)}${r}${'#'.repeat(side)}`), none] }; };

  /* Which of several maps or rows this is. */
  const which = (p, run, word) => { const n = (p.maps || p.lists || [0]).length; return n > 1 ? `${word} ${run + 1} of ${n}` : ''; };
  const tilesOf = (p, run) => {
      const { rows } = landOf(p, run); let n = 0;
      const cell = (c, x, y) => { if (c === '#') { const pick = (x * 7 + y * 11 + x * y * 3) % 7; const inside = p.own && y > 0 && y < rows.length - 1 && x >= landOf(p).side && x < rows[0].length - landOf(p).side; return `<i class="land${inside ? ' wall' : ''}">${pick < 3 ? GREEN[pick] : ''}</i>`; } n += 1; return `<i class="floor${c === 'G' ? ' goal' : ''}" data-at="${x - landOf(p).side},${y - 1}">${c === 'G' ? FLAG : c === '*' ? `<b>${STAR}</b>` : ''}</i>`; };
      const html = rows.map((row, y) => row.split('').map((c, x) => cell(c, x, y)).join('')).join(''); return { html, n };
  };
  const world = {
    html(p) {
      const { html: tiles, n } = tilesOf(p, 0);
      return `<div class="lab-world" data-world role="img" aria-label="Rondo on a map with ${n} tiles, a flag${p.map.join('').includes('*') ? ' and stars' : ''}">${p.maps ? `<p class="lab-which" data-which>${which(p, 0, 'Map')}</p>` : ''}<div class="lab-map${p.own ? ' drawing' : ''}" data-map data-run="0"${p.own ? ' tabindex="0" role="group" aria-label="Your map. Arrow keys choose a tile, Space draws"' : ''}><div class="lab-tiles">${tiles}</div><div class="lab-rondo" data-rondo><span class="lab-way" data-way></span>${SC.actor('ask', 'wave', { on: 'data-lab-do' })}</div></div></div>`;
    },
    begin(root, p) { this.fit(root, p); this.show(root, p, [], 0, { ms: 0 }); },
    fit(root, p) { const box = root.querySelector('[data-world]'); const map = root.querySelector('[data-map]'); const { rows } = landOf(p); const size = Math.max(24, Math.min(124, Math.floor((box.clientWidth - 24) / rows[0].length), Math.floor((box.clientHeight - 24) / rows.length))); map.style.setProperty('--tile', `${size}px`); map.style.setProperty('--cols', rows[0].length); },
    /* The student drew: the tiles are new, Rondo stays. */
    redraw(root, p) { root.querySelector('.lab-tiles').innerHTML = tilesOf(p, 0).html; this.show(root, p, [], 0, { ms: 0 }); },
    /* Which tile of the map lies under this point, [x, y]. */
    tileAt(root, p, cx, cy) { const map = root.querySelector('[data-map]'); const r = map.getBoundingClientRect(); const { side, top } = landOf(p); const size = r.width / landOf(p).rows[0].length; const x = Math.floor((cx - r.left) / size) - side; const y = Math.floor((cy - r.top) / size) - top; return p.map[y] && p.map[y][x] ? [x, y] : null; },
    trace: (p, report) => report.steps,
    show(root, p, trace, k, { ms = 0 } = {}) {
      const map = root.querySelector('[data-map]'); const who = root.querySelector('[data-rondo]'); const at = stateAt(p, trace, k); const { side } = landOf(p); if (Number(map.dataset.run) !== at.run) { map.dataset.run = at.run; map.querySelector('.lab-tiles').innerHTML = tilesOf(p, at.run).html; root.querySelector('[data-which]').textContent = which(p, at.run, 'Map'); if (ms && !MO.reduced()) map.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 260 }); ms = 0; } map.style.setProperty('--pace', `${Math.round(ms * 0.8)}ms`);
      who.style.setProperty('--x', at.x + side); who.style.setProperty('--y', at.y + 1); root.querySelector('[data-way]').style.rotate = `${at.turn}deg`;
      for (const t of map.querySelectorAll('.floor')) { t.classList.toggle('seen', at.seen.includes(t.dataset.at)); t.classList.toggle('here', t.dataset.at === `${at.x},${at.y}`); const b = t.querySelector('b'); if (b) b.classList.toggle('gone', at.picked.includes(t.dataset.at)); }
      if (!ms || MO.reduced()) return; const art = who.querySelector('.sc-who'); const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][at.way];
      if (at.last === 'move') art.animate([{ transform: 'none' }, { transform: 'translateY(-16%) scale(.97, 1.04)' }, { transform: 'none' }], { duration: ms * 0.8, easing: 'ease-in-out' });
      else if (at.last === 'pick') { art.animate([{ transform: 'none' }, { transform: 'scale(1.14)' }, { transform: 'none' }], { duration: ms, easing: 'ease-out' }); if (SND) SND.play('snug'); }
      else if (at.last === 'bump') who.animate([0, 0.24, -0.07, 0].map(f => ({ translate: `calc(var(--tile) * ${f * dx}) calc(var(--tile) * ${f * dy})` })), { duration: Math.max(ms, 300), easing: 'ease-out' });
      else if (at.last === 'miss') art.animate([0, -7, 6, -3, 0].map(x => ({ transform: `translateX(${x}%)` })), { duration: Math.max(ms, 300) });
    },
    done(root, p, report, how) { const who = root.querySelector('[data-rondo] .sc-who'); root.querySelector('[data-map]').classList.toggle('won', how === 'win'); if (who && how !== 'free') SC.play(who, how === 'win' ? ['cheer', 'clap'] : ['scratch', 'wave']); },
  };

  // ───────── bars to sort or to search
  /* The row after k steps: `order` says which bar stands in each place (bars keep their number while they move). */
  function barsAt(p, steps, k) {
    const begin = run => ({ run, order: p.lists[run].map((_, i) => i), seen: [], taken: -1, lit: [], last: null, compared: 0, swapped: 0 }); let at = begin(0);
    for (const s of steps.slice(0, k)) {
      if (s.do === 'start') { at = begin(s.run); continue; } const { order } = at; if (order[s.a] === undefined || order[s.b] === undefined) continue; at.last = s.do; at.lit = [order[s.a], order[s.b]];
      if (s.do === 'compare') at.compared += 1; else if (s.do === 'swap') { at.swapped += 1; [order[s.a], order[s.b]] = [order[s.b], order[s.a]]; } else if (s.do === 'look') at.seen.push(order[s.a]); else if (s.do === 'take') at.taken = order[s.a];
    }
    return at;
  }
  const times = (n, word) => `${n} ${word}`;
  const bars = {
    html: p => `<div class="lab-bars${p.wanted ? ' covered' : ''}" data-bars role="img" aria-label="${p.lists[0].length} bars${p.wanted ? ', covered' : ''}"><p class="lab-which"><span data-which></span><span data-count></span></p><div class="lab-row" data-row></div></div>`,
    begin(root, p) { this.show(root, p, [], 0, { ms: 0 }); }, fit() {}, trace: (p, report) => report.steps,
    show(root, p, trace, k, { ms = 0 } = {}) {
      const at = barsAt(p, trace, k); const row = root.querySelector('[data-row]'); const list = p.lists[at.run]; const most = Math.max(...list); const n = list.length;
      if (row.dataset.run !== String(at.run)) { row.dataset.run = at.run; row.style.setProperty('--n', n); row.innerHTML = list.map(v => `<div class="lab-bar"><b>${v}</b><i></i></div>`).join('') + list.map((_, i) => `<small>${i}</small>`).join(''); [...row.querySelectorAll('.lab-bar')].forEach((b, i) => b.style.setProperty('--high', list[i] / most)); [...row.querySelectorAll('small')].forEach((b, i) => b.style.setProperty('--at', i)); ms = 0; }
      row.style.setProperty('--pace', `${Math.round(ms * 0.8)}ms`); root.querySelector('[data-bars]').classList.remove('won');
      [...row.querySelectorAll('.lab-bar')].forEach((b, i) => { b.style.setProperty('--at', at.order.indexOf(i)); b.classList.toggle('lit', at.lit.includes(i)); b.classList.toggle('open', !p.wanted || at.seen.includes(i) || at.taken === i); b.classList.toggle('taken', at.taken === i); });
      root.querySelector('[data-which]').textContent = `${which(p, at.run, 'Row')}${p.wanted ? `, wanted: ${p.wanted[at.run]}` : ''}`; root.querySelector('[data-count]').textContent = p.wanted ? `${at.seen.length} of ${p.looks} looks` : `${times(at.compared, 'compared')}, ${times(at.swapped, 'swapped')}`;
      if (ms && at.last === 'swap' && SND && ms > 150) SND.play('snug');
    },
    done(root, p, report, how) { root.querySelector('[data-bars]').classList.toggle('won', how === 'win'); },
  };

  // ───────── printed lines
  const linesHtml = out => (out.length ? out.map(o => `<button type="button" data-lab-do="line" data-v="${o.line}"${o.line ? ` title="Printed by line ${o.line}"` : ''}>${esc(o.text) || ' '}</button>`).join('') : '');
  const print = {
    html: () => '<div class="lab-print"><div class="lab-vars" data-vars role="group" aria-label="What the names hold" hidden></div><div class="lab-lines-out" data-print><p class="lab-none">What your code prints appears here.</p></div></div>',
    begin() {}, fit() {}, trace: (p, report) => { for (const s of report.steps) s.said = report.out.slice(0, s.out); return report.steps; },
    /* The names with what they hold, the one that just changed lit, and what is printed so far. */
    show(root, p, trace, k) {
      const now = k ? trace[k - 1] : null; const before = new Map(k > 1 ? trace[k - 2].vars : []); const box = root.querySelector('[data-vars]'); box.hidden = !now || !now.vars.length;
      box.innerHTML = now ? now.vars.map(([name, value]) => `<span class="${before.get(name) === value ? '' : 'new'}"><code>${esc(name)}</code><b>${esc(value) || ' '}</b></span>`).join('') : ''; root.querySelector('[data-print]').innerHTML = now ? linesHtml(now.said) : '';
    },
    done(root, p, report) {
      const box = root.querySelector('[data-print]'); box.innerHTML = linesHtml(report.out) || '<p class="lab-none">It printed nothing.</p>';
      if (!MO.reduced()) [...box.children].slice(0, 14).forEach((b, i) => b.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: i * 60, fill: 'backwards', easing: 'ease-out' }));
    },
  };

  // ───────── a page that works
  const page = {
    html: () => '<div class="lab-window"><div class="lab-window-bar" aria-hidden="true"><i></i><i></i><i></i><span>Your page</span></div><div class="lab-window-in" data-page></div></div>',
    begin(root, p, tools) { tools.live(root.querySelector('[data-page]'), { still: !p.free }); }, fit() {}, trace: () => [], show() {},
    done(root, p, report, how, tools) { if (!report.problem) tools.live(root.querySelector('[data-page]')); },
  };
  return Object.freeze({ kinds: { world, print, page, bars }, stateAt, barsAt, startOf, landOf });
});
