'use strict';
/* Opens a PDF with pdf.js and gives its text to pdf-layout.js, which makes blocks of it (ADR-028). Main process and tests, no Electron. */
const LAYOUT = require('./pdf-layout');
const { clean, normKey } = LAYOUT;

let pdfjsModule = null;
async function loadPdfjs() {
  if (!pdfjsModule) pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsModule;
}
/* Is this font bold? pdf.js calls every font "g_d0_f1"; the name in the file ("BAAAAA+Arial-BoldMT") is known once the page was drawn. */
function boldFonts(page, styles) {
  const known = new Map();
  return name => {
    if (!known.has(name)) {
      let real = ''; let bold = false;
      try { const font = page.commonObjs.has(name) ? page.commonObjs.get(name) : null; real = (font && font.name) || ''; bold = Boolean(font && (font.bold || font.black)); } catch { /* the name alone has to do */ }
      known.set(name, bold || /bold|black|heavy|demi/i.test(`${real} ${name} ${(styles[name] || {}).fontFamily || ''}`));
    }
    return known.get(name);
  };
}
/* → { blocks, pages, images }. Headings come from the PDF's bookmarks when a line matches one, otherwise from the size and the weight of
   the letters. images: how much of each page its pictures cover, for the Image Reader. */
async function pdfBlocks(buffer) {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0, stopAtErrors: false });
  const doc = await task.promise;
  try {
    // Bookmarks are the author's own structure. When a PDF has them they decide its topics and sections: a line that
    // matches one becomes that heading, a bookmark with no matching line is placed at its destination, and headings
    // found only by font size stay inside their section as sub-headings.
    const bookmarks = [];
    try {
      const where = async dest => {
        try {
          const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
          if (!Array.isArray(d)) return { page: null, top: null };
          const index = Number.isInteger(d[0]) ? d[0] : await doc.getPageIndex(d[0]);
          return { page: index + 1, top: d[1] && d[1].name === 'XYZ' && typeof d[3] === 'number' ? d[3] : null };
        } catch { return { page: null, top: null }; }
      };
      const walk = async (items, depth) => {
        for (const item of items || []) {
          const title = clean(item.title);
          if (depth < 3 && title) { const key = normKey(title); bookmarks.push({ key, title, level: depth + 1, ...(await where(item.dest)) }); }
          if (bookmarks.length < 600) await walk(item.items, depth + 1);
        }
      };
      await walk(await doc.getOutline(), 0);
    } catch { /* no outline */ }
    // PowerPoint's own PDF export adds one "Slide N: …" bookmark per slide: not an outline, so the deck rules apply.
    if (bookmarks.length && bookmarks.every(b => /^slide\s*\d+\b/i.test(b.title))) bookmarks.length = 0;
    const lines = []; const viewports = []; const imagePages = [];
    const PICTURE_OPS = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintJpegXObject, pdfjs.OPS.paintImageXObjectRepeat].filter(n => typeof n === 'number'));
    const pageCount = Math.min(doc.numPages, 1500);
    for (let n = 1; n <= pageCount; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent({ includeMarkedContent: false });
      // How much of the page its pictures cover (each picture is the unit square under the current transform), and
      // how much real text the page has: a logo in a corner is not worth reading, a full-page slide picture is.
      try {
        const ops = await page.getOperatorList(); const O = pdfjs.OPS;
        let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; let area = 0;
        const mul = (m, k) => [m[0] * k[0] + m[2] * k[1], m[1] * k[0] + m[3] * k[1], m[0] * k[2] + m[2] * k[3], m[1] * k[2] + m[3] * k[3], m[0] * k[4] + m[2] * k[5] + m[4], m[1] * k[4] + m[3] * k[5] + m[5]];
        for (let i = 0; i < ops.fnArray.length; i++) {
          const fn = ops.fnArray[i];
          if (fn === O.save) stack.push(ctm); else if (fn === O.restore) ctm = stack.pop() || ctm;
          else if (fn === O.transform) ctm = mul(ctm, ops.argsArray[i]);
          else if (PICTURE_OPS.has(fn)) area += Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]);
        }
        if (area > 0) {
          const textChars = content.items.reduce((sum, it) => sum + (typeof it.str === 'string' ? it.str.trim().length : 0), 0);
          const box = page.getViewport({ scale: 1 }); // the page size
          imagePages.push({ page: n, cover: Math.min(1, area / Math.max(1, box.width * box.height)), textChars });
        }
      } catch { /* no picture check */ }
      const viewport = page.getViewport({ scale: 1 }); const isBold = boldFonts(page, content.styles);
      const pieces = content.items.filter(item => typeof item.str === 'string').map(item => ({
        text: item.str, x: item.transform[4], y: item.transform[5], width: item.width || 0, last: Boolean(item.hasEOL), bold: isBold(item.fontName),
        size: Math.round(Math.hypot(item.transform[2], item.transform[3]) * 10) / 10 || item.height || 0,
      }));
      lines.push(...LAYOUT.linesOf(pieces, n));
      viewports.push({ width: viewport.width, height: viewport.height });
      page.cleanup();
    }
    const kept = LAYOUT.withoutRunning(lines, pageCount, viewports.map(v => v.height));
    // Bookmarks with no matching line are placed on their page, above the first line below their destination.
    for (const mark of bookmarks) {
      if (kept.some(line => LAYOUT.isMark(line, mark))) continue;
      const page = mark.page && mark.page <= pageCount ? mark.page : 1;
      let at = kept.findIndex(line => line.page > page || (line.page === page && mark.top != null && line.y < mark.top - 1));
      if (at < 0 && mark.top == null) at = kept.findIndex(line => line.page >= page);
      const y = mark.top == null ? Infinity : mark.top;
      kept.splice(at < 0 ? kept.length : at, 0, { page, y, x: 0, endX: 0, size: 0, text: mark.title, bold: false, cells: [{ x: 0, endX: 0, text: mark.title }], bookmark: mark.level });
    }
    // Slide decks (landscape pages, little text per page) are structured like presentations: one title per slide.
    const landscape = viewports.filter(v => v.width > v.height).length > viewports.length / 2;
    const deck = !bookmarks.length && landscape && kept.reduce((n, line) => n + line.text.length, 0) / Math.max(1, pageCount) < 1200;
    const blocks = LAYOUT.blocksOf(kept, { bookmarks });
    if (deck) deckLevels(blocks);
    splitNumberedItems(blocks);
    for (const block of blocks) { delete block._size; delete block._line; }
    // A page's picture is read as a whole page and its text goes after that page's own text.
    const images = imagePages.map(({ page, cover, textChars }) => ({ page, cover, textChars, at: blocks.reduce((n, b, i) => ((b.page || 0) <= page ? i + 1 : n), 0) }));
    return { blocks, pages: doc.numPages, images };
  } finally { await doc.destroy().catch(() => {}); }
}
/* Deck PDFs: on each page the largest heading is the slide title (level 1), other headings level 2. Page 1's largest
   line is the document title; its other headings are cover text. */
