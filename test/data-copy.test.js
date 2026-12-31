'use strict';
/* A copy of all data and the way back (ADR-035), with real databases in throwaway folders. */
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createAuth, ACCOUNT_MIGRATIONS } = require('../src/auth'); const { createWorkspace, WORKSPACE_MIGRATIONS } = require('../src/workspace');
const { saveCopy, checkCopy, stageCopy, applyPending, PENDING, LABEL } = require('../src/data-copy');
const newest = { 'accounts.sqlite': ACCOUNT_MIGRATIONS.length, 'workspace.sqlite': WORKSPACE_MIGRATIONS.length }; const PASS = 'First-password-1';

function place(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-copy-')); t.after(() => fs.rmSync(base, { recursive: true, force: true })); const root = path.join(base, 'data'); const into = path.join(base, 'stick'); fs.mkdirSync(into);
  const open = () => { const auth = createAuth(root); const work = createWorkspace(root); return { auth, work, copies: { 'accounts.sqlite': auth.copyTo, 'workspace.sqlite': work.copyTo }, close: () => { work.close(); auth.close(); } }; };
  return { base, root, into, open, file: path.join(root, 'learning-files', 'u1', 'notes.txt'), names: u => { const o = open(); try { return o.work.listProjects(u).map(p => p.name); } finally { o.close(); } } };
}
async function filled(t) {
  const p = place(t); const o = p.open(); const { token, user } = o.auth.register('ana@example.com', PASS, PASS); o.work.createProject(user.id, 'Before'); fs.mkdirSync(path.dirname(p.file), { recursive: true }); fs.writeFileSync(p.file, 'old');
  const copy = await saveCopy({ root: p.root, into: p.into, copies: o.copies, app: '1' });
  o.work.createProject(user.id, 'After'); fs.writeFileSync(p.file, 'new'); o.auth.changePassword(token, PASS, 'Second-password-2', 'Second-password-2'); o.close(); fs.writeFileSync(path.join(p.root, 'session.bin'), 'x'); return { ...p, copy, user };
}
const asItWas = (p, folder = p.root) => fs.readFileSync(path.join(folder, 'learning-files', 'u1', 'notes.txt'), 'utf8');

