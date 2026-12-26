'use strict';
/* From the pieces of text on a PDF's pages to blocks: title, heading, paragraph, list item, table row (ADR-028). A PDF only says which
   letters stand where. What belongs together is read from the page as an eye does: the distance between lines, how far a line goes to the
   right, where columns of a table begin, what is written bold, and what stands at the same place on every page.
   Pure: no I/O and no pdf.js. pdf-reader.js gets the pieces out of a file.

   A piece = { text, x, y, width, size, bold, last }; y grows upward as in a PDF, `last` ends a line.
   A line  = { page, x, endX, y, size, text, bold, cells: [{ x, endX, text }] }. */
const clean = value => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
const normKey = text => clean(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const HEADING = 160; // the longest a heading can be

// ───────── lines
const sameLine = (a, b) => Math.abs(a.y - b.y) <= Math.max(2, b.size * 0.35);
function linesOf(pieces, page) {
  const lines = []; let line = null;
  const start = p => { line = { page, x: p.x, endX: p.x + p.width, y: p.y, size: p.size, bold: p.bold, cells: [{ x: p.x, endX: p.x + p.width, text: p.text }] }; lines.push(line); };
  let ended = false;
  for (const p of pieces) {
    if (!p.text.trim()) { if (line && /\s/.test(p.text) && !ended) line.spaced = true; if (p.last) ended = true; continue; }
    const beside = line && sameLine(line, p) && p.x > line.endX - p.size; // also when the file ends the line between two cells of a table
    if (!beside) start(p);
    else {
      const gap = p.x - line.endX; const cell = line.cells[line.cells.length - 1]; const size = Math.max(line.size, p.size);
      if (gap > size * 1.5) line.cells.push({ x: p.x, endX: p.x + p.width, text: p.text });
      else { cell.text += `${(gap > size * 0.15 || line.spaced) && !/\s$/.test(cell.text) && !/^\s/.test(p.text) ? ' ' : ''}${p.text}`; cell.endX = p.x + p.width; }
      line.endX = p.x + p.width; line.size = size; line.bold = line.bold && p.bold;
    }
    line.spaced = false; ended = Boolean(p.last);
  }
  for (const l of lines) { for (const c of l.cells) c.text = clean(c.text); l.cells = l.cells.filter(c => c.text); l.text = l.cells.map(c => c.text).join(' '); }
  return lines.filter(l => l.text);
}

// ───────── what stands on every page
const PAGE_NUMBER = /^(page\s*|-\s*)?\d+(\s*(of|\/)\s*\d+)?(\s*-)?$/i;
const ENDS_IN_PAGE = /\bpage\s*\d+(\s*(of|\/)\s*\d+)?$/i;
const repeatKey = text => text.toLowerCase().replace(/\d+/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim();
/* Running heads and feet: the same words at the same height on several pages. A short line that is repeated elsewhere on many pages goes
   too (slides put their running title mid-height), but stays on page 1, where it is usually the real title. */
function withoutRunning(lines, pages, heights) {
  const seen = new Map(); const put = (key, line) => { if (!seen.has(key)) seen.set(key, []); seen.get(key).push(line); };
  for (const line of lines) if (line.text.length <= 90) put(repeatKey(line.text), line);
  const edge = line => { const h = heights[line.page - 1] || 800; return line.y > h * 0.86 || line.y < h * 0.14; };
  const gone = new Set();
  for (const [key, rows] of seen) {
    if (!key) continue; const on = test => new Set(rows.filter(test).map(r => r.page)).size;
    for (const row of rows) {
      const level = on(r => edge(r) && Math.abs(r.y - row.y) <= 4); if (edge(row) && level >= Math.max(2, Math.min(3, pages - 1))) gone.add(row);
    }
    if (pages >= 3 && on(() => true) >= Math.max(3, Math.ceil(pages * 0.4))) rows.filter(r => r.page !== 1).forEach(r => gone.add(r));
  }
  return lines.filter(l => !gone.has(l) && !PAGE_NUMBER.test(l.text) && !(edge(l) && l.text.length <= 90 && ENDS_IN_PAGE.test(l.text)));
}

// ───────── tables
const MARK = /^(?:([•●○▪■◦◆◇►▶➢➤➔✓✔☑✦★·‣⁃∙\uE000-\uF8FF])\s*|([–—*-]|o(?=\s+\p{Lu}))\s+)(?=\S)/u;
const NUMBER = /^\(?(\d{1,2}|[a-z]|[ivx]{2,4})[.)]\s+(?=\S)/;
/* A bullet or a number with a gap behind it is no cell of its own. */
function joinMark(line) {
  const [a, b] = line.cells; if (!b || !(MARK.test(`${a.text} x`) || NUMBER.test(`${a.text} x`)) || a.text.length > 4) return line;
  return { ...line, cells: [{ x: a.x, endX: b.endX, text: `${a.text} ${b.text}` }, ...line.cells.slice(2)] };
}
const LEADER = /\.{4,}|…{2,}|(\. ){4,}/; // "Introduction ........ 3"
/* The table that begins with line i: rows of cells whose columns begin at the same places. Words that wrap inside a cell go to that cell,
   also when the file writes one cell to its end before the next. → { end, rows: [[text]] } or null. */
function tableAt(lines, i) {
  const first = lines[i]; if (first.cells.length < 2 || LEADER.test(first.text)) return null;
  const cols = first.cells.map(c => ({ x: c.x, endX: c.endX })); const rows = []; let row = null; let end = i;
  const columnOf = c => cols.findIndex((k, n) => Math.abs(k.x - c.x) <= Math.max(5, first.size * 0.6) || c.x < k.endX && c.endX > k.x && (n + 1 >= cols.length || c.endX < cols[n + 1].x + 2) && (n === 0 || c.x > cols[n - 1].x + 5));
  const put = (n, c, line) => { const k = cols[n]; k.x = Math.min(k.x, c.x); k.endX = Math.max(k.endX, c.endX); row.cells[n] = row.cells[n] ? { text: `${row.cells[n].text} ${c.text}`, y: line.y } : { text: c.text, y: line.y }; };
  for (let j = i; j < lines.length; j += 1) {
    const line = lines[j]; if (line.page !== first.page || line.size > first.size * 1.3 || LEADER.test(line.text) || MARK.test(line.text) && line.cells.length < 2) break;
    const at = line.cells.map(columnOf); if (at.includes(-1) || new Set(at).size < at.length) break;
    const above = row ? row.cells[at[0]] : null; const close = above && above.y - line.y > 0 && above.y - line.y <= line.size * 1.45;
    if (line.cells.length < 2 && row && !close && line.y < row.y - 2 && at[0] === 0) break; // a line of text below the table
    if (line.cells.length < 2 && at[0] + 1 < cols.length && line.endX > cols[at[0] + 1].x + 2) break;
    if (!row || line.y < row.y - 2 && !(line.cells.length < cols.length && close)) { if (row && line.cells.length < 2) break; row = { y: line.y, cells: [] }; rows.push(row); }
    line.cells.forEach((c, n) => put(at[n], c, line)); end = j;
  }
  const full = rows.filter(r => r.cells.filter(Boolean).length >= 2);
  if (full.length < 2 || full.length < rows.length * 0.7 || rows.length < 3 && cols.length < 3) return null;
  return { end, rows: rows.map(r => Array.from({ length: cols.length }, (_, n) => (r.cells[n] ? clean(r.cells[n].text) : ''))) };
}
/* A row in words: "G1: The cell grows" in a table of two columns, "Corporation: Owners = Shareholders; Liability = Limited" in a wider one.
   question-facts.js reads the second form back. */
function rowText(heads, row) {
  const [name, ...rest] = row; const cells = rest.map((text, n) => ({ head: heads[n + 1], text })).filter(c => c.text); if (!name || !cells.length) return [name, ...rest].filter(Boolean).join(' ');
  return cells.length === 1 && heads.length === 2 ? `${name}: ${cells[0].text}` : `${name}: ${cells.map(c => (c.head ? `${c.head} = ${c.text}` : c.text)).join('; ')}`;
}
/* The first row names the columns: always in a wide table, in one of two columns when it is written bold or in a few short words. */
function tableItems(table, bold) {
  const [head, ...body] = table.rows; const short = head.every(t => t && t.split(' ').length <= 4 && !/[.:;,]$/.test(t));
  const named = head.length > 2 ? head.slice(1).every(Boolean) : bold || short && body.length >= 2 && body.some(r => r[1] && r[1].split(' ').length > 4);
  return named ? body.map(r => rowText(head, r)) : table.rows.map(r => rowText(head.map(() => ''), r));
}

// ───────── words cut at the end of a line
/* "centime-" and "ters" are one word, "mid-" and "ocean" stay two: the rest of the file tells which. Where it does not, a file that cuts many
   words at line ends cut this one too, and in any other the hyphen is the writer's own. */
function glueOf(lines) {
  const cuts = lines.filter(l => /\p{L}{2}[-\u2010]$/u.test(l.text)).length; const cutting = cuts >= 3 && cuts >= lines.length * 0.02;
  const whole = new Set(); const hyphened = new Set();
  for (const l of lines) { const parts = l.text.toLowerCase().match(/[\p{L}-]+/gu) || []; (/-$/.test(l.text) ? parts.slice(0, -1) : parts).forEach(w => { (w.includes('-') ? hyphened : whole).add(w); }); }
  const PREFIX = /^(self|non|well|long|short|high|low|first|second|third|mid|cross|co|ex|semi|multi|anti|pre|post|full|half|part|one|two|three|four|so|by|on|in|off|up|down|all|over)$/;
  return (above, below) => {
    const m = /([\p{L}]+(?:-[\p{L}]+)*)[-\u00ad\u2010]$/u.exec(above); const n = /^[\p{Ll}]+/u.exec(below); if (!m || !n) return /[\p{L}]-$/u.test(above) ? `${above}${below}` : `${above.replace(/\u00ad$/, '')} ${below}`;
    const a = m[1].toLowerCase(); const b = n[0].toLowerCase(); const joined = `${above.slice(0, -1)}${below}`;
    if (/[\u00ad\u2010]$/.test(above) || whole.has(a + b)) return joined;
    return [...hyphened].some(w => w.startsWith(`${a}-`)) || PREFIX.test(a) || whole.has(a) && whole.has(b) && a.length > 2 && b.length > 2 || !cutting && b.length > 4 ? `${above}${below}` : joined;
  };
}

// ───────── distances
/* The usual step from one line to the next inside a paragraph: the smallest one that comes up more than once. */
function steps(lines) {
  const bySize = new Map();
  lines.forEach((line, i) => {
    const prev = lines[i - 1]; const dy = prev ? prev.y - line.y : 0; if (!prev || prev.page !== line.page || Math.abs(prev.size - line.size) > 0.6 || dy <= 0 || dy > line.size * 3) return;
    const key = Math.round(line.size); if (!bySize.has(key)) bySize.set(key, []); bySize.get(key).push(dy);
  });
  const found = new Map();
  for (const [key, all] of bySize) { all.sort((a, b) => a - b); const need = Math.max(2, all.length * 0.08); found.set(key, all.find(d => all.filter(x => Math.abs(x - d) <= 0.7).length >= need) || all[0]); }
  return size => found.get(Math.round(size)) || size * 1.4;
}
/* How far to the right the lines around this one go. */
function margins(lines) {
  const pages = new Map(); for (const l of lines) { if (!pages.has(l.page)) pages.set(l.page, []); pages.get(l.page).push(l); }
  return line => Math.max(...pages.get(line.page).filter(l => Math.abs(l.x - line.x) < 40 && Math.abs(l.size - line.size) < 0.6).map(l => l.endX));
}
const wordWidth = line => { const word = line.text.split(' ')[0]; return (line.endX - line.x) * (word.length / Math.max(1, line.text.length)); };

// ───────── blocks
const CLOSED = /[.!?:;]["”’)\]]*$/;
/* A heading by its words alone, where nothing is bold or large: "II. SOURCES OF OBLIGATIONS". */
const isShout = text => { const letters = text.match(/\p{L}/gu) || []; return letters.length >= 6 && text.length <= 90 && letters.every(l => l === l.toUpperCase()) && !/[.,;:!?]$/.test(text) && /\s/.test(text); };
/* "A. Essential Requisites" names a part inside a section. */
const isPart = text => /^(\(?[A-Z][.)]|[IVX]{1,4}\.)\s+\p{Lu}/u.test(text) && text.length <= 80 && !/[.;,!?]$/.test(text);

/* Is this line the heading a bookmark { key, page, level } leads to? On another page the same words are only words. */
const isMark = (line, mark) => normKey(line.text) === mark.key && (!mark.page || mark.page === line.page) && !MARK.test(line.text);

/* lines: of all pages, without running heads; bookmarks: the file's own, see isMark. */
function blocksOf(lines, { bookmarks = [] } = {}) {
  const bookmarked = bookmarks.length > 0; const byKey = new Map(); for (const mark of bookmarks) byKey.set(mark.key, [...(byKey.get(mark.key) || []), mark]);
  const markOf = line => { const mark = (byKey.get(normKey(line.text)) || []).find(m => isMark(line, m)); return mark ? mark.level : 0; };
  const weight = new Map();
  for (const line of lines) weight.set(line.size, (weight.get(line.size) || 0) + line.text.length);
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] || 10; const total = lines.reduce((n, l) => n + l.text.length, 0) || 1;
  const big = [...weight].filter(([size, chars]) => size >= body * 1.12 && chars / total < 0.25).map(([size]) => size).sort((a, b) => b - a);
  const levelOf = size => { const i = big.findIndex(s => Math.abs(s - size) < 0.6); return i < 0 ? 0 : Math.min(i + 1, 3); };
  const boldText = lines.filter(l => l.bold).reduce((n, l) => n + l.text.length, 0) / total; // where most is bold, bold says nothing
  const step = steps(lines); const marginOf = margins(lines); const glue = glueOf(lines);
  const blocks = []; let open = null; let titled = false; // open: the paragraph or list item that may go on, with its last line
  const push = block => { open = null; blocks.push(block); return block; };
  const begin = (block, line, textX) => { blocks.push(block); open = { block, line, textX, left: line.x }; };
  const last = () => blocks[blocks.length - 1];

  /* Does `line` go on where the open block stopped? */
  function goesOn(line) {
    if (!open || Math.abs(open.line.size - line.size) >= 0.6 || Boolean(open.line.bold) !== Boolean(line.bold) && open.block.kind === 'p' && open.line.bold) return false;
    const { line: prev, block } = open; const dy = prev.y - line.y; const unfinished = !CLOSED.test(block.text) && /^[\p{Ll}(]/u.test(line.text);
    if (prev.page !== line.page || dy <= 0) return unfinished && block.text.length > 40 && (prev.page !== line.page ? line.page === prev.page + 1 : true); // the next column or page
    if (dy > Math.max(step(line.size) * 1.3, step(line.size) + 1.5) || dy > line.size * 2.6) return false;
    if (block.kind === 'li') return line.x >= open.textX - 3 || unfinished;
    if (/^\p{Ll}/u.test(line.text) || /[-\u00ad]$/.test(block.text)) return true;
    if (line.x - open.left > line.size * 0.8 && CLOSED.test(block.text)) return false; // the next paragraph begins further in
    return prev.endX + line.size * 0.25 + wordWidth(line) > marginOf(prev) - line.size * 0.5; // else its first word would have fitted above
  }
  const goOn = line => { const { block } = open; block.text = glue(block.text, line.text); if (block.lines) block.lines.push(line.text); open.left = block.kind === 'p' ? Math.min(open.left, line.x) : open.left; open.line = line; };

  for (let i = 0; i < lines.length; i += 1) {
    const line = joinMark(lines[i]); const { text } = line; const markLevel = line.bookmark || markOf(line); const next = lines[i + 1];
    const table = markLevel || line.bookmark ? null : tableAt(lines, i);
    if (table) { for (const row of tableItems(table, lines[i].bold)) if (row) push({ kind: 'li', text: row, page: line.page, depth: 0 }); i = table.end; continue; }

    const bullet = MARK.exec(text); const number = NUMBER.exec(text); const sizeLevel = !line.bookmark && !bullet && text.length <= HEADING && !/[,;]$/.test(text) ? levelOf(line.size) : 0;
    const alone = !open || !goesOn(line); // begins something new
    const boldHead = !sizeLevel && !bullet && line.bold && boldText < 0.4 && line.size >= body - 0.2 && text.length <= 90 && !/[.,;:]$/.test(text) && /^[\p{Lu}\p{N}]/u.test(text) && !(open && open.line.bold && !alone);
    const shoutHead = !sizeLevel && !boldHead && alone && isShout(text) && next && !isShout(next.text) && line.size >= body - 0.2;
    if (bookmarked && !markLevel && (sizeLevel || boldHead || shoutHead)) {
      const cover = !titled && line.page === 1 && sizeLevel === 1 && blocks.every(b => b.kind === 'p'); if (cover) titled = true;
      push(cover ? { kind: 'title', text, page: line.page } : { kind: 'sub', text, page: line.page }); continue;
    }
    if (markLevel || sizeLevel || boldHead || shoutHead) {
      const previous = last(); const level = markLevel || sizeLevel || 3;
      // A heading wrapped over two lines arrives as two lines of the same size.
      if (previous && !open && !markLevel && previous.page === line.page && previous._size === line.size && previous._line === i - 1 && (sizeLevel || boldHead && lines[i - 1].y - line.y <= step(line.size) * 1.2)) { previous.text = glue(previous.text, text); previous._line = i; continue; }
      if (!titled && line.page === 1 && sizeLevel === 1 && !markLevel && big.length >= 2 && blocks.every(b => b.kind !== 'h')) { push({ kind: 'title', text, page: line.page, _size: line.size, _line: i }); titled = true; continue; }
      push({ kind: 'h', level, text, page: line.page, _size: line.size, _line: i }); continue;
    }
    if (bullet) { const textX = line.x + (line.endX - line.x) * (bullet[0].length / text.length); begin({ kind: 'li', text: text.slice(bullet[0].length), page: line.page, depth: 0 }, line, textX); continue; }
    // "… declared war on July / 28. Russia mobilized": a number at the start of a line is only a list's when the line above was finished.
    if (number && !(open && open.block.kind === 'p' && !CLOSED.test(open.block.text) && goesOn(line))) { const textX = line.x + (line.endX - line.x) * (number[0].length / text.length); begin({ kind: 'li', text: text.slice(number[0].length), page: line.page, depth: 0 }, line, textX); continue; }
    if (!alone) { goOn(line); continue; }
    if (isPart(text)) { push({ kind: 'sub', text: text.replace(/^\S+\s+/, ''), page: line.page }); continue; }
    begin({ kind: 'p', text, page: line.page, lines: [text] }, line, line.x);
  }
  // The first of two headings in a row at the very start is the title of the file.
  const [a, b] = blocks; if (!titled && !bookmarked && a && b && a.kind === 'h' && b.kind === 'h' && a.level <= b.level && a.page === 1 && b.page === 1 && blocks.filter(x => x.kind === 'h').length > 2) { a.kind = 'title'; delete a.level; }
  return blocks;
}

module.exports = { isMark, linesOf, withoutRunning, tableAt, tableItems, blocksOf, glueOf, normKey, clean };
