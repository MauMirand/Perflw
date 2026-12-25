'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/tones.js');

test('clean keeps valid tones only', () => {
  assert.deepEqual(T.clean({ a: 1, b: 8, c: 0, d: 9, e: '2', f: 1.5, g: null }), { a: 1, b: 8 });
  for (const raw of [null, undefined, 'x', 3, [1, 2]]) assert.deepEqual(T.clean(raw), {});
});

test('new ids get the least used tone, the lowest number first', () => {
  const map = T.assign({}, ['a', 'b', 'c']);
  assert.deepEqual(map, { a: 1, b: 2, c: 3 });
  assert.equal(T.assign({ a: 1, b: 1, c: 2 }, ['d']).d, 3);
  const many = T.assign({}, Array.from({ length: 10 }, (_, i) => `s${i}`));
  assert.deepEqual([many.s7, many.s8, many.s9], [8, 1, 2], 'after 8 the colors start over');
});

test('a color that was given never changes, and nothing new returns the same map', () => {
  const map = Object.freeze({ a: 5, b: 1 });
  assert.equal(T.assign(map, ['b', 'a']), map);
  const next = T.assign(map, ['a', 'new', 'new', '', null]);
  assert.deepEqual(next, { a: 5, b: 1, new: 2 });
  assert.deepEqual(map, { a: 5, b: 1 }, 'input unchanged');
});
