/* Runs a student's code for the coding lab (ADR-034): makes the page of the sealed frame, and reads what it reports back.

   The frame is the one chat visuals use (perflw-sandbox://, main.js): no network, no files, no storage, no bridge to the app, in a process
   of its own. So the code can do nothing but draw in its frame and send messages, and an endless loop cannot hold up Perflw: lab.js
   takes the frame away after a while. What comes back is only data; cleaned() keeps its known parts and lab.js shows it as text.

   Chromium counts the lines of an error from the start of each written script. The student's code begins right after its <script>, so the
   line of the error is the line in the editor. */
(function (root) {
  'use strict';
  const LIMITS = { lines: 200, text: 2000, steps: 400, value: 60, names: 8, code: 20000 };

  /* Runs INSIDE the frame, before the student's code. It is written into the page as text, so it can use nothing from outside of it. */
  function stage(config) {
    const out = []; const steps = []; const results = []; let problem = null; let own = true; let here = 0; const LIMITS = config.limits;
    const show = value => {
      if (typeof value === 'string') return value; if (typeof value === 'function') return 'a function'; if (value === undefined) return 'undefined';
      if (value !== null && typeof value === 'object') { try { return JSON.stringify(value).replace(/,(?=["[{\d-])/g, ', '); } catch { return 'an object'; } }
      return String(value);
    };
    /* The line of the student's code that called one of the words below: the frame after `depth` of ours. */
    const lineAt = depth => { const row = String(new Error().stack).split('\n').filter(l => /:\d+:\d+\)?$/.test(l))[depth]; const m = row && /:(\d+):\d+\)?$/.exec(row); return m ? Number(m[1]) : 0; };
    const print = (...values) => { if (!own) return; here = lineAt(2); if (out.length >= LIMITS.lines) throw new Error(`STOP_PRINT ${LIMITS.lines}`); out.push({ text: values.map(show).join(' ').slice(0, LIMITS.text), line: here }); };
    /* What the student's names hold after a line (traced() below writes the calls). A name of the browser itself is not the student's. */
    const at = (line, names) => { if (!own || steps.length >= LIMITS.steps) return; const vars = []; for (const [name, get] of names) { try { const value = get(); if (typeof value !== 'function' && !(name in window && window[name] === value)) { const text = show(value); vars.push([name, text.length > LIMITS.value ? `${text.slice(0, LIMITS.value - 1)}…` : text]); } } catch { /* not made yet, or not known here */ } } steps.push({ do: 'see', line, vars, out: out.length }); };
    for (const name of ['log', 'info', 'warn', 'error']) console[name] = print;
    window.alert = print; window.printed = [];
    // Also after the code is through: then it is a mistake inside a click, set off by a check.
    window.onerror = (message, file, line) => { if (!problem) problem = { message: String(message), line: /STOP_/.test(message) ? here : line }; return true; };

    if (config.map) {
      const WAY = [[1, 0], [0, 1], [-1, 0], [0, -1]]; const map = config.map.map(row => row.split('')); const at = { x: 0, y: 0, way: 0 };
      map.forEach((row, y) => row.forEach((c, x) => { if (c === 'S') { at.x = x; at.y = y; } }));
      const tile = (x, y) => (map[y] && map[y][x]) || '#'; const ahead = () => tile(at.x + WAY[at.way][0], at.y + WAY[at.way][1]);
      const step = what => { if (steps.length >= LIMITS.steps) throw new Error(`STOP_STEPS ${LIMITS.steps}`); steps.push({ do: what, x: at.x, y: at.y, way: at.way, line: here }); };
      window.move = () => { here = lineAt(2); if (ahead() === '#') { step('bump'); throw new Error('STOP_WALL'); } at.x += WAY[at.way][0]; at.y += WAY[at.way][1]; step('move'); };
      window.turnRight = () => { here = lineAt(2); at.way = (at.way + 1) % 4; step('turn'); }; window.turnLeft = () => { here = lineAt(2); at.way = (at.way + 3) % 4; step('turn'); };
      let asked = 0; const ask = answer => { asked += 1; if (asked > 5000) { here = lineAt(3); throw new Error('STOP_ASK'); } return answer; }; // a loop that only asks would never end
      window.wallAhead = () => ask(ahead() === '#'); window.starHere = () => ask(tile(at.x, at.y) === '*');
      window.pickStar = () => { here = lineAt(2); if (tile(at.x, at.y) !== '*') { step('miss'); throw new Error('STOP_STAR'); } map[at.y][at.x] = '.'; step('pick'); };
      window.world = { atFlag: () => tile(at.x, at.y) === 'G', starsLeft: () => map.flat().filter(c => c === '*').length };
    }
    const find = selector => { const el = document.querySelector(selector); if (!el) throw new Error(`${selector} is gone`); return el; };
    window.press = selector => find(selector).click(); window.read = selector => find(selector).textContent.trim();
    window.type = (selector, text) => { const el = find(selector); el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })); };

    window.addEventListener('message', e => { if (e.source === parent && e.data === 'ping') tell({ type: 'pong' }); });
    const send = parent.postMessage.bind(parent); const tell = data => send({ lab: config.run, ...data }, '*');
    window.labStage = {
      at,
      ran: () => { own = false; window.printed = out.map(o => o.text); }, // what the checks set off is not the student's output
      check: (i, work, gives) => {
        let ok = false; let got = '';
        if (!problem) { try { const value = work(); if (gives === undefined) ok = value === true; else { ok = typeof value === typeof gives && show(value) === show(gives); if (!ok) got = show(value).slice(0, 80); } } catch (error) { got = error && /^STOP_/.test(error.message) ? '' : 'an error'; } }
        results[i] = { ok, got };
      },
      end: () => tell({ type: 'end', out, steps, problem, results }),
    };
  }

  /* The code without its comments and texts, so that a word in one of them does not count as used. A `${…}` in a template stays. */
  const bare = code => String(code).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, m => (m[0] === '/' ? ' ' : '""'));
  const inScript = code => String(code).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const data = value => JSON.stringify(value).replace(/</g, '\\u003c');

  /* The code with a note after each statement of what its names hold, on the same line, so every line keeps its number. Only lines that are
     surely one whole statement get one; the rest runs as it is. Code that is written in an unusual way is left alone. */
  function traced(code) {
    const lines = String(code).split('\n'); const plain = bare(code); if (/\bdo\b/.test(plain) || /\/\*/.test(code) || lines.some(l => (l.match(/`/g) || []).length % 2)) return String(code);
    const names = new Set(); for (const m of plain.matchAll(/\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)|\bfunction\s*\w*\s*\(([^)]*)\)/g)) for (const n of (m[1] || m[2] || '').split(',')) if (/^[A-Za-z_$][\w$]*$/.test(n.trim())) names.add(n.trim());
    const list = [...names].slice(0, LIMITS.names).map(n => `["${n}",()=>${n}]`).join(); if (!list) return String(code);
    const near = (i, by) => { let k = i + by; while (lines[k] !== undefined && !lines[k].trim()) k += by; return (lines[k] || '').trim(); }; const even = (t, a, b) => t.split(a).length === t.split(b).length;
    return lines.map((line, i) => {
      const own = bare(line); const text = own.trim(); if (!/;$/.test(text) || line.includes('//') || !even(own, '(', ')') || !even(own, '[', ']') || /^else\b/.test(near(i, 1))) return line; const note = `labStage.at(${i + 1},[${list}]);`;
      if (/^return\b/.test(text)) return /^$|[{};]$/.test(near(i, -1)) ? line.replace(/return/, `${note}return`) : line; return `${line} ${note}`;
    }).join('\n');
  }

  /* The scripts of a run, in order. The student's own is the second. `live`: the page to use, without the checks. */
  function scriptsOf(puzzle, code, { run = 1, live = false, said = null } = {}) {
    const first = `(${stage})(${data({ run, map: puzzle.map || null, limits: LIMITS })});`;
    if (live) return [first, code];
    const checks = puzzle.checks.map((c, i) => (c.predicted ? `labStage.check(${i},()=>printed.join("\\n")===${data(said)})` : c.uses ? `labStage.check(${i},()=>${new RegExp(c.uses).test(bare(code))})` : c.call ? `labStage.check(${i},()=>(${c.call}),${data(c.gives)})` : `labStage.check(${i},()=>(${c.test}))`));
    return [first, puzzle.kind === 'print' ? traced(code) : code, 'labStage.ran()', ...checks, 'labStage.end()'];
  }
  /* said: what the student expects it to print, in a puzzle of that kind.
     look: the colors of the theme for a page the student sees, { back, text, card, line, main, ink }. */
  function documentOf(puzzle, code, { run, live, look = null, said = null } = {}) {
    const css = look ? `:root{color-scheme:${look.scheme}}body{margin:0;min-height:100vh;box-sizing:border-box;padding:28px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:${look.back};color:${look.text};font:16px/1.5 system-ui,sans-serif}h1{margin:0;font-size:64px;line-height:1.1}p{margin:0;font-size:18px}label{display:flex;align-items:center;gap:12px}input{width:160px;padding:9px 12px;border:1px solid ${look.line};border-radius:9px;background:${look.card};color:inherit;font:inherit}button{padding:10px 22px;border:0;border-radius:22px;background:${look.main};color:${look.ink};font:600 16px system-ui,sans-serif;cursor:pointer}ul{margin:0;padding-left:22px;min-width:180px}` : '';
    const [first, ...rest] = scriptsOf(puzzle, code, { run, live, said });
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${puzzle.html || ''}<script>${first}</script>${rest.map(s => `<script>${inScript(s)}\n</script>`).join('')}</body></html>`;
  }

  /* A report from the frame, made safe: only what is known, in the size that is known. */
  function cleaned(message, puzzle) {
    const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []); const whole = n => (Number.isInteger(n) ? n : 0); const m = message || {};
    const p = m.problem && typeof m.problem === 'object' ? { message: String(m.problem.message).slice(0, 300), line: whole(m.problem.line) } : null;
    return {
      out: list(m.out, LIMITS.lines).map(o => ({ text: String(o && o.text).slice(0, LIMITS.text), line: whole(o && o.line) })), problem: p,
      steps: list(m.steps, LIMITS.steps).filter(s => s && ['move', 'turn', 'pick', 'bump', 'miss', 'see'].includes(s.do)).map(s => (s.do === 'see' ? { do: 'see', line: whole(s.line), out: whole(s.out), vars: list(s.vars, LIMITS.names).filter(Array.isArray).map(v => [String(v[0]).slice(0, 40), String(v[1]).slice(0, LIMITS.value)]) } : { do: s.do, x: whole(s.x), y: whole(s.y), way: whole(s.way), line: whole(s.line) })),
      results: puzzle.checks.map((c, i) => { const r = list(m.results, 20)[i]; return { ok: Boolean(r && r.ok === true && !p), got: r && typeof r.got === 'string' ? r.got.slice(0, 80) : '' }; }),
    };
  }

  /* What an error of JavaScript means, said to somebody who begins. */
  function inWords(message) {
    const text = String(message).replace(/^Uncaught\s+/, '').replace(/^(\w*Error): /, ''); let m;
    if (/^STOP_WALL/.test(text)) return 'Rondo walked into a wall.';
    if (/^STOP_ASK/.test(text)) return 'Rondo keeps looking and never moves. What should the loop do each time?';
    if (/^STOP_STAR/.test(text)) return 'There is no star here to pick up.';
    if (/^STOP_PRINT/.test(text)) return `This prints more than ${LIMITS.lines} lines. Does the loop ever end?`;
    if (/^STOP_STEPS/.test(text)) return `Rondo made ${LIMITS.steps} moves and is tired. Does the loop ever end?`;
    if ((m = /^(\S+) is not defined/.exec(text))) return `JavaScript does not know “${m[1]}”. Is it spelled right, with the same capital letters? A text needs quotes.`;
    if ((m = /^(\S+) is not a function/.exec(text))) return `“${m[1]}” is not a function, so it cannot be called with ( ).`;
    if (/Unexpected token '\{'/.test(text)) return 'This { was not expected here. Is the word before it right? if, else, for, while and function are written in small letters.';
    if ((m = /^Unexpected (?:identifier|string|number|token)(?: '(.+)')?$/.exec(text)) && !/^[)}\]]$/.test(m[1] || '')) return `${m[1] ? `“${m[1]}”` : 'Something'} was not expected here. Is a sign missing before it, such as + or a comma, or is a word misspelled?`;
    if (/Unexpected end of input|missing \) after argument list|Unexpected token '[)}\]]'/.test(text)) return 'A bracket does not match. Every ( { [ needs its partner.';
    if (/Invalid or unexpected token/.test(text)) return 'Something here cannot be read. Is a quote missing at the end of a text?';
    if (/Assignment to constant variable/.test(text)) return 'A const keeps its first value. Use let for something that changes.';
    if ((m = /^Identifier '(.+)' has already been declared/.exec(text))) return `“${m[1]}” is made twice. Write let or const only the first time.`;
    if (/^Cannot (read|set) properties of (null|undefined)/.test(text)) return 'This asks something of a thing that is not there. Is the name between the quotes right?';
    return text;
  }

  const api = Object.freeze({ LIMITS, stage, scriptsOf, documentOf, cleaned, inWords, bare, traced });
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PerflwLabRunner = api;
})(typeof window === 'undefined' ? globalThis : window);
