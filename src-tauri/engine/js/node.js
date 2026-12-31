/* The parts of Node that the rules of Perflw ask for by name (`require('node:fs')` …), on top of the doors in Rust. */
globalThis.__modules = (() => {
  'use strict';
  const N = __native; const w = __whole; const path = __path;
  const bad = (name, message, Type = TypeError) => { const e = new Type(message); e.code = name; return e; };
  const at = p => { if (p instanceof URL) return fileURLToPath(p); if (typeof p !== 'string') throw bad('ERR_INVALID_ARG_TYPE', `The "path" argument must be of type string or an instance of Buffer or URL. Received ${p === undefined ? 'undefined' : typeof p}`); if (p.includes('\0')) throw bad('ERR_INVALID_ARG_VALUE', 'The argument \'path\' must be a string without null bytes.'); return w(p); };
  const opts = o => (typeof o === 'string' ? { encoding: o } : o || {});
  const load = v => (typeof v === 'string' ? w(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : w(v));
  const mine = b => Buffer.over(b); // bytes from Rust, as a Buffer

  // ── files
  class Stats { constructor(s) { this.size = s.size; this.mode = s.mode; this.mtimeMs = s.mtimeMs; this.mtime = new Date(s.mtimeMs); Object.defineProperty(this, 'kind', { value: s.kind }); } isFile() { return this.kind === 'file'; } isDirectory() { return this.kind === 'dir'; } isSymbolicLink() { return this.kind === 'link'; } }
  class Dirent { constructor(name, kind, parent) { this.name = name; this.parentPath = parent; this.path = parent; Object.defineProperty(this, 'kind', { value: kind }); } isFile() { return this.kind === 'file'; } isDirectory() { return this.kind === 'dir'; } isSymbolicLink() { return this.kind === 'link'; } }
  const look = (p, o, follow) => { try { return new Stats(N.stat(at(p), follow)); } catch (e) { if (o && o.throwIfNoEntry === false && e.code === 'ENOENT') return undefined; throw e; } };
  function copyTree(from, to, o) {
    const s = fs.lstatSync(from);
    if (s.isDirectory()) { if (!o.recursive) throw bad('ERR_FS_EISDIR', `Recursive option not enabled, cannot copy a directory: cp returned EISDIR (${from} is a directory (not copied)) ${from}`, Error); fs.mkdirSync(to, { recursive: true }); for (const name of fs.readdirSync(from)) copyTree(path.join(from, name), path.join(to, name), o); return; }
    if (o.filter && !o.filter(from, to)) return;
    if (fs.existsSync(to)) { if (o.errorOnExist && o.force === false) throw bad('ERR_FS_CP_EEXIST', `Target already exists: ${to}`, Error); if (o.force === false) return; }
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to);
  }
  const fs = {
    constants: { COPYFILE_EXCL: 1, F_OK: 0, R_OK: 4, W_OK: 2 },
    readFileSync(p, o) { const e = opts(o).encoding; if (e && /^utf-?8$/i.test(e)) return N.readText(at(p)); const b = mine(N.read(at(p))); return e ? b.toString(e) : b; },
    writeFileSync(p, v, o) { const { encoding, mode = 0o666, flag = 'w' } = opts(o); N.write(at(p), typeof v === 'string' && encoding && !/^utf-?8$/i.test(encoding) ? Buffer.from(v, encoding) : load(v), flag, mode); },
    appendFileSync(p, v, o) { fs.writeFileSync(p, v, { ...opts(o), flag: 'a' }); },
    statSync: (p, o) => look(p, o, true), lstatSync: (p, o) => look(p, o, false),
    existsSync(p) { try { return N.exists(at(p)); } catch { return false; } }, accessSync(p) { N.stat(at(p), true); },
    mkdirSync(p, o) { const { recursive = false, mode = 0o777 } = typeof o === 'object' && o ? o : {}; const made = N.mkdir(at(p), recursive, mode); return made == null ? undefined : made; },
    mkdtempSync(prefix) { for (;;) { const p = at(prefix) + Buffer.from(N.random(3)).toString('hex'); try { N.mkdir(p, false, 0o700); return p; } catch (e) { if (e.code !== 'EEXIST') throw e; } } },
    readdirSync(p, o) { const rows = N.list(at(p)); return opts(o).withFileTypes ? rows.map(([name, kind]) => new Dirent(name, kind, p)) : rows.map(r => r[0]); },
    unlinkSync: p => N.unlink(at(p)), rmdirSync: p => N.rmdir(at(p)), rmSync: (p, o = {}) => N.rm(at(p), Boolean(o.recursive), Boolean(o.force)), renameSync: (a, b) => N.rename(at(a), at(b)),
    copyFileSync: (a, b, mode = 0) => N.copyFile(at(a), at(b), Boolean(mode & 1)), realpathSync: p => N.realPath(at(p)), cpSync(a, b, o = {}) { copyTree(at(a), at(b), { force: true, ...o }); },
    truncateSync(p, n = 0) { const b = fs.readFileSync(p); const out = Buffer.alloc(n); b.copy(out, 0, 0, Math.min(n, b.length)); fs.writeFileSync(p, out); },
  };
  fs.realpathSync.native = fs.realpathSync;
  fs.promises = { constants: fs.constants };
  for (const name of ['readFile', 'writeFile', 'appendFile', 'stat', 'lstat', 'access', 'mkdir', 'mkdtemp', 'readdir', 'unlink', 'rmdir', 'rm', 'rename', 'copyFile', 'realpath']) {
    fs.promises[name] = async (...args) => fs[`${name}Sync`](...args);
    fs[name] = (...args) => { const done = args.pop(); let value; try { value = fs[`${name}Sync`](...args); } catch (e) { queueMicrotask(() => done(e)); return; } setImmediate(() => done(null, value)); };
  }
  fs.promises.cp = async (from, to, o = {}) => { // a large folder, one file at a time, so the pages get their answers in between
    const all = { force: true, ...o }; const one = async (a, b) => { if (all.filter && !await all.filter(a, b)) return; if (fs.lstatSync(a).isDirectory()) { if (!all.recursive) throw bad('ERR_FS_EISDIR', `Recursive option not enabled, cannot copy a directory: cp returned EISDIR ${a}`, Error); fs.mkdirSync(b, { recursive: true }); for (const name of fs.readdirSync(a)) await one(path.join(a, name), path.join(b, name)); } else { copyTree(a, b, { ...all, filter: undefined }); await new Promise(r => { setImmediate(r); }); } };
    await one(at(from), at(to));
  };

  // ── addresses of files
  const pathToFileURL = p => { let s = path.resolve(p); if (N.platform === 'win32') s = `/${s.replace(/\\/g, '/')}`; return new URL(`file://${encodeURI(s).replace(/[?#]/g, encodeURIComponent)}`); };
  const fileURLToPath = u => { const p = decodeURIComponent(new URL(String(u)).pathname); return N.platform === 'win32' ? p.replace(/^\//, '').replace(/\//g, '\\') : p; };

  // ── encryption
  class Hash { #parts = []; update(v, e) { this.#parts.push(typeof v === 'string' ? Buffer.from(v, e) : v); return this; } digest(e) { const b = mine(N.sha256(load(this.#parts.length === 1 ? this.#parts[0] : Buffer.concat(this.#parts)))); return e ? b.toString(e) : b; } }
  const crypto = {
    randomBytes: n => mine(N.random(n)), createHash(name) { if (String(name).toLowerCase() !== 'sha256') throw new Error('Digest method not supported'); return new Hash(); },
    randomUUID() { const b = mine(N.random(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = b.toString('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; },
    randomInt(a, b) { if (b === undefined) { b = a; a = 0; } return a + (mine(N.random(6)).readUIntBE(0, 6) % (b - a)); },
    scryptSync(password, salt, length, { N: cost = 16384, r = 8, p = 1 } = {}) { return mine(N.scrypt(load(password), load(salt), length, cost, r, p)); },
    timingSafeEqual(a, b) { if (a.length !== b.length) throw bad('ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH', 'Input buffers must have the same byte length', RangeError); let d = 0; for (let i = 0; i < a.length; i += 1) d |= a[i] ^ b[i]; return d === 0; },
  };
  const zlib = { inflateRawSync: (b, o = {}) => mine(N.inflate(load(b), true, o.maxOutputLength || 0)), inflateSync: (b, o = {}) => mine(N.inflate(load(b), false, o.maxOutputLength || 0)), deflateRawSync: b => mine(N.deflate(load(b), true)), deflateSync: b => mine(N.deflate(load(b), false)) };

  // ── databases (node:sqlite)
  const lost = new FinalizationRegistry(sid => N.dbFinalize(sid));
  class StatementSync {
    #id; #big = false; constructor(id, sql) { this.#id = id; this.sourceSQL = sql; lost.register(this, id); }
    #args(args) { const named = args.length && args[0] !== null && typeof args[0] === 'object' && !ArrayBuffer.isView(args[0]) ? args[0] : null; const list = (named ? args.slice(1) : args).map((v, i) => this.#fit(v, i + 1)); return [named && Object.fromEntries(Object.entries(named).map(([k, v]) => [k, this.#fit(v, k)])), list]; }
    #fit(v, where) { if (typeof v === 'string') return w(v); if (v === null || typeof v === 'number' || typeof v === 'bigint') return v; if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength); throw bad('ERR_INVALID_ARG_TYPE', `Provided value cannot be bound to SQLite parameter ${where}.`); }
    run(...args) { const [changes, lastInsertRowid] = N.dbRun(this.#id, ...this.#args(args)); return this.#big ? { changes: BigInt(changes), lastInsertRowid: BigInt(lastInsertRowid) } : { changes, lastInsertRowid }; }
    get(...args) { return N.dbRows(this.#id, ...this.#args(args), true, this.#big)[0]; } all(...args) { return N.dbRows(this.#id, ...this.#args(args), false, this.#big); } *iterate(...args) { yield* this.all(...args); }
    columns() { return N.dbNames(this.#id).map(name => ({ name })); } setReadBigInts(v) { this.#big = Boolean(v); }
  }
  class DatabaseSync {
    #id = null; #file; #o; constructor(file, o = {}) { this.#file = file; this.#o = o; if (o.open !== false) this.open(); }
    get isOpen() { return this.#id !== null; } get isTransaction() { return N.dbBusy(this.#here()); } #here() { if (this.#id === null) throw bad('ERR_INVALID_STATE', 'database is not open', Error); return this.#id; }
    open() { if (this.#id !== null) throw bad('ERR_INVALID_STATE', 'database is already open', Error); this.#id = N.dbOpen(at(this.#file), Boolean(this.#o.readOnly), this.#o.enableForeignKeyConstraints !== false); }
    close() { N.dbClose(this.#here()); this.#id = null; } exec(sql) { N.dbExec(this.#here(), w(sql)); } prepare(sql) { return new StatementSync(N.dbPrepare(this.#here(), w(sql)), sql); }
  }

  // ── other programs
  class Emitter {
    #on = new Map(); on(name, fn) { this.#on.set(name, [...(this.#on.get(name) || []), fn]); return this; } addListener(name, fn) { return this.on(name, fn); }
    once(name, fn) { const one = (...a) => { this.off(name, one); fn(...a); }; one.listener = fn; return this.on(name, one); } off(name, fn) { this.#on.set(name, (this.#on.get(name) || []).filter(f => f !== fn && f.listener !== fn)); return this; } removeListener(name, fn) { return this.off(name, fn); } removeAllListeners(name) { if (name) this.#on.delete(name); else this.#on.clear(); return this; }
    emit(name, ...a) { const list = this.#on.get(name) || []; if (!list.length && name === 'error') throw a[0]; for (const fn of [...list]) fn.apply(this, a); return list.length > 0; } listenerCount(name) { return (this.#on.get(name) || []).length; }
  }
  Emitter.EventEmitter = Emitter;
  const childProcess = {
    execFile(file, args, o, done) {
      if (typeof args === 'function') { done = args; args = []; o = {}; } else if (!Array.isArray(args)) { done = o; o = args; args = []; } if (typeof o === 'function') { done = o; o = {}; } o = o || {};
      const child = new Emitter(); const input = []; let id = null; let ended = false; let aborted = false; let command = file; let env = o.env;
      const cancel = () => { aborted = true; if (id !== null) N.stop(id); }; if (o.signal) { if (o.signal.aborted) aborted = true; else o.signal.addEventListener('abort', cancel, { once: true }); }
      child.stdin = Object.assign(new Emitter(), { write: t => { input.push(String(t)); return true; }, end: t => { if (t !== undefined) input.push(String(t)); ended = true; } }); child.kill = () => { cancel(); return true; };
      const finish = (error, out, err) => { if (o.signal) o.signal.removeEventListener('abort', cancel); if (error) Object.assign(error, { cmd: [file, ...args].join(' '), stdout: out, stderr: err }); if (done) done(error, out, err); child.emit('exit', error ? error.code : 0); child.emit('close', error ? error.code : 0); };
      const abortError = () => Object.assign(new Error('The operation was aborted'), { name: 'AbortError', code: 'ABORT_ERR' });
      setImmediate(() => { // what the caller writes to the program right after starting it goes along
        if (aborted) { finish(abortError(), '', ''); return; }
        id = N.run(w(JSON.stringify({ file: command, args: args.map(String), cwd: o.cwd, env, input: ended || input.length ? input.join('') : null, timeout: o.timeout || 0, maxBuffer: o.maxBuffer || 1024 * 1024 })));
        __listen(id, (_what, text) => {
          const r = JSON.parse(text); if (r.fail) { finish(Object.assign(new Error(r.fail.message), { code: r.fail.code, path: file, syscall: `spawn ${file}` }), '', ''); return; }
          if (r.aborted) finish(abortError(), r.out, r.err); else if (r.tooLong) finish(Object.assign(new RangeError('stdout maxBuffer length exceeded'), { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }), r.out, r.err);
          else if (r.killed || r.code !== 0) finish(Object.assign(new Error(`Command failed: ${[file, ...args].join(' ')}\n${r.err}`), { code: r.code, killed: r.killed, signal: r.killed ? 'SIGTERM' : null }), r.out, r.err); else finish(null, r.out, r.err);
        });
      });
      return child;
    },
  };

  // ── a second thread for heavy reading
  const encode = __codec.encoder(b => N.base64(b, false)); const decode = __codec.decoder(t => N.unbase64(t));
  class Worker extends Emitter {
    #id; #over = false; constructor(file) { super(); this.#id = N.worker(at(file)); __listen(this.#id, (what, text) => { if (what === 'message') { const m = JSON.parse(text); if (m.error) this.emit('error', new Error(m.error)); else this.emit('message', decode(m.value)); } else { this.#over = true; this.emit('exit', Number(text)); } }); }
    postMessage(v) { N.toWorker(this.#id, w(encode(v))); } ref() { N.keep(this.#id, true); return this; } unref() { N.keep(this.#id, false); return this; }
    terminate() { if (this.#over) return Promise.resolve(0); return new Promise(r => { this.once('exit', r); N.endWorker(this.#id); }); }
  }
  let port = null;
  const parentPort = () => { if (!port) { port = new Emitter(); port.postMessage = v => N.toParent(w(JSON.stringify({ value: encode(v) }))); __onSignal('message', text => port.emit('message', decode(text))); } return port; };
  const threads = { Worker, isMainThread: !N.inWorker, get parentPort() { return N.inWorker ? parentPort() : null; }, workerData: null };

  const os = { EOL: N.platform === 'win32' ? '\r\n' : '\n', platform: () => N.platform, tmpdir: () => (N.temp.length > 1 && !/^[A-Za-z]:\\$/.test(N.temp) ? N.temp.replace(/[\\/]$/, '') : N.temp), freemem: () => N.memory()[0], totalmem: () => N.memory()[1], homedir: () => N.env.USERPROFILE || N.env.HOME || '', cpus: () => [], arch: () => N.arch };
  const util = { inspect: v => __show(v, 1), format: (...a) => a.map(v => __show(v)).join(' '), promisify: fn => (...a) => new Promise((res, rej) => { fn(...a, (e, v) => (e ? rej(e) : res(v))); }), isDeepStrictEqual: (a, b) => __same(a, b) };

  const env = new Proxy(N.env, { get: (o, k) => { if (typeof k !== 'string') return undefined; if (k in o) return o[k]; if (N.platform !== 'win32') return undefined; const low = k.toLowerCase(); const real = Object.keys(o).find(x => x.toLowerCase() === low); return real && o[real]; }, set: (o, k, v) => { o[k] = String(v); return true; } });
  const hooks = new Emitter();
  globalThis.process = Object.assign(hooks, { platform: N.platform, arch: N.arch, pid: N.pid, argv: [N.exe, N.main, ...N.argv.slice(2)], env, execPath: N.exe, execArgv: [], version: 'v22.0.0', versions: { node: '22.0.0' }, exitCode: undefined, cwd: () => N.cwd, exit: code => { N.exit(code === undefined ? process.exitCode || 0 : code); throw __leave; }, nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)), uptime: () => N.clock() / 1000, hrtime: Object.assign(() => { const t = N.clock(); return [Math.floor(t / 1000), Math.floor((t % 1000) * 1e6)]; }, { bigint: () => BigInt(Math.round(N.clock() * 1e6)) }), memoryUsage: () => ({ rss: 0, heapUsed: 0 }), stdout: { write: t => { N.log(0, w(String(t).replace(/\n$/, ''))); return true; } }, stderr: { write: t => { N.log(1, w(String(t).replace(/\n$/, ''))); return true; } }, getBuiltinModule: name => all[String(name).replace(/^node:/, '')], emitWarning: m => N.log(1, w(String(m))) });
  Object.defineProperty(globalThis, '__leave', { value: { leave: true } }); globalThis.global = globalThis;
  Object.defineProperty(process, Symbol.toStringTag, { value: 'process' });
  let input = null; Object.defineProperty(process, 'stdin', { configurable: true, get() { // what the caller wrote to a skill script
    if (input) return input; input = new Emitter(); const on = input.on.bind(input); let begun = false; input.setEncoding = () => input; input.resume = () => input; input.isTTY = false;
    input.on = (name, fn) => { on(name, fn); if (!begun) { begun = true; __listen(N.input(), (_what, _text, bytes) => { if (bytes && bytes.length) input.emit('data', Buffer.over(bytes)); input.emit('end'); }); } return input; };
    input[Symbol.asyncIterator] = async function* () { const parts = []; await new Promise(r => { input.on('data', d => parts.push(d)); input.on('end', r); }); yield* parts; }; return input;
  } });
  const all = { fs, path, crypto, zlib, os, util, url: { URL, URLSearchParams, pathToFileURL, fileURLToPath }, sqlite: { DatabaseSync, StatementSync }, child_process: childProcess, worker_threads: threads, events: Emitter, 'fs/promises': fs.promises, 'timers/promises': { setTimeout: (ms, v) => new Promise(r => { setTimeout(r, ms, v); }) }, buffer: { Buffer }, process: globalThis.process, module: { createRequire: () => __require } };
  return all;
})();
