'use strict';
/* What a model on this computer writes, question by question (ADR-032). Runs on the PDFs in test/fixtures/pdf-bench, never on a student's own files.

   Usage: node test/question-writer-bench.js --model qwen3.5:4b       four files: whole questions for understanding, cases for application
          … --files motion,acids | --set fresh                        other files; `fresh` ones were not looked at while the prompts were written
          … --skill application --count 3                             one skill, and as many of it for each file
          … --way old                                                 the writer before ADR-032 (question-cases.js, one fact at a time)
          … --think                                                   lets the model think first
          … --check qwen2.5:3b                                        another model reads the answers again
          … --keep                                                   leaves the model in memory between two questions
          … --threads 2                                              how much of the processor it may take
          … --out result.json                                         everything, also for question-quality-bench.js --also
   Needs Ollama (PERFLW_OLLAMA, else http://127.0.0.1:11434). */
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const intel = require('../src/learning-intel'); const coach = require('../src/learning-coach'); const draft = require('../src/question-draft'); const { assembleContext } = require('../src/automation/context'); const { AGENTS, SKILLS } = require('../src/learning-agents');
const DIR = path.join(__dirname, 'fixtures', 'pdf-bench'); const setOf = name => (/^set: (\w+)/m.exec(fs.readFileSync(path.join(DIR, 'text', `${name}.txt`), 'utf8')) || [])[1]; const titleOf = name => (/^title: (.+)/m.exec(fs.readFileSync(path.join(DIR, 'text', `${name}.txt`), 'utf8')) || [0, name])[1];
const args = process.argv.slice(2); const opt = (name, other = '') => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : other; }; const has = name => args.includes(`--${name}`);
const BASE = process.env.PERFLW_OLLAMA || 'http://127.0.0.1:11434'; const MODEL = opt('model', 'qwen3.5:4b'); const CHECK = opt('check', MODEL); const COUNT = Number(opt('count')) || 2; const THINK = has('think'); const OLD = opt('way') === 'old';

/* The same words around a request as in the app. */
const writer = AGENTS.writer; const skill = SKILLS[args.includes('--way') ? 'learning-question-writing' : 'learning-whole-questions']; const body = String(skill.file).replace(/^---[\s\S]*?---\s*/, '');
const system = assembleContext({ agent: { name: writer.name, identity: writer.identity, instructions: writer.instructions, capabilities: writer.capabilities, context: '', resources: [] }, task: '', skills: [{ id: 'learning-question-writing', name: skill.name, description: '', activation: 'always', enabled: true, valid: true, problems: [], triggers: [], references: [] }], loadSkillBody: () => body, loadReference: () => '', budget: { contextWindow: 4096, responseReserve: 1024, maxSkills: 2 } }).system;
const spent = { in: 0, out: 0, inMs: 0, outMs: 0, calls: 0, cut: 0 };
const asking = model => async (prompt, { temperature = 0.4, maxTokens, format, think = false } = {}) => {
  const res = await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: false, think, ...(format ? { format } : {}), keep_alive: '5m', options: { temperature, num_ctx: Number(opt('ctx', '4096')), ...(opt('threads') ? { num_thread: Number(opt('threads')) } : {}), seed: Number(opt('seed', '1')) + spent.calls, /* another one for each request, or the same draft comes again */ ...(maxTokens ? { num_predict: maxTokens } : {}) }, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }) });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`); const got = await res.json();
  spent.calls += 1; spent.in += got.prompt_eval_count || 0; spent.out += got.eval_count || 0; spent.inMs += (got.prompt_eval_duration || 0) / 1e6; spent.outMs += (got.eval_duration || 0) / 1e6; if (got.done_reason === 'length') spent.cut += 1; return got.message.content;
};
const unload = model => fetch(`${BASE}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, keep_alive: 0 }) }).catch(() => {});
const memory = { before: os.freemem(), least: os.freemem() }; setInterval(() => { memory.least = Math.min(memory.least, os.freemem()); }, 500).unref(); const gb = n => (n / 1024 ** 3).toFixed(2);
async function fileOf(name) { const analysis = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(DIR, 'pdf', `${name}.pdf`)), 'pdf'), { fileName: `${name}.pdf`, fileType: 'pdf' }); return { ...analysis, status: 'ready', text: intel.sectionText(analysis) }; }
const TPL = require('../src/question-templates'); const linesOf = file => TPL.sectionsOf({ id: 't', title: '', whole: true }, { sections: file.text && file.text.length === file.sections.length ? file.text : file.sections });

