'use strict';
/* The account's own pictures (profile photo, banner, covers, pictures in projects, schedules and subjects).
   The interface gets a short address such as perflw-image://p/<file>?w=256 and the browser loads the picture when it is
   shown, at about the size it is shown in. A picture as text inside the page (a data URL of several MB) made every
   repaint slow, because the page is written anew each time and the full photo was decoded for a 28 px circle. */
const fs = require('node:fs');
const path = require('node:path');

const SCHEME = 'perflw-image';
const NAME = /^[a-f0-9]{32}\.(png|jpg|webp)$/;
const MAX_BYTES = 5 * 1024 * 1024;
/* Longest side in pixels, enough for a screen at 200 %. */
const SIZES = { avatar: 256, card: 640, wide: 2048 };
const mimeOf = name => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

/* `nativeImage` is Electron's; tests pass their own. */
function createPictures({ root, nativeImage }) {
  const folder = userId => path.join(root, 'profiles', userId);
  const fileOf = (userId, name) => path.join(folder(userId), name);

  /* The address of a stored picture, or null when the file is gone. */
  function url(userId, name, size = 'wide') {
    if (typeof name !== 'string' || !NAME.test(name)) return null;
    try { const { size: bytes } = fs.statSync(fileOf(userId, name)); if (bytes > MAX_BYTES) return null; } catch { return null; }
    return `${SCHEME}://p/${name}?w=${SIZES[size] || SIZES.wide}`;
  }

  /* { bytes, mime } for an address. A smaller copy is made once and kept next to the original in `small`. */
  function read(userId, address) {
    const at = new URL(address); const name = at.pathname.replace(/^\//, ''); const width = Number(at.searchParams.get('w'));
    if (at.host !== 'p' || !NAME.test(name)) return null;
    const file = fileOf(userId, name);
    if (!Object.values(SIZES).includes(width)) return { bytes: fs.readFileSync(file), mime: mimeOf(name) };
    const kind = name.endsWith('.jpg') ? 'jpg' : 'png'; const small = path.join(folder(userId), 'small', `${name.slice(0, 32)}-${width}.${kind}`);
    try { return { bytes: fs.readFileSync(small), mime: mimeOf(small) }; } catch { /* not made yet */ }
    const bytes = fs.readFileSync(file); const original = { bytes, mime: mimeOf(name) };
    try {
      const picture = nativeImage.createFromBuffer(bytes); const { width: w, height: h } = picture.getSize();
      if (picture.isEmpty() || Math.max(w, h) <= width) return original;
      const scaled = picture.resize({ ...(w >= h ? { width } : { height: width }), quality: 'good' });
      const out = kind === 'jpg' ? scaled.toJPEG(86) : scaled.toPNG();
      if (!out.length || out.length >= bytes.length) return original;
      fs.mkdirSync(path.dirname(small), { recursive: true, mode: 0o700 }); fs.writeFileSync(small, out, { mode: 0o600 });
      return { bytes: out, mime: mimeOf(small) };
    } catch { return original; } // the copy only saves time
  }

  /* Answers the browser's request for one picture of the signed-in account. */
  function respond(userId, address) {
    try {
      const picture = userId ? read(userId, address) : null;
      if (picture) return new Response(picture.bytes, { headers: { 'content-type': picture.mime, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    } catch { /* the file is gone */ }
    return new Response('', { status: 404 });
  }
  return { url, read, respond };
}

module.exports = { SCHEME, SIZES, createPictures };
