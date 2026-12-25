'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createPictures } = require('../src/pictures');

const NAME = `${'a'.repeat(32)}.jpg`;
/* Electron's nativeImage, as far as pictures.js uses it: the file says its size, a resized picture is 100 bytes. */
const native = { made: 0, createFromBuffer: bytes => { const [w, h] = bytes.toString('latin1').split(' ')[0].split('x').map(Number); return { isEmpty: () => !w, getSize: () => ({ width: w || 0, height: h || 0 }), resize: size => { native.made += 1; native.size = size; return { toJPEG: () => Buffer.alloc(100, 1), toPNG: () => Buffer.alloc(100, 2) }; } }; } };
function setup(t, text = '4000x3000 ') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-pictures-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'profiles', 'me'), { recursive: true }); fs.writeFileSync(path.join(root, 'profiles', 'me', NAME), text.padEnd(5000, 'x')); native.made = 0;
  return { root, pictures: createPictures({ root, nativeImage: native }) };
}

test('a picture is sent as an address, and only when its file is there', t => {
  const { pictures } = setup(t);
  assert.equal(pictures.url('me', NAME, 'avatar'), `perflw-image://p/${NAME}?w=256`);
  assert.equal(pictures.url('me', NAME, 'card'), `perflw-image://p/${NAME}?w=640`);
  assert.equal(pictures.url('me', NAME), `perflw-image://p/${NAME}?w=2048`);
  for (const name of [`${'b'.repeat(32)}.jpg`, '../me/secret.jpg', 'photo.jpg', null, undefined]) assert.equal(pictures.url('me', name, 'avatar'), null);
  assert.equal(pictures.url('other', NAME, 'avatar'), null, 'a picture belongs to one account');
});

test('the smaller copy is made once, in the size that was asked for', t => {
  const { root, pictures } = setup(t); const address = pictures.url('me', NAME, 'avatar');
  const first = pictures.read('me', address);
  assert.deepEqual([first.mime, first.bytes.length, native.size.width], ['image/jpeg', 100, 256]);
  assert.equal(pictures.read('me', address).bytes.length, 100); assert.equal(native.made, 1);
  assert.deepEqual(fs.readdirSync(path.join(root, 'profiles', 'me', 'small')), [`${'a'.repeat(32)}-256.jpg`]);
  assert.equal(fs.readFileSync(path.join(root, 'profiles', 'me', NAME)).length, 5000, 'the original stays as it is');
});

test('a small picture, and one that cannot be read as a picture, is served as it is', t => {
  for (const text of ['200x100 ', 'not a picture ']) { const { pictures } = setup(t, text); assert.equal(pictures.read('me', pictures.url('me', NAME, 'avatar')).bytes.length, 5000); assert.equal(native.made, 0); }
});

test('only pictures of the signed-in account are answered', async t => {
  const { root, pictures } = setup(t); fs.writeFileSync(path.join(root, 'profiles', 'secret.jpg'), 'no');
  const ok = pictures.respond('me', pictures.url('me', NAME, 'card')); assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'image/jpeg'); assert.equal((await ok.arrayBuffer()).byteLength, 100);
  for (const [user, address] of [[null, `perflw-image://p/${NAME}?w=256`], ['other', `perflw-image://p/${NAME}?w=256`], ['me', 'perflw-image://p/../secret.jpg'], ['me', 'perflw-image://p/%2e%2e%2fsecret.jpg'], ['me', `perflw-image://x/${NAME}`], ['me', 'nonsense']]) assert.equal(pictures.respond(user, address).status, 404, `${user} ${address}`);
});
