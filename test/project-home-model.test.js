// What the Projects page shows about all projects at once (ADR-015).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const H = require('../src/project-home-model');
const M = require('../src/project-model');

const TODAY = '2026-12-25';
const at = day => new Date(`${day}T12:00:00`).toISOString();
const project = (id, more = {}) => ({ id, name: id.toUpperCase(), status: 'active', archived_at: null, target_date: null, ...more });
const task = (id, project_id, day, more = {}) => ({ id, project_id, title: id, due_at: day ? at(day) : null, priority: 'normal', completed_at: null, started_at: null, ...more });

test('each project counts what waits, what is being done and what is done', () => {
  const stand = H.standing([task('1', 'a'), task('2', 'a', null, { started_at: at(TODAY) }), task('3', 'a', null, { completed_at: at(TODAY), started_at: at(TODAY) }), task('4', null), task('5', 'b')]);
  assert.deepEqual(stand.get('a'), { todo: 1, doing: 1, done: 1, total: 3 });
  assert.deepEqual([...stand.keys()], ['a', 'b'], 'a task without a project belongs to none');
});

test('due next: late first, then by day and priority, tasks without a day last; finished projects are left out', () => {
  const projects = [project('a'), project('b'), project('over', { status: 'completed' })];
  const tasks = [task('someday', 'a'), task('soon', 'a', '2026-12-27'), task('urgent', 'b', '2026-12-27', { priority: 'high' }), task('late', 'b', '2026-12-20'), task('ready', 'a', '2026-12-19', { completed_at: at(TODAY) }), task('gone', 'over', '2026-12-26'), task('free', null, '2026-12-26')];
  const due = H.dueNext({ projects, tasks, milestones: [{ id: 'm', project_id: 'a', title: 'Half way', due_at: at('2026-12-26'), completed_at: null }], today: TODAY });
  assert.deepEqual(due.rows.map(r => r.title), ['late', 'Half way', 'urgent', 'soon', 'someday']);
  assert.deepEqual(due.rows.map(r => r.late), [true, false, false, false, false]);
  assert.deepEqual([due.rows[1].kind, due.rows[1].project, due.rows[4].day], ['milestone', 'A', null]);
  const cut = H.dueNext({ projects, tasks, today: TODAY, limit: 2 }); assert.deepEqual([cut.rows.length, cut.total], [2, 4]);
});

test('the next two weeks: 14 days from today, with the projects of each day and its deadline', () => {
  const projects = [project('a', { target_date: at('2027-01-02') }), project('b')];
  const entries = M.calendarEntries({ projects, tasks: [task('x', 'a', '2026-12-25'), task('y', 'b', '2026-12-25'), task('z', 'b', '2026-12-25'), task('old', 'a', '2026-12-24'), task('ok', 'a', '2026-12-26', { completed_at: at(TODAY) })], events: [], milestones: [] });
  const days = H.fortnight(entries, TODAY);
  assert.deepEqual([days.length, days[0].day, days[13].day], [14, '2026-12-25', '2027-01-07'], 'across the end of the year');
  assert.deepEqual([days[0].count, days[0].projects.sort()], [3, ['a', 'b']]);
  assert.equal(days[1].count, 0, 'what is done is not planned any more');
  assert.equal(days.find(d => d.deadline).day, '2027-01-02');
});
