'use strict';
/* Whole questions by a model on this computer (ADR-032): what they are about, what the request shows, what is thrown away. */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../src/question-draft');
const { MODELS } = require('../src/question-models');

const sections = [
  { number: '1', title: 'Digestion', description: 'A layer of mucus protects the stomach wall because hydrochloric acid would otherwise digest it.', keyPoints: ['Mechanical digestion breaks food into smaller pieces, while chemical digestion changes its molecules.', 'When the large intestine absorbs too little water, diarrhea happens.'] },
  { number: '2', title: 'Slide 7', description: 'Villi are tiny folds that increase the surface of the small intestine.', keyPoints: ['The gallbladder was first removed in Berlin in 1882.', 'An adult should drink at least two liters of water a day.'] },
];
const good = { idea: 'The mucus keeps the acid away from the wall.', question: 'What would happen to a stomach that made acid but no mucus?', right: 'The acid would damage the stomach wall', wrong: [{ mistake: 'thinks mucus makes the acid', answer: 'The acid would become much weaker' }, { mistake: 'mixes up two organs', answer: 'The food would stay in the mouth' }, { mistake: 'turns it around', answer: 'The stomach wall would get thicker' }] };
const spot = D.spotsOf(sections, 'understanding')[0];
const problem = (over, more = {}) => D.problemOf(D.tidy({ ...good, ...over }), { spot, skill: 'understanding', ...more });
const optionsIn = prompt => [...prompt.matchAll(/^\((\w)\) (.+)$/gm)].map(m => [m[1], m[2]]);
/* A checker that knows which answers are right: it answers, or judges each one. */
const answers = (right, seen = []) => async prompt => { seen.push(prompt); const own = optionsIn(prompt); return /Judge each answer/.test(prompt) ? Object.fromEntries(own.map(([l, t]) => [l, right(t) ? 'right' : 'wrong'])) : { reason: '', answer: (own.find(([, t]) => right(t)) || ['none'])[0] }; };

test('the model questions: both skills and every kind of sentence, one right answer, three wrong ones of the same length, nothing about the file', () => {
  for (const skill of D.SKILLS) for (const kind of ['cause', 'effect', 'compare', 'meaning', 'rule', 'part']) assert.equal(MODELS.filter(m => m.skill === skill && m.kind === kind).length, 2, `${skill} ${kind}`);
  for (const m of MODELS) {
    assert.equal(Boolean(m.given), m.skill === 'application', m.question); if (m.given) assert.ok(m.given.length > 20);
    assert.equal(m.wrong.length, 3); assert.equal(new Set([m.right, ...m.wrong.map(w => w.answer)]).size, 4, m.question); assert.ok(m.wrong.every(w => w.mistake.length > 8), m.question); assert.match(m.question, /\?$/);
    const lengths = m.wrong.map(w => w.answer.length); assert.ok(m.right.length <= Math.max(...lengths) * 1.5, `the right answer stands out: ${m.question}`);
    const own = { text: m.line, around: [m.line], section: {} }; const q = { idea: m.idea, prompt: m.question, right: m.right, wrong: m.wrong.map(w => w.answer), mistakes: [] };
    assert.equal(D.problemOf(q, { spot: own, skill: m.skill }), 'It copies an example.', m.question);
  }
});

