'use strict';
/* Project pages and the outside world: text with Markdown, or a copied piece of a web page, Word or Google Docs, becomes blocks;
   blocks become Markdown or HTML when they are copied out. Pure rules; htmlToBlocks reads a parsed document and never shows it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./project-model'), require('./rich-text'));
  else root.PerflwProjectMarkdown = factory(root.PerflwProjectModel, root.PerflwRichText);
})(globalThis, function (M, RT) {
  const ROWS = 100; // a longer table is cut into tables of this many rows, so a page stays quick
  const EMPTY = { text: '', marks: [] };
  const rich = (type, value, data) => M.withRich(M.createBlock(type, '', data), value);
  const list = (type, items) => M.withItems(M.createBlock(type), items);
  function trim(value) {
    const from = value.text.length - value.text.trimStart().length; const to = value.text.trimEnd().length;
    return to <= from ? EMPTY : RT.part(value, from, to);
  }
  const lines = value => { const out = []; let at = 0; for (const text of value.text.split('\n')) { out.push(RT.part(value, at, at + text.length)); at += text.length + 1; } return out; };
  function tables(rows) {
    const width = Math.max(1, ...rows.map(r => r.length)); const even = rows.map(r => [...r, ...Array(width - r.length).fill('')].map(c => String(c).slice(0, 2000))); const out = [];
    for (let i = 0; i < even.length; i += ROWS) out.push(M.createBlock('table', '', { rows: even.slice(i, i + ROWS) }));
    return out;
  }

  // ───────── Markdown → blocks
  const ITEM = /^(\s*)([-*+•◦▪]|\d{1,3}[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => RT.fromMarkdown(c.trim().replace(/\\\|/g, '|')).text);
  const isRule = line => /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line);
  function fromMarkdown(source) {
    const all = String(source || '').replace(/\r\n?/g, '\n').split('\n'); const out = []; let i = 0;
    while (i < all.length) {
      const line = all[i]; let m;
      if (!line.trim()) { i++; continue; }
      if ((m = /^\s*(```|~~~)/.exec(line))) {
        const body = []; for (i++; i < all.length && !all[i].trim().startsWith(m[1]); i++) body.push(all[i]);
        i++; out.push(M.createBlock('code', body.join('\n'))); continue;
      }
      if (isRule(line)) { out.push(M.createBlock('divider')); i++; continue; }
      if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(line))) { out.push(rich(`h${Math.min(3, m[1].length)}`, RT.fromMarkdown(m[2]))); i++; continue; }
      if (line.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(all[i + 1] || '') && all[i + 1].includes('-')) {
        const rows = [cells(line)]; for (i += 2; i < all.length && all[i].includes('|') && all[i].trim(); i++) rows.push(cells(all[i]));
        out.push(...tables(rows)); continue;
      }
      if (/^\s{0,3}>/.test(line)) {
        const body = []; for (; i < all.length && /^\s{0,3}>/.test(all[i]); i++) body.push(all[i].replace(/^\s{0,3}>\s?/, '').trimEnd());
        const icon = M.CALLOUT_ICONS.find(e => body[0].startsWith(e)); if (icon) body[0] = body[0].slice(icon.length).trimStart();
        out.push(rich(icon ? 'callout' : 'quote', RT.fromMarkdown(body.join('\n')), icon ? { icon } : undefined)); continue;
      }
      if (ITEM.test(line)) {
        const items = []; const indents = []; let type = null;
        for (; i < all.length; i++) {
          const x = ITEM.exec(all[i]);
          if (!x || isRule(all[i])) { if (all[i].trim() && /^\s{2,}/.test(all[i]) && items.length) { const last = items[items.length - 1]; Object.assign(last, RT.join(last, { text: ' ', marks: [] }, RT.fromMarkdown(all[i].trim()))); continue; } break; }
          const depth = x[1].replace(/\t/g, '    ').length; while (indents.length && indents[indents.length - 1] >= depth) indents.pop();
          const kind = x[3] !== undefined ? 'todo' : /^\d/.test(x[2]) ? 'numbered' : 'bullet';
          if (!indents.length && type && kind !== type) break; // another kind of list starts its own group
          type = type || kind; items.push({ ...RT.fromMarkdown(x[4].trimEnd()), checked: /x/i.test(x[3] || ''), level: indents.length }); indents.push(depth);
        }
        out.push(list(type, items)); continue;
      }
      const body = [];
      for (; i < all.length && all[i].trim() && !(body.length && (ITEM.test(all[i]) || isRule(all[i]) || /^\s{0,3}(#{1,6}\s|>|```)/.test(all[i]))); i++) body.push(all[i].trimEnd());
      out.push(rich('paragraph', RT.fromMarkdown(body.join('\n'))));
    }
    return out;
  }

  // ───────── blocks → Markdown and HTML
  const linkedLines = (block, page) => {
    if (block.type === 'tasks') return (page.tasks || []).map(t => ({ text: t.title + (t.due_at ? ` (due ${M.localDay(t.due_at)})` : ''), checked: !!t.completed_at }));
    if (block.type === 'milestones') return (page.milestones || []).map(m => ({ text: `${m.title} (${M.localDay(m.due_at)})`, checked: !!m.completed_at }));
    if (block.type === 'schedule') return (page.events || []).map(e => ({ text: `${e.title} (${M.localDay(e.starts_at)}, ${M.localTime(e.starts_at)})` }));
    return [];
  };
  function toMarkdown(blocks, page = {}) {
    const numbers = M.numbering(blocks);
    return blocks.map(block => {
      const value = M.richOf(block); const text = RT.toMarkdown(value.text, value.marks); const data = block.data || {};
      const wide = prefix => lines(value).map(l => prefix + RT.toMarkdown(l.text, l.marks)).join('\n');
      switch (block.type) {
        case 'h1': case 'h2': case 'h3': return `${'#'.repeat(Number(block.type[1]))} ${text.replace(/\n/g, ' ')}`;
        case 'bullet': case 'numbered': case 'todo': {
          const items = M.itemsOf(block); const labels = M.itemLabels(items.map(x => x.level), numbers[block.id]);
          return items.map((x, i) => `${'    '.repeat(x.level)}${block.type === 'bullet' ? '-' : block.type === 'todo' ? `- [${x.checked ? 'x' : ' '}]` : x.level ? '1.' : labels[i]} ${RT.toMarkdown(x.text, x.marks)}`).join('\n');
        }
        case 'quote': return wide('> ');
        case 'callout': return wide('> ').replace('> ', `> ${data.icon || M.CALLOUT_ICONS[0]} `);
        case 'toggle': return `**${value.text}**${data.body ? `\n\n${data.body}` : ''}`;
        case 'divider': return '---';
        case 'code': return `\`\`\`\n${block.text}\n\`\`\``;
        case 'bookmark': return data.url ? `[${block.text || data.url}](${data.url})` : text;
        case 'table': { const rows = (data.rows || []).map(r => `| ${r.map(c => String(c).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`); return [rows[0], `|${' --- |'.repeat((data.rows || [[]])[0].length)}`, ...rows.slice(1)].join('\n'); }
        case 'tasks': case 'milestones': case 'schedule': return linkedLines(block, page).map(x => `- ${x.checked === undefined ? '' : `[${x.checked ? 'x' : ' '}] `}${x.text}`).join('\n');
        case 'image': return text;
        default: return lines(value).map(l => RT.toMarkdown(l.text, l.marks)).join('  \n');
      }
    }).filter(Boolean).join('\n\n');
  }
  const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function toHtml(blocks, page = {}) {
    const nested = (items, tag, from = 0, level = 0) => {
      let html = `<${tag}>`; let i = from;
      while (i < items.length && items[i].level >= level) {
        const x = items[i]; html += `<li>${x.box === undefined ? '' : x.box ? '☑ ' : '☐ '}${RT.html(x.text, x.marks)}`; i++;
        if (i < items.length && items[i].level > level) { const inner = nested(items, tag, i, level + 1); html += inner.html; i = inner.next; }
        html += '</li>';
      }
      return { html: `${html}</${tag}>`, next: i };
    };
    return blocks.map(block => {
      const value = M.richOf(block); const inner = RT.html(value.text, value.marks).replace(/\n/g, '<br>'); const data = block.data || {};
      switch (block.type) {
        case 'h1': case 'h2': case 'h3': return `<${block.type}>${inner}</${block.type}>`;
        case 'bullet': case 'numbered': case 'todo': return nested(M.itemsOf(block).map(x => (block.type === 'todo' ? { ...x, box: x.checked } : x)), block.type === 'numbered' ? 'ol' : 'ul').html;
        case 'quote': return `<blockquote>${inner}</blockquote>`;
        case 'callout': return `<p>${esc(data.icon)} ${inner}</p>`;
        case 'toggle': return `<p><b>${inner}</b></p>${data.body ? `<p>${esc(data.body).replace(/\n/g, '<br>')}</p>` : ''}`;
        case 'divider': return '<hr>';
        case 'code': return `<pre><code>${esc(block.text)}</code></pre>`;
        case 'bookmark': return RT.isHref(data.url) ? `<p><a href="${esc(data.url)}">${esc(block.text || data.url)}</a></p>` : `<p>${inner}</p>`;
        case 'table': return `<table>${(data.rows || []).map((r, i) => `<tr>${r.map(c => `<${i ? 'td' : 'th'}>${esc(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`;
        case 'tasks': case 'milestones': case 'schedule': return `<ul>${linkedLines(block, page).map(x => `<li>${x.checked === undefined ? '' : x.checked ? '☑ ' : '☐ '}${esc(x.text)}</li>`).join('')}</ul>`;
        default: return inner ? `<p>${inner}</p>` : '';
      }
    }).join('');
  }

  // ───────── a copied piece of a document → blocks
  const MARK = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', S: 's', DEL: 's', STRIKE: 's', CODE: 'c', KBD: 'c', TT: 'c', MARK: 'h' };
  const SKIP = new Set(['STYLE', 'SCRIPT', 'META', 'LINK', 'TITLE', 'HEAD', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'svg', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'IFRAME', 'OBJECT']);
  const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'ADDRESS', 'DL', 'DT', 'DD', 'DETAILS', 'SUMMARY', 'FORM', 'BODY', 'TBODY', 'CENTER']);
  /* Styles are only read, never applied. ready() renames them before the text is parsed, because the page's CSP reports each one. */
  const styleOf = el => el.getAttribute('data-style') || el.getAttribute('style') || '';
  const ready = html => String(html).replace(/<style\b[\s\S]*?<\/style\s*>/gi, '').replace(/<[a-z][^>]*>/gi, tag => tag.replace(/(\s)style(\s*=)/gi, '$1data-style$2'));
  /* The look of a piece of text: tags and the inline styles that Word and Google Docs write. */
  function kindsOf(el, open) {
    let next = open; const with_ = (kind, href) => { if (!next.some(k => k[0] === kind)) next = [...next, href ? [kind, href] : [kind]]; }; const without = kind => { next = next.filter(k => k[0] !== kind); };
    const style = styleOf(el); const read = name => { const m = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i').exec(style); return m ? m[1].trim().toLowerCase() : ''; };
    if (MARK[el.tagName]) with_(MARK[el.tagName]);
    if (el.tagName === 'A') { const href = RT.toHref(el.getAttribute('href')); if (href) with_('a', href); }
    const weight = read('font-weight'); if (/^(bold|bolder|[6-9]00)$/.test(weight)) with_('b'); else if (weight) without('b');
    const slant = read('font-style'); if (/^(italic|oblique)/.test(slant)) with_('i'); else if (slant) without('i');
    if (/line-through/.test(read('text-decoration') || read('text-decoration-line'))) with_('s');
    return next;
  }
  function fromHtml(root) {
    const out = []; let now = EMPTY; let group = null;
    const add = (text, kinds) => { if (text) now = RT.join(now, { text, marks: kinds.map(([kind, href]) => [0, text.length, kind, ...(href ? [href] : [])]) }); };
    const put = block => { group = null; out.push(block); };
    function flush(how) {
      const value = trim(now); now = EMPTY; if (!value.text) return;
      if (how.item) {
        const { type, level, checked } = how.item;
        if (!group || (level === 0 && group.type !== type)) { group = { type, items: [] }; out.push(group); }
        group.items.push({ ...value, text: value.text.replace(/\n/g, ' '), level, checked: !!checked }); how.item = { ...how.item, used: true }; return;
      }
      put(rich(how.type || 'paragraph', how.type && how.type[0] === 'h' ? { ...value, text: value.text.replace(/\n/g, ' ') } : value));
    }
    function walk(node, kinds, how) {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          let text = child.nodeValue.replace(/[\u00a0\u202f]/g, ' '); if (!how.pre) { text = text.replace(/[ \t\r\n\f]+/g, ' '); if (/(^|\s)$/.test(now.text)) text = text.trimStart(); }
          add(text, kinds); continue;
        }
        if (child.nodeType !== 1 || SKIP.has(child.tagName)) continue;
        const tag = child.tagName; const style = styleOf(child); if (/display\s*:\s*none|mso-list\s*:\s*ignore/i.test(style)) continue;
        if (tag === 'BR') { now = RT.join(now, { text: '\n', marks: [] }); continue; }
        if (tag === 'HR') { flush(how); put(M.createBlock('divider')); continue; }
        if (tag === 'PRE') { flush(how); const text = child.textContent.replace(/\n$/, ''); if (text.trim()) put(M.createBlock('code', text)); continue; }
        if (tag === 'TABLE') {
          flush(how); const rows = [...child.querySelectorAll('tr')].map(tr => [...tr.children].filter(c => /^T[DH]$/.test(c.tagName)).map(c => c.textContent.replace(/\s+/g, ' ').trim())).filter(r => r.length);
          if (rows.length > 1 || (rows[0] && rows[0].length > 1)) for (const block of tables(rows)) put(block); else walk(child, kinds, how); // one cell is only a frame around the text
          continue;
        }
        if (/^H[1-6]$/.test(tag)) { flush(how); const inner = { type: `h${Math.min(3, Number(tag[1]))}` }; walk(child, kinds.filter(k => k[0] !== 'b'), inner); now = { text: now.text, marks: RT.clear(now.marks, 0, now.text.length, 'b') }; flush(inner); continue; }
        if (tag === 'UL' || tag === 'OL') { flush(how); walk(child, kinds, { list: tag === 'OL' ? 'numbered' : 'bullet', level: how.list ? how.level + 1 : 0 }); if (!how.list) group = null; continue; }
        if (tag === 'LI') {
          flush(how); const box = child.querySelector('input[type="checkbox"]'); const state = child.getAttribute('aria-checked') || (box ? String(box.checked || box.hasAttribute('checked')) : null);
          const inner = { ...how, list: how.list || 'bullet', level: how.level || 0 }; inner.item = { type: state === null ? inner.list : 'todo', level: inner.level, checked: state === 'true' };
          walk(child, kinds, inner); flush(inner); continue;
        }
        if (tag === 'BLOCKQUOTE') { flush(how); const inner = { type: 'quote' }; walk(child, kinds, inner); flush(inner); continue; }
        const mso = tag === 'P' && /mso-list\s*:\s*l\d+\s+level(\d)/i.exec(style);
        if (mso) { // Word writes a list as paragraphs that begin with the bullet or the number
          flush(how); const label = child.textContent.trim(); const inner = { item: { type: /^\(?([0-9]{1,3}|[a-z]|[ivx]+)[.)]/i.test(label) ? 'numbered' : 'bullet', level: Math.min(4, Number(mso[1]) - 1) } };
          walk(child, kinds, inner); const lead = /^\s*(?:[·•o§▪\u2022\uf0b7\uf0a7]|\(?(?:\d{1,3}|[a-z]|[ivx]+)[.)])\s+/i.exec(now.text); if (lead) now = RT.part(now, lead[0].length); flush(inner); continue;
        }
        if (BLOCK.has(tag)) { flush(how); walk(child, kindsOf(child, kinds), how); flush(how); continue; }
        walk(child, kindsOf(child, kinds), how);
      }
    }
    const top = {}; walk(root, [], top); flush(top);
    return out.map(x => (x.items ? list(x.type, x.items) : x));
  }

  /* A text longer than one block holds is cut at a line or a space, and nothing gets lost. */
  function fit(blocks, max = M.LIMITS.text) {
    return blocks.flatMap(block => {
      if (block.text.length <= max) return [block];
      const value = M.richOf(block); const out = [];
      for (let at = 0; at < value.text.length;) {
        let end = Math.min(value.text.length, at + max); if (end < value.text.length) { const piece = value.text.slice(at, end); const cut = Math.max(piece.lastIndexOf('\n'), M.isList(block.type) ? -1 : piece.lastIndexOf(' ')); if (cut > max / 2) end = at + cut + 1; }
        const last = value.text[end - 1] === '\n' ? end - 1 : end; out.push(M.withRich(M.createBlock(block.type), RT.part(value, at, last))); at = end;
      }
      return out;
    });
  }

  return Object.freeze({ fromMarkdown, toMarkdown, toHtml, ready, fromHtml, fit });
});
