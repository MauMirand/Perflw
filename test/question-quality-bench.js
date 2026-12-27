'use strict';
/* How close Perflw's own questions come to what Claude Opus 5.6 would ask about the same file (ADR-029). For ten of the PDFs in
   test/fixtures/pdf-bench there are eight model questions each (model/*.txt), written by Opus 5.6 from the text before the questions were
   improved; six of these files (`fresh`) were not looked at until they had been measured once.

   Measured is the bank a student gets: the 50 questions question-plan.js takes when a subject has only this file.
     asked     the sentence behind a model question has a question in the bank
     deep      … one that asks for the same skill or a deeper one
     copied    questions that are a sentence of the file with a hole in it, or unchanged
     per fact  questions about one sentence, on average
   What no program can count, whether a question is good, was graded by hand: see `--sheet`.

   Usage: node test/question-quality-bench.js                      one line for each file
          … --from <other version's folder>                        the same for the questions that version makes
          … --sheet <out.json> --from <folder> [--seed 1]          old, new and model questions of the fresh files mixed, without their origin,
                                                                   and <out>.key.json to tell them apart after grading
              --also <result.json>                                 and the questions of question-writer-bench.js --out among them
          … --json */
const fs = require('node:fs'); const path = require('node:path'); const plans = require('../src/question-plan'); const { hash } = require('../src/question-lexicon');
const DIR = path.join(__dirname, 'fixtures', 'pdf-bench'); const DEPTH = ['recognition', 'recall', 'understanding', 'application']; const SKILL = { recall: 'recall', under: 'understanding', apply: 'application' };
const read = (...p) => fs.readFileSync(path.join(DIR, ...p), 'utf8'); const setOf = name => (/^set: (\w+)/m.exec(read('text', `${name}.txt`)) || [])[1];
const modelOf = name => read('model', `${name}.txt`).trim().split('\n').map(l => { const [skill, key, prompt, ...options] = l.split('|').map(t => t.trim()); return { skill: SKILL[skill], key, prompt, options: options.map(t => t.replace(/^\*/, '')), right: options.find(t => t.startsWith('*')).slice(1) }; });
const names = fs.readdirSync(path.join(DIR, 'model')).map(f => f.replace(/\.txt$/, ''));

/* All questions of a file, as the version in `root` makes them from the PDF, then the bank they fill. */
async function bankOf(name, root) {
  const intel = require(path.join(root, 'src/learning-intel')); const maker = require(path.join(root, 'src/question-maker')); const analysis = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(DIR, 'pdf', `${name}.pdf`)), 'pdf'), { fileName: `${name}.pdf`, fileType: 'pdf' });
  const all = maker.questionsFor({ subjectId: 's', topic: { id: 't', title: name, fileId: 'f', whole: true }, file: { ...analysis, status: 'ready', text: intel.sectionText(analysis) } });
  return plans.choose(plans.planOf({ topics: [{ id: 't', title: name }], questions: [] }), new Map([['t', all]]));
}
const plain = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const has = (quote, key) => { const q = ` ${plain(quote)} `; return plain(key).split(' ').every(w => q.includes(` ${w}`)); };
function measure(name, bank) {
  const asks = bank.filter(q => q.type !== 'explain' && q.type !== 'matching'); const about = m => asks.filter(q => q.source.some(s => has(s.quote, m.key))); const deep = m => about(m).some(q => DEPTH.indexOf(q.dimension) >= DEPTH.indexOf(m.skill)); const models = modelOf(name);
  const copied = q => q.prompt.includes('_____') || q.type === 'truefalse' && q.payload.correct; const facts = new Set(asks.map(q => q.source[0].quote));
  return { name, set: setOf(name), questions: bank.length, models: models.length, asked: models.filter(m => about(m).length).length, deep: models.filter(deep).length, copied: asks.filter(copied).length, asks: asks.length, facts: facts.size, skills: DEPTH.map(d => bank.filter(q => q.dimension === d).length) };
}
const pct = (a, b) => `${b ? Math.round((a / b) * 100) : 0}%`; const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
const lineOf = (label, rows) => `${label.padEnd(24)}${String(sum(rows, 'questions')).padStart(6)}${pct(sum(rows, 'asked'), sum(rows, 'models')).padStart(9)}${pct(sum(rows, 'deep'), sum(rows, 'models')).padStart(8)}${pct(sum(rows, 'copied'), sum(rows, 'asks')).padStart(9)}${(sum(rows, 'asks') / Math.max(1, sum(rows, 'facts'))).toFixed(1).padStart(10)}   ${DEPTH.map((_, i) => rows.reduce((n, r) => n + r.skills[i], 0)).join('/')}`;

