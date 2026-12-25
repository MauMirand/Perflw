'use strict';
/* Loaded before the app by a check (electron -r ./test/slow-files.js .): reading a file takes PERFLW_TEST_READ_MS longer and the
   answer to `round:start` comes PERFLW_TEST_START_MS later, as on a busy computer. Without it both are over before a check can do
   anything in between, and what the app does meanwhile is never seen. */
const { ipcMain } = require('electron');
const files = require('../src/learning-files');
const make = files.createFileReader; const ms = Number(process.env.PERFLW_TEST_READ_MS) || 0;
files.createFileReader = options => {
  const reader = make(options);
  return { ...reader, read: async args => { await new Promise(resolve => setTimeout(resolve, ms)); return reader.read(args); } };
};
const late = Number(process.env.PERFLW_TEST_START_MS) || 0; const handle = ipcMain.handle.bind(ipcMain);
if (late) ipcMain.handle = (channel, answer) => handle(channel, channel !== 'round:start' ? answer : async (...args) => { const out = await answer(...args); await new Promise(resolve => setTimeout(resolve, late)); return out; });
