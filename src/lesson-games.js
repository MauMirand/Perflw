/* The small games between the pages of a lesson (ADR-018): pairs, the missing word, true or not, steps in order, two groups, cards to
   turn, and "say it back". They are for learning, so a wrong tap says so and lets the student go on; nothing is counted or kept.

   learning-lesson.js shows html(), then calls mount() with the page's element; `done` tells it that the game was solved, `react` lets
   the character beside the question be glad or puzzled. A game keeps
   its state while the lesson is open, so a page that was solved is still solved when the student comes back to it. */
(function () {
  'use strict';
  const MO = window.PerflwMotion; const DR = window.PerflwDrift; const SND = window.PerflwSound;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CHECK = svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'); const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const states = new Map(); // page → the state of its game
  let P = null; let S = null; let C = null; // the game on the screen: its page, its state, and { root, solved, done }
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const $ = s => C && C.root && C.root.querySelector(s); const $$ = s => (C && C.root ? [...C.root.querySelectorAll(s)] : []);
  /* Mixed, and never in the order the answer has. */
  function mix(rows) { const out = rows.map((r, i) => i); for (let t = 0; t < 8; t += 1) { for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } if (rows.length < 2 || out.some((x, i) => x !== i)) break; } return out; }
  const tile = (attrs, text, extra = '') => `<button class="lr-opt${extra}" type="button" data-ll="game" ${attrs}><kbd></kbd><span>${esc(text)}</span></button>`;
  const head = (kicker, title, long = false) => `<p class="lr-kicker">${kicker}</p><h1 class="lr-prompt${long ? ' long' : ''}" tabindex="-1" data-ll-title>${title}</h1>`;
  const mid = title => esc(String(title).replace(/^(The|An?|How|Why|What|When|Where|Who) /, m => m.toLowerCase())); // a title inside a sentence
  const note = '<p class="ll-note" role="status" data-g-note>&nbsp;</p>';

  // ───────── feel
  let row = 0;
  function good(el, { last = false } = {}) { row += 1; if (C.react) C.react('right'); if (SND) SND.play('right', { row }); if (DR) DR.wave('right', el, last ? 1.6 : 0.8); if (el && !MO.reduced()) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' }); }
  function bad(el) { row = 0; if (C.react) C.react('wrong'); if (SND) SND.play('wrong'); if (DR) DR.wave('wrong', el); if (el && !MO.reduced()) el.animate([0, -8, 7, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 300, easing: 'ease-out' }); }
  function told(text, kind = '', more = '') { const n = $('[data-g-note]'); if (n) { n.className = `ll-note ${kind}`; n.textContent = text; if (more) { const rest = document.createElement('span'); rest.textContent = ` ${more}`; n.append(rest); } if (text) n.scrollIntoView({ block: 'nearest' }); } if (text) say(`${text} ${more}`); }
  function solve(text) { S.solved = true; if (C.react) C.react('win'); told(text, 'right'); if (C.done) C.done(); }
  /* Elements glide from where they were to where they are now. */
  function glide(els, change) {
    const from = new Map(els.map(e => [e, e.getBoundingClientRect()])); change(); if (MO.reduced()) return;
    for (const e of els) { const a = from.get(e); const b = e.getBoundingClientRect(); const [x, y] = [a.left - b.left, a.top - b.top]; if (Math.abs(x) + Math.abs(y) > 1) e.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 320, easing: EASE }); }
  }

  const GAMES = {
    // ───────── words and what they mean, two taps a pair
    pairs: {
      make: p => ({ right: mix(p.pairs), held: null, found: new Set() }),
      tip: 'Pick a word, then its meaning.',
      html: (p, s) => `${head('Match them', 'Which meaning belongs to which word?')}
        <div class="lr-pairs">${['left', 'right'].map(side => `<div>${(side === 'left' ? p.pairs.map((_, i) => i) : s.right).map(i => { const on = s.found.has(i); return tile(`data-g="${side}" data-v="${i}"${on ? ' disabled' : ''} aria-pressed="false"`, side === 'left' ? p.pairs[i].word : p.pairs[i].meaning, ` lr-pair${on ? ' right' : ''}`); }).join('')}</div>`).join('')}</div>${note}`,
      press(b) {
        const { g, v } = b.dataset; const same = $(`[data-g="${g}"][aria-pressed="true"]`); if (same) same.setAttribute('aria-pressed', 'false');
        if (same === b) { S.held = null; return; } b.setAttribute('aria-pressed', 'true'); const other = $(`[data-g="${g === 'left' ? 'right' : 'left'}"][aria-pressed="true"]`); if (!other) return;
        for (const x of [b, other]) x.setAttribute('aria-pressed', 'false');
        if (other.dataset.v !== v) { bad(b); for (const x of [b, other]) { x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 420); } told('Not those two. Try another one.', 'wrong'); return; }
        S.found.add(Number(v)); this.level(Number(v)); const n = P.pairs.length; for (const x of [b, other]) { x.disabled = true; x.classList.remove('wrong'); x.classList.add('right'); x.querySelector('kbd').innerHTML = CHECK; }
        good(b, { last: S.found.size === n }); if (S.found.size === n) { solve('All of them match.'); return; } told(`${S.found.size} of ${n}.`); $('[data-g="left"]:enabled').focus({ preventScroll: true });
      },
      /* A meaning that was found goes to the row of its word, so that the finished table reads right. */
      level(i) {
        const from = S.right.indexOf(i); if (from === i) return; [S.right[from], S.right[i]] = [S.right[i], S.right[from]];
        const tiles = $$('[data-g="right"]'); const own = new Map(tiles.map(t => [t.dataset.v, t])); const box = tiles[0].parentElement; glide(tiles, () => { for (const k of S.right) box.append(own.get(String(k))); });
      },
      after() { for (const b of $$('.lr-pair.right kbd')) b.innerHTML = CHECK; },
    },
    // ───────── the missing word flies into its place
    gap: {
      make: p => ({ order: mix(p.options), out: new Set() }),
      tip: p => `Press 1 to ${p.options.length}, or click.`,
      html: (p, s) => `${head('Fill the gap', `${esc(p.before)}<span class="lr-gap${s.solved ? ' full right' : ''}" data-g-gap><b>${s.solved ? esc(p.answer) : '&nbsp;'}</b></span>${esc(p.after)}`, `${p.before}${p.after}`.length > 130)}
        <div class="lr-opts two">${s.order.map((i, n) => `<button class="lr-opt${s.solved && p.options[i] === p.answer ? ' right' : s.out.has(i) || s.solved ? ' rest' : ''}" type="button" data-ll="game" data-v="${i}" data-key="${n + 1}"${s.solved || s.out.has(i) ? ' disabled' : ''}><kbd>${n + 1}</kbd><span>${esc(p.options[i])}</span></button>`).join('')}</div>${note}`,
      press(b) {
        const i = Number(b.dataset.v); if (P.options[i] !== P.answer) { S.out.add(i); bad(b); b.disabled = true; b.classList.add('rest'); told('Not that one. Try again.', 'wrong'); return; }
        const gap = $('[data-g-gap]'); const from = b.querySelector('span').getBoundingClientRect(); gap.firstElementChild.textContent = P.answer; gap.classList.add('full', 'right'); b.classList.add('right');
        for (const x of $$('.lr-opt')) { x.disabled = true; if (x !== b) x.classList.add('rest'); }
        if (!MO.reduced()) { const to = gap.firstElementChild.getBoundingClientRect(); gap.firstElementChild.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], { duration: 340, easing: EASE }); }
        good(gap, { last: true }); solve(S.out.size ? 'That is the one.' : 'Right, at once.');
      },
    },
    // ───────── true or not, and what the file says
    truth: {
      make: () => ({ said: null }),
      tip: 'Press T or F, or click.',
      html: (p, s) => `${head('True or not?', esc(p.text), p.text.length > 130)}
        <div class="lr-opts two tf">${[true, false].map(v => `<button class="lr-opt${s.said === null ? '' : v === p.correct ? ' right' : v === s.said ? ' wrong' : ' rest'}" type="button" data-ll="game" data-v="${v}" data-key="${v ? 't' : 'f'}"${s.said === null ? '' : ' disabled'}><kbd>${v ? 'T' : 'F'}</kbd><span>${v ? 'True' : 'Not true'}</span></button>`).join('')}</div>${note}`,
      press(b) {
        const v = b.dataset.v === 'true'; S.said = v; const ok = v === P.correct; for (const x of $$('.lr-opt')) { const own = (x.dataset.v === 'true') === P.correct; x.disabled = true; x.classList.add(own ? 'right' : x === b ? 'wrong' : 'rest'); }
        if (ok) good(b, { last: true }); else bad(b); this.after(); S.solved = true; C.done();
      },
      after() { if (S.said === null) return; const ok = S.said === P.correct; told(P.correct ? (ok ? 'Yes, it is true.' : 'It is true.') : ok ? 'Right, it is not true.' : 'It is not true.', ok ? 'right' : 'wrong', P.correct ? 'Your file says exactly this.' : `Your file says: ${P.fixed}`); },
    },
    // ───────── the steps, tapped one after the other
    order: {
      make: p => ({ order: mix(p.steps), at: 0 }),
      tip: 'Click the first step, then the next one.',
      html: (p, s) => `${head('In order', `What comes first in ${mid(p.title)}?`)}
        <div class="ll-order">${(s.solved ? p.steps.map((_, i) => i) : s.order).map(i => `<button class="lr-opt${i < s.at ? ' right' : ''}" type="button" data-ll="game" data-v="${i}"${i < s.at ? ' disabled' : ''}><kbd>${i < s.at ? i + 1 : ''}</kbd><span>${esc(p.steps[i])}</span></button>`).join('')}</div>${note}`,
      press(b) {
        const i = Number(b.dataset.v); if (i !== S.at) { bad(b); told(S.at ? 'Something comes before that.' : 'That is not the first one.', 'wrong'); return; }
        S.at += 1; b.disabled = true; b.classList.add('right'); b.querySelector('kbd').textContent = S.at; const box = $('.ll-order'); const rows = [...box.children]; const place = S.at - 1; const last = S.at === P.steps.length;
        glide(rows, () => { box.insertBefore(b, box.children[place] === b ? b.nextSibling : box.children[place]); }); good(b, { last }); if (last) solve('That is the order.'); else told(`${S.at} of ${P.steps.length}.`);
      },
    },
    // ───────── one thing at a time into one of two groups
    sort: {
      make: () => ({ at: 0, in: [[], []], slips: 0 }),
      tip: 'Press 1 or 2, or click a group.',
      html: (p, s) => `${head('Which one is it about?', `<span data-g-item>${s.solved ? 'Everything is in its place.' : esc(p.items[s.at].text)}</span>`, true)}
        <div class="ll-bins">${p.bins.map((name, i) => `<button type="button" data-ll="game" data-v="${i}" data-key="${i + 1}"${s.solved ? ' disabled' : ''}><span class="ll-bin-name"><kbd>${i + 1}</kbd>${esc(name)}</span><span class="ll-bin" data-g-bin="${i}">${s.in[i].map(t => `<i>${esc(t)}</i>`).join('')}</span></button>`).join('')}</div>${note}`,
      press(b) {
        if (S.busy) return; const item = P.items[S.at]; const v = Number(b.dataset.v); const right = v === item.bin; const own = $(`[data-g-bin="${item.bin}"]`); const text = $('[data-g-item]'); const from = text.getBoundingClientRect();
        if (right) good(b, { last: S.at === P.items.length - 1 }); else { S.slips += 1; bad(b); }
        const i = document.createElement('i'); i.textContent = item.text; own.append(i); S.in[item.bin].push(item.text); S.at += 1; const end = S.at === P.items.length; const box = i.getBoundingClientRect();
        if (!MO.reduced()) i.animate([{ transform: `translate(${from.left - box.left}px, ${from.top - box.top}px) scale(1.15)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: EASE });
        told(right ? '' : `That one is about ${P.bins[item.bin]}.`, right ? '' : 'wrong'); text.textContent = end ? 'Everything is in its place.' : P.items[S.at].text;
        if (!MO.reduced()) text.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE });
        if (end) { for (const x of $$('.ll-bins > button')) x.disabled = true; solve(S.slips ? `${P.items.length - S.slips} of ${P.items.length} at once.` : 'All of them, at once.'); } else say(P.items[S.at].text);
      },
    },
    // ───────── cards: say the meaning, then turn the card
    cards: {
      make: () => ({ up: new Set() }),
      tip: 'Say the meaning first, then turn the card.',
      html: (p, s) => `${head('Remember them', 'What does each word mean?')}
        <div class="ll-cards n${p.cards.length}">${p.cards.map((c, i) => `<button class="ll-card${s.up.has(i) ? ' up' : ''}" type="button" data-ll="game" data-v="${i}" aria-expanded="${s.up.has(i)}"><span class="front"><b>${esc(c.word)}</b></span><span class="back"${s.up.has(i) ? '' : ' aria-hidden="true"'}><b>${esc(c.word)}</b>${esc(c.meaning)}</span></button>`).join('')}</div>${note}`,
      press(b) {
        const i = Number(b.dataset.v); const up = b.classList.toggle('up'); b.setAttribute('aria-expanded', String(up)); const back = b.querySelector('.back'); if (up) back.removeAttribute('aria-hidden'); else back.setAttribute('aria-hidden', 'true');
        if (SND) SND.play(up ? 'snug' : 'off'); if (!up) return; say(`${P.cards[i].word}: ${P.cards[i].meaning}`); if (DR) DR.wave('touch', b, 0.7); S.up.add(i);
        if (S.up.size === P.cards.length && !S.solved) solve('That is every word of this part.');
      },
    },
    // ───────── say it back, then uncover what the file says
    back: {
      make: () => ({ up: new Set() }),
      tip: 'Click a line to uncover it.',
      html: (p, s) => `${head('Say it back', `Explain ${mid(p.title)} out loud, as if a friend asked.`)}<p class="ll-line">Then uncover the lines and see what you said.</p>
        <div class="ll-back">${p.points.map((t, i) => `<button type="button" data-ll="game" data-v="${i}" class="${s.up.has(i) ? 'up' : ''}" aria-expanded="${s.up.has(i)}"><i>${s.up.has(i) ? CHECK : i + 1}</i><span>${s.up.has(i) ? `${esc(t)}.` : `Line ${i + 1}`}</span></button>`).join('')}</div>${note}`,
      press(b) {
        const i = Number(b.dataset.v); if (S.up.has(i)) return; S.up.add(i); b.classList.add('up'); b.setAttribute('aria-expanded', 'true'); b.firstElementChild.innerHTML = CHECK; const text = b.lastElementChild; text.textContent = `${P.points[i]}.`;
        if (!MO.reduced()) text.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 380, easing: EASE }); if (SND) SND.play('snug'); if (DR) DR.wave('touch', b, 0.7); say(P.points[i]);
        if (S.up.size === P.points.length) { if (DR) DR.wave('right', b, 1.2); if (C.react) C.react('win'); told('That is the whole idea.', 'right'); }
      },
    },
  };

  const stateOf = (p, at) => { if (!states.has(at)) states.set(at, { solved: false, ...GAMES[p.kind].make(p) }); return states.get(at); };
  window.PerflwLessonGames = {
    init: () => {}, KINDS: Object.freeze(Object.keys(GAMES)),
    tip: p => { const t = GAMES[p.kind].tip; return typeof t === 'function' ? t(p) : t; },
    html: (p, at) => GAMES[p.kind].html(p, stateOf(p, at)),
    mount(p, at, context) { P = p; S = stateOf(p, at); C = context; row = 0; if (GAMES[p.kind].after && (S.solved || (S.found && S.found.size))) GAMES[p.kind].after(); },
    press(b) { if (P && S && C && !b.disabled) GAMES[P.kind].press(b); },
    key(k) { const b = $(`[data-key="${CSS.escape(String(k).toLowerCase())}"]`); if (!b || b.disabled) return false; b.click(); return true; },
    reset() { states.clear(); P = null; S = null; C = null; },
  };
})();
