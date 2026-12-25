'use strict';
/* Formatted text of a project page: bold, italic, strikethrough, code, highlight and links inside a line of text.
   The text of a block stays plain; its formatting is a list of ranges beside it, [from, to, kind] or [from, to, 'a', address], in
   characters of the text. So a search, an older version or a copy of the text never meets formatting characters.
   The first half is pure logic (tests load it with require). The second half is <pj-line>, the editable line, which answers to
   value, selectionStart, selectionEnd and setSelectionRange like a text field does. */
(function (root, factory) {
  const rich = factory();
  if (typeof module === 'object' && module.exports) module.exports = rich;
  else { root.PerflwRichText = rich; if (typeof customElements !== 'undefined') rich.defineLine(); }
})(globalThis, function () {
  const TAGS = Object.freeze({ b: 'b', i: 'i', s: 's', c: 'code', h: 'mark', a: 'a' });
  const KINDS = Object.keys(TAGS);
  const ORDER = { a: 0, h: 1, b: 2, i: 3, s: 4, c: 5 }; // the outer tag first
  const MAX_MARKS = 2000;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Links lead to the web, or to a project or subject in Perflw. */
  const HREF = /^(https?:\/\/[^\s<>"]{1,2000}|perflw:(project|subject)\/[A-Za-z0-9_-]{1,64})$/i;
  const isHref = value => typeof value === 'string' && HREF.test(value);
  /* What a person types as an address: "example.com/page" becomes https://example.com/page. */
  function toHref(value) {
    const text = String(value || '').trim(); if (isHref(text)) return text;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]\S*)?$/i.test(text) ? `https://${text}` : null;
  }

  // ───────── ranges. Every function returns a clean list: sorted, inside the text, equal neighbors joined.
  function clean(marks, length = Infinity) {
    const out = [];
    for (const kind of KINDS) {
      const list = (Array.isArray(marks) ? marks : []).filter(m => Array.isArray(m) && m[2] === kind && Number.isInteger(m[0]) && Number.isInteger(m[1]) && (kind !== 'a' || isHref(m[3])))
        .map(m => [Math.max(0, m[0]), Math.min(length, m[1]), kind, ...(kind === 'a' ? [m[3]] : [])]).filter(m => m[1] > m[0]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      let last = null;
      for (const m of list) {
        if (last && m[0] <= last[1] && m[3] === last[3]) { last[1] = Math.max(last[1], m[1]); continue; }
        if (last && m[0] < last[1]) m[0] = last[1]; // two links never overlap: the first one keeps its text
        if (m[1] > m[0]) { out.push(m); last = m; }
      }
    }
    return out.sort((x, y) => x[0] - y[0] || ORDER[x[2]] - ORDER[y[2]]).slice(0, MAX_MARKS);
  }
  const slice = (marks, from, to) => clean((marks || []).map(m => [Math.max(m[0], from) - from, Math.min(m[1], to) - from, ...m.slice(2)]), to - from);
  const shift = (marks, by) => (marks || []).map(m => [m[0] + by, m[1] + by, ...m.slice(2)]);
  const part = (rich, from, to = rich.text.length) => ({ text: rich.text.slice(from, to), marks: slice(rich.marks, from, to) });
  function join(...parts) {
    let text = ''; let marks = [];
    for (const p of parts) { marks = marks.concat(shift(p.marks, text.length)); text += p.text; }
    return { text, marks: clean(marks, text.length) };
  }
  /* Replaces the text from `from` to `to`. Plain text that is put in the middle of a range belongs to that range. */
  function splice(rich, from, to, insert = '', plain = false) {
    const piece = typeof insert === 'string' ? { text: insert, marks: plain ? [] : (rich.marks || []).filter(m => m[0] < from && m[1] > to).map(m => [0, insert.length, ...m.slice(2)]) } : insert;
    return join(part(rich, 0, from), piece, part(rich, to));
  }
  const has = (marks, from, to, kind) => to > from && (marks || []).some(m => m[2] === kind && m[0] <= from && m[1] >= to);
  const hrefAt = (marks, from, to = from) => { const m = (marks || []).find(x => x[2] === 'a' && x[0] <= from && x[1] >= to); return m ? m[3] : null; };
  function clear(marks, from, to, kind = null) {
    const out = [];
    for (const m of marks || []) {
      if ((kind && m[2] !== kind) || m[1] <= from || m[0] >= to) { out.push(m); continue; }
      if (m[0] < from) out.push([m[0], from, ...m.slice(2)]);
      if (m[1] > to) out.push([to, m[1], ...m.slice(2)]);
    }
    return clean(out);
  }
  const add = (marks, from, to, kind, href) => clean([...clear(marks, from, to, kind), kind === 'a' ? [from, to, kind, href] : [from, to, kind]]);
  const toggle = (marks, from, to, kind) => (has(marks, from, to, kind) ? clear(marks, from, to, kind) : add(marks, from, to, kind));

  // ───────── text with ranges → pieces with the same look → HTML
  function pieces(text, marks) {
    const cuts = [...new Set([0, text.length, ...(marks || []).flatMap(m => [m[0], m[1]])])].filter(n => n >= 0 && n <= text.length).sort((a, b) => a - b); const out = [];
    for (let i = 0; i < cuts.length - 1; i++) out.push({ text: text.slice(cuts[i], cuts[i + 1]), marks: (marks || []).filter(m => m[0] <= cuts[i] && m[1] >= cuts[i + 1]).sort((x, y) => ORDER[x[2]] - ORDER[y[2]]) });
    return out;
  }
  function html(text, marks) {
    return pieces(text, marks).map(p => p.marks.reduceRight((inner, m) => (m[2] === 'a' ? `<a href="${esc(m[3])}"${/^perflw:/.test(m[3]) ? ' class="pj-ref"' : ''} draggable="false">${inner}</a>` : `<${TAGS[m[2]]}>${inner}</${TAGS[m[2]]}>`), esc(p.text))).join('');
  }
  /* The inside of an editable line. A line break at the very end needs something after it to be seen. */
  const inner = (text, marks) => (text ? html(text, marks) + (text.endsWith('\n') ? '<br data-end>' : '') : '');

  // ───────── Markdown, for typing, pasting and copying
  const INLINE = [
    { kind: 'c', re: /`([^`\n]+)`/ }, { kind: 'b', re: /\*\*(?!\s)([^\n]+?)(?<!\s)\*\*(?!\*)/ }, { kind: 'b', re: /(?<!\w)__(?!\s)([^\n]+?)(?<!\s)__(?!\w)/ }, { kind: 's', re: /~~(?!\s)([^\n]+?)(?<!\s)~~/ },
    { kind: 'h', re: /==(?!\s)([^\n=]+?)(?<!\s)==/ }, { kind: 'i', re: /(?<![\w*])\*(?![\s*])([^\n*]+?)(?<![\s*])\*(?![\w*])/ }, { kind: 'i', re: /(?<![\w_])_(?![\s_])([^\n_]+?)(?<![\s_])_(?![\w_])/ }
  ];
  const LINK = /!?\[([^\]\n]*)\]\(<?([^\s)<>]+)>?(?:\s+"[^"]*")?\)/;
  const ADDRESS = /https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?]/i;
  function fromMarkdown(source) {
    const text = String(source || '').replace(/\\([\\`*_~=[\]()#>+\-.!])/g, (_, c) => String.fromCharCode(0xE000 + c.charCodeAt(0))); // an escaped character is only itself
    const walk = s => {
      const found = [LINK, ADDRESS, ...INLINE.map(x => x.re)].map((re, i) => ({ i, m: re.exec(s) })).filter(x => x.m && x.m[0]).sort((a, b) => a.m.index - b.m.index || a.i - b.i)[0];
      if (!found) return { text: s, marks: [] };
      const { i, m } = found; const before = { text: s.slice(0, m.index), marks: [] }; const after = walk(s.slice(m.index + m[0].length)); let inner;
      if (i === 0) { inner = walk(m[1] || m[2]); const href = toHref(m[2]); inner.marks = inner.marks.filter(x => x[2] !== 'a'); if (href) inner.marks = add(inner.marks, 0, inner.text.length, 'a', href); }
      else if (i === 1) inner = { text: m[0], marks: isHref(m[0]) ? [[0, m[0].length, 'a', m[0]]] : [] };
      else { const { kind } = INLINE[i - 2]; inner = kind === 'c' ? { text: m[1], marks: [] } : walk(m[1]); inner.marks = add(inner.marks, 0, inner.text.length, kind); }
      return join(before, inner, after);
    };
    const out = walk(text); return { text: out.text.replace(/[\uE000-\uE07F]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xE000)), marks: out.marks };
  }
  const SIGN = { b: '**', i: '*', s: '~~', h: '==', c: '`' };
  /* Signs stand next to words, never next to a space, and close in the order they were opened: **bold *and italic* text**. */
  function toMarkdown(text, marks) {
    const plain = s => (fromMarkdown(s).text === s ? s : s.replace(/([\\`*_~=[\]])/g, '\\$1')); // a sign that was typed as itself stays itself
    const code = (marks || []).filter(m => m[2] === 'c'); let list = marks || [];
    for (const c of code) list = list.flatMap(m => (m[2] === 'c' || m[1] <= c[0] || m[0] >= c[1] || (m[0] <= c[0] && m[1] >= c[1]) ? [m] : [[m[0], c[0], ...m.slice(2)], [c[1], m[1], ...m.slice(2)]].filter(x => x[1] > x[0])));
    list = list.map(m => { const s = text.slice(m[0], m[1]); return [m[0] + /^\s*/.exec(s)[0].length, m[0] + s.trimEnd().length, ...m.slice(2)]; })
      .filter(m => m[1] > m[0] && !(m[2] === 'a' && text.slice(m[0], m[1]) === m[3])).sort((x, y) => x[0] - y[0] || (x[2] === 'c') - (y[2] === 'c') || y[1] - x[1] || ORDER[x[2]] - ORDER[y[2]]);
    const open = []; let out = ''; const close = m => (m[2] === 'a' ? `](${m[3]})` : SIGN[m[2]]); const start = m => (m[2] === 'a' ? '[' : SIGN[m[2]]);
    const cuts = [...new Set([0, text.length, ...list.flatMap(m => [m[0], m[1]])])].sort((a, b) => a - b);
    cuts.forEach((at, i) => {
      const again = []; while (open.some(m => m[1] === at)) { const m = open.pop(); out += close(m); if (m[1] > at) again.unshift(m); }
      for (const m of [...again, ...list.filter(x => x[0] === at)]) { out += start(m); open.push(m); }
      const piece = text.slice(at, cuts[i + 1] ?? text.length); out += open.some(m => m[2] === 'c') ? piece : plain(piece);
    });
    return out;
  }
  /* Typing the closing sign formats the words before it: **bold**, *italic*, `code`, ~~struck~~, ==highlighted==, [text](address).
     A space after an address makes it a link. Returns the new text, ranges and caret, or null. */
  function autoformat(rich, caret) {
    const start = rich.text.lastIndexOf('\n', caret - 1) + 1; const before = rich.text.slice(start, caret); const last = before.slice(-1);
    if (last === ' ') {
      const m = /(?:^|\s)(https?:\/\/\S+[^\s.,;:!?)]) $/i.exec(before); if (!m || !isHref(m[1])) return null;
      const to = caret - 1; const from = to - m[1].length; return hrefAt(rich.marks, from, to) ? null : { ...rich, marks: add(rich.marks, from, to, 'a', m[1]), caret };
    }
    if (!'*_`~=)'.includes(last)) return null;
    for (const { kind, re } of [{ kind: 'a', re: LINK }, ...INLINE]) {
      const m = new RegExp(`(?:${re.source})$`, re.flags).exec(before); if (!m || m[0].length < 3 || (kind === 'a' && (m[0][0] === '!' || !m[1] || !toHref(m[2])))) continue;
      const from = start + m.index; const open = kind === 'a' ? 1 : m[0].indexOf(m[1]); const inner = part(rich, from + open, from + open + m[1].length);
      if (has(rich.marks, from, caret, 'c')) return null; // inside code every character is itself
      inner.marks = add(kind === 'c' ? [] : inner.marks, 0, inner.text.length, kind, kind === 'a' ? toHref(m[2]) : undefined);
      return { ...splice(rich, from, caret, inner), caret: from + inner.text.length, closed: true };
    }
    return null;
  }

  // ───────── the editable line
  function defineLine() {
    const KIND_OF = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', S: 's', DEL: 's', CODE: 'c', MARK: 'h', A: 'a' };
    class Line extends HTMLElement {
      connectedCallback() {
        if (this.ready) return; this.ready = true; this.pending = null;
        this.addEventListener('beforeinput', event => this.before(event));
        this.addEventListener('input', () => { if (this.firstChild && !this.textContent && !this.value) { this.replaceChildren(); this.setSelectionRange(0); } }); // the browser can leave an empty tag behind, and then no hint shows
        this.addEventListener('blur', () => { this.pending = null; });
        this.addEventListener('pointerdown', () => { this.pending = null; });
        this.addEventListener('keydown', event => { if (/^(Arrow|Home|End|Page)/.test(event.key)) this.pending = null; });
      }
      load({ text, marks = [] }) { this.innerHTML = inner(text, clean(marks, text.length)); }
      read() {
        let text = ''; const marks = [];
        const walk = (node, open) => {
          for (const child of node.childNodes) {
            if (child.nodeType === 3) { const from = text.length; text += child.data.replace(/\u00a0/g, ' '); for (const m of open) marks.push([from, text.length, ...m]); }
            else if (child.nodeName === 'BR') { if (!('end' in child.dataset) && child.nextSibling) text += '\n'; }
            else { const kind = KIND_OF[child.nodeName]; walk(child, kind ? [...open, kind === 'a' ? ['a', child.getAttribute('href')] : [kind]] : open); }
          }
        };
        walk(this, []); return { text, marks: clean(marks, text.length) };
      }
      get value() { return this.read().text; }
      set value(text) { this.load({ text: String(text ?? '') }); if (document.activeElement === this) this.setSelectionRange(this.value.length); }
      get marks() { return this.read().marks; }
      select() { this.focus(); this.setSelectionRange(0, this.value.length); }
      get range() {
        const s = getSelection(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); if (!this.contains(r.startContainer) || !this.contains(r.endContainer)) return null;
        const count = (node, offset) => { const p = document.createRange(); p.selectNodeContents(this); p.setEnd(node, offset); return p.toString().length; };
        return { from: count(r.startContainer, r.startOffset), to: count(r.endContainer, r.endOffset) };
      }
      // Without a caret of its own a line counts as read to the end, like a text field after its value was set.
      get selectionStart() { const r = this.range; return r ? r.from : this.value.length; }
      get selectionEnd() { const r = this.range; return r ? r.to : this.value.length; }
      setSelectionRange(from, to = from) {
        const find = n => {
          const walker = document.createTreeWalker(this, NodeFilter.SHOW_TEXT); let left = n; let last = null;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) { if (left <= node.length) return [node, left]; left -= node.length; last = node; }
          return last ? [last, last.length] : [this, 0];
        };
        const r = document.createRange(); r.setStart(...find(from)); r.setEnd(...find(to)); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      }
      /* A change made by the app and not by a key: the text is replaced and the page hears of it like of typing. */
      apply(rich, from, to = from, type = 'insertText') { this.load(rich); this.setSelectionRange(from, to); this.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: type })); }
      /* Bold and the others for the chosen words, or for the next words when nothing is chosen. */
      format(kind, href = null) {
        const { from, to } = this.range || { from: 0, to: 0 }; const rich = this.read();
        if (from === to) { const now = this.pending || rich.marks.filter(m => m[0] < from && m[1] >= from && m[2] !== 'a').map(m => m[2]); this.pending = now.includes(kind) ? now.filter(k => k !== kind) : [...now, kind]; return; }
        const marks = kind === 'a' ? (href ? add(rich.marks, from, to, 'a', href) : clear(rich.marks, from, to, 'a')) : toggle(rich.marks, from, to, kind);
        this.apply({ text: rich.text, marks }, from, to, 'formatBold'); // stands for every format: the browser empties a type it does not know
      }
      before(event) {
        if (event.isComposing) return; const type = event.inputType;
        if (type === 'historyUndo' || type === 'historyRedo') { event.preventDefault(); return; } // the page has its own history
        if (type.startsWith('format')) { event.preventDefault(); const kind = { formatBold: 'b', formatItalic: 'i', formatStrikeThrough: 's' }[type]; if (kind) this.format(kind); return; }
        const breaks = type === 'insertParagraph' || type === 'insertLineBreak'; if (type !== 'insertText' && !breaks) return;
        const range = this.range; if (!range) return; const { from, to } = range; const text = breaks ? '\n' : event.data; if (text == null) return;
        const rich = this.read();
        // A link and code end where they end: words typed after them are plain. The browser would carry them on.
        const edge = from === to && rich.marks.some(m => (m[2] === 'a' || m[2] === 'c') && m[1] === from);
        if (!breaks && !this.pending && !edge) return;
        event.preventDefault();
        const kinds = this.pending || (edge ? rich.marks.filter(m => m[0] < from && m[1] >= from && !'ac'.includes(m[2])).map(m => m[2]) : null); this.pending = null;
        const next = splice(rich, from, to, kinds ? { text, marks: kinds.map(k => [0, text.length, k]) } : text);
        this.apply(next, from + text.length, undefined, type);
      }
    }
    if (!customElements.get('pj-line')) customElements.define('pj-line', Line);
  }

  return Object.freeze({ KINDS, isHref, toHref, clean, slice, part, join, splice, has, hrefAt, clear, add, toggle, pieces, html, inner, fromMarkdown, toMarkdown, autoformat, defineLine });
});
