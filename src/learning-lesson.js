/* The lesson player (ADR-018): a file as short pages to learn from. One idea on the screen, small games between the ideas, then "say it
   back" and the round that asks about it. lesson-ipc.js gives the pages (made by lesson-maker.js) and keeps the student's place.

   With pictures on, an idea is a scene: two characters talk it through, one beat at a time (learning-scenes.js, ADR-019). Next goes to
   the next beat first, then to the next page. With pictures off the same page is shown as text.

   Works like the round player (learning-round.js): learning.js shows html() inside its page and gives the clicks and keys to click()
   and key(); after the first paint only the page that turns is drawn. The small games are lesson-games.js. */
(function () {
  'use strict';
  const D = () => window.learningData; const MO = window.PerflwMotion; const DR = window.PerflwDrift; const SND = window.PerflwSound; const G = window.PerflwLessonGames; const SC = window.PerflwScenes; const LI = window.PerflwListen;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    x: svg('<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>'), next: svg('<path d="M4 10h11.5M11 5.5l4.5 4.5-4.5 4.5"/>'), back: svg('<path d="M16 10H4.5M9 5.5 4.5 10 9 14.5"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'),
    page: svg('<path d="M5.5 3h6l3.5 3.5V17h-9.5zM11.5 3v3.5H15"/>'), eye: svg('<path d="M2.5 10S5.2 5 10 5s7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.2"/>'),
    face: svg('<circle cx="10" cy="10" r="7.2"/><path d="M6.9 11.7c1.3 2.1 4.9 2.1 6.2 0M7.6 7.7v.7M12.4 7.7v.7"/>'),
    ear: svg('<path d="M3.5 8v4h2.8l3.9 3.2V4.8L6.3 8zM13 7.4a3.7 3.7 0 0 1 0 5.2M15.3 5.2a6.8 6.8 0 0 1 0 9.6"/>'),
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.6 4.2v11.6c0 .6.7 1 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8c-.5-.3-1.2 0-1.2.7z"/></svg>',
  };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  let H = null; let S = null; let after = null; // after: { leave(), play(subjectId, arg), open(subjectId, arg), source(place) } from learning.js
  const $ = selector => { const root = document.querySelector('[data-ll]'); return root && root.querySelector(selector); };
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const page = () => S.pages[S.at];
  const pics = () => Boolean(SC && H.pictures && H.pictures.get());

  function begin(lesson, subject) {
    S = { ...lesson, subject, pages: lesson.part.pages, at: Math.min(lesson.at || 0, lesson.part.pages.length - 1), plain: { ...lesson.plain }, none: new Set(), solved: new Set(), result: null, enter: true, listen: false, beat: 0, step: 0, opened: new Set(), ai: false, asking: '', far: lesson.at || 0 };
    if (G) G.reset(); if (LI) LI.stop();
    const mine = S; if (D().aiStatus) D().aiStatus().then(s => { if (S === mine && s && s.available) { S.ai = true; plainWords(); } }).catch(() => {});
  }

  // ───────── text with words that open their meaning
  const wordButton = x => `<button class="ll-word" type="button" data-ll="word" data-v="${x.w}" aria-haspopup="dialog">${esc(x.t)}</button>`;
  /* The comma after a word that opens stays with it: a line may break after a button. */
  const rich = t => (typeof t === 'string' ? esc(t) : (t || []).map((x, i, all) => {
    if (typeof x === 'string') return esc(i && all[i - 1].w != null ? x.replace(/^[\p{P}]+/u, '') : x); if (x.k) return `<b class="ll-key">${esc(x.k)}</b>`;
    const mark = typeof all[i + 1] === 'string' && /^\p{P}+/u.exec(all[i + 1]); return mark ? `<span class="ll-keep">${wordButton(x)}${esc(mark[0])}</span>` : wordButton(x);
  }).join(''));

  // ───────── the blocks of an idea
  const BLOCK = {
    lead: b => `<p class="ll-lead">${rich(b.text)}</p>`,
    text: b => `<p class="ll-text">${rich(b.text)}</p>`,
    words: b => `<div class="ll-words${b.items.length === 1 ? ' one' : ''}">${b.caption ? `<h2>${esc(b.caption)}</h2>` : ''}${b.items.map(i => `<div class="ll-term"><strong>${esc(i.word)}</strong><p>${esc(i.meaning)}</p></div>`).join('')}</div>`,
    compare: b => `<div class="ll-two">${b.items.map(i => `<div class="ll-term"><strong>${esc(i.word)}</strong><p>${esc(i.meaning)}</p></div>`).join('')}</div>`,
    points: b => `<div class="ll-list">${b.caption ? `<h2>${esc(b.caption)}</h2>` : ''}<ul>${b.items.map(i => `<li>${rich(i)}</li>`).join('')}</ul></div>`,
    steps: b => `<div class="ll-list">${b.caption ? `<h2>${esc(b.caption)}</h2>` : ''}<ol${b.from ? ` start="${b.from + 1}"` : ''}>${b.items.map((i, n) => `<li><i>${(b.from || 0) + n + 1}</i><span>${rich(i)}</span></li>`).join('')}</ol></div>`,
    why: b => `<div class="ll-why"><p>${esc(b.what)}.</p><button type="button" data-ll="why" aria-expanded="false"><span>Why?</span></button><p class="ll-because" hidden><b>Because</b> ${esc(b.because)}.</p></div>`,
    number: b => `<div class="ll-number"><b>${esc(b.value)}</b><p>${rich(b.text)}</p></div>`,
    example: b => `<div class="ll-box"><h2>Example</h2><p>${rich(b.text)}</p></div>`,
    watch: b => `<div class="ll-box watch"><h2>Watch out</h2><p>${rich(b.text)}</p></div>`,
  };
  function plainHtml(p) {
    const own = S.plain[p.key]; if (own && own.plain) return `<div class="ll-plain"><h2>In plain words</h2><p>${esc(own.plain)}</p><small>Subject Assistant${own.by ? ` (${esc(own.by)})` : ''}, from your file</small></div>`;
    return S.ai && !own && !S.none.has(p.key) ? '<p class="ll-wait">The Subject Assistant puts this in plain words…</p>' : '';
  }
  function ideaHtml(p) {
    const n = S.pages.filter(x => x.kind === 'idea').length;
    return `<p class="lr-kicker">Idea ${p.n} of ${n}${p.more ? '<span>Goes on</span>' : p.of ? `<span>${esc(p.of)}</span>` : ''}</p><h1 tabindex="-1" data-ll-title>${esc(p.title)}</h1>
      ${p.blocks.map(b => (BLOCK[b.kind] || BLOCK.text)(b)).join('')}<div data-ll-plain>${plainHtml(p)}</div>
      <button class="src-link ll-src" type="button" data-ll="source">${ICON.page}<span>${p.page ? `Page ${p.page} in your file` : 'See it in your file'}</span></button>`;
  }

  // ───────── an idea as a scene
  /* The beats of a page. What the Subject Assistant said in plain words is the last one.
     It also directs: the movements it chose take the place of the usual ones, where a beat leaves that open. */
  const beatsOf = p => { const own = S.plain[p.key]; if (!own) return p.beats; const moves = own.direct && own.direct.moves.length === p.beats.length ? own.direct.moves : null;
    return [...(moves ? p.beats.map((b, i) => (!b.mood && ['talk', 'amount', 'board'].includes(b.kind) ? { ...b, act: { ask: moves[i].ask || b.act.ask, tell: moves[i].tell || b.act.tell } } : b)) : p.beats), ...(own.plain ? [{ kind: 'plain', mood: 'plain', ask: 'Can you say that more simply?', at: [0], pic: 'idea', own }] : [])]; };
  const stepsOf = (p, beat) => (beat.kind === 'path' ? p.blocks[beat.at[0]].items.length : 1);
  const now = () => beatsOf(page())[S.beat];
  const how = () => ({ rich, step: S.step, open: S.opened.has(`${page().key}:${S.beat}`) });
  const beatDots = p => beatsOf(p).map((_, i) => `<i class="${i <= S.beat ? 'on' : ''}"></i>`).join('');
  function sceneHtml(p) {
    const n = S.pages.filter(x => x.kind === 'idea').length;
    return `<p class="lr-kicker">Idea ${p.n} of ${n}${p.more ? '<span>Goes on</span>' : p.of ? `<span>${esc(p.of)}</span>` : ''}</p><h1 tabindex="-1" data-ll-title>${esc(p.title)}</h1>
      <div data-ll-scene>${SC.html(now(), p, how())}</div>
      <div class="sc-under"><button class="src-link ll-src" type="button" data-ll="source">${ICON.page}<span>${p.page ? `Page ${p.page} in your file` : 'See it in your file'}</span></button><span class="sc-dots" data-sc-dots aria-hidden="true">${beatDots(p)}</span></div>`;
  }
  function beatTo(to, way) {
    const p = page(); S.beat = to; S.step = way < 0 ? stepsOf(p, now()) - 1 : 0; closeWord(); const box = $('[data-ll-scene]'); if (!box) return; SC.next(box, now(), p, how(), way); $('[data-sc-dots]').innerHTML = beatDots(p); if (SND) SND.play('snug'); if (DR) DR.flow(-60 * way); say(SC.heard(now(), p, how())); hear(false);
  }
  function stepTo(to) { const p = page(); if (to === S.step) return; S.step = to; closeWord(); SC.walk($('[data-ll-scene]'), now(), p, how()); if (SND) SND.play('snug'); say(SC.heard(now(), p, how())); hear(false); }
  function openWhy() { const p = page(); S.opened.add(`${p.key}:${S.beat}`); SC.because($('[data-ll-scene]'), now(), p); if (SND) SND.play('snug'); if (DR) DR.wave('touch', $('.sc-bubble.tell'), 0.8); say(SC.heard(now(), p, how())); const b = $('[data-ll-focus]'); if (b) b.focus({ preventScroll: true }); if (S.listen) LI.read(itemsIn('.sc-bubble.tell'), { done: heardAll, fail: mute }); }
  /* Next and Back: a step on the road, a beat of the scene, then the page. */
  function move(way) {
    const p = page();
    if (pics() && p.kind === 'idea') { const step = S.step + way; if (step >= 0 && step < stepsOf(p, now())) { stepTo(step); return; } const beat = S.beat + way; if (beat >= 0 && beat < beatsOf(p).length) { beatTo(beat, way); return; } }
    turn(S.at + way, way < 0);
  }
  /* Pictures on or off, kept for every lesson. */
  function togglePictures() {
    H.pictures.set(!pics()); S.beat = 0; S.step = 0; closeWord(); const b = $('[data-ll="pics"]'); b.setAttribute('aria-pressed', String(pics())); b.title = picsTitle(); const stage = $('[data-ll-stage]'); stage.innerHTML = articleHtml(); stage.scrollTop = 0; if (pics()) { SC.place(stage); SC.enter(stage, 0); } say(pics() ? 'Pictures on' : 'Pictures off'); arrive(); hear();
  }

  // ───────── listening: the page is read aloud, and ideas turn by themselves (listen.js, ADR-040)
  const SAID = { idea: 'h1, h2, p:not(.lr-kicker, .ll-wait), li, strong', game: '.lr-kicker, h1, .ll-line' };
  /* What is read, in its order. An answer behind "Why?" is opened when its turn comes. */
  function itemsIn(selector, root = $('[data-ll-page]')) {
    return [...root.querySelectorAll(selector)].filter(el => !el.parentElement.closest('p, li, button, nav, [aria-hidden="true"], .ll-fan') && (el.matches('.ll-because') || el.checkVisibility()))
      .map(el => ({ el, before: el.matches('.ll-because') ? () => { const why = el.parentElement.querySelector('[data-ll="why"]'); if (el.hidden && why) showWhy(why); } : null }));
  }
  /* Reads the page, or only the scene when the next beat came. */
  function hear(whole = true) {
    if (!S || !S.listen) return; const p = page(); const scene = !whole && $('[data-ll-scene]'); const items = scene ? itemsIn(SAID.idea, scene) : itemsIn(isGame(p) ? SAID.game : SAID.idea);
    LI.read(items, { done: heardAll, fail: () => mute('Windows could not read this aloud. Check the sound of this computer.') });
  }
  /* On to the next one. A game waits for the student, a why gives a moment to think, and the last page is the end. */
  function heardAll() {
    if (!S || !S.listen) return; const p = page(); if (isGame(p)) return; if (p.kind === 'end') { mute(); return; }
    if ($('.sc-bubble.wait')) { LI.read([], { done: () => { if (S && S.listen && $('.sc-bubble.wait')) openWhy(); }, wait: 2600 }); return; } move(1);
  }
  function listenMark() { const b = $('[data-ll="listen"]'); if (!b) return; b.setAttribute('aria-pressed', String(S.listen)); b.title = listenTitle(); }
  function mute(text = '') { if (LI) LI.stop(); if (!S) return; S.listen = false; listenMark(); if (typeof text === 'string' && text) H.toast(text, { error: true }); }
  async function toggleListen() {
    if (S.listen) { mute(); say('Listening off'); return; } const mine = S; S.listen = true; listenMark(); const all = await LI.voices(); if (S !== mine || !S.listen) return;
    if (!all.length) { mute('Windows has no voice to read with. Add one in Windows Settings, Time & language, Speech.'); return; } hear();
  }
  const listenTitle = () => `${S.listen ? 'Stop reading aloud' : 'Read this lesson aloud'} (L)`;
  const picsTitle = () => `${pics() ? 'Read without pictures' : 'Show it with pictures'} (P)`;

  // ───────── the first and the last page
  const minutes = () => { const text = S.pages.reduce((n, p) => n + (p.kind === 'idea' ? JSON.stringify(p.blocks).split(' ').length : p.kind === 'start' || p.kind === 'end' ? 0 : 70), 0); return Math.max(1, Math.round(text / 150)); };
  const partsHtml = () => (S.parts.length < 2 ? '' : `<nav class="ll-parts" aria-label="Parts of this topic">${S.parts.map((p, i) => `<button type="button" data-ll="part" data-v="${esc(p.key)}"${p.key === S.part.key ? ' aria-current="true"' : ''}${p.done ? ' class="done"' : ''}><i>${p.done ? ICON.check : i + 1}</i><span>${esc(p.title)}</span></button>`).join('')}</nav>`);
  function startHtml(p) {
    return `<div class="ll-start"><div><p class="lr-kicker">${S.parts.length > 1 ? `Part ${S.part.n} of ${S.parts.length}<span>${esc(S.title)}</span>` : esc(S.subject.name)}</p><h1 tabindex="-1" data-ll-title>${esc(p.title)}</h1>
        <p class="ll-line">${p.line ? `${esc(p.line.replace(/[.]?$/, '.'))} ` : ''}${plural(p.ideas, 'short idea')}, about ${plural(minutes(), 'minute')}.</p>
        ${p.goals.length ? `<div class="ll-goals"><h2>After this you can</h2><ul>${p.goals.map(g => `<li><i></i>${esc(g)}</li>`).join('')}</ul></div>` : ''}</div>
      ${pics() ? SC.coverHtml(p.pics) : `<div class="ll-fan" aria-hidden="true">${[0, 1, 2, 3].map(i => `<div class="f${i}"><i></i><i></i><i></i><b></b></div>`).join('')}</div>`}</div>${partsHtml()}`;
  }
  function endHtml(p) {
    const words = S.words.filter(w => p.words && S.pages.some(x => x.kind === 'cards' && x.cards.some(c => c.word === w.word))).slice(0, 8);
    return `<div class="ll-end${pics() ? ' ll-start' : ''}"><div><p class="lr-kicker">${S.parts.length > 1 ? `Part ${S.part.n} of ${S.parts.length}` : esc(S.subject.name)}</p><h1 tabindex="-1" data-ll-title>You learned ${esc(p.title.replace(/^(The|An?|How|Why|What|When|Where|Who) /, m => m.toLowerCase()))}</h1>
      ${p.goals.length ? `<div class="ll-goals"><h2>Now you can</h2><ul>${p.goals.map(g => `<li><i>${ICON.check}</i>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      ${words.length ? `<div class="ll-chips"><h2>Your new words</h2>${words.map(w => `<button class="ll-chip" type="button" data-ll="word" data-v="${S.words.indexOf(w)}" aria-haspopup="dialog">${esc(w.word)}</button>`).join('')}</div>` : ''}
      <p class="ll-line">Next, a short round asks about it. That is what makes it stay.</p></div>${pics() ? SC.coverHtml(p.pics, true) : ''}</div>`;
  }
  const pageHtml = p => (p.kind === 'idea' ? (pics() ? sceneHtml(p) : ideaHtml(p)) : p.kind === 'start' ? startHtml(p) : p.kind === 'end' ? endHtml(p) : `${pics() ? SC.hostHtml(p.kind) : ''}${G.html(p, S.at)}`);
  const articleHtml = () => { const p = page(); return `<article class="ll-page k-${p.kind}${pics() ? ` sc-on${isGame(p) ? ' sc-game' : ''}` : ''}" data-ll-page>${pageHtml(p)}</article>`; };

  // ───────── the frame
  const isGame = p => !['start', 'idea', 'end'].includes(p.kind); const open = p => isGame(p) && p.kind !== 'back' && !S.solved.has(S.at);
  function footHtml() {
    const p = page(); const back = S.at ? `<button class="btn btn-quiet" type="button" data-ll="back" aria-label="Back">${ICON.back}<span>Back</span></button>` : '';
    if (p.kind === 'end') { const next = S.result && S.result.next; return `<div class="lr-do">${back}</div><div class="lr-do"><button class="btn btn-quiet" type="button" data-ll="leave">Back to ${esc(S.subject.name)}</button>${next ? `<button class="btn btn-quiet" type="button" data-ll="part" data-v="${esc(next.key)}">Next part</button>` : ''}<button class="btn" type="button" data-ll="play" data-ll-focus>${ICON.play}Play the round</button></div>`; }
    const tip = p.kind === 'start' ? 'The arrow keys turn the pages.' : open(p) || p.kind === 'back' ? G.tip(p) : '';
    return `<div class="lr-do">${back}</div>${tip ? `<p class="lr-tip">${tip}</p>` : ''}<div class="lr-do"><button class="btn${open(p) ? ' btn-quiet' : ''}" type="button" data-ll="next" data-ll-focus>${p.kind === 'start' ? 'Start' : open(p) ? 'Skip' : 'Next'}${ICON.next}</button></div>`;
  }
  const dotsHtml = () => S.pages.map((p, i) => `<button type="button" data-ll="to" data-v="${i}" class="${i < S.at ? 'on' : i === S.at ? 'on now' : ''}${isGame(p) ? ' game' : ''}" aria-label="Page ${i + 1} of ${S.pages.length}"${i > S.far ? ' disabled' : ''}${i === S.at ? ' aria-current="page"' : ''}><i></i></button>`).join('');
  function html() {
    if (!S) return '';
    return `<div class="ln-root lr ll" data-ll data-tone="${H.toneOf(S.subject.id)}">
      <header class="lr-top focus-bar"><button class="icon-btn lr-x" type="button" data-ll="leave" aria-label="Close the lesson" title="Close. Your place is kept (Esc)">${ICON.x}</button>${SC && H.pictures ? `<button class="icon-btn ll-pics" type="button" data-ll="pics" aria-label="Pictures" aria-pressed="${pics()}" title="${picsTitle()}">${ICON.face}</button>` : ''}${LI ? `<button class="icon-btn ll-pics" type="button" data-ll="listen" aria-label="Read aloud" aria-pressed="${S.listen}" title="${listenTitle()}">${ICON.ear}</button>` : ''}
        <nav class="ll-dots" data-ll-dots aria-label="Pages">${dotsHtml()}</nav><span class="lr-count" data-ll-count><small>${S.at + 1} of ${S.pages.length}</small></span></header>
      <div class="lr-stage" data-ll-stage>${articleHtml()}</div>
      <footer class="lr-foot ll-foot"><div class="lr-foot-in" data-ll-foot>${footHtml()}</div></footer>
      <div class="ll-pop" role="dialog" aria-label="Meaning" data-ll-pop hidden></div>
    </div>`;
  }
  function mount() {
    if (!S) return; const title = $('[data-ll-title]');
    if (S.enter) { S.enter = false; if (DR) DR.wave('touch', null, 1.6); if (title) title.focus({ preventScroll: true }); if (pics()) SC.enter($('[data-ll-page]'), 0); }
    if (pics()) SC.place($('[data-ll-page]')); arrive();
  }
  /* The next page slides in where the last one was; what does not change stays as it is. */
  function turn(to, fromEnd = false) {
    if (!S || to < 0 || to >= S.pages.length || to === S.at) return; const way = to > S.at ? 1 : -1; S.at = to; S.far = Math.max(S.far, to); closeWord(); const talk = pics() && page().kind === 'idea'; S.beat = talk && fromEnd ? beatsOf(page()).length - 1 : 0; S.step = talk && fromEnd ? stepsOf(page(), now()) - 1 : 0;
    const stage = $('[data-ll-stage]'); if (!stage) return; const p = page();
    stage.innerHTML = articleHtml(); stage.scrollTop = 0; foot(); marks(); if (pics()) { SC.place(stage); SC.enter(stage, way < 0 ? -1 : 0); }
    if (SND) SND.play(way > 0 ? 'flow' : 'page'); if (DR) DR.flow(-150 * way);
    if (!MO.reduced()) stage.firstElementChild.animate([{ opacity: 0, transform: `translateX(${54 * way}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    const title = $('[data-ll-title]'); if (title) title.focus({ preventScroll: true });
    D().lessonSeen({ subjectId: S.subject.id, topicId: S.topicId, part: S.part.key, at: p.kind === 'end' ? 0 : to }).catch(() => {}); arrive(); hear();
  }
  function foot() { const box = $('[data-ll-foot]'); if (box) box.innerHTML = footHtml(); }
  function marks() {
    const box = $('[data-ll-dots]'); if (!box) return; const count = $('[data-ll-count]'); if (count) count.innerHTML = `<small>${S.at + 1} of ${S.pages.length}</small>`;
    [...box.children].forEach((b, i) => { b.classList.toggle('on', i <= S.at); b.classList.toggle('now', i === S.at); b.disabled = i > S.far; if (i === S.at) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  /* What a page starts when it is on the screen: a game its state, an idea its plain words, the last page the end of the part. */
  function arrive() {
    const p = page(); if (isGame(p)) G.mount(p, S.at, { root: $('[data-ll-page]'), solved: S.solved.has(S.at), done, react: way => { if (pics()) SC.react($('[data-ll-page]'), way); } });
    else if (p.kind === 'idea') plainWords(); else if (p.kind === 'end') finish();
  }
  /* A game was solved: Skip becomes Next, and the button asks for attention once. */
  function done() {
    if (!S || S.solved.has(S.at)) return; S.solved.add(S.at); foot(); const b = $('[data-ll-focus]'); if (!b) return; b.focus({ preventScroll: true });
    if (!MO.reduced()) b.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
  }

  // ───────── the end of a part
  function finish() {
    if (!S.told) {
      S.told = true; const mine = S; const title = $('[data-ll-title]'); say(title ? `${title.textContent}.` : ''); if (SND) SND.play('win', { level: false }); if (DR) DR.wave('right', title, 2);
      const RD = window.PerflwLearningRound; if (title && RD && !MO.reduced()) setTimeout(() => { if (title.isConnected) RD.sparks(title, 30, 2, title.closest('[data-ll]')); }, 160);
      D().lessonDone({ subjectId: S.subject.id, topicId: S.topicId, part: S.part.key }).then(r => { if (S !== mine) return; S.result = r; const own = S.parts.find(x => x.key === S.part.key); if (own) own.done = true; if (page().kind === 'end') foot(); }).catch(error => H.toast(error.message || 'This part could not be saved.', { error: true }));
    }
    const go = $('[data-ll-focus]'); if (go) go.focus({ preventScroll: true });
  }

  // ───────── plain words from the Subject Assistant: the page on the screen first, then one page ahead
  async function plainWords() {
    if (!S || !S.ai || S.asking) return; const mine = S; const ahead = S.pages.slice(S.at).filter(p => p.kind === 'idea').slice(0, 2); const p = ahead.find(x => !S.plain[x.key] && !S.none.has(x.key)); if (!p) return;
    S.asking = p.key; if (page() === p) showPlain(p);
    try { const own = await D().lessonPlain({ subjectId: S.subject.id, topicId: S.topicId, idea: p.key }); if (S !== mine) return; if (own && !own.none) S.plain[p.key] = own; if (!own || !own.plain) S.none.add(p.key); }
    catch { if (S !== mine) return; S.ai = false; } // the model is gone: the file's own words are enough
    S.asking = ''; if (page() === p) showPlain(p); plainWords();
  }
  function showPlain(p) {
    if (pics()) { const dots = $('[data-sc-dots]'); if (dots) dots.innerHTML = beatDots(p); return; }
    const box = $('[data-ll-plain]'); if (!box) return; const from = box.offsetHeight; const was = box.innerHTML; box.innerHTML = plainHtml(p); if (box.innerHTML === was || MO.reduced()) return; const to = box.offsetHeight;
    box.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); if (box.firstElementChild) box.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  }

  // ───────── the meaning of a word
  let opener = null;
  function openWord(button) {
    const w = S.words[Number(button.dataset.v)]; const box = $('[data-ll-pop]'); if (!w || !box) return; if (opener === button) { closeWord(); return; }
    closeWord(); opener = button; if (LI) LI.hold(); button.setAttribute('aria-expanded', 'true'); box.innerHTML = `<strong>${esc(w.word)}</strong><p>${esc(w.meaning)}.</p>`; box.hidden = false;
    const r = button.getBoundingClientRect(); const own = box.getBoundingClientRect(); const left = Math.max(16, Math.min(r.left + r.width / 2 - own.width / 2, window.innerWidth - own.width - 16)); const up = r.top - own.height - 10 > 60;
    Object.assign(box.style, { left: `${left}px`, top: `${up ? r.top - own.height - 10 : r.bottom + 10}px` });
    if (!MO.reduced()) box.animate([{ opacity: 0, transform: `translateY(${up ? 6 : -6}px)` }, { opacity: 1, transform: 'none' }], { duration: 140, easing: 'ease-out' }); say(`${w.word}: ${w.meaning}`);
  }
  function closeWord() { const box = $('[data-ll-pop]'); if (box) box.hidden = true; if (opener) { opener.setAttribute('aria-expanded', 'false'); if (LI) LI.go(); } opener = null; }

  function showWhy(button) {
    const box = button.parentElement.querySelector('.ll-because'); button.hidden = true; button.setAttribute('aria-expanded', 'true'); box.hidden = false; if (SND) SND.play('snug'); if (DR) DR.wave('touch', box, 0.8);
    if (!MO.reduced()) box.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }

  // ───────── clicks and keys
  function click(event) {
    if (!S) return false; const b = event.target.closest('[data-ll]:not(.ll)'); if (!b) { const was = Boolean(opener); if (was && !event.target.closest('[data-ll-pop]')) closeWord(); return Boolean(event.target.closest('.ll')); }
    if (b.dataset.ll !== 'word') closeWord();
    switch (b.dataset.ll) {
      case 'next': move(1); return true;
      case 'back': move(-1); return true;
      case 'step': stepTo(Number(b.dataset.v)); return true;
      case 'pics': togglePictures(); return true;
      case 'listen': toggleListen(); return true;
      case 'poke': SC.poke(b); return true;
      case 'to': turn(Number(b.dataset.v)); return true;
      case 'word': openWord(b); return true;
      case 'why': if (pics()) openWhy(); else showWhy(b); return true;
      case 'game': G.press(b); return true;
      case 'source': { const p = page(); const first = p.blocks.find(x => x.text); mute(); const text = first ? (typeof first.text === 'string' ? first.text : first.text.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('')) : p.title; after.source({ subjectId: S.subject.id, fileId: S.fileId, page: p.page, text }); return true; }
      case 'part': if (b.dataset.v === S.part.key) turn(1); else after.open(S.subject.id, { topicId: S.topicId, part: b.dataset.v }, b); return true;
      case 'play': mute(); after.play(S.subject.id, { topicId: S.topicId, part: S.part.key }, b); return true;
      case 'leave': close(); return true;
      default: return true;
    }
  }
  function close() { mute(); S = null; if (G) G.reset(); after.leave(); }
  function key(event) {
    if (!S || !document.querySelector('[data-ll]') || event.ctrlKey || event.metaKey || event.altKey) return false;
    const take = () => { event.preventDefault(); event.stopPropagation(); return true; };
    if (event.key === 'Escape') { if (opener) { const b = opener; closeWord(); b.focus(); } else close(); return take(); }
    if (event.key === 'ArrowRight' || event.key === 'PageDown') { if (page().kind !== 'end') move(1); return take(); }
    if (event.key === 'ArrowLeft' || event.key === 'PageUp') { move(-1); return take(); }
    if (event.key === 'Enter' && !event.target.closest('button, a')) { const b = $('[data-ll-focus]'); if (b) b.click(); return take(); }
    if (isGame(page()) && G.key(event.key)) return take();
    if (event.key.toLowerCase() === 'p' && H.pictures) { togglePictures(); return take(); }
    if (event.key.toLowerCase() === 'l' && LI) { toggleListen(); return take(); }
    return false;
  }

  window.addEventListener('resize', () => { if (S && pics()) SC.place($('[data-ll-page]')); });
  window.PerflwLesson = {
    init: (helpers, hooks) => { H = helpers; after = hooks; if (G) G.init(helpers); }, begin, html, mount, click, key,
    active: () => Boolean(S), playing: () => Boolean(S), subjectId: () => (S ? S.subject.id : null), at: () => (S ? { page: S.at, of: S.pages.length, kind: page().kind, beat: S.beat, step: S.step, listen: S.listen } : null),
    forget: () => { mute(); S = null; if (G) G.reset(); }, settle: () => { mute(); S = null; if (G) G.reset(); },
  };
})();
