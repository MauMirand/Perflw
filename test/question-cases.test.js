'use strict';
/* Application questions with an AI (src/question-cases.js, ADR-022): the model writes only the case. What is asked, the right answer and
   the wrong ones are the file's, and a case that does not belong to its idea is not kept. */
const test = require('node:test');
const assert = require('node:assert/strict');
const cases = require('../src/question-cases');
const coach = require('../src/learning-coach');
const model = require('../src/assessment-model');
const samples = [...require('./fixtures/question-files'), ...require('./fixtures/qgen-corpus')];
const file = title => samples.find(s => s.title === title);
const frames = title => cases.framesOf(file(title).sections, file(title));
const idea = (title, word) => frames(title).find(f => f.word && f.word.toLowerCase() === word);

test('a frame is a sentence of the file: an idea, or what follows from something', () => {
  const money = frames('Financial statements'); const loss = money.find(f => f.kind === 'effect');
  assert.equal(loss.happens, 'Expenses are higher than revenue'); assert.equal(loss.right, 'The company reports a net loss'); assert.ok(loss.wrong.includes('The company reports a net profit'), 'its opposite is the first wrong answer');
  assert.deepEqual(loss.check.slice(0, 2), ['Expenses are higher than revenue', 'Expenses are lower than revenue']);
  assert.deepEqual(money.find(f => f.happens === 'Dividends').wrong, ['Increase equity', 'Do not change equity'], 'not what else lowers something: it may be true as well'); assert.ok(!money.some(f => f.happens === 'Financial statements'), 'a thing is nothing that happens');
  for (const s of samples) for (const f of cases.framesOf(s.sections, s)) { assert.ok(f.wrong.length >= 2 && !f.wrong.includes(f.right), `${s.title}: ${f.right}`); assert.equal(new Set(f.check).size, f.check.length); assert.ok(f.check.length <= 5); }
});

test('what happened once has no second case, and a file without a frame gives no question', () => {
  assert.deepEqual(frames('The Philippine Revolution'), []); assert.deepEqual(cases.framesOf([], null), []);
  assert.ok(!frames('Chemical bonding').some(f => f.word === 'Fluorine'), 'there is one most electronegative element'); assert.ok(!frames('Chemical bonding').some(f => /difference/.test(f.happens)), 'the difference of what?');
});

test('a wrong word is not another right one', () => {
  assert.ok(!idea('Stakeholders', 'stakeholder').wrong.some(w => /customers|external/i.test(w)), 'customers are stakeholders too'); assert.ok(!idea('Chemical bonding', 'double bond').wrong.includes('Covalent bond'), 'a double bond is one');
  assert.ok(idea('Supply and demand', 'price ceiling').wrong.includes('Price floor'), 'its opposite is not');
});

test('what the model wrote becomes whole sentences without a question', () => {
  assert.equal(cases.tidyCase('  "Case: ana sells 200 loaves for 40 pesos. What is this?" '), 'Ana sells 200 loaves for 40 pesos.'); assert.equal(cases.tidyCase('A shop earns 4.5 million pesos'), 'A shop earns 4.5 million pesos.'); assert.equal(cases.tidyCase('What is revenue?'), ''); assert.equal(cases.tidyCase(null), '');
});

test('a case that gives the answer away, copies the example or says nothing new is refused', () => {
  const revenue = idea('Financial statements', 'revenue'); const loss = frames('Financial statements').find(f => f.kind === 'effect'); const no = (text, frame = revenue, before = []) => cases.caseProblem(text, frame, before);
  const good = 'Ana sells 200 loaves of bread in March for 40 pesos each.'; assert.equal(no(good), '');
  assert.match(no('Ana has a revenue of 8,000 pesos from her small bakery.'), /uses the word/); assert.match(no('Ana sells bread.'), /one or two short/);
  assert.match(no('Mia uses a double-bonded catalyst in her lab to make medicine in half the time.', idea('Chemical bonding', 'double bond')), /uses the word/); assert.equal(no('Ben puts 5,000 pesos into a bakery and gets 100 of its 1,000 shares.', idea('Stakeholders', 'shareholder')), ''); assert.match(no('A company earns money from selling goods or services today.'), /repeats the meaning/); assert.match(no('Expenses of the company are higher than its revenue.', loss), /nothing new/);
  assert.match(no('Lito brings a small wooden boat home from Cebu and puts it on a shelf.'), /copies an example/); assert.match(no('This is an example of Ana and her bakery in the village.'), /talks about the text/);
  assert.match(no('Ana sells 300 loaves of bread in March for 40 pesos each.', revenue, [good]), /same case/);
  const land = frames('Agrarian reform').find(f => f.kind === 'effect'); assert.match(no('The government acquires a 50-acre farm for redistribution and builds a community center on the land.', land, ['Mayor Garcia acquires 50 acres of farmland for redistribution and builds a community center on the site.']), /same case/); assert.match(no('Ana spends more than she earns, so her company reports a net loss of 5,000 pesos.', loss), /already tells/);
  const does = frames('Financial statements').find(f => f.happens === 'A net loss'); assert.match(no('The bakery of Ana reports a net loss of 5,000 pesos in May.', does), /instead of showing it/);
});

