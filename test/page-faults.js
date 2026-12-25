'use strict';
/* Two faults that a test which presses with el.click() cannot feel. Both are expressions for Runtime.evaluate and return a list of what is wrong.

   DEAD: things one can press that lie in the part of the window that moves it. There the system takes the click and the page never gets it.
   Electron adds the drag areas and takes the no-drag areas out in the order of the document, whatever lies on top, so this does the same.
   BROKEN: words broken in the middle, because their column got too narrow. */
const DEAD = `(() => {
  const areas = []; const add = (region, l, t, r, b) => { if (region === 'drag' || region === 'no-drag') areas.push({ drag: region === 'drag', l, t, r, b }); };
  const walk = el => {
    const s = getComputedStyle(el); if (s.display === 'none') return; const box = el.getBoundingClientRect(); add(s.webkitAppRegion, box.left, box.top, box.right, box.bottom);
    const p = getComputedStyle(el, '::before'); if (p.content !== 'none' && p.position === 'absolute') add(p.webkitAppRegion, box.left + parseFloat(p.left), box.top + parseFloat(p.top), box.right - parseFloat(p.right), box.bottom - parseFloat(p.bottom));
    for (const c of el.children) walk(c);
  }; walk(document.body);
  const moves = (x, y) => areas.reduce((on, a) => (x >= a.l && x < a.r && y >= a.t && y < a.b ? a.drag : on), false);
  return [...document.querySelectorAll('button, a[href], input, select, textarea, summary, [role=button], [role=menuitem], [tabindex="0"]')].filter(el => {
    const b = el.getBoundingClientRect(); const x = b.left + b.width / 2; const y = b.top + b.height / 2; const top = b.width > 1 && b.height > 1 && document.elementFromPoint(x, y); return top && el.contains(top) && moves(x, y);
  }).map(el => (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40));
})()`;
const BROKEN = `(() => {
  const out = new Set(); const range = document.createRange(); const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = texts.nextNode(); n; n = texts.nextNode()) {
    const el = n.parentElement; if (!n.data.trim() || /^(SCRIPT|STYLE|OPTION|TEXTAREA)$/.test(el.tagName) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('.sr-only')) continue;
    for (const m of n.data.matchAll(/[\\p{L}\\p{N}'’]{3,22}/gu)) { range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length); if (new Set([...range.getClientRects()].filter(r => r.width).map(r => Math.round(r.top / 4))).size > 1) out.add(m[0]); }
  }
  return [...out];
})()`;
module.exports = { DEAD, BROKEN };
