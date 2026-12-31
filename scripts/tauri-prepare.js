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
put('src/index.html', html);
const FRAME = "'perflw-sandbox://frame/'"; let frames = 0;
for (const file of named) {
  if (!file.endsWith('.js')) { copy(`src/${file}`); continue; }
  let text = read(`src/${file}`);
  if (text.includes(FRAME)) { text = text.replaceAll(FRAME, 'window.perflwFrame'); frames += 1; }
  if (file === 'learning-pdf.js') text = change(text, '../node_modules/pdfjs-dist/', '../parts/pdfjs-dist/', `src/${file}`); // Tauri refuses a folder with the name node_modules
  put(`src/${file}`, text);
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

// ── the rules: every .js of src, read by the engine from memory
const rules = {};
(function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const file = `${dir}/${entry.name}`; if (entry.isDirectory()) walk(file); else if (/\.(js|json)$/.test(entry.name)) rules[file] = read(file);
  }
})('src');
fs.writeFileSync(path.join(root, 'src-tauri', 'rules.bin'), zlib.deflateSync(JSON.stringify(rules), { level: 9 }));
console.log(`Prepared ${named.length} page files and ${Object.keys(rules).length} source files.`);
