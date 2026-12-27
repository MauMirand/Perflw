'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { answer, claims } = require('../src/companion-answers');
const clock = m => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
/* A Sunday at 1:10 PM: one class is over, the study group is at 2, one to-do has no time and one is done. */
const DAY = { now: 790, clock, page: { kind: 'today', title: 'Today' }, routine: [{ title: '30 minute walk', done: false }, { title: 'Drink water', done: true }],
  events: [{ start: 540, end: 630, title: 'Philippine History', place: 'Room 110' }, { start: 840, end: 960, title: 'Study group', place: 'Library' }],
  todos: [{ title: 'Submit lab report', time: 1020, done: false }, { title: 'Call the registrar', time: null, done: false }, { title: 'Read chapter 4', time: 510, done: true }],
  tomorrow: { events: [{ start: 540, end: 600, title: 'Genetics', place: '' }], todos: [{ title: 'Buy a ruler', time: null, done: false }] },
  soon: [{ title: 'Email adviser', days: 1, when: 'Monday, December 28', project: 'Capstone proposal', projectId: 'p1' }, { title: 'Write the problem statement', days: 2, when: 'Tuesday, December 29', project: 'Capstone proposal', projectId: 'p1' }, { title: 'Slides', days: 5, when: 'Friday, January 1', project: 'Biology talk', projectId: 'p2' }],
  study: [{ id: 's1', name: 'Biology', next: 'Learn: Genetics' }, { id: 's2', name: 'Philippine History', next: '' }] };
const on = (kind, more = {}) => ({ ...DAY, page: { kind, ...more } });

