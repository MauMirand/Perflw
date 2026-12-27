'use strict';
/* Perflw works without the internet (ADR-031). This file is the only place where the app may open a connection, and it knows one
   destination: this computer, where Ollama or another local AI app answers. test/offline.test.js fails when any other file of the app
   uses the network, and test/offline-smoke.js starts the app and reads what it tried to reach.

   Two halves, because the app has two: `localFetch` for the main process, the `lock…` functions for Electron's browser half. */
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const REFUSED = 'Perflw works offline and talks only to this computer.';

function isLocal(address) {
  let url; try { url = new URL(address); } catch { return false; }
  return (url.protocol === 'http:' || url.protocol === 'https:') && LOCAL.has(url.hostname);
}
/* fetch for this computer only. A local server may not pass the request on to another address either, so a redirect is an error. */
const localFetch = (fetchImpl = fetch) => async (address, init = {}) => {
  if (!isLocal(address)) throw new Error(REFUSED);
  return fetchImpl(address, { ...init, redirect: 'error' });
};

/* Before the app is ready. No name but this computer's own is ever looked up, and whatever still wants to leave is handed to a proxy
   that does not exist: a closed port of this computer. That also keeps Electron from asking the proxy of the system. */
const NOWHERE = '127.0.0.1:9';
function lockApp(app) {
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]');
  app.commandLine.appendSwitch('proxy-server', NOWHERE);
}
/* The page and everything in it: no web request at all (models are called by the main process), and no spelling dictionary, which
   Electron otherwise downloads from a Google server the first time a text field is used. */
function lockSession(session) {
  session.setSpellCheckerLanguages([]); session.setSpellCheckerEnabled(false);
  session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] }, (_details, callback) => callback({ cancel: true }));
}

/* A call between browsers (WebRTC) is no web request, so a generated visual could use one to get out. It may only go through the proxy. */
const lockPage = contents => contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');

module.exports = { isLocal, localFetch, lockApp, lockSession, lockPage, REFUSED };
