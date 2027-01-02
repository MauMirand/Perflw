/* The places of the coding lab (ADR-041): the island that Rondo walks on, the printer, and who stands on the bars. lab-stage.js says what
   happens, this file makes it a place: it draws what is around and moves it. Nothing here knows whether the code is right.

   Everything moves because something happened, and then it is still: a tree rustles when Rondo passes it, a star flies to its slot. What goes on
   by itself (the flag, the waves) stops after a few rounds, so a page that is only read costs nothing. */
(function () {
  'use strict';
  const MO = window.PerflwMotion; const MC = window.PerflwMascots; const ST = window.PerflwStage; const SC = window.PerflwScenes; const SND = window.PerflwSound;
  const svg = (inside, box = '0 0 40 40') => `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;
  const STAR = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="m10 2.6 2.2 4.7 5.1.6-3.8 3.5 1 5.1L10 14l-4.5 2.5 1-5.1-3.8-3.5 5.1-.6z"/></svg>';
  const FLAG = '<span class="lab-flag"><i class="cloth"></i></span>';

  // ───────── what grows there
  const BUSH = svg('<circle class="a" cx="14" cy="27" r="7"/><circle class="a" cx="25" cy="25" r="9"/><circle class="c" cx="23" cy="22" r="4"/>');
  const ROCK = svg('<path class="s" d="M8 33c0-7 5-12 11-12 5 0 6 3 9 4s5 3 5 8z"/><path class="t" d="M14 27c1-2 3-3.5 5-3.5"/>');
  const FLOWERS = svg('<path class="w" d="M13 32v-9M25 34V22M20 33v-5"/><circle class="f" cx="13" cy="21" r="3.6"/><circle class="f" cx="25" cy="19.5" r="4"/><circle class="g" cx="20" cy="27" r="2.8"/>');
  const PLACES = {
    meadow: [svg('<rect class="b" x="18" y="24" width="4" height="12" rx="1.5"/><circle class="a" cx="20" cy="16" r="10"/><circle class="a" cx="12.5" cy="21" r="6.5"/><circle class="a" cx="27.5" cy="21" r="6.5"/><circle class="c" cx="17" cy="13" r="4"/>'), BUSH, FLOWERS, ROCK],
    shore: [svg('<path class="w b2" d="M19 37c0-8 1-14 4-20"/><path class="a" d="M23 17c-5-6-12-6-16-1 6-1 11 0 16 1zM23 17c0-7 5-11 12-9-5 2-9 5-12 9zM23 17c6-3 12-1 14 5-5-3-9-4-14-5zM23 17c-5 1-9 5-9 11 3-4 6-7 9-11z"/><circle class="g" cx="22" cy="19" r="2"/><circle class="g" cx="25" cy="20" r="2"/>'), ROCK, BUSH, svg('<path class="w b2" d="M20 35V13"/><path class="f" d="M6 18C8 9 14 6 20 6s12 3 14 12z"/><path class="g" d="M15 18c0-7 2-11 5-12 3 1 5 5 5 12z"/>')],
    wood: [svg('<rect class="b" x="18" y="28" width="4" height="9" rx="1.5"/><path class="a" d="M20 3l8 12h-4l6 8h-4l5 8H9l5-8h-4l6-8h-4z"/><path class="c" d="M20 3l4 6-4 3-4-3z"/>'), svg('<rect class="b" x="18" y="28" width="4" height="9" rx="1.5"/><path class="a" d="M20 9l7 11h-3.500l6 10.500h-19l6-10.500H13z"/>'), BUSH, svg('<path class="t2" d="M17 25h6l1 10h-8z"/><path class="f" d="M9 25c1-8 6-12 11-12s10 4 11 12z"/><circle class="g" cx="16" cy="20" r="1.8"/><circle class="g" cx="23" cy="18.5" r="2.2"/>')],
  };
  const placeOf = p => (p.maps ? 'wood' : !p.own && p.n > 5 ? 'shore' : 'meadow');
  /* Which thing stands on a tile, the same one each time. About every third tile is only grass. */
  function growing(p, x, y, always) { let h = Math.imul(x + 11, 374761393) ^ Math.imul(y + 5, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; const list = PLACES[placeOf(p)]; if (!always && h % 100 > 64) return ''; const kind = (h >>> 8) % 16; return list[kind < 9 ? 0 : kind < 12 ? 1 : kind < 15 ? 2 : 3]; }

  // ───────── the island
  const WAVES = [[8, 16], [84, 24], [18, 82], [70, 88], [93, 62], [4, 52]];
  const seaHtml = () => `<div class="lab-sea" aria-hidden="true">${WAVES.map(() => svg('<path d="M2 8c4-5 8-5 12 0s8 5 12 0 8-5 12 0"/>', '0 0 40 14')).join('')}</div>`;
  const starsIn = map => map.join('').split('*').length - 1;
  /* A slot for each star of the map; Rondo fills them. */
  const purseHtml = map => { const n = starsIn(map); return n ? (n > 8 ? `<b data-stars></b><span class="on">${STAR}</span>` : Array.from({ length: n }, () => `<span>${STAR}</span>`).join('')) : ''; };
  function dress(root) { [...root.querySelectorAll('.lab-sea svg')].forEach((w, i) => { w.style.left = `${WAVES[i][0]}%`; w.style.top = `${WAVES[i][1]}%`; w.style.animationDelay = `${i * -700}ms`; }); }
  function count(root, n, map) { const box = root.querySelector('[data-purse]'); if (!box) return; const all = starsIn(map); const text = box.querySelector('[data-stars]'); if (text) text.textContent = `${n} of ${all}`; else [...box.children].forEach((s, i) => s.classList.toggle('on', i < n)); }

  let last = 0;
  /* Steps come fast: two of them closer than this sound like one noise. */
  const sound = (name, options, gap = 90) => { const now = performance.now(); if (!SND || now - last < gap) return; last = now; SND.play(name, options); };
  const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const lookOf = el => ({ who: el.dataset.who, hat: '', prop: '', turned: false });
  const pose = (dx, dy, more) => ({ ...MC.STAND, gx: dx * 0.95, gy: dy * 0.9, r: 3 * dx, ...more });
  /* Rondo looks where it goes. */
  function face(art, way) { if (!art) return; const [dx, dy] = WAYS[way]; ST.stop(art); ST.set(art, pose(dx, dy), lookOf(art)); }
  /* One step: the legs walk and the body hops while the page carries Rondo along. */
  function walk(art, way, ms) {
    if (ms < 120) { face(art, way); return; } const [dx, dy] = WAYS[way]; const f = t => { const u = Math.min(1, t * 1000 / ms); const swing = Math.sin(u * Math.PI * 2); return pose(dx, dy, { step: u * 2, y: -9 * Math.sin(u * Math.PI), front: 0.38 + 0.3 * swing, back: 0.38 - 0.3 * swing, wob: 4 * swing }); };
    ST.run(art, { ms, f, end: pose(dx, dy) }, lookOf(art));
  }
  /* Dust where Rondo stood, and the trees beside the new tile move. */
  function pass(map, from, to, land) {
    const puff = document.createElement('span'); puff.className = 'lab-puff'; puff.innerHTML = '<i></i><i></i><i></i>'; puff.style.setProperty('--x', from.x + land.side); puff.style.setProperty('--y', from.y + land.top); map.append(puff); const [dx, dy] = [from.x - to.x, from.y - to.y];
    [...puff.children].forEach((dot, i) => { const side = (i - 1) * 55; const a = dot.animate([{ transform: 'translate(0, 0) scale(.5)', opacity: 0.7 }, { transform: `translate(${dx * 120 + dy * side}%, ${dy * 120 + dx * side - 40}%) scale(1.3)`, opacity: 0 }], { duration: 380 + i * 50, easing: 'ease-out', fill: 'forwards' }); if (i === 1) a.onfinish = () => puff.remove(); });
    for (const [x, y] of WAYS) { const tree = map.querySelector(`[data-land="${to.x + x},${to.y + y}"] svg`); if (tree) rustle(tree, x || 1); }
  }
  const rustle = (tree, way = 1, far = 7) => tree.animate([0, far, -far * 0.6, far * 0.25, 0].map(d => ({ transform: `rotate(${d * way}deg)` })), { duration: 560, easing: 'ease-out' });
  /* A star flies from its tile to the slot it fills. */
  function take(root, tile, n) {
    const star = tile && tile.querySelector('b'); const slots = root.querySelectorAll('[data-purse] span'); const slot = slots[Math.min(n, slots.length) - 1]; const box = root.querySelector('[data-world]'); if (!star || !slot || !box) return;
    const a = tile.getBoundingClientRect(); const b = slot.getBoundingClientRect(); const home = box.getBoundingClientRect(); const fly = document.createElement('span'); fly.className = 'lab-flying'; fly.innerHTML = STAR; fly.style.left = `${a.left + a.width / 2 - home.left}px`; fly.style.top = `${a.top + a.height / 2 - home.top}px`; fly.style.setProperty('--size', `${a.width * 0.54}px`); box.append(fly);
    const x = b.left + b.width / 2 - a.left - a.width / 2; const y = b.top + b.height / 2 - a.top - a.height / 2; const end = b.width / (a.width * 0.54); slot.classList.add('waits');
    fly.animate([{ transform: 'translate(-50%, -50%)', easing: 'cubic-bezier(.3, 0, .6, 1)' }, { transform: `translate(calc(-50% + ${x * 0.22}px), calc(-50% + ${Math.min(y * 0.4, -a.width * 0.5)}px)) scale(1.3) rotate(70deg)`, offset: 0.38, easing: 'cubic-bezier(.5, 0, .4, 1)' }, { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${end}) rotate(216deg)` }], { duration: 560 }).onfinish = () => { fly.remove(); slot.classList.remove('waits'); slot.animate([{ transform: 'scale(1.7)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); };
  }
  /* What stands in the way gives a little. */
  function knock(map, at, way) { const [dx, dy] = WAYS[way]; const thing = map.querySelector(`[data-land="${at.x + dx},${at.y + dy}"] svg`); if (thing) rustle(thing, dx || 1, 13); }
  /* The program worked: the way lights up from the start to the flag, and the sun comes up behind it. */
  function arrived(map, seen) { if (MO.reduced()) return; const tiles = [...new Set(seen)].map(at => map.querySelector(`.floor[data-at="${at}"]`)).filter(Boolean); const gap = Math.min(60, 700 / Math.max(1, tiles.length)); tiles.forEach((t, i) => t.animate([{ transform: 'none', filter: 'none' }, { transform: 'translateY(-14%)', filter: 'brightness(1.45)' }, { transform: 'none', filter: 'none' }], { duration: 360, delay: i * gap, easing: 'ease-out' })); }

  // ───────── the printer
  const printerHtml = none => `<div class="lab-print" data-printer><div class="lab-vars" data-vars role="group" aria-label="What the names hold" hidden></div><div class="lab-desk"><div class="lab-feed" data-feed><div class="lab-paper" data-paper><div class="lab-lines-out" data-print>${none}</div></div></div><div class="lab-machine" aria-hidden="true"><i class="slot"></i><i class="lamp"></i><i class="key"></i><i class="key"></i></div><div class="lab-reader">${SC.actor('ask', 'wonder', { on: 'data-lab-do' })}</div></div></div>`;
  /* The paper comes out of the slot, as far as the new lines are high. */
  /* The printer gets lower when the results above it need another row, or with the window. Who was at the last line stays there. */
  const held = new WeakMap(); const atEnd = box => box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
  const lower = typeof ResizeObserver === 'function' ? new ResizeObserver(all => { for (const { target } of all) if (held.get(target)) target.scrollTop = target.scrollHeight; }) : null;
  function hold(box) { if (!lower || held.has(box)) return; held.set(box, true); box.addEventListener('scroll', () => held.set(box, atEnd(box)), { passive: true }); lower.observe(box); }
  function feed(root, lines, ms) {
    const box = root.querySelector('[data-feed]'); hold(box); held.set(box, true); const paper = root.querySelector('[data-paper]'); box.scrollTop = box.scrollHeight; if (!lines.length || MO.reduced()) return 0; const high = Math.min(box.clientHeight, lines.reduce((sum, l) => sum + l.offsetHeight + 2, 0)); const n = Math.min(lines.length, 12); const long = ms || Math.min(1200, 150 + n * 110);
    for (const a of paper.getAnimations()) a.cancel(); box.classList.add('feeding'); const frames = [{ transform: `translateY(${high}px)` }]; for (let i = 1; i <= n; i += 1) { frames.push({ transform: `translateY(${high * (1 - i / n)}px)`, offset: (i - 0.35) / n }); if (i < n) frames.push({ transform: `translateY(${high * (1 - i / n)}px)`, offset: i / n }); }
    const a = paper.animate(frames, { duration: long, easing: 'linear' }); a.onfinish = a.oncancel = () => box.classList.remove('feeding'); for (let i = 0; i < n; i += 1) setTimeout(() => { if (paper.isConnected && a.playState === 'running') sound('print', undefined, 60); }, long * i / n); return long;
  }
  function reader(root, moves) { SC.play(root.querySelector('.lab-reader .sc-who'), moves); }

  // ───────── who stands on the bars
  const climberHtml = () => `<div class="lab-climber" data-climber>${SC.actor('ask', 'think', { on: 'data-lab-do' })}</div>`;
  /* place: which bar from the left; high: 0..1 of the biggest one, or null on a covered bar. */
  function stand(root, place, high, ms) {
    const who = root.querySelector('[data-climber]'); if (!who) return; const was = who.dataset.place; who.style.setProperty('--hop', `${Math.round(ms)}ms`); who.style.setProperty('--place', place); who.classList.toggle('low', high === null); if (high !== null) who.style.setProperty('--up', high); who.dataset.place = place;
    if (ms > 130 && was !== String(place) && !MO.reduced()) who.firstElementChild.animate([{ transform: 'none' }, { transform: 'translateY(-34%) scale(.96, 1.06)' }, { transform: 'none' }], { duration: ms, easing: 'ease-in-out' });
  }
  let climb = 0; const rest = () => { clearTimeout(climb); climb = 0; };
  /* Sorted bars are stairs: Rondo goes up, and each bar sounds as high as it is. */
  function stairs(root, highs, then) {
    rest(); const who = root.querySelector('[data-climber]'); if (!who) return; if (MO.reduced()) { stand(root, highs.length - 1, highs[highs.length - 1], 0); return; } const gap = Math.max(110, Math.min(230, 1500 / highs.length)); let i = 0;
    const up = () => { if (!who.isConnected) return; if (i === highs.length) { then(who.firstElementChild); return; } stand(root, i, highs[i], gap * 0.85); tone(highs[i], 0); i += 1; climb = setTimeout(up, gap); }; climb = setTimeout(up, 420);
  }
  const tone = (high, gap) => sound('bar', { row: 1 + Math.round(high * 7) }, gap);

  /* The small island on the card of the lab: Rondo walks to the flag when somebody is about to open it. */
  function artHtml() {
    const at = (thing, x, y, size) => thing.replace('<svg ', `<svg x="${x}" y="${y}" width="${size}" height="${size}" `); const [tree, bush, flowers] = PLACES.meadow;
    return `<span class="lab-art lab-world" aria-hidden="true"><svg viewBox="0 0 480 132" preserveAspectRatio="xMidYMid slice"><path class="wave" d="M14 30c6-7 12-7 18 0s12 7 18 0 12-7 18 0M410 112c6-7 12-7 18 0s12 7 18 0"/><rect class="isle" x="66" y="12" width="348" height="112" rx="46"/>${[0, 1, 2, 3].map(i => `<rect class="under" x="${134 + i * 54}" y="56" width="50" height="50" rx="11"/><rect class="stone${i ? '' : ' on'}" x="${134 + i * 54}" y="52" width="50" height="50" rx="11"/>`).join('')}<g class="land">${at(tree, 90, 30, 46)}${at(bush, 196, 14, 36)}${at(tree, 244, 2, 46)}${at(flowers, 354, 62, 38)}${at(tree, 356, 18, 44)}</g><path class="pole" d="M312 40h4v48h-4z"/><path class="flag" d="M316 41h32l-8 10 8 10h-32z"/></svg>${SC.actor('ask', 'wave')}</span>`;
  }

  window.PerflwLabPlaces = { artHtml, STAR, FLAG, placeOf, growing, seaHtml, purseHtml, dress, count, sound, face, walk, pass, take, knock, arrived, printerHtml, feed, reader, climberHtml, stand, stairs, rest, tone };
})();
