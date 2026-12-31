'use strict';
/* Runs the unit tests inside the engine of the Tauri app (QuickJS with Rust underneath) instead of Node, so the same checks hold for both.
   Usage: node test/tauri-engine.js [name …]     only files whose name contains one of these
   Not run there: the six files that need `node:vm`; they check code of the page, which no engine of ours runs. */
const { spawn } = require('node:child_process'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const engine = process.env.PERFLW_ENGINE || path.join(__dirname, '..', 'src-tauri', 'target', 'release', `perflw-engine${process.platform === 'win32' ? '.exe' : ''}`);
const wanted = process.argv.slice(2);
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!wanted.length || wanted.some(w => f.includes(w))) && (wanted.length || !/require\('node:vm'\)/.test(fs.readFileSync(path.join(__dirname, f), 'utf8'))));
let pass = 0; let fail = 0; let skip = 0; const broken = [];
const run = file => new Promise(done => {
  const begun = Date.now(); const child = spawn(engine, [path.join(__dirname, file)], { cwd: path.join(__dirname, '..') }); let out = '';
  const limit = setTimeout(() => { out += '\nstopped after 100 s'; child.kill(); }, 100000);
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { out += d; });
  child.on('close', code => {
    clearTimeout(limit); const m = /# pass (\d+) fail (\d+) skip (\d+)/.exec(out); if (m) { pass += Number(m[1]); fail += Number(m[2]); skip += Number(m[3]); }
    if (code || !m) { broken.push(file); console.log(`\n── ${file} (exit ${code})\n${out.trim().slice(0, 6000)}`); } else if (Date.now() - begun > 20000) console.log(`${file}: ${Math.round((Date.now() - begun) / 1000)} s`); done();
  });
});
(async () => { const queue = [...files]; await Promise.all(Array.from({ length: Math.max(2, os.cpus().length) }, async () => { while (queue.length) await run(queue.shift()); })); console.log(`\n${files.length} files: ${pass} passed, ${fail} failed, ${skip} skipped${broken.length ? `; look at ${broken.join(', ')}` : ''}`); process.exit(broken.length ? 1 : 0); })();
