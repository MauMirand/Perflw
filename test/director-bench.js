'use strict';
/* How a local model directs the scenes of a lesson (ADR-019), with the app's own prompt, schema and checks.

   npm run bench:director            the three files of the learning benchmark, two ideas of each, with qwen2.5:3b in Ollama
     PERFLW_BENCH_MODEL=<name>       another model
     -- --ideas 4                    more ideas of each file
     -- --raw                        the replies as they came

   There is no right answer to compare with. What to look for: does a movement change with the line it belongs to, does the question from daily
   life fit the sentence of the file that answers it, and does "in plain words" say anything that is not in the file. */
const fs = require('node:fs');
const path = require('node:path');
const intel = require('../src/learning-intel');
const maker = require('../src/lesson-maker');
const coach = require('../src/learning-coach');
const { linesOf, lifeOf } = require('../src/lesson-scenes');

const DIR = path.join(__dirname, 'fixtures', 'learning-bench'); const model = process.env.PERFLW_BENCH_MODEL || 'qwen2.5:3b'; const at = process.argv.indexOf('--ideas'); const many = at > 0 ? Number(process.argv[at + 1]) : 2;
async function ask(prompt, lines) {
  const res = await fetch(`${process.env.PERFLW_BENCH_URL || 'http://127.0.0.1:11434'}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: false, format: coach.plainFormat(lines), messages: [{ role: 'user', content: prompt }], options: { temperature: 0.3, num_predict: 320 + 30 * lines } }) });
  if (!res.ok) throw new Error(`Ollama: ${res.status} ${(await res.text()).slice(0, 200)}`); return (await res.json()).message.content;
}
(async () => {
  const sum = { ideas: 0, plain: 0, life: 0, place: 0, lines: 0, own: 0, seconds: 0 }; const used = { ask: {}, tell: {} }; await ask('Say {}', 0); // the first call loads the model
  for (const name of fs.readdirSync(DIR).filter(f => f.endsWith('.md'))) {
    const file = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(DIR, name)), 'md'), { fileName: name, fileType: 'md' }); const lesson = maker.lessonFor({ topic: { id: 't', title: name.replace(/\.md$/, '') }, sections: intel.sectionText(file), file });
    for (const idea of lesson.parts.flatMap(p => p.pages).filter(p => p.kind === 'idea').slice(0, many)) {
      const talk = linesOf(idea); const text = maker.plainText(idea); const started = Date.now(); const reply = await ask(coach.buildPlainPrompt({ topicTitle: lesson.title, title: idea.title, text, talk }), talk.length); const seconds = (Date.now() - started) / 1000;
      const out = coach.parsePlain(reply, text, talk.length); const life = out && lifeOf(idea, out.life); const moves = (out && out.direct && out.direct.moves) || []; const place = (out && out.direct && out.direct.place) || '';
      console.log(`\n${lesson.title}: ${idea.title} (${seconds.toFixed(1)} s)`); idea.beats.forEach((b, i) => { const m = moves[i] || {}; for (const w of ['ask', 'tell']) if (m[w]) { used[w][m[w]] = (used[w][m[w]] || 0) + 1; sum.own += 1; } console.log(`  ${`${m.ask || '-'} / ${m.tell || '-'}`.padEnd(20)} (rules: ${`${b.act.ask} / ${b.act.tell}`.padEnd(18)}) ${talk[i].ask} ${talk[i].tell}`.slice(0, 190)); });
      console.log(`  place   ${place || '-'} (rules: ${idea.place})`); console.log(`  plain   ${(out && out.plain) || 'not kept'}`); console.log(`  life    ${life ? `${life.ask}\n  answer  ${life.tell}` : 'not kept'}`); if (process.argv.includes('--raw') || !out || !life) console.log(`  reply   ${reply.replace(/\s+/g, ' ')}`);
      sum.ideas += 1; sum.seconds += seconds; sum.plain += out && out.plain ? 1 : 0; sum.life += life ? 1 : 0; sum.place += place ? 1 : 0; sum.lines += 2 * talk.length;
    }
  }
  console.log(`\n${model}: ${sum.ideas} ideas, ${(sum.seconds / sum.ideas).toFixed(1)} s each. Kept: plain words ${sum.plain}, daily life ${sum.life}, place ${sum.place}, movements ${sum.own} of ${sum.lines}.`); console.log('used:', JSON.stringify(used));
})().catch(error => { console.error(error.message); process.exit(1); });
