'use strict';
/* Loaded before the app by test/offline-smoke.js (electron -r): writes every address the main process asks for or connects to into
   PERFLW_TEST_NET_LOG, one per line. The browser half of Electron keeps its own log (--log-net-log). */
const fs = require('node:fs'); const net = require('node:net'); const dns = require('node:dns'); const dgram = require('node:dgram');
const note = (kind, host) => fs.appendFileSync(process.env.PERFLW_TEST_NET_LOG, `${kind} ${host}\n`);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) { const [first, second] = Array.isArray(args[0]) ? args[0] : args; if (first && typeof first === 'object') { if (!first.path) note('connect', first.host || 'localhost'); } else if (typeof first === 'number') note('connect', typeof second === 'string' ? second : 'localhost'); return connect.apply(this, args); };
for (const name of ['lookup', 'resolve', 'resolve4', 'resolve6']) { const real = dns[name]; dns[name] = (host, ...rest) => { note('name', host); return real(host, ...rest); }; const later = dns.promises[name]; dns.promises[name] = (host, ...rest) => { note('name', host); return later(host, ...rest); }; }
const send = dgram.Socket.prototype.send; dgram.Socket.prototype.send = function (...args) { note('send', args.filter(a => typeof a === 'string').at(-1) || 'localhost'); return send.apply(this, args); };
