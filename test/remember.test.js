'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { remember } = require('../src/remember');

test('the same question is worked out once, another one anew, and only the last few are kept', () => {
  let n = 0; const f = remember(x => { n += 1; return { of: x.text, list: [x.text.length] }; }, 2);
  const a = f({ text: 'one' }); assert.equal(f({ text: 'one' }), a); assert.equal(n, 1); assert.deepEqual(f({ text: 'one!' }), { of: 'one!', list: [4] }); assert.equal(n, 2);
  f({ text: 'one' }); f({ text: 'three' }); f({ text: 'one' }); assert.equal(n, 3, 'the one used last stays'); f({ text: 'one!' }); assert.equal(n, 4);
});
test('nobody can change what is kept, and a mistake is not kept', () => {
  const a = remember(() => ({ list: [{ x: 1 }] }))({}); assert.throws(() => { a.list[0].x = 2; }, TypeError); assert.throws(() => a.list.push(1), TypeError);
  let n = 0; const f = remember(() => { n += 1; if (n === 1) throw new Error('no'); return n; }); assert.throws(() => f({})); assert.equal(f({}), 2);
});
