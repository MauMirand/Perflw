// PF-017: raw database, file-system and programming errors never reach the interface; messages written for people do.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { describeError, GENERIC, IN_USE, FULL } = require('../src/ipc-errors');

const caught = action => { try { action(); } catch (error) { return error; } throw new Error('expected an error'); };

test('messages written for people pass through unchanged', () => {
  for (const text of ['Give the timer a name.', '“EXAM” already exists in this subject.', 'Subject not found.', 'Only web links can be opened.'])
    assert.deepEqual(describeError(new Error(text)), { text, raw: false });
});

test('a plain-language message keeps its text even when it carries a file-system code (safe-file.js)', () => {
  const error = Object.assign(new Error('Your notes could not be saved because another program is using it.'), { code: 'EBUSY' });
  assert.equal(describeError(error).text, error.message);
});

test('file-system errors are replaced and never show the path', () => {
  const missing = caught(() => fs.readFileSync(path.join(os.tmpdir(), 'perflw-no-such-file')));
  assert.deepEqual(describeError(missing), { text: GENERIC, raw: true });
  const system = (code, words) => Object.assign(new Error(`${code}: ${words}, open 'C:\\Users\\someone\\file.db'`), { code });
  assert.equal(describeError(system('EBUSY', 'resource busy or locked')).text, IN_USE);
  assert.equal(describeError(system('EPERM', 'operation not permitted')).text, IN_USE);
  assert.equal(describeError(system('ENOSPC', 'no space left on device')).text, FULL);
  assert.equal(describeError(system('EMFILE', 'too many open files')).text, GENERIC);
});

test('database errors are replaced', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE t (id TEXT PRIMARY KEY); INSERT INTO t VALUES (\'a\')');
  assert.deepEqual(describeError(caught(() => db.exec("INSERT INTO t VALUES ('a')"))), { text: GENERIC, raw: true });
  assert.deepEqual(describeError(caught(() => db.prepare('SELECT nothing FROM nowhere'))), { text: GENERIC, raw: true });
  db.close();
});

test('programming errors and empty errors are replaced', () => {
  assert.equal(describeError(caught(() => undefined.imageName)).text, GENERIC);
  assert.equal(describeError(new Error('')).text, GENERIC);
  assert.equal(describeError(undefined).text, GENERIC);
});