test('a copy comes back whole, and what was there before is kept', async t => {
  const p = await filled(t); assert.deepEqual(checkCopy(p.copy.folder, newest).accounts, ['ana@example.com']); await stageCopy({ root: p.root, folder: p.copy.folder, newest }); assert.equal(asItWas(p), 'new', 'nothing changes before the next start');
  const r = applyPending(p.root); assert.equal(r.restored, true); assert.deepEqual(p.names(p.user.id), ['Before']); assert.equal(asItWas(p), 'old'); assert.equal(asItWas(p, r.aside), 'new'); assert.equal(fs.existsSync(path.join(p.root, 'session.bin')), false); assert.equal(fs.existsSync(path.join(p.root, PENDING)), false);
  const auth = createAuth(p.root); try { assert.equal(auth.login('ana@example.com', PASS).user.email, 'ana@example.com', 'the password of that day'); } finally { auth.close(); }
  assert.equal(applyPending(p.root), null, 'only once'); assert.equal(checkCopy(p.copy.folder, newest).accounts.length, 1, 'the copy itself can be used again');
});
test('a copy names nobody as signed in', async t => {
  const p = await filled(t); const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(path.join(p.copy.folder, 'accounts.sqlite')); try { assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 0); } finally { db.close(); }
});
test('stopped at any move, it goes on at the next start or everything is back', async t => {
  const real = fs.renameSync; let moves = 0; const count = async () => { const p = await filled(t); await stageCopy({ root: p.root, folder: p.copy.folder, newest }); fs.renameSync = (...a) => { moves += 1; return real(...a); }; try { applyPending(p.root); } finally { fs.renameSync = real; } }; await count(); assert.ok(moves > 8);
  for (let stop = 1; stop <= moves; stop += 1) {
    const cut = await filled(t); await stageCopy({ root: cut.root, folder: cut.copy.folder, newest }); let n = 0; fs.renameSync = (...a) => { n += 1; if (n >= stop) { const e = new Error('the power went off'); e.code = 'EOFF'; throw e; } return real(...a); };
    try { try { applyPending(cut.root); } catch { /* not even the way back ran */ } } finally { fs.renameSync = real; }
    const next = applyPending(cut.root); if (next) assert.equal(next.restored, true); const names = cut.names(cut.user.id); assert.deepEqual([names.length, asItWas(cut)], names.length === 1 ? [1, 'old'] : [2, 'new'], `stopped at move ${stop}`);
    const once = await filled(t); await stageCopy({ root: once.root, folder: once.copy.folder, newest }); n = 0; fs.renameSync = (...a) => { n += 1; if (n === stop) { const e = new Error('held'); e.code = 'EOFF'; throw e; } return real(...a); }; let r; try { r = applyPending(once.root); } finally { fs.renameSync = real; }
    assert.equal(r.restored, false); assert.deepEqual([once.names(once.user.id).length, asItWas(once), fs.existsSync(path.join(once.root, 'session.bin'))], [2, 'new', true], `one failure at move ${stop}: everything is back`); assert.equal(applyPending(once.root), null);
  }
});
test('a folder that is no whole copy is refused, and nothing changes', async t => {
  const p = await filled(t); assert.throws(() => checkCopy(p.into, newest), /not a copy made by Perflw/); assert.throws(() => checkCopy(p.copy.folder, { ...newest, 'workspace.sqlite': 1 }), /newer Perflw/);
  const label = path.join(p.copy.folder, LABEL); const good = fs.readFileSync(label); fs.writeFileSync(label, JSON.stringify({ format: 99, made: new Date().toISOString() })); assert.throws(() => checkCopy(p.copy.folder, newest), /newer Perflw/); fs.writeFileSync(label, good);
  fs.writeFileSync(path.join(p.copy.folder, 'workspace.sqlite'), 'not a database'); await assert.rejects(stageCopy({ root: p.root, folder: p.copy.folder, newest }), /damaged/); assert.equal(fs.existsSync(path.join(p.root, PENDING)), false); assert.equal(applyPending(p.root), null);
});
test('a copy is not put into the data folder, and a failed one leaves nothing behind', async t => {
  const p = await filled(t); const o = p.open(); try {
    await assert.rejects(saveCopy({ root: p.root, into: path.join(p.root, 'learning-files'), copies: o.copies }), /outside/); const before = fs.readdirSync(p.into);
    await assert.rejects(saveCopy({ root: p.root, into: p.into, copies: { ...o.copies, 'workspace.sqlite': () => { throw new Error('held'); } } }), /held/); assert.deepEqual(fs.readdirSync(p.into), before);
    const now = new Date(2026, 11, 31, 9, 5); const a = await saveCopy({ root: p.root, into: p.into, copies: o.copies, now }); const b = await saveCopy({ root: p.root, into: p.into, copies: o.copies, now }); assert.deepEqual([a.name, b.name], ['Perflw copy 2026-12-31 09.05', 'Perflw copy 2026-12-31 09.05 (2)']);
  } finally { o.close(); }
});
test('the password changes only with the right old one, and other sign-ins end', t => {
  const p = place(t); const auth = createAuth(p.root); try { const { token } = auth.register('ana@example.com', PASS, PASS); const other = auth.login('ana@example.com', PASS).token; const next = 'Second-password-2';
  assert.throws(() => auth.changePassword(token, 'Wrong-password-1', next, next), /current password is not right/); assert.throws(() => auth.changePassword(token, PASS, 'short', 'short'), /12.128/); assert.throws(() => auth.changePassword(token, PASS, next, `${next}x`), /do not match/); assert.throws(() => auth.changePassword(token, PASS, PASS, PASS), /differs/); assert.throws(() => auth.changePassword('x', PASS, next, next), /expired/);
  assert.equal(auth.changePassword(token, PASS, next, next), true); assert.ok(auth.session(token)); assert.equal(auth.session(other), null); assert.throws(() => auth.login('ana@example.com', PASS), /Invalid/); assert.ok(auth.login('ana@example.com', next).token);
  for (let i = 0; i < 5; i += 1) assert.throws(() => auth.changePassword(token, 'Wrong-password-1', PASS, PASS), /not right/); assert.throws(() => auth.changePassword(token, next, PASS, PASS), /Too many/);
  } finally { auth.close(); } // before the folder goes: Windows deletes no open file
});
