/* Draws what concept-drawings.js found in a sentence (ADR-026): small pictures (pictograms.js) with the file's own words, and between them
   an arrow, a bracket, a sign, a curve. Used by the key points of a topic (learning-study.js) and by the lessons (learning-scenes.js).

     PerflwArt.html(art, { small })   the drawing, '' for a kind it does not know
     PerflwArt.play(root, delay)      its parts come one after the other, in the order they are read
     PerflwArt.watch(box)             plays every drawing in a list once, when it is first seen

   Nothing moves after that. With reduced motion a drawing simply stands there. */
(function () {
  'use strict';
  const MO = window.PerflwMotion; const PG = window.PerflwPictograms; const PL = window.PerflwPlaces;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'; const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

  // ───────── the parts of a drawing; data-ca = "comes in", in this order
  const WAY = { up: '<path d="M10 17V4M4 9.5l6-6 6 6"/>', down: '<path d="M10 3v13M4 10.5l6 6 6-6"/>' };
  const way = w => (WAY[w] ? `<svg class="ca-way ${w}" viewBox="0 0 20 20" aria-hidden="true">${WAY[w]}</svg>` : '');
  /* A thing without a picture is a word on a tile. */
  const thing = (t, cls = '') => `<div class="ca-it${t.pic ? '' : ' bare'}${cls}" data-ca="pop"><div class="ca-pg">${t.pic ? PG.svg(t.pic) : `<b>${esc(t.text)}</b>`}${way(t.way)}</div>${t.pic ? `<span>${esc(t.text)}</span>` : ''}</div>`;
  const arrow = '<svg class="ca-arrow" viewBox="0 0 40 20" data-ca="wipe" aria-hidden="true"><path d="M3 10h32M27 3l8 7-8 7"/></svg>';
  /* Lines from n things to one, or the other way round. */
  const fork = (all, upside) => { const n = Math.min(all, all === 5 ? 3 : all); const x = i => ((i + 0.5) * 100) / n; const rows = Array.from({ length: n }, (_, i) => `M${x(i)} ${upside ? 0 : 24}V12`).join(''); return `<svg class="ca-fork" viewBox="0 0 100 24" preserveAspectRatio="none" data-ca="fade" aria-hidden="true"><path d="${rows}M${x(0)} 12H${x(n - 1)}M50 12V${upside ? 24 : 0}"/></svg>`; };

  /* Demand falls to the right, supply rises. The numbers are places in a field of 260 × 156. */
  const LINE = { demand: [[62, 24], [214, 116]], supply: [[62, 116], [214, 24]] }; const NAME = { demand: 'Demand', supply: 'Supply' };
  function curve({ lines, shift, sure, gap }) {
    const path = (name, dx = 0) => { const [[a, b], [c, d]] = LINE[name]; const bow = name === 'demand' ? `Q${(a + c) / 2 - 22 + dx} ${(b + d) / 2 + 16}` : `Q${(a + c) / 2 + 22 + dx} ${(b + d) / 2 + 16}`; return `M${a + dx} ${b}${bow} ${c + dx} ${d}`; };
    const moved = shift ? (sure ? [shift === 'left' ? -34 : 34] : [-34, 34]) : [];
    const one = lines.map(l => `<path class="line ${l}" data-ca="draw" d="${path(l)}"/><text class="${l}" x="${LINE[l][1][0] + 6}" y="${LINE[l][1][1] + (l === 'demand' ? 4 : 2)}" data-ca="fade">${NAME[l]}</text>`).join('');
    const ghosts = moved.map(dx => `<path class="ghost" data-ca="fade" d="${path(lines[0], dx)}"/>`).join('') + (moved.length ? `<path class="push" data-ca="fade" d="${sure ? (shift === 'left' ? 'M136 78h-20M122 72l-7 6 7 6' : 'M146 78h20M160 72l7 6-7 6') : 'M116 78h46M123 72l-7 6 7 6M155 72l7 6-7 6'}"/>` : '');
    const y = gap === 'surplus' ? 47 : 98; const mid = lines.length === 2 ? (gap ? `<path class="gap" data-ca="fade" d="M${gap === 'surplus' ? 92 : 96} ${y}H${gap === 'surplus' ? 186 : 180}"/><text class="mark" x="138" y="${gap === 'surplus' ? y - 9 : y + 18}" text-anchor="middle" data-ca="fade">${gap === 'surplus' ? 'Surplus' : 'Shortage'}</text>` : '') + '<circle class="dot" cx="138" cy="80" r="6" data-ca="pop"/>' : '';
    return `<svg class="ca-curve" viewBox="0 0 272 156" aria-hidden="true"><path class="axis" d="M44 10v122h208M39 16l5-7 5 7M246 127l7 5-7 5"/><text class="axis-name" x="33" y="19" text-anchor="end">Price</text><text class="axis-name" x="252" y="151" text-anchor="end">Quantity</text>${ghosts}${one}${mid}</svg>`;
  }
  const ROUND = 2 * Math.PI * 30;
  const pie = ({ part, text }) => `<svg class="ca-pie" viewBox="0 0 100 100" aria-hidden="true"><circle class="rest" cx="50" cy="50" r="30"/><circle class="part" data-ca="sweep" cx="50" cy="50" r="30" stroke-dasharray="${(ROUND * part).toFixed(1)} ${ROUND.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><strong data-ca="fade">${esc(text)}</strong>`;
  /* Steps that come round: they stand on a ring, the first one on top. */
  function ring(items) {
    const n = items.length; const at = i => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [180 + 112 * Math.cos(a), 96 + 62 * Math.sin(a)]; };
    const heads = items.map((_, i) => { const a = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / n; const [x, y] = [180 + 112 * Math.cos(a), 96 + 62 * Math.sin(a)]; const turn = (Math.atan2(62 * Math.cos(a), -112 * Math.sin(a)) * 180) / Math.PI; return `<path class="head" d="M-5-6L4 0l-9 6" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})"/>`; }).join('');
    return `<svg class="ca-ring" viewBox="0 0 360 196" aria-hidden="true"><ellipse class="track" cx="180" cy="96" rx="112" ry="62"/>${heads}${items.map((t, i) => { const [x, y] = at(i); return `<g data-ca="pop"><circle class="node" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="24"/>${t.pic ? `<svg x="${(x - 16).toFixed(1)}" y="${(y - 16).toFixed(1)}" width="32" height="32" viewBox="0 0 96 96" class="pg">${PG.inner(t.pic)}</svg>` : `<text class="no" x="${x.toFixed(1)}" y="${(y + 6).toFixed(1)}" text-anchor="middle">${i + 1}</text>`}</g>`; }).join('')}</svg>`;
  }

  const DRAW = {
    turn: ({ by, from, to }) => { const side = (rows, cls) => `<div class="ca-side ${cls} n${rows.length}">${rows.map(t => thing(t)).join('')}</div>`; const slim = from.length + to.length === 2; const flow = side(from, 'in') + arrow + (by && slim ? `${thing(by, ' by')}${arrow}` : '') + side(to, 'out'); return by && !slim ? `${thing(by, ' whole')}<div class="ca-flow">${flow}</div>` : flow; },
    cause: ({ from, to }) => thing(from) + arrow + thing(to),
    parts: ({ whole, items }) => `${thing(whole, ' whole')}${fork(items.length, false)}<div class="ca-row n${items.length}">${items.map(t => thing(t)).join('')}</div>`,
    join: ({ whole, items }) => `<div class="ca-row n${items.length}">${items.map(t => thing(t)).join('')}</div>${fork(items.length, true)}${thing(whole, ' whole')}`,
    curve, share: pie,
    sum: ({ items, signs }) => items.map((t, i) => thing(t) + (signs[i] ? `<em data-ca="fade">${esc(signs[i])}</em>` : '')).join(''),
    time: ({ items }) => `<ol>${items.map(t => `<li data-ca="pop">${t.pic ? PG.svg(t.pic) : '<i></i>'}<b>${esc(t.year)}</b></li>`).join('')}</ol>`,
    road: ({ items, ring: round, named }) => (round ? ring(items) + (named ? `<p>${items.map((t, i) => `<span><b>${i + 1}</b> ${esc(t.text)}</span>`).join(' ')}</p>` : '') : `<ol class="n${items.length}">${items.map((t, i) => `<li data-ca="pop"><span>${t.pic ? PG.svg(t.pic) : '<i></i>'}</span><b>${named ? esc(t.text) : i + 1}</b></li>`).join('')}</ol>`),
    pair: ({ items }) => thing(items[0]) + '<hr data-ca="fade">' + thing(items[1]),
    scene: ({ place, pics }) => `${PL.svg(place)}<div class="ca-row n${pics.length}">${pics.map(p => `<div class="ca-it" data-ca="pop"><div class="ca-pg">${PG.svg(p)}</div></div>`).join('')}</div>`,
  };
  /* So many of something: the thing itself when there is a picture of it, else as many tiles. */
  Object.assign(DRAW, {
    count: ({ n, text, pic, whole }) => `${whole ? thing({ text: whole }, ' whole') : ''}<div class="ca-many m${n}">${Array.from({ length: n }, () => (pic ? `<span data-ca="pop">${PG.svg(pic)}</span>` : '<i data-ca="pop"></i>')).join('')}</div><strong data-ca="fade">${esc(text)}</strong>`,
    range: ({ from, to, unit, whole }) => `${thing({ text: whole }, ' whole')}<svg class="ca-range" viewBox="0 0 260 74" aria-hidden="true"><path class="axis" d="M8 40h244M8 33v14M252 33v14"/><path class="part" data-ca="draw" d="M78 40h104"/><text x="78" y="22" text-anchor="middle" data-ca="fade">${esc(from)}</text><text x="182" y="22" text-anchor="middle" data-ca="fade">${esc(to)}</text><text class="unit" x="130" y="68" text-anchor="middle" data-ca="fade">${esc(unit)}</text></svg>`,
    versus: ({ items }) => items.map(t => `<div class="ca-card" data-ca="pop"><b>${esc(t.text)}</b><span>${esc(t.said)}</span></div>`).join(''),
    link: ({ from, verb, to }) => { const box = (t, cls) => `<div class="ca-box ${cls}" data-ca="pop">${t.pic ? PG.svg(t.pic) : ''}<b>${esc(t.text)}</b></div>`; return `${box(from, 'from')}<div class="ca-verb" data-ca="fade"><svg viewBox="0 0 20 34" aria-hidden="true"><path d="M10 2v28M4 23l6 7 6-7"/></svg><em>${esc(verb)}</em></div>${box(to, 'to')}`; },
  });
  const html = (art, { small = false } = {}) => (art && Object.hasOwn(DRAW, art.kind) ? `<div class="ca k-${art.kind}${art.by ? (art.from.length + art.to.length === 2 ? ' has-by' : ' under') : ''}${small ? ' small' : ''}" data-art>${DRAW[art.kind](art)}</div>` : '');

  // ───────── how it comes in
  const COME = {
    pop: (el, delay) => el.animate([{ opacity: 0, transform: 'translateY(8px) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay, easing: SPRING, fill: 'backwards' }),
    fade: (el, delay) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay, easing: OUT, fill: 'backwards' }),
    wipe: (el, delay) => el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 260, delay, easing: OUT, fill: 'backwards' }),
    draw: (el, delay) => { const n = el.getTotalLength(); el.animate([{ strokeDasharray: `0 ${n}` }, { strokeDasharray: `${n} 0` }], { duration: 560, delay, easing: OUT, fill: 'backwards' }); },
    sweep: (el, delay) => el.animate([{ strokeDashoffset: parseFloat(el.getAttribute('stroke-dasharray')) }, { strokeDashoffset: 0 }], { duration: 620, delay, easing: OUT, fill: 'backwards' }),
  };
  function play(root, delay = 0) {
    const art = root && (root.matches('[data-art]') ? root : root.querySelector('[data-art]')); if (!art || MO.reduced()) return; const parts = art.querySelectorAll('[data-ca]'); const gap = Math.min(90, 620 / Math.max(1, parts.length));
    parts.forEach((el, i) => COME[el.dataset.ca](el, delay + i * gap));
  }
  /* Plays each drawing once, when a good part of it is seen. Before that it waits, so that it does not blink. */
  let eye = null;
  function watch(box, seen = new Set()) {
    if (eye) eye.disconnect(); eye = null; const all = box ? [...box.querySelectorAll('[data-art]')].filter(el => !seen.has(el.dataset.key || el.parentElement.dataset.key)) : []; if (!all.length || MO.reduced()) return;
    eye = new IntersectionObserver(rows => rows.forEach(r => { if (!r.isIntersecting) return; const el = r.target; eye.unobserve(el); el.classList.remove('wait'); seen.add(el.parentElement.dataset.key); play(el); }), { root: null, threshold: 0.3 });
    all.forEach(el => { el.classList.add('wait'); eye.observe(el); });
  }
  window.PerflwArt = { html, play, watch };
})();
