'use strict';
/* IPC handlers of the hands-on lab (ADR-038): which tasks are solved, how each one was left, and the boards the student wrote. Two JSON
   files per account, learning-files/<account>/hands.json and hands-own.json. Like the coding lab it is practice: nothing here touches
   the levels, the reviews or the days in a row.

   Registered by learning-ipc.js, which passes its own helpers. No Electron import, so it runs in the tests. */
const path = require('node:path');
const { ALL, KINDS, cleanBoard } = require('./hands-tasks');
const { writeFileAtomic, readJsonFile } = require('./safe-file');

const TASKS = new Map(ALL.map(t => [t.id, t]));
const MOST = 60; // boards per account
const fail = message => { throw new Error(message); };
const own = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

function registerHands({ on, dataDir, now }) {
  const fileOf = (u, name) => { if (!/^[\w-]{1,80}$/.test(String(u))) fail('Account not found.'); return path.join(dataDir, 'learning-files', String(u), name); };
  const boards = u => { const kept = own(readJsonFile(fileOf(u, 'hands-own.json'), null)).items; return (Array.isArray(kept) ? kept : []).map(cleanBoard).filter(Boolean).slice(0, MOST); };
  const keep = (u, items) => writeFileAtomic(fileOf(u, 'hands-own.json'), JSON.stringify({ version: 1, items }));
  function read(u) {
    const kept = own(readJsonFile(fileOf(u, 'hands.json'), null)); const left = {}; const done = {};
    for (const [id, state] of Object.entries(own(kept.left))) { const t = TASKS.get(id); const clean = t && KINDS[t.kind].clean(t, state); if (clean) left[id] = clean; }
    for (const [id, when] of Object.entries(own(kept.done))) if (TASKS.has(id) && typeof when === 'string') done[id] = when;
    return { version: 1, at: TASKS.has(kept.at) ? kept.at : '', done, left };
  }
  on('hands:get', [], u => ({ ...read(u), boards: boards(u) }));
  on('hands:save', ['id', 'state', 'done'], (u, a) => {
    const t = TASKS.get(a.id); if (!t) fail('This task is not in the lab.'); const state = KINDS[t.kind].clean(t, a.state); if (!state) fail('This cannot be kept: it is not complete.');
    const kept = read(u); kept.at = a.id; kept.left[a.id] = state; if (a.done === true && !kept.done[a.id]) kept.done[a.id] = new Date(now()).toISOString();
    writeFileAtomic(fileOf(u, 'hands.json'), JSON.stringify(kept)); return { done: Object.keys(kept.done).length, of: ALL.length };
  });
  on('hands:own', ['item'], (u, a) => {
    const item = cleanBoard(a.item); if (!item) fail('This board cannot be kept: it is too long or not complete.'); const items = boards(u); const at = items.findIndex(x => x.id === item.id);
    if (at >= 0) items[at] = item; else { if (items.length >= MOST) fail(`You have ${MOST} boards here. Delete one to make room.`); items.unshift(item); } keep(u, items); return item;
  });
  on('hands:ownRemove', ['id'], (u, a) => { const items = boards(u); const left = items.filter(x => x.id !== a.id); if (left.length < items.length) keep(u, left); return { left: left.length }; });
}
module.exports = { registerHands };
