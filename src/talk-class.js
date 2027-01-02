/* The class that listens to a practiced talk (ADR-041). talk-model.js says how it takes it (moodOf), from the loudness alone; here it is drawn
   and moved. Nobody laughs and nobody leaves: a class that waits looks around, one that cannot hear leans in. */
(function () {
  'use strict';
  const MO = window.PerflwMotion; const SC = window.PerflwScenes; const WIDE = 900; const HIGH = 270;
  // Hair: what is behind the head and what is in front of it.
  const HAIR = [
    ['', '<path class="hair" d="M-25 -4c-2-18 9-27 25-27s27 9 25 27c-5-9-13-14-25-14s-20 5-25 14z"/>'],
    ['<path class="hair" d="M-28 30c-3-44 2-62 28-62s31 18 28 62c-9 4-17 4-22 0h-12c-5 4-13 4-22 0z"/>', '<path class="hair" d="M-25 -3c1-17 10-26 25-26s24 9 25 26C15 -5 8-11 2-17-6-9-16-5-25-3z"/>'],
    ['<circle class="hair" cx="0" cy="-34" r="11"/>', '<path class="hair" d="M-25 -5c0-16 9-25 25-25s25 9 25 25c-9-9-16-12-25-12s-16 3-25 12z"/>'],
    ['', '<path class="hair" d="M-26 -1c-4-9-2-14 2-17 0-8 8-13 14-11 5-5 15-4 18 1 8-1 15 5 15 12 4 4 4 9 2 15-3-7-7-11-12-12-4 2-9 2-13-1-5 4-10 4-14 2-6 1-10 5-12 11z"/>'],
  ];
  /* Two rows: [x, size, hair, tone]. The ones behind are smaller and sit in the gaps. */
  const BACK = [[88, 0.74, 1, 2], [226, 0.74, 3, 5], [370, 0.74, 0, 8], [528, 0.74, 2, 4], [668, 0.74, 3, 9], [812, 0.74, 1, 3]]; const FRONT = [[120, 1.02, 0, 6], [452, 1.02, 1, 7], [776, 1.02, 2, 1]];
  const student = ([x, size, hair, tone], i, y) => `<g class="tc-one" data-i="${i}" data-tone="${tone}" transform="translate(${x} ${y}) scale(${size})"><g class="tc-body"><path class="coat" d="M-52 78c0-34 20-48 52-48s52 14 52 48z"/><g class="tc-head">${HAIR[hair][0]}<path class="neck" d="M-8 16h16v18a8 6 0 0 1-16 0z"/><circle class="face" r="26"/>${HAIR[hair][1]}<g class="tc-eyes"><circle cx="-9" cy="3" r="3"/><circle cx="9" cy="3" r="3"/></g><path class="glad" d="M-7 12c3 5 11 5 14 0"/><path class="flat" d="M-6 14h12"/></g><g class="tc-hands"><ellipse cx="-7" cy="50" rx="7" ry="11"/><ellipse cx="7" cy="50" rx="7" ry="11"/></g></g></g>`;
  const html = (mood = 'listen') => `<div class="tc" data-class data-mood="${mood}"><div class="tc-fit"><svg viewBox="0 0 ${WIDE} ${HIGH}" aria-hidden="true">${BACK.map((s, i) => student(s, i, 74)).join('')}<path class="desk far" d="M-900 128h2700v20H-900z"/>${FRONT.map((s, i) => student(s, i + BACK.length, 156)).join('')}<path class="desk" d="M-900 232h2700v60H-900z"/></svg>${SC.actor('ask', 'wave', { on: 'data-talk-do' })}${SC.actor('tell', 'show', { on: 'data-talk-do' })}</div></div>`;

  const FEEL = { listen: ['look', 'look'], nod: ['nod', 'nod'], wait: ['wonder', 'think'], lean: ['lean', 'lean'], time: ['wait', 'wait'], clap: ['clap', 'clap'] }; let nodded = 0;
  /* Called many times a second while somebody speaks; most of the time nothing changes. */
  function take(root, mood) {
    const box = root && root.querySelector('[data-class]'); if (!box) return; if (box.dataset.mood !== mood) { box.dataset.mood = mood; [...box.querySelectorAll('.sc-who')].forEach((who, i) => SC.play(who, FEEL[mood][i])); }
    const now = performance.now(); if (mood !== 'nod' || MO.reduced() || now - nodded < 700) return; nodded = now; const all = box.querySelectorAll('.tc-head'); const head = all[Math.floor(Math.random() * all.length)];
    head.animate([0, 7, 0, 5, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 900, easing: 'ease-in-out' });
  }
  window.PerflwTalkClass = { html, take };
})();
