/* What the student works on in the hands-on lab (ADR-038). One stage per kind of task (hands-tasks.js has the rules), all with the same
   few functions, so another kind needs an entry here and nothing in hands.js:

     html(t, s, o)          its picture, drawn from the arrangement alone. o.pick: what is picked up, o.told: after a check
     press(t, s, what, v, o)  something was clicked or chosen with a key: { state } a new arrangement, { pick } something picked up, or null
     grab(t, el)            what a pointer that goes down here holds, or ''
     drag(t, s, held, at, root)  the arrangement while it is dragged to this point { x, y, el }, or null
     drop(t, s, held, at, root)  the same when it is let go
     arrow(t, s, held, by)  the arrangement after an arrow key on it, or null
     says(t, s)             what is on the screen, in words, for a screen reader
     sound(what)            what a change sounds like: the thing that was pressed, or 'drop'

   The picture is brought to the new arrangement element by element (MO.patch), so what is still there moves on from its place. data-t puts
   a part of a drawing somewhere (hands.js), data-flip is the name of a card that may change its place.

   Everything that can be dragged can also be done with a click or with the keys. */
(function () {
  'use strict';
  const HT = window.PerflwHandsTasks; const SCN = window.PerflwHandsScenes; const MO = window.PerflwMotion;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const { money, STEP, MOST_SHIFT } = HT; const within = (v, low, high) => Math.max(low, Math.min(high, v)); const snap = v => Math.round(v / STEP) * STEP;
  const mark = ok => `<i class="hd-mark ${ok ? 'ok' : 'no'}"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ok ? 'm4.5 10.5 3.6 3.6 7.4-8' : 'm5.5 5.5 9 9M14.5 5.5l-9 9'}"/></svg><span class="sr-only">${ok ? 'right' : 'not right'}</span></i>`;
  /* A point of the window in the numbers of an svg. */
  const inside = (svg, x, y) => { const m = svg.getScreenCTM(); return m ? new DOMPoint(x, y).matrixTransform(m.inverse()) : { x: 0, y: 0 }; };

  // ───────── the market. In the drawing: glasses to the right (5 each), price upwards (3.4 each).
  const G = { x: 70, y: 20, w: 500, h: 340 }; const gx = q => G.x + q * 5; const gy = p => G.y + G.h - p * 3.4;
  /* The two ends of a line between 0 and 100 glasses. With only two points its way from one place to the next can be drawn. */
  const LINES = { d: { at: (p, by) => 100 - p + by, low: by => Math.max(0, by), high: by => Math.min(100, 100 + by), knob: 0.82, name: 'Buyers' }, s: { at: (p, by) => p + by, low: by => Math.max(0, -by), high: by => Math.min(100, 100 - by), knob: 0.84, name: 'Sellers' } };
  const market = {
    html(t, s) {
      const m = HT.marketOf(t, s); const can = x => t.can.includes(x); const path = (L, by) => `M${gx(L.at(L.low(by), by))} ${gy(L.low(by))}L${gx(L.at(L.high(by), by))} ${gy(L.high(by))}`;
      const grip = (what, name, v) => {
        const L = LINES[what]; const on = can(what); const p = L.low(v) + (L.high(v) - L.low(v)) * L.knob; const tag = what === 'd' ? L.low(v) : L.high(v);
        return `<g class="hd-line ${what}${on ? ' can' : ''}"${on ? ` data-hd-grab="${what}" tabindex="0" role="slider" aria-label="${name}" aria-valuemin="${-MOST_SHIFT}" aria-valuemax="${MOST_SHIFT}" aria-valuenow="${v}" aria-valuetext="${v > 0 ? `${v} more` : v < 0 ? `${-v} fewer` : 'as at first'}"` : ''}><path class="was${v ? '' : ' off'}" d="${path(L, 0)}"/><path class="hit" d="${path(L, v)}"/><path class="ink" d="${path(L, v)}"/>${on ? `<g data-t="${gx(L.at(p, v))},${gy(p)}"><circle class="knob" r="11"/><path class="ways" d="M-4 -4l-3.5 4 3.5 4M4 -4l3.5 4-3.5 4"/></g>` : ''}<g data-t="${gx(L.at(tag, v)) + (what === 'd' ? 12 : -12)},${gy(tag) + (what === 'd' ? 2 : 4)}"><text${what === 'd' ? '' : ' text-anchor="end"'}>${L.name}</text></g></g>`;
      };
      const y = gy(m.price); const a = Math.min(m.want, m.bring); const b = Math.max(m.want, m.bring); const on = can('price'); const gap = b > a;
      const price = `<g class="hd-price${on ? ' can' : ''}" data-t="0,${y}"${on ? ` data-hd-grab="price" tabindex="0" role="slider" aria-label="Price" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.price}" aria-valuetext="${money(s.price)}"` : ''}><path class="hit" d="M${G.x} 0H${G.x + G.w}"/><path class="ink" d="M${G.x} 0H${G.x + G.w}"/><path class="gap ${m.over ? 'over' : 'short'}${gap ? '' : ' off'}" d="M${gx(a)} 0L${gx(b)} 0"/><circle class="meet${gap ? ' off' : ''}" cx="${gx((a + b) / 2)}" r="8"/><g data-t="${gx((a + b) / 2)},${y > G.y + 40 ? -13 : 27}"><text class="gap-n${gap ? '' : ' off'}" text-anchor="middle">${m.over ? `${m.over} left over` : `${m.short} go without`}</text></g><rect class="tag" x="2" y="-15" width="64" height="30" rx="15"/><text class="tag-n" x="34" y="5" text-anchor="middle">${money(m.price)}</text></g>`;
      const cap = can('cap') ? `<rect class="hd-wall" x="${G.x}" y="${G.y}" width="${G.w}" height="${Math.max(0, gy(s.cap) - G.y)}"/><g class="hd-cap can" data-t="0,${gy(s.cap)}" data-hd-grab="cap" tabindex="0" role="slider" aria-label="Highest price by law" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.cap}" aria-valuetext="${money(s.cap)}"><path class="hit" d="M${G.x} 0H${G.x + G.w + 40}"/><path class="ink" d="M${G.x} 0H${G.x + G.w}"/><rect class="tag" x="${G.x + G.w - 128}" y="-15" width="128" height="30" rx="15"/><text class="tag-n" x="${G.x + G.w - 64}" y="5" text-anchor="middle">At most ${money(s.cap)}</text></g>` : '';
      const grid = [25, 50, 75, 100].map(v => `<path class="grid" d="M${G.x} ${gy(v)}H${G.x + G.w}M${gx(v)} ${G.y}V${G.y + G.h}"/>`).join('') + [0, 50, 100].map(v => `<text class="num" x="${gx(v)}" y="${G.y + G.h + 22}" text-anchor="middle">${v}</text>`).join('');
      return `<div class="hd-market"><svg viewBox="0 0 640 400" data-hd-svg role="group" aria-label="The market">${grid}<path class="axis" d="M${G.x} ${G.y}V${G.y + G.h}H${G.x + G.w}"/><text class="num" x="${G.x + G.w}" y="${G.y + G.h + 38}" text-anchor="end">Glasses of juice</text>${grip('d', 'Line of the buyers', s.d)}${grip('s', 'Line of the sellers', s.s)}${price}${cap}</svg>${SCN.html(t)}</div>`;
    },
    sound: () => 'notch',
    press: () => null, grab: (t, el) => { const g = el.closest('[data-hd-grab]'); return g ? g.dataset.hdGrab : ''; },
    drag(t, s, held, at, root) {
      const p = inside(root.querySelector('[data-hd-svg]'), at.x, at.y); const price = within((G.y + G.h - p.y) / 3.4, 0, 100); const glasses = (p.x - G.x) / 5;
      // A line follows the hand sideways: how far it is from where the line was at this height.
      const to = held === 'price' || held === 'cap' ? snap(price) : within(snap(held === 'd' ? glasses - (100 - price) : glasses - price), -MOST_SHIFT, MOST_SHIFT); return to === s[held] ? null : { ...s, [held]: to };
    },
    drop: () => null, arrow(t, s, held, by) { const up = held === 'price' || held === 'cap'; const way = up ? -by[1] || by[0] : by[0] || -by[1]; const to = up ? within(s[held] + way * STEP, 0, 100) : within(s[held] + way * STEP, -MOST_SHIFT, MOST_SHIFT); return { ...s, [held]: to }; },
    says(t, s) { const m = HT.marketOf(t, s); return `Price ${m.price} pesos. Buyers want ${m.want}, sellers bring ${m.bring}.`; },
  };

  // ───────── the ledger
  const ledger = {
    html(t, s, o) {
      const chips = HT.chipsOf(t); const chip = (c, i, small) => `<button class="hd-chip${o.pick === String(i) ? ' pick' : ''}${small ? ' in' : ''}" type="button" data-hd-do="chip" data-v="${i}" data-hd-drag="${i}" data-flip="chip-${i}" aria-pressed="${o.pick === String(i)}">${money(c.amount)}</button>`;
      const sum = side => chips.reduce((n, c, i) => n + (s.put[i] && s.put[i].endsWith(side) ? c.amount : 0), 0); const [l, r] = HT.SIDES.map(sum); const tilt = l === r ? 0 : (r > l ? 1 : -1) * Math.min(9, 3 + Math.abs(l - r) / Math.max(l, r) * 6); const res = o.told ? HT.KINDS.ledger.judge(t, s).results : null;
      const scale = `<div class="hd-scale" role="img" aria-label="Left ${money(l)}, right ${money(r)}"><svg viewBox="0 0 220 96" aria-hidden="true"><path class="foot" d="M110 30V84M82 86h56"/><g class="beam" data-tilt="${tilt}"><path d="M28 30H192"/><path class="pan" d="M8 46h40M172 46h40M28 30v16M192 30v16"/></g><circle cx="110" cy="30" r="5"/></svg><p><b>${money(l)}</b><span>${l === r ? (l ? 'In balance' : 'Empty') : 'Not in balance'}</span><b>${money(r)}</b></p></div>`;
      const event = (e, k) => `<li class="${res ? (res[k].ok ? 'ok' : 'no') : ''}">${res ? mark(res[k].ok) : `<i class="hd-mark">${k + 1}</i>`}<span>${esc(e.say)}</span><div>${chips.map((c, i) => (c.event === k && !s.put[i] ? chip(c, i) : '')).join('')}</div></li>`;
      const account = a => { const A = HT.ACCOUNTS[a]; const side = x => `<div class="hd-side" data-hd-drop="${a}:${x}"><button type="button" class="hd-put" data-hd-do="put" data-v="${a}:${x}" aria-label="${esc(A.name)}, ${x} side"><small>${x === 'left' ? 'Left' : 'Right'}</small></button>${chips.map((c, i) => (s.put[i] === `${a}:${x}` ? chip(c, i, true) : '')).join('')}</div>`; return `<section class="hd-account" aria-label="${esc(A.name)}"><header><h2>${esc(A.name)}</h2><span>${esc(A.note || HT.KINDS_OF[A.kind])}</span></header><div class="hd-t">${side('left')}${side('right')}</div><footer>${money(Math.abs(HT.balanceOf(t, s, a)))}${HT.balanceOf(t, s, a) < 0 ? ' too little' : ''}</footer></section>`; };
      return `<div class="hd-ledger${o.pick ? ' picked' : ''}"><div class="hd-events"><ol>${t.events.map(event).join('')}</ol>${scale}</div><div class="hd-accounts" data-n="${t.accounts.length}">${t.accounts.map(account).join('')}</div></div>`;
    },
    press(t, s, what, v, o) {
      if (what === 'chip') { if (o.pick === v) { if (!s.put[v]) return { pick: '' }; const put = { ...s.put }; delete put[v]; return { state: { put }, pick: '' }; } return { pick: v }; }
      if (what !== 'put') return null; const next = o.pick || String(HT.chipsOf(t).findIndex((_, i) => !s.put[i])); return next === '-1' ? null : { state: { put: { ...s.put, [next]: v } }, pick: '' };
    },
    sound: what => (what === 'chip' ? 'tap' : 'coin'), grab: (t, el) => { const c = el.closest('[data-hd-drag]'); return c ? c.dataset.hdDrag : ''; }, drag: () => null,
    drop(t, s, held, at) { const to = at.el && at.el.closest('[data-hd-drop]'); if (to) return { put: { ...s.put, [held]: to.dataset.hdDrop } }; if (!s.put[held]) return null; const put = { ...s.put }; delete put[held]; return { put }; }, arrow: () => null,
    after(root) { const beam = root.querySelector('.beam'); if (beam) beam.style.setProperty('--tilt', `${beam.dataset.tilt}deg`); },
    says: (t, s) => `${HT.chipsOf(t).filter((_, i) => s.put[i]).length} of ${HT.chipsOf(t).length} amounts are in the book.`,
  };

  // ───────── circuits
  const SPOTS = { battery: { '+': [0, -52], '-': [0, 52] }, lamp: { a: [-62, 0], b: [62, 0] }, switch: { a: [-58, 0], b: [58, 0] }, twoway: { c: [-58, 0], 1: [58, -32], 2: [58, 32] } };
  const spotOf = (t, end) => { const [id, e] = end.split('.'); const p = t.parts.find(x => x.id === id); const [x, y] = SPOTS[p.is][e]; return [p.x + (p.flip ? -x : x), p.y + y]; };
  const nameOf = (t, end) => { const [id, e] = end.split('.'); const p = t.parts.find(x => x.id === id); return p.is === 'battery' ? `Battery, ${e === '+' ? 'plus' : 'minus'}` : `${p.name}, ${{ a: 'left dot', b: 'right dot', c: 'single dot', 1: 'upper dot', 2: 'lower dot' }[e]}`; };
  /* A wire leaves its dot straight out of the part and a long one hangs, so it runs around a lamp instead of over it. */
  const outOf = (t, end) => { const [id, e] = end.split('.'); const p = t.parts.find(x => x.id === id); return p.is === 'battery' ? [0, e === '+' ? -1 : 1] : [Math.sign(SPOTS[p.is][e][0]) * (p.flip ? -1 : 1), 0]; };
  const wirePath = ([ax, ay], [bx, by], [au, av] = [0, 0], [bu, bv] = [0, 0]) => { const far = Math.hypot(bx - ax, by - ay); const out = Math.min(70, far * 0.3); const hang = far > 260 ? 62 : 0; return `M${ax} ${ay}C${ax + au * out} ${ay + av * out + (av < 0 ? 0 : hang)} ${bx + bu * out} ${by + bv * out * (hang ? 0.4 : 1) + (bv < 0 ? 0 : hang)} ${bx} ${by}`; };
  const wireOf = (t, a, b) => wirePath(spotOf(t, a), spotOf(t, b), outOf(t, a), outOf(t, b));
  const circuit = {
    html(t, s, o) {
      const flow = HT.currentsOf(t, s); const level = id => (flow.short ? 0 : Math.round(flow.lamps[id] * 100) / 100);
      const part = p => {
        if (p.is === 'battery') return `<g class="hd-part battery" transform="translate(${p.x} ${p.y})"><path class="lead" d="M0 -52V52"/><rect x="-25" y="-36" width="50" height="72" rx="10"/><rect class="top" x="-25" y="-36" width="50" height="22" rx="10"/><path class="sign" d="M-6 -25H6M0 -31V-19M-6 24H6"/><text x="-36" y="5" text-anchor="end">9 V</text></g>`;
        if (p.is === 'lamp') { const on = level(p.id); return `<g class="hd-part lamp${on > 0.03 ? ' on' : ''}" data-level="${on}" transform="translate(${p.x} ${p.y})"><path class="lead" d="M-62 0H62"/><circle class="halo" r="50"/><circle class="bulb" r="25"/><path class="coil" d="M-15 0c0-12 10-12 10 0s10 12 10 0 10-12 10 0"/><text y="-34" text-anchor="middle">${esc(p.name)}${on > 0.03 && on < 0.9 ? ', dim' : ''}</text></g>`; }
        const on = s.on[p.id]; const way = p.is === 'switch' ? (on ? 'M-34 0L34 0' : 'M-34 0L24 -32') : on ? 'M-34 0L34 32' : 'M-34 0L34 -32'; const leads = p.is === 'switch' ? 'M-58 0H-34M34 0H58' : 'M-58 0H-34M34 -32H58M34 32H58';
        return `<g class="hd-part switch${on ? ' on' : ''}" transform="translate(${p.x} ${p.y})"><g data-hd-do="flip" data-v="${p.id}" tabindex="0" role="switch" aria-checked="${on}" aria-label="${esc(p.name)}"><rect class="plate" x="-44" y="-48" width="88" height="96" rx="16"/><g${p.flip ? ' transform="scale(-1 1)"' : ''}><path class="lead" d="${leads}"/><path class="arm" d="${way}"/><circle class="pin" cx="-34" r="4"/>${p.is === 'switch' ? '<circle class="pin" cx="34" r="4"/>' : '<circle class="pin" cx="34" cy="-32" r="4"/><circle class="pin" cx="34" cy="32" r="4"/>'}</g></g><text y="-58" text-anchor="middle">${esc(p.name)}${p.is === 'switch' ? (on ? ', on' : ', off') : ''}</text></g>`;
      };
      const wires = s.wires.map(([a, b], i) => { const i2 = flow.wires[i]; const live = !flow.short && Math.abs(i2) > 0.02; const d = i2 < 0 ? wireOf(t, b, a) : wireOf(t, a, b); return `<g class="hd-wire${live ? ' live' : ''}${flow.short && Math.abs(i2) > 20 ? ' hot' : ''}" data-hd-do="cut" data-v="${i}" data-key="${[a, b].join(' ')}" tabindex="0" role="button" aria-label="Wire from ${esc(nameOf(t, a))} to ${esc(nameOf(t, b))}. Take it away"><path class="hit" d="${d}"/><path class="ink" pathLength="1" d="${d}"/>${live ? `<path class="flow" d="${d}"/>` : ''}</g>`; }).join('');
      const dots = t.parts.flatMap(p => HT.ENDS[p.is].map(e => `${p.id}.${e}`)).map(e => { const [x, y] = spotOf(t, e); return `<g class="hd-dot${o.pick === e ? ' pick' : ''}" data-hd-do="dot" data-v="${e}" data-hd-drag="${e}" tabindex="0" role="button" aria-pressed="${o.pick === e}" aria-label="${esc(nameOf(t, e))}"><circle class="hit" cx="${x}" cy="${y}" r="22"/><circle class="ink" cx="${x}" cy="${y}" r="9"/></g>`; }).join('');
      return `<div class="hd-circuit${flow.short ? ' short' : ''}${o.pick ? ' picked' : ''}">${SCN.html(t)}<svg viewBox="0 20 660 400" data-hd-svg role="group" aria-label="The circuit">${t.parts.map(part).join('')}${wires}<path class="hd-loose" data-hd-loose d=""/>${dots}</svg>${flow.short ? '<p class="hd-warn">Short circuit. The battery switched itself off.</p>' : ''}</div>`;
    },
    sound: what => ({ flip: 'flip', cut: 'off' })[what] || 'snug',
    join(s, a, b) { if (a === b || s.wires.some(w => w.includes(a) && w.includes(b))) return null; return { ...s, wires: [...s.wires, [a, b]] }; },
    press(t, s, what, v, o) {
      if (what === 'flip') return { state: { ...s, on: { ...s.on, [v]: !s.on[v] } }, pick: o.pick }; if (what === 'cut') return { state: { ...s, wires: s.wires.filter((_, i) => i !== Number(v)) }, pick: '' }; if (what !== 'dot') return null;
      if (!o.pick) return { pick: v }; const state = circuit.join(s, o.pick, v); return state ? { state, pick: '' } : { pick: '' };
    },
    grab: ledger.grab,
    drag(t, s, held, at, root) { const loose = root.querySelector('[data-hd-loose]'); const p = inside(root.querySelector('[data-hd-svg]'), at.x, at.y); loose.setAttribute('d', wirePath(spotOf(t, held), [p.x, p.y], outOf(t, held))); return null; },
    drop(t, s, held, at, root) { root.querySelector('[data-hd-loose]').setAttribute('d', ''); const to = at.el && at.el.closest('[data-hd-drag]'); return to ? circuit.join(s, held, to.dataset.hdDrag) : null; }, arrow: () => null,
    after(root) { for (const l of root.querySelectorAll('.lamp')) l.style.setProperty('--level', l.dataset.level); },
    says(t, s) { const f = HT.currentsOf(t, s); return f.short ? 'Short circuit.' : t.parts.filter(p => p.is === 'lamp').map(p => `${p.name} ${f.lamps[p.id] > 0.9 ? 'shines fully' : f.lamps[p.id] > 0.03 ? 'is dim' : 'is dark'}`).join('. '); },
  };

  // ───────── reactions. Each element has its own color, size and letter.
  const SIZE = { H: 0.36, O: 0.56, C: 0.55, N: 0.56, Fe: 0.66 }; const TONE = { H: 10, O: 1, C: 7, N: 2, Fe: 5 };
  const boxOf = f => HT.MOLECULES[f].reduce((b, [el, x, y]) => [Math.max(b[0], Math.abs(x) + SIZE[el]), Math.max(b[1], Math.abs(y) + SIZE[el])], [0, 0]);
  const formula = f => esc(f).replace(/(\d+)/g, '<sub>$1</sub>');
  const molecule = f => { const [w, h] = boxOf(f); return `<svg viewBox="${-w - 0.05} ${-h - 0.05} ${2 * w + 0.1} ${2 * h + 0.1}" data-wide="${2 * w}" aria-hidden="true">${HT.MOLECULES[f].map(([el, x, y]) => `<g data-tone="${TONE[el]}" data-el="${el}"><circle cx="${x}" cy="${y}" r="${SIZE[el]}"/><text x="${x}" y="${y + SIZE[el] * 0.34}" font-size="${SIZE[el] * (el.length > 1 ? 0.8 : 0.98)}" text-anchor="middle">${el}</text></g>`).join('')}</svg>`; };
  const atoms = {
    html(t, s, o) {
      const all = [...t.left, ...t.right]; const one = i => { const f = all[i]; const n = s.n[i]; return `<div class="hd-mol"><div class="hd-copies" data-n="${n > 4 ? 'many' : n > 2 ? 'few' : 'one'}">${Array.from({ length: n }, () => molecule(f)).join('')}</div><div class="hd-count"><button type="button" class="icon-btn" data-hd-do="less" data-v="${i}" aria-label="One ${f} less"${n <= 1 ? ' disabled' : ''}>−</button><b>${n}</b><span>${formula(f)}</span><button type="button" class="icon-btn" data-hd-do="more" data-v="${i}" aria-label="One ${f} more"${n >= HT.MOST_OF ? ' disabled' : ''}>+</button></div></div>`; };
      const side = (from, to, name) => `<section class="hd-pot" aria-label="${name}">${Array.from({ length: to - from }, (_, k) => one(from + k)).join('<i class="hd-plus" aria-hidden="true">+</i>')}</section>`; const rows = HT.talliesOf(t, s); const most = Math.max(...rows.flatMap(r => [r.left, r.right]));
      const bar = (r, k) => `<div class="hd-bar ${k}" data-share="${r[k] / most}"><i></i><b>${r[k]}</b></div>`;
      return `<div class="hd-atoms"><div class="hd-reaction">${side(0, t.left.length, 'Before')}<svg class="hd-arrow" viewBox="0 0 48 24" aria-hidden="true"><path d="M3 12h40M34 4l9 8-9 8"/></svg>${side(t.left.length, all.length, 'After')}</div><div class="hd-tally" role="group" aria-label="Atoms on both sides"><p><span>Before</span><span>After</span></p>${rows.map(r => `<div class="hd-el${r.left === r.right ? ' even' : ''}" data-tone="${TONE[r.el]}">${bar(r, 'left')}<span>${r.name}${r.left === r.right ? mark(true) : ''}</span>${bar(r, 'right')}</div>`).join('')}</div></div>`;
    },
    sound: what => (what === 'less' ? 'off' : 'pop'),
    press(t, s, what, v) { const by = { more: 1, less: -1 }[what]; if (!by) return null; const i = Number(v); const n = s.n.map((x, k) => (k === i ? within(x + by, 1, HT.MOST_OF) : x)); return { state: { n }, pick: '' }; },
    grab: () => '', drag: () => null, drop: () => null, arrow: () => null,
    after(root) { for (const b of root.querySelectorAll('[data-share]')) b.style.setProperty('--share', b.dataset.share); for (const m of root.querySelectorAll('.hd-copies svg')) m.style.setProperty('--wide', m.dataset.wide); },
    says: (t, s) => HT.talliesOf(t, s).map(r => `${r.name}: ${r.left} before, ${r.right} after`).join('. '),
  };

  // ───────── the boards of the student
  const told = (t, s, o, i) => (o.told ? mark(HT.KINDS[t.kind].right(t, s, i)) : ''); const state = (t, s, o, i) => (o.told ? (HT.KINDS[t.kind].right(t, s, i) ? ' ok' : ' no') : '');
  const connect = {
    html(t, s, o) {
      const from = Object.fromEntries(Object.entries(s.links).map(([a, b]) => [b, a])); const card = (side, i, text) => { const v = `${side}${i}`; const on = side === 'l' ? s.links[i] !== undefined : from[i] !== undefined; const k = side === 'l' ? i : from[i]; return `<button class="hd-card ${side}${o.pick === v ? ' pick' : ''}${on ? ` on${state(t, s, o, k)}` : ''}" type="button" data-hd-do="end" data-v="${v}" data-hd-drag="${v}" aria-pressed="${o.pick === v}">${side === 'l' && on ? told(t, s, o, i) : ''}<span>${esc(text)}</span><i class="hd-pin" data-pin="${v}"></i></button>`; };
      return `<div class="hd-connect${o.pick ? ' picked' : ''}"><div class="hd-col">${t.pairs.map((p, i) => card('l', i, p[0])).join('')}</div><svg data-hd-lines aria-hidden="true"></svg><div class="hd-col">${HT.mixed(t.pairs.length, t.turn).map(i => card('r', i, t.pairs[i][1])).join('')}</div></div>`;
    },
    link(s, a, b) { if (a[0] === b[0]) return null; const [l, r] = a[0] === 'l' ? [a, b] : [b, a]; const links = Object.fromEntries(Object.entries(s.links).filter(([k, v]) => k !== l.slice(1) && v !== Number(r.slice(1)))); links[l.slice(1)] = Number(r.slice(1)); return { links }; },
    press(t, s, what, v, o) { if (what !== 'end') return null; if (o.pick && o.pick !== v && o.pick[0] !== v[0]) return { state: connect.link(s, o.pick, v), pick: '' }; if (o.pick === v) { const n = v.slice(1); const links = Object.fromEntries(Object.entries(s.links).filter(([a, b]) => (v[0] === 'l' ? a !== n : b !== Number(n)))); return Object.keys(links).length === Object.keys(s.links).length ? { pick: '' } : { state: { links }, pick: '' }; } return { pick: v }; },
    grab: ledger.grab, lines(t, s, o, root, loose = null) {
      const svg = root.querySelector('[data-hd-lines]'); if (!svg) return; const box = svg.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${Math.max(1, box.width)} ${Math.max(1, box.height)}`); const at = v => { const r = root.querySelector(`[data-pin="${v}"]`).getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top]; };
      const path = ([ax, ay], [bx, by]) => `M${ax} ${ay}C${(ax + bx) / 2} ${ay} ${(ax + bx) / 2} ${by} ${bx} ${by}`; MO.patch(svg, Object.entries(s.links).map(([a, b]) => `<path class="tie${state(t, s, o, a)}" data-key="${a}-${b}" pathLength="1" d="${path(at(`l${a}`), at(`r${b}`))}"/>`).join('') + (loose ? `<path class="loose" d="${path(at(loose.from), [loose.x - box.left, loose.y - box.top])}"/>` : ''));
    },
    drag(t, s, held, at, root) { connect.lines(t, s, {}, root, { from: held, x: at.x, y: at.y }); return null; }, drop(t, s, held, at, root) { connect.lines(t, s, {}, root); const to = at.el && at.el.closest('[data-hd-drag]'); return to ? connect.link(s, held, to.dataset.hdDrag) : null; }, arrow: () => null,
    after(root, t, s, o) { connect.lines(t, s, o, root); }, says: (t, s) => `${Object.keys(s.links).length} of ${t.pairs.length} connected.`,
  };
  const moved = (list, from, to) => { const out = [...list]; const [x] = out.splice(from, 1); out.splice(to, 0, x); return out; };
  const order = {
    html: (t, s, o) => `<ol class="hd-order">${s.order.map((v, i) => `<li><b>${i + 1}</b><button class="hd-card${o.pick === String(v) ? ' pick' : ''}${state(t, s, o, i)}" type="button" data-hd-do="step" data-v="${v}" data-flip="step-${v}" data-hd-drag="${v}" data-hd-drop="${i}" aria-pressed="${o.pick === String(v)}">${told(t, s, o, i)}<span>${esc(t.steps[v])}</span></button></li>`).join('')}</ol>`,
    press(t, s, what, v, o) { if (what !== 'step') return null; if (!o.pick) return { pick: v }; if (o.pick === v) return { pick: '' }; const at = x => s.order.indexOf(Number(x)); return { state: { order: moved(s.order, at(o.pick), at(v)) }, pick: '' }; },
    grab: ledger.grab, drag: () => null, drop(t, s, held, at) { const to = at.el && at.el.closest('[data-hd-drop]'); if (!to) return null; const from = s.order.indexOf(Number(held)); const where = Number(to.dataset.hdDrop); return from === where ? null : { order: moved(s.order, from, where) }; },
    arrow(t, s, held, by) { const from = s.order.indexOf(Number(held)); const to = within(from + (by[1] || 0), 0, s.order.length - 1); return !by[1] || from === to ? null : { order: moved(s.order, from, to) }; }, says: (t, s) => s.order.map((v, i) => `${i + 1}, ${t.steps[v]}`).join('. '),
  };
  const sort = {
    html(t, s, o) {
      const mix = HT.mixed(t.things.length, t.turn); const card = i => `<button class="hd-card small${o.pick === String(i) ? ' pick' : ''}${s.into[i] === undefined ? '' : state(t, s, o, i)}" type="button" data-hd-do="thing" data-v="${i}" data-flip="thing-${i}" data-hd-drag="${i}" aria-pressed="${o.pick === String(i)}">${s.into[i] === undefined ? '' : told(t, s, o, i)}<span>${esc(t.things[i].name)}</span></button>`; const open = mix.filter(i => s.into[i] === undefined);
      return `<div class="hd-sort${o.pick ? ' picked' : ''}"><div class="hd-pile" data-hd-drop="pile">${open.map(card).join('') || '<p class="lab-none">Everything is in a group.</p>'}</div><div class="hd-groups">${t.groups.map((g, k) => `<section class="hd-group" data-hd-drop="${k}"><button type="button" class="hd-into" data-hd-do="into" data-v="${k}"><span>${esc(g.name)}</span></button><div>${mix.filter(i => s.into[i] === k).map(card).join('')}</div></section>`).join('')}</div></div>`;
    },
    press(t, s, what, v, o) { if (what === 'thing') { if (o.pick !== v) return { pick: v }; if (s.into[v] === undefined) return { pick: '' }; const into = { ...s.into }; delete into[v]; return { state: { into }, pick: '' }; } if (what !== 'into') return null; const next = o.pick || HT.mixed(t.things.length, t.turn).map(String).find(i => s.into[i] === undefined); return next === undefined ? null : { state: { into: { ...s.into, [next]: Number(v) } }, pick: '' }; },
    grab: ledger.grab, drag: () => null, drop(t, s, held, at) { const to = at.el && at.el.closest('[data-hd-drop]'); if (!to) return null; const into = { ...s.into }; if (to.dataset.hdDrop === 'pile') delete into[held]; else into[held] = Number(to.dataset.hdDrop); return { into }; }, arrow: () => null,
    says: (t, s) => `${Object.keys(s.into).length} of ${t.things.length} sorted.`,
  };
  window.PerflwHandsStage = Object.freeze({ kinds: { market, ledger, circuit, atoms, connect, order, sort } });
})();
