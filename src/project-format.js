'use strict';
/* Writing on a project page beyond single lines: the bar over chosen words (bold, highlight, link, make it a task), links to web
   pages, projects and subjects, copy and paste with formatting, pictures by paste or drop, and choosing several blocks at once.
   The page itself, its blocks and their storage live in projects.js, which hands its tools over in init(). */
(function () {
  const M = window.PerflwProjectModel; const RT = window.PerflwRichText; const MD = window.PerflwProjectMarkdown;
  if (!M || !RT || !MD) return;
  const OWN = 'application/x-perflw'; // blocks and formatted text copied inside Perflw keep everything they carry
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let C = null; // the tools of the page: see init in projects.js
  const F = { down: false, from: null, picked: null, link: null };
  const lineOf = node => { const el = node && (node.nodeType === 1 ? node : node.parentElement); return el ? el.closest('pj-line') : null; };
  const place = line => { const holder = line.closest('[data-block]'); return holder ? { id: holder.dataset.block, line: line.dataset.line == null ? null : Number(line.dataset.line) } : null; };
  const lineAt = at => { const holder = at && C.blockEl(at.id); if (!holder) return null; return $(`pj-line${at.line == null ? '' : `[data-line="${at.line}"]`}`, holder); };

  // ───────── the bar over chosen words
  const TOOLS = [['b', 'Bold', 'Ctrl+B', '<b>B</b>'], ['i', 'Italic', 'Ctrl+I', '<i>I</i>'], ['s', 'Strikethrough', 'Ctrl+Shift+S', '<s>S</s>'], ['h', 'Highlight', 'Ctrl+Shift+H', '<mark>H</mark>'], ['c', 'Code', 'Ctrl+E', '<code>&lt;&gt;</code>']];
  function barEl() {
    let el = $('#pj-format'); if (el) return el;
    el = document.createElement('div'); el.id = 'pj-format'; el.className = 'pj-format'; el.hidden = true; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', 'Text formatting');
    el.innerHTML = `<button type="button" class="pj-fmt wide" data-fmt="type" aria-haspopup="menu" title="Turn into"><span></span>${C.H.icon('down')}</button>${TOOLS.map(([kind, label, keys, sign]) => `<button type="button" class="pj-fmt" data-fmt="${kind}" aria-label="${label}" title="${label} (${keys})" aria-pressed="false">${sign}</button>`).join('')}<button type="button" class="pj-fmt" data-fmt="link" aria-label="Link" title="Link (Ctrl+K)" aria-pressed="false">${C.ic('link')}</button><i class="pj-fmt-line" aria-hidden="true"></i><button type="button" class="pj-fmt wide" data-fmt="task" title="Add the chosen words to To Do">${C.H.icon('routine')}<span>Make a task</span></button>`;
    el.addEventListener('mousedown', event => event.preventDefault()); // the words stay chosen
    el.addEventListener('click', event => { const button = event.target.closest('[data-fmt]'); if (button) useTool(button.dataset.fmt, button); });
    document.body.append(el); return el;
  }
  const hideBar = () => { const el = $('#pj-format'); if (el && !el.hidden) el.hidden = true; };
  function showBar() {
    const s = getSelection(); const line = s.rangeCount && !s.isCollapsed ? lineOf(s.anchorNode) : null; const range = line && line.range;
    if (!line || !range || range.from === range.to || F.down || F.link || C.menu() || $('#pj-plan:not([hidden])')) { hideBar(); return; }
    const el = barEl(); const at = place(line); const page = C.page(); const block = page && at && page.blocks[C.indexOf(page, at.id)]; if (!block) { hideBar(); return; }
    const { marks } = line; for (const button of $$('[aria-pressed]', el)) button.setAttribute('aria-pressed', String(button.dataset.fmt === 'link' ? !!RT.hrefAt(marks, range.from, range.to) : RT.has(marks, range.from, range.to, button.dataset.fmt)));
    $('[data-fmt="type"] span', el).textContent = (M.TYPE[block.type] || {}).label || 'Text';
    const box = s.getRangeAt(0).getBoundingClientRect(); const view = $('.main-panel').getBoundingClientRect(); if (box.bottom < view.top || box.top > view.bottom) { hideBar(); return; }
    el.hidden = false; const top = box.top - el.offsetHeight - 8;
    el.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${top > view.top + 4 ? top : box.bottom + 8}px`;
  }
  let due = 0; const later = () => { if (!due) due = requestAnimationFrame(() => { due = 0; showBar(); }); };
  function useTool(tool, button = null) {
    const line = lineOf(getSelection().anchorNode); if (!line) return; const at = place(line);
    if (tool === 'link') openLink(line); else if (tool === 'task') makeTask(line);
    else if (tool === 'type') { const anchor = button || line; hideBar(); C.openTypes(at.id, anchor); } else { line.format(tool); later(); }
  }
  async function makeTask(line) {
    const { from, to } = line.range; const title = line.value.slice(from, to).replace(/\s+/g, ' ').trim().slice(0, 180); const page = C.page(); if (!title || !page) return;
    hideBar(); getSelection().collapseToEnd();
    try { const id = await C.H.api(() => C.api.createTask(title, null, page.id)); await C.refreshLinked(page); C.H.toast('Added to To Do.', { action: { label: 'Undo', run: async () => { await C.H.api(() => C.api.deleteTask(id, 'delete-task-schedules')); await C.refreshLinked(page); } } }); } catch { /* toast shown */ }
  }

  // ───────── links: a web address, a project or a subject
  const places = () => [...C.projects().filter(p => p.id !== (C.page() || {}).id).map(p => ({ name: p.name, href: `perflw:project/${p.id}`, kind: 'Project' })),
    ...((window.PerflwLearning && window.PerflwLearning.list()) || []).map(s => ({ name: s.name || s.title || 'Subject', href: `perflw:subject/${s.id}`, kind: 'Subject' }))].filter(x => RT.isHref(x.href));
  const find = query => { const q = String(query || '').trim().toLowerCase(); return places().filter(x => x.name.toLowerCase().includes(q)).slice(0, 7); };
  function openPlace(href) {
    const own = /^perflw:(project|subject)\/(.+)$/.exec(href);
    if (!own) { if (window.chatData) C.H.api(() => window.chatData.openExternal(href)).catch(() => {}); return; }
    if (own[1] === 'project') { C.open(own[2]); return; }
    if (!window.PerflwLearning.list().some(s => s.id === own[2])) { C.H.toast('That subject is no longer available.', { error: true }); return; }
    C.flush(); window.PerflwLearning.open(own[2]); C.H.go('learning');
  }
  function linkEl() {
    let el = $('#pj-link'); if (el) return el;
    el = document.createElement('div'); el.id = 'pj-link'; el.className = 'pj-link'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Link'); document.body.append(el);
    el.addEventListener('input', () => { F.link.index = 0; paintLink(); });
    el.addEventListener('click', event => { const b = event.target.closest('[data-href], [data-link]'); if (b) setLink(b.dataset.link === 'remove' ? '' : b.dataset.href); });
    el.addEventListener('keydown', event => {
      const { key } = event; if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeLink(true); return; }
      const options = $$('.pj-link-list [data-href]', el); if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); if (options.length) { F.link.index = (F.link.index + (key === 'ArrowDown' ? 1 : -1) + options.length) % options.length; paintLink(); } return; }
      if (key === 'Enter') { event.preventDefault(); const chosen = options[F.link.index]; if (chosen) setLink(chosen.dataset.href); else C.H.toast('Type a web address such as example.com.', { error: true }); }
    });
    return el;
  }
  function paintLink() {
    const el = $('#pj-link'); const query = $('input', el).value.trim(); const web = RT.toHref(query); const known = places().find(x => x.href === query);
    const rows = [...(web && !known ? [{ name: web.replace(/^https?:\/\//, ''), href: web, kind: 'Web' }] : []), ...find(known ? known.name : web ? '\u0000' : query)]; F.link.index = Math.min(F.link.index, Math.max(0, rows.length - 1));
    $('.pj-link-list', el).innerHTML = rows.length ? rows.map((x, i) => `<button type="button" class="menu-item${i === F.link.index ? ' active' : ''}" tabindex="-1" data-href="${esc(x.href)}"><span>${esc(x.name)}</span><small>${x.kind}</small></button>`).join('') : `<p class="pj-menu-empty">${query ? 'No project or subject with that name' : 'Type an address or a name'}</p>`;
  }
  function openLink(line) {
    const range = line.range; if (!range || range.from === range.to) return; const { marks } = line; const href = RT.hrefAt(marks, range.from, range.to) || ''; const box = getSelection().getRangeAt(0).getBoundingClientRect(); const own = places().find(x => x.href === href);
    hideBar(); F.link = { at: place(line), ...range, index: 0 }; const el = linkEl();
    el.innerHTML = `<div class="pj-link-row"><input class="field" type="text" maxlength="2000" placeholder="Web address, project or subject" aria-label="Link to" autocomplete="off" spellcheck="false" value="${esc(own ? own.name : href)}">${href ? '<button type="button" class="btn btn-sm btn-ghost" data-link="remove">Remove</button>' : ''}</div><div class="pj-link-list"></div>`;
    el.hidden = false; paintLink(); el.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${Math.min(box.bottom + 8, window.innerHeight - el.offsetHeight - 8)}px`; $('input', el).select();
  }
  function closeLink(back) {
    const link = F.link; if (!link) return; F.link = null; $('#pj-link').hidden = true; const line = back && lineAt(link.at); if (line) { line.focus(); line.setSelectionRange(link.from, link.to); }
  }
  function setLink(href) { const { to } = F.link; closeLink(true); const line = lineOf(getSelection().anchorNode); if (!line) return; line.format('a', href || null); line.setSelectionRange(to); }

  // ───────── choosing several blocks
  const picked = () => { const page = C.page(); if (!F.picked || !page) return []; const a = C.indexOf(page, F.picked.a); const b = C.indexOf(page, F.picked.b); return a < 0 || b < 0 ? [] : page.blocks.slice(Math.min(a, b), Math.max(a, b) + 1); };
  function paintPicked() { const ids = new Set(picked().map(b => b.id)); for (const el of $$('.pj-blocks > [data-block]')) el.classList.toggle('picked', ids.has(el.dataset.block)); }
  function pick(a, b = a) {
    F.picked = { a, b }; getSelection().removeAllRanges(); const box = $('.pj-blocks'); if (box && document.activeElement !== box) box.focus({ preventScroll: true }); hideBar(); paintPicked(); const el = C.blockEl(b); if (el) el.scrollIntoView({ block: 'nearest' });
  }
  function unpick() { if (!F.picked) return; F.picked = null; paintPicked(); }
  function onDown(event) {
    if (event.target.closest('#pj-format, #pj-link')) return; if (F.link) closeLink(false);
    const block = event.target.closest('.pj-blocks > [data-block]'); const text = event.target.closest('pj-line, .pj-text');
    if (F.picked && !event.target.closest('.pj-gutter, #pj-menu')) { if (!(event.shiftKey && block)) unpick(); }
    if (event.button !== 0) return; F.down = true; F.from = null; if (!block || event.target.closest('.pj-gutter')) return;
    const here = document.activeElement && document.activeElement.closest('.pj-blocks > [data-block]');
    if (event.shiftKey && (F.picked || (here && here !== block))) { event.preventDefault(); pick(F.picked ? F.picked.a : here.dataset.block, block.dataset.block); return; }
    if (text) F.from = block.dataset.block;
  }
  function onMove(event) {
    if (!F.down || !F.from) return; if (!(event.buttons & 1)) { onUp(); return; }
    const over = event.target.closest && event.target.closest('.pj-blocks > [data-block]'); if (!over || (over.dataset.block === F.from && !F.picked)) return;
    event.preventDefault(); if (!F.picked || F.picked.b !== over.dataset.block) pick(F.from, over.dataset.block);
  }
  function onUp() { F.down = false; F.from = null; later(); }
  function remove(page, list) {
    const at = C.indexOf(page, list[0].id); let blocks = M.removeAll(page.blocks, list.map(b => b.id)); F.picked = null; const next = blocks[at - 1] || blocks[at];
    if (!next) { const empty = M.createBlock(); blocks = [empty]; C.structural(page, blocks, empty.id, 0); return; }
    C.structural(page, blocks, next.id, null, true);
  }
  /* Keys while blocks are chosen. */
  function pickedKey(event, page) {
    const { key } = event; const mod = event.ctrlKey || event.metaKey; const list = picked(); if (!list.length) { F.picked = null; return false; }
    const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0; const at = C.indexOf(page, F.picked.b); const ids = list.map(b => b.id);
    if (step && event.altKey && event.shiftKey) { const from = C.indexOf(page, ids[0]); const to = step < 0 ? from - 1 : from + ids.length + 1; if (to >= 0 && to <= page.blocks.length) { C.reorder(page, M.moveAll(page.blocks, ids, to)); paintPicked(); } }
    else if (step) { const next = page.blocks[at + step]; if (next) pick(event.shiftKey ? F.picked.a : next.id, next.id); }
    else if (key === 'Escape') { event.stopPropagation(); const { b } = F.picked; unpick(); C.focusBlock(b, null, true); }
    else if (key === 'Enter' && !mod) { const { b } = F.picked; unpick(); C.focusBlock(b, null, true); }
    else if (key === 'Backspace' || key === 'Delete') remove(page, list);
    else if (mod && key.toLowerCase() === 'a') { F.picked = null; pick(page.blocks[0].id, page.blocks[page.blocks.length - 1].id); }
    else if (mod && key.toLowerCase() === 'd') { const more = M.copies(list); const end = C.indexOf(page, ids[ids.length - 1]) + 1; C.reorder(page, [...page.blocks.slice(0, end), ...more, ...page.blocks.slice(end)]); pick(more[0].id, more[more.length - 1].id); }
    else return !mod && key.length === 1; // letters do nothing here, everything else (Ctrl+C, Ctrl+Z) goes on
    event.preventDefault(); return true;
  }
  /* Keys inside a line. Returns true when the key is used up. */
  function key(event, page) {
    if (F.picked && $('.pj-blocks') === document.activeElement) return pickedKey(event, page);
    const line = event.target.closest('pj-line'); const holder = event.target.closest('.pj-blocks > [data-block]'); if (!holder) return false;
    const mod = (event.ctrlKey || event.metaKey) && !event.altKey; const letter = event.key.length === 1 ? event.key.toLowerCase() : event.key; const stop = () => { event.preventDefault(); event.stopPropagation(); return true; };
    if (event.key === 'Escape' && event.target.matches('pj-line, .pj-text')) { pick(holder.dataset.block); return stop(); }
    if (mod && letter === 'a' && event.target.matches('pj-line, .pj-text')) { const all = event.target.value.length; if (all && (event.target.selectionStart > 0 || event.target.selectionEnd < all)) return false; pick(holder.dataset.block); return stop(); }
    if (!line) return false;
    if (mod) {
      const tool = event.shiftKey ? { s: 's', x: 's', h: 'h' }[letter] : { b: 'b', i: 'i', e: 'c' }[letter]; if (tool) { line.format(tool); later(); return stop(); }
      if (letter === 'k' && !event.shiftKey && line.range && line.range.from !== line.range.to) { openLink(line); return stop(); }
      return false;
    }
    if (event.altKey) return false;
    const index = C.indexOf(page, holder.dataset.block); const { selectionStart: from, selectionEnd: to } = line;
    if (event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      const down = event.key === 'ArrowDown'; const next = page.blocks[index + (down ? 1 : -1)]; const lines = $$('pj-line', holder); const outer = down ? lines[lines.length - 1] === line : lines[0] === line; const text = line.value;
      const last = down ? !text.slice(to).includes('\n') && (to === text.length || C.onEdge(line, 1)) : !text.slice(0, from).includes('\n') && (from === 0 || C.onEdge(line, -1));
      if (outer && last && next) { pick(holder.dataset.block, next.id); return stop(); } return false;
    }
    if (event.shiftKey || from !== to) return false;
    if (event.key === 'ArrowLeft' && from === 0 || event.key === 'ArrowRight' && to === line.value.length) { const all = $$('.pj-blocks pj-line, .pj-blocks .pj-code'); const next = all[all.indexOf(line) + (event.key === 'ArrowLeft' ? -1 : 1)]; if (!next) return false; next.focus(); const at = event.key === 'ArrowLeft' ? next.value.length : 0; next.setSelectionRange(at, at); return stop(); }
    return false;
  }

  // ───────── copy and paste
  function onCopy(event) {
    const page = C.page(); const data = event.clipboardData; if (!page || !data || !$('.pj-root')) return; const cut = event.type === 'cut';
    const list = $('.pj-blocks') === document.activeElement ? picked() : [];
    if (list.length) {
      event.preventDefault(); data.setData('text/plain', MD.toMarkdown(list, page)); data.setData('text/html', MD.toHtml(list, page)); data.setData(OWN, JSON.stringify({ blocks: list }));
      if (cut) remove(page, list); return;
    }
    const line = event.target.closest && event.target.closest('pj-line'); const range = line && line.range; if (!range || range.from === range.to) return;
    const rich = RT.part(line.read(), range.from, range.to); event.preventDefault(); data.setData('text/plain', rich.text); data.setData('text/html', `<span>${RT.html(rich.text, rich.marks).replace(/\n/g, '<br>')}</span>`); data.setData(OWN, JSON.stringify({ rich }));
    if (cut) line.apply(RT.splice(line.read(), range.from, range.to), range.from, undefined, 'deleteByCut');
  }
  /* What is on the clipboard: { rich } for words inside a line, { blocks } for more than that. */
  function read(data) {
    try { const own = JSON.parse(data.getData(OWN) || 'null'); if (own && own.rich) { const text = String(own.rich.text || ''); return { rich: { text, marks: RT.clean(own.rich.marks, text.length) } }; } if (own && Array.isArray(own.blocks)) return { blocks: M.copies(own.blocks) }; } catch { /* not ours */ }
    const html = data.getData('text/html'); const text = data.getData('text/plain').replace(/\r\n?/g, '\n');
    let blocks = html ? MD.fromHtml(new DOMParser().parseFromString(MD.ready(html), 'text/html').body) : [];
    const plain = blocks.every(b => b.type === 'paragraph' && !b.data.marks); // a code editor or a terminal also writes HTML: then the text itself says more
    if (!blocks.length || (plain && text.includes('\n'))) { if (!text.includes('\n')) return { rich: RT.fromMarkdown(text) }; blocks = MD.fromMarkdown(text); }
    return blocks.length === 1 && blocks[0].type === 'paragraph' ? { rich: M.richOf(blocks[0]) } : { blocks };
  }
  function insertRich(line, rich) {
    const now = line.read(); const { from, to } = line.range || { from: now.text.length, to: now.text.length }; const alone = RT.isHref(rich.text.trim()) ? rich.text.trim() : null;
    if (alone && from !== to) { line.format('a', alone); line.setSelectionRange(to); return; } // an address over chosen words makes them a link
    const piece = line.dataset.line != null ? { ...rich, text: rich.text.replace(/\n/g, ' ') } : rich; const next = RT.splice(now, from, to, piece); line.apply(next, from + piece.text.length, undefined, 'insertFromPaste');
  }
  function insertBlocks(page, blocks, line = null) {
    let list = MD.fit(blocks); if (!list.length) return; const room = M.LIMITS.blocks - page.blocks.length; if (list.length > room) { C.H.toast(`A page holds ${M.LIMITS.blocks} blocks, so only a part was added.`, { error: true }); list = list.slice(0, Math.max(0, room)); if (!list.length) return; }
    const at = line ? place(line) : null; const chosen = picked(); const index = at ? C.indexOf(page, at.id) : chosen.length ? C.indexOf(page, chosen[chosen.length - 1].id) : page.blocks.length - 1; const block = page.blocks[index]; const range = line && line.range; F.picked = null;
    let parts = block ? [block, ...list] : list;
    if (range && at.line != null) {
      const items = M.itemsOf(block); const one = list.length === 1 && M.isList(list[0].type) ? M.itemsOf(list[0]) : null; const here = items[at.line];
      if (one) { const extra = one.map(x => ({ ...x, level: x.level + here.level })); items.splice(at.line + (here.text ? 1 : 0), here.text ? 0 : 1, ...extra); parts = [M.withItems(block, items)]; }
      else if (!here.text && items.length > 1 && at.line === items.length - 1) parts = [M.withItems(block, items.slice(0, -1)), ...list]; else if (!here.text && items.length === 1) parts = list;
    } else if (range && block.type === 'paragraph') {
      const rich = line.read(); const before = RT.part(rich, 0, range.from); const after = RT.part(rich, range.to); before.text = before.text.replace(/\n$/, '');
      parts = [...(before.text ? [M.withRich(block, before)] : []), ...list, ...(after.text.trim() ? [M.withRich(M.createBlock(), { ...RT.part(after, /^\n?/.exec(after.text)[0].length) })] : [])];
    }
    const last = list[list.length - 1]; const target = parts.includes(last) ? last.id : parts[0].id; C.structural(page, [...page.blocks.slice(0, Math.max(0, index)), ...parts, ...page.blocks.slice(index + 1)], target, null, true);
  }
  function onPaste(event) {
    const page = C.page(); if (!page || !event.target.closest || !event.target.closest('.pj-root')) return; const data = event.clipboardData; const line = event.target.closest('pj-line'); const onBlocks = event.target.matches('.pj-blocks, .pj-blocks > [data-block]') || (event.target === document.body && F.picked);
    if (!line && !onBlocks) return; const files = [...data.files].filter(f => f.type.startsWith('image/'));
    event.preventDefault(); if (files.length && !data.getData('text/plain').trim()) { addPictures(page, files, line ? place(line).id : null); return; }
    const got = read(data); if (got.rich && line) { if (got.rich.text) insertRich(line, got.rich); } else insertBlocks(page, got.rich ? [M.withRich(M.createBlock(), got.rich)] : got.blocks, line);
  }

  // ───────── pictures
  /* A photo from a phone is larger than a page needs: it is made smaller here, so any picture can be used. */
  async function pictureBytes(file) {
    const good = /^image\/(png|jpeg|webp)$/.test(file.type) && file.size <= 5 * 1024 * 1024; const bitmap = await createImageBitmap(file); const most = Math.max(bitmap.width, bitmap.height);
    if (good && most <= 4096) { bitmap.close(); return new Uint8Array(await file.arrayBuffer()); }
    const scale = Math.min(1, 2400 / most); const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale))); canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
    return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.88 })).arrayBuffer());
  }
  async function addPictures(page, files, afterId) {
    let after = afterId;
    for (const file of files.slice(0, 20)) {
      let bytes; try { bytes = await pictureBytes(file); } catch { C.H.toast('This picture could not be read.', { error: true }); continue; }
      try {
        const saved = await C.H.api(() => window.account.saveImage(bytes)); page.images[saved.imageName] = saved.image; const block = M.createBlock('image', '', { imageName: saved.imageName });
        const at = after ? C.indexOf(page, after) : page.blocks.length - 1; const here = page.blocks[at]; const empty = here && here.type === 'paragraph' && !here.text; C.structural(page, [...page.blocks.slice(0, empty ? at : at + 1), block, ...page.blocks.slice(at + 1)], block.id); after = block.id;
      } catch { /* toast shown */ }
    }
  }
  const carriesFiles = event => event.dataTransfer && [...event.dataTransfer.types].includes('Files');
  function onDragOver(event) { if (carriesFiles(event) && event.target.closest && event.target.closest('.pj-column') && C.page() && $('.pj-blocks')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; $('.pj-blocks').classList.add('receiving'); } }
  function endDrag() { const box = $('.pj-blocks.receiving'); if (box) box.classList.remove('receiving'); }
  function onDrop(event) {
    endDrag(); const page = C.page(); if (!carriesFiles(event) || !page || !event.target.closest || !event.target.closest('.pj-column') || !$('.pj-blocks')) return; event.preventDefault();
    const files = [...event.dataTransfer.files].filter(f => f.type.startsWith('image/')); const block = event.target.closest('.pj-blocks > [data-block]'); if (files.length) addPictures(page, files, block ? block.dataset.block : null); else C.H.toast('Only pictures can be dropped on a page.', { error: true });
  }

  function init(tools) {
    C = tools;
    document.addEventListener('selectionchange', () => { if (!$('.pj-root')) return; if (getSelection().isCollapsed) hideBar(); else later(); });
    document.addEventListener('pointerdown', onDown, true); document.addEventListener('pointermove', onMove, true); document.addEventListener('pointerup', onUp, true); document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('scroll', () => { if ($('#pj-format') && !$('#pj-format').hidden) later(); }, { capture: true, passive: true });
    document.addEventListener('copy', onCopy); document.addEventListener('cut', onCopy); document.addEventListener('paste', onPaste);
    document.addEventListener('dragover', onDragOver); document.addEventListener('dragleave', event => { if (!event.relatedTarget) endDrag(); }); document.addEventListener('drop', onDrop);
    window.addEventListener('resize', hideBar);
  }
  window.PerflwProjectFormat = { init, key, find, openPlace, pictures: addPictures, picked: () => picked().map(b => b.id), repaint: paintPicked, close: () => { hideBar(); closeLink(false); F.picked = null; } };
})();
