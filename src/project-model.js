'use strict';
/* Project pages — block model, edit operations, undo history, open-tab state and Calendar linking.
   Pure logic: no DOM, no Electron, no database. Loaded by the renderer (script tag → window.PerflwProjectModel)
   and by the tests (require), so the editor and the tests share one set of rules.
   A new block type is one entry in BLOCK_TYPES plus one renderer in projects.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rich-text'));
  else root.PerflwProjectModel = factory(root.PerflwRichText);
})(globalThis, function (RT) {

// text: the block has an editable text line. sign: its mark in menus. typed: what makes it at the start of a line. next: the type Enter continues with (default: paragraph).
const BLOCK_TYPES = Object.freeze([
  { type: 'paragraph', sign: 'Aa', label: 'Text', hint: 'Plain paragraph', keys: 'text paragraph plain', text: true },
  { type: 'h1', sign: 'H1', typed: '#', label: 'Heading 1', hint: 'Large section heading', keys: 'heading h1 title #', text: true },
  { type: 'h2', sign: 'H2', typed: '##', label: 'Heading 2', hint: 'Medium section heading', keys: 'heading h2 subtitle ##', text: true },
  { type: 'h3', sign: 'H3', typed: '###', label: 'Heading 3', hint: 'Small section heading', keys: 'heading h3 ###', text: true },
  { type: 'bullet', sign: '•', typed: '-', label: 'Bulleted list', hint: 'Simple bullet point', keys: 'bullet list unordered -', text: true, next: 'bullet' },
  { type: 'numbered', sign: '1.', typed: '1.', label: 'Numbered list', hint: 'List with numbers', keys: 'numbered list ordered 1.', text: true, next: 'numbered' },
  { type: 'todo', sign: '☑', typed: '[]', label: 'To-do list', hint: 'Checkbox item', keys: 'todo to-do checkbox check []', text: true, next: 'todo' },
  { type: 'toggle', sign: '▸', label: 'Toggle', hint: 'Collapsible details', keys: 'toggle collapse details', text: true },
  { type: 'quote', sign: '❝', typed: '>', label: 'Quote', hint: 'Quoted text', keys: 'quote citation >', text: true },
  { type: 'callout', sign: '!', label: 'Callout', hint: 'Highlighted note', keys: 'callout note info tip', text: true },
  { type: 'divider', sign: '―', typed: '---', label: 'Divider', hint: 'Horizontal line', keys: 'divider line separator ---' },
  { type: 'code', sign: '{ }', typed: '```', label: 'Code', hint: 'Monospaced code block', keys: 'code snippet ```', text: true },
  { type: 'bookmark', sign: '↗', label: 'Link', hint: 'Web link with a title', keys: 'link bookmark url web', text: true },
  { type: 'image', sign: '▣', label: 'Image', hint: 'Picture from this computer', keys: 'image picture photo', text: true },
  { type: 'table', sign: '▦', label: 'Table', hint: 'Simple rows and columns', keys: 'table grid rows columns' },
  { type: 'schedule', sign: '◷', label: 'Schedule', hint: 'Dated schedules for this project', keys: 'schedule calendar event date' },
  { type: 'tasks', sign: '✓', label: 'Task list', hint: 'Tasks linked to this project', keys: 'tasks task list work' },
  { type: 'milestones', sign: '◆', label: 'Milestones', hint: 'Milestones linked to this project', keys: 'milestone milestones goal' },
  { type: 'related', sign: '◔', label: 'Project data', hint: 'Status, deadline and progress', keys: 'related project data summary progress deadline' }
]);
const TYPE = Object.freeze(Object.fromEntries(BLOCK_TYPES.map(t => [t.type, t])));
const LIMITS = Object.freeze({ blocks: 2000, text: 20000, data: 100000, name: 180, description: 2000, tabs: 12, recent: 8, history: 100 });
const CALLOUT_ICONS = Object.freeze(['💡', '⚠️', '✅', '📌', '❓']);

function newId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
}
function defaultData(type) {
  switch (type) {
    case 'todo': return { checked: false };
    case 'toggle': return { open: true, body: '' };
    case 'callout': return { icon: CALLOUT_ICONS[0] };
    case 'bookmark': return { url: '' };
    case 'image': return { imageName: null };
    case 'table': return { rows: [['', '', ''], ['', '', '']] };
    default: return {};
  }
}
const isText = type => !!(TYPE[type] && TYPE[type].text);
function createBlock(type = 'paragraph', text = '', data) {
  return { id: newId(), type, text: String(text || ''), data: { ...defaultData(type), ...(data || {}) } };
}
/* Accepts whatever was stored; unknown types are kept as they are so a later version can render them. */
function cleanBlocks(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') continue;
    const id = typeof raw.id === 'string' && raw.id && !seen.has(raw.id) ? raw.id : newId();
    seen.add(id);
    const data = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : {};
    const block = { id, type: raw.type, text: typeof raw.text === 'string' ? raw.text : '', data: { ...defaultData(raw.type), ...data } };
    if ('marks' in block.data) { block.data.marks = RT.clean(block.data.marks, block.text.length); if (!block.data.marks.length) delete block.data.marks; }
    out.push(block);
  }
  return out;
}
/* The formatting of a block's text (rich-text.js) sits beside it in data.marks, and only when there is some. */
const richOf = block => ({ text: String((block && block.text) || ''), marks: (block && block.data && block.data.marks) || [] });
function withRich(block, rich) {
  const { marks, ...data } = block.data || {};
  if (rich.marks && rich.marks.length && block.type !== 'code') data.marks = rich.marks;
  return { ...block, text: rich.text, data };
}