test('what a sentence gives, and which ones a skill takes: reasons first for understanding, no single past event for a new case', () => {
  assert.equal(D.kindOf('Prices rise because demand grows.'), 'cause'); assert.equal(D.kindOf('When costs are higher than income, the shop loses money.'), 'effect'); assert.equal(D.kindOf('Weight changes, whereas mass stays the same.'), 'compare');
  assert.equal(D.kindOf('A partner must sign within 30 days.'), 'rule'); assert.equal(D.kindOf('Osmosis is the movement of water through a membrane.'), 'meaning');
  assert.match(spot.text, /^A layer of mucus/); const order = [{ number: '1', title: 'A', description: 'The body decides who gets water, who gets sugar and who gets salt.', keyPoints: ['Prices rise because demand grows fast.', 'Wages rise because workers are scarce.'] }, { number: '2', title: 'B', description: 'Ships float because they push water away.', keyPoints: [] }];
  assert.deepEqual(D.spotsOf(order, 'understanding').map(s => s.text.split(' ')[0]), ['Prices', 'Ships', 'Wages', 'The'], 'the best sentences of all parts first, in turn, one that only says what the file is about last');
  const cases = D.spotsOf(sections, 'application').map(s => s.text); assert.ok(!cases.some(t => /1882/.test(t))); assert.ok(D.spotsOf(sections, 'understanding').some(s => /1882/.test(s.text)));
  assert.ok(spot.around.length === 3 && spot.around.includes(spot.text), 'the part of the file around it');
});

test('the request: the part of the file, the sentence, two fitting model questions of the same skill, what went wrong before', () => {
  const shown = D.modelsFor(spot, 'understanding'); assert.equal(shown.length, 2); assert.ok(shown.every(m => m.skill === 'understanding' && m.kind === 'cause'));
  const bread = { text: 'Bread dough rises because yeast makes gas in it.', kind: 'cause', around: ['Bread dough rises because yeast makes gas in it.'] }; assert.ok(D.modelsFor(bread, 'application').every(m => !/dough/.test(m.line)), 'never one about the same subject');
  const prompt = D.draftPrompt({ topicTitle: 'Biology', title: 'Digestion', spot, skill: 'understanding', before: ['Why does food move?'], wrongBefore: 'It is too long.' });
  for (const part of [spot.text, 'chemical digestion changes its molecules', shown[0].question, shown[1].question, '- Why does food move?', 'was not used: It is too long.', 'part "Digestion"']) assert.ok(prompt.includes(part), part);
});

