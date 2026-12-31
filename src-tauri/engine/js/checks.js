/* Only for the project's own checks: node:test, node:assert/strict and a small web server that stands in for a local AI. */
globalThis.__checks = (() => {
  'use strict';
  const N = __native; if (!N.checks) return {};
  // ── the network of Node, as far as test/watch-net.js looks at it. The engine has one way out (net.rs); base.js tells it here.
  class Socket {} Socket.prototype.connect = () => {}; class DgramSocket {} DgramSocket.prototype.send = () => {};
  const names = { lookup() {}, resolve() {}, resolve4() {}, resolve6() {} };
  const watched = { net: { Socket }, dns: { ...names, promises: { ...names } }, dgram: { Socket: DgramSocket }, reaches: href => { const u = new URL(href); Socket.prototype.connect.call({}, { host: u.hostname, port: Number(u.port) || 80 }); } };
  // ── assert
  class AssertionError extends Error { constructor({ message, actual, expected, operator }) { super(message); this.name = 'AssertionError'; this.code = 'ERR_ASSERTION'; Object.assign(this, { actual, expected, operator }); } }
  const tag = v => Object.prototype.toString.call(v);
  function same(a, b, seen = []) {
    if (Object.is(a, b)) return true; if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) || tag(a) !== tag(b)) return false; if (seen.some(([x, y]) => x === a && y === b)) return true; const next = [...seen, [a, b]];
    if (a instanceof Date) { if (a.getTime() !== b.getTime() && !(Number.isNaN(a.getTime()) && Number.isNaN(b.getTime()))) return false; } else if (a instanceof RegExp) { if (String(a) !== String(b) || a.lastIndex !== b.lastIndex) return false; } else if (a instanceof Error) { if (a.message !== b.message || a.name !== b.name) return false; }
    else if (ArrayBuffer.isView(a)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i += 1) if (!Object.is(a[i], b[i])) return false; return true; }
    else if (a instanceof Set) { if (a.size !== b.size) return false; const left = [...b]; for (const x of a) { const i = left.findIndex(y => same(x, y, next)); if (i < 0) return false; left.splice(i, 1); } }
    else if (a instanceof Map) { if (a.size !== b.size) return false; const left = [...b]; for (const x of a) { const i = left.findIndex(y => same(x[0], y[0], next) && same(x[1], y[1], next)); if (i < 0) return false; left.splice(i, 1); } }
    if (Array.isArray(a) && a.length !== b.length) return false; const ka = Object.keys(a); const kb = Object.keys(b); return ka.length === kb.length && ka.every(k => Object.hasOwn(b, k) && same(a[k], b[k], next));
  }
  globalThis.__same = same;
  const cut = v => { const s = __show(v, 1); return s.length > 700 ? `${s.slice(0, 700)}…` : s; };
  const fail = (message, words, more = {}) => { if (message instanceof Error) throw message; throw new AssertionError({ message: message === undefined ? words : String(message), ...more }); };
  const fits = (e, want) => { if (want === undefined) return true; if (want instanceof RegExp) return want.test(String(e)); if (typeof want === 'function') { if (want.prototype !== undefined && e instanceof want) return true; if (Object.prototype.isPrototypeOf.call(Error, want)) return false; const r = want.call({}, e); if (r !== true) fail(undefined, `The validation function is expected to return "true". Received ${cut(r)}\nCaught error: ${e && e.stack}`); return true; } for (const k of Object.keys(want)) { if (want[k] instanceof RegExp && typeof e[k] === 'string' ? !want[k].test(e[k]) : !same(e[k], want[k])) return false; } return true; };
  const caught = (e, want, message) => { if (!fits(e, want)) { if (want instanceof RegExp || typeof want === 'object') fail(message, `The error does not match ${cut(want)}: ${e && e.stack ? `${e}\n${e.stack}` : cut(e)}`); throw e; } };
  const ok = (v, message) => { if (!v) fail(message, `The expression evaluated to a falsy value: ${cut(v)}`, { actual: v, expected: true, operator: '==' }); };
  const assert = Object.assign((v, m) => ok(v, m), {
    ok, AssertionError, fail: m => fail(m, 'Failed'), equal(a, b, m) { if (!Object.is(a, b)) fail(m, `Expected values to be strictly equal:\n${cut(a)} !== ${cut(b)}`, { actual: a, expected: b }); }, notEqual(a, b, m) { if (Object.is(a, b)) fail(m, `Expected "actual" to be strictly unequal to: ${cut(b)}`); },
    deepEqual(a, b, m) { if (!same(a, b)) fail(m, `Expected values to be strictly deep-equal:\n+ ${cut(a)}\n- ${cut(b)}`, { actual: a, expected: b }); }, notDeepEqual(a, b, m) { if (same(a, b)) fail(m, 'Expected "actual" not to be strictly deep-equal to "expected"'); },
    match(a, r, m) { if (typeof a !== 'string' || !r.test(a)) fail(m, `The input did not match the regular expression ${r}. Input: ${cut(a)}`); }, doesNotMatch(a, r, m) { if (typeof a !== 'string' || r.test(a)) fail(m, `The input was expected to not match the regular expression ${r}. Input: ${cut(a)}`); },
    throws(fn, want, m) { if (typeof want === 'string') { m = want; want = undefined; } let e; let threw = false; try { fn(); } catch (x) { e = x; threw = true; } if (!threw) fail(m, 'Missing expected exception.'); caught(e, want, m); }, doesNotThrow(fn) { fn(); },
    async rejects(p, want, m) { if (typeof want === 'string') { m = want; want = undefined; } let e; let threw = false; try { await (typeof p === 'function' ? p() : p); } catch (x) { e = x; threw = true; } if (!threw) fail(m, 'Missing expected rejection.'); caught(e, want, m); }, async doesNotReject(p) { await (typeof p === 'function' ? p() : p); }, ifError(e) { if (e != null) throw e; },
  });
  assert.strictEqual = assert.equal; assert.deepStrictEqual = assert.deepEqual; assert.notStrictEqual = assert.notEqual; assert.notDeepStrictEqual = assert.notDeepEqual; assert.strict = assert;

  // ── test: one after another, with t.after, t.skip and tests inside tests
  const waiting = []; let going = false; let told = false; const count = { pass: 0, fail: 0, skip: 0 };
  const parse = (name, o, fn) => { if (typeof name === 'function') return { name: name.name || 'test', o: {}, fn: name }; if (typeof o === 'function') return { name, o: {}, fn: o }; return { name, o: o || {}, fn }; };
  async function one({ name, o, fn }, indent = '') {
    if (o.skip || o.todo || !fn) { count.skip += 1; console.log(`${indent}- skip ${name}`); return true; }
    const after = indent ? [] : [...each.after]; let skipped = false; let inner = true; const begun = Date.now(); const stop = new AbortController();
    const t = { name, signal: stop.signal, after: f => { after.push(f); }, diagnostic: m => console.log(`${indent}  # ${m}`), skip: () => { skipped = true; }, test: async (...a) => { if (!await one(parse(...a), `${indent}  `)) inner = false; }, mock: { method: (obj, k, f) => { const old = obj[k]; const calls = []; obj[k] = function (...a) { calls.push({ arguments: a }); return (f || old).apply(this, a); }; obj[k].mock = { calls, restore: () => { obj[k] = old; } }; after.push(() => { obj[k] = old; }); return obj[k]; } } };
    let error = null; let limit; const tooLong = new Promise((_r, no) => { if (o.timeout) limit = setTimeout(() => no(new Error(`test timed out after ${o.timeout}ms`)), o.timeout); });
    try { if (!indent) for (const f of each.before) await f(t); await (fn.length > 1 ? new Promise((yes, no) => { fn(t, e => (e ? no(e) : yes())); }) : o.timeout ? Promise.race([fn(t), tooLong]) : fn(t)); if (!inner) throw new Error('a test inside failed'); } catch (e) { error = e || new Error('failed'); } clearTimeout(limit);
    for (const f of after) { try { await f(t); } catch (e) { error = error || e; } } stop.abort();
    if (error) { count.fail += 1; console.log(`${indent}✗ ${name} (${Date.now() - begun} ms)\n${__show(error)}`); process.exitCode = 1; } else if (skipped) { count.skip += 1; console.log(`${indent}- skip ${name}`); } else { count.pass += 1; if (N.env.PERFLW_CHECKS_ALL) console.log(`${indent}✓ ${name} (${Date.now() - begun} ms)`); } return !error;
  }
  let holding = null; const befores = []; const afters = []; const each = { before: [], after: [] };
  async function work() { for (const f of befores.splice(0)) await f(); while (waiting.length) { const next = waiting.shift(); next.done(await one(next)); } for (const f of afters.splice(0)) await f(); going = false; clearInterval(holding); }
  const test = (name, o, fn) => new Promise(done => { const job = parse(name, o, fn); waiting.push({ ...job, done }); if (!going) { going = true; holding = setInterval(() => {}, 1e6); queueMicrotask(() => { work().catch(__died); }); } });
  Object.assign(test, { test, it: test, describe: (_n, f) => f(), suite: (_n, f) => f(), before: f => { befores.push(f); }, after: f => { afters.push(f); }, beforeEach: f => { each.before.push(f); }, afterEach: f => { each.after.push(f); }, skip: (n, o, f) => test(n, { skip: true }, f || o), only: test }); test.default = test;
  const idle = () => { if (!told && (count.pass || count.fail || count.skip)) { told = true; console.log(`# pass ${count.pass} fail ${count.fail} skip ${count.skip}`); } return false; };

  // ── http.createServer
  function createServer(onRequest) {
    const Emitter = __modules.events; const server = new Emitter(); if (onRequest) server.on('request', onRequest); let id = null; let port = 0; const lines = new Map(); let bye = null;
    const REASON = { 200: 'OK', 204: 'No Content', 302: 'Found', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 429: 'Too Many Requests', 500: 'Internal Server Error', 503: 'Service Unavailable' };
    function answer(line, method) {
      const r = new Emitter(); const headers = new Map(); let sent = false; r.statusCode = 200; r.headersSent = false; r.writableEnded = false; r.destroyed = false; r.setHeader = (k, v) => { headers.set(String(k).toLowerCase(), String(v)); return r; }; r.getHeader = k => headers.get(k.toLowerCase());
      const head = () => { if (sent) return; sent = true; r.headersSent = true; if (!headers.has('content-length')) headers.set('transfer-encoding', 'chunked'); headers.set('connection', 'close'); N.lineWrite(line, `HTTP/1.1 ${r.statusCode} ${r.statusMessage || REASON[r.statusCode] || 'Status'}\r\n${[...headers].map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`); };
      const body = v => { const b = typeof v === 'string' ? Buffer.from(v) : v; if (!b.length || method === 'HEAD') return; if (headers.has('content-length')) N.lineWrite(line, new Uint8Array(b)); else N.lineWrite(line, new Uint8Array(Buffer.concat([Buffer.from(`${b.length.toString(16)}\r\n`), b, Buffer.from('\r\n')]))); };
      r.writeHead = (status, reason, more) => { r.statusCode = status; if (typeof reason === 'string') r.statusMessage = reason; else more = reason; for (const [k, v] of Object.entries(more || {})) r.setHeader(k, v); head(); return r; }; r.flushHeaders = head;
      r.write = v => { head(); body(v); return true; }; r.end = v => { if (r.writableEnded) return r; r.writableEnded = true; if (!sent && !headers.has('content-length')) headers.set('content-length', String(v === undefined ? 0 : Buffer.byteLength(v))); head(); if (v !== undefined) body(v); if (headers.has('transfer-encoding')) N.lineWrite(line, '0\r\n\r\n'); N.lineEnd(line); r.emit('finish'); return r; };
      r.destroy = () => { r.destroyed = true; N.lineEnd(line); return r; }; r.socket = { destroy: r.destroy }; return r;
    }
    function hear(line, bytes) {
      const c = lines.get(line) || { b: Buffer.alloc(0) }; lines.set(line, c); c.b = Buffer.concat([c.b, bytes]);
      if (!c.req) { const end = c.b.indexOf('\r\n\r\n'); if (end < 0) return; const [first, ...rest] = c.b.toString('latin1', 0, end).split('\r\n'); const [method, url] = first.split(' '); const Req = new Emitter(); Req.method = method; Req.url = url; Req.headers = Object.fromEntries(rest.map(l => [l.slice(0, l.indexOf(':')).toLowerCase(), l.slice(l.indexOf(':') + 1).trim()])); Req.setEncoding = () => Req; Req.resume = () => Req; Req[Symbol.asyncIterator] = async function* () { if (!c.whole) await new Promise(r => { Req.once('end', r); }); yield* c.whole; }; Req.socket = { destroy: () => N.lineEnd(line) }; Req.destroy = () => N.lineEnd(line); c.req = Req; c.b = c.b.subarray(end + 4); c.need = Number(Req.headers['content-length'] || 0); c.res = answer(line, method); server.emit('request', Req, c.res); }
      if (!c.whole && c.b.length >= c.need) { const b = c.b.subarray(0, c.need); queueMicrotask(() => { c.whole = b.length ? [b] : []; if (b.length) c.req.emit('data', b); c.req.emit('end'); }); }
    }
    server.listen = (p, host, done) => { if (typeof p === 'function') { done = p; p = 0; } if (typeof host === 'function') done = host; [id, port] = N.listen(p || 0); __listen(id, (what, text, bytes) => { const line = Number(text); if (what === 'line') hear(line, Buffer.over(bytes)); else if (what === 'gone') { const c = lines.get(line); lines.delete(line); if (c && c.req) { c.req.emit('close'); c.res.destroyed = true; c.res.emit('close'); c.req.emit('aborted'); } } else if (what === 'closed') { server.emit('close'); if (bye) bye(); } }); if (done) queueMicrotask(done); queueMicrotask(() => server.emit('listening')); return server; };
    server.address = () => ({ address: '127.0.0.1', family: 'IPv4', port }); server.close = done => { bye = done || null; N.stop(id); return server; }; server.closeAllConnections = () => { for (const line of lines.keys()) N.lineEnd(line); }; server.closeIdleConnections = () => {}; server.unref = () => { N.keep(id, false); return server; }; server.ref = () => server; server[Symbol.asyncDispose] = () => new Promise(r => { server.close(r); }); return server;
  }
  /* A picture of one color, for checks that need some picture file. */
  const blank = (width, height, shade = '#ffffff') => {
    const hex = /^#(..)(..)(..)$/.exec(shade.length === 4 ? shade.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : shade); const rgb = hex ? hex.slice(1).map(h => parseInt(h, 16)) : [255, 255, 255];
    const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
    const part = (name, data) => { const body = Buffer.concat([Buffer.from(name), data]); const out = Buffer.alloc(8 + body.length); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), out.length - 4); return out; };
    const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2; const row = Buffer.alloc(1 + width * 3); for (let i = 0; i < width; i += 1) row.set(rgb, 1 + i * 3);
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', Buffer.over(N.deflate(Buffer.concat(Array.from({ length: height }, () => row)), false))), part('IEND', Buffer.alloc(0))]);
  };
  return { ...watched, blank, test, assert, 'assert/strict': assert, http: { createServer }, idle };
})();
