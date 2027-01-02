/* The places around the tasks of the hands-on lab (ADR-041): a juice stall, a coffee shop, a room at night, a kitchen or a field. They show
   what the student's arrangement means: people walk away without juice, a machine stands in the shop, a room gets light. A place follows
   from the arrangement alone, right or wrong, so it never gives the answer away; the check is still the only thing that judges.

     html(t)                 the place of a task, or ''. `where` says if it belongs under the task ('side') or to the stage ('stage')
     show(root, t, s, o)     the place for this arrangement. o.first: it has just come, so nothing moves and nobody cheers
     react(root, t, s)       chemistry: the atoms fly from the left side to the right one

   Everything that moves is moved by CSS, from where it is now. With reduced motion it is simply there. */
(function () {
  'use strict';
  const HT = window.PerflwHandsTasks; const SC = window.PerflwScenes; const MO = window.PerflwMotion; const SND = window.PerflwSound; const { money } = HT;
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join(''); const within = (v, low, high) => Math.max(low, Math.min(high, v));
  const box = (cls, x, y, w, h, rx = 0) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/>`; const dot = (cls, x, y, r) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`; const way = (cls, d) => `<path class="${cls}" d="${d}"/>`;
  const rondo = () => `<div class="hs-who" data-hs-who>${SC.actor('ask', 'wave', { on: 'data-hd-do' })}</div>`;
  const put = (el, x, y, k = 1) => { el.style.transform = `translate(${x}px, ${y}px)${k === 1 ? '' : ` scale(${k})`}`; };
  const on = (el, name, yes) => { if (el) el.classList.toggle(name, Boolean(yes)); };
  /* Rondo says how it goes, once things stand still and only when that changed. */
  function feel(root, mood, moves, first) {
    const who = root.querySelector('[data-hs-who] .sc-who'); if (!who || who.dataset.mood === mood) return; who.dataset.mood = mood; clearTimeout(who.feels); if (first) return;
    who.feels = setTimeout(() => { if (who.isConnected) SC.play(who, moves); }, 320);
  }

  // ───────── economics: the street with the stall. One person and one glass stand for five.
  const PEOPLE = 20; const TONES = [2, 4, 6, 8, 1, 7, 5, 3, 9, 10];
  const person = i => `<g class="hs-one" data-i="${i}" data-tone="${TONES[i % TONES.length]}"><g class="hs-body"><path class="coat" d="M-10 0v-12a10 10 0 0 1 20 0V0z"/><circle class="head" cy="-28" r="8"/><path class="eyes" d="M-3 -29.5v1M3 -29.5v1"/><path class="glad" d="M-3 -25.4c1.6 2.2 4.4 2.2 6 0"/><path class="sad" d="M-3 -23.9c1.6-2 4.4-2 6 0"/><path class="cup" d="M8 -19h9l-1.4 11h-6.2z"/></g></g>`;
  const street = {
    where: 'stage',
    html: () => `<div class="hs-street" data-keep="street"><p class="hs-tell"><span>Buyers want <b data-hs-want></b></span><span>Sellers bring <b data-hs-bring></b></span></p><div class="hs-stand">
      <svg viewBox="0 0 860 156" aria-hidden="true"><g class="hs-sun"><circle r="13"/>${many(8, i => `<path d="M0 -18v-6" transform="rotate(${i * 45})"/>`)}</g><g class="hs-cloud"><path d="M-30 12a14 14 0 0 1 3-27 21 21 0 0 1 40-3 15 15 0 0 1 5 30z"/><path class="rain" d="M-20 18l-4 10M-4 18l-4 10M12 18l-4 10"/></g>${box('far', 336, 30, 6, 118)}${box('far', 518, 30, 6, 118)}${box('back', 342, 34, 176, 70)}</svg>${rondo()}
      <svg viewBox="0 0 860 156" aria-hidden="true">${many(8, i => way(i % 2 ? 'paper' : 'tone', `M${322 + i * 27} 8h27v20a13.5 13.5 0 0 1-27 0z`))}${box('board', 320, 100, 220, 7, 3)}${box('front', 328, 107, 204, 41)}<g class="hs-oranges">${many(8, i => dot('', i < 4 ? 343 + i * 16 : 469 + (i - 4) * 16, 128, 6.5))}</g>${box('sign', 404, 112, 52, 28, 7)}<text class="price" x="430" y="132" text-anchor="middle" data-hs-price></text>${way('ground', 'M0 149.5H860')}
        <g class="hs-glasses">${many(PEOPLE, i => `<path data-i="${i}" d="M${327 + i * 10.4} 86h8l-1.2 14h-5.6z"/>`)}</g>${Array.from({ length: PEOPLE }, (_, i) => i).sort((a, b) => (b % 2) - (a % 2) || a - b).map(person).join('')}</svg></div></div>`,
    show(root, t, s, { first = false } = {}) {
      const m = HT.marketOf(t, s); const [want, sold, bring] = [m.want, m.sold, m.bring].map(n => Math.round(n / 5)); root.querySelector('[data-hs-want]').textContent = m.want; root.querySelector('[data-hs-bring]').textContent = m.bring; root.querySelector('[data-hs-price]').textContent = money(m.price);
      for (const p of root.querySelectorAll('.hs-one')) { const i = Number(p.dataset.i); const has = i < sold; const waits = !has && i < want; on(p, 'has', has); on(p, 'waits', waits); on(p, 'away', !has && !waits); put(p, has ? 566 + i * 14.6 : waits ? 296 - (i - sold) * 14.6 : -26, 148 - (i % 2) * 13); p.style.setProperty('--late', `${(i % 10) * 16}ms`); }
      for (const g of root.querySelectorAll('.hs-glasses path')) on(g, 'there', Number(g.dataset.i) < bring - sold); [...root.querySelectorAll('.hs-oranges circle')].forEach((o, i) => on(o, 'there', i < 5 + s.s / 10));
      put(root.querySelector('.hs-sun'), 62, 52, within(1 + s.d / 40, 0.55, 1.8)); put(root.querySelector('.hs-cloud'), 786, 34, within(0.9 - s.s / 60, 0.4, 1.5)); on(root.querySelector('.hs-cloud'), 'wet', s.s < 0);
      feel(root, m.short ? 'short' : m.over ? 'over' : 'even', m.short ? ['surprise', 'scratch'] : m.over ? ['look', 'shrug'] : ['cheer', 'wave'], first);
    },
  };

  // ───────── accounting: the shop, filled by what the accounts hold
  const coin = (x, y) => `<g class="coin"><ellipse class="edge" cx="${x}" cy="${y + 2}" rx="8.5" ry="3.4"/><ellipse cx="${x}" cy="${y}" rx="8.5" ry="3.4"/></g>`; const COINS = 15; const note = (cls, x, name) => `<g class="hs-note ${cls}"><path class="paper" d="M${x} 16h54v40h-54z"/><circle class="tone" cx="${x + 27}" cy="17" r="3"/><text x="${x + 27}" y="33" text-anchor="middle">${name}</text><text class="n" x="${x + 27}" y="48" text-anchor="middle" data-hs-${cls}></text></g>`;
  const shop = {
    where: 'side',
    html: () => `<div class="hs-place hs-shop" data-keep="shop"><div class="hs-fit"><svg viewBox="0 0 300 190" aria-hidden="true">${box('wall', 0, 0, 300, 190, 14)}${box('back', 16, 16, 62, 52, 5)}${way('line', 'M47 16v52M16 42h62')}<g class="hs-open">${way('line', 'M98 12l12 10M134 12l-12 10')}${box('sign', 90, 22, 52, 22, 6)}<text x="116" y="37" text-anchor="middle" data-hs-open></text></g>${note('owe', 172, 'You owe')}${note('due', 234, 'They owe')}<g class="hs-rent there-not">${dot('ring', 116, 62, 6)}${way('key', 'M116 68v14M116 76h5M116 82h5')}</g></svg>${rondo()}
      <svg viewBox="0 0 300 190" aria-hidden="true"><g class="hs-thing machine">${box('metal', 198, 76, 40, 46, 5)}${box('dark', 204, 94, 28, 20, 3)}${way('metal', 'M214 94h8v7h-8z')}${dot('tone', 205, 84, 2.6)}${dot('tone', 214, 84, 2.6)}<path class="steam" d="M213 72c-4-5 4-7 0-12M223 72c-4-5 4-7 0-12"/></g><g class="hs-thing oven">${box('metal', 246, 82, 42, 40, 5)}${box('dark', 251, 94, 32, 22, 3)}${way('glow', 'M255 111h24')}${dot('tone', 254, 88, 2.2)}${dot('tone', 262, 88, 2.2)}</g>${box('board', 8, 121, 284, 7, 3)}${box('front', 14, 128, 272, 52)}${way('ground', 'M0 181H300')}
        <g class="hs-till">${box('metal', 22, 100, 34, 21, 4)}${box('dark', 27, 104, 24, 6, 2)}</g><g class="hs-coins">${many(COINS, i => coin(70 + (i % 3) * 19, 117 - Math.floor(i / 3) * 5))}</g><g class="hs-cups">${many(4, i => `<path d="M${132 + i * 15} 110h10l-1.4 11h-7.2z"/>`)}</g><g class="hs-sacks">${many(2, i => `<g><path class="sack" d="M${34 + i * 40} 180c-5-14-3-24 5-28l-4-6h18l-4 6c8 4 10 14 5 28z"/><path class="bean" d="M${44 + i * 40} 166c0-5 4-7 7-6s3 6-1 8-6 1-6-2z"/></g>`)}</g></svg></div></div>`,
    show(root, t, s, { first = false } = {}) {
      const holds = a => (t.accounts.includes(a) ? HT.balanceOf(t, s, a) : 0); const thing = (sel, yes) => on(root.querySelector(sel), 'there', yes); const owns = holds('equipment'); const late = t.n > 2; // what the shop has from the tasks before
      const cash = holds('cash'); [...root.querySelectorAll('.coin')].forEach((c, i) => on(c, 'there', i < within(Math.ceil(cash / 400), 0, COINS))); on(root.querySelector('.hs-till'), 'empty', cash < 0);
      const opened = t.n > 1 || holds('capital') > 0; root.querySelector('[data-hs-open]').textContent = opened ? 'Open' : 'Closed'; on(root.querySelector('.hs-place'), 'opened', opened); thing('.machine', owns >= 3000 || (late && !t.accounts.includes('equipment'))); thing('.oven', owns >= 6000 || t.n > 5);
      [...root.querySelectorAll('.hs-sacks > g')].forEach((g, i) => on(g, 'there', holds('supplies') > i * 400)); [...root.querySelectorAll('.hs-cups path')].forEach((c, i) => on(c, 'there', holds('sales') > i * 300)); thing('.hs-rent', holds('rent') > 0);
      for (const [name, a] of [['owe', 'payable'], ['due', 'receivable']]) { const n = holds(a); thing(`.hs-note.${name}`, n > 0); if (n > 0) root.querySelector(`[data-hs-${name}]`).textContent = money(n); } on(root.querySelector('.machine .steam'), 'there', holds('sales') > 0 && opened);
      const booked = Object.keys(s.put).length; const all = booked === HT.chipsOf(t).length; feel(root, cash < 0 ? 'broke' : all ? 'all' : booked ? 'some' : 'none', cash < 0 ? ['surprise', 'shrug'] : all ? ['nod', 'wave'] : ['look', 'wave'], first);
    },
  };

  // ───────── circuits: the room at night, in the numbers of the drawing. It gets as bright as its lamps.
  const STAND = { 'light-it': [320, 414], 'add-a-switch': [632, 414], 'in-a-row': [632, 414], 'side-by-side': [310, 414], 'only-one': [215, 414], 'the-stairs': [337, 254] }; // where Rondo stands, free of the parts
  const room = {
    where: 'stage',
    html(t) {
      const lamps = t.parts.filter(p => p.is === 'lamp'); const stairs = t.id === 'the-stairs';
      const things = stairs ? many(7, i => box('a', 120 + i * 62, 372 - i * 40, 70, 60 + i * 40)) : box('a', 268, 52, 118, 92, 8) + way('sky', 'M276 60h102v76H276z') + dot('moon', 352, 82, 12) + many(5, i => dot('star', [290, 306, 324, 296, 338][i], [74, 98, 72, 118, 116][i], 1.6)) + way('line', 'M327 52v92M268 98h118') + box('a', -128, 120, 150, 9, 4) + many(6, i => box(i % 2 ? 'b' : 'a', -118 + i * 20, [76, 84, 72, 80, 70, 86][i], 15, [44, 36, 48, 40, 50, 34][i], 2)) + way('a', 'M636 410v-70a26 26 0 0 1 52 0v16h120v-16a26 26 0 0 1 52 0v70z') + box('b', 672, 300, 152, 70, 22) + way('a', 'M30 410l8-44h40l8 44z') + way('b', 'M58 366c-34-10-44-40-40-62 24 6 38 26 40 46 2-26 18-50 44-56 4 30-12 62-44 72z');
      return `<div class="hs-room" data-keep="room"><svg viewBox="0 20 660 400" aria-hidden="true"><defs><radialGradient id="hs-light"><stop class="in" offset="0"/><stop class="mid" offset=".45"/><stop class="out" offset="1"/></radialGradient></defs><g class="hs-things">${box('floor', -900, 410, 2460, 400)}${things}</g>${lamps.map(p => `<circle class="hs-light" data-lamp="${p.id}" cx="${p.x}" cy="${p.y}" r="330" fill="url(#hs-light)"/>`).join('')}</svg><div class="hs-floor" data-hs-at="${STAND[t.id] || [320, 414]}">${rondo()}</div></div>`;
    },
    show(root, t, s, { first = false } = {}) {
      const flow = HT.currentsOf(t, s); const lit = t.parts.filter(p => p.is === 'lamp').map(p => (flow.short ? 0 : Math.min(1, flow.lamps[p.id]))); const most = Math.max(...lit); const place = root.querySelector('.hs-room');
      t.parts.filter(p => p.is === 'lamp').forEach((p, i) => root.querySelector(`[data-lamp="${p.id}"]`).style.setProperty('--level', lit[i])); place.style.setProperty('--light', most); const was = Number(place.dataset.lit || 0); place.dataset.lit = most;
      // Rondo stands on the floor of the drawing, however large that is now.
      const svg = place.querySelector('svg'); const m = svg.getScreenCTM(); const at = place.querySelector('.hs-floor'); if (m) { const r = place.getBoundingClientRect(); const p = new DOMPoint(...at.dataset.hsAt.split(',').map(Number)).matrixTransform(m); at.style.setProperty('--sc-size', `${76 * m.a}px`); at.style.transform = `translate(${p.x - r.left}px, ${p.y - r.top}px)`; }
      if (!first && SND) { if (flow.short && place.dataset.short !== 'yes') SND.play('short'); else if (most > was + 0.03) SND.play('glow'); } place.dataset.short = flow.short ? 'yes' : '';
      feel(root, flow.short ? 'short' : most > 0.9 ? 'bright' : most > 0.03 ? 'dim' : 'dark', flow.short ? ['surprise', 'shrug'] : most > 0.9 ? ['cheer', 'wave'] : most > 0.03 ? ['aha', 'wave'] : ['look', 'wonder'], first);
    },
  };

  // ───────── chemistry: where the reaction happens. The nearer the sides are to each other, the better it goes.
  const flame = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="hs-grow fire"><path class="hot" d="M0 0c-15 0-21-11-17-23 2 5 5 6 7 5-3-13 5-23 12-30-1 9 5 13 9 19 7 11 5 29-11 29z"/><path class="core" d="M0 0c-7 0-10-6-7-13 1 3 3 3 4 2 0-6 3-10 6-13 0 5 4 7 5 12 2 7-1 12-8 12z"/></g></g>`;
  const sprout = (x, k) => `<g class="hs-grow" transform="translate(${x} 160) scale(${k})"><path class="stem" d="M0 0v-34"/><path class="leaf" d="M0 -14c-13 0-19-7-20-16 12 0 19 6 20 16zM0 -22c12 0 18-7 19-16-12 0-18 6-19 16z"/></g>`;
  const SETS = {
    'make-water': () => way('glass', 'M172 78h74l-9 82h-56z') + `<g class="hs-rise"><path class="water" d="M181 158l-7-66q17-7 35 0t35 0l-7 66z"/></g>` + flame(80, 158, 1.5) + box('metal', 64, 158, 32, 6, 3) + `<g class="hs-drops">${many(3, i => way('water', `M${196 + i * 14} ${40 + (i % 2) * 12}c6 8 8 11 8 15a8 8 0 0 1-16 0c0-4 2-7 8-15z`))}</g>`,
    'make-ammonia': () => way('soil', 'M0 160q40-8 75 0t75 0 75 0 75 0v30H0z') + [44, 96, 148, 200, 252].map((x, i) => sprout(x, [1.25, 1.5, 1.35, 1.55, 1.3][i])).join(''),
    'burn-gas': () => box('metal', 60, 150, 180, 30, 6) + dot('dark', 84, 165, 5) + dot('dark', 104, 165, 5) + flame(122, 150, 0.95) + flame(150, 150, 1.1) + flame(178, 150, 0.95) + way('dark', 'M96 74h108v22a14 14 0 0 1-14 14h-80a14 14 0 0 1-14-14z') + box('metal', 90, 68, 120, 7, 3) + box('metal', 204, 80, 54, 8, 4) + `<path class="steam" d="M130 58c-6-8 6-12 0-20M150 58c-6-8 6-12 0-20M170 58c-6-8 6-12 0-20"/>`,
    'make-rust': () => way('iron', 'M76 54h22v112H76zM118 54h22v112h-22zM160 54h22v112h-22zM202 54h22v112h-22zM62 74h176v12H62zM62 134h176v12H62z') + `<g class="hs-rust">${way('rust', 'M76 54h22v112H76zM118 54h22v112h-22zM160 54h22v112h-22zM202 54h22v112h-22zM62 74h176v12H62zM62 134h176v12H62z')}</g>` + many(7, i => way('water', `M${40 + i * 36} ${24 + (i % 3) * 9}l-3 9`)),
    'burn-propane': () => box('metal', 46, 92, 56, 78, 16) + box('metal', 64, 78, 20, 16, 4) + way('pipe', 'M84 84c40-16 50 62 82 62') + way('dark', 'M150 140h96l-12 26h-72z') + way('line', 'M150 116h96') + flame(174, 142, 0.9) + flame(198, 142, 1.1) + flame(222, 142, 0.9) + box('metal', 168, 166, 5, 16) + box('metal', 224, 166, 5, 16),
    'make-sugar': () => `<g class="hs-sunny"><circle class="sun" cx="56" cy="48" r="20"/>${many(8, i => `<path class="ray" d="M56 20v-9" transform="rotate(${i * 45} 56 48)"/>`)}</g>` + way('pot', 'M168 146h56l-8 34h-40z') + `<g class="hs-grow" transform="translate(196 148)"><path class="stem" d="M0 0c0-30 2-60-2-96"/><path class="leaf" d="M0 -22c-30 2-46-12-50-34 28-2 46 10 50 34zM0 -44c26 2 44-12 48-32-26-2-44 10-48 32zM-1 -66c-22 0-34-12-36-28 20-2 34 8 36 28zM-2 -84c16 0 28-10 30-24-16-2-28 8-30 24z"/></g>`,
  };
  const reaction = {
    where: 'side', html: t => (SETS[t.id] ? `<div class="hs-place hs-lab${t.id === 'make-sugar' ? ' green' : ''}" data-keep="lab"><div class="hs-fit"><svg viewBox="0 0 300 190" aria-hidden="true">${box('wall', 0, 0, 300, 190, 14)}${way('ground', 'M0 181H300')}${SETS[t.id]()}</svg></div></div>` : ''),
    show(root, t, s) { const rows = HT.talliesOf(t, s); const even = rows.filter(r => r.left === r.right).length / rows.length; const place = root.querySelector('.hs-lab'); if (place) { place.style.setProperty('--power', even === 1 ? 1 : 0.16 + even * 0.3); on(place, 'on', even === 1); } },
  };
  /* Every atom on the left flies to its place on the right. One that has no place falls out, and a place that stays empty says so: that is
     what "no atom gets lost" means. */
  let flying = 0;
  function react(root, t, s) {
    const stage = root.querySelector('.hd-reaction'); if (!stage || MO.reduced()) return; const old = stage.querySelector('.hs-fly'); if (old) old.remove(); const [left, right] = [...stage.querySelectorAll('.hd-pot')]; const atomsIn = pot => [...pot.querySelectorAll('.hd-copies g')]; const from = atomsIn(left); const to = atomsIn(right); if (from.length + to.length > 240) return;
    const area = stage.getBoundingClientRect(); const spot = g => { const r = g.querySelector('circle').getBoundingClientRect(); return { x: r.left + r.width / 2 - area.left, y: r.top + r.height / 2 - area.top, r: r.width / 2 }; }; const arrow = stage.querySelector('.hd-arrow').getBoundingClientRect(); const mid = { x: arrow.left + arrow.width / 2 - area.left, y: arrow.top + arrow.height / 2 - area.top };
    const free = {}; for (const g of to) (free[g.dataset.el] = free[g.dataset.el] || []).push(g); const fly = document.createElement('div'); fly.className = 'hs-fly'; fly.setAttribute('aria-hidden', 'true'); const mine = ++flying; const ALL = 1500; const moves = [];
    from.forEach((g, i) => {
      const a = spot(g); const goal = (free[g.dataset.el] || []).shift(); const b = goal ? spot(goal) : null; const ball = document.createElement('i'); ball.dataset.tone = g.dataset.tone; ball.textContent = g.dataset.el; ball.style.setProperty('--r', `${a.r}px`); fly.append(ball);
      const turn = i * 2.4; const ring = 12 + Math.sqrt(i) * 9; const c = { x: mid.x + Math.cos(turn) * ring, y: mid.y + Math.sin(turn) * ring }; const at = (p, k = 1) => `translate(${p.x}px, ${p.y}px) scale(${k})`; const late = Math.min(300, i * 12);
      const end = b ? { transform: at(b, b.r / a.r), opacity: 1 } : { transform: at({ x: c.x + Math.cos(turn) * 30, y: area.height + 30 }), opacity: 0 }; if (!b) ball.classList.add('lost');
      moves.push([ball, [{ transform: at(a), opacity: 1, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: at(c, 0.9), opacity: 1, offset: 0.42, easing: 'ease-in-out' }, { transform: at({ x: mid.x + Math.cos(turn + 1.6) * ring, y: mid.y + Math.sin(turn + 1.6) * ring }, 0.9), opacity: 1, offset: 0.6, easing: 'cubic-bezier(.3,0,.2,1)' }, end], { duration: ALL - 300, delay: late, fill: 'both' }]);
      if (goal) moves.push([goal, [{ opacity: 0 }, { opacity: 0, offset: 0.97 }, { opacity: 1 }], { duration: ALL - 300 + late }]);
    });
    for (const g of Object.values(free).flat()) { g.classList.add('missing'); moves.push([g, [{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: ALL }]); }
    for (const g of from) moves.push([g, [{ opacity: 0.16 }, { opacity: 0.16, offset: 0.9 }, { opacity: 1 }], { duration: ALL + 500 }]); stage.append(fly); for (const [el, frames, how] of moves) el.animate(frames, how); setTimeout(() => { if (mine === flying) fly.remove(); }, ALL + 60);
    if (SND) SND.play('react');
  }

  const PLACES = { market: street, ledger: shop, circuit: room, atoms: reaction }; const of = t => (t.own ? null : PLACES[t.kind]);
  /* What is on the card of the lab: a stall, a flask and a lamp. */
  const artHtml = () => `<span class="lab-art hs-art" aria-hidden="true"><svg viewBox="0 0 480 132" preserveAspectRatio="xMidYMid slice"><g class="sun"><circle cx="66" cy="38" r="12"/><path d="M66 14v6M66 56v6M42 38h6M84 38h6M49 21l4 4M79 51l4 4M83 21l-4 4M53 51l-4 4"/></g><path class="ground" d="M30 120h420"/>
      <path class="post" d="M152 44h5v76h-5zM283 44h5v76h-5z"/>${[0, 1, 2, 3, 4, 5].map(i => `<path class="${i % 2 ? 'pale' : 'tone'}" d="M${146 + i * 24.6} 18h24.6v24a12.3 9 0 0 1-24.6 0z"/>`).join('')}<path class="desk" d="M146 86h148v34H146z"/><path class="top" d="M140 80h160v8H140z"/><g class="fruit"><circle cx="164" cy="74" r="6"/><circle cx="177" cy="74" r="6"/><circle cx="170" cy="64" r="6"/></g>
      <path class="desk" d="M344 98h92v22h-92z"/><path class="top" d="M338 92h104v8H338z"/><path class="water" d="M361 76h26l8 13a3 3 0 0 1-3 4h-36a3 3 0 0 1-3-4z"/><path class="glass" d="M368 48v14l-16 27a3 3 0 0 0 3 4h38a3 3 0 0 0 3-4L380 62V48M364 48h20"/><g class="rise"><circle cx="370" cy="84" r="2.5"/><circle cx="379" cy="80" r="2"/><circle cx="374" cy="74" r="1.8"/></g>
      <path class="cord" d="M422 0v34"/><circle class="shine" cx="422" cy="45" r="24"/><path class="cap" d="M417 32h10v6h-10z"/><circle class="bulb" cx="422" cy="46" r="9"/></svg>${SC.actor('tell', 'show')}</span>`;

  window.PerflwHandsScenes = Object.freeze({ artHtml, whereOf: t => (of(t) ? of(t).where : ''), html: t => (of(t) ? of(t).html(t) : ''), show(root, t, s, o) { const p = of(t); if (p && root.querySelector('[data-keep]')) p.show(root, t, s, o); }, react });
})();
