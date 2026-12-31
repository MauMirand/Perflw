/* Loads the source files as Node does (one function each, `require`, `module.exports`), then starts the first one. */
{
  const N = __native; const path = __path; const cache = new Map();
  const asFile = p => { for (const at of [p, `${p}.js`, `${p}.json`, path.join(p, 'index.js')]) { if (cache.has(at)) return [at, null]; if (!/\.(js|json|cjs)$/.test(at)) continue; const text = N.source(at); if (text != null) return [at, text]; } return null; };
  /* Packages the app ships with, answered here instead of from a folder. */
  const stand = { electron: () => __electron(), '@napi-rs/canvas': () => __canvas };
  function requireFrom(file) {
    const dir = path.dirname(file);
    const need = name => {
      const plain = String(name).replace(/^node:/, ''); if (__modules[plain] !== undefined && !name.startsWith('.')) return __modules[plain]; if (N.checks && __checks[plain]) return __checks[plain]; if (stand[name]) return stand[name]();
      const hit = name.startsWith('.') || path.isAbsolute(name) ? asFile(path.resolve(dir, name)) : null;
      if (!hit) { const e = new Error(`Cannot find module '${name}'\nRequire stack:\n- ${file}`); e.code = 'MODULE_NOT_FOUND'; throw e; } return load(...hit);
    };
    need.resolve = name => { const hit = asFile(path.resolve(dir, name)); if (!hit) throw new Error(`Cannot find module '${name}'`); return hit[0]; };
    need.cache = new Proxy({}, { deleteProperty: (_o, k) => { cache.delete(k); return true; }, get: (_o, k) => cache.get(k), has: (_o, k) => cache.has(k), ownKeys: () => [...cache.keys()], getOwnPropertyDescriptor: (_o, k) => (cache.has(k) ? { value: cache.get(k), enumerable: true, configurable: true } : undefined) }); need.main = main; return need;
  }
  const main = { filename: N.main, id: '.', exports: {} };
  function load(file, text) {
    const known = cache.get(file); if (known) return known.exports;
    const module = file === N.main ? main : { id: file, filename: file, exports: {}, loaded: false }; cache.set(file, module);
    try {
      if (N.window && /[\\/]src[\\/]pdf-reader\.js$/.test(file)) module.exports = { pdfBlocks: __pages.read }; // the page reads PDFs (electron.js)
      else if (file.endsWith('.json')) module.exports = JSON.parse(text);
      else {
        // `import('…')` of a package goes through __import; a first line that names a program is a comment.
        const source = text.replace(/^\uFEFF/, '').replace(/^#!/, '//').replace(/\bawait import\((['"])/g, 'await __import($1');
        N.compile(`(function (exports, require, module, __filename, __dirname) {${source}\n})`, file).call(module.exports, module.exports, requireFrom(file), module, file, path.dirname(file));
      }
    } catch (e) { cache.delete(file); throw e; }
    module.loaded = true; return module.exports;
  }
  Object.defineProperty(globalThis, '__require', { value: requireFrom(N.main) });
  Object.defineProperty(globalThis, '__import', { value: async name => { if (name === 'pdfjs-dist/legacy/build/pdf.mjs') return N.window ? __pages.pdfjs : __pdfjs(); if (__modules[name.replace(/^node:/, '')]) return __modules[name.replace(/^node:/, '')]; throw new Error(`Cannot find package '${name}'`); } });

  // One canvas job is left outside the window: a picture made smaller for a model that reads pictures.
  const picture = data => { const [width, height] = N.pictureSize(data); return { width, height, data }; };
  Object.defineProperty(globalThis, '__canvas', { value: {
    loadImage: async data => picture(new Uint8Array(data)),
    createCanvas(width, height) { let drawn = null; return { width, height, getContext() { this.pen = this.pen || { fillStyle: '', fillRect() {}, fillText() {}, drawImage(image) { drawn = image; } }; return this.pen; }, set drawn(v) { drawn = v; }, toBuffer() { if (!drawn && N.checks) return __checks.blank(width, height, this.pen && this.pen.fillStyle); if (!drawn) throw new Error('Nothing was drawn.'); return Buffer.over(drawn.done || N.pictureResize(drawn.data, width, height, 'png', 0, true)); } }; },
  } });
  Object.defineProperty(globalThis, '__perflwIdle', { value: () => { if (N.checks && __checks.idle()) return; process.emit('beforeExit', process.exitCode || 0); if (process.exitCode) N.exit(process.exitCode); } });
  const died = e => { if (e === __leave) return; N.log(1, __whole(`Uncaught ${__show(e)}`)); if (N.inWorker) N.toParent(JSON.stringify({ error: String((e && e.message) || e) })); N.exit(process.exitCode || 1); };
  Object.defineProperty(globalThis, '__died', { value: died });
  // A promise that failed and that nobody looked at: Node ends a script there; the app writes it down and goes on.
  const open = new Map(); Object.defineProperty(globalThis, '__perflwReject', { value: (promise, reason, handled) => { if (handled) open.delete(promise); else open.set(promise, reason); } });
  Object.defineProperty(globalThis, '__perflwLoose', { value: () => { if (!open.size) return; const list = [...open.values()]; open.clear(); for (const reason of list) { if (reason === __leave) continue; if (N.stay) N.log(1, __whole(`Unhandled: ${__show(reason)}`)); else died(reason); } } });
  try { const hit = asFile(N.main); if (!hit) throw new Error(`Cannot find module '${N.main}'`); load(...hit); } catch (e) { died(e); }
}
