/* What a browser or Node gives every script and the bare language does not: a console, timers, bytes, addresses, requests that can be
   cancelled. Only what the rules of Perflw use, with the same behavior. The work itself is done in Rust (__native). */
{
  const N = __native; const define = (name, value) => Object.defineProperty(globalThis, name, { value, writable: true, configurable: true, enumerable: false });
  const whole = text => { const s = String(text); return s.isWellFormed() ? s : s.toWellFormed(); }; // half an emoji cannot be written down
  define('__whole', whole);
  /* This engine compiles a pattern again for every `new RegExp(text)` and for every split by one; V8 remembers them. So does this. A copy
     of a pattern shares what was compiled and has its own lastIndex. */
  {
    const Plain = RegExp; const known = new Map();
    const make = (args, target) => {
      const [p, f] = args; const again = p instanceof Plain; if (target !== Kept || !(again || typeof p === 'string') || !(f === undefined ? !again : typeof f === 'string')) return Reflect.construct(Plain, args, target === Kept ? Plain : target);
      const key = `${f || ''}/${again ? p.source : p}`; let first = known.get(key); if (!first) { first = new Plain(p, f); if (known.size > 3000) known.clear(); known.set(key, first); } return new Plain(first);
    };
    const Kept = new Proxy(Plain, { construct: (_o, args, target) => make(args, target), apply: (_o, _this, args) => (args[0] instanceof Plain && args[1] === undefined ? args[0] : make(args, Kept)) });
    Object.defineProperty(Plain.prototype, 'constructor', { value: Kept, writable: true, configurable: true }); define('RegExp', Kept);
  }

  // ── language: sorting and numbers as Chromium has them
  String.prototype.localeCompare = function (that, _locales, options) { return N.compare(whole(this), whole(that), Boolean(options && (options.sensitivity === 'base'))); };
  Number.prototype.toLocaleString = function () {
    const n = Number(this); if (Number.isNaN(n)) return 'NaN'; if (!Number.isFinite(n)) return n < 0 ? '-∞' : '∞';
    let [int, part = ''] = Math.abs(n) >= 1e21 ? [BigInt(Math.abs(n)).toString()] : Math.abs(n).toFixed(3).split('.');
    part = part.replace(/0+$/, ''); int = int.replace(/\B(?=(\d{3})+$)/g, ',');
    return `${n < 0 || Object.is(n, -0) ? '-' : ''}${int}${part ? `.${part}` : ''}`;
  };

  // Waiting a moment for a file that another program holds (safe-file.js).
  const wait = Atomics.wait; Atomics.wait = function (view, at, value, ms) { if (Atomics.load(view, at) !== value) return 'not-equal'; if (Number.isFinite(ms)) { N.sleep(ms); return 'timed-out'; } return wait.call(Atomics, view, at, value, ms); };

  define('navigator', { platform: N.platform === 'win32' ? 'Win32' : 'Linux x86_64', userAgent: 'Perflw', language: 'en-US', languages: ['en-US'], hardwareConcurrency: 2 });

  // ── console
  function show(v, depth = 0, seen = new Set()) {
    if (typeof v === 'string') return depth ? `'${v}'` : v;
    if (typeof v === 'bigint') return `${v}n`; if (typeof v === 'function') return `[Function: ${v.name || 'anonymous'}]`;
    if (v === null || typeof v !== 'object') return Object.is(v, -0) ? '-0' : String(v);
    if (v instanceof Error) return `${v.name}: ${v.message}${v.stack ? `\n${v.stack}` : ''}${v.cause ? `\n[cause]: ${show(v.cause, depth + 1, seen)}` : ''}`;
    if (seen.has(v)) return '[Circular]'; if (depth > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
    seen.add(v); let out;
    if (v instanceof Date) out = Number.isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString(); else if (v instanceof RegExp) out = String(v);
    else if (ArrayBuffer.isView(v)) out = `<${v.constructor.name} ${v.byteLength}>`;
    else if (v instanceof Map) out = `Map(${v.size}) { ${[...v].map(([a, b]) => `${show(a, depth + 1, seen)} => ${show(b, depth + 1, seen)}`).join(', ')} }`;
    else if (v instanceof Set) out = `Set(${v.size}) { ${[...v].map(a => show(a, depth + 1, seen)).join(', ')} }`;
    else if (Array.isArray(v)) out = v.length ? `[ ${v.slice(0, 100).map(a => show(a, depth + 1, seen)).join(', ')}${v.length > 100 ? ', …' : ''} ]` : '[]';
    else { const keys = Object.keys(v); out = keys.length ? `{ ${keys.map(k => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${show(v[k], depth + 1, seen)}`).join(', ')} }` : '{}'; }
    seen.delete(v); return out;
  }
  define('__show', show);
  const say = level => (...args) => { let first = args[0]; if (typeof first === 'string' && /%[sdj]/.test(first) && args.length > 1) { args = args.slice(1); first = first.replace(/%[sdj]/g, m => (args.length ? (m === '%j' ? JSON.stringify(args.shift()) : show(args.shift())) : m)); args.unshift(first); } N.log(level, whole(args.map(a => show(a)).join(' '))); };
  define('console', { log: say(0), info: say(0), debug: say(0), warn: say(1), error: say(1), trace: say(1), table: say(0) });

  // ── time
  const timers = new Map();
  class Timer {
    constructor(id) { this.id = id; } unref() { N.keep(this.id, false); return this; } ref() { N.keep(this.id, true); return this; }
    hasRef() { return timers.has(this.id); } close() { clear(this); return this; } [Symbol.toPrimitive]() { return this.id; }
  }
  const start = (fn, ms, args, every) => {
    if (typeof fn !== 'function') { const e = new TypeError('The "callback" argument must be of type function.'); e.code = 'ERR_INVALID_ARG_TYPE'; throw e; }
    const id = N.id(); let wait = Number(ms); if (!(wait >= 1 && wait <= 2147483647)) wait = 1;
    timers.set(id, { fn, args, every: every ? wait : 0 }); N.timer(id, wait); return new Timer(id);
  };
  const clear = timer => { const id = timer instanceof Timer ? timer.id : Number(timer); if (timers.delete(id)) N.clear(id); };
  define('__perflwTimer', id => { const t = timers.get(id); if (!t) return; if (t.every) N.timer(id, t.every); else timers.delete(id); t.fn(...t.args); });
  define('setTimeout', (fn, ms, ...args) => start(fn, ms, args, false)); define('setInterval', (fn, ms, ...args) => start(fn, ms, args, true));
  define('setImmediate', (fn, ...args) => { const id = N.id(); timers.set(id, { fn, args, every: 0 }); N.timer(id, 0); return new Timer(id); });
  define('clearTimeout', clear); define('clearInterval', clear); define('clearImmediate', clear);
  define('queueMicrotask', fn => { Promise.resolve().then(fn); });
  const began = Date.now() - N.clock(); define('performance', { now: () => N.clock(), timeOrigin: began, mark() {}, measure() {} });

  // ── events and cancelling
  class Event { constructor(type, more = {}) { this.type = type; this.defaultPrevented = false; Object.assign(this, more); } preventDefault() { this.defaultPrevented = true; } }
  class EventTarget {
    #on = new Map();
    addEventListener(type, fn, options) { if (!fn) return; const list = this.#on.get(type) || []; if (!list.some(l => l.fn === fn)) list.push({ fn, once: Boolean(options && options.once) }); this.#on.set(type, list); if (options && options.signal) options.signal.addEventListener('abort', () => this.removeEventListener(type, fn)); }
    removeEventListener(type, fn) { this.#on.set(type, (this.#on.get(type) || []).filter(l => l.fn !== fn)); }
    dispatchEvent(event) { event.target = this; const own = this[`on${event.type}`]; if (typeof own === 'function') own.call(this, event); for (const l of [...(this.#on.get(event.type) || [])]) { if (l.once) this.removeEventListener(event.type, l.fn); if (typeof l.fn === 'function') l.fn.call(this, event); else l.fn.handleEvent(event); } return !event.defaultPrevented; }
  }
  class DOMException extends Error { constructor(message = '', name = 'Error') { super(message); Object.defineProperty(this, 'name', { value: name, configurable: true }); this.code = { AbortError: 20, TimeoutError: 23, DataCloneError: 25 }[name] || 0; } }
  const key = Symbol('inside');
  class AbortSignal extends EventTarget {
    constructor(k) { super(); if (k !== key) throw new TypeError('Illegal constructor'); this.aborted = false; this.reason = undefined; }
    throwIfAborted() { if (this.aborted) throw this.reason; }
    static abort(reason) { const s = new AbortSignal(key); end(s, reason); return s; }
    static timeout(ms) { const s = new AbortSignal(key); setTimeout(() => end(s, new DOMException('The operation was aborted due to timeout', 'TimeoutError')), ms).unref(); return s; }
    static any(list) { const s = new AbortSignal(key); for (const one of list) { if (one.aborted) { end(s, one.reason); break; } one.addEventListener('abort', () => end(s, one.reason), { once: true }); } return s; }
  }
  const end = (signal, reason) => { if (signal.aborted) return; signal.aborted = true; signal.reason = reason === undefined ? new DOMException('This operation was aborted', 'AbortError') : reason; signal.dispatchEvent(new Event('abort')); };
  class AbortController { signal = new AbortSignal(key); abort(reason) { end(this.signal, reason); } }
  Object.entries({ Event, EventTarget, DOMException, AbortSignal, AbortController }).forEach(([k, v]) => define(k, v));

  // ── bytes
  const code = (name, message, Type = TypeError) => { const e = new Type(message); e.code = name; return e; };
  const latin = b => { let out = ''; for (let i = 0; i < b.length; i += 8192) out += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return out; };
  const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
  const kind = e => { const k = String(e || 'utf8').toLowerCase(); const known = { utf8: 'utf8', 'utf-8': 'utf8', latin1: 'latin1', binary: 'latin1', ascii: 'ascii', hex: 'hex', base64: 'base64', base64url: 'base64url', utf16le: 'utf16le', 'utf-16le': 'utf16le', ucs2: 'utf16le', 'ucs-2': 'utf16le' }[k]; if (!known) throw code('ERR_UNKNOWN_ENCODING', `Unknown encoding: ${e}`); return known; };
  function bytesOf(text, encoding) {
    switch (kind(encoding)) {
      case 'utf8': return N.utf8(whole(text));
      case 'base64': case 'base64url': return N.unbase64(whole(text));
      case 'hex': { const n = text.length >> 1; const out = new Uint8Array(n); for (let i = 0; i < n; i += 1) { const pair = text.slice(i * 2, i * 2 + 2); if (!/^[0-9a-f]{2}$/i.test(pair)) return out.slice(0, i); out[i] = parseInt(pair, 16); } return out; }
      case 'utf16le': { const out = new Uint8Array(text.length * 2); for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); out[i * 2] = c & 255; out[i * 2 + 1] = c >> 8; } return out; }
      default: { const out = new Uint8Array(text.length); for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i); return out; }
    }
  }
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  class Buffer extends Uint8Array {
    static from(value, second, length) {
      if (typeof value === 'string') return Buffer.over(bytesOf(value, second));
      if (value instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer)) return new Buffer(value, second || 0, length === undefined ? value.byteLength - (second || 0) : length);
      if (value && value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
      if (ArrayBuffer.isView(value) || Array.isArray(value) || (value && typeof value.length === 'number')) { const out = new Buffer(value.length); out.set(value); return out; }
      throw code('ERR_INVALID_ARG_TYPE', 'The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object.');
    }
    static over(b) { return new Buffer(b.buffer, b.byteOffset, b.byteLength); }
    static alloc(n, fill, encoding) { const out = new Buffer(n); return fill === undefined ? out : out.fill(fill, 0, n, encoding); }
    static allocUnsafe(n) { return new Buffer(n); }
    static isBuffer(v) { return v instanceof Buffer; } static isEncoding(e) { try { kind(e); return true; } catch { return false; } }
    static byteLength(v, encoding) { return typeof v === 'string' ? (kind(encoding) === 'utf8' ? N.utf8Length(whole(v)) : bytesOf(v, encoding).length) : v.byteLength; }
    static concat(list, total = list.reduce((n, b) => n + b.length, 0)) { const out = new Buffer(total); let at = 0; for (const b of list) { if (at >= total) break; const piece = at + b.length > total ? b.subarray(0, total - at) : b; out.set(piece, at); at += piece.length; } return out; }
    static compare(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i += 1) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return Math.sign(a.length - b.length); }
    static get [Symbol.species]() { return Buffer; }
    toString(encoding, from = 0, to = this.length) {
      const b = from > 0 || to < this.length ? this.subarray(Math.max(0, from), Math.max(from, to)) : this;
      switch (kind(encoding)) {
        case 'utf8': return N.text(b); case 'base64': return N.base64(b, false); case 'base64url': return N.base64(b, true);
        case 'hex': { let out = ''; for (let i = 0; i < b.length; i += 1) out += HEX[b[i]]; return out; }
        case 'utf16le': { let out = ''; for (let i = 0; i + 1 < b.length; i += 2) out += String.fromCharCode(b[i] | (b[i + 1] << 8)); return out; }
        case 'ascii': return latin(b.map(x => x & 127)); default: return latin(b);
      }
    }
    swap16() { if (this.length % 2) throw code('ERR_INVALID_BUFFER_SIZE', 'Buffer size must be a multiple of 16-bits', RangeError); for (let i = 0; i < this.length; i += 2) [this[i], this[i + 1]] = [this[i + 1], this[i]]; return this; }
    toJSON() { return { type: 'Buffer', data: Array.from(this) }; }
    equals(that) { return this.length === that.length && Buffer.compare(this, that) === 0; } compare(that) { return Buffer.compare(this, that); }
    slice(from, to) { return this.subarray(from, to); }
    write(text, at = 0, length, encoding) { if (typeof at === 'string') { encoding = at; at = 0; length = undefined; } else if (typeof length === 'string') { encoding = length; length = undefined; } const b = bytesOf(text, encoding); const n = Math.min(b.length, this.length - at, length === undefined ? Infinity : length); this.set(b.subarray(0, n), at); return n; }
    copy(to, at = 0, from = 0, end = this.length) { const n = Math.min(end - from, to.length - at); to.set(this.subarray(from, from + n), at); return n; }
    fill(v, from = 0, to = this.length, encoding) { if (typeof v === 'string') { const b = bytesOf(v, encoding); if (b.length) for (let i = from; i < to; i += 1) this[i] = b[(i - from) % b.length]; return this; } return super.fill(v, from, to); }
    #find(v, at, back, encoding) {
      if (typeof v === 'number') return back ? super.lastIndexOf(v, at) : super.indexOf(v, at);
      const b = typeof v === 'string' ? bytesOf(v, encoding) : v; const last = this.length - b.length; if (at < 0) at += this.length;
      const hit = i => { for (let k = 0; k < b.length; k += 1) if (this[i + k] !== b[k]) return false; return true; };
      if (back) { for (let i = Math.min(last, at); i >= 0; i -= 1) if (this[i] === b[0] && hit(i)) return i; return -1; }
      for (let i = Math.max(0, at); i <= last; i += 1) if (hit(i)) return i; return -1;
    }
    indexOf(v, at = 0, encoding) { return this.#find(v, at, false, encoding); } lastIndexOf(v, at = this.length, encoding) { return this.#find(v, at, true, encoding); }
    includes(v, at = 0, encoding) { return this.indexOf(v, at, encoding) !== -1; }
    readUIntLE(at, n) { this.#room(at, n); let v = 0; for (let i = n - 1; i >= 0; i -= 1) v = v * 256 + this[at + i]; return v; }
    readUIntBE(at, n) { this.#room(at, n); let v = 0; for (let i = 0; i < n; i += 1) v = v * 256 + this[at + i]; return v; }
    #room(at, n) { if (!Number.isInteger(at) || at < 0 || at + n > this.length) throw code('ERR_OUT_OF_RANGE', `The value of "offset" is out of range. It must be >= 0 and <= ${this.length - n}. Received ${at}`, RangeError); }
    static {
      for (const [name, method, n] of [['UInt8', 'Uint8', 1], ['Int8', 'Int8', 1], ['UInt16', 'Uint16', 2], ['Int16', 'Int16', 2], ['UInt32', 'Uint32', 4], ['Int32', 'Int32', 4], ['Float', 'Float32', 4], ['Double', 'Float64', 8]]) {
        for (const end of n === 1 ? [''] : ['LE', 'BE']) {
          Buffer.prototype[`read${name}${end}`] = function (at = 0) { this.#room(at, n); return view(this)[`get${method}`](at, end === 'LE'); };
          Buffer.prototype[`write${name}${end}`] = function (v, at = 0) { this.#room(at, n); view(this)[`set${method}`](at, v, end === 'LE'); return at + n; };
        }
      }
      for (const k of Object.getOwnPropertyNames(Buffer.prototype)) if (k.includes('UInt')) Object.defineProperty(Buffer.prototype, k.replace('UInt', 'Uint'), { value: Buffer.prototype[k], configurable: true, writable: true });
    }
  }
  define('Buffer', Buffer);
  define('btoa', text => N.base64(bytesOf(String(text), 'latin1'), false)); define('atob', text => latin(N.unbase64(String(text))));
  const asBytes = v => (v === undefined ? new Uint8Array(0) : v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
  define('TextEncoder', class TextEncoder { encoding = 'utf-8'; encode(text = '') { return N.utf8(whole(text)); } });
  define('TextDecoder', class TextDecoder {
    #left = new Uint8Array(0); #fatal; #kind; #begun = false; #keepMark;
    constructor(label = 'utf-8', { fatal = false, ignoreBOM = false } = {}) { this.#kind = /^utf-?16/i.test(label) ? (/be$/i.test(label) ? 'utf16be' : 'utf16le') : /^(latin1|iso-8859-1|windows-1252|ascii)$/i.test(label) ? 'latin1' : 'utf8'; this.encoding = { utf8: 'utf-8', utf16le: 'utf-16le', utf16be: 'utf-16be', latin1: 'windows-1252' }[this.#kind]; this.#fatal = fatal; this.#keepMark = ignoreBOM; }
    decode(input, { stream = false } = {}) {
      let b = asBytes(input); if (this.#left.length) { const all = new Uint8Array(this.#left.length + b.length); all.set(this.#left); all.set(b, this.#left.length); b = all; this.#left = new Uint8Array(0); }
      let text;
      if (this.#kind === 'utf8') {
        if (stream) { // a letter that is cut in half waits for its other bytes
          let cut = b.length; for (let back = 1; back <= Math.min(3, b.length); back += 1) { const c = b[b.length - back]; if ((c & 0xc0) === 0x80) continue; const need = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 1; if (need > back) cut = b.length - back; break; }
          this.#left = b.slice(cut); b = b.subarray(0, cut);
        }
        if (this.#fatal && !N.isUtf8(b)) throw code('ERR_ENCODING_INVALID_ENCODED_DATA', 'The encoded data was not valid for encoding utf-8'); text = N.text(b);
      } else if (this.#kind === 'latin1') { const high = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ'; text = latin(b).replace(/[\x80-\x9f]/g, c => high[c.charCodeAt(0) - 128]); }
      else { if (stream && b.length % 2) { this.#left = b.slice(-1); b = b.subarray(0, -1); } text = ''; const swap = this.#kind === 'utf16be' ? 1 : 0; for (let i = 0; i + 1 < b.length; i += 2) text += String.fromCharCode(b[i + swap] | (b[i + 1 - swap] << 8)); text = text.toWellFormed(); }
      if (!this.#begun && text) { this.#begun = true; if (!this.#keepMark && text.charCodeAt(0) === 0xfeff) text = text.slice(1); } if (!stream) this.#begun = false;
      return text;
    }
  });

  // ── copies of values
  define('structuredClone', value => {
    const done = new Map(); const copy = v => {
      if (typeof v === 'function' || typeof v === 'symbol') throw new DOMException(`${String(v)} could not be cloned.`, 'DataCloneError'); if (v === null || typeof v !== 'object') return v; if (done.has(v)) return done.get(v);
      let out; if (v instanceof Date) out = new Date(v.getTime()); else if (v instanceof RegExp) out = new RegExp(v.source, v.flags); else if (v instanceof ArrayBuffer) out = v.slice(0); else if (ArrayBuffer.isView(v)) out = v instanceof DataView ? new DataView(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)) : new (v instanceof Buffer ? Uint8Array : v.constructor)(v);
      else if (v instanceof Map) { out = new Map(); done.set(v, out); for (const [a, b] of v) out.set(copy(a), copy(b)); } else if (v instanceof Set) { out = new Set(); done.set(v, out); for (const a of v) out.add(copy(a)); }
      else if (v instanceof Error) { out = new (globalThis[v.name] || Error)(v.message); if (v.stack) Object.defineProperty(out, 'stack', { value: v.stack, configurable: true, writable: true }); if (v.cause !== undefined) out.cause = copy(v.cause); }
      else { out = Array.isArray(v) ? new Array(v.length) : {}; done.set(v, out); for (const k of Object.keys(v)) out[k] = copy(v[k]); }
      done.set(v, out); return out;
    }; return copy(value);
  });

  // ── addresses
  class URLSearchParams {
    #list; constructor(init = '') { this.#list = Array.isArray(init) ? init.map(([a, b]) => [String(a), String(b)]) : init instanceof URLSearchParams ? [...init] : typeof init === 'object' && init ? Object.entries(init).map(([a, b]) => [a, String(b)]) : N.url(`http://x/?${whole(init).replace(/^\?/, '').replaceAll('#', '%23')}`).query; }
    get(name) { const hit = this.#list.find(p => p[0] === name); return hit ? hit[1] : null; } getAll(name) { return this.#list.filter(p => p[0] === name).map(p => p[1]); } has(name) { return this.#list.some(p => p[0] === name); }
    append(a, b) { this.#list.push([String(a), String(b)]); } set(a, b) { const at = this.#list.findIndex(p => p[0] === a); this.#list = this.#list.filter((p, i) => p[0] !== a || i === at); if (at >= 0) this.#list[at][1] = String(b); else this.append(a, b); } delete(a) { this.#list = this.#list.filter(p => p[0] !== a); }
    toString() { const e = s => encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()~]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`); return this.#list.map(([a, b]) => `${e(a)}=${e(b)}`).join('&'); }
    *[Symbol.iterator]() { for (const p of this.#list) yield [...p]; } entries() { return this[Symbol.iterator](); } forEach(fn) { for (const [a, b] of this) fn(b, a, this); }
  }
  class URL {
    constructor(text, base) { try { Object.assign(this, N.url(whole(text), base === undefined ? undefined : whole(base))); } catch { const e = code('ERR_INVALID_URL', 'Invalid URL'); e.input = String(text); throw e; } this.host = this.port ? `${this.hostname}:${this.port}` : this.hostname; Object.defineProperty(this, 'searchParams', { value: new URLSearchParams(this.query), enumerable: true }); delete this.query; }
    toString() { return this.href; } toJSON() { return this.href; } static canParse(text, base) { try { new URL(text, base); return true; } catch { return false; } } // eslint-disable-line no-new
  }
  define('URL', URL); define('URLSearchParams', URLSearchParams);

  // ── news about work that goes on beside the rules
  const listeners = new Map();
  define('__listen', (id, fn) => { listeners.set(id, fn); return id; });
  define('__perflwNews', (id, what, text, bytes, last) => { const fn = listeners.get(id); if (last) listeners.delete(id); if (fn) fn(what, text, bytes, last); });
  const signals = new Map(); define('__onSignal', (name, fn) => signals.set(name, fn));
  define('__perflwSignal', (name, text) => { const fn = signals.get(name); if (fn) fn(text); });

  // ── requests to the local AI
  class Headers {
    #map = new Map(); constructor(init) { if (init) for (const [a, b] of (Array.isArray(init) || init instanceof Headers ? init : Object.entries(init))) this.append(a, b); }
    append(a, b) { const k = String(a).toLowerCase(); this.#map.set(k, this.#map.has(k) ? `${this.#map.get(k)}, ${b}` : String(b)); } set(a, b) { this.#map.set(String(a).toLowerCase(), String(b)); } get(a) { return this.#map.get(String(a).toLowerCase()) ?? null; } has(a) { return this.#map.has(String(a).toLowerCase()); } delete(a) { this.#map.delete(String(a).toLowerCase()); }
    [Symbol.iterator]() { return this.#map.entries(); } entries() { return this.#map.entries(); } forEach(fn) { this.#map.forEach((b, a) => fn(b, a, this)); }
  }
  /* A body that arrives in pieces. */
  class Stream {
    #parts = []; #ended = false; #failed = null; #waiting = null; #cancel; locked = false; constructor(cancel) { this.#cancel = cancel; }
    push(b) { this.#parts.push(b); this.#wake(); } end() { this.#ended = true; this.#wake(); } fail(e) { this.#failed = e; this.#wake(); } #wake() { const w = this.#waiting; this.#waiting = null; if (w) w(); }
    async #next() { for (;;) { if (this.#failed) throw this.#failed; if (this.#parts.length) return { done: false, value: this.#parts.shift() }; if (this.#ended) return { done: true, value: undefined }; await new Promise(r => { this.#waiting = r; }); } }
    getReader() { if (this.locked) throw new TypeError('ReadableStream is locked'); this.locked = true; return { read: () => this.#next(), cancel: async () => { this.#cancel(); }, releaseLock: () => { this.locked = false; } }; }
    async cancel() { this.#cancel(); }
    [Symbol.asyncIterator]() { this.locked = true; return { next: () => this.#next(), return: async () => { this.#cancel(); return { done: true, value: undefined }; }, [Symbol.asyncIterator]() { return this; } }; }
  }
  class Response {
    #used = false; #body;
    constructor(body = null, { status = 200, statusText = '', headers } = {}) { this.status = status; this.statusText = statusText; this.headers = new Headers(headers); this.ok = status >= 200 && status < 300; this.redirected = false; this.type = 'default'; this.url = ''; if (body instanceof Stream || (body && typeof body[Symbol.asyncIterator] === 'function')) this.#body = body; else if (body !== null && body !== undefined) { const s = new Stream(() => {}); s.push(typeof body === 'string' ? N.utf8(whole(body)) : asBytes(body)); s.end(); this.#body = s; if (typeof body === 'string' && !this.headers.has('content-type')) this.headers.set('content-type', 'text/plain;charset=UTF-8'); } else this.#body = null; }
    get body() { return this.#body; } get bodyUsed() { return this.#used || Boolean(this.#body && this.#body.locked); }
    async bytes() { if (this.bodyUsed) throw new TypeError('Body is unusable: Body has already been read'); this.#used = true; const parts = []; if (this.#body) for await (const p of this.#body) parts.push(p); return Buffer.concat(parts); }
    async arrayBuffer() { const b = await this.bytes(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } async text() { return new TextDecoder().decode(await this.bytes()); } async json() { return JSON.parse(await this.text()); }
    static json(value, init) { return new Response(JSON.stringify(value), { ...init, headers: { 'content-type': 'application/json', ...(init && init.headers) } }); }
  }
  define('fetch', (address, init = {}) => new Promise((resolve, reject) => {
    const signal = init.signal || null; if (signal && signal.aborted) { reject(signal.reason); return; }
    let href; try { href = new URL(String(address)).href; } catch (cause) { reject(Object.assign(new TypeError(`Failed to parse URL from ${address}`), { cause })); return; }
    const headers = Object.fromEntries(new Headers(init.headers)); if (typeof init.body === 'string' && !headers['content-type']) headers['content-type'] = 'text/plain;charset=UTF-8';
    let stream = null; let over = false; const failed = cause => Object.assign(new TypeError('fetch failed'), { cause });
    if (N.checks) __checks.reaches(href);
    const id = N.fetch(whole(JSON.stringify({ url: href, method: String(init.method || 'GET').toUpperCase(), headers })), init.body == null ? null : typeof init.body === 'string' ? whole(init.body) : asBytes(init.body));
    const cancel = () => { if (!over) { over = true; N.stop(id); } };
    const onAbort = () => { if (over) return; cancel(); if (stream) stream.fail(signal.reason); else reject(signal.reason); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true }); const loose = () => { over = true; if (signal) signal.removeEventListener('abort', onAbort); };
    __listen(id, (what, text, bytes) => {
      if (over) return;
      if (what === 'head') {
        const head = JSON.parse(text);
        if ([301, 302, 303, 307, 308].includes(head.status)) { cancel(); loose(); reject(failed(new Error('unexpected redirect'))); return; } // offline.js asks for this: never on to another address
        stream = new Stream(cancel); const answer = new Response([204, 304].includes(head.status) ? null : stream, { status: head.status, statusText: head.reason, headers: head.headers }); answer.url = href; resolve(answer);
      } else if (what === 'data') stream.push(bytes);
      else if (what === 'end') { loose(); if (stream) stream.end(); }
      else { loose(); const f = JSON.parse(text); const cause = Object.assign(new Error(f.message), { code: f.code }); if (stream) stream.fail(Object.assign(new TypeError('terminated'), { cause })); else reject(failed(cause)); }
    });
  }));
  Object.entries({ Headers, Response, ReadableStream: Stream }).forEach(([k, v]) => define(k, v));
}
