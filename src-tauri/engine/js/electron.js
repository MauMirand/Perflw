globalThis.__electron = () => { throw new Error('There is no window.'); };
/* pdf.js inside the engine: only for checks without a window. In the app the page reads PDFs, where pdf.js runs fast. */
globalThis.__pdfjs = (() => {
  let ready = null;
  return async () => {
    if (ready) return ready; const N = __native; const at = name => { let dir = __path.dirname(N.main); for (;;) { const p = __path.join(dir, 'node_modules/pdfjs-dist/legacy/build', name); if (N.exists(p)) return p; const up = __path.dirname(dir); if (up === dir) throw new Error('No PDF reader here.'); dir = up; } };
    const load = name => { const file = at(name); let names = ''; const source = N.readText(file).replace(/^export \{([^}]*)\};?/m, (_m, list) => { names = list; return ''; }).replace(/import\.meta\.url/g, JSON.stringify(String(__modules.url.pathToFileURL(file)))).replace(/\bawait import\(/g, 'await __import('); return N.compile(`(function () {'use strict';${source}\nreturn { ${names.replace(/(\w+) as (\w+)/g, '$2: $1')} };\n})`, file)(); };
    if (!globalThis.DOMMatrix) globalThis.DOMMatrix = class DOMMatrix { constructor(m = [1, 0, 0, 1, 0, 0]) { [this.a, this.b, this.c, this.d, this.e, this.f] = m; } }; if (!globalThis.ImageData) globalThis.ImageData = class ImageData {}; if (!globalThis.Path2D) globalThis.Path2D = class Path2D {};
    globalThis.ReadableStream = class ReadableStream { // enough of one for pdf.js
      constructor(source = {}, { highWaterMark = 1, size = () => 1 } = {}) {
        const parts = []; const asks = []; let held = 0; let over = false; let error; let failed = false; let pulling = false; let again = false; let ready = false; let settle; this.closed = new Promise((yes, no) => { settle = { yes, no }; }); this.closed.catch(() => {});
        const pull = () => { if (!ready || over || failed || !source.pull || (!asks.length && held >= highWaterMark)) return; if (pulling) { again = true; return; } pulling = true; Promise.resolve(source.pull(control)).then(() => { pulling = false; if (again) { again = false; pull(); } }, e => control.error(e)); };
        const control = { get desiredSize() { return failed ? null : over ? 0 : highWaterMark - held; }, enqueue(value) { if (asks.length) asks.shift().yes({ value, done: false }); else { const n = size(value); parts.push([value, n]); held += n; } pull(); }, close() { over = true; if (!parts.length) { for (const a of asks.splice(0)) a.yes({ value: undefined, done: true }); settle.yes(); } }, error(e) { if (failed) return; failed = true; error = e; for (const a of asks.splice(0)) a.no(e); settle.no(e); } };
        const read = () => new Promise((yes, no) => { if (parts.length) { const [value, n] = parts.shift(); held -= n; yes({ value, done: false }); if (over && !parts.length) settle.yes(); pull(); } else if (failed) no(error); else if (over) yes({ value: undefined, done: true }); else { asks.push({ yes, no }); pull(); } });
        const cancel = async why => { over = true; parts.length = 0; for (const a of asks.splice(0)) a.yes({ value: undefined, done: true }); settle.yes(); if (source.cancel) await source.cancel(why); };
        this.cancel = cancel; this.getReader = () => ({ read, cancel, closed: this.closed, releaseLock() {} }); this[Symbol.asyncIterator] = () => ({ next: read, return: async () => { await cancel(); return { done: true }; } });
        Promise.resolve(source.start ? source.start(control) : undefined).then(() => { ready = true; pull(); }, e => control.error(e));
      }
    };
    globalThis.pdfjsWorker = load('pdf.worker.mjs'); ready = load('pdf.mjs'); return ready;
  };
})();
