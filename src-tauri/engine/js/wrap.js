/* The text of a source file as the function that Node makes of it. `import('…')` of a package goes through __import; a first line that
   names a program is a comment. Used by start.js, and by scripts/tauri-prepare.js for what is compiled when the app is built. */
Object.defineProperty(globalThis, '__wrapped', { value: text => `(function (exports, require, module, __filename, __dirname) {${text.replace(/^\uFEFF/, '').replace(/^#!/, '//').replace(/\bawait import\((['"])/g, 'await __import($1')}\n})` });
