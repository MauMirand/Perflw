// Puts together what the Tauri app carries inside: the pages (src-tauri/page) and the rules (src-tauri/rules.bin).
// Usage: npm run tauri:prepare. Nothing in src/ is changed; the few differences between the two windows are made here, in the copies.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = path.join(__dirname, '..'); const out = path.join(root, 'src-tauri', 'page');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const put = (file, data) => { const to = path.join(out, file); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); };
const copy = file => put(file, fs.readFileSync(path.join(root, file)));
const change = (text, from, to, file) => { if (!text.includes(from)) throw new Error(`${file}: "${from.slice(0, 60)}" was not found. scripts/tauri-prepare.js has to follow the change.`); return text.replaceAll(from, to); };

fs.rmSync(out, { recursive: true, force: true });

// ── the pages: index.html and what it names
let html = read('src/index.html');
const named = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(m => m[1]);
/* On Windows the window serves its own schemes as http://<scheme>.localhost, and the page talks to the back end through ipc.localhost.
   None of these is a server: the window answers them itself (docs/ARCHITECTURE.md, section on Tauri). */
html = change(html, 'img-src data: blob: perflw-image:', 'connect-src ipc: http://ipc.localhost; img-src data: blob: perflw-image: http://perflw-image.localhost', 'src/index.html');
html = change(html, 'frame-src perflw-sandbox: perflw-doc:', 'frame-src perflw-sandbox: http://perflw-sandbox.localhost', 'src/index.html');
html = change(html, '<html lang="en">', '<html lang="en" spellcheck="false">', 'src/index.html');
html = change(html, '<title>', '<link rel="icon" href="data:,">\n  <title>', 'src/index.html'); // or the window asks for a favicon.ico that is not there
const FRAME = "'perflw-sandbox://frame/'"; let frames = 0;
/* Each file is a request that the window answers, and 95 of them are a third of the start. So the styles become one file and the scripts
   another, in their order. Every script is a function of its own that leaves its names on `window`, so nothing changes for them; a script
   that is made in another way stops this here. theme.js stays alone: it sets the colors before anything is painted. */
const styles = []; const scripts = [];
for (const file of named) {
  let text = read(`src/${file}`);
  if (file.endsWith('.css')) { if (/^\s*@(import|charset)/m.test(text)) throw new Error(`${file}: @import and @charset only work at the top of a file.`); styles.push(`/* ${file} */\n${text}`); continue; }
  if (text.includes(FRAME)) { text = text.replaceAll(FRAME, 'window.perflwFrame'); frames += 1; }
  if (file === 'learning-pdf.js') text = change(text, '../node_modules/pdfjs-dist/', '../parts/pdfjs-dist/', `src/${file}`); // Tauri refuses a folder with the name node_modules
  if (file === 'theme.js') { put(`src/${file}`, text); continue; }
  const strict = /^\s*(\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*(['"])use strict\2/.test(text);
  scripts.push([file, `// ${file}\n(function () {${strict ? "'use strict';" : ''}\n${text}\n}).call(window);`]);
}
const before = html; const once = kind => { let first = true; return () => { const put = first ? kind : ''; first = false; return put; }; };
html = html.replace(/ *<link rel="stylesheet" href="[^"]+">\r?\n/g, once('  <link rel="stylesheet" href="all.css">\n')).replace(/ *<script src="(?!theme\.js)[^"]+" defer><\/script>\r?\n/g, once('  <script src="all.js" defer></script>\n'));
if ((html.match(/<script|<link rel="stylesheet"/g) || []).length !== 3 || html === before) throw new Error('src/index.html: the lists of scripts and styles look different. scripts/tauri-prepare.js has to follow the change.');
put('src/index.html', html); put('src/all.css', styles.join('\n')); put('src/all.js', scripts.map(s => s[1]).join('\n'));
// No script may lean on a name that another one declares at its top, because those names are its own now. Declaring a name again fails exactly when it stands there.
const { Script } = require('node:vm'); const parses = text => { try { new Script(text); return true; } catch { return false; } };
for (const [file, text] of scripts) {
  const top = text.slice(text.indexOf('\n', text.indexOf('(function () {')) + 1, text.lastIndexOf('\n}).call(window);')); if (!parses(top)) throw new Error(`${file} cannot be read as a script.`);
  const names = new Set([...top.matchAll(/\b(?:const|let|var|class|function\*?)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]).filter(n => !['of', 'in'].includes(n)));
  if (!parses(`${top}\n;let ${[...names].join(', ')};`)) for (const n of names) if (parses(`let ${n};`) && !parses(`${top}\n;let ${n};`)) throw new Error(`${file}: "${n}" stands at the top of the script, where other scripts could use it. In the Tauri version they are one file (all.js).`);
}
if (frames !== 2) throw new Error(`The sandbox page is opened in ${frames} files; expected 2 (chat-render.js, lab.js).`);
for (const file of ['Roboto-Variable.ttf', 'inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2']) copy(`assets/fonts/${file}`);
for (const file of ['build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs']) put(`parts/pdfjs-dist/${file}`, fs.readFileSync(path.join(root, 'node_modules/pdfjs-dist', file)));

// ── the reader of PDFs, in a worker of the page: src/pdf-reader.js and src/pdf-layout.js as they are, with pdf.js of the page
const reader = change(read('src/pdf-reader.js'), "import('pdfjs-dist/legacy/build/pdf.mjs')", '__pdfjs()', 'src/pdf-reader.js');
put('src/reader.mjs', `${fs.readFileSync(path.join(root, 'src-tauri/app/js/reader.mjs'), 'utf8')}
const parts = {
  './pdf-layout': module => { ${read('src/pdf-layout.js')}
  },
  './pdf-reader': (module, require) => { ${reader}
  },
};
`);

// ── the rules: every .js of src as the function it becomes (engine/js/wrap.js). app/build.rs compiles them.
require('../src-tauri/engine/js/wrap.js'); /* global __wrapped */
const rules = {};
(function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const file = `${dir}/${entry.name}`; if (entry.isDirectory()) walk(file); else if (/\.(js|json)$/.test(entry.name)) rules[file] = entry.name.endsWith('.js') ? __wrapped(read(file)) : read(file);
  }
})('src');
fs.writeFileSync(path.join(root, 'src-tauri', 'rules.bin'), zlib.deflateSync(JSON.stringify(rules), { level: 9 }));
console.log(`Prepared ${named.length} page files (as 3) and ${Object.keys(rules).length} source files.`);
