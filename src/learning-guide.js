/* The guide on the study page (ADR-023): one of the two characters (mascots.js) stands on a card above the key points. study-guide.js
   says what the card is about; this module draws it, keeps what the student put aside, and lets the character move when something
   happens. It is drawn anew only when it has something else to say, so a repaint of the key points never restarts a movement.

   learning-study.js calls: html(ctx, analysis), sync(ctx, analysis), click(control, ctx) and figure(ctx, who, move) for its empty pages. learning.js puts a figure on the Learning page and on the card of a topic.
   With the pictures of the lessons switched off the cards stay and the characters are left out. */
(function () {
  'use strict';
  const SG = window.PerflwStudyGuide; const SC = window.PerflwScenes; const MO = window.PerflwMotion;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const closed = new Set(); // topics whose missed questions were put aside
  const G = { topic: null, at: 0, open: false, tried: null, won: false };

  const drawn = ctx => Boolean(SC && (!ctx.pictures || ctx.pictures()));
  const figure = (ctx, who, move, turned = false) => (drawn(ctx) ? SC.actor(who, move, { turned }) : ''); // turned: it stands on the left of what it talks about
  function now(ctx, analysis) {
    if (G.topic !== ctx.topicId) Object.assign(G, { topic: ctx.topicId, at: 0, open: false, won: false });
    const missed = ctx.missed ? ctx.missed() : null;
    // The question tried again from here is gone from the list: say so once, on the topic it belongs to.
    if (missed && G.tried && G.tried.topic === ctx.topicId && !missed.some(q => q.questionId === G.tried.id)) { G.won = true; G.tried = null; }
    return SG.pick({ hasFile: Boolean(ctx.fileId), analysis, missed: missed || [], at: G.at, closed: closed.has(ctx.topicId), won: G.won });
  }
  function answerHtml(q) {
    const { mine, right } = SG.answers(q); const line = (label, text) => `<p><span>${esc(label)}</span>${text ? `<b>${esc(text)}</b>` : ''}</p>`;
    return `<div class="sg-answer">${line(mine.label, mine.text)}${right ? line(right.label, right.text) : ''}</div>`;
  }
  function doHtml(m, a) {
    const btn = (act, label, cls = 'btn btn-sm sg-btn') => `<button class="${cls}" type="button" data-ls="guide" data-act="${act}">${label}</button>`;
    if (m.kind === 'missed') {
      const answer = SG.answers(m.q).right && !G.open ? btn('answer', 'Show answer', 'link-btn') : '';
      return `<div class="sg-do">${m.q.questionId ? btn('retry', 'Try it again') : ''}${answer}${m.of > 1 ? btn('next', 'Next', 'link-btn') : ''}</div>`;
    }
    if (m.kind === 'won') return `<div class="sg-do">${btn('fine', 'Go on')}</div>`;
    return m.kind === 'failed' && a ? `<div class="sg-do"><button class="btn btn-sm sg-btn" type="button" data-ls="reanalyze">Try again</button></div>` : '';
  }
  const CLOSE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8"/></svg>';
  function inside(ctx, m, a) {
    if (!m) return '';
    return `<section class="sg ${m.who} k-${m.kind}" role="note" aria-label="${esc(m.title)}">
        <div class="sg-top">${figure(ctx, m.who, m.move, m.who === 'tell')}<strong>${esc(m.title)}${m.ai ? '<small>Written by AI from this file</small>' : m.of > 1 ? `<small>${m.i + 1} of ${m.of}</small>` : ''}</strong></div>
        <div class="sg-card${m.kind === 'overview' ? ' ls-overview' : ''}">${m.kind === 'missed' ? `<button class="ls-icon-btn sg-close" type="button" data-ls="guide" data-act="close" aria-label="Put it aside" title="Put it aside">${CLOSE}</button>` : ''}<p>${esc(m.text)}</p>${m.kind === 'missed' && G.open ? answerHtml(m.q) : ''}${doHtml(m, a)}</div></section>`;
  }
  const keyOf = (ctx, m) => (m ? JSON.stringify([ctx.topicId, m.kind, m.text, G.open, drawn(ctx), m.of]) : '');
  let shown = '';
  const html = (ctx, analysis) => { const m = now(ctx, analysis); shown = ''; return inside(ctx, m, analysis); };
  /* Shows what there is to say now. The character comes in with its movement; the card rises once. */
  function sync(ctx, analysis) {
    const box = document.querySelector('[data-sg]'); if (!box) return null;
    const m = now(ctx, analysis); const key = keyOf(ctx, m); if (key === shown && box.dataset.key === key) return m;
    const same = shown && box.firstElementChild && box.dataset.kind === (m && m.kind); shown = key; box.dataset.key = key; box.dataset.kind = m ? m.kind : '';
    box.innerHTML = inside(ctx, m, analysis); if (!m) return m;
    const who = box.querySelector('.sc-who'); if (who) SC.play(who, m.kind === 'won' ? ['cheer', 'clap'] : m.move, { fresh: true, delay: same ? 0 : 160 });
    const card = box.querySelector('.sg-card'); if (card && !MO.reduced()) card.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    return m;
  }
  /* A key point was tapped: Strata points at the file, where it is shown. */
  function pointed() { const who = document.querySelector('[data-sg] .sc-who.tell'); if (who) SC.play(who, 'point'); }
  function click(control, ctx, analysis) {
    const m = now(ctx, analysis);
    switch (control.dataset.act) {
      case 'answer': G.open = true; break;
      case 'next': G.at += 1; G.open = false; break;
      case 'close': closed.add(ctx.topicId); break;
      case 'fine': G.won = false; break;
      case 'retry': if (m && m.q && ctx.retry) { G.tried = { topic: ctx.topicId, id: m.q.questionId }; ctx.retry(m.q, control); } return;
      default: return;
    }
    sync(ctx, analysis); const next = document.querySelector('[data-sg] [data-act]:not([data-act="close"])'); if (next) next.focus({ preventScroll: true });
  }
  /* The characters inside a page wave once when it opens, or when another topic is chosen. */
  function greet(root) { const all = root ? root.querySelectorAll('.lp-hero .sc-who, .lp-top .sc-who, .lp-first .sc-who') : []; all.forEach((el, i) => { const was = el.dataset.move; SC.play(el, was === 'wave' ? 'wave' : ['wave', was], { fresh: true, delay: 180 + i * 160 }); }); }
  document.addEventListener('click', event => { const el = event.target.closest && event.target.closest(':is(.ln-side, .lp-hero, .lp-top, .lp-first) .sc-who'); if (el) SC.poke(el); });
  window.PerflwGuide = { greet, html, sync, click, figure, pointed, reset: () => { closed.clear(); Object.assign(G, { topic: null, at: 0, open: false, tried: null, won: false }); shown = ''; } };
})();