// ── edit operations: each returns a new array and never mutates its input
function insertAt(blocks, index, block) {
  const at = Math.max(0, Math.min(blocks.length, index));
  return [...blocks.slice(0, at), block, ...blocks.slice(at)];
}
function removeAt(blocks, index) { return blocks.filter((_, i) => i !== index); }
function move(blocks, from, to) {
  if (from < 0 || from >= blocks.length) return blocks;
  const target = Math.max(0, Math.min(blocks.length - 1, to));
  if (target === from) return blocks;
  const next = blocks.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}
function changeType(blocks, index, type) {
  const block = blocks[index];
  if (!block || block.type === type) return blocks;
  const data = defaultData(type);
  if (type === 'bookmark' && /^https?:\/\/\S+$/i.test(block.text.trim())) data.url = block.text.trim();
  if (isText(type) && type !== 'code' && block.data && block.data.marks) data.marks = block.data.marks;
  if (isList(type) && isList(block.type) && block.data.levels) data.levels = block.data.levels;
  const next = blocks.slice();
  next[index] = { ...block, type, data };
  return next;
}
function duplicate(blocks, index) {
  const block = blocks[index];
  if (!block) return blocks;
  return insertAt(blocks, index + 1, { ...block, id: newId(), data: JSON.parse(JSON.stringify(block.data)) });
}
/* Enter. An empty list item leaves the list; otherwise the text is split at the caret. */
function split(blocks, index, start, end = start) {
  const block = blocks[index];
  if (!block) return { blocks, focus: null, offset: 0 };
  const meta = TYPE[block.type] || {};
  if (meta.next && !block.text) return { blocks: changeType(blocks, index, 'paragraph'), focus: block.id, offset: 0 };
  const rich = richOf(block);
  const created = withRich(createBlock(meta.next || 'paragraph'), RT.part(rich, end));
  const next = blocks.slice();
  next[index] = withRich(block, RT.part(rich, 0, start));
  return { blocks: insertAt(next, index + 1, created), focus: created.id, offset: 0 };
}
/* Backspace at the start of a block: formatting is removed first, then the text joins the block above. */
function mergeBack(blocks, index) {
  const block = blocks[index];
  if (!block) return { blocks, focus: null, offset: 0 };
  if (block.type === 'image' || block.type === 'bookmark') return { blocks, focus: block.id, offset: 0 };
  if (block.type !== 'paragraph' && isText(block.type)) return { blocks: changeType(blocks, index, 'paragraph'), focus: block.id, offset: 0 };
  if (index === 0) {
    if (!block.text && blocks.length > 1) return { blocks: removeAt(blocks, 0), focus: blocks[1].id, offset: 0 };
    return { blocks, focus: block.id, offset: 0 };
  }
  const previous = blocks[index - 1];
  const joinable = isText(previous.type) && !['image', 'bookmark'].includes(previous.type);
  if (joinable) {
    const next = blocks.slice();
    next[index - 1] = withRich(previous, RT.join(richOf(previous), richOf(block)));
    const line = isList(previous.type) ? linesOf(previous).length - 1 : null;
    return { blocks: removeAt(next, index), focus: previous.id, offset: line === null ? previous.text.length : linesOf(previous)[line].length, line };
  }
  if (!block.text) return { blocks: removeAt(blocks, index), focus: previous.id, offset: previous.text.length };
  return { blocks, focus: previous.id, offset: previous.text.length };
}
/* Markdown-style shortcuts typed at the start of a paragraph. Returns { type, text } or null. */
function shortcut(text) {
  if (text === '---') return { type: 'divider', text: '' };
  if (text === '```') return { type: 'code', text: '' };
  const match = /^(#{1,3}|[-*+]|\d{1,3}[.)]|\[\s?\]|>|")\s/.exec(text);
  if (!match) return null;
  const mark = match[1];
  const type = mark === '#' ? 'h1' : mark === '##' ? 'h2' : mark === '###' ? 'h3' : '-*+'.includes(mark) ? 'bullet'
    : /^\d/.test(mark) ? 'numbered' : mark === '>' || mark === '"' ? 'quote' : 'todo';
  return { type, text: text.slice(match[0].length) };
}
function searchTypes(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return BLOCK_TYPES.slice();
  return BLOCK_TYPES.filter(t => t.label.toLowerCase().includes(q) || t.keys.includes(q));
}
/* A list block is a group: each line of its text is one item (bullet, number or checkbox). */
const isList = type => type === 'bullet' || type === 'numbered' || type === 'todo';
const linesOf = block => String((block && block.text) || '').split('\n');
function checksOf(block) {
  const n = linesOf(block).length; const c = block.data && block.data.checks;
  return Array.from({ length: n }, (_, i) => Array.isArray(c) ? !!c[i] : (i === 0 && !!(block.data && block.data.checked)));
}
/* The items of a list with everything they carry: { text, marks, checked, level }. Level 0 is the outer list. */
const MAX_LEVEL = 4;
function itemsOf(block) {
  const { marks } = richOf(block); const checks = checksOf(block); const levels = (block.data && block.data.levels) || []; let at = 0;
  return linesOf(block).map((text, i) => {
    const item = { text, marks: marks.length ? RT.slice(marks, at, at + text.length) : [], checked: checks[i], level: Math.max(0, Math.min(MAX_LEVEL, Number(levels[i]) || 0)) };
    at += text.length + 1; return item;
  });
}
function withItems(block, items) {
  const parts = items.flatMap((item, i) => (i ? [{ text: '\n', marks: [] }, item] : [item]));
  const next = withRich(block, RT.join(...parts));
  // An item is at most one level deeper than the item above it.
  const levels = []; for (const item of items) levels.push(Math.min(item.level || 0, levels.length ? levels[levels.length - 1] + 1 : 0));
  delete next.data.levels; if (levels.some(Boolean)) next.data.levels = levels;
  if (block.type === 'todo') { next.data.checks = items.map(item => !!item.checked); next.data.checked = next.data.checks[0]; }
  return next;
}
const replaceAt = (blocks, index, ...items) => [...blocks.slice(0, index), ...items, ...blocks.slice(index + 1)];
/* Enter inside a list group: a new item in the same group. Enter on an empty item goes one level out, and from the outer
   level it leaves the group (a plain paragraph, which is a new group). */
function listEnter(blocks, index, line, start, end = start) {
  const block = blocks[index];
  if (!block || !isList(block.type)) return { blocks, focus: null, line: 0, offset: 0 };
  const items = itemsOf(block); const at = Math.max(0, Math.min(items.length - 1, line)); const item = items[at];
  if (!item.text) {
    if (item.level) return { blocks: listLevel(blocks, index, at, -1), focus: block.id, line: at, offset: 0 };
    if (items.length === 1) return { blocks: changeType(blocks, index, 'paragraph'), focus: block.id, line: 0, offset: 0 };
    const after = createBlock('paragraph'); const above = items.slice(0, at); const below = items.slice(at + 1);
    const parts = [...(above.length ? [withItems(block, above)] : []), after, ...(below.length ? [withItems(above.length ? createBlock(block.type) : block, below)] : [])];
    return { blocks: replaceAt(blocks, index, ...parts), focus: after.id, line: 0, offset: 0 };
  }
  items.splice(at, 1, { ...item, ...RT.part(item, 0, start) }, { ...RT.part(item, end), checked: false, level: item.level });
  return { blocks: replaceAt(blocks, index, withItems(block, items)), focus: block.id, line: at + 1, offset: 0 };
}
/* Backspace at the start of a list item: one level out, then it joins the item above; the first item leaves the list. */
function listBack(blocks, index, line) {
  const block = blocks[index];
  if (!block || !isList(block.type)) return { blocks, focus: null, line: 0, offset: 0 };
  const items = itemsOf(block);
  if (items[line] && items[line].level) return { blocks: listLevel(blocks, index, line, -1), focus: block.id, line, offset: 0 };
  if (line > 0) {
    const above = items[line - 1]; const offset = above.text.length;
    items.splice(line - 1, 2, { ...above, ...RT.join(above, items[line]) });
    return { blocks: replaceAt(blocks, index, withItems(block, items)), focus: block.id, line: line - 1, offset };
  }
  if (items.length === 1) return mergeBack(blocks, index);
  const first = withRich(createBlock('paragraph'), items[0]);
  return { blocks: replaceAt(blocks, index, first, withItems(block, items.slice(1))), focus: first.id, line: 0, offset: 0 };
}
/* Tab and Shift+Tab in a list: the item and everything under it move one level in or out. */
function listLevel(blocks, index, line, by) {
  const block = blocks[index]; if (!block || !isList(block.type)) return blocks;
  const items = itemsOf(block); const item = items[line]; if (!item) return blocks;
  const level = item.level + by; if (level < 0 || level > MAX_LEVEL || line === 0 || level > items[line - 1].level + 1) return blocks;
  for (let i = line, from = item.level; i < items.length && (i === line || items[i].level > from); i++) items[i] = { ...items[i], level: Math.min(MAX_LEVEL, items[i].level + by) };
  return replaceAt(blocks, index, withItems(block, items));
}
/* A line of a text group becomes its own block: what stands above it stays, what stands below it follows. `drop` characters at
   the start of the line (a typed "- " or "/table") go away. One line on its own only changes its type. */
function turnLine(blocks, index, caret, type, drop = 0) {
  const block = blocks[index]; if (!block) return { blocks, focus: null };
  const rich = richOf(block); const from = isList(block.type) ? 0 : rich.text.lastIndexOf('\n', caret - 1) + 1;
  const found = isList(block.type) ? -1 : rich.text.indexOf('\n', from); const to = found < 0 ? rich.text.length : found;
  const text = isText(type) ? RT.part(rich, Math.min(to, from + drop), to) : { text: '', marks: [] };
  if (from === 0 && to === rich.text.length) { const next = changeType(replaceAt(blocks, index, withRich(block, text)), index, type); return { blocks: next, focus: block.id }; }
  const created = withRich(createBlock(type), text);
  const above = from > 0 ? [withRich(block, RT.part(rich, 0, from - 1))] : []; const below = to < rich.text.length ? [withRich(createBlock(above.length ? 'paragraph' : block.type), RT.part(rich, to + 1))] : [];
  return { blocks: replaceAt(blocks, index, ...above, created, ...below), focus: created.id };
}
/* Several blocks at once: `ids` in any order. */
const removeAll = (blocks, ids) => { const gone = new Set(ids); return blocks.filter(b => !gone.has(b.id)); };
/* Moves a run of blocks so that it starts before the block that is now at `to`. */
function moveAll(blocks, ids, to) {
  const set = new Set(ids); const run = blocks.filter(b => set.has(b.id)); const before = blocks.slice(0, to).filter(b => !set.has(b.id));
  const after = blocks.slice(to).filter(b => !set.has(b.id)); const next = [...before, ...run, ...after];
  return next.every((b, i) => b === blocks[i]) ? blocks : next;
}
/* New copies of blocks, with ids of their own. */
const copies = list => cleanBlocks(JSON.parse(JSON.stringify(list))).map(b => ({ ...b, id: newId() }));
/* Number shown by the first item of each numbered group, continuing through consecutive numbered groups. */
function numbering(blocks) {
  const numbers = {};
  let n = 0;
  for (const block of blocks) {
    if (block.type !== 'numbered') { n = 0; continue; }
    const levels = (block.data && block.data.levels) || [];
    numbers[block.id] = n + 1; n += levels.length ? itemsOf(block).filter(item => !item.level).length : linesOf(block).length;
  }
  return numbers;
}
/* What stands before each item of a numbered list: 1. 2. outside, a. b. one level in, i. ii. below that, then again. */
const ROMAN = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
function roman(n) { let out = ''; for (const [value, sign] of ROMAN) while (n >= value) { out += sign; n -= value; } return out; }
function letters(n) { let out = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(97 + (n - 1) % 26) + out; return out; }
function itemLabels(levels, start = 1) {
  const count = [start - 1];
  return levels.map(level => { count.length = Math.max(count.length, level + 1); count[level] = (count[level] || 0) + 1; for (let i = level + 1; i < count.length; i++) count[i] = 0; const n = count[level]; return `${level % 3 === 0 ? n : level % 3 === 1 ? letters(n) : roman(n)}.`; });
}

// ── undo / redo over whole-page snapshots (strings)
function createHistory(limit = LIMITS.history) {
  const past = []; const future = [];
  return {
    record(snapshot) { if (past[past.length - 1] === snapshot) return; past.push(snapshot); if (past.length > limit) past.shift(); future.length = 0; },
    undo(current) { if (!past.length) return null; future.push(current); return past.pop(); },
    redo(current) { if (!future.length) return null; past.push(current); return future.pop(); },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() { past.length = 0; future.length = 0; }
  };
}

// ── open project tabs: { open: [ids], active: id | null (null = the Projects overview), recent: [ids] }
const emptyTabs = () => ({ open: [], active: null, recent: [] });
function cleanTabs(raw) {
  const ids = list => [...new Set((Array.isArray(list) ? list : []).filter(id => typeof id === 'string' && id))];
  const open = ids(raw && raw.open).slice(0, LIMITS.tabs);
  const active = raw && typeof raw.active === 'string' && open.includes(raw.active) ? raw.active : null;
  return { open, active, recent: ids(raw && raw.recent).slice(0, LIMITS.recent) };
}
function openTab(tabs, id) {
  let open = tabs.open.includes(id) ? tabs.open : [...tabs.open, id];
  // Over the limit: the oldest tab that is not the one being opened makes room.
  while (open.length > LIMITS.tabs) open = open.filter((x, i) => i !== open.findIndex(y => y !== id));
  return { open, active: id, recent: [id, ...tabs.recent.filter(x => x !== id)].slice(0, LIMITS.recent) };
}
function closeTab(tabs, id) {
  const index = tabs.open.indexOf(id);
  if (index < 0) return tabs;
  const open = tabs.open.filter(x => x !== id);
  const active = tabs.active === id ? (open[index] || open[index - 1] || null) : tabs.active;
  return { open, active, recent: tabs.recent };
}
function activateTab(tabs, id) {
  if (id !== null && !tabs.open.includes(id)) return tabs;
  return { ...tabs, active: id, recent: id ? [id, ...tabs.recent.filter(x => x !== id)].slice(0, LIMITS.recent) : tabs.recent };
}
/* Drops tabs whose project no longer exists (deleted, archived, or another account). */
function pruneTabs(tabs, validIds) {
  const valid = new Set(validIds);
  const open = tabs.open.filter(id => valid.has(id));
  return { open, active: open.includes(tabs.active) ? tabs.active : null, recent: tabs.recent.filter(id => valid.has(id)) };
}
/* Recently used projects that are not open right now, most recent first. */
const reopenable = tabs => tabs.recent.filter(id => !tabs.open.includes(id));

// ── Calendar linking: one record, shown in both places, matched by project / task / event ids
const pad = n => String(n).padStart(2, '0');
function localDay(value) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : null;
}
function localTime(value) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : null;
}
/* Local date (+ optional HH:MM) → ISO timestamp, the format the workspace stores. */
function toStamp(day, time) {
  const [y, m, d] = String(day).split('-').map(Number);
  const [hh, mm] = time ? String(time).split(':').map(Number) : [0, 0];
  const date = new Date(y, m - 1, d, hh || 0, mm || 0);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
/* Every project-linked record as a Calendar entry. Records without a live project are left out. */
function calendarEntries({ projects = [], tasks = [], events = [], milestones = [] } = {}) {
  const names = new Map(projects.filter(p => !p.archived_at).map(p => [p.id, p.name]));
  const out = [];
  const push = (kind, id, projectId, title, stamp, timed, done) => {
    const day = stamp ? localDay(stamp) : null;
    if (!day || !names.has(projectId)) return;
    out.push({ kind, id, projectId, project: names.get(projectId), title, day, time: timed ? localTime(stamp) : null, done: !!done });
  };
  for (const p of projects) if (!p.archived_at && p.target_date) push('deadline', `deadline:${p.id}`, p.id, `${p.name} deadline`, p.target_date, false, p.status === 'completed');
  for (const e of events) push('schedule', e.id, e.project_id, e.title, e.starts_at, true, false);
  for (const t of tasks) if (t.due_at) push('task', t.id, t.project_id, t.title, t.due_at, false, t.completed_at);
  for (const m of milestones) push('milestone', m.id, m.project_id, m.title, m.due_at, false, m.completed_at);
  return out.sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || '')));
}