test('what is thrown away before anybody answers it', () => {
  assert.equal(problem({}), '');
  assert.match(problem({ wrong: good.wrong.slice(0, 2) }), /missing/); assert.match(problem({ wrong: [good.wrong[0], good.wrong[0], good.wrong[1]] }), /the same/); assert.match(problem({ question: 'The stomach needs mucus against its acid.' }), /does not ask/);
  assert.match(problem({ question: 'According to the file, why does the stomach have mucus?' }), /talks about the file/); assert.match(problem({ right: 'All of the above' }), /all of the above/);
  assert.match(problem({ right: 'The acid would slowly eat into the wall of the stomach until it hurts and bleeds', wrong: ['Nothing', 'More food', 'Less water'].map(answer => ({ mistake: 'x', answer })) }), /much longer/);
  assert.match(problem({ question: 'Would the acid damage the wall of the stomach without mucus, and why?', right: 'The acid would damage the stomach wall' }), /already says/); assert.match(problem({ question: 'Name the thing that protects a stomach?' }), /asks for a fact/);
  assert.match(problem({}, { before: ['What would happen to a stomach with acid but no mucus?'] }), /repeats/);
  assert.match(D.problemOf(D.tidy({ ...good, question: 'Which layer of mucus protects the stomach wall?' }), { spot, skill: 'application' }), /no new situation/);
  // Seen in answers of qwen3.5:4b on 2026-12-26.
  const wrong = (...all) => all.map(answer => ({ mistake: 'x', answer })); const bank = { text: 'Expansionary policy lowers interest rates to encourage borrowing.', around: ['Expansionary policy lowers interest rates to encourage borrowing.'] };
  assert.match(D.problemOf(D.tidy({ question: 'A city wants many new shops to open this year. How should its central bank act?', right: 'Lower interest rates', wrong: wrong('Raise interest rates to fight inflation', 'Raise interest rates', 'Print less money') }), { spot: bank, skill: 'application' }), /say the same/);
  assert.equal(problem({ right: 'Cyan ink', wrong: wrong('Cyan ink and yellow ink', 'Magenta ink', 'Black ink') }), '', 'a list is another answer');
  const shop = { text: 'A sole proprietorship ends when its owner dies.', around: ['A sole proprietorship ends when its owner dies.', 'A corporation goes on when an owner dies.'] };
  assert.match(D.problemOf(D.tidy({ given: 'John owns a sole proprietorship and has died.', question: 'John has just passed away. What happens to his little bakery now?', right: 'The bakery closes for good', wrong: wrong('His son owns it at once', 'The bank runs it', 'It gets a new name') }), { spot: shop, skill: 'application' }), /leaves out what decides it: "John owns/);
  const two = { text: 'Mechanical digestion breaks food into smaller pieces, while chemical digestion changes its molecules.', around: ['Mechanical digestion breaks food into smaller pieces, while chemical digestion changes its molecules.'] };
  assert.match(D.problemOf(D.tidy({ question: 'What is the main difference between mechanical and chemical digestion?', right: 'Chemical digestion changes molecules', wrong: wrong('Mechanical digestion breaks food into pieces', 'Mechanical digestion uses acid', 'Mechanical digestion changes molecules') }), { spot: two, skill: 'understanding' }), /true and names a part of the difference/);
  const same = D.tidy({ question: 'Why does the mucus layer protect the wall of the stomach?', right: 'Hydrochloric acid would otherwise digest the stomach wall', wrong: wrong('It makes the acid that digests all food', 'It keeps the food warm for a long time', 'It moves the food to the small intestine') }); assert.match(D.problemOf(same, { spot, skill: 'understanding', strict: true }), /says this already/); assert.equal(D.problemOf(same, { spot, skill: 'understanding' }), '', 'the second try may');
  assert.equal(D.tidy({ ...good, right: 'b) the acid eats the wall.' }).right, 'The acid eats the wall'); assert.equal(D.tidy('no'), null);
});

test('a question stays when it is answered right from the file and no other answer is right too; else it is written once more', async () => {
  const asked = []; const read = []; const write = async p => { asked.push(p); return good; }; const run = check => D.writeDrafts(write, check, { topicTitle: 'Biology', sections, skill: 'understanding', count: 1 });
  const out = await run(answers(t => t === good.right, read)); const [q] = out.questions; const order = p => optionsIn(p).map(([, t]) => t);
  assert.equal(out.questions.length, 1); assert.equal(out.calls, 3); assert.equal(q.line, spot.text); assert.equal(q.dimension, 'understanding'); assert.equal(q.payload.options.find(o => o.id === q.payload.correct[0]).text, good.right); assert.equal(q.payload.options.length, 4);
  assert.deepEqual(order(read[0]), [...order(read[1])].reverse(), 'the second time the answers are turned around'); assert.ok(read.every(p => !p.includes(good.idea)), 'the check does not see what the writer had in mind');
  const other = await run(answers(t => t === good.wrong[0].answer)); assert.equal(other.questions.length, 0); assert.match(other.rejected[0].reason, /not the right one/); assert.ok(other.calls < 20, 'it gives up'); assert.ok(asked.some(p => /was not used: Answered from the file/.test(p)), 'and says what was wrong');
  const two = await run(async p => (/Judge each/.test(p) ? { ...Object.fromEntries(optionsIn(p).map(([l, t]) => [l, t === good.right ? 'right' : t === good.wrong[1].answer ? 'partly' : 'wrong'])) } : answers(t => t === good.right)(p)));
  assert.equal(two.questions.length, 0); assert.match(two.rejected[0].reason, /"The food would stay in the mouth" could be right as well/); assert.equal((await run(async () => null)).questions.length, 0);
});

test('sentences that have a question are left out; nothing left is said', async () => {
  const all = D.spotsOf(sections, 'understanding').map(s => s.text); const out = await D.writeDrafts(async () => good, answers(() => true), { topicTitle: 'Biology', sections, skill: 'understanding', count: 3, exclude: all });
  assert.deepEqual([out.questions.length, out.calls, out.exhausted], [0, 0, true]);
});
