'use strict';
/* From a PDF to questions, the whole way as the app does it (ADR-028): how much of the text is read right, which headings are found, how
   many of the facts get a question, and how many questions come from a broken sentence or from text that is no lesson. The PDFs are in
   test/fixtures/pdf-bench (their texts and how they are made too). Files marked `held` were not looked at while the reader and the
   questions were improved, until they had been measured once (ADR-028 has that first run); a new honest measure needs new files.

   Usage: node test/pdf-question-bench.js                 one line for each file
          … digestion marketing                           only these files
          … --set held                                    only the files that were held back
          … --list                                        every question, to read them; `!` marks a broken source, `?` text that is no lesson
          … --why                                         what was lost: facts nobody asks about, headings that were missed or made up
          … --json                                        the numbers, for comparing two versions */
const fs = require('node:fs'); const path = require('node:path');
const intel = require('../src/learning-intel');
const maker = require('../src/question-maker');
const model = require('../src/assessment-model');

const DIR = path.join(__dirname, 'fixtures', 'pdf-bench');
const args = process.argv.slice(2); const flag = name => args.includes(`--${name}`); const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : ''; };
const wanted = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--set');

// ───────── what the file says: { title, set, style, headings, units: [{ text, fact, junk, group }] }
const ABBREVIATED = /(?:\b(?:Art|No|Sec|R\.A|P\.D|e\.g|a\.m|p\.m)|(?<!\b(?:vitamin|type|hepatitis|group|plan|phase) )\b[A-Z])\.$/;
function split(text) { // sentences of one line; "^" marks a fact
  const out = [];
  for (const piece of text.split(/(?<=[.!?](?:\[\d+\])?)\s+(?=\^?[A-Z"“]|e\.g\.)/)) { const last = out[out.length - 1]; if (last && ABBREVIATED.test(last)) out[out.length - 1] += ` ${piece}`; else out.push(piece); }
  return out;
}
function truthOf(source) {
  const doc = { headings: [], units: [] }; let group = 0; let title = '';
  const add = (text, more = {}) => doc.units.push({ text: text.replace(/\^|\*\*/g, ''), fact: text.includes('^'), junk: false, group, title, ...more });
  let heads = null; let lead = '';
  for (const line of source.split(/\r?\n/)) {
    const meta = /^(title|set|style|head|foot): (.*)/.exec(line); if (meta && !doc.units.length && !doc.headings.length) { doc[meta[1]] = meta[2]; continue; }
    const m = /^(# |## |-- |- |\| |~ |(?:\d+|[a-z])[.)] )?(.*)$/.exec(line); const [, mark = '', text] = m; if (!text.trim()) continue;
    if (mark !== '| ') heads = null;
    const plainHead = !mark && doc.style === 'plain' && text.length < 50 && !text.endsWith('.');
    if (mark === '# ' || mark === '## ' || plainHead) { title = text; doc.headings.push(text); group += 1; lead = ''; continue; }
    if (mark === '~ ') { add(text, { junk: true }); continue; }
    if (mark === '| ') { if (!heads) heads = text; else add(text, { extra: heads }); continue; }
    if (!mark) lead = ''; // items belong to the line above them that ends in a colon
    for (const s of mark && mark.trim() !== '-' ? [text] : split(text)) add(s, { extra: mark ? lead : '', item: Boolean(mark) });
    if (/:$|^[A-Z]\. /.test(text)) lead = text;
  }
  for (const line of [doc.head, doc.foot]) if (line) add(line, { junk: true });
  return doc;
}

// ───────── comparing words
const SMALL = new Set('a an the of to in on at by for with from and or is are was were be it its that which as this these means'.split(' '));
const tokens = text => (String(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ­]/g, '').match(/[a-z0-9]+/g) || []).filter(w => !SMALL.has(w));
const missing = (from, inside) => { const have = new Set(inside); return from.filter(w => !have.has(w)); };
/* Where a quote stands in the file: { unit, ok }. `ok`: whole sentences and nothing that belongs elsewhere. The heading above, the line that
   leads into a list and the head of a table may be added to a line that needs them. */
function placeOf(quote, doc) {
  const cut = quote.endsWith('…'); const own = tokens(quote); let best = null;
  doc.units.forEach((unit, i) => {
    for (let n = 1; n <= 12 && i + n <= doc.units.length; n += 1) {
      const run = doc.units.slice(i, i + n); const last = run[n - 1]; if (last.group !== unit.group || n > 3 && !last.item) break;
      const words = run.flatMap(u => tokens(u.text)); const extra = missing(own, [...words, ...tokens(`${unit.title} ${run.map(u => u.extra || '').join(' ')} ${doc.title}`)]).length; const lost = cut ? 0 : missing(words, own).length;
      const off = extra * 2 + lost + n * 0.01; if (!best || off < best.off) best = { off, unit, extra, lost };
      if (unit.junk) break;
    }
  });
  return { unit: best.unit, ok: best.extra === 0 && best.lost <= Math.floor(own.length * 0.08) };
}
const covers = (quote, fact) => { const words = tokens(fact.text); return missing(words, tokens(quote)).length <= Math.floor(words.length * 0.15); };

// ───────── one file
const near = (a, b) => { const x = tokens(a); const y = tokens(b); return x.length > 0 && missing(x, y).length === 0 && y.length <= x.length + 1; };
async function measure(id) {
  const doc = truthOf(fs.readFileSync(path.join(DIR, 'text', `${id}.txt`), 'utf8')); const started = process.hrtime.bigint();
  const read = await intel.extractBlocks(fs.readFileSync(path.join(DIR, 'pdf', `${id}.pdf`)), 'pdf');
  const analysis = intel.analyze(read, { fileName: `${id}.pdf`, fileType: 'pdf' });
  const file = { ...analysis, status: 'ready', text: intel.sectionText(analysis) };
  const questions = maker.questionsFor({ subjectId: 's', topic: { id: 't', title: id, fileId: 'f', whole: true }, file });
  const ms = Number(process.hrtime.bigint() - started) / 1e6;

  const facts = doc.units.filter(u => u.fact); const blocks = read.blocks.map(b => b.text); const joined = blocks.map(b => ` ${tokens(b).join(' ')} `);
  const together = f => (/ \| /.test(f.text) ? b => missing(tokens(f.text), b.split(' ')).length === 0 : b => b.includes(` ${tokens(f.text).join(' ')} `)); // the cells of a row may have the head of their column between them
  const readRight = facts.filter(f => joined.some(together(f))).length;
  const found = analysis.sections.filter(s => s.number).map(s => s.title);
  const heads = [...doc.headings, doc.title].map(h => h.replace(/^[\d.]+ /, ''));
  const headsMissed = doc.headings.filter(h => !found.some(f => near(h.replace(/^[\d.]+ /, ''), f))); const headsWrong = found.filter(f => !heads.some(h => near(f, h)));
  const rows = questions.map(q => { const places = q.source.map(s => placeOf(s.quote, doc)); return { q, broken: places.some(p => !p.ok), junk: places.some(p => p.unit.junk) }; });
  const asked = (fact, list) => list.some(({ q }) => q.source.some(s => covers(s.quote, fact)));
  const choices = questions.filter(q => q.type === 'choice'); const size = q => q.payload.options.map(o => ({ n: o.text.length, right: q.payload.correct.includes(o.id) }));
  const longest = choices.filter(q => { const o = size(q); const right = o.find(x => x.right).n; return o.every(x => x.right || right > x.n * 1.4 + 6); }).length;
  return {
    id, set: doc.set, style: doc.style, ms, facts: facts.length, readRight, headings: doc.headings.length, headsMissed, headsWrong, rows,
    questions: questions.length, broken: rows.filter(r => r.broken).length, junk: rows.filter(r => r.junk).length, asked: facts.filter(f => asked(f, rows)).length, unasked: facts.filter(f => !asked(f, rows)).map(f => f.text),
    invalid: questions.filter(q => !model.validateQuestion(q).ok).length, longest, choices: choices.length, copies: questions.filter(q => q.type === 'truefalse' && q.payload.correct && q.source.some(s => s.quote === q.payload.statement)).length,
    skills: ['recognition', 'recall', 'understanding', 'application'].map(k => questions.filter(q => q.dimension === k).length),
  };
}

// ───────── printing
const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '-');
const COLUMNS = [['facts', r => r.facts], ['read right', r => pct(r.readRight, r.facts)], ['headings', r => `${r.headings - r.headsMissed.length}/${r.headings}${r.headsWrong.length ? `+${r.headsWrong.length}` : ''}`], ['asked about', r => pct(r.asked, r.facts)],
  ['questions', r => r.questions], ['broken', r => pct(r.broken, r.questions)], ['no lesson', r => pct(r.junk, r.questions)], ['length tells', r => pct(r.longest, r.choices)], ['rec/rcl/und/app', r => r.skills.join('/')], ['ms', r => Math.round(r.ms)]];
const row = (name, cells) => console.log(`${name.padEnd(24)}${cells.map((c, i) => String(c).padStart(Math.max(COLUMNS[i][0].length, 6) + 2)).join('')}`);
const sum = (rows, name) => {
  const add = key => rows.reduce((n, r) => n + (Array.isArray(r[key]) ? r[key].length : r[key]), 0);
  const all = { headsMissed: { length: add('headsMissed') }, headsWrong: { length: add('headsWrong') }, skills: [0, 1, 2, 3].map(i => rows.reduce((n, r) => n + r.skills[i], 0)), ms: add('ms') / rows.length };
  for (const key of ['facts', 'readRight', 'headings', 'asked', 'questions', 'broken', 'junk', 'longest', 'choices', 'invalid']) all[key] = add(key);
  row(name, COLUMNS.map(([, get]) => get(all))); if (all.invalid) console.log(`  ${all.invalid} INVALID`);
};
const said = q => { const p = q.payload; return q.type === 'choice' ? p.options.map(o => `${p.correct.includes(o.id) ? '*' : ''}${o.text}`).join(' | ') : q.type === 'truefalse' ? `[${p.correct}] ${p.statement}` : q.type === 'matching' ? p.left.map((l, i) => `${l.text} = ${p.right[i].text}`).join(' | ') : (p.rubric || []).map(r => r.criterion).join(' / '); };

async function main() {
  const names = fs.readdirSync(path.join(DIR, 'text')).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4)).filter(n => !wanted.length || wanted.includes(n));
  const results = []; for (const name of names) { const r = await measure(name); if (!opt('set') || r.set === opt('set')) results.push(r); }
  if (flag('json')) { console.log(JSON.stringify(results.map(({ rows: _rows, ...r }) => r), null, 1)); return; }
  row('File', COLUMNS.map(([name]) => name));
  for (const set of ['tuned', 'held', 'fresh']) {
    const rows = results.filter(r => r.set === set); if (!rows.length) continue;
    for (const r of rows) row(`${r.id} (${r.style})`, COLUMNS.map(([, get]) => get(r)));
    sum(rows, `ALL ${set}`); console.log('');
  }
  for (const r of results) {
    if (flag('why')) { console.log(`\n== ${r.id}`); for (const [name, list] of [['heading missed', r.headsMissed], ['no heading', r.headsWrong], ['nobody asks', r.unasked]]) for (const t of list) console.log(`  ${name}: ${t}`); }
    if (flag('list')) { console.log(`\n== ${r.id}`); r.rows.forEach(({ q, broken, junk }, i) => console.log(`${String(i + 1).padStart(3)}${broken ? '!' : ' '}${junk ? '?' : ' '} ${q.dimension.slice(0, 5)} ${q.id.split('-')[2]} ${q.prompt}\n        ${said(q)}`)); }
  }
}
if (require.main === module) main().catch(error => { console.error(`FAIL: ${error.stack}`); process.exit(1); });

module.exports = { measure, truthOf, placeOf, covers, tokens, missing, DIR };
