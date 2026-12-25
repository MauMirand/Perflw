'use strict';
/* Loaded before the app by a check (electron -r ./test/slow-files.js .): a file is read only once the file PERFLW_TEST_READ_GATE exists,
   and the answer to `round:start` comes PERFLW_TEST_START_MS later. Without it both are over before a check can do anything in between,
   and what the app does meanwhile is never seen. The check opens the gate itself: a fixed wait was over too early on a busy computer. */
const fs = require('node:fs');
const { ipcMain } = require('electron');
const files = require('../src/learning-files');
const make = files.createFileReader; const gate = process.env.PERFLW_TEST_READ_GATE || '';
const open = async () => { while (gate && !fs.existsSync(gate)) await new Promise(resolve => setTimeout(resolve, 50)); };
files.createFileReader = options => {
  const reader = make(options);
  return { ...reader, read: async args => { await open(); return reader.read(args); } };
};
const late = Number(process.env.PERFLW_TEST_START_MS) || 0; const handle = ipcMain.handle.bind(ipcMain);
if (late) ipcMain.handle = (channel, answer) => handle(channel, channel !== 'round:start' ? answer : async (...args) => { const out = await answer(...args); await new Promise(resolve => setTimeout(resolve, late)); return out; });
