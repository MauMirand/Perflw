'use strict';
/* Loaded before the app by a check (electron -r ./test/slow-files.js .): reading a file takes PERFLW_TEST_READ_MS longer, as on a
   busy computer. Without it a small file is read before a check can press Play, and what the app does meanwhile is never seen. */
const files = require('../src/learning-files');
const make = files.createFileReader; const ms = Number(process.env.PERFLW_TEST_READ_MS) || 0;
files.createFileReader = options => {
  const reader = make(options);
  return { ...reader, read: async args => { await new Promise(resolve => setTimeout(resolve, ms)); return reader.read(args); } };
};