test('a plan for the day is in order, never overlaps and leaves out what is over or done', () => {
  const text = answer('Plan my day', DAY); const rows = text.split('\n').filter(l => l.startsWith('- '));
  assert.deepEqual(rows, ['- **1:15 PM** Call the registrar (idea)', '- **2:00 PM to 4:00 PM** Study group, Library', '- **5:00 PM** Submit lab report']); assert.match(text, /Any time: 30 minute walk\./); assert.match(text, /Nothing is changed in your day/); assert.doesNotMatch(text, /History|chapter 4|Drink/);
  assert.match(answer('Plan my day', { ...DAY, now: 800 }), /\*\*4:00 PM\*\* Call the registrar \(idea\)/, 'no 45 minutes left before two, so after the group');
  const early = answer('plan my day please', { ...DAY, now: 720 }); assert.match(early, /\*\*12:15 PM\*\* Call the registrar \(idea\)/);
  const many = answer('Plan today', { ...DAY, now: 1140, events: [], todos: Array.from({ length: 5 }, (_, i) => ({ title: `Task ${i + 1}`, time: null, done: false })) }); assert.match(many, /\*\*7:15 PM\*\* Task 1 \(idea\)\n- \*\*8:15 PM\*\* Task 2 \(idea\)/); assert.match(many, /No room left today for Task 3, Task 4, Task 5\./);
  assert.match(answer('Plan my day', { now: 600, clock }), /^Nothing else is planned for today\.$/);
});
test('what comes first: what goes on, what is about to start, what is late, then what is open', () => {
  assert.equal(answer('What should I do first?', DAY), 'Start with **Call the registrar**. In 50 minutes: Study group, 2:00 PM.');
  assert.match(answer('What should I do now?', { ...DAY, now: 830 }), /^Get ready for \*\*Study group\*\*\. It starts in 10 minutes, at 2:00 PM\.$/); assert.match(answer('what should i do next', { ...DAY, now: 900 }), /^\*\*Study group\*\* goes on until 4:00 PM\. After that, start with \*\*Call the registrar\*\*\.$/);
  assert.match(answer('What should I do first?', { ...DAY, now: 1080 }), /^Start with \*\*Submit lab report\*\*\. You planned it for 5:00 PM and it is still open\./); assert.match(answer('What should I do first?', { ...DAY, soon: [{ ...DAY.soon[0], days: -2, when: 'Friday, December 25' }] }), /\*\*Email adviser\*\* in Capstone proposal\. It was due on Friday, December 25\./);
  assert.match(answer('What should I do first?', { now: 600, clock, routine: DAY.routine }), /From your routine, \*\*30 minute walk\*\*/); assert.equal(answer('What should I do first?', { now: 600, clock }), 'Everything for today is done.');
});
test('a short time gets one thing', () => {
  assert.equal(answer('I have only 30 minutes. What is worth it?', DAY), 'Take one thing: **Call the registrar**. Or something small from your routine: 30 minute walk.'); assert.match(answer('I only have 60 min', DAY), /You have only 50 minutes until Study group\.$/); assert.match(answer('I have 20 minutes', { now: 1, clock }), /short round in Learning/);
});
test('open, tomorrow, due and the project that needs one first', () => {
  assert.match(answer('What is still open?', DAY), /^To do:\n- Submit lab report, 5:00 PM\n- Call the registrar\n\nStill to come:\n- Study group, 2:00 PM to 4:00 PM\n\nRoutine:\n- 30 minute walk$/); assert.match(answer("What's due tomorrow?", DAY), /- \*\*9:00 AM to 10:00 AM\*\* Genetics\n- Buy a ruler$/); assert.match(answer('What’s on tomorrow', { now: 1, clock }), /Nothing is planned/);
  assert.match(answer('What is due soon?', on('projects')), /^- Tomorrow: \*\*Email adviser\*\*, Capstone proposal\n- Tuesday, December 29: /); assert.equal(answer('What is due next?', on('project', { id: 'p2' })), '- Friday, January 1: **Slides**'); assert.match(answer('What is due next?', on('project', { id: 'p9' })), /^Nothing on this page is due/);
  assert.equal(answer('Which project needs me first?', on('projects')), '**Capstone proposal**. Email adviser is due tomorrow, and 1 more thing has a date in the next two weeks.'); assert.equal(answer('What should I do next here?', on('project', { id: 'p1' })).split('\n').length, 2);
});
test('Learning says what comes next, and what it cannot know goes to the AI', () => {
  assert.match(answer('What should I study next here?', on('subject', { id: 's1' })), /^\*\*Learn: Genetics\*\*/); assert.match(answer('What should I study today?', on('learning')), /- \*\*Biology\*\* Learn: Genetics$/); assert.equal(answer('What should I study next here?', on('subject', { id: 's2' })), null);
  for (const said of ['Explain Genetics simply', 'What should I do about my essay?', 'Plan my essay', 'What is open source?', 'What is due process?', 'Why is the sky blue?', 'Add 2 and 3', 'What should I do next here?', 'What is due here?', '', 'x'.repeat(300)]) assert.equal(answer(said, on('study')), null, said);
  assert.equal(answer('What should I do first?', DAY, { selected: true }), null); assert.match(answer('What can you do?', on('settings')), /cannot move, change or delete/);
});
test('a subject without a file asks for one', () => {
  const study = [{ id: 's1', name: 'Biology', next: 'No questions yet', empty: true }, { id: 's2', name: 'History', next: 'Next: Katipunan' }]; assert.match(answer('What should I study next here?', { ...on('subject', { id: 's1' }), study }), /^This subject has nothing to learn from yet\. Add a file/);
  assert.equal(answer('What should I study today?', { ...on('learning'), study }), 'Your subjects go on here:\n\n- **History** Next: Katipunan'); assert.match(answer('What should I study today?', { ...on('learning'), study: study.slice(0, 1) }), /^There is nothing to learn from yet/);
});
test('it says at once that it cannot change anything, and where the student does it', () => {
  for (const said of ['Move the study group to 6 PM', 'can you reschedule study group to tomorrow?', 'Please cancel my study group', 'Rondo, delete the study group', 'Could the study group be a bit later?']) assert.match(answer(said, DAY), /^I cannot do that for you, and nothing was changed\. On Today, drag \*\*Study group\*\*/, said);
  assert.match(answer('Mark call the registrar as done', DAY), /click \*\*Call the registrar\*\*/); assert.match(answer('Rename email adviser', DAY), /on the page of Capstone proposal/); assert.match(answer('Create an event at 3 pm', DAY), /click an hour/); assert.match(answer('change the theme', DAY), /Settings/);
  for (const said of ['Change this sentence to passive voice', 'Make a study plan for this week', 'Create a quiz about my class', 'Move on', 'Set theory explained', 'Update me on photosynthesis', 'Make a table of my tasks', 'Finish the paragraph about the class', 'Could the exam be later?', 'Can the reaction be longer?']) assert.equal(answer(said, DAY), null, said);
});
test('titles stay as they were typed', () => { assert.match(answer('What is still open?', { now: 1, clock, todos: [{ title: 'Read *Noli* [ch. 1]', time: null, done: false }] }), /Read \\\*Noli\\\* \\\[ch\. 1\\\]/); });
test('a claim to have changed something is seen', () => {
  for (const said of ['Ok, changed Study group to 6:00 PM.', 'I have moved it to 6 PM.', 'Done! I’ve added it.', 'Sure, I just rescheduled your class.', 'I successfully updated the task.']) assert.ok(claims(said), said);
  for (const said of ['Added value is …', 'I can explain that.', 'Moved by the wind, seeds travel far.', 'Sure! Here is an example.', 'You have moved on.', '']) assert.equal(claims(said), false, said);
});
