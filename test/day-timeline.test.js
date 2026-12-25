// Time on Today: the hours a line shows, where a minute stands on it, and the sentence that says what is going on now.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const T = require('../src/day-timeline');

test('a clock time becomes minutes, anything else is no time', () => {
  assert.equal(T.minutesOf('07:45'), 465);
  assert.equal(T.minutesOf('bad'), null);
  assert.equal(T.minutesOf(''), null);
  assert.equal(T.inWords(60), '1 hour');
  assert.equal(T.inWords(135), '2 hours 15 minutes');
  assert.equal(T.inWords(0), '1 minute', 'never "0 minutes" left');
});

const at = (h, m = 0) => h * 60 + m;
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
test('the hour axis grows when something lies outside it', () => {
  assert.deepEqual(T.axis([]), { from: 8, to: 20 });
  assert.deepEqual(T.axis([{ start: at(6, 30), end: at(7) }, { start: null }, { start: at(21, 15) }]), { from: 6, to: 22 });
  assert.deepEqual(T.axis([], { now: at(23, 50) }), { from: 8, to: 24 }, 'never past midnight');
  assert.ok(T.ticks({ from: 0, to: 24 }).length <= 12); assert.equal(T.ticks({ from: 8, to: 20 }).length, 12);
});

test('a minute has one place on the axis, in percent', () => {
  const ax = { from: 8, to: 20 };
  near(T.place(at(8), ax), 0); near(T.place(at(11), ax), 25); near(T.place(at(20), ax), 100);
});

test('rightNow: running, soon, free, open, done and empty', () => {
  const cls = { title: 'Data Structures', start: at(10), end: at(11, 30) }; const lab = { title: 'Submit lab report', start: at(13) };
  const say = (items, now, o) => { const r = T.rightNow(items, now, o); return [r.kind, r.title, r.line]; };
  assert.deepEqual(say([cls, lab], at(10, 45)), ['running', '45 minutes left of Data Structures', 'Then Submit lab report is planned at 13:00.']);
  assert.deepEqual(say([cls], at(10, 29), { open: 1 }), ['running', '1 hour 1 minute left of Data Structures', '1 thing left to do today.']);
  assert.deepEqual(say([cls, lab], at(9, 30), { open: 2 }), ['soon', 'Data Structures starts in 30 minutes', '2 things left to do today.']);
  assert.deepEqual(say([lab], at(9)), ['free', 'Free until 13:00', 'Then Submit lab report.']);
  assert.equal(T.rightNow([{ ...lab, done: true }], at(9), { open: 3 }).title, '3 things left to do');
  assert.equal(T.rightNow([{ ...lab, done: true }], at(9)).kind, 'done');
  assert.equal(T.rightNow([], at(9)).kind, 'empty');
});
