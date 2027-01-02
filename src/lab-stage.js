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
  const PL = W.PerflwLabPlaces;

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
      const { rows, side } = landOf(p, run); let n = 0;
      const cell = (c, x, y) => { if (c === '#') { const inside = p.own && y > 0 && y < rows.length - 1 && x >= side && x < rows[0].length - side; return `<i class="land${inside ? ' wall' : ''}" data-land="${x - side},${y - 1}">${PL.growing(p, x, y, inside)}</i>`; } n += 1; return `<i class="floor${c === 'G' ? ' goal' : ''}" data-at="${x - side},${y - 1}">${c === 'G' ? PL.FLAG : c === '*' ? `<b>${PL.STAR}</b>` : ''}</i>`; };
      const html = rows.map((row, y) => row.split('').map((c, x) => cell(c, x, y)).join('')).join(''); return { html, n };
  };
  const world = {
    html(p) {
      const { html: tiles, n } = tilesOf(p, 0); const purse = PL.purseHtml(mapOf(p));
      return `<div class="lab-world" data-world data-place="${PL.placeOf(p)}" role="img" aria-label="Rondo on a map with ${n} tiles, a flag${p.map.join('').includes('*') ? ' and stars' : ''}">${PL.seaHtml()}${p.maps ? `<p class="lab-which" data-which>${which(p, 0, 'Map')}</p>` : ''}<div class="lab-purse" data-purse aria-hidden="true">${purse}</div><div class="lab-map${p.own ? ' drawing' : ''}" data-map data-run="0"${p.own ? ' tabindex="0" role="group" aria-label="Your map. Arrow keys choose a tile, Space draws"' : ''}><div class="lab-isle"></div><div class="lab-sun" data-sun></div><div class="lab-tiles">${tiles}</div><div class="lab-rondo" data-rondo><span class="lab-way" data-way></span>${SC.actor('ask', 'wave', { on: 'data-lab-do' })}</div></div></div>`;
    },
    begin(root, p) { PL.dress(root); this.fit(root, p); this.show(root, p, [], 0, { ms: 0 }); },
    /* Room for the shore around the map, and above it for the stars and the number of the map when it is a tall one. */
    fit(root, p) {
      const box = root.querySelector('[data-world]'); const map = root.querySelector('[data-map]'); const { rows } = landOf(p); const above = p.maps || mapOf(p).join('').includes('*') || p.own ? 26 : 0;
      const size = Math.max(24, Math.min(124, Math.floor((box.clientWidth - 20) / (rows[0].length + 0.7)), Math.floor((box.clientHeight - 14 - above) / (rows.length + 0.3)))); map.style.setProperty('--tile', `${size}px`); map.style.setProperty('--cols', rows[0].length); box.style.paddingTop = `${Math.min(above, Math.max(0, box.clientHeight - size * (rows.length + 0.3)))}px`;
    },
    /* The student drew: the tiles are new, Rondo stays. */
    redraw(root, p) { root.querySelector('.lab-tiles').innerHTML = tilesOf(p, 0).html; root.querySelector('[data-purse]').innerHTML = PL.purseHtml(mapOf(p)); this.show(root, p, [], 0, { ms: 0 }); },
    /* Which tile of the map lies under this point, [x, y]. */
    tileAt(root, p, cx, cy) { const map = root.querySelector('[data-map]'); const r = map.getBoundingClientRect(); const { side, top } = landOf(p); const size = r.width / landOf(p).rows[0].length; const x = Math.floor((cx - r.left) / size) - side; const y = Math.floor((cy - r.top) / size) - top; return p.map[y] && p.map[y][x] ? [x, y] : null; },
    trace: (p, report) => report.steps,
    show(root, p, trace, k, { ms = 0 } = {}) {
      const map = root.querySelector('[data-map]'); const who = root.querySelector('[data-rondo]'); const at = stateAt(p, trace, k); const land = landOf(p); const { side } = land; map.classList.remove('won');
      if (Number(map.dataset.run) !== at.run) { map.dataset.run = at.run; map.querySelector('.lab-tiles').innerHTML = tilesOf(p, at.run).html; root.querySelector('[data-purse]').innerHTML = PL.purseHtml(mapOf(p, at.run)); root.querySelector('[data-which]').textContent = which(p, at.run, 'Map'); if (ms && !MO.reduced()) { map.animate([{ opacity: 0.2, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' }); if (SND) SND.play('flow'); } ms = 0; }
      map.style.setProperty('--pace', `${Math.round(ms * 0.8)}ms`); who.style.setProperty('--x', at.x + side); who.style.setProperty('--y', at.y + 1); root.querySelector('[data-way]').style.rotate = `${at.turn}deg`;
      for (const t of map.querySelectorAll('.floor')) { t.classList.toggle('seen', at.seen.includes(t.dataset.at)); t.classList.toggle('here', t.dataset.at === `${at.x},${at.y}`); const b = t.querySelector('b'); if (b) b.classList.toggle('gone', at.picked.includes(t.dataset.at)); }
      PL.count(root, at.picked.length, mapOf(p, at.run)); const art = who.querySelector('.sc-who'); if (k || ms) PL.face(art, at.way); if (!ms || MO.reduced()) return; const pace = ms * 0.8;
      if (at.last === 'move') { const from = stateAt(p, trace, k - 1); PL.walk(art, at.way, pace); if (pace > 120 && from.run === at.run) PL.pass(map, from, at, land); PL.sound('step'); }
      else if (at.last === 'turn') PL.sound('turn');
      else if (at.last === 'pick') { art.animate([{ transform: 'none' }, { transform: 'scale(1.14)' }, { transform: 'none' }], { duration: ms, easing: 'ease-out' }); if (pace > 90) PL.take(root, map.querySelector(`[data-at="${at.x},${at.y}"]`), at.picked.length); PL.sound('star', undefined, 0); }
      else if (at.last === 'bump') { const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][at.way]; who.animate([0, 0.24, -0.07, 0].map(f => ({ translate: `calc(var(--tile) * ${f * dx}) calc(var(--tile) * ${f * dy})` })), { duration: Math.max(ms, 300), easing: 'ease-out' }); PL.knock(map, at, at.way); PL.sound('bump', undefined, 0); }
      else if (at.last === 'miss') { art.animate([0, -7, 6, -3, 0].map(x => ({ transform: `translateX(${x}%)` })), { duration: Math.max(ms, 300) }); PL.sound('tap', undefined, 0); }
    },
    done(root, p, report, how) {
      const who = root.querySelector('[data-rondo] .sc-who'); const map = root.querySelector('[data-map]'); const won = how === 'win'; if (won && report) { const at = stateAt(p, report.steps, report.steps.length); const sun = root.querySelector('[data-sun]'); sun.style.setProperty('--x', at.x + landOf(p).side); sun.style.setProperty('--y', at.y + 1); PL.arrived(map, [...at.seen, `${at.x},${at.y}`]); }
      map.classList.toggle('won', won); if (who && how !== 'free') SC.play(who, won ? ['cheer', 'clap'] : ['scratch', 'wave']);
    },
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
    html: p => `<div class="lab-bars${p.wanted ? ' covered' : ''}" data-bars role="img" aria-label="${p.lists[0].length} bars${p.wanted ? ', covered' : ''}"><p class="lab-which"><span data-which></span><span data-count></span></p><div class="lab-floor"><div class="lab-row" data-row></div>${PL.climberHtml()}</div></div>`,
    begin(root, p) { this.show(root, p, [], 0, { ms: 0 }); }, fit() {}, trace: (p, report) => report.steps,
    show(root, p, trace, k, { ms = 0 } = {}) {
      PL.rest(); const at = barsAt(p, trace, k); const row = root.querySelector('[data-row]'); const list = p.lists[at.run]; const most = Math.max(...list); const n = list.length;
      if (row.dataset.run !== String(at.run)) { row.dataset.run = at.run; row.parentElement.style.setProperty('--n', n); row.innerHTML = list.map(v => `<div class="lab-bar"><i><b>${v}</b></i></div>`).join('') + list.map((_, i) => `<small>${i}</small>`).join(''); [...row.querySelectorAll('.lab-bar')].forEach((b, i) => b.style.setProperty('--high', list[i] / most)); [...row.querySelectorAll('small')].forEach((b, i) => b.style.setProperty('--at', i)); ms = 0; }
      row.style.setProperty('--pace', `${Math.round(ms * 0.8)}ms`); root.querySelector('[data-bars]').classList.remove('won');
      [...row.querySelectorAll('.lab-bar')].forEach((b, i) => { b.style.setProperty('--at', at.order.indexOf(i)); b.classList.toggle('lit', at.lit.includes(i)); b.classList.toggle('open', !p.wanted || at.seen.includes(i) || at.taken === i); b.classList.toggle('taken', at.taken === i); });
      root.querySelector('[data-which]').textContent = `${which(p, at.run, 'Row')}${p.wanted ? `, wanted: ${p.wanted[at.run]}` : ''}`; root.querySelector('[data-count]').textContent = p.wanted ? `${at.seen.length} of ${p.looks} looks` : `${times(at.compared, 'compared')}, ${times(at.swapped, 'swapped')}`;
      const at0 = at.lit.length && k ? at.order.indexOf(at.lit[0]) : 0; const first = at.order[at0]; PL.stand(root, at0, !p.wanted || at.seen.includes(first) || at.taken === first ? list[first] / most : null, ms * 0.8); if (!ms) return;
      if (at.last === 'swap') PL.sound('snug', undefined, 150); else if (at.last === 'compare') PL.tone(list[at.lit[0]] / most, 90); else if (at.last === 'look') { PL.sound('flip', undefined, 0); PL.tone(list[at.lit[0]] / most, 0); } else if (at.last === 'take') PL.sound('star', undefined, 0);
    },
    /* A sorted row is a flight of stairs, so Rondo goes up. */
    done(root, p, report, how) {
      const won = how === 'win'; root.querySelector('[data-bars]').classList.toggle('won', won); const who = root.querySelector('[data-climber] .sc-who'); if (!report || how === 'free') { PL.rest(); return; } if (!won) { SC.play(who, ['scratch', 'think']); return; } if (p.wanted) { SC.play(who, ['cheer', 'clap']); return; }
      const at = barsAt(p, report.steps, report.steps.length); const list = p.lists[at.run]; const most = Math.max(...list); PL.stairs(root, at.order.map(i => list[i] / most), art => SC.play(art, ['cheer', 'clap']));
    },
  };

  // ───────── printed lines
  const linesHtml = out => (out.length ? out.map(o => `<button type="button" data-lab-do="line" data-v="${o.line}"${o.line ? ` title="Printed by line ${o.line}"` : ''}>${esc(o.text) || ' '}</button>`).join('') : '');
  const print = {
    html: () => PL.printerHtml('<p class="lab-none">What your code prints comes out here.</p>'),
    begin() {}, fit() {}, trace: (p, report) => { for (const s of report.steps) s.said = report.out.slice(0, s.out); return report.steps; },
    /* The names with what they hold, the one that just changed lit, and what is printed so far. */
    show(root, p, trace, k, { ms = 0 } = {}) {
      const now = k ? trace[k - 1] : null; const before = new Map(k > 1 ? trace[k - 2].vars : []); const box = root.querySelector('[data-vars]'); box.hidden = !now || !now.vars.length;
      box.innerHTML = now ? now.vars.map(([name, value]) => `<span class="${before.get(name) === value ? '' : 'new'}"><code>${esc(name)}</code><b>${esc(value) || ' '}</b></span>`).join('') : ''; const out = root.querySelector('[data-print]'); const had = k > 1 ? trace[k - 2].said.length : 0; const printer = root.querySelector('[data-printer]'); printer.dataset.how = k ? 'on' : '';
      out.innerHTML = now ? linesHtml(now.said) : ''; if (now && now.said.length > had) PL.feed(root, ms ? [...out.children].slice(had) : [], Math.min(ms * 0.8, 420));
    },
    done(root, p, report, how, { stepped = false } = {}) {
      const box = root.querySelector('[data-print]'); box.innerHTML = linesHtml(report.out) || '<p class="lab-none">It printed nothing.</p>'; root.querySelector('[data-printer]').dataset.how = how === 'free' ? (report.problem ? 'no' : 'on') : how; if (!stepped) PL.feed(root, [...box.children], 0); PL.reader(root, how === 'win' ? ['cheer', 'nod'] : how === 'no' ? ['scratch', 'wonder'] : ['nod', 'wonder']);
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
