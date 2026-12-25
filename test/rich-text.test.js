// Formatted text of a project page (ADR-013): ranges beside plain text, Markdown in and out, and formatting while typing.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const RT = require('../src/rich-text');

test('ranges are cleaned: sorted, inside the text, joined, and unknown kinds or unsafe addresses are dropped', () => {
  assert.deepEqual(RT.clean([[4, 9, 'b'], [0, 5, 'b'], [2, 2, 'i'], [-3, 2, 'i'], [8, 99, 's'], [0, 3, 'x'], 'no', [0, 1.5, 'b']], 10),
    [[0, 9, 'b'], [0, 2, 'i'], [8, 10, 's']]);
  assert.deepEqual(RT.clean([[0, 3, 'a', 'javascript:alert(1)'], [0, 3, 'a', 'file:///etc/passwd'], [0, 3, 'a', 'perflw:task/1'], [0, 3, 'a']], 10), []);
  assert.deepEqual(RT.clean([[0, 5, 'a', 'https://a.test'], [3, 8, 'a', 'https://b.test']], 10), [[0, 5, 'a', 'https://a.test'], [5, 8, 'a', 'https://b.test']], 'two links never overlap');
});

test('cutting, joining and replacing text moves the ranges with it', () => {
  const rich = { text: 'one two three', marks: [[4, 7, 'b']] };
  assert.deepEqual(RT.part(rich, 5), { text: 'wo three', marks: [[0, 2, 'b']] });
  assert.deepEqual(RT.join(RT.part(rich, 0, 5), RT.part(rich, 5)), rich, 'cut and joined again is the same');
  assert.deepEqual(RT.splice(rich, 5, 6, 'XX'), { text: 'one tXXo three', marks: [[4, 8, 'b']] }, 'text typed inside bold words is bold');
  assert.deepEqual(RT.splice(rich, 7, 7, '!'), { text: 'one two! three', marks: [[4, 7, 'b']] }, 'text typed after them is not');
});

test('toggling a format adds it to the whole selection, or removes it when all of it has it', () => {
  let marks = RT.toggle([], 0, 5, 'b');
  assert.deepEqual(marks, [[0, 5, 'b']]);
  marks = RT.toggle(marks, 3, 8, 'b');
  assert.deepEqual(marks, [[0, 8, 'b']], 'partly bold becomes bold');
  assert.deepEqual(RT.toggle(marks, 2, 4, 'b'), [[0, 2, 'b'], [4, 8, 'b']]);
  assert.equal(RT.hrefAt(RT.add([], 2, 6, 'a', 'https://a.test'), 3, 5), 'https://a.test');
});

test('HTML: tags are nested, text and addresses are escaped', () => {
  assert.equal(RT.html('a <b> & c', [[2, 5, 'b'], [2, 9, 'i']]), 'a <b><i>&lt;b&gt;</i></b><i> &amp; c</i>');
  assert.equal(RT.html('x', [[0, 1, 'a', 'https://a.test/?a="1"&b=2']]).includes('"1"'), false);
  assert.match(RT.html('Biology', [[0, 7, 'a', 'perflw:subject/s1']]), /class="pj-ref"/);
});

test('Markdown inside a line goes in and comes out the same', () => {
  const source = 'A **bold *and italic* word**, `x*y*z`, ~~gone~~, ==marked== and [a page](https://a.test/p).';
  const rich = RT.fromMarkdown(source);
  assert.equal(rich.text, 'A bold and italic word, x*y*z, gone, marked and a page.');
  assert.equal(RT.toMarkdown(rich.text, rich.marks), source);
  assert.deepEqual(RT.fromMarkdown(source), RT.fromMarkdown(RT.toMarkdown(rich.text, rich.marks)));
  assert.equal(RT.toMarkdown('one two three', [[0, 4, 'b'], [4, 13, 'i'], [8, 13, 'c']]), '**one** *two `three`*', 'signs never stand next to a space');
  assert.equal(RT.toMarkdown('a *star* and `x*y*z`', [[9, 12, 'b']]), 'a \\*star\\* **and** \\`x\\*y\\*z\\`', 'a sign that was typed as itself stays itself');
  assert.deepEqual(RT.fromMarkdown(RT.toMarkdown('plain bold', [[6, 10, 'b']])), { text: 'plain bold', marks: [[6, 10, 'b']] });
  assert.deepEqual(RT.fromMarkdown('2 * 3 * 4 and snake_case_name and \\*as typed\\*'), { text: '2 * 3 * 4 and snake_case_name and *as typed*', marks: [] });
  assert.deepEqual(RT.fromMarkdown('[x](javascript:alert(1))').marks, [], 'an unsafe address is never a link');
});

test('typing the closing sign formats the words before it', () => {
  const typed = text => RT.autoformat({ text, marks: [] }, text.length);
  assert.deepEqual(typed('so **very**'), { text: 'so very', marks: [[3, 7, 'b']], caret: 7, closed: true });
  assert.deepEqual(typed('a `b`').marks, [[2, 3, 'c']]);
  assert.deepEqual(typed('see [here](example.com/x)').marks, [[4, 8, 'a', 'https://example.com/x']]);
  assert.deepEqual(typed('go to https://a.test/b ').marks, [[6, 22, 'a', 'https://a.test/b']]);
  for (const text of ['5 * 3 *', '**', '****', 'a_b_', 'so **very*', 'plain ']) assert.equal(typed(text), null, text);
  assert.equal(RT.autoformat({ text: '*a*', marks: [[0, 3, 'c']] }, 3), null, 'inside code every character is itself');
});