// ── To Do panel: the project's tasks as cards. Reads the stored task rows as they are; nothing extra is stored.
// Stored priorities stay 'low' | 'normal' | 'high'; the panel calls 'normal' Medium.
const PRIORITIES = Object.freeze([['high', 'High'], ['normal', 'Medium'], ['low', 'Low']]);
const PRIORITY_RANK = Object.freeze({ high: 0, normal: 1, low: 2 });
const priorityOf = value => (PRIORITY_RANK[value] === undefined ? 'normal' : value);
const priorityLabel = value => PRIORITIES.find(([key]) => key === priorityOf(value))[1];
/* Open cards first, ordered by due date (undated last) or by priority; done cards after them, latest done first.
   hideDone leaves done cards out. `today` (YYYY-MM-DD) marks overdue and due-today cards. */
function todoCards(tasks = [], events = [], { hideDone = false, sort = 'due', today = localDay(new Date()) } = {}) {
  const schedules = new Map();
  for (const e of events) if (e && e.task_id) schedules.set(e.task_id, (schedules.get(e.task_id) || 0) + 1);
  const cards = (Array.isArray(tasks) ? tasks : []).filter(t => t && t.id).map(t => {
    const day = t.due_at ? localDay(t.due_at) : null;
    const done = !!t.completed_at;
    const priority = priorityOf(t.priority);
    return { id: t.id, title: String(t.title || ''), priority, priorityLabel: priorityLabel(priority), done, completedAt: t.completed_at || '',
      day, due: done || !day ? null : day < today ? 'overdue' : day === today ? 'today' : 'later',
      schedules: schedules.get(t.id) || 0, note: String(t.notes || '').trim() };
  });
  const byDue = (a, b) => (a.day ? 0 : 1) - (b.day ? 0 : 1) || String(a.day || '').localeCompare(String(b.day || ''));
  const byPriority = (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  const open = cards.filter(c => !c.done).sort((a, b) => (sort === 'priority' ? byPriority(a, b) || byDue(a, b) : byDue(a, b) || byPriority(a, b)) || a.title.localeCompare(b.title));
  const done = hideDone ? [] : cards.filter(c => c.done).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return [...open, ...done];
}
function todoProgress(tasks = []) {
  const list = Array.isArray(tasks) ? tasks : [];
  const done = list.filter(t => t && t.completed_at).length;
  return { done, total: list.length, pct: list.length ? Math.round(done / list.length * 100) : 0 };
}
const cleanTodoPrefs = raw => ({ hideDone: !!(raw && raw.hideDone), sort: raw && raw.sort === 'priority' ? 'priority' : 'due' });

return { BLOCK_TYPES, TYPE, LIMITS, CALLOUT_ICONS, newId, defaultData, isText, createBlock, cleanBlocks,
  insertAt, removeAt, move, changeType, duplicate, split, mergeBack, isList, linesOf, checksOf, itemsOf, withItems, richOf, withRich, listEnter, listBack, listLevel, turnLine,
  removeAll, moveAll, copies, shortcut, searchTypes, numbering, itemLabels,
  createHistory, emptyTabs, cleanTabs, openTab, closeTab, activateTab, pruneTabs, reopenable,
  localDay, localTime, toStamp, calendarEntries,
  PRIORITIES, priorityOf, priorityLabel, todoCards, todoProgress, cleanTodoPrefs };
});
