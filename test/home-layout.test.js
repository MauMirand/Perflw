'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const HL = require('../src/home-layout.js');

const DEFAULT = ['todo', 'learn', 'routine'];

test('normalize returns the default for missing, malformed and earlier { main, side } values', () => {
  for (const raw of [null, undefined, 42, 'todo', {}, [], true, { main: ['plan', 'learn'], side: ['routine', 'todo'] }]) assert.deepEqual(HL.normalize(raw), DEFAULT);
});

test('normalize drops unknown ids, keeps the first of repeats and adds missing columns at the end', () => {
  assert.deepEqual(HL.normalize(['routine', 'plan', 7, 'routine', null]), ['routine', 'todo', 'learn']);
  assert.deepEqual([...HL.normalize(['learn', 'learn', 'learn'])].sort(), [...HL.CARDS].sort(), 'every column exactly once');
});

test('move puts a column at a position without changing its input', () => {
  const start = HL.normalize(null);
  assert.deepEqual(HL.move(start, 'routine', 0), ['routine', 'todo', 'learn']);
  assert.deepEqual(start, DEFAULT, 'input unchanged');
  assert.deepEqual(HL.move(start, 'todo', 99), ['learn', 'routine', 'todo']);
  assert.deepEqual(HL.move(start, 'learn', -5), ['learn', 'todo', 'routine']);
  assert.deepEqual(HL.move(start, 'todo', NaN), ['learn', 'routine', 'todo'], 'no position means the end');
  assert.deepEqual(HL.move(start, 'bogus', 0), start, 'unknown column ignored');
});

test('isDefault', () => {
  assert.equal(HL.isDefault(null), true);
  assert.equal(HL.isDefault(HL.move(null, 'learn', 0)), false);
  assert.equal(HL.isDefault(HL.move(HL.move(null, 'learn', 0), 'learn', 1)), true);
});
