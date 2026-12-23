// Calendar side panel timeline: ordering, hour labels, the now line and duration text.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const T = require('../src/day-timeline');

test('anytime items first, timed items by start then end, hour labels once per hour', () => {
  const items = [
    { id: 'b', start: 8 * 60 + 30, end: 9 * 60 }, { id: 'any', start: null }, { id: 'a', start: 7 * 60 + 45, end: 8 * 60 + 15 },
    { id: 'c', start: 8 * 60 + 15, end: 8 * 60 + 30 }, { id: 'p', start: 9 * 60 }, { id: 'q', start: 9 * 60, end: 9 * 60 + 15 }
  ];
  const { anytime, rows } = T.build(items, null);
  assert.deepEqual(anytime.map(i => i.id), ['any']);
  assert.deepEqual(rows.map(r => r.item.id), ['a', 'c', 'b', 'p', 'q']);
  assert.deepEqual(rows.map(r => r.newHour), [true, true, false, true, false]);
  assert.deepEqual(rows.map(r => r.minutes), [30, 15, 30, null, 15]);
});

test('the now line sits before the first item that has not started', () => {
  const items = [{ id: 'a', start: 450 }, { id: 'b', start: 495 }, { id: 'c', start: 540 }];
  assert.equal(T.build(items, 498).nowAt, 2);
  assert.equal(T.build(items, 400).nowAt, 0);
  assert.equal(T.build(items, 600).nowAt, 3);
  assert.equal(T.build(items, null).nowAt, -1);
  assert.equal(T.build([], 600).nowAt, 0);
});

test('durations and time left in the day', () => {
  assert.equal(T.duration(15), '15 min');
  assert.equal(T.duration(60), '1 hr');
  assert.equal(T.duration(90), '1 hr 30 min');
  assert.equal(T.duration(0), '');
  assert.equal(T.untilEndOfDay(9 * 60 + 16), '14 hrs 44 min');
  assert.equal(T.untilEndOfDay(24 * 60), '0 min');
  assert.equal(T.minutesOf('07:45'), 465);
  assert.equal(T.minutesOf('bad'), null);
  assert.equal(T.minutesOf(''), null);
});

const at = (h, m = 0) => h * 60 + m;
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
test('the hour axis grows when something lies outside it', () => {
  assert.deepEqual(T.axis([]), { from: 8, to: 20 });
  assert.deepEqual(T.axis([{ start: at(6, 30), end: at(7) }, { start: null }, { start: at(21, 15) }]), { from: 6, to: 22 });
  assert.deepEqual(T.axis([], { now: at(23, 50) }), { from: 8, to: 24 }, 'never past midnight');
  assert.ok(T.ticks({ from: 0, to: 24 }).length <= 12); assert.equal(T.ticks({ from: 8, to: 20 }).length, 12);
});

test('lanes: overlapping schedules stand side by side, the others keep the full height', () => {
  const l = T.lanes([{ id: 'a', start: at(9), end: at(11) }, { id: 'b', start: at(10), end: at(12) }, { id: 'c', start: at(13), end: at(14) }]);
  assert.deepEqual(l.map(x => [x.item.id, x.lane, x.lanes]), [['a', 0, 2], ['b', 1, 2], ['c', 0, 1]]);
});

test('dayLine: blocks in percent of the axis, flags that would cover each other move up', () => {
  const line = T.dayLine([{ id: 'class', start: at(10), end: at(12) }, { id: 'x', start: at(14) }, { id: 'y', start: at(14, 30) }, { id: 'z', start: at(19, 20) }, { id: 'any', start: null }], at(11));
  const [block] = line.blocks; near(block.left, 100 / 6); near(block.width, 100 / 6); near(block.gone, 0.5); assert.equal(block.running, true); near(line.now, 25);
  assert.deepEqual(line.flags.map(f => [f.item.id, f.level, f.flip]), [['x', 0, false], ['y', 1, false], ['z', 0, true]]);
  assert.equal(line.levels, 2);
});

test('rightNow: running, soon, free, open, done and empty', () => {
  const cls = { title: 'Data Structures', start: at(10), end: at(11, 30) }; const lab = { title: 'Submit lab report', start: at(13) };
  const say = (items, now, o) => { const r = T.rightNow(items, now, o); return [r.kind, r.title, r.line]; };
  assert.deepEqual(say([cls, lab], at(10, 45)), ['running', '45 minutes left of Data Structures', 'Then Submit lab report is planned at 13:00.']);
  assert.deepEqual(say([cls], at(10, 29), { open: 1 }), ['running', '1 hour 1 minute left of Data Structures', '1 thing left to do today.']);
  assert.deepEqual(say([cls, lab], at(9, 30), { open: 2 }), ['soon', 'Data Structures starts in 30 minutes', '2 things left to do today.']);
  assert.deepEqual(say([lab], at(9)), ['free', 'Free until 13:00', 'Then Submit lab report is planned at 13:00.']);
  assert.equal(T.rightNow([{ ...lab, done: true }], at(9), { open: 3 }).title, '3 things left to do');
  assert.equal(T.rightNow([{ ...lab, done: true }], at(9)).kind, 'done');
  assert.equal(T.rightNow([], at(9)).kind, 'empty');
});
