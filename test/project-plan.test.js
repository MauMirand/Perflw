// What a project page works out by itself (ADR-013): stages, next task, timeline, free time and templates.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const P = require('../src/project-plan');
const MD = require('../src/project-markdown');

const at = (day, time = '12:00') => new Date(`${day}T${time}:00`).toISOString();
const task = (id, day, more = {}) => ({ id, title: id, due_at: day ? at(day) : null, priority: 'normal', completed_at: null, started_at: null, created_at: at('2026-12-01'), ...more });
const event = (id, day, from, to, more = {}) => ({ id, title: id, starts_at: at(day, from), ends_at: at(day, to), task_id: null, ...more });
const clock = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const TODAY = '2026-12-25';

test('days are counted across months, years and clock changes', () => {
  assert.equal(P.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(P.daysBetween('2026-03-01', '2026-04-01'), 31);
  assert.deepEqual(['2026-12-25', '2026-12-26', '2026-12-24', '2026-12-20', '2027-01-08', '2027-02-05'].map(d => P.away(d, TODAY)),
    ['today', 'tomorrow', '1 day late', '5 days late', 'in 14 days', 'in 6 weeks']);
});

test('the board has three stages, and the next task is the one that is due first', () => {
  const tasks = [task('later', '2027-01-03'), task('soon', '2026-12-27'), task('begun', '2026-12-27', { started_at: at(TODAY) }), task('done', '2026-12-20', { completed_at: at(TODAY), started_at: at('2026-12-19') }), task('no date', null, { priority: 'high' })];
  assert.deepEqual(P.board(tasks, [], TODAY).map(lane => [lane.id, lane.cards.map(c => c.id).sort()]), [['todo', ['later', 'no date', 'soon']], ['doing', ['begun']], ['done', ['done']]]);
  assert.equal(P.nextTask(tasks, TODAY).id, 'begun', 'on the same day, started work comes first');
  assert.equal(P.nextTask([tasks[3]], TODAY), null);
});

test('the timeline holds every dated thing, and lists tasks without a day separately', () => {
  const line = P.timeline({ today: TODAY, deadline: '2027-01-08', tasks: [task('a', '2026-12-30'), task('late', '2026-12-22'), task('loose', null)],
    milestones: [{ id: 'm', title: 'Half way', due_at: at('2027-01-01'), completed_at: null }],
    events: [event('work', '2026-12-26', '09:00', '10:00', { task_id: 'a' }), event('Meeting', '2026-12-28', '09:00', '10:00'), event('Meeting', '2027-01-04', '09:00', '10:00')] });
  const row = id => line.rows.find(r => r.id === id || r.title === id);
  assert.deepEqual([row('a').from, row('a').to, row('a').late], ['2026-12-26', '2026-12-30', false], 'a bar begins with the first planned time');
  assert.equal(row('late').late, true);
  assert.equal(row('Meeting').days.length, 2, 'a meeting that comes back is one row');
  assert.deepEqual(line.loose.map(t => t.id), ['loose']);
  assert.ok(line.today > 0 && line.deadline > line.today && line.deadline < line.days);
  assert.ok(line.rows.every(r => r.start >= 0 && r.end < line.days && r.start <= r.end));
  assert.ok(P.timeline({ today: TODAY, tasks: [task('x', '2031-01-01')] }).days <= 730, 'a far date does not make an endless page');
});

test('free times keep clear of what is planned, of the past and of the night', () => {
  const now = new Date('2026-12-25T10:07:00').getTime();
  const events = [event('class', TODAY, '10:30', '12:00'), event('lab', TODAY, '13:00', '17:00')];
  const free = P.freeTimes({ events, now, until: '2026-12-26', minutes: 60, limit: 4 });
  assert.deepEqual(free.map(f => [f.day, clock(f.start)]), [[TODAY, '12:00'], [TODAY, '17:00'], ['2026-12-26', '08:00'], ['2026-12-26', '12:00']]);
  assert.deepEqual(P.freeTimes({ events: [event('all day', TODAY, '07:00', '23:00')], now, until: TODAY }), []);
});

test('planning all tasks gives each one a free time before it is due, and spreads the work', () => {
  const now = new Date('2026-12-25T09:00:00').getTime();
  const tasks = [task('1', '2026-12-26'), task('2', '2026-12-28'), task('3', '2026-12-28'), task('4', '2027-01-02'), task('done', '2026-12-26', { completed_at: at(TODAY) }), task('set', '2026-12-30')];
  const events = [event('set time', '2026-12-29', '09:00', '10:00', { task_id: 'set' })];
  const plan = P.planAll({ tasks, events, now });
  assert.deepEqual(plan.map(p => p.id), ['1', '2', '3', '4'], 'finished tasks and tasks with a time are left alone');
  assert.ok(plan.every(p => p.day <= p.due && !p.late));
  const perDay = plan.reduce((m, p) => m.set(p.day, (m.get(p.day) || 0) + 1), new Map());
  assert.ok([...perDay.values()].every(n => n <= 2));
  for (const a of plan) for (const b of plan) assert.ok(a === b || a.end <= b.start || b.end <= a.start, 'no two times overlap');
  const full = P.planAll({ tasks: [task('x', TODAY)], events: [event('all day', TODAY, '07:00', '23:00')], now });
  assert.deepEqual([full[0].late, full[0].day], [true, '2026-12-26'], 'without room before the due date, the next free time is marked late');
});

test('templates make a page that can be saved, with tasks between today and the deadline', () => {
  for (const t of P.TEMPLATES) {
    const blocks = MD.fromMarkdown(t.page); assert.ok(blocks.length > 3, t.id); assert.ok(blocks.some(b => b.type === 'h2'), t.id);
    const days = P.templateTasks(t.id, TODAY, P.addDays(TODAY, t.days)).map(x => x.day);
    assert.deepEqual([...days].sort(), days, `${t.id}: in order`); assert.ok(days[0] >= TODAY && days.at(-1) <= P.addDays(TODAY, t.days));
    assert.ok(P.templateTasks(t.id, TODAY, P.addDays(TODAY, 2)).every(x => x.day <= P.addDays(TODAY, 2)), `${t.id}: fits in two days`);
  }
  assert.deepEqual(P.templateTasks('none', TODAY, TODAY), []);
});
