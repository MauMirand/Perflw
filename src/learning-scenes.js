/* Draws and plays the scenes of a lesson (ADR-019): the beats of lesson-scenes.js with the two characters of mascots.js, their movements
   (mascot-moves.js), the small pictures (pictograms.js) and the places (scene-places.js). learning-lesson.js asks for html() and calls
   enter() once it is on the screen; next() plays the following beat in the same place.

   A scene moves when something happens: a new beat, an answer, a tap. Then it stands still, but for a blink now and then. The page always
   holds the last moment of a movement, so with reduced motion each beat simply stands there. */
(function () {
  'use strict';
  const MO = window.PerflwMotion; const MC = window.PerflwMascots; const MV = window.PerflwMoves; const PG = window.PerflwPictograms; const PL = window.PerflwPlaces; const SND = window.PerflwSound; const DR = window.PerflwDrift;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'; const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const flat = t => (Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('') : String(t || ''));

  // ───────── the actors
  const PART = { all: '.all', leg0: '.leg0', leg1: '.leg1', armFront: '.arm.front', handFront: '.hand.front', armBack: '.arm.back', handBack: '.hand.back', look: '.look', eyes: '.eyes', glad: '.glad', smile: '.mouth.smile', open: '.mouth.open', o: '.mouth.o', flat: '.mouth.flat' };
  /* prop: a small picture in the hand. */
  const actor = (who, move, { hat = '', prop = '' } = {}) => `<div class="sc-who ${who}" data-ll="poke" data-who="${who}" data-move="${move}" data-hat="${hat}" data-prop="${prop}">${MC.svg(who, { ...MV.endOf(move), hat, prop })}</div>`;
  const run = (svg, parts, ms, delay) => { for (const [name, frames] of Object.entries(parts)) svg.querySelector(PART[name]).animate(frames, { duration: ms, delay, fill: 'backwards' }); };
  /* Plays movements one after the other. The drawing is put in its last pose at once; the movement leads there from the pose before.
     fresh: the character was not there before, so it has no pose to come from. */
  function play(el, moves, { delay = 0, fresh = false } = {}) {
    if (!el) return; const [name, ...rest] = [].concat(moves); const { who, hat, prop } = el.dataset; const from = fresh ? {} : MV.endOf(el.dataset.move);
    clearTimeout(el.later); el.dataset.move = name; el.innerHTML = MC.svg(who, { ...MV.endOf(name), hat, prop });
    if (MO.reduced()) { if (rest.length) play(el, rest); return; }
    const { ms, parts } = MV.tracks(who, name, from); run(el.firstElementChild, parts, ms, delay); wake(); if (rest.length) el.later = setTimeout(() => { if (el.isConnected) play(el, rest); }, delay + ms + 40);
  }
  /* One of the two blinks every few seconds, for a sixth of a second, and only while the window is seen. */
  let blink = 0;
  function wake() {
    if (blink) return;
    blink = setTimeout(() => {
      blink = 0; const all = document.querySelectorAll('.sc-who'); if (!all.length || MO.reduced()) return;
      const lids = !document.hidden && all[Math.floor(Math.random() * all.length)].querySelector('.eyes.on .lids'); if (lids) lids.animate([{ transform: 'none' }, { transform: 'scaleY(.08)' }, { transform: 'none' }], { duration: 170, easing: 'ease-in-out' }); wake();
    }, 2600 + Math.random() * 3600);
  }
  const pop = (el, delay, from = 'scale(.7)') => el && el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 340, delay, easing: SPRING, fill: 'backwards' });
  /* The picture flies from the hand of the one who answers to the middle. */
  const toss = (el, delay) => el.animate([{ opacity: 0, transform: 'translate(170%, -6%) scale(.28) rotate(24deg)' }, { opacity: 1, offset: 0.2 }, { transform: 'translate(72%, -46%) scale(.7) rotate(8deg)', offset: 0.5 }, { opacity: 1, transform: 'none' }], { duration: 560, delay, easing: 'cubic-bezier(.35, .1, .3, 1)', fill: 'backwards' });

  // ───────── what they do, say and show
  /* The movements of a beat, chosen by the rules or by the model that directs (learning-lesson.js). These are for the beats a page gets later. */
  const ACT = { plain: { ask: 'scratch', tell: 'explain' }, life: { ask: 'lean', tell: 'explain' } }; const BECAUSE = { ask: 'aha', tell: 'clap' };
  const actOf = (beat, open) => (open && beat.kind === 'why' ? BECAUSE : beat.act || ACT[beat.kind] || { ask: 'wonder', tell: 'explain' });
  const bubble = (who, inside, cls = '') => `<div class="sc-bubble ${who}${cls}">${inside}</div>`;
  const ROUND = 2 * Math.PI * 38;
  function amountHtml(beat, value) {
    if (beat.what === 'share') return `<div class="sc-amount"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rest" cx="50" cy="50" r="38"/><circle class="part" cx="50" cy="50" r="38" stroke-dasharray="${(ROUND * beat.part).toFixed(1)} ${ROUND.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><b>${esc(value)}</b></div>`;
    return beat.what === 'year' ? `<div class="sc-amount year"><i></i><b>${esc(value)}</b></div>` : `<div class="sc-amount count"><b>${esc(value)}</b></div>`;
  }
  const by = own => `Subject Assistant${own.by ? ` (${esc(own.by)})` : ''}`;
  /* rich(text): the text with the words that open their meaning (learning-lesson.js). step: the place on the road. open: the answer to a why is shown. */
  function sayHtml(beat, blocks, { rich, step, open }) {
    const b = blocks[0]; const ask = bubble('ask', `<p>${esc(beat.ask)}</p>`);
    if (beat.kind === 'plain') return ask + bubble('tell', `<p>${esc(beat.own.plain)}</p>${beat.own.like ? `<p class="more">${esc(beat.own.like)}</p>` : ''}<small>${by(beat.own)}, from your file</small>`, ' strong');
    if (beat.kind === 'life') return ask + bubble('tell', `<p>${esc(beat.own.life.tell)}</p><small>From your file. The question is by the ${by(beat.own)}.</small>`, ' strong');
    if (beat.kind === 'sides') return b.items.map((w, i) => bubble(i ? 'tell' : 'ask', `${beat.pics[0] && beat.pics[1] ? PG.svg(beat.pics[i]) : ''}<div><strong>${esc(w.word)}</strong><p>${esc(w.meaning)}</p></div>`, ' side')).join('');
    if (beat.kind === 'why') return ask + (open ? bubble('tell', `<p><b>Because</b> ${esc(b.because)}.</p>`, ' strong') : '<button class="sc-bubble tell wait" type="button" data-ll="why" aria-expanded="false"><i></i><i></i><i></i><span>Think first, then tap here</span></button>');
    if (beat.kind === 'path') return (step ? '' : ask) + bubble('tell', `<p><em>${step + 1 + (b.from || 0)}</em><span>${rich(b.items[step])}</span></p>`, ' strong step');
    if (beat.kind === 'board') { const items = b.items.map((t, i) => { const mark = PG.svg(beat.pics[i]); return `<li${mark ? '' : ' class="dot"'}>${mark || '<i></i>'}<span>${t.word ? `<strong>${esc(t.word)}</strong> ${esc(t.meaning)}` : rich(t)}</span></li>`; }).join(''); return ask + bubble('tell', `<ul class="${b.items.length > 4 ? 'two' : ''}">${items}</ul>`, ' board'); }
    const lines = blocks.map(x => `<p>${x.kind === 'words' ? esc(x.items[0].meaning) : rich(x.text)}</p>`);
    return ask + bubble('tell', lines.join(''), ` strong${beat.mood === 'watch' ? ' warn' : ''}${flat(b.text).length > 170 ? ' long' : ''}`);
  }
  const midOf = (beat, blocks) => (beat.kind === 'amount' ? amountHtml(beat, blocks[0].value) : beat.kind === 'sides' ? `<p class="sc-between">${esc(beat.ask)}</p>` : beat.kind === 'life' ? PG.svg('book') : beat.pic ? PG.svg(beat.pic) : '');
  function roadHtml(beat, b, step) {
    const n = b.items.length; return `<div class="sc-road n${n}" data-sc-road data-at="${step}"><ol>${b.items.map((t, i) => `<li><button type="button" data-ll="step" data-v="${i}" class="${i < step ? 'been' : i === step ? 'here' : ''}" aria-label="Step ${i + 1 + (b.from || 0)}"${i === step ? ' aria-current="step"' : ''}>${PG.svg(beat.pics[i]) || `<b>${i + 1 + (b.from || 0)}</b>`}</button></li>`).join('')}</ol>${actor('ask', actOf(beat).ask)}</div>`;
  }
  /* With a situation of its own the round one brings the thing along, and the answer comes out of the file. */
  const propOf = beat => (beat.kind === 'life' ? beat.pic : '');
  const blocksOf = (beat, page) => beat.at.map(i => page.blocks[i]);
  /* how: { rich, step, open, place }. The one who answers wears the hat of the place, where it has one. */
  function html(beat, page, how) {
    const blocks = blocksOf(beat, page); const act = actOf(beat, how.open); const where = how.place || page.place; const hat = MC.HATS.includes(where) ? where : '';
    return `<section class="sc k-${beat.kind}" data-sc aria-label="Scene">
      <div class="sc-say${beat.kind === 'path' && how.step ? ' alone' : ''}" data-sc-say>${sayHtml(beat, blocks, how)}</div>
      <div class="sc-floor">${PL.svg(where)}${beat.kind === 'path' ? roadHtml(beat, blocks[0], how.step) : `${actor('ask', act.ask, { prop: propOf(beat) })}<div class="sc-mid" data-sc-mid>${midOf(beat, blocks)}</div>`}${actor('tell', act.tell, { hat })}</div></section>`;
  }
  /* What a beat says, for a screen reader. */
  function heard(beat, page, { step = 0, open = false } = {}) {
    const [b] = blocksOf(beat, page); if (beat.kind === 'plain') return `${beat.ask} ${beat.own.plain}`; if (beat.kind === 'life') return `${beat.ask} ${beat.own.life.tell}`; if (beat.kind === 'path') return `Step ${step + 1 + (b.from || 0)}: ${flat(b.items[step])}`;
    if (beat.kind === 'why') return open ? `Because ${b.because}.` : beat.ask; if (b.items) return `${beat.ask} ${b.items.map(i => (i.word ? `${i.word}: ${i.meaning}` : flat(i))).join(' ')}`; return `${beat.ask} ${beat.at.map(i => flat(page.blocks[i].text)).join(' ')}`;
  }

  // ───────── a beat comes on the screen
  /* First the question, then the answer, and the picture out of the hand of the one who gives it. way: 1 forward, -1 back, 0 a new page.
     Returns when the answer comes, so that the one who gives it can move with it. */
  function appear(root, way) {
    if (MO.reduced()) return 0; const [ask, tell] = ['ask', 'tell'].map(w => root.querySelector(`.sc-bubble.${w}`)); const first = way === 0 ? 160 : 0; const answer = first + (way < 0 ? 0 : ask ? 300 : 60);
    pop(ask, first, 'translateY(16px) scale(.86)'); pop(tell, answer, 'translateY(16px) scale(.86)'); const mid = root.querySelector('[data-sc-mid]'); const thing = mid && mid.firstElementChild; if (thing) { if (thing.matches('svg') && way >= 0) toss(thing, answer); else pop(thing, answer, 'translateY(20px) scale(.5)'); }
    const part = root.querySelector('.sc-amount .part'); if (part) part.animate([{ strokeDashoffset: parseFloat(part.getAttribute('stroke-dasharray')) }, { strokeDashoffset: 0 }], { duration: 620, delay: answer, easing: OUT, fill: 'backwards' });
    root.querySelectorAll('.sc-bubble.board li').forEach((li, i) => pop(li, answer + 40 + i * 70, 'translateY(10px)')); return answer;
  }
  function enter(root, way = 1) {
    if (!root) return; const cover = root.querySelector('.sc-cover'); const [ask, tell] = ['ask', 'tell'].map(w => root.querySelector(`.sc-floor .sc-who.${w}`)); const host = root.querySelector('[data-sc-host] .sc-who');
    if (host) { play(host, host.dataset.move, { fresh: true, delay: 160 }); return; }
    if (cover) { const win = cover.classList.contains('win'); play(ask, win ? ['cheer', 'sway'] : ['enter', 'wave'], { fresh: true, delay: 100 }); play(tell, win ? ['cheer', 'clap'] : 'wave', { fresh: true, delay: win ? 220 : 900 }); return; }
    if (!ask) return; const answer = appear(root, way); play(ask, ask.dataset.move, { fresh: true, delay: way === 0 ? 60 : 0 }); play(tell, tell.dataset.move, { fresh: true, delay: answer });
  }
  /* The next beat of the same page: the place and the two stay, what they say and do changes. A road is another place, it comes as a whole. */
  function next(box, beat, page, how, way) {
    const root = box.querySelector('[data-sc]'); if (beat.kind === 'path' || root.classList.contains('k-path')) { box.innerHTML = html(beat, page, how); place(box); enter(box, way); return; }
    const blocks = blocksOf(beat, page); const act = actOf(beat, how.open); root.className = `sc k-${beat.kind}`; root.querySelector('[data-sc-say]').innerHTML = sayHtml(beat, blocks, how); root.querySelector('[data-sc-mid]').innerHTML = midOf(beat, blocks);
    const answer = appear(root, way); const ask = root.querySelector('.sc-who.ask'); ask.dataset.prop = propOf(beat); play(ask, act.ask); play(root.querySelector('.sc-who.tell'), act.tell, { delay: answer });
  }
  /* The road: only the bubble changes, and the asker walks to the next place. */
  function walk(root, beat, page, how) {
    const b = page.blocks[beat.at[0]]; const road = root.querySelector('[data-sc-road]'); const from = Number(road.dataset.at); road.dataset.at = how.step; const say = root.querySelector('[data-sc-say]'); say.innerHTML = sayHtml(beat, [b], how); say.classList.toggle('alone', how.step > 0);
    road.querySelectorAll('button').forEach((x, i) => { x.classList.toggle('been', i < how.step); x.classList.toggle('here', i === how.step); if (i === how.step) x.setAttribute('aria-current', 'step'); else x.removeAttribute('aria-current'); });
    place(root, from); if (!MO.reduced()) pop(say.querySelector('.tell'), 120, 'translateY(12px) scale(.94)'); play(root.querySelector('.sc-who.tell'), how.step % 2 ? 'count' : 'point');
  }
  /* Puts the asker on its place; `from`: the place it walks from. */
  function place(root, from = null) {
    const road = root && root.querySelector('[data-sc-road]'); if (!road) return; const who = road.querySelector('.sc-who'); const spots = [...road.querySelectorAll('li')].map(li => li.offsetLeft + li.offsetWidth / 2); const at = Number(road.dataset.at); const x = i => spots[i] - who.offsetWidth / 2;
    who.style.transform = `translateX(${x(at)}px)`; if (from === null || from === at) return; clearTimeout(who.later); who.dataset.move = 'nod'; who.innerHTML = MC.svg('ask', MV.endOf('nod')); if (MO.reduced()) return;
    const far = Math.abs(at - from); const long = Math.min(1500, 460 + 260 * far); who.animate([{ transform: `translateX(${x(from)}px)` }, { transform: `translateX(${x(at)}px)` }], { duration: long, easing: 'linear' }); run(who.firstElementChild, MV.stride('ask', Math.min(6, 1 + far), at > from ? 1 : -1), long, 0);
  }
  /* The answer to a why. */
  function because(root, beat, page) {
    const wait = root.querySelector('.sc-bubble.wait'); if (!wait) return; const box = document.createElement('div'); box.innerHTML = sayHtml(beat, blocksOf(beat, page), { open: true }); const full = box.querySelector('.tell'); wait.replaceWith(full);
    if (!MO.reduced()) pop(full, 0, 'scale(.8)'); play(root.querySelector('.sc-who.ask'), BECAUSE.ask, { delay: 80 }); play(root.querySelector('.sc-who.tell'), BECAUSE.tell);
  }

  // ───────── the first page, the last page and the games
  const coverHtml = (pics, win) => `<div class="sc-cover${win ? ' win' : ''}" data-sc><div class="sc-cards">${(pics.length ? pics : ['book']).map((n, i) => `<div class="c${i} of${Math.max(1, pics.length)}">${PG.svg(n)}</div>`).join('')}</div><div class="sc-floor">${actor('ask', win ? 'sway' : 'wave', { prop: win ? 'star' : '' })}${actor('tell', win ? 'clap' : 'wave')}</div></div>`;
  /* Who asks the question of a game. In "true or not" the round one claims it, at the end it wants to hear the idea from the student. */
  const HOST = { truth: ['ask', 'lean'], back: ['ask', 'wonder'], order: ['ask', 'think'], pairs: ['tell', 'point'], sort: ['tell', 'shrug'] };
  const hostOf = kind => HOST[kind] || ['tell', 'count'];
  const hostHtml = kind => { const [who, move] = hostOf(kind); return `<div class="sc-host" data-sc-host data-kind="${kind}">${actor(who, move)}</div>`; };
  /* After an answer: one of a few movements, not the same one twice, and then back to what it did. */
  const FEEL = { right: { ask: ['aha', 'clap', 'cheer'], tell: ['clap', 'nod', 'cheer'] }, wrong: { ask: ['scratch', 'shake', 'shrug'], tell: ['shake', 'shrug'] } }; let turn = 0;
  function react(root, how) {
    const el = root && root.querySelector('[data-sc-host] .sc-who'); if (!el) return; if (how === 'win') { play(el, ['cheer', 'clap']); return; }
    const list = FEEL[how][el.dataset.who]; turn += 1; play(el, [list[turn % list.length], hostOf(el.parentElement.dataset.kind)[1]]);
  }
  /* A tap on a character: it is glad, and then stands as before. */
  function poke(el) {
    const was = el.was || el.dataset.move; const list = ['wave', 'cheer', 'aha', 'clap'].filter(m => m !== was); turn += 1; play(el, [list[turn % list.length], was]); el.was = was; clearTimeout(el.free); el.free = setTimeout(() => { el.was = null; }, 1400);
    if (SND) SND.play('snug'); if (DR) DR.wave('touch', el, 0.7);
  }

  window.PerflwScenes = { html, heard, enter, next, walk, place, because, coverHtml, hostHtml, react, poke };
})();
