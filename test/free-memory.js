'use strict';
/* Loaded before the app by a check (electron -r ./test/free-memory.js .): how much memory is free, and how large the graphics card is, comes
   from the file PERFLW_TEST_FREE ({ ram, vram, card } in MB), read again each time. So a check can let the computer run low. */
const fs = require('node:fs'); const os = require('node:os'); const child = require('node:child_process');
const said = () => JSON.parse(fs.readFileSync(process.env.PERFLW_TEST_FREE, 'utf8'));
if (process.env.PERFLW_TEST_FREE) {
  os.freemem = () => said().ram * 1024 * 1024; const execFile = child.execFile;
  child.execFile = (file, args, options, done) => (file === 'nvidia-smi' ? setImmediate(done, null, `${/total/.test(args[0]) ? said().card : said().vram}\n`) : execFile(file, args, options, done));
}