async function main() {
  const names = opt('files') ? opt('files').split(',') : fs.readdirSync(path.join(DIR, 'model')).map(f => f.replace(/\.txt$/, '')).filter(n => (opt('set') === 'fresh') === (setOf(n) === 'fresh')); const skills = opt('skill') ? [opt('skill')] : ['understanding', 'application']; const rows = []; const started = Date.now();
  const run = asking(MODEL); const check = asking(CHECK); const json = send => async (p, o) => coach.extractJson(await send(p, o));
  for (const name of names) for (const one of skills) {
    const at = Date.now(); const file = await fileOf(name); const title = titleOf(name); const out = { questions: [], rejected: [], calls: 0 }; const tried = [];
    // One at a time and the model unloaded in between, as the app does it.
    for (let turn = 0; out.questions.length < COUNT && turn < COUNT * 2; turn += 1) {
      const used = out.questions.map(q => q.line); let got;
      if (OLD || one !== 'understanding') { got = await coach.writeQuestions(run, { topicTitle: title, excerpts: coach.excerptsOf(file.sections), file, types: ['choice'], dimensions: [one], count: 1, exclude: one === 'application' ? [] : used, before: out.questions.map(q => ({ prompt: q.prompt, quotes: [q.line] })), ctx: { subjectId: 's', topicId: 't', fileId: 'f', provenance: { provider: 'bench', model: MODEL, agentId: 'bench', promptVersion: coach.PROMPT_VERSION, generatedAt: new Date().toISOString() } }, check }); got.questions = got.questions.map(q => ({ ...q, line: q.source[0].quote })); }
      else got = await draft.writeDrafts(json(run), json(check), { topicTitle: title, sections: linesOf(file), count: 1, exclude: [...used, ...tried], before: out.questions.map(q => q.prompt), think: THINK });
      out.questions.push(...got.questions); out.rejected.push(...got.rejected); out.calls += got.calls; tried.push(...(got.tried || [])); if (!has('keep')) await unload(MODEL); if (got.exhausted) break;
    }
    const seconds = Math.round((Date.now() - at) / 1000); rows.push({ file: name, skill: one, wanted: COUNT, seconds, calls: out.calls, rejected: out.rejected, questions: out.questions.map(q => ({ prompt: q.prompt, options: q.payload.options.map(o => o.text), right: q.payload.options.find(o => q.payload.correct.includes(o.id)).text, idea: q.idea, line: q.line })) });
    console.log(`\n${name}, ${one}: ${out.questions.length} of ${COUNT}, ${out.rejected.length} not used, ${out.calls} requests, ${seconds} s`);
    for (const q of rows[rows.length - 1].questions) console.log(`  ${q.prompt}\n    ${q.options.map(o => (o === q.right ? `*${o}` : o)).join(' | ')}\n    file: ${q.line}`);
    for (const r of out.rejected) console.log(`  not used: ${r.reason}${r.text ? ` ${r.text}` : ''}`);
  }
  const made = rows.reduce((n, r) => n + r.questions.length, 0); const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`\n${MODEL}${THINK ? ', thinking' : ''}${OLD ? ', old way' : ''}: ${made} of ${rows.length * COUNT} in ${seconds} s, ${made ? Math.round(seconds / made) : 0} s each. ${spent.calls} requests, ${Math.round(spent.in / (spent.inMs / 1000 || 1))} tokens/s read, ${Math.round(spent.out / (spent.outMs / 1000 || 1))} written${spent.cut ? `, ${spent.cut} replies cut off` : ''}. Free memory: ${gb(memory.before)} GB before, ${gb(memory.least)} at the least, ${gb(os.freemem())} at the end.`);
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify({ model: MODEL, think: THINK, way: OLD ? 'old' : 'new', seconds, spent, rows }, null, 1));
}
main().catch(error => { console.error(`FAIL: ${error.message}`); process.exit(1); });
