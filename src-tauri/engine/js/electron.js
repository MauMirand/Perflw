/* What `require('electron')` gives the rules: the same names, answered by the Tauri window (app/src/host.rs). Only what Perflw uses. */
{
  const N = __native; const path = __path; const w = __whole;
  const Emitter = __modules.events;
  const now = (what, args = null) => JSON.parse(N.host(what, w(JSON.stringify(args))));
  const later = (what, args = null, bytes = null) => new Promise((resolve, reject) => {
    __listen(N.hostLater(what, w(JSON.stringify(args)), bytes), (kind, text, block) => { if (kind === 'fail') reject(new Error(text)); else resolve({ value: text ? JSON.parse(text) : null, bytes: block }); });
  });

  /* PDFs. pdf.js is slow in this engine and fast in the page, so the page reads them, in a worker of its own (reader.mjs). The bytes go
     once; a page is then asked for by its number. Also used from the thread that reads study files. */
  const bytesOf = b => (b instanceof Uint8Array ? b : new Uint8Array(b));
  Object.defineProperty(globalThis, '__pages', { value: {
    read: async buffer => (await later('pdf', { op: 'read' }, bytesOf(buffer))).value,
    pdfjs: { getDocument: ({ data }) => ({ promise: (async () => {
      const { doc } = (await later('pdf', { op: 'open' }, bytesOf(data))).value;
      return {
        async getPage(n) {
          const base = (await later('pdf', { op: 'size', doc, page: n })).value;
          return { getViewport: ({ scale }) => ({ width: base.width * scale, height: base.height * scale, scale }), cleanup() {},
            render: ({ canvas, viewport }) => ({ promise: later('pdf', { op: 'draw', doc, page: n, scale: viewport.scale }).then(r => { canvas.drawn = { done: r.bytes }; }) }) };
        },
        destroy: async () => { await later('pdf', { op: 'close', doc }); },
      };
    })() }) },
  } });

  let made = null;
  function electron() {
    const app = new Emitter(); const handlers = new Map(); const schemes = new Map(); const moved = {}; let isReady = false; let leaving = false;
    const pathOf = name => moved[name] || now('path', name);
    const leave = code => { if (leaving) return; leaving = true; try { app.emit('before-quit', {}); app.emit('will-quit', {}); } catch (e) { console.error('quit', e); } N.exit(code); };
    Object.assign(app, {
      isPackaged: now('packaged'), getVersion: () => now('version'), getPath: pathOf, setPath: (name, p) => { moved[name] = p; now('path-set', [name, p]); },
      commandLine: { appendSwitch() {} }, // the browser half is locked in Rust, before the rules run (host.rs, LOCKED)
requestSingleInstanceLock: () => now('lock', pathOf('userData')), isReady: () => isReady, whenReady: () => Promise.resolve().then(() => { isReady = true; }),
      quit: () => { setImmediate(() => leave(0)); }, exit: code => { leaving = true; N.exit(code || 0); }, relaunch: () => { now('relaunch'); },
    });

    // ── the window and its page
    const frame = {}; let open = null;
    class WebContents extends Emitter {
      mainFrame = frame; #url = ''; getURL() { return this.#url; } setURL(u) { this.#url = u; } isDestroyed() { return !open; }
      send(channel, ...args) { if (open) { const { text, block } = __codec.pack(args); if (block.length) throw new Error('Bytes cannot be sent this way.'); N.host('send', w(JSON.stringify([channel, text]))); } }
      reload() { now('reload'); } setAudioMuted(on) { now('mute', on); }
      setWindowOpenHandler() {} setWebRTCIPHandlingPolicy() {} // the window refuses new windows and calls between browsers by itself (host.rs)
    }
    class BrowserWindow extends Emitter {
      static getAllWindows() { return open ? [open] : []; } webContents = new WebContents();
      constructor(o) {
        super(); open = this; now('window', { width: o.width, height: o.height, minWidth: o.minWidth, minHeight: o.minHeight, title: o.title, color: o.backgroundColor });
        app.emit('browser-window-created', {}, this);
      }
      loadFile(file) { this.webContents.setURL(__modules.url.pathToFileURL(file).href); }
      isDestroyed() { return open !== this; } isMinimized() { return now('is', 'minimized'); } isMaximized() { return now('is', 'maximized'); }
      restore() { now('do', 'restore'); } show() { now('do', 'show'); } showInactive() { now('do', 'show-behind'); } focus() { now('do', 'focus'); } minimize() { now('do', 'minimize'); } maximize() { now('do', 'maximize'); } unmaximize() { now('do', 'unmaximize'); }
      setBackgroundColor(color) { now('color', color); } setIgnoreMouseEvents(on) { now('no-mouse', on); } setFocusable(on) { now('focusable', on); }
      close() { if (open !== this) return; this.emit('close', {}); open = null; now('do', 'close'); this.emit('closed'); app.emit('window-all-closed'); }
    }
    let shown = false;
    __onSignal('page-ready', () => { if (open && !shown) { shown = true; open.emit('ready-to-show'); } });
    __onSignal('maximized', text => { if (open) open.emit(text === 'true' ? 'maximize' : 'unmaximize'); });
    __onSignal('page-gone', text => { if (open) open.webContents.emit('render-process-gone', {}, { reason: text }); });
    __onSignal('close', () => { if (open) open.close(); else app.quit(); });
    __onSignal('second-instance', () => app.emit('second-instance', {}, [], ''));

    /* A dropped file comes as its name and bytes. It is put in a folder of its own, so that the rules find a path as always. */
    const fs = __modules.fs;
    const place = (file, placed) => {
      if (!(file.bytes instanceof Uint8Array)) throw new Error('Files must be 25 MB or smaller.'); // the page leaves the bytes of a larger one out
      const dir = path.join(pathOf('temp'), `perflw-drop-${Buffer.over(N.random(8)).toString('hex')}`); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); placed.push(dir);
      const to = path.join(dir, path.basename(String(file.__perflwFile)) || 'file'); fs.writeFileSync(to, file.bytes); return to;
    };

    // ── what the page asks. The window passes on only its own page's requests, never those of a frame in it (main.rs).
    Object.defineProperty(globalThis, '__perflwAsk', { value: (id, channel, text, block) => {
      const begun = Date.now();
      const answer = v => { const out = __codec.pack(v); if (N.checks && Date.now() - begun > (__native.times ? -1 : 60)) { console.error(`slow: ${channel} ${Date.now() - begun} ms`); if (N.times) N.mark(`answered ${channel}`); }; N.reply(id, w(out.text), out.block.length ? out.block : null); };
      const failed = e => N.reply(id, w(JSON.stringify({ failed: String((e && e.message) || e) })), null);
      Promise.resolve().then(async () => {
        if (channel.startsWith('scheme:')) {
          const serve = schemes.get(channel.slice(7)); if (!serve) throw new Error('Nothing is served there.');
          const r = await serve({ url: text }); const body = await r.bytes();
          N.reply(id, w(JSON.stringify({ status: r.status, headers: [...r.headers] })), body.length ? body : null); return;
        }
        const handler = handlers.get(channel); if (!handler) throw new Error(`No handler registered for '${channel}'`);
        if (!open) throw new Error('The window is closed.');
        const args = __codec.unpack(text, block, u8 => Buffer.over(u8)); const placed = []; // files dropped on the page, for as long as they are read
        try { answer({ value: await handler({ sender: open.webContents, senderFrame: frame }, ...args.map(a => (a && a.__perflwFile !== undefined ? place(a, placed) : a))) }); }
        finally { for (const dir of placed) fs.rmSync(dir, { recursive: true, force: true }); }
      }).catch(failed);
    } });

    // ── pictures, secrets, dialogs, and the rest of the computer
    class Picture {
      #data; #size; #to; constructor(data, size, to) { this.#data = data; this.#size = size; this.#to = to || null; }
      isEmpty() { return !this.#size.width; } getSize() { return { ...(this.#to || this.#size) }; }
      resize({ width, height }) { const s = this.#to || this.#size; const k = width ? width / s.width : height / s.height; return new Picture(this.#data, this.#size, { width: Math.max(1, Math.round(width || s.width * k)), height: Math.max(1, Math.round(height || s.height * k)) }); }
      #out(kind, quality) { const s = this.#to || this.#size; return Buffer.over(N.pictureResize(this.#data, s.width, s.height, kind, quality, false)); }
      toJPEG(quality) { return this.#out('jpg', quality); } toPNG() { return this.#out('png', 0); }
    }
    const nativeImage = { createFromBuffer(b) { try { const [width, height] = N.pictureSize(bytesOf(b)); return new Picture(bytesOf(b), { width, height }); } catch { return new Picture(null, { width: 0, height: 0 }); } } };
    const safeStorage = { isEncryptionAvailable: () => N.secretsReady(), encryptString: text => Buffer.over(N.encrypt(w(text))), decryptString: b => N.decrypt(bytesOf(b)) };
    const dialog = {
      showOpenDialog: async (_window, o) => { const { value } = await later('open-dialog', { title: o.title || '', folder: o.properties.includes('openDirectory'), filters: o.filters || [] }); return { canceled: !value, filePaths: value ? [value] : [] }; },
      showMessageBox: async (_window, o) => ({ response: (await later('message', { type: o.type, buttons: o.buttons, defaultId: o.defaultId || 0, cancelId: o.cancelId || 0, title: o.title || '', message: o.message || '', detail: o.detail || '' })).value }),
      showErrorBox: (title, message) => { now('error-box', [title, message]); },
    };
    const said = fn => async what => { try { await later(fn, String(what)); return ''; } catch (e) { return e.message; } };
    const shell = { openPath: said('open-path'), openExternal: async url => { const problem = await said('open-link')(url); if (problem) throw new Error(problem); } };
    const defaultSession = { setSpellCheckerLanguages() {}, setSpellCheckerEnabled() {}, setPermissionRequestHandler() {}, webRequest: { onBeforeRequest() {} } }; // host.rs locks the browser half
    return {
      app, BrowserWindow, Menu: { setApplicationMenu() {} }, ipcMain: { handle: (channel, fn) => { if (handlers.has(channel)) throw new Error(`Attempted to register a second handler for '${channel}'`); handlers.set(channel, fn); } },
      dialog, safeStorage, nativeImage, protocol: { registerSchemesAsPrivileged() {}, handle: (scheme, fn) => schemes.set(scheme, fn) }, session: { defaultSession }, shell, clipboard: { writeText: text => { now('copy', text); } },
    };
  }
  globalThis.__electron = () => { if (!N.window || N.inWorker) throw new Error('There is no window.'); return (made = made || electron()); };
}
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
