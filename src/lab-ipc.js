'use strict';
/* IPC handlers of the coding lab (ADR-034): which puzzles are solved, the code of each, when a solved one comes back, and the puzzle that was open last. One JSON file
   per account, learning-files/<account>/lab.json. A solved puzzle is practice, not an answer about a file of the student, so nothing here
   touches the levels, the reviews or the days in a row. The code is only kept: it never runs in this process.

   Registered by learning-ipc.js, which passes its own helpers. No Electron import, so it runs in the tests. */
const path = require('node:path');
const { ALL, EVERY, DAYS, nextTime, cleanOwn } = require('./lab-puzzles');
const { LIMITS } = require('./lab-runner');
const { writeFileAtomic, readJsonFile } = require('./safe-file');

const KNOWN = new Set(EVERY.map(p => p.id));
const MOST = 60; // things of one's own per account
const fail = message => { throw new Error(message); };
const own = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});

function registerLab({ on, dataDir, now }) {
  const fileOf = (u, name = 'lab.json') => { if (!/^[\w-]{1,80}$/.test(String(u))) fail('Account not found.'); return path.join(dataDir, 'learning-files', String(u), name); };
  /* What the student made, newest first. In a file of its own: an older version that writes lab.json would leave it out. */
  const mine = u => { const kept = own(readJsonFile(fileOf(u, 'lab-own.json'), null)).items; return (Array.isArray(kept) ? kept : []).map(cleanOwn).filter(Boolean).slice(0, MOST); };
  const keep = (u, items) => writeFileAtomic(fileOf(u, 'lab-own.json'), JSON.stringify({ version: 1, items }));
  function read(u) {
    const kept = own(readJsonFile(fileOf(u), null)); const only = (o, test) => Object.fromEntries(Object.entries(own(o)).filter(([id, v]) => KNOWN.has(id) && test(v)));
    return { version: 1, at: KNOWN.has(kept.at) ? kept.at : '', done: only(kept.done, v => typeof v === 'string'), code: only(kept.code, v => typeof v === 'string' && v.length <= LIMITS.code), again: only(kept.again, v => v && Number.isInteger(v.step) && v.step >= 0 && v.step < DAYS.length && Number.isFinite(Date.parse(v.due))) };
  }
  on('lab:get', [], u => ({ ...read(u), mine: mine(u) }));
  on('lab:own', ['item'], (u, a) => {
    const item = cleanOwn(a.item); if (!item) fail('This cannot be kept: it is too long or not complete.'); const items = mine(u); const at = items.findIndex(x => x.id === item.id);
    if (at >= 0) items[at] = item; else { if (items.length >= MOST) fail(`You have ${MOST} ideas here. Delete one to make room.`); items.unshift(item); } keep(u, items); return item;
  });
  on('lab:ownRemove', ['id'], (u, a) => { const items = mine(u); const left = items.filter(x => x.id !== a.id); if (left.length < items.length) keep(u, left); return { left: left.length }; });
  /* A solved puzzle was tried again from memory. `known`: without looking at the old code. */
  on('lab:again', ['id', 'known'], (u, a) => {
    const kept = read(u); if (!kept.done[a.id]) fail('This puzzle is not solved yet.'); if (typeof a.known !== 'boolean') fail('The result is missing.');
    const step = kept.again[a.id] ? kept.again[a.id].step : 1; kept.again[a.id] = nextTime(a.known ? Math.min(step + 1, DAYS.length - 1) : 0, now());
    writeFileAtomic(fileOf(u), JSON.stringify(kept)); return kept.again[a.id];
  });
  on('lab:save', ['id', 'code', 'done'], (u, a) => {
    if (!KNOWN.has(a.id)) fail('This puzzle is not in the lab.'); if (a.code !== undefined && (typeof a.code !== 'string' || a.code.length > LIMITS.code)) fail('This code is too long to keep.');
    const kept = read(u); kept.at = a.id; if (a.code !== undefined) kept.code[a.id] = a.code; if (a.done === true && !kept.done[a.id]) kept.done[a.id] = new Date(now()).toISOString();
    writeFileAtomic(fileOf(u), JSON.stringify(kept)); return { done: Object.keys(kept.done).length, of: ALL.length };
  });
}
module.exports = { registerLab };
