'use strict';
/* LS-017/LS-018: the AI jobs with a fake runAgent: valid output is kept, everything doubtful is rejected, the score is code's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const coach = require('../src/learning-coach');
const model = require('../src/assessment-model');

const sections = [
  { number: '1', title: 'Ionic bonds', description: 'Atoms swap electrons and stick together.', keyPoints: ['Ions form when electrons transfer.', 'Opposite charges attract strongly.'] },
  { number: '2', title: 'Covalent bonds', description: 'Atoms share electron pairs.', keyPoints: ['Shared pairs hold atoms together.'] },
];
const excerpts = coach.excerptsOf(sections);
const provenance = { provider: 'ollama-local', model: 'qwen2.5:7b', agentId: 'agent-1', promptVersion: coach.PROMPT_VERSION, generatedAt: '2026-11-24T10:00:00.000Z' };
const ctx = { subjectId: 's1', topicId: 't1', excerpts, provenance };
const good = {
  type: 'truefalse', prompt: 'True or false: ions form by electron transfer?', dimension: 'recognition', difficulty: 1, explanation: 'Because electrons move between atoms.',
  payload: { statement: 'Ions form when electrons transfer.', correct: true, requireJustification: false },
  source: { section: '1', quote: 'Ions form when electrons transfer.' },
};

test('a valid question with a real quote is kept as an unreviewed, attributed draft', () => {
  const { questions, rejected } = coach.parseQuestions(JSON.stringify({ questions: [good] }), ctx);
  assert.equal(rejected.length, 0); assert.equal(questions.length, 1);
  const q = questions[0];
  assert.equal(q.origin, 'generated'); assert.equal(q.review, 'unreviewed', 'D3: a person approves it before pre-tests and finals');
  assert.deepEqual(q.provenance.model, 'qwen2.5:7b'); assert.equal(q.source[0].section, '1');
});

test('JSON in a fence or surrounded by words is accepted; anything else is rejected without a guess', () => {
  const wrapped = `Here you go:\n\`\`\`json\n${JSON.stringify({ questions: [good] })}\n\`\`\`\nHope that helps.`;
  assert.equal(coach.parseQuestions(wrapped, ctx).questions.length, 1);
  for (const text of ['not json at all', '', '{"questions":"nope"}', '[1,2,3]', undefined]) {
    const r = coach.parseQuestions(text, ctx);
    assert.equal(r.questions.length, 0, String(text)); assert.match(r.rejected[0].reason, /usable JSON/);
  }
});

test('a missing, short or invented citation is rejected', () => {
  const cases = {
    'no source': { ...good, source: undefined },
    'empty quote': { ...good, source: { section: '1', quote: '' } },
    'short quote': { ...good, source: { section: '1', quote: 'ions' } },
    'invented quote': { ...good, source: { section: '1', quote: 'Electrons are made of tiny pink elephants.' } },
  };
  for (const [name, bad] of Object.entries(cases)) {
    const r = coach.parseQuestions(JSON.stringify({ questions: [bad] }), ctx);
    assert.equal(r.questions.length, 0, name); assert.match(r.rejected[0].reason, /quote|citation/i, name);
  }
});

test('a question that fails validateQuestion is rejected with the validator reason; the good ones around it survive', () => {
  const broken = { ...good, payload: { statement: 'Ions form when electrons transfer.', correct: 'yes' } };
  const r = coach.parseQuestions(JSON.stringify({ questions: [good, broken, { ...good, difficulty: 9 }, good] }), ctx);
  assert.equal(r.questions.length, 2); assert.equal(r.rejected.length, 2);
  assert.ok(r.rejected.every(x => /payload|difficulty/.test(x.reason)));
});

test('generateQuestions: success, nothing to write from, AI unavailable, and an aborted run', async () => {
  const calls = [];
  const ecosystem = { getAgent: () => ({ config: { provider: { connectionId: 'ollama-local' } } }), runAgent: async (userId, args) => { calls.push(args); return /^Answer this question/.test(args.prompt) ? JSON.stringify({ answer: good.payload.correct }) : JSON.stringify({ questions: [good] }); } };
  const agents = { ready: async () => ({ id: 'agent-1', name: 'Writer', model: 'qwen2.5:7b' }) };
  const c = coach.createLearningCoach({ ecosystem, agents, now: () => Date.parse('2026-11-24T10:00:00Z') });
  const out = await c.generateQuestions('u', { subjectId: 's1', topic: { id: 't1', title: 'Ionic bonds' }, sections, types: ['truefalse'], dimensions: ['recognition'], count: 3 });
  assert.equal(out.questions.length, 1); assert.equal(out.provenance.provider, 'ollama-local');
  assert.match(calls[0].prompt, /Write ONE truefalse question[\s\S]*\[1\] Ionic bonds/); assert.equal(calls[0].temperature, 0.5);
  assert.ok(calls.some(c => /^Answer this question/.test(c.prompt) && c.temperature === 0), 'each draft is answered blind and kept only when the key holds');
  await assert.rejects(() => c.generateQuestions('u', { subjectId: 's1', topic: { id: 't1', title: 'X' }, sections: [], types: ['choice'], dimensions: ['recall'], count: 1 }), /no analysed text/);
  const off = coach.createLearningCoach({ ecosystem, agents: { ready: async () => ({ missing: 'No AI model is available.' }) } });
  await assert.rejects(() => off.generateQuestions('u', { subjectId: 's1', topic: { id: 't', title: 'T' }, sections, types: ['choice'], dimensions: ['recall'], count: 1 }), /No AI model is available\. You can still write your own questions/);
  assert.deepEqual(await off.status('u'), { available: false, reason: 'No AI model is available.' });
  assert.equal((await c.status('u')).available, true);
  const aborting = coach.createLearningCoach({ ecosystem: { ...ecosystem, runAgent: async () => { throw new Error('This request was stopped.'); } }, agents });
  await assert.rejects(() => aborting.generateQuestions('u', { subjectId: 's1', topic: { id: 't1', title: 'T' }, sections, types: ['choice'], dimensions: ['recall'], count: 1 }), /stopped/);
});

// ───────── grading
const explain = { id: 'q1', type: 'explain', prompt: 'Why is NaCl hard to melt?', points: 2, payload: { rubric: [{ id: 'c1', criterion: 'Mentions ions', points: 1 }, { id: 'c2', criterion: 'Mentions strong attraction', points: 1 }], modelAnswer: 'Strong ionic attraction.' } };

test('grading: per-criterion verdicts are kept, unknown ids dropped, absent ids count as missing, confidence defaults to low', () => {
  const ok = coach.parseVerdicts(JSON.stringify({ criteria: [{ id: 'c1', verdict: 'met', reason: 'Names ions.' }, { id: 'zzz', verdict: 'met' }], confidence: 'high', score: 99 }), explain);
  assert.equal(ok.ok, true); assert.equal(ok.confidence, 'high');
  assert.deepEqual(ok.verdicts.map(v => [v.id, v.verdict]), [['c1', 'met'], ['c2', 'missing']]);
  assert.equal(coach.parseVerdicts(JSON.stringify({ criteria: [{ id: 'c1', verdict: 'met' }] }), explain).confidence, 'low');
});

test('grading: a model-supplied number is ignored, the score comes from scoreFromCriteria', () => {
  const parsed = coach.parseVerdicts(JSON.stringify({ criteria: [{ id: 'c1', verdict: 'met' }, { id: 'c2', verdict: 'partly' }], score: 2, total: 2, confidence: 'medium' }), explain);
  assert.equal(model.scoreFromCriteria(explain, parsed.verdicts), 1.5, '1 + 0.5 of 2 points, not the 2 the model claimed');
});

test('grading: unusable output keeps the answer pending (no guessed score)', () => {
  for (const text of ['no json', '{"criteria":[]}', '{"criteria":[{"id":"c1","verdict":"great"}]}', '{"criteria":"x"}']) assert.equal(coach.parseVerdicts(text, explain).ok, false, text);
});

test('gradeOpenAnswer: prompt carries the rubric but not a score request; failures say what happens next', async () => {
  let prompt = '';
  const agents = { ready: async () => ({ id: 'g', name: 'Grader', model: 'm' }) };
  const ecosystem = { getAgent: () => ({ config: { provider: { connectionId: 'ollama-local' } } }), runAgent: async (u, args) => { prompt = args.prompt; return JSON.stringify({ criteria: [{ id: 'c1', verdict: 'met' }, { id: 'c2', verdict: 'met' }], confidence: 'high' }); } };
  const c = coach.createLearningCoach({ ecosystem, agents });
  const out = await c.gradeOpenAnswer('u', { question: explain, answerText: 'Ions attract strongly.', sections });
  assert.equal(out.ok, true); assert.match(prompt, /c1: Mentions ions/); assert.match(prompt, /Do not give a score/); assert.equal(out.provenance.model, 'm');
  await assert.rejects(() => c.gradeOpenAnswer('u', { question: explain, answerText: '   ', sections }), /no answer to grade/);
  await assert.rejects(() => c.gradeOpenAnswer('u', { question: { ...explain, payload: {} }, answerText: 'x', sections }), /no rubric/);
  const bad = coach.createLearningCoach({ ecosystem: { ...ecosystem, runAgent: async () => 'rubbish' }, agents });
  await assert.rejects(() => bad.gradeOpenAnswer('u', { question: explain, answerText: 'x', sections }), /stays waiting; you can grade it yourself/);
});

// ───────── side-note help (D8) and note explanations
test('cleanProse drops empty and NOT_IN_FILE replies and caps the length', () => {
  assert.equal(coach.cleanProse('', 100), null); assert.equal(coach.cleanProse('NOT_IN_FILE', 100), null); assert.equal(coach.cleanProse('  not_in_file.  ', 100), null);
  assert.equal(coach.cleanProse('GAPS:\n- one', 100), 'GAPS:\n- one');
  assert.ok(coach.cleanProse('x'.repeat(500), 100).length <= 100);
});

test('checkNote: reads the note against the excerpts, never rewrites it, and refuses when the file does not relate', async () => {
  let prompt = '';
  const agents = { ready: async (u, role) => { assert.equal(role, 'assistant'); return { id: 'as', name: 'Assistant', model: 'm' }; } };
  const make = reply => coach.createLearningCoach({ ecosystem: { getAgent: () => ({ config: { provider: { connectionId: 'ollama-local' } } }), runAgent: async (u, args) => { prompt = args.prompt; return reply; } }, agents });
  const out = await make('GAPS:\n- Lattices are missing.\nUNCLEAR:\n- none').checkNote('u', { noteText: 'Ions attract.', sections });
  assert.match(out.text, /^GAPS:/); assert.equal(out.provenance.model, 'm');
  assert.match(prompt, /Do NOT rewrite the note/); assert.match(prompt, /NOTE: Ions attract\./);
  await assert.rejects(() => make('NOT_IN_FILE').checkNote('u', { noteText: 'Cats.', sections }), /Nothing in your file relates/);
  await assert.rejects(() => make('x').checkNote('u', { noteText: '  ', sections }), /note is empty/);
  await assert.rejects(() => make('x').checkNote('u', { noteText: 'Ions.', sections: [] }), /no analysed text/);
});

test('explainMistakes: grounded explanation, or null when the file does not cover it', async () => {
  const agents = { ready: async () => ({ id: 'as', name: 'A', model: 'm' }) };
  const make = reply => coach.createLearningCoach({ ecosystem: { getAgent: () => ({ config: { provider: { connectionId: 'x' } } }), runAgent: async () => reply }, agents });
  assert.match((await make('Ions attract [1].').explainMistakes('u', { topicTitle: 'Ionic', missed: ['Why?'], sections })).text, /Ions attract/);
  assert.equal(await make('NOT_IN_FILE').explainMistakes('u', { topicTitle: 'Ionic', missed: ['Why?'], sections }), null);
  assert.equal(await make('x').explainMistakes('u', { topicTitle: 'Ionic', missed: [], sections }), null);
  assert.equal(await make('x').explainMistakes('u', { topicTitle: 'Ionic', missed: ['Why?'], sections: [] }), null);
});

test('writeQuestions: every uncovered fact once (up to the cap), facts already in the bank skipped, nothing left = exhausted', async () => {
  const excerpts = coach.excerptsOf([{ number: '1', title: 'Bonds', description: 'Ionic bonds form by electron transfer between atoms.', keyPoints: ['Covalent bonds share a pair of electrons.', 'Metallic bonds hold ions in a sea of electrons.'] }]);
  const ctx = { subjectId: 's1', topicId: 't1', provenance: { provider: 'test', model: 'm', agentId: 'a', promptVersion: 'p', generatedAt: '2026-11-27T00:00:00.000Z' } };
  const run = async prompt => {
    if (/^Answer this question/.test(prompt)) return '{"answer":true}';
    const fact = (/Ask about THIS fact of the excerpt: "([^"]+)"/.exec(prompt) || [])[1];
    return JSON.stringify({ statement: fact, correct: true, dimension: 'recall', difficulty: 1 });
  };
  const all = await coach.writeQuestions(run, { topicTitle: 'Bonds', excerpts, types: ['truefalse'], dimensions: ['recall'], count: 25, ctx });
  assert.equal(all.questions.length, 3, 'one question per fact, no more, even with a cap of 25');
  assert.equal(new Set(all.questions.map(q => q.payload.statement)).size, 3);
  const rest = await coach.writeQuestions(run, { topicTitle: 'Bonds', excerpts, types: ['truefalse'], dimensions: ['recall'], count: 25, ctx, exclude: ['Covalent bonds share a pair of electrons.'] });
  assert.equal(rest.questions.length, 2, 'a fact the bank already covers is skipped');
  const none = await coach.writeQuestions(run, { topicTitle: 'Bonds', excerpts, types: ['truefalse'], dimensions: ['recall'], count: 25, ctx, exclude: all.questions.map(q => q.source[0].quote) });
  assert.equal(none.questions.length, 0); assert.equal(none.exhausted, true);
});

test('writeQuestions: a question that points at "Slide 19" or "the text" is rejected; generic excerpt titles are hidden from the model', async () => {
  const excerpts = coach.excerptsOf([{ number: '19', title: 'Slide 19', description: 'Managers satisfice when information is incomplete.', keyPoints: [] }]);
  assert.equal(excerpts[0].title, 'Key points');
  const ctx = { subjectId: 's1', topicId: 't1', provenance: { provider: 'test', model: 'm', agentId: 'a', promptVersion: 'p', generatedAt: '2026-11-27T00:00:00.000Z' } };
  const prompts = [];
  const run = async prompt => { prompts.push(prompt); return /^Answer this question/.test(prompt) ? '{"answer":true}' : JSON.stringify({ statement: 'According to the text, managers satisfice when information is incomplete.', correct: true }); };
  const out = await coach.writeQuestions(run, { topicTitle: 'Decisions', excerpts, types: ['truefalse'], dimensions: ['recall'], count: 5, ctx });
  assert.equal(out.questions.length, 0);
  assert.ok(out.rejected.every(r => /instead of standing on its own/.test(r.reason)));
  assert.ok(!/Slide 19/.test(prompts[0]) && /never mention a slide, page/.test(prompts[0]));
});

// ───────── questions for one skill (ADR-021)
const shop = coach.excerptsOf([{ number: '2', title: 'Demand', description: 'Demand is the amount of a good that buyers want at each price.', keyPoints: ['When the price of a good rises, buyers want less of it.', 'STATEMENT OF THE LAW OF DEMAND', 'The demand curve slopes down.'] }]);
const reply = (prompt, options, correct, dimension = 'recognition') => JSON.stringify({ prompt, options, correct, dimension, difficulty: 2 });
const cases = ['She sells fewer cakes', 'She sells more cakes', 'She sells just as many', 'She sells no bread'];
/* A model that writes `text` and, asked blind, picks the option `knows` says. */
const fake = (text, knows, seen = []) => async prompt => { seen.push(prompt); if (!/^Answer this question/.test(prompt)) return text; const row = [...prompt.matchAll(/^\((\w)\) (.+)$/gm)].find(m => knows(m[2], prompt)); return JSON.stringify({ answer: row ? row[1] : 'a' }); };
const write = (run, dimension, over = {}) => coach.writeQuestions(run, { topicTitle: 'Demand', excerpts: shop, types: ['choice'], dimensions: [dimension], count: 1, ctx, ...over });

