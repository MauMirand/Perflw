'use strict';
/* Perflw works without the internet (ADR-031): the one door for requests, and no file of the app that goes around it. What the
   running app tries to reach is read by test/offline-smoke.js. */
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const http = require('node:http');
const { isLocal, localFetch, lockApp, lockSession, lockPage } = require('../src/offline');

test('only this computer counts as here', () => {
  for (const here of ['http://localhost:11434', 'http://127.0.0.1:11434/api/tags', 'http://[::1]:1234/v1', 'https://localhost/v1', 'http://LOCALHOST:1/']) assert.equal(isLocal(here), true, here);
  for (const away of ['https://api.openai.com/v1', 'http://localhost.example.com', 'http://127.0.0.1.example.com', 'http://localhost@example.com/', 'http://192.168.1.5:1234', 'http://10.0.0.1', 'http://0.0.0.0:80', 'file:///etc/passwd', 'ftp://localhost', '//example.com', 'localhost:1234', '', null, undefined]) assert.equal(isLocal(away), false, String(away));
});

test('a request goes to this computer or not at all, and a local server cannot send it on', async t => {
  const asked = []; const ask = localFetch(async (url, init) => { asked.push([url, init]); return 'ok'; });
  await assert.rejects(ask('https://example.com/'), /works offline/); assert.equal(asked.length, 0);
  assert.equal(await ask('http://localhost:1/x', { method: 'POST' }), 'ok'); assert.deepEqual(asked, [['http://localhost:1/x', { method: 'POST', redirect: 'error' }]]);
  let reached = 0; const server = http.createServer((q, r) => { if (q.url === '/next') { reached += 1; r.end('there'); } else { r.writeHead(302, { location: '/next' }); r.end(); } });
  await new Promise(done => server.listen(0, '127.0.0.1', done)); t.after(() => { server.closeAllConnections(); server.close(); });
  await assert.rejects(localFetch()(`http://127.0.0.1:${server.address().port}/`)); assert.equal(reached, 0);
});

test('the browser half: names are not looked up, no web request, no call past the proxy, no dictionary download', () => {
  const switches = []; lockApp({ commandLine: { appendSwitch: (name, value) => switches.push([name, value]) } });
  assert.match(switches.find(([name]) => name === 'host-resolver-rules')[1], /^MAP \* ~NOTFOUND/); assert.match(switches.find(([name]) => name === 'proxy-server')[1], /^127\.0\.0\.1:/);
  let calls; lockPage({ setWebRTCIPHandlingPolicy: policy => { calls = policy; } }); assert.equal(calls, 'disable_non_proxied_udp');
  let spelling = true; let languages; let filter; let answer; lockSession({ setSpellCheckerEnabled: on => { spelling = on; }, setSpellCheckerLanguages: list => { languages = list; }, webRequest: { onBeforeRequest: (f, handler) => { filter = f; handler({ url: 'https://example.com' }, a => { answer = a; }); } } });
  assert.equal(spelling, false); assert.deepEqual(languages, [], 'a language would make Electron download its dictionary'); assert.deepEqual(answer, { cancel: true }); for (const scheme of ['http', 'https', 'ws', 'wss', 'ftp']) assert.ok(filter.urls.includes(`${scheme}://*/*`), scheme);
});

test('no other file of the app uses the network, and no page loads anything from outside', () => {
  const root = path.join(__dirname, '..', 'src'); const files = fs.readdirSync(root, { recursive: true }).map(String).filter(f => /\.(js|html|css)$/.test(f)); assert.ok(files.length > 100);
  const ways = [[/\bfetch\(/, 'fetch'], [/require\(['"](node:)?(https?|http2|net|tls|dns|dgram|undici|ws)(\/promises)?['"]\)/, 'a network module'], [/\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bWebTransport\b|\bRTCPeerConnection\b|sendBeacon/, 'a network object of the browser'],
    [/\bnet\.(request|fetch)\b|autoUpdater|crashReporter/, 'a network part of Electron'], [/@import\s+(url\()?['"]?https?:|url\(['"]?https?:|(src|href)=["']https?:/, 'something from a website']];
  const found = []; for (const f of files) if (f !== 'offline.js') { const text = fs.readFileSync(path.join(root, f), 'utf8'); for (const [pattern, what] of ways) if (pattern.test(text)) found.push(`${f}: ${what} (${pattern.exec(text)[0]})`); }
  assert.deepEqual(found, []);
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8'); assert.match(main, /offline\.lockApp\(app\)/); assert.match(main, /offline\.lockPage\(window\.webContents\)/); assert.match(main, /offline\.lockSession\(session\.defaultSession\)/); assert.doesNotMatch(main, /fromPartition|partition:/, 'a second session would need the lock too');
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /default-src 'none'/);
});
