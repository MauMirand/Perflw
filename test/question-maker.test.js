'use strict';
/* Questions made from a file's analysis (src/question-maker.js, ADR-015): right answers are what the file says, the same file gives
   the same questions, and nothing gives itself away. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const maker = require('../src/question-maker');
const model = require('../src/assessment-model');
const intel = require('../src/learning-intel');
const corpus = require('./fixtures/qgen-corpus');

const genetics = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'genetics-analysis.json'), 'utf8'));
const make = (file, title = 'Genetics', whole = true) => maker.questionsFor({ subjectId: 's1', topic: { id: 't1', title, fileId: 'f1', whole }, file });
const samples = [[genetics, 'Genetics'], ...[...corpus, ...require('./fixtures/question-files')].map(c => [{ sections: c.sections, keywords: c.keywords || [] }, c.title])];
const answer = q => q.payload.options.find(o => o.id === q.payload.correct[0]).text;
const kind = q => q.id.split('-')[2].replace(/\d$/, ''); // the number is the version of the rule

test('every question passes the question rules and carries its sentence as the source', () => {
  for (const [file, title] of samples) {
    const made = make(file, title); assert.ok(made.length >= 12, `${title}: ${made.length} questions`);
    for (const q of made) {
      const checked = model.validateQuestion(q); assert.ok(checked.ok, `${q.id}: ${checked.errors}`);
      assert.equal(q.origin, 'template'); assert.ok(q.source[0].quote, 'a source sentence'); assert.equal(q.source[0].fileId, 'f1');
    }
    assert.equal(new Set(made.map(q => q.id)).size, made.length, 'ids differ');
  }
});

test('the same file gives the same questions, so making them again adds nothing', () => {
  assert.deepEqual(make(genetics), make(JSON.parse(JSON.stringify(genetics))));
});

test('a gap takes its word out of the sentence and offers other words of the file once each', () => {
  const gaps = make(genetics).filter(q => kind(q) === 'gap'); assert.ok(gaps.length >= 6);
  for (const q of gaps.filter(x => !/^Which of these /.test(x.prompt))) { // a hole at the start is asked as "Which of these …?"
    assert.equal(q.prompt.split(maker.GAP).length, 2, q.prompt); assert.equal(q.dimension, 'recall');
    const texts = q.payload.options.map(o => o.text.toLowerCase()); assert.equal(new Set(texts).size, texts.length, 'no option twice');
    assert.ok(texts.length >= 3);
    const whole = q.prompt.replace('a(n) ', 'a ').replace(maker.GAP, answer(q)); assert.equal(whole.toLowerCase(), q.source[0].quote.toLowerCase(), 'the right word gives the sentence of the file');
    assert.ok(!q.prompt.toLowerCase().includes(answer(q).toLowerCase().replace(/s$/, '')), `the answer is not in the question: ${q.prompt}`);
  }
});

test('true or false: a false one changes exactly one word and says what the file has', () => {
  const made = make(genetics).filter(q => kind(q) === 'truth'); const no = made.filter(q => !q.payload.correct); const yes = made.filter(q => q.payload.correct);
  assert.ok(no.length >= 1 && yes.length >= 1, `${yes.length} true, ${no.length} false`);
  for (const q of yes) assert.equal(q.payload.statement, q.source[0].quote);
  for (const q of no) { assert.notEqual(q.payload.statement, q.source[0].quote); assert.ok(q.explanation.endsWith(q.source[0].quote)); }
});

test('"X is Y" becomes a word and its meaning; a pronoun or a clause does not', () => {
  assert.deepEqual(maker.definitionOf('Homozygous means two of the same allele, such as BB or bb.'), { word: 'Homozygous', meaning: 'Two of the same allele, such as BB or bb', plural: false });
  assert.equal(maker.definitionOf('Mitochondria are known as the powerhouse of the cell.').meaning, 'The powerhouse of the cell');
  for (const text of ['It is surrounded by a double membrane.', 'This is the reason for the change.', 'Cells divide very quickly in young plants.', 'The cell membrane is a membrane around the cell.']) assert.equal(maker.definitionOf(text), null, text);
});

test('numbers: a year gets years, a percentage stays under 100, two numbers are not asked', () => {
  const year = maker.numberIn('The Katipunan was founded in 1892 by Andres Bonifacio.'); assert.equal(year.text, '1892'); assert.ok(year.others.every(n => /^1[89]\d\d$/.test(n) && n !== '1892'));
  const share = maker.numberIn('Only one of those four is bb, so the chance is 25%.'); assert.equal(share.text, '25%'); assert.ok(share.others.every(n => parseFloat(n) <= 100 && n.endsWith('%')));
  assert.equal(maker.numberIn('It grew from 25,000 people in 1772 to 300,000 by 1850.'), null);
  assert.equal(maker.numberIn('You carry 2 copies of each gene.'), null);
});

test('a topic asks about its own part of the file; the rest only lends words', () => {
  const made = make(genetics, '3 Punnett squares', false); assert.ok(made.length);
  for (const q of made.filter(x => ['gap', 'truth'].includes(kind(x)))) assert.equal(q.source[0].section, '3 Punnett squares');
});

test('most questions ask for more than true or false, and every skill a file can carry is asked', () => {
  const counts = samples.map(([file, title]) => {
    const made = make(file, title); const share = made.filter(q => q.type === 'truefalse').length / made.length;
    assert.ok(share <= 0.36, `${title}: ${Math.round(share * 100)}% true or false`);
    for (const skill of ['recognition', 'recall', 'understanding']) assert.ok(made.filter(q => q.dimension === skill).length >= 4, `${title}: ${skill}`);
    return made.filter(q => q.dimension === 'application').length;
  });
  assert.ok(counts.filter(Boolean).length >= 3, `application questions: ${counts}`);
});

test('no question gives itself away or can be read two ways', () => {
  for (const [file, title] of samples) for (const q of make(file, title).filter(x => x.type === 'choice')) {
    const texts = q.payload.options.map(o => o.text); const at = `${title}: ${q.prompt} [${texts.join(' | ')}]`;
    assert.equal(new Set(texts.map(t => t.toLowerCase())).size, texts.length, `the same option twice. ${at}`); assert.ok(texts.length >= 3 && texts.length <= 4, at);
    assert.ok(!/\b(it|they|this|these|those|he|she)\b/i.test(q.prompt.replace(/Which of these|this an example of|has this meaning/, '')) || q.prompt.includes(maker.GAP), `it leans on another sentence. ${at}`);
    assert.ok(!/undefined|null|\s{2}|\.\.|\?\?|,\s*\?/.test(q.prompt + texts.join('')), at);
    const others = texts.filter(t => t !== answer(q)); assert.ok(answer(q).length < 40 || others.some(t => t.length >= answer(q).length * 0.5), `the right one is much the longest. ${at}`);
  }
});

test('a file whose first slide has the name of the topic still gives all its questions', () => {
  const { topicOf } = require('../src/question-templates'); const [file] = require('./fixtures/question-files'); const row = { id: 't1', title: file.title, fileId: 'f1' };
  const alone = maker.questionsFor({ subjectId: 's1', topic: topicOf(row, [row]), file }); const shared = maker.questionsFor({ subjectId: 's1', topic: topicOf(row, [row, { id: 't2', title: 'Balance sheet', fileId: 'f1' }]), file });
  assert.ok(alone.length > 30 && shared.length < 10, `${alone.length}, ${shared.length}`);
});

test('ids: the same question of an earlier version is known, so what was thrown away stays away', () => {
  const [q] = make(genetics); assert.match(q.id, /^mk-t1-[a-z]+4-[0-9a-z]+$/); assert.ok(!maker.isOld(q));
  assert.deepEqual(maker.oldIds(q.id), ['3-', '2-', '-'].map(v => q.id.replace(/(?<=^mk-t1-[a-z]+)4-/, v))); assert.ok(maker.isOld({ id: 'mk-t1-gap3-abc' })); assert.ok(maker.isOld({ id: 'mk-t1-gap-abc' })); assert.ok(maker.isOld({ id: 'mk-t1-gap2-abc' })); assert.ok(!maker.isOld({ id: 'q-1' })); assert.deepEqual(maker.oldIds('q-1'), []);
});

test('bullet points of slides work, and a file without sentences gives nothing', async () => {
  const text = '# The Katipunan\n\n## Founding\n- Founded on July 7, 1892 in Tondo, Manila\n- Andres Bonifacio was one of the founders\n- Secret society that wanted independence from Spain\n\n## Discovery\n- The Spanish friars discovered the Katipunan in August 1896\n- Bonifacio and his men tore their cedulas in Pugad Lawin\n';
  const file = intel.analyze(await intel.extractBlocks(Buffer.from(text), 'md'), { fileName: 'Katipunan.md', fileType: 'md' });
  const made = make(file, 'Katipunan'); assert.ok(made.filter(q => kind(q) === 'gap').length >= 2 && made.some(q => kind(q) === 'teach'), made.map(kind).join(' '));
  assert.ok(made.some(q => q.type === 'choice' && answer(q) === 'Andres Bonifacio'), 'a name keeps its capitals and stays whole');
  assert.deepEqual(make({ sections: [{ title: 'Slide 1', description: '', keyPoints: ['Intro', 'Q&A'] }] }), []);
  assert.deepEqual(maker.questionsFor({ subjectId: 's', topic: { id: 't', title: 'x' }, file: genetics }), [], 'no file, no questions');
});

test('half a sentence and a heading are no questions; a heading in capitals is cut off the sentence behind it', () => {
  const file = { keywords: ['equity', 'cash', 'company'], sections: [
    { number: '1', title: 'Financial statements', description: 'are reports that summarize the financial performance and position of a company.', keyPoints: ['STATEMENT OF CHANGES IN EQUITY', 'Shows the balance of cash at the end of a period.', 'Statement of Financial Position and Its Main Elements', 'Assets are resources that the company controls.'] },
    { number: '2', title: 'Equity', description: 'STATEMENT OF CHANGES IN EQUITY The statement shows how equity moved during one period.', keyPoints: ['Equity is what remains after the debts are paid.', 'Owners add cash to the company when they invest in it.', 'mRNA carries the message to the ribosome in the cell.'] }] };
  const said = maker.factsOf(file.sections).map(f => f.text);
  assert.deepEqual(said, ['Assets are resources that the company controls.', 'The statement shows how equity moved during one period.', 'Equity is what remains after the debts are paid.', 'Owners add cash to the company when they invest in it.', 'mRNA carries the message to the ribosome in the cell.']);
  const made = make(file, 'Accounting'); assert.ok(made.length); assert.ok(!/are reports that|CHANGES IN EQUITY|Shows the balance/.test(JSON.stringify(made)));
  assert.ok(made.every(q => !maker.isBroken(q)), 'what is made today is whole');
  const old = quote => ({ ...made[0], id: 'mk-t1-gap2-abc', source: [{ ...made[0].source[0], quote }] });
  assert.ok(maker.isBroken(old('are reports that summarize the financial performance and position of a company.'))); assert.ok(maker.isBroken(old('STATEMENT OF CHANGES IN EQUITY')));
  assert.ok(!maker.isBroken({ ...old('STATEMENT OF CHANGES IN EQUITY'), id: 'written-by-the-student' }));
});
test('for every test file: a question made today is never called broken', () => {
  for (const [file, title] of samples) for (const q of make(file, title)) assert.ok(!maker.isBroken(q), q.source.map(s => s.quote).join(' | '));
});

test('what something brings about: its wrong answers are the other way and no change, never another true effect', () => {
  const [money] = samples.find(([, title]) => title === 'Financial statements'); const made = make(money, 'Financial statements'); const loss = made.find(q => q.prompt === 'What does a net loss do?');
  assert.equal(kind(loss), 'brings'); assert.equal(answer(loss), 'Lowers retained earnings'); assert.deepEqual(loss.payload.options.map(o => o.text).sort(), ['Does not change retained earnings', 'Lowers retained earnings', 'Raises retained earnings']);
  const before = { ...loss, id: loss.id.replace('-brings4-', '-does2-') }; assert.ok(maker.isOld(before), 'the kind it replaces makes room'); assert.ok(!made.some(maker.isOld), 'nothing that is made today does');
  for (const [file, title] of samples) assert.ok(!make(file, title).some(maker.isOld), title);
});
