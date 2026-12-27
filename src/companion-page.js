/* What the companion sees (ADR-033): which page is open, what the student has selected, and, only when a question is sent, the text of
   that page. Nothing here is kept or leaves the computer; the text goes with one question to the AI on this computer.

   PerflwCompanionPage.init(tools) once; here() is cheap and asked at every change of page; picked() the selected text; read(know) the
   page for one question. */
(function () {
  'use strict';
  const M = window.PerflwCompanionModel; const A = window.PerflwCompanionAnswers; let T = null; // from renderer.js: view, range, selected, isToday, dayName, viewTitle, learning, project, day
  const $ = (selector, root = document) => root.querySelector(selector);

  /* { kind, title, id, topic, play, playing }: kind is one of the lists in companion-model.js */
  function here() {
    const view = T.view();
    if (view === 'home') {
      if (T.range() !== 'day') { const when = $('.today-date'); return { kind: 'today', title: when ? when.textContent.trim() : 'Your plan' }; }
      return { kind: 'today', title: T.isToday() ? 'Today' : T.dayName() };
    }
    if (view === 'learning') return T.learning();
    if (view === 'whim') { const project = T.project(); return project ? { kind: 'project', id: project.id, title: project.name } : { kind: 'projects', title: 'Projects' }; }
    return { kind: view === 'settings' ? 'settings' : 'other', title: T.viewTitle() };
  }
  /* Text selected on the page, not in the companion itself. */
  function picked() {
    const s = window.getSelection(); if (!s || s.isCollapsed || !s.anchorNode) return '';
    const at = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement; if (!at || !at.closest('#stage')) return '';
    const text = String(s).replace(/\s+/g, ' ').trim(); return text.length < 3 ? '' : text.slice(0, 1800);
  }

  const SKIP = 'script,style,svg,canvas,select,.btn,.icon-btn,.link-btn,.toggle-track,.sr-only,[aria-hidden="true"],[role="tablist"],.mc,.pj-gutter';
  const INLINE = new Set(['SPAN', 'B', 'STRONG', 'I', 'EM', 'A', 'SMALL', 'MARK', 'CODE', 'U', 'S', 'SUB', 'SUP', 'BR', 'KBD', 'TIME', 'LABEL']);
  /* The page as lines, in reading order: a heading, a paragraph, a row. Buttons that only do something are left out, what is ticked says so. */
  function linesOf(root) {
    const lines = []; const low = window.innerHeight; let words = ''; let mark = '';
    const flush = el => { const text = words.replace(/\s+/g, ' ').trim(); if (text) { const box = el.getBoundingClientRect(); lines.push({ text: `${mark}${text}`, seen: box.bottom > 0 && box.top < low }); } words = ''; mark = ''; };
    (function walk(el) {
      for (const node of el.childNodes) {
        if (node.nodeType === 3) { words += node.data; continue; } if (node.nodeType !== 1 || node.matches(SKIP) || !node.checkVisibility()) continue;
        if (node.matches('input,textarea')) { if (node.type === 'checkbox') words += node.checked ? ' [done] ' : ' [open] '; else if (!['radio', 'password', 'file', 'range', 'color', 'hidden', 'search'].includes(node.type)) words += ` ${node.value} `; continue; }
        if (INLINE.has(node.tagName)) { walk(node); words += ' '; continue; }
        flush(el); if (/^H[1-4]$/.test(node.tagName)) mark = '# '; walk(node); flush(node);
      }
    })(root);
    flush(root); return lines;
  }
  /* What goes with one question. know: the student lets Rondo read the page. said: the question; when Perflw knows the answer itself, only
     that goes along and no AI is asked. */
  function read({ know = true, selected = '', said = '' } = {}) {
    const day = T.day(); const own = A.answer(said, { ...day.data(), page: here() }, { selected: Boolean(selected) }); if (own) return { title: here().title, text: '', day: '', answer: own }; if (!know && !selected) return { title: '', text: '', day: day.now };
    const at = here(); const whole = know && !(at.kind === 'today' && T.range() === 'day' && T.isToday()) ? M.pageText(linesOf($('#stage'))) : ''; // Today says the same as the day itself
    const text = [selected ? `The student has selected this text and means it:\n“${selected}”` : '', whole].filter(Boolean).join('\n\n');
    return { title: know ? at.title : '', text, day: know ? day.text : day.now };
  }
  window.PerflwCompanionPage = { init: tools => { T = tools; }, here, picked, read };
})();
