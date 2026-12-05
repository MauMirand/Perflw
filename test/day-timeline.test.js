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
