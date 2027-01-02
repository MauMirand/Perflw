/* Reads what is on the screen aloud (ADR-040), one sentence at a time, and marks the sentence it is at. The voice is one of this computer,
   so nothing leaves it.

   read(items) takes [{ el, before }]: the elements in their order, and what has to happen before one of them is read. Each sentence is
   its own utterance, because Windows voices do not all tell which word they are at. Marking uses a highlight over the text, so the page
   itself does not change and its buttons stay what they are. */
(function () {
  'use strict';
  const M = window.PerflwListenModel; const MARK = 'listen'; const START = 320; const DEAF = 8000; // ms: after a page has turned; without a sound so long, something is wrong
  const SKIP = 'i, em, small, svg, [aria-hidden="true"], .sr-only';
  let prefs = () => ({}); let job = null; let counter = 0;
  const engine = () => window.speechSynthesis;
  const mark = range => { if (!window.CSS || !CSS.highlights) return; if (range) CSS.highlights.set(MARK, new Highlight(range)); else CSS.highlights.delete(MARK); };

  /* The voices come a moment after they are asked for. */
  async function voices() {
    const E = engine(); if (!E) return []; for (let i = 0; i < 20; i += 1) { const all = E.getVoices(); if (all.length) return M.voicesOf(all); await new Promise(r => { setTimeout(r, 100); }); } return [];
  }
  const list = () => (engine() ? M.voicesOf(engine().getVoices()) : []);
  /* The text of an element as it is said, and where each letter stands on the screen. */
  function partsOf(el) {
    let text = ''; const places = []; const add = (s, node) => { for (let i = 0; i < s.length; i += 1) places.push(node ? [node, i] : null); text += s; };
    (function walk(node) {
      // The marks of code are not words: move(); is said as "move".
      if (node.nodeType === 3) { add(node.parentElement.closest('code') ? node.data.replace(/[(){}[\];…"`!]/g, ' ') : node.data, node); return; } if (node.nodeType !== 1 || (node !== el && node.matches(SKIP))) return;
      if (node.matches('.lr-gap:not(.full)')) { add(' blank ', null); return; } node.childNodes.forEach(walk);
      // A name over its meaning gets a pause after it, a name inside of a sentence does not.
      if (node.tagName === 'STRONG' && node !== el && !(node.nextSibling && node.nextSibling.nodeType === 3 && node.nextSibling.data.trim())) add(':', null);
    })(el);
    return M.sentencesIn(text).map(s => { const on = places.slice(s.from, s.to).filter(Boolean); return { text: s.text, el, first: on[0], last: on[on.length - 1] }; });
  }
  function rangeOf(s) { if (!s.first || !s.first[0].isConnected || !s.last[0].isConnected) return null; const r = document.createRange(); r.setStart(...s.first); r.setEnd(s.last[0], s.last[1] + 1); return r; }

  function utter(text, { end, fail }) {
    const E = engine(); const set = prefs(); const u = new SpeechSynthesisUtterance(text); const voice = M.voiceFor(E.getVoices(), set.voice); if (!voice) { fail(); return null; }
    u.voice = voice; u.lang = voice.lang; u.rate = M.speedOf(set.speed); const from = performance.now(); let began = false; u.onstart = () => { began = true; };
    // Without a sound card Windows says at once that it is done. That is no reading, and the lesson would run through.
    u.onend = () => (began || performance.now() - from > 60 ? end() : fail()); u.onerror = fail; E.speak(u); return u;
  }
  /* Everything that speaks or waits ends here. */
  function silence() { counter += 1; clearTimeout(job && job.timer); clearTimeout(job && job.deaf); mark(null); const E = engine(); if (E && (E.speaking || E.pending)) E.cancel(); }
  function next() {
    const J = job; if (!J) return; clearTimeout(J.deaf); mark(null);
    while (!J.now.length) { const item = J.items.shift(); if (!item) { job = null; J.done(); return; } if (!item.el.isConnected) continue; if (item.before) item.before(); J.now = partsOf(item.el); if (J.now.length && item.el.scrollIntoView) item.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    const s = J.now[0]; if (!s.el.isConnected) { J.now = []; next(); return; }
    counter += 1; const mine = counter; const fail = () => { if (mine !== counter) return; stop(); J.fail(); };
    mark(rangeOf(s)); J.said = s.text; J.deaf = setTimeout(fail, DEAF + s.text.length * 220);
    J.voice = utter(s.text, { end: () => { if (mine !== counter) return; J.now.shift(); next(); }, fail }); // kept in J: one that nobody holds may never say that it has ended
  }
  /* Reads the items and then calls done(). What was being read before ends. */
  function read(items, { done = () => {}, fail = () => {}, wait = START } = {}) { stop(); job = { items: [...items], now: [], done, fail, held: false }; job.timer = setTimeout(next, wait); }
  function stop() { if (!job) return; silence(); job = null; }
  /* A pause, and on with the same sentence from its start. */
  function hold() { if (!job || job.held) return; silence(); job.held = true; }
  function go() { if (!job || !job.held) return; job.held = false; job.timer = setTimeout(next, 120); }
  /* For a page without a player of its own: a button that reads a few elements and stops again. `find` gives the button, because a page
     may draw itself anew; `here` says whether the student is still on that page. */
  let button = null; const show = (find, on) => { const b = find(); if (b) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Stop reading' : 'Read the task aloud'); } };
  function quiet() { if (!button) return; const find = button; button = null; stop(); show(find, false); }
  async function aloud(find, els, { toast, here }) {
    if (button) { quiet(); return; } const all = await voices(); if (!here()) return; if (!all.length) { toast('Windows has no voice to read with. Add one in Windows Settings, Time & language, Speech.'); return; }
    button = find; show(find, true); const end = () => { if (button !== find) return; button = null; show(find, false); }; read(els().map(el => ({ el })), { wait: 60, done: end, fail: () => { end(); toast('The computer could not read this aloud. Is there a sound output?'); } });
  }
  /* One sentence without a place on the screen, to hear a voice. */
  function sample(text) { stop(); const E = engine(); if (!E) return; E.cancel(); sample.last = utter(text, { end: () => {}, fail: () => {} }); }

  window.addEventListener('pagehide', stop);
  window.PerflwListen = { init: options => { prefs = options.prefs; }, voices, list, read, aloud, quiet, stop, hold, go, sample, at: () => ({ reading: Boolean(job), held: Boolean(job && job.held), said: job ? job.said || '' : '' }) };
})();
