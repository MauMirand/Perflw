'use strict';
/* The only permission Perflw ever gives (ADR-039): the microphone, without the camera, to its own page. Pages made by an AI or by the
   student run in frames with no origin and never get it. The Tauri version has the same rule in system.rs. */
const mayListen = (permission, details, page) => {
  const d = details || {}; const types = d.mediaTypes; const from = String(d.requestingUrl || '').split(/[?#]/)[0];
  return permission === 'media' && d.isMainFrame === true && Array.isArray(types) && types.length === 1 && types[0] === 'audio' && Boolean(page) && from === page;
};
module.exports = { mayListen };