test('application: a new case is asked for, and the question has the skill it was written for', async () => {
  const seen = []; const out = await write(fake(reply('Mia raises the price of her cakes from 20 to 35 pesos. What happens next?', cases, 'a'), text => text === cases[0], seen), 'application');
  assert.match(seen[0], /new everyday case that is NOT in the excerpt/); assert.ok(!seen.some(p => /THIS fact of the excerpt: "STATEMENT/.test(p)), 'a heading is no fact');
  const [q] = out.questions; assert.equal(q.dimension, 'application', 'not what the model called it'); assert.equal(q.payload.options.find(o => o.id === q.payload.correct[0]).text, cases[0]); assert.equal(q.review, 'unreviewed');
  const plain = await write(fake(reply('When the price of a good rises, what do buyers want?', ['Less of the good', 'More of the good', 'The same', 'None'], 'a'), t => t === 'Less of the good'), 'application');
  assert.equal(plain.questions.length, 0); assert.ok(plain.rejected.every(r => /no new case|tells the fact/.test(r.reason)), JSON.stringify(plain.rejected));
});

test('understanding: a sentence with a reason comes first, and "What is …?" is no understanding', async () => {
  const seen = []; await write(fake(reply('What is demand?', ['An amount', 'A curve', 'A price', 'A shop'], 'a'), () => true, seen), 'understanding').then(out => assert.ok(out.rejected.every(r => /not for an explanation/.test(r.reason)) && !out.questions.length));
  assert.match(seen[0], /THIS fact of the excerpt: "When the price of a good rises/);
});

test('a choice is answered blind twice, with its options turned around: a lucky letter does not count', async () => {
  const text = reply('Mia raises the price of her cakes from 20 to 35 pesos. What happens next?', cases, 'a'); const asked = [];
  const good = await write(fake(text, t => t === cases[0], asked), 'application'); const orders = asked.filter(p => /^Answer/.test(p)).map(p => [...p.matchAll(/^\(\w\) (.+)$/gm)].map(m => m[1]));
  assert.equal(good.questions.length, 1); assert.equal(orders.length, 2); assert.deepEqual(orders[1], [...orders[0]].reverse());
  const lucky = async prompt => (/^Answer/.test(prompt) ? '{"answer":"b"}' : text); const out = await write(lucky, 'application'); assert.equal(out.questions.length, 0); assert.ok(out.rejected.some(r => /did not hold/.test(r.reason)));
});

test('agent UI: Thinking block with checklist and count, Worked for Ns, task bar, stage log', () => {
  const A = require('../src/agent-ui');
  const steps = [{ title: 'Find', status: 'done' }, { name: 'Read <b>', status: 'running' }, { title: 'Answer' }];
  const live = A.thinking({ running: true, label: 'Reading', steps, hooks: true });
  assert.match(live, /Thinking…/); assert.match(live, /1\/3 done/); assert.match(live, /data-ag-steps/); assert.ok(!live.includes('<b>'), 'escaped');
  assert.match(A.thinking({ running: false, steps, elapsedMs: 12400 }), /Worked for 12s/);
  assert.match(A.taskBar(steps), /1\/3 tasks done/);
  const log = A.pushStage(A.pushStage([], 'Searching'), 'Reading'); assert.deepEqual(log.map(s => s.status), ['done', 'running']);
  assert.deepEqual(A.finishStages(log, false).map(s => s.status), ['done', 'failed']);
});

test('plain words may say it more simply, never add to it', () => {
  const text = 'Steam engines freed factories from rivers because mills no longer needed water power. James Watt improved the engine around 1769. It used 75% less coal.'; const good = 'With steam engines, factories no longer needed rivers for power.'; const say = plain => { const out = coach.parsePlain(JSON.stringify({ plain }), text); return out && out.plain; };
  assert.equal(say(good), good); assert.equal(say('Steam engines freed 500 factories from the rivers of England.'), null, 'a number that is not in the text'); assert.equal(say('Bananas are yellow and monkeys enjoy eating them all day.'), null, 'about something else'); assert.equal(say(text), null, 'the same words again'); assert.equal(say('Short.'), null); assert.equal(coach.parsePlain('no json', text), null);
  for (const more of ['It’s like when you really want a toy but your piggy bank is empty.', 'It is like a phone that needs no cable.', 'Imagine a mill on a hill.', 'It started in the year 1769.', 'There were 300 of them.']) assert.equal(say(`${good} ${more}`), good, `without: ${more}`);
  assert.equal(say(`${good} It got better around 1769. The new one needed 75% less coal.`), `${good} It got better around 1769. The new one needed 75% less coal.`, 'numbers as exact as in the text');
  assert.equal(say('Factories no longer needed rivers for power for power for power.'), 'Factories no longer needed rivers for power.', 'the same words twice in a row'); assert.equal(say('Factories had steam engines, and mills had steam engines too.'), 'Factories had steam engines, and mills had steam engines too.');
  const prompt = coach.buildPlainPrompt({ topicTitle: 'The Industrial Revolution', title: 'Steam', text }); assert.match(prompt, /^Say this part of a student's file about "The Industrial Revolution"/); assert.ok(prompt.includes(text));
});

test('the model directs a scene only with what the app has drawn', () => {
  const text = 'Steam engines freed factories from rivers because mills no longer needed water power.'; const talk = [{ ask: 'What did steam engines do?', tell: 'They freed factories from rivers.' }, { ask: 'But why?', tell: 'Mills no longer needed water power.' }];
  const read = (moves, lines = 2, plain = 'With steam engines, factories no longer needed rivers for power.') => (coach.parsePlain(JSON.stringify({ plain, moves }), text, lines) || {}).direct; const good = [{ ask: 'wonder', tell: 'explain' }, { ask: 'think', tell: 'point' }];
  assert.deepEqual(read(good), { moves: good }); assert.deepEqual(read(good, 2, ''), { moves: good }, 'also when its plain words are of no use'); assert.equal(read([good[0]]), undefined, 'one line has no movement: the usual ones stay');
  assert.deepEqual(read([good[0], { ask: 'explode', tell: 'point' }]).moves[1], { ask: '', tell: 'point' }, 'a name that does not exist'); assert.deepEqual(read([good[0], { ask: 'nod', tell: 'explain' }]).moves[1], { ask: 'nod', tell: '' }, 'the same one twice in a row');
  assert.equal(read('dance'), undefined); assert.equal(read([], 0), undefined, 'nothing to direct'); assert.equal(read([{ ask: 'constructor', tell: 'toString' }, {}]), undefined); assert.equal(read([null, null]), undefined);
  const prompt = coach.buildPlainPrompt({ topicTitle: 'Steam', title: 'Steam', text, talk }); assert.ok(prompt.includes('1. Round: What did steam engines do? Tall: They freed factories from rivers.')); assert.match(prompt, /one entry for each of the 2 lines/); assert.match(prompt, /wonder \(asks something new\)/); assert.doesNotMatch(coach.buildPlainPrompt({ topicTitle: 'Steam', title: 'Steam', text }), /Round/);
  const shape = coach.plainFormat(2); assert.equal(shape.properties.moves.minItems, 2); assert.ok(shape.required.includes('moves')); assert.ok(!coach.plainFormat(0).required.includes('moves'));
});
