/* A worker of the page that reads and draws PDFs for the back end (engine/js/electron.js, __pages), because pdf.js needs the fast
   engine of the page. It has no window, no network and no way to the back end but the messages below.
   { id, op, … , bytes } → { id, value, bytes } | { id, failed } */
let ready = null; const open = new Map(); let next = 0;
class CanvasFactory {
  create(width, height) { const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height)); return { canvas, context: canvas.getContext('2d') }; }
  reset(at, width, height) { at.canvas.width = width; at.canvas.height = height; }
  destroy(at) { at.canvas.width = 0; at.canvas.height = 0; at.canvas = null; at.context = null; }
}
class FilterFactory { addFilter() { return 'none'; } addHCMFilter() { return 'none'; } addAlphaFilter() { return 'none'; } addLuminosityFilter() { return 'none'; } addHighlightHCMFilter() { return 'none'; } destroy() {} }
function __pdfjs() {
  ready = ready || (async () => {
    // The parser takes over every worker it is loaded in, unless it finds a window. Here it has to work beside this file.
    self.window = self;
    try { await import('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'); } finally { delete self.window; }
    const lib = await import('../node_modules/pdfjs-dist/legacy/build/pdf.min.mjs');
    return { OPS: lib.OPS, getDocument: o => lib.getDocument({ ...o, CanvasFactory, FilterFactory }) };
  })();
  return ready;
}
const loaded = {}; const need = name => { if (!loaded[name]) { const module = { exports: {} }; parts[name](module, need); loaded[name] = module.exports; } return loaded[name]; };
const documentOf = id => { const doc = open.get(id); if (!doc) throw new Error('This PDF is no longer open.'); return doc; };
const ops = {
  read: async ({ bytes }) => ({ value: await need('./pdf-reader').pdfBlocks(bytes) }),
  open: async ({ bytes }) => { const pdf = await (await __pdfjs()).getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise; next += 1; open.set(next, pdf); return { value: { doc: next } }; },
  size: async ({ doc, page }) => { const { width, height } = (await documentOf(doc).getPage(page)).getViewport({ scale: 1 }); return { value: { width, height } }; },
  async draw({ doc, page, scale }) {
    const it = await documentOf(doc).getPage(page); const viewport = it.getViewport({ scale }); const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height)); const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); await it.render({ canvasContext: context, viewport, canvas }).promise; it.cleanup();
    return { value: null, bytes: new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()) };
  },
  close: async ({ doc }) => { const pdf = open.get(doc); open.delete(doc); if (pdf) await pdf.destroy().catch(() => {}); return { value: null }; },
};
self.onmessage = async ({ data }) => {
  try { const { value, bytes } = await ops[data.op](data); self.postMessage({ id: data.id, value, bytes, open: open.size }, bytes ? [bytes.buffer] : []); }
  catch (error) { self.postMessage({ id: data.id, failed: String((error && error.message) || error), open: open.size }); }
};
