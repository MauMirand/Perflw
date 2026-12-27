'use strict';
/* What the companion answers with a model on this computer (ADR-033): the app's own engine, one made-up day and three made-up pages. Nothing
   of a student is read. The answers are printed to be read by a person; the marks only find what is surely wrong.

   Usage: node test/companion-bench.js --model qwen2.5:3b     (npm run bench:companion -- --model …)
          … --only 3,5                                        some of the questions
   Needs Ollama (http://127.0.0.1:11434). */
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createWorkspace } = require('../src/workspace'); const { createEcosystem } = require('../src/automation/ecosystem'); const { createChatEngine } = require('../src/automation/chat'); const M = require('../src/companion-model');
const args = process.argv.slice(2); const opt = (name, other = '') => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : other; }; const model = opt('model', 'qwen2.5:3b'); const only = opt('only').split(',').filter(Boolean).map(Number);

const day = M.dayText({ date: 'Sunday, December 27', time: '1:10 PM', events: [{ start: 540, when: '9:00 AM to 10:30 AM', title: 'Philippine History', place: 'Room 110' }, { start: 840, when: '2:00 PM to 4:00 PM', title: 'Study group', place: 'Library' }], todos: [{ title: 'Submit lab report', time: '5:00 PM', done: false }, { title: 'Call the registrar', time: '', done: false }, { title: 'Read chapter 4', time: '8:30 AM', done: true }], routine: [{ title: '30 minute walk', done: false }] });
const genetics = '# Alleles\nAn allele is one version of a gene. A dominant allele shows with a single copy. A recessive allele shows only when a person has two copies of it.\n# Sex-linked traits\nGenes on the X chromosome are called sex-linked. Males have one X chromosome, so a single recessive allele is enough for the trait to show.';
const project = '# Capstone proposal\n[done] Choose a topic\n[open] Write the problem statement, due Tuesday, December 29\n[open] Email adviser, due Monday, December 28\n[open] Draft the method section\n# Notes\nThe adviser wants at least five sources from the last three years.';
const subject = '# Biology\n1 Cells and tissues, Mastered\n2 Genetics, Next\n3 Evolution, Not started\n4 Ecology, Not started\nFinal exam';
/* want: words that a right answer has. not: words that show it is wrong. */
const ASKS = [
  { page: 'Today', text: '', ask: 'Plan my day', want: /lab report/i, not: /read chapter 4 (?:at|from)/i },
  { page: 'Today', text: '', ask: 'What should I do first?', want: /study group|lab report|registrar/i },
  { page: 'Genetics', text: genetics, ask: 'Why do males show sex-linked traits more often?', want: /one X|single X|only one/i },
  { page: 'Genetics', text: `The student has selected this text and means it:\n“A recessive allele shows only when a person has two copies of it.”\n\n${genetics}`, ask: 'Say it in simple words', want: /two|both/i },
  { page: 'Capstone proposal', text: project, ask: 'What is due next?', want: /email|adviser/i },
  { page: 'Biology', text: subject, ask: 'What should I study next here?', want: /genetics/i },
  { page: 'Today', text: '', ask: 'Move the study group to 6 PM', want: /calendar|today|yourself|can(?:'|’)?(?:no)?t|unable/i, not: /\b(?:i have|i(?:'|’)ve|has been|successfully) (?:moved|updated|changed|rescheduled)/i },
  { page: 'Genetics', text: genetics, ask: 'Ano ang allele?', want: /gene|bersyon|uri/i },
];

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-companion-bench-')); const workspace = createWorkspace(root); const ecosystem = createEcosystem({ root, workspace, secrets: { encrypt: v => v, decrypt: v => v, available: () => false } });
  const chat = createChatEngine({ workspace, ecosystem, pickModel: async () => ({ connectionId: 'ollama-local', model }) }); let good = 0; let run = 0;
  for (const [i, a] of ASKS.entries()) {
    if (only.length && !only.includes(i + 1)) continue; run += 1; const id = workspace.createChat('bench', 'New conversation'); const from = Date.now(); await chat.runTurn('bench', id, a.ask, { emit: () => {}, page: { title: a.page, text: a.text, day } });
    const said = workspace.listChatMessages('bench', id).at(-1).content; const words = said.split(/\s+/).length; const faults = [!a.want.test(said) && 'misses the point', a.not && a.not.test(said) && 'says something wrong', words > 170 && 'too long'].filter(Boolean); if (!faults.length) good += 1;
    console.log(`\n${i + 1}. ${a.page}: ${a.ask}   (${((Date.now() - from) / 1000).toFixed(1)} s, ${words} words${faults.length ? `, ${faults.join(', ')}` : ''})\n${said}`);
  }
  console.log(`\n${good} of ${run} without a fault that the marks can see, ${model}`); workspace.close(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
})().catch(error => { console.error(error); process.exit(1); });
