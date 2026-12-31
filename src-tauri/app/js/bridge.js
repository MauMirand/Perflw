/* Between the page and the rules. src/preload.js runs as it is; this gives it the three parts of `electron` it asks for. Runs in the
   window's own page only, before any script of the page. Windows runs it in every frame too, so it looks where it is first. `box` holds
   the codec, `preload` the file, `KEY` what the back end wants to see in each request: a frame can reach Tauri's functions on Windows. */
if (window.top === window) {
  const ask0 = window.__TAURI_INTERNALS__.invoke; const { pack, unpack } = box.__codec; const utf8 = new TextEncoder(); const text8 = new TextDecoder();
  const windows = /Windows/.test(navigator.userAgent); const IMAGE = '"perflw-image://'; const SERVED = '"http://perflw-image.localhost/';
  const out = t => (windows ? t.replaceAll(SERVED, IMAGE) : t); const back = t => (windows ? t.replaceAll(IMAGE, SERVED) : t); // the address a picture has in this window
  Object.defineProperty(window, 'perflwFrame', { value: windows ? 'http://perflw-sandbox.localhost/frame/' : 'perflw-sandbox://frame/' });

  /* One request: [length][key][length][channel][length][JSON][bytes]. The answer: [length][JSON][bytes]. */
  async function send(channel, value) {
    const { text, block } = pack(value); const parts = [KEY, channel, out(text)].map(t => utf8.encode(t));
    const body = new Uint8Array(parts.reduce((n, p) => n + 4 + p.length, block.length)); const view = new DataView(body.buffer); let at = 0;
    for (const p of parts) { view.setUint32(at, p.length, true); body.set(p, at + 4); at += 4 + p.length; }
    body.set(block, at);
    const got = await ask0('ask', body); const all = got instanceof ArrayBuffer ? new Uint8Array(got) : Uint8Array.from(got);
    const size = new DataView(all.buffer).getUint32(0, true); const answer = unpack(back(text8.decode(all.subarray(4, 4 + size))), all.subarray(4 + size));
    if (answer && answer.failed !== undefined) throw new Error(answer.failed); return answer && answer.value;
  }
  /* A file from the computer that was dropped. The page never learns its path here, so its bytes go along. */
  class Dropped { constructor(file) { this.file = file; } }
  const LARGEST = 26 * 1024 * 1024;
  const whole = async ({ file }) => { if (file.size > LARGEST) return { __perflwFile: file.name, size: file.size }; try { return { __perflwFile: file.name, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) }; } catch (e) { send('page:log', `${file.name} (${file.size}): ${e}`).catch(() => {}); return ''; } };
  const listeners = new Map();
  const ipcRenderer = {
    invoke: async (channel, ...args) => send(channel, args.some(a => a instanceof Dropped) ? await Promise.all(args.map(a => (a instanceof Dropped ? whole(a) : a))) : args),
    on(channel, fn) { listeners.set(channel, [...(listeners.get(channel) || []), fn]); return this; },
    removeListener(channel, fn) { listeners.set(channel, (listeners.get(channel) || []).filter(f => f !== fn)); return this; },
  };
  const deepFrozen = v => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFrozen); Object.freeze(v); } return v; };
  const electron = { ipcRenderer, contextBridge: { exposeInMainWorld: (name, api) => Object.defineProperty(window, name, { value: deepFrozen(api), enumerable: true }) }, webUtils: { getPathForFile: file => new Dropped(file) } };

  // ── PDFs for the back end, in a worker (reader.mjs) that ends after a minute without work
  let worker = null; let idle = null; let still = 0; const busy = new Set();
  const finish = (id, answer, bytes) => { busy.delete(id); rest(); send('page:done', { id, ...answer, bytes: bytes || null }).catch(() => {}); };
  const rest = () => { clearTimeout(idle); if (!busy.size && !still) idle = setTimeout(() => { if (worker) worker.terminate(); worker = null; }, 60000); };
  async function readPdf(id) {
    if (busy.has(id)) return; busy.add(id); clearTimeout(idle);
    try {
      const job = await send('page:take', id); if (!job) { busy.delete(id); rest(); return; }
      if (!worker) {
        worker = new Worker(new URL('reader.mjs', document.baseURI), { type: 'module' }); const mine = worker;
        worker.onmessage = ({ data }) => { still = data.open; finish(data.id, data.failed === undefined ? { value: data.value } : { failed: data.failed }, data.bytes); };
        worker.onerror = event => { event.preventDefault(); if (worker === mine) worker = null; mine.terminate(); still = 0; for (const one of [...busy]) finish(one, { failed: 'The PDF reader stopped.' }); };
      }
      worker.postMessage({ ...job, id }, job.bytes ? [job.bytes.buffer] : []);
    } catch (e) { finish(id, { failed: String((e && e.message) || e) }); }
  }
  Object.defineProperty(window, '__perflwNews', { value: (channel, text) => {
    if (channel === 'page:pdf') { readPdf(Number(text)); return; }
    const args = unpack(back(text), null); for (const fn of listeners.get(channel) || []) fn({}, ...args);
  } });
  window.addEventListener('error', e => { send('page:log', `${e.message} ${e.filename}:${e.lineno}`).catch(() => {}); }); window.addEventListener('unhandledrejection', e => { send('page:log', `${e.reason} ${(e.reason && e.reason.stack) || ""}`).catch(() => {}); });
  if (!window.requestIdleCallback) window.requestIdleCallback = fn => setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 10 }), 50); // not in the web engine of Linux and macOS
  preload(name => { if (name === 'electron') return electron; throw new Error(`Cannot find module '${name}'`); });
  document.addEventListener('DOMContentLoaded', () => { send('page:hello', null).catch(() => {}); });
}
