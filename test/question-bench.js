'use strict';
/* How good are the questions Perflw makes from a file (ADR-021)? Run on the sample files of the tests, never on a student's own.

   Usage: node test/question-bench.js                      what question-maker.js makes, without AI: how many, which skills, how many true or false
          node test/question-bench.js --ai qwen2.5:3b      also lets the AI writer make understanding and application questions (needs Ollama)
          … --skill application --count 4                  only this skill, and as many of it for each file (with --ai)
          … --list                                         prints every question, to read them */
const maker = require('../src/question-maker');
const plans = require('../src/question-plan');
const model = require('../src/assessment-model');
const samples = [...require('./fixtures/question-files'), ...require('./fixtures/qgen-corpus')];

const args = process.argv.slice(2); const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : ''; }; const listAll = args.includes('--list');
const words = q => { const p = q.payload; const right = q.type === 'choice' ? p.options.map(o => `${p.correct.includes(o.id) ? '*' : ''}${o.text}`).join(' | ') : q.type === 'truefalse' ? `[${p.correct}] ${p.statement}` : (p.rubric || []).map(r => r.criterion).join(' | '); return `  ${q.dimension.padEnd(13)} ${q.prompt}\n      ${right}`; };

function withoutAi() {
  console.log(`${'File'.padEnd(26)}${['all', ...plans.SKILLS, 'true/false', 'still missing'].map(h => h.padStart(15)).join('')}`);
  for (const s of samples) {
    const made = maker.questionsFor({ subjectId: 's', topic: { id: 't', title: s.title, fileId: 'f', whole: true }, file: s }); const n = d => made.filter(q => q.dimension === d).length;
    const bad = made.filter(q => !model.validateQuestion(q).ok).length; const plan = plans.planOf({ topics: [{ id: 't', title: s.title }], questions: made.map(q => ({ ...q, status: 'active' })), examMin: 0 });
    console.log(`${s.title.slice(0, 25).padEnd(26)}${[made.length, ...plans.SKILLS.map(n), `${Math.round((made.filter(q => q.type === 'truefalse').length / made.length) * 100)}%`, plan.missing].map(v => String(v).padStart(15)).join('')}${bad ? `  ${bad} INVALID` : ''}`);
    if (listAll) made.forEach(q => console.log(words(q)));
  }
}
async function withAi(name) {
  const coach = require('../src/learning-coach'); const { AGENTS, SKILLS } = require('../src/learning-agents');
  const system = `${AGENTS.writer.identity}\n${AGENTS.writer.instructions}\n${String(SKILLS['learning-question-writing'].file).replace(/^---[\s\S]*?---\s*/, '')}`;
  const run = async (prompt, { temperature = 0.4, maxTokens, format } = {}) => {
    const res = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: name, stream: false, ...(format ? { format } : {}), options: { temperature, num_ctx: 4096, ...(maxTokens ? { num_predict: maxTokens } : {}) }, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }) });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`); return (await res.json()).message.content;
  };
  const count = Number(opt('count')) || 2; const skills = [['understanding', ['choice', 'explain']], ['application', ['choice']]].filter(([skill]) => !opt('skill') || opt('skill') === skill);
  for (const s of samples) for (const [skill, types] of skills) {
    const at = Date.now(); const excerpts = coach.excerptsOf(s.sections); const provenance = { provider: 'ollama-local', model: name, agentId: 'bench', promptVersion: coach.PROMPT_VERSION, generatedAt: new Date().toISOString() };
    const out = await coach.writeQuestions(run, { topicTitle: s.title, excerpts, file: s, types, dimensions: [skill], count, ctx: { subjectId: 's', topicId: 't', fileId: 'f', provenance } });
    console.log(`\n${s.title}, ${skill}: ${out.questions.length} of ${count}, ${out.rejected.length} rejected, ${out.calls} calls, ${Math.round((Date.now() - at) / 1000)} s`);
    out.questions.forEach(q => console.log(`${words(q)}\n      file: ${q.source[0].quote}`)); for (const r of new Set(out.rejected.map(x => `${x.reason}${x.text ? ` "${x.text}"` : ''}`))) console.log(`      rejected: ${r}`);
  }
}
(async () => { withoutAi(); if (opt('ai')) await withAi(opt('ai')); })().catch(error => { console.error(`FAIL: ${error.message}`); process.exit(1); });
