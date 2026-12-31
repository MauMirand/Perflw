'use strict';
/* A copy of everything Perflw keeps on this computer, and the way back (ADR-035). No Electron, so it runs in the tests.

   saveCopy()      writes a new folder "Perflw copy <date> <time>" into a folder the student chose. The databases are copied while they are
                   open (VACUUM INTO gives one consistent moment); the files are copied beside them. Who is signed in is left out.
   checkCopy()     says what is in such a folder, or why it cannot be used. Reads only.
   stageCopy()     puts the chosen copy into <data>/restore-pending. Nothing of the present data is touched yet.
   applyPending()  runs at the next start, before any database is open: the present data moves into <data>/before-restore-<time>, the copy
                   takes its place. Nothing is deleted. It can be stopped at any moment and goes on at the next start: a part whose copy
                   is still in restore-pending is not done yet. If a part cannot be moved, everything goes back. */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { retryBusy } = require('./safe-file');

const FORMAT = 1; const LABEL = 'perflw-copy.json'; const PENDING = 'restore-pending'; const READY = 'ready.json';
const BASES = ['accounts.sqlite', 'workspace.sqlite']; const FOLDERS = ['learning-files', 'profiles', 'agent-ecosystem']; const PARTS = [...BASES, ...FOLDERS];
const fail = message => { throw new Error(message); };
const two = n => String(n).padStart(2, '0');
const dayAndTime = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}`;
const inside = (folder, other) => { const rel = path.relative(path.resolve(folder), path.resolve(other)); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
const plain = file => !fs.lstatSync(file).isSymbolicLink(); // a link would lead out of the copy
const free = file => { let to = file; for (let n = 2; fs.existsSync(to); n += 1) to = `${file} (${n})`; return to; };
const move = (from, to) => retryBusy(() => fs.renameSync(from, to));

/* The version of a database, after a look at whether it is whole. */
function versionOf(file, table) {
  let db; try {
    db = new DatabaseSync(file, { readOnly: true }); if (Object.values(db.prepare('PRAGMA quick_check').get())[0] !== 'ok') fail('damaged');
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) fail('not from Perflw'); return Number(db.prepare('PRAGMA user_version').get().user_version) || 0;
  } finally { if (db) db.close(); }
}

/* copies: { 'accounts.sqlite': file => …, 'workspace.sqlite': file => … }, each writes its open database to that file. */
async function saveCopy({ root, into, copies, app = '', now = new Date() }) {
  if (typeof into !== 'string' || !fs.existsSync(into) || !fs.statSync(into).isDirectory()) fail('Choose a folder for the copy.');
  if (inside(root, into)) fail('Choose a folder outside of the data folder of Perflw, such as a USB stick or Documents.');
  const folder = free(path.join(into, `Perflw copy ${dayAndTime(now)}`)); fs.mkdirSync(folder);
  try {
    for (const base of BASES) copies[base](path.join(folder, base));
    const accounts = new DatabaseSync(path.join(folder, 'accounts.sqlite')); try { accounts.exec('DELETE FROM sessions; VACUUM;'); } finally { accounts.close(); }
    for (const name of FOLDERS) { const from = path.join(root, name); if (fs.existsSync(from)) await fs.promises.cp(from, path.join(folder, name), { recursive: true, filter: file => plain(file) && !file.endsWith('.tmp') }); else fs.mkdirSync(path.join(folder, name)); }
    // The label comes last: a folder without it was not finished and is not taken back.
    fs.writeFileSync(path.join(folder, LABEL), JSON.stringify({ format: FORMAT, app, made: now.toISOString() }, null, 2)); return { folder, name: path.basename(folder), made: now.toISOString() };
  } catch (error) { try { fs.rmSync(folder, { recursive: true, force: true }); } catch { /* the unfinished folder has no label, so it is never used */ } if (error.code === 'ENOSPC') fail('There is not enough room there for the copy. Nothing was changed.'); throw error; }
}

/* newest: { 'accounts.sqlite': 1, 'workspace.sqlite': 4 }, the versions this Perflw knows. */
function checkCopy(folder, newest) {
  let label; try { label = JSON.parse(fs.readFileSync(path.join(folder, LABEL), 'utf8')); } catch { fail('This folder is not a copy made by Perflw. Choose a folder whose name begins with “Perflw copy”.'); }
  if (!label || typeof label !== 'object' || !Number.isInteger(label.format) || !Number.isFinite(Date.parse(label.made))) fail('The label of this copy cannot be read, so it is not used.'); if (label.format > FORMAT) fail('This copy was made by a newer Perflw. Update Perflw first.');
  for (const [base, table] of [['accounts.sqlite', 'users'], ['workspace.sqlite', 'projects']]) { let version; try { if (!plain(path.join(folder, base))) fail('a link'); version = versionOf(path.join(folder, base), table); } catch { fail('This copy is damaged or not complete, so it is not used. Nothing was changed.'); } if (version > newest[base]) fail('This copy was made by a newer Perflw. Update Perflw first.'); }
  const db = new DatabaseSync(path.join(folder, 'accounts.sqlite'), { readOnly: true }); try { return { made: new Date(label.made).toISOString(), accounts: db.prepare('SELECT email FROM users ORDER BY email').all().map(r => r.email) }; } finally { db.close(); }
}

async function stageCopy({ root, folder, newest, now = new Date() }) {
  const about = checkCopy(folder, newest); if (inside(root, folder)) fail('Choose a copy outside of the data folder of Perflw.');
  const pending = path.join(root, PENDING); fs.rmSync(pending, { recursive: true, force: true }); fs.mkdirSync(pending, { recursive: true, mode: 0o700 });
  try {
    for (const name of PARTS) { const from = path.join(folder, name); if (fs.existsSync(from)) await fs.promises.cp(from, path.join(pending, name), { recursive: true, filter: plain }); else fs.mkdirSync(path.join(pending, name)); }
    checkCopy(folder, newest); for (const [base, table] of [['accounts.sqlite', 'users'], ['workspace.sqlite', 'projects']]) versionOf(path.join(pending, base), table); // what arrived is whole too
    const aside = path.basename(free(path.join(root, `before-restore-${now.toISOString().replace(/[-:.]/g, '')}`))); fs.writeFileSync(path.join(pending, READY), JSON.stringify({ aside, made: about.made })); return about;
  } catch (error) { try { fs.rmSync(pending, { recursive: true, force: true }); } catch { /* without ready.json it is never used */ } if (error.code === 'ENOSPC') fail('There is not enough room on this computer for the copy. Nothing was changed.'); throw error; }
}

/* → null (nothing waits), { restored: true, aside } or { restored: false, reason }: then the present data is as it was. */
function applyPending(root) {
  const pending = path.join(root, PENDING); const ready = path.join(pending, READY); if (!fs.existsSync(ready)) return null;
  let note; try { note = JSON.parse(fs.readFileSync(ready, 'utf8')); } catch { note = {}; } if (!/^before-restore-\w+( \(\d+\))?$/.test(note.aside)) { move(pending, free(path.join(root, 'restore-not-used'))); return { restored: false, reason: 'The copy that was waiting could not be read.' }; }
  const aside = path.join(root, note.aside); const has = file => fs.existsSync(file);
  /* Back to how it was, told from the folders alone, so it does not matter in which start a part was moved. */
  const back = () => { for (const name of PARTS) if (!has(path.join(pending, name)) && has(path.join(root, name))) move(path.join(root, name), path.join(pending, name)); if (has(aside)) { for (const name of fs.readdirSync(aside)) if (!has(path.join(root, name))) move(path.join(aside, name), path.join(root, name)); try { fs.rmdirSync(aside); } catch { /* not empty: it stays */ } } };
  try {
    fs.mkdirSync(aside, { recursive: true, mode: 0o700 });
    for (const name of PARTS) {
      const from = path.join(pending, name); if (!has(from)) continue; // done before a stop
      // The open pages of a database go along with it. The copy takes the place only when nothing is there any more.
      for (const own of BASES.includes(name) ? [`${name}-wal`, `${name}-shm`, name] : [name]) if (has(path.join(root, own))) move(path.join(root, own), path.join(aside, own)); move(from, path.join(root, name));
    }
    if (has(path.join(root, 'session.bin'))) move(path.join(root, 'session.bin'), path.join(aside, 'session.bin')); fs.unlinkSync(ready);
  } catch (error) { back(); try { move(pending, free(path.join(root, 'restore-not-used'))); } catch { fs.rmSync(ready, { force: true }); } return { restored: false, reason: error.message }; }
  try { fs.rmSync(pending, { recursive: true, force: true }); } catch { /* empty, and without ready.json it is never used */ } return { restored: true, aside, made: note.made };
}

module.exports = { saveCopy, checkCopy, stageCopy, applyPending, PARTS, LABEL, PENDING };