/* A model that tells `text` and picks the line that `sees` says, or none. */
const fake = (text, sees, seen = []) => async prompt => {
  seen.push(prompt); if (!/^Read the case/.test(prompt)) return JSON.stringify({ case: typeof text === 'function' ? text(prompt) : text });
  const rows = [...prompt.matchAll(/^\((\w)\) (.+)$/gm)]; return JSON.stringify({ answer: (rows.find(m => sees(m[2])) || rows[rows.length - 1])[1] });
};
const provenance = { provider: 'ollama-local', model: 'qwen2.5:3b', agentId: 'a', promptVersion: coach.PROMPT_VERSION, generatedAt: '2026-12-26T00:00:00.000Z' };
const write = (run, over = {}) => { const s = file('Financial statements'); return coach.writeQuestions(run, { topicTitle: s.title, excerpts: coach.excerptsOf(s.sections), file: s, types: ['choice'], dimensions: ['application'], count: 1, ctx: { subjectId: 's', topicId: 't', fileId: 'f', provenance }, ...over }); };
const profit = 'Ben earns 9,000 pesos at his food stall in May and pays 6,000 pesos for rice, rent and gas.';

test('the question, its answers and its source are the file’s; it waits for the student', async () => {
  const seen = []; const out = await write(fake(profit, line => /^Net income/.test(line), seen)); const [q] = out.questions; assert.equal(out.questions.length, 1, JSON.stringify(out.rejected));
  assert.equal(q.prompt, `${profit} Which word fits this best?`); assert.equal(q.payload.options.find(o => o.id === q.payload.correct[0]).text, 'Net income'); assert.equal(q.payload.options.length, 4);
  assert.equal(q.dimension, 'application'); assert.equal(q.review, 'unreviewed'); assert.equal(q.source[0].quote, 'Net income is what remains after expenses are subtracted from revenue.'); assert.ok(model.validateQuestion(q).ok);
  assert.match(seen[0], /Never use the word "Net income"/i); assert.ok(!/bee/.test(seen[0])); const orders = seen.slice(1, 3).map(p => [...p.matchAll(/^\(\w\) (.+)$/gm)].map(m => m[1])); assert.deepEqual(orders[1].slice(0, -1), [...orders[0].slice(0, -1)].reverse(), 'asked twice, the second time turned around'); assert.equal(orders[0].at(-1), cases.NONE);
});

test('a case that belongs to nothing in the file is dropped, however sure the model is about its key', async () => {
  const out = await write(fake('On a cold morning the bees in the hive huddle close together to keep warm.', () => false)); assert.equal(out.questions.length, 0); assert.ok(out.rejected.every(r => /does not show it/.test(r.reason))); assert.ok(out.calls <= 20, `${out.calls} calls`);
  const lucky = await write(async prompt => (/^Read the case/.test(prompt) ? '{"answer":"b"}' : JSON.stringify({ case: profit }))); assert.equal(lucky.questions.length, 0, 'the same letter twice is not the same line');
  assert.equal((await write(async () => 'no json')).questions.length, 0);
});

test('a sentence that has a case already comes last, and the same case does not come again', async () => {
  const before = [{ prompt: `${profit} Which word fits this best?`, quotes: ['Net income is what remains after expenses are subtracted from revenue.'] }]; const seen = [];
  const out = await write(fake(profit, line => /^Net income/.test(line), seen), { before }); assert.equal(out.questions.length, 0); assert.ok(!/THE IDEA: "Net income/.test(seen[0])); assert.ok(out.rejected.every(r => /same case/.test(r.reason)));
  assert.ok((await write(async () => { throw new Error('never asked'); }, { excerpts: coach.excerptsOf(file('The Philippine Revolution').sections), file: file('The Philippine Revolution') })).exhausted, 'nothing to tell a case about: the model is not started');
});

test('with other skills, application gets its share and the others theirs', async () => {
  const both = async prompt => (/^(Write a short case|Read the case)/.test(prompt) ? fake(profit, line => /^Net income/.test(line))(prompt)
    : /^Answer this/.test(prompt) ? JSON.stringify({ answer: ([...prompt.matchAll(/^\((\w)\) (.+)$/gm)].find(m => /^They pay out cash/.test(m[2])) || [0, 'a'])[1] })
      : JSON.stringify({ prompt: 'Why do dividends make the equity of a company smaller?', options: ['They pay out cash', 'They add shares', 'They raise costs', 'They bring in debt'], correct: 'a' }));
  const out = await write(both, { dimensions: ['understanding', 'application'], count: 2 }); assert.deepEqual(out.questions.map(q => q.dimension).sort(), ['application', 'understanding'], JSON.stringify(out.rejected.slice(0, 4)));
});