function deckLevels(blocks) {
  const pages = new Map();
  for (const b of blocks) if (b.kind === 'h' || b.kind === 'title') { if (!pages.has(b.page)) pages.set(b.page, []); pages.get(b.page).push(b); }
  const sentence = h => h.text.length > 90 || /[.:;,]$/.test(h.text);
  const asText = h => { h.kind = 'p'; delete h.level; };
  let hasTitle = false;
  for (const [page, heads] of pages) {
    const usable = heads.filter(h => !sentence(h));
    for (const h of heads) if (sentence(h)) asText(h);
    if (!usable.length) continue;
    const top = Math.max(...usable.map(h => h._size || 0));
    let main = usable.find(h => (h._size || 0) >= top - 0.6);
    // A big decorative word ("technē") does not take the slide title from a real multi-word title.
    if (main.text.split(/\s+/).length <= 2) { const words = h => h.text.split(/\s+/).length; const worded = usable.find(h => h !== main && words(h) > words(main) && (h._size || 0) >= top * 0.4); if (worded) main = worded; }
    for (const h of usable) {
      if (page === 1 && !hasTitle && h === main) { h.kind = 'title'; delete h.level; continue; }
      if (page === 1) { asText(h); continue; }
      h.kind = 'h'; h.level = h === main ? 1 : 2;
    }
    if (page === 1) hasTitle = true;
  }
}
/* "01 Explain … 02 Distinguish …" run together on a slide: one list item each. */
function splitNumberedItems(blocks) {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.kind !== 'p' || !/^0?\d{1,2}[.)]?\s+\S/.test(b.text)) continue;
    const parts = b.text.split(/\s+(?=0\d[.)]?\s+[A-Z])/).map(t => t.replace(/^0?\d{1,2}[.)]?\s+/, '').trim()).filter(Boolean);
    blocks.splice(i, 1, ...parts.map(text => ({ kind: 'li', text, page: b.page, depth: 0 })));
  }
}

module.exports = { pdfBlocks };
