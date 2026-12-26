'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/tones.js');

test('clean keeps valid tones only', () => {
  assert.deepEqual(T.clean({ a: 1, b: 10, c: 0, d: 11, e: '2', f: 1.5, g: null }), { a: 1, b: 10 });
  for (const raw of [null, undefined, 'x', 3, [1, 2]]) assert.deepEqual(T.clean(raw), {});
});

test('new ids get the least used tone, the ones furthest apart first', () => {
  assert.deepEqual(T.assign({}, ['a', 'b', 'c', 'd']), { a: 1, b: 2, c: 3, d: 8 });
  assert.equal(T.assign({ a: 1, b: 1, c: 2 }, ['d']).d, 3);
  const many = T.assign({}, Array.from({ length: 12 }, (_, i) => `s${i}`));
  assert.equal(new Set(Object.values(many).slice(0, 10)).size, 10, 'ten colors before one comes twice'); assert.equal(many.s10, 1);
  assert.equal(T.assign({ gone: 1, project: 2, a: 3 }, ['b'], ['a']).b, 1, 'only its peers count, not what was deleted or is of another kind');
});

test('two subjects never share a color while one is free', () => {
  const was = { bio: 1, law: 1, econ: 3, hist: 3, project: 2 };
  const now = T.settle(was, ['bio', 'law', 'econ', 'hist', 'new']);
  assert.equal(now.bio, 1); assert.equal(now.econ, 3, 'the older one keeps its color'); assert.equal(now.project, 2, 'projects are left alone');
  assert.equal(new Set(['bio', 'law', 'econ', 'hist', 'new'].map(id => now[id])).size, 5);
  assert.equal(T.settle(now, ['bio', 'law', 'econ', 'hist', 'new']), now, 'settled once, it stays');
  const ids = Array.from({ length: 13 }, (_, i) => `s${i}`); const full = T.settle({}, ids);
  assert.equal(new Set(ids.slice(0, 10).map(id => full[id])).size, 10); assert.equal(T.settle(full, ids), full, 'more subjects than colors: no endless change');
});

test('a chosen color is exchanged with the subject that had it', () => {
  const map = { a: 1, b: 2, c: 3 }; const ids = ['a', 'b', 'c'];
  assert.deepEqual(T.choose(map, 'a', 3, ids), { a: 3, b: 2, c: 1 });
  assert.deepEqual(T.choose(map, 'a', 7, ids), { a: 7, b: 2, c: 3 });
  assert.equal(T.choose(map, 'a', 1, ids), map); assert.equal(T.choose(map, 'a', 11, ids), map);
  const fresh = T.choose({ a: 1 }, 'new', 1, ['a', 'new']); assert.equal(fresh.new, 1); assert.notEqual(fresh.a, 1);
  assert.equal(T.holder(map, 3, ids, 'a'), 'c'); assert.equal(T.holder(map, 3, ids, 'c'), null);
});

test('a color chosen for one schedule', () => {
  assert.deepEqual(['tone-1', 'tone-10', 'tone-11', 'tone-0', 'gold', '', null].map(T.picked), [1, 10, 0, 0, 0, 0, 0]);
});

test('a color that was given never changes, and nothing new returns the same map', () => {
  const map = Object.freeze({ a: 5, b: 1 });
  assert.equal(T.assign(map, ['b', 'a']), map);
  const next = T.assign(map, ['a', 'new', 'new', '', null]);
  assert.deepEqual(next, { a: 5, b: 1, new: 2 });
  assert.deepEqual(map, { a: 5, b: 1 }, 'input unchanged');
});
