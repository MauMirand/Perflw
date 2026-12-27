'use strict';
/* What a lesson takes from a section's lines (src/lesson-lines.js) and which words it can open (src/lesson-words.js), ADR-030. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { linesOf } = require('../src/lesson-lines');
const { meaningsIn } = require('../src/lesson-words');
const { factsOf, termsOf } = require('../src/question-facts');
const { lessonFor } = require('../src/lesson-maker');

const p = text => ({ kind: 'p', text }); const li = text => ({ kind: 'li', text });
const section = (lines, title = 'Memory') => [{ number: '1', level: 1, title, page: 1, lines }];
const words = (...lines) => { const sections = section(lines.map(l => (typeof l === 'string' ? p(l) : l))); const facts = factsOf(sections); return Object.fromEntries(meaningsIn(facts, termsOf({ sections }, facts)).map(w => [w.word, w.meaning])); };

test('a word gets its meaning from the sentence that explains it, in the words of the file', () => {
  assert.deepEqual(words('Decay theory claims that memories fade when they are not used.', 'Interference occurs when one memory disturbs another.', 'In proactive interference, old information makes it harder to remember new information.'),
    { 'Decay theory': 'Claims that memories fade when they are not used', Interference: 'When one memory disturbs another', 'Proactive interference': 'Old information makes it harder to remember new information' });
  assert.deepEqual(words('Episodic memory stores personal events, while semantic memory stores general knowledge.'), { 'Episodic memory': 'Stores personal events', 'Semantic memory': 'Stores general knowledge' });
  assert.equal(words('When oceanic crust meets continental crust, the denser oceanic crust sinks into the mantle. This process is called subduction.').Subduction, 'When oceanic crust meets continental crust, the denser oceanic crust sinks into the mantle');
  assert.equal(words('Below the plates lies the asthenosphere, a hot and partly molten layer that flows slowly.').Asthenosphere, 'A hot and partly molten layer that flows slowly');
  assert.equal(words('Decomposers break down dead matter and return nutrients to the soil.').Decomposers, 'Break down dead matter and return nutrients to the soil'); assert.equal(words('Eutrophication occurs when fertilizer washes into a lake.').Eutrophication, 'When fertilizer washes into a lake');
  assert.equal(words('The first sound is the systolic pressure, and the point where the sound disappears is the diastolic pressure.')['First sound'], 'The systolic pressure', 'only its own side of the sentence');
  assert.equal(words('Void contracts have no legal effect from the beginning.')['Void contracts'], 'Have no legal effect from the beginning');
  assert.equal(words('Encoding is the process of turning what we see into a memory.', 'Encoding needs attention because the brain filters most of what we see.').Encoding, 'The process of turning what we see into a memory', 'a plain definition wins');
});

test('a sentence that explains no word gives none', () => {
  for (const s of ['After surgeons removed his hippocampus, the patient could no longer form new memories.', 'In 1968, two researchers proposed that memory consists of three stores.', 'Most people forget names within a few hours.', 'It holds about seven items for roughly 20 seconds.', 'Larger plates move the smaller ones out of their way.'])
    assert.deepEqual(words(s), {}, s);
});

test('what belongs to the paper and not to the subject stays out of a lesson', () => {
  const kept = lines => linesOf(lines).map(l => `${l.kind} ${l.text}`);
  assert.deepEqual(kept([p('Sleep helps the brain (Reyes, 2018).[2]'), p('[2] A footnote about sleep.'), p('Figure 6.1 The three stores of memory.'), p('Sources: Mankiw, N. G. (2020). Principles of Economics. Cengage.'), p('Santos, M. (2021). Basic Human Physiology. Manila: Academic Press.'), p('Quiz next Friday. Bring one whole sheet of paper.')]), ['p Sleep helps the brain.']);
  assert.deepEqual(kept([p('Check your understanding'), li('How do the two kinds differ?'), li('Name three stores.'), p('Memory can be trained.')]), ['p Memory can be trained.'], 'the task goes with its list');
  assert.deepEqual(kept([p('Rights come with duties. An obligation has two elements:'), li('a) the creditor, who can demand it;'), li('b) the debtor; and')]), ['p Rights come with duties.', 'sub An obligation has two elements', 'li the creditor, who can demand it', 'li the debtor']);
  assert.deepEqual(kept([p('Figure 3 shows that demand falls when the price rises.'), p('In 2020 the law changed.')]).length, 2, 'a sentence about a figure and one with a year stay');
});

test('a lesson opens a word everywhere but where it is explained, and says two words of one sentence', () => {
  const lines = ['Short-term memory holds about seven items for roughly 20 seconds.', 'Sensory memory holds a large amount of information for less than a second.', 'Rehearsal moves items from short-term memory into a store that lasts.'];
  const lesson = lessonFor({ topic: { id: 't', title: 'Memory', fileId: 'f' }, sections: section([...lines.map(p), p('Mass is the amount of matter in an object, whereas weight is the pull of gravity on an object.')], 'KINDS OF MEMORY'), file: null });
  const ideas = lesson.parts[0].pages.filter(x => x.kind === 'idea'); assert.equal(ideas[0].title, 'Kinds of Memory', 'a shouted title is said calmly');
  assert.deepEqual(['Short-term memory', 'Sensory memory'].filter(w => !lesson.words.some(x => x.word === w)), []); assert.ok(lesson.words.every(w => !('said' in w)));
  const first = ideas[0].blocks[0].text; assert.ok(first.every(x => typeof x === 'string'), 'no word opens in the sentence that explains it, nor a part of it');
  assert.deepEqual(ideas.flatMap(x => x.blocks).filter(b => b.kind === 'words').flatMap(b => b.items.map(i => i.word)), ['Mass', 'Weight']);
});

test('Rondo asks in whole sentences, and a goal reads like one', () => {
  const { beatsOf } = require('../src/lesson-scenes'); const ask = block => beatsOf({ title: 'Costs', blocks: [block] })[0].ask; const list = caption => ({ kind: 'points', caption, items: ['one thing', 'another thing'] });
  assert.equal(ask(list('An obligation has four essential elements')), 'An obligation has four essential elements. Which ones?'); assert.equal(ask(list('The central bank controls the money supply with three main tools')), 'The central bank controls the money supply with three main tools. Which ones?');
  assert.equal(ask(list('Kinds of cost')), 'What about kinds of cost?'); assert.equal(ask(list('Defective Contracts')), 'What about Defective Contracts?'); assert.equal(ask(list('The following are')), 'Which ones?');
  assert.equal(ask({ kind: 'words', items: [{ word: 'Population', meaning: 'the whole group' }] }), 'What does “population” mean?'); assert.equal(beatsOf({ title: 'Introduction', blocks: [{ kind: 'text', text: 'Food becomes nutrients.' }] })[0].ask, 'Where do we start?');
  const of = (title, ...lines) => lessonFor({ topic: { id: 't', title: 'Topic', fileId: 'f' }, sections: section(lines.map(p), title), file: null }).parts[0].pages[0].goals[0];
  assert.equal(of('Stomach', 'Food waits for hours in the stomach.', 'The stomach mixes it with acid.'), 'Explain the stomach'); assert.equal(of('Digestion', 'Every meal needs digestion for several hours.', 'Most of digestion happens in the small intestine.'), 'Explain digestion');
  assert.equal(of('What is a Network?', 'Two computers share files over a cable.', 'Ten computers need a switch.'), 'Say what a Network is'); assert.equal(of('The war spreads', 'Germany attacked Belgium in August.', 'Britain joined the fight within days.'), 'Say how the war spreads');
});

test('"Remember:" before a list is no word of the lesson, and "only because" is not cut in two', () => {
  const lesson = lessonFor({ topic: { id: 't', title: 'Germs', fileId: 'f' }, sections: section([p('Remember:'), p('Antibiotics do not work against viruses.'), p('Fiat money has value only because the government declares it legal tender.')], 'Germs'), file: null });
  assert.ok(!lesson.words.some(w => w.word === 'Remember')); assert.ok(!lesson.parts[0].pages.flatMap(x => x.blocks || []).some(b => b.kind === 'why'));
});
