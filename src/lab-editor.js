/* The editor of the coding lab (ADR-034): a plain text field over the same text in colors, with line numbers. No library.

   PerflwLabEditor.create(host, { code, change }) draws it into `host` (`fixed`: only to read) and gives { value, set, put, mark, focus, key, first }.
     put(snippet)      writes a piece of code at the cursor; `|` in it is where the cursor goes
     mark(line, kind)  lights a line: 'bad' (a mistake), 'now' (it runs) or 'from' (it printed this); 0 takes the light away
     key(event)        true when the editor took the key: brackets in pairs, lines moved in, Tab
   Everything it writes goes through the browser's own editing, so Ctrl+Z takes it back. */
(function () {
  'use strict';
  const esc = value => String(value).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const PAIR = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
  const insert = text => document.execCommand('insertText', false, text);
  const remove = () => document.execCommand('delete');

  function create(host, { code, change, max, fixed = false, language = 'js' }) {
    host.innerHTML = `<div class="lab-edit"><div class="lab-lines" aria-hidden="true" data-lines></div><div class="lab-code"><span class="lab-light" data-light hidden></span><pre aria-hidden="true" data-paint></pre><textarea data-lab-input spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" maxlength="${max}"${fixed ? ' readonly aria-label="The code"' : ' aria-label="Your code. Escape leaves the editor"'}>${esc(`\n${code}`)}</textarea></div></div>`;
    const $ = s => host.querySelector(s); const input = $('textarea'); const lines = $('[data-lines]'); const colors = $('[data-paint]'); const light = $('[data-light]'); let lit = { line: 0, kind: '' }; let shown = 0;
    const HIGH = 26; const TOP = 14; // the height of a line and the space above the first one, as in lab.css
    function follow() { const { scrollLeft: x, scrollTop: y } = input; colors.style.transform = `translate(${-x}px, ${-y}px)`; lines.style.transform = `translateY(${-y}px)`; light.style.transform = `translateY(${(lit.line - 1) * HIGH - y}px)`; }
    function paint() {
      colors.innerHTML = `${window.PerflwRender.highlight(input.value, language)}\n`; const n = input.value.split('\n').length;
      if (n !== shown) { lines.innerHTML = Array.from({ length: n }, (_, i) => `<i>${i + 1}</i>`).join(''); shown = n; } mark(lit.line <= n ? lit.line : 0, lit.kind);
    }
    function mark(line, kind = '') {
      const old = lines.querySelector('[class]'); if (old) old.removeAttribute('class'); lit = { line: line > 0 && line <= shown ? line : 0, kind }; light.hidden = !lit.line; light.className = `lab-light ${kind}`; if (lit.line) lines.children[line - 1].className = kind;
      if (lit.line) { const y = (line - 1) * HIGH + TOP; if (y < input.scrollTop || y > input.scrollTop + input.clientHeight - HIGH * 2) input.scrollTop = Math.max(0, y - input.clientHeight / 2); } follow();
    }
    const lineOf = at => { const { value } = input; const from = value.lastIndexOf('\n', at - 1) + 1; const to = value.indexOf('\n', at); return { from, to: to < 0 ? value.length : to, text: value.slice(from, to < 0 ? value.length : to) }; };
    const pad = text => /^ */.exec(text)[0];

    /* A whole statement gets a line of its own; a name or a call goes right where the cursor is. */
    function put(snippet) {
      input.focus(); const whole = (language === 'html' ? />$/ : /[;}]$/).test(snippet); let at = input.selectionStart; const line = lineOf(at); let lead = '';
      if (whole && input.selectionStart === input.selectionEnd && line.text.trim()) { input.setSelectionRange(line.to, line.to); lead = `\n${pad(line.text)}${/[{([]\s*$/.test(line.text) ? '  ' : ''}`; at = line.to; }
      const space = lead ? lead.slice(1) : line.text.slice(0, at - line.from).trim() ? pad(line.text) : line.text.slice(0, at - line.from); const text = lead + snippet.replace(/\n/g, `\n${space}`); const spot = text.indexOf('|');
      insert(text.replace('|', '')); if (spot >= 0) input.setSelectionRange(at + spot, at + spot);
    }
    function key(event) {
      if (fixed) return false;
      const { selectionStart: a, selectionEnd: b, value } = input; const before = value.slice(value.lastIndexOf('\n', a - 1) + 1, a); const next = value[b] || ''; const prev = value[a - 1] || '';
      if (event.key === 'Tab') {
        const many = value.slice(a, b).includes('\n'); if (!event.shiftKey && !many) { insert('  '); return true; }
        const from = lineOf(a).from; const to = lineOf(b).to; const old = value.slice(from, to); const now = old.replace(/^/gm, event.shiftKey ? '' : '  ').replace(event.shiftKey ? /^ {1,2}/gm : /$^/g, ''); if (now === old) return true;
        input.setSelectionRange(from, to); insert(now); if (many) input.setSelectionRange(from, from + now.length); else { const at = Math.max(from, a - (old.length - now.length)); input.setSelectionRange(at, at); } return true;
      }
      if (event.key === 'Enter') {
        const opens = /[{([]\s*$/.test(before); const own = pad(before); insert(`\n${own}${opens ? '  ' : ''}`);
        if (opens && /[})\]]/.test(next)) { insert(`\n${own}`); const at = a + 1 + own.length + 2; input.setSelectionRange(at, at); } return true;
      }
      if (event.key === '}' && a === b && /^ {2,}$/.test(before)) { input.setSelectionRange(a - 2, a); insert('}'); return true; }
      if (a === b && next === event.key && /[)\]}"'`]/.test(event.key)) { input.setSelectionRange(a + 1, a + 1); return true; }
      if (PAIR[event.key] && (a !== b || (!/[\w"'`]/.test(next) && !(/["'`]/.test(event.key) && /[\w"'`]/.test(prev))))) { insert(`${event.key}${value.slice(a, b)}${PAIR[event.key]}`); input.setSelectionRange(a + 1, b + 1); return true; }
      if (event.key === 'Backspace' && a === b && PAIR[prev] && PAIR[prev] === next) { input.setSelectionRange(a - 1, a + 1); remove(); return true; }
      return false;
    }
    input.addEventListener('input', event => { event.stopPropagation(); lit = { line: 0, kind: '' }; paint(); change(input.value); });
    input.addEventListener('scroll', follow); paint();
    return {
      value: () => input.value, put, mark, key, owns: el => el === input, focus: () => input.focus({ preventScroll: true }),
      set: text => { input.value = text; lit = { line: 0, kind: '' }; paint(); },
      /* The cursor goes to the first empty line that waits for code, or to the end. */
      first: () => { const gap = /\n {2,}(?=\n)/.exec(input.value); const at = gap ? gap.index + gap[0].length : input.value.length; input.focus({ preventScroll: true }); input.setSelectionRange(at, at); },
    };
  }
  window.PerflwLabEditor = Object.freeze({ create });
})();