/* Seven questions of each version and four model ones per fresh file: every skill in turn, so that no version is judged by its easy ones. */
function sample(bank, count, seed) {
  const lanes = DEPTH.map(d => bank.filter(q => q.dimension === d && q.type !== 'explain' && q.type !== 'matching').sort((a, b) => hash(seed + a.id) - hash(seed + b.id))); const out = [];
  for (let i = 0; out.length < count && lanes.some(l => l.length > i); i += 1) for (const l of lanes) if (l[i] && out.length < count) out.push(l[i]); return out;
}
const sheetRow = q => (q.type === 'truefalse' ? { prompt: `True or false? ${q.payload.statement}`, options: ['True', 'False'], right: q.payload.correct ? 'True' : 'False' } : { prompt: q.prompt, options: q.payload.options.map(o => o.text), right: q.payload.options.find(o => q.payload.correct.includes(o.id)).text });

async function main() {
  const args = process.argv.slice(2); const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : ''; }; const here = path.join(__dirname, '..'); const from = opt('from') ? path.resolve(opt('from')) : ''; const seed = opt('seed') || '1';
  if (opt('sheet')) {
    const rows = []; const also = opt('also') ? JSON.parse(fs.readFileSync(opt('also'), 'utf8')).rows : [];
    for (const name of names.filter(n => setOf(n) === 'fresh')) {
      const add = (origin, skill, row) => rows.push({ origin, skill, file: name, ...row }); for (const [origin, root] of [['new', here], ...(from ? [['old', from]] : [])]) for (const q of sample(await bankOf(name, root), 7, seed)) add(origin, q.dimension, sheetRow(q));
      for (const m of modelOf(name).sort((a, b) => hash(seed + a.prompt) - hash(seed + b.prompt)).slice(0, 4)) add('model', m.skill, { prompt: m.prompt, options: m.options.sort((a, b) => hash(a) - hash(b)), right: m.right });
      for (const got of also.filter(x => x.file === name)) for (const q of got.questions) add('ai', got.skill, { prompt: q.prompt, options: [...q.options].sort((a, b) => hash(a) - hash(b)), right: q.right });
    }
    rows.sort((a, b) => a.file.localeCompare(b.file) || hash(seed + a.prompt + a.right) - hash(seed + b.prompt + b.right)); const key = rows.map((r, i) => ({ n: i + 1, origin: r.origin, skill: r.skill })); const out = opt('sheet');
    fs.writeFileSync(out, JSON.stringify(rows.map(({ origin: _o, skill: _s, ...r }, i) => ({ n: i + 1, ...r })), null, 1)); fs.writeFileSync(out.replace(/\.json$/, '.key.json'), JSON.stringify(key)); console.log(`${rows.length} questions in ${out}`); return;
  }
  const only = args.filter(a => names.includes(a)); const rows = []; for (const name of only.length ? only : names) rows.push(measure(name, await bankOf(name, from || here)));
  if (args.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); return; }
  console.log('file                     bank    asked    deep   copied  per fact   recognition/recall/understanding/application');
  for (const fresh of [false, true]) { const own = rows.filter(r => (r.set === 'fresh') === fresh); if (!own.length) continue; for (const r of own) console.log(lineOf(r.name, [r])); console.log(`${lineOf(fresh ? 'ALL fresh' : 'ALL used while improving', own)}\n`); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { bankOf, measure, names };
