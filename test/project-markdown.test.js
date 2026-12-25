// A project page as Markdown and HTML (ADR-013): what is pasted in and what is copied out.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const M = require('../src/project-model');
const MD = require('../src/project-markdown');

const short = blocks => blocks.map(b => [b.type, b.text, ...(b.data.marks ? [b.data.marks] : [])]);

test('Markdown becomes the matching blocks', () => {
  const blocks = MD.fromMarkdown('# Title\n\nSome **bold** text\n\n- one\n  - two\n- three\n\n1. first\n2. second\n\n- [x] done\n- [ ] open\n\n> quoted\n\n---\n\n```\nlet a = 1;\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
  assert.deepEqual(blocks.map(b => b.type), ['h1', 'paragraph', 'bullet', 'numbered', 'todo', 'quote', 'divider', 'code', 'table']);
  assert.deepEqual(blocks[1].data.marks, [[5, 9, 'b']]);
  assert.deepEqual(M.itemsOf(blocks[2]).map(x => [x.text, x.level]), [['one', 0], ['two', 1], ['three', 0]]);
  assert.deepEqual(M.itemsOf(blocks[4]).map(x => x.checked), [true, false]);
  assert.equal(blocks[7].text, 'let a = 1;');
  assert.deepEqual(blocks[8].data.rows, [['A', 'B'], ['1', '2']]);
  assert.deepEqual(M.cleanBlocks(blocks).map(b => b.type), blocks.map(b => b.type), 'every block can be saved');
});

test('a page copied as Markdown and pasted again is the same page', () => {
  const blocks = MD.fromMarkdown('## Plan\n\nFirst *step* with [a link](https://a.test)\n\n- a\n    - b\n\n1. x\n2. y\n\n- [x] yes\n- [ ] no\n\n> said\n\n| A | B\\|C |\n| --- | --- |\n| 1 | 2 |');
  const text = MD.toMarkdown(blocks);
  assert.deepEqual(short(MD.fromMarkdown(text)), short(blocks));
  assert.equal(MD.toMarkdown(MD.fromMarkdown(text)), text);
});

test('linked blocks are copied with the project’s own tasks', () => {
  const text = MD.toMarkdown([M.createBlock('tasks')], { tasks: [{ title: 'Outline', due_at: null, completed_at: null }, { title: 'Sources', due_at: null, completed_at: '2026-12-01T00:00:00.000Z' }] });
  assert.equal(text.trim(), '- [ ] Outline\n- [x] Sources');
});

test('HTML that is copied out is escaped', () => {
  const html = MD.toHtml([M.createBlock('h1', '<script>x</script>'), M.createBlock('bullet', 'a\nb')]);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<ul><li>a<\/li><li>b<\/li><\/ul>/);
});

test('a style in pasted HTML is kept aside, so the page never applies it', () => {
  const html = MD.ready('<style>p{color:red}</style><p style="font-weight:700">style = x</p><b\nstyle=\'a\'>y</b>');
  assert.doesNotMatch(html, /<style|[\s]style\s*=\s*["']/);
  assert.match(html, /data-style="font-weight:700">style = x/);
});

test('a text longer than a block may hold is cut into several blocks', () => {
  const long = 'word '.repeat(M.LIMITS.text / 5 + 200).trim();
  const blocks = MD.fit([M.createBlock('paragraph', long)]);
  assert.ok(blocks.length > 1 && blocks.every(b => b.text.length <= M.LIMITS.text));
  assert.equal(blocks.map(b => b.text).join(' ').replace(/\s+/g, ' ').trim().length, long.length);
});
