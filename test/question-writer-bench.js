'use strict';
/* What a model on this computer writes, question by question (ADR-032). Runs on the PDFs in test/fixtures/pdf-bench, never on a student's own files.

   Usage: node test/question-writer-bench.js --model qwen3.5:4b       understanding and application questions for four files
          … --files motion,acids | --set fresh                        other files; `fresh` ones were not looked at while the prompts were written
          … --skill application --count 3                             one skill, and as many of it for each file
          … --way old                                                 the writer before ADR-032 (question-cases.js, one fact at a time)
          … --think                                                   lets the model think first
          … --check qwen2.5:3b                                        another model reads the answers again
          … --out result.json                                         everything, also for question-quality-bench.js --also
   Needs Ollama (PERFLW_OLLAMA, else http://127.0.0.1:11434). */
const fs = require('node:fs'); const path = require('node:path');
const intel = require('../src/learning-intel'); const coach = require('../src/learning-coach'); const draft = require('../src/question-draft'); const { assembleContext } = require('../src/automation/context'); const { AGENTS, SKILLS } = require('../src/learning-agents');
const DIR = path.join(__dirname, 'fixtures', 'pdf-bench'); const setOf = name => (/^set: (\w+)/m.exec(fs.readFileSync(path.join(DIR, 'text', `${name}.txt`), 'utf8')) || [])[1]; const titleOf = name => (/^title: (.+)/m.exec(fs.readFileSync(path.join(DIR, 'text', `${name}.txt`), 'utf8')) || [0, name])[1];
const args = process.argv.slice(2); const opt = (name, other = '') => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : other; }; const has = name => args.includes(`--${name}`);
const BASE = process.env.PERFLW_OLLAMA || 'http://127.0.0.1:11434'; const MODEL = opt('model', 'qwen3.5:4b'); const CHECK = opt('check', MODEL); const COUNT = Number(opt('count')) || 2; const THINK = has('think'); const OLD = opt('way') === 'old';

/* The same words around a request as in the app. */
const writer = AGENTS.writer; const skill = SKILLS['learning-question-writing']; const body = String(skill.file).replace(/^---[\s\S]*?---\s*/, '');
const system = assembleContext({ agent: { name: writer.name, identity: writer.identity, instructions: writer.instructions, capabilities: writer.capabilities, context: '', resources: [] }, task: '', skills: [{ id: 'learning-question-writing', name: skill.name, description: '', activation: 'always', enabled: true, valid: true, problems: [], triggers: [], references: [] }], loadSkillBody: () => body, loadReference: () => '', budget: { contextWindow: 4096, responseReserve: 1024, maxSkills: 2 } }).system;
const spent = { in: 0, out: 0, inMs: 0, outMs: 0, calls: 0, cut: 0 };
const asking = model => async (prompt, { temperature = 0.4, maxTokens, format, think = false } = {}) => {
  const res = await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: false, think, ...(format ? { format } : {}), keep_alive: '5m', options: { temperature, num_ctx: Number(opt('ctx', '4096')), seed: Number(opt('seed', '1')), ...(maxTokens ? { num_predict: maxTokens } : {}) }, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }) });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`); const got = await res.json();
  spent.calls += 1; spent.in += got.prompt_eval_count || 0; spent.out += got.eval_count || 0; spent.inMs += (got.prompt_eval_duration || 0) / 1e6; spent.outMs += (got.eval_duration || 0) / 1e6; if (got.done_reason === 'length') spent.cut += 1; return got.message.content;
};
async function fileOf(name) { const analysis = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(DIR, 'pdf', `${name}.pdf`)), 'pdf'), { fileName: `${name}.pdf`, fileType: 'pdf' }); return { ...analysis, status: 'ready', text: intel.sectionText(analysis) }; }
const TPL = require('../src/question-templates'); const linesOf = file => TPL.sectionsOf({ id: 't', title: '', whole: true }, { sections: file.text && file.text.length === file.sections.length ? file.text : file.sections });

async function main() {
  const names = opt('files') ? opt('files').split(',') : fs.readdirSync(path.join(DIR, 'model')).map(f => f.replace(/\.txt$/, '')).filter(n => (opt('set') === 'fresh') === (setOf(n) === 'fresh')); const skills = opt('skill') ? [opt('skill')] : draft.SKILLS; const rows = []; const started = Date.now();
  const run = asking(MODEL); const check = asking(CHECK); const json = send => async (p, o) => coach.extractJson(await send(p, o));
  for (const name of names) for (const one of skills) {
    const at = Date.now(); const file = await fileOf(name); const title = titleOf(name); let out;
    if (OLD) { const got = await coach.writeQuestions(run, { topicTitle: title, excerpts: coach.excerptsOf(file.sections), file, types: ['choice'], dimensions: [one], count: COUNT, ctx: { subjectId: 's', topicId: 't', fileId: 'f', provenance: { provider: 'bench', model: MODEL, agentId: 'bench', promptVersion: coach.PROMPT_VERSION, generatedAt: new Date().toISOString() } }, check, whole: false }); out = { ...got, questions: got.questions.map(q => ({ ...q, line: q.source[0].quote })) }; }
    else out = await draft.writeDrafts(json(run), json(check), { topicTitle: title, sections: linesOf(file), skill: one, count: COUNT, think: THINK });
    const seconds = Math.round((Date.now() - at) / 1000); rows.push({ file: name, skill: one, wanted: COUNT, seconds, calls: out.calls, rejected: out.rejected, questions: out.questions.map(q => ({ prompt: q.prompt, options: q.payload.options.map(o => o.text), right: q.payload.options.find(o => q.payload.correct.includes(o.id)).text, idea: q.idea, line: q.line })) });
    console.log(`\n${name}, ${one}: ${out.questions.length} of ${COUNT}, ${out.rejected.length} not used, ${out.calls} requests, ${seconds} s`);
    for (const q of rows[rows.length - 1].questions) console.log(`  ${q.prompt}\n    ${q.options.map(o => (o === q.right ? `*${o}` : o)).join(' | ')}\n    file: ${q.line}`);
    for (const r of out.rejected) console.log(`  not used: ${r.reason}${r.text ? ` ${r.text}` : ''}`);
  }
  const made = rows.reduce((n, r) => n + r.questions.length, 0); const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`\n${MODEL}${THINK ? ', thinking' : ''}${OLD ? ', old way' : ''}: ${made} of ${rows.length * COUNT} in ${seconds} s, ${made ? Math.round(seconds / made) : 0} s each. ${spent.calls} requests, ${Math.round(spent.in / (spent.inMs / 1000 || 1))} tokens/s read, ${Math.round(spent.out / (spent.outMs / 1000 || 1))} written${spent.cut ? `, ${spent.cut} replies cut off` : ''}.`);
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify({ model: MODEL, think: THINK, way: OLD ? 'old' : 'new', seconds, spent, rows }, null, 1));
}
main().catch(error => { console.error(`FAIL: ${error.message}`); process.exit(1); });
