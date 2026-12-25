'use strict';
/* The calendar (ADR-014): moving, resizing, repeating and undoing schedules (src/calendar-model.js), and saving one step of it
   in the workspace (saveEvents, migration 4). */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const M = require('../src/calendar-model');
const { createWorkspace, WORKSPACE_MIGRATIONS } = require('../src/workspace');

const at = (h, m = 0) => h * 60 + m;
const row = (day, start, end, more = {}) => ({ id: randomUUID(), title: 'Physics', starts_at: M.stampOf(day, start), ends_at: end == null ? null : M.stampOf(day, end), series_id: null, ...more });

test('a block keeps its length while it moves, snaps to a quarter of an hour and stays in the day', () => {
  const span = { start: at(9), end: at(10, 30) };
  assert.deepEqual(M.moveTo(span, at(13, 8)), { start: at(13, 15), end: at(14, 45) });
  assert.deepEqual(M.moveTo(span, at(13, 8), M.FINE), { start: at(13, 10), end: at(14, 40) }, 'Shift gives steps of five minutes');
  assert.deepEqual(M.moveTo(span, -50), { start: 0, end: 90 });
  assert.deepEqual(M.moveTo(span, at(23, 40)), { start: at(22, 30), end: at(24) });
});

test('one end moves and never passes the other', () => {
  const span = { start: at(9), end: at(10) };
  assert.deepEqual(M.resizeTo(span, 'end', at(11, 50)), { start: at(9), end: at(11, 45) });
  assert.deepEqual(M.resizeTo(span, 'end', at(7)), { start: at(9), end: at(9, 15) });
  assert.deepEqual(M.resizeTo(span, 'start', at(12)), { start: at(9, 45), end: at(10) });
  assert.deepEqual(M.resizeTo(span, 'end', at(30)), { start: at(9), end: at(24) });
});

test('a schedule can be drawn in both directions', () => {
  assert.deepEqual(M.drawn(at(10, 5), at(11, 40)), { start: at(10), end: at(11, 45) });
  assert.deepEqual(M.drawn(at(11, 40), at(10, 5)), { start: at(10), end: at(11, 45) });
  assert.deepEqual(M.drawn(at(10), at(10)), { start: at(10), end: at(10, 15) });
  assert.deepEqual(M.drawn(at(23, 59), at(23, 59)), { start: at(23, 45), end: at(24) });
});

test('a new place becomes stored times without changing what the schedule is', () => {
  const plain = row('2026-12-21', at(9), at(10));
  assert.deepEqual(M.timesFor(plain, { day: '2026-12-22', start: at(13), end: at(14) }), { starts_at: M.stampOf('2026-12-22', at(13)), ends_at: M.stampOf('2026-12-22', at(14)) });
  const open = row('2026-12-21', at(9), null);
  assert.deepEqual(M.spanOf(open), { day: '2026-12-21', start: at(9), end: at(9, 30) });
  assert.equal(M.timesFor(open, { day: '2026-12-21', start: at(11), end: at(11, 30) }).ends_at, null, 'without an end it stays without one');
  assert.equal(M.timesFor(open, { day: '2026-12-21', start: at(9), end: at(10) }).ends_at, M.stampOf('2026-12-21', at(10)), 'until it is made longer');
  const late = row('2026-12-21', at(23), at(25));
  assert.deepEqual(M.spanOf(late), { day: '2026-12-21', start: at(23), end: at(24) });
  assert.deepEqual(M.timesFor(late, { day: '2026-12-21', start: at(20), end: at(21) }), { starts_at: M.stampOf('2026-12-21', at(20)), ends_at: M.stampOf('2026-12-21', at(22)) }, 'two hours past midnight are still two hours');
});

test('what runs at the same time is found, the schedule itself is not', () => {
  const a = row('2026-12-21', at(9), at(10)); const b = row('2026-12-21', at(10), at(11)); const c = row('2026-12-22', at(9), at(10));
  assert.deepEqual(M.overlapping([a, b, c], { day: '2026-12-21', start: at(9, 30), end: at(10) }), [a], 'touching is not overlapping');
  assert.deepEqual(M.overlapping([a, b, c], { day: '2026-12-21', start: at(9, 30), end: at(10, 15) }, [a.id]), [b]);
});

test('repeating gives the days a student expects', () => {
  assert.deepEqual(M.repeatDays('2026-12-21', {}), ['2026-12-21'], 'no rule, one day');
  assert.deepEqual(M.repeatDays('2026-12-21', { every: 'week', until: '2027-01-11' }), ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(M.repeatDays('2026-12-21', { every: 'week', days: [1, 3, 5], until: '2026-12-30' }), ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'], 'a class on Monday, Wednesday and Friday');
  assert.deepEqual(M.repeatDays('2026-12-23', { every: 'weeks2', days: [1, 3], until: '2027-01-08' }), ['2026-12-23', '2027-01-04', '2027-01-06'], 'the weeks are counted from Monday');
  assert.deepEqual(M.repeatDays('2026-12-24', { every: 'weekday', until: '2026-12-29' }), ['2026-12-24', '2026-12-25', '2026-12-28', '2026-12-29']);
  assert.deepEqual(M.repeatDays('2026-12-31', { every: 'month', until: '2027-04-30' }), ['2026-12-31', '2027-01-31', '2027-03-31'], 'a month without a 31st is left out');
  assert.equal(M.repeatDays('2026-01-01', { every: 'day', until: '2036-01-01' }).length, M.MAX_REPEATS);
  assert.deepEqual(M.repeatDays('2026-12-21', { every: 'week', until: '2026-12-01' }), ['2026-12-21'], 'an end before the start repeats nothing');
  assert.equal(M.untilFor('week', '2026-12-21'), '2027-04-12');
});

test('a change reaches one, the later ones or all of a repeating schedule', () => {
  const series = randomUUID(); const days = ['2026-12-21', '2026-12-28', '2027-01-04'];
  const rows = days.map(day => row(day, at(9), at(10), { series_id: series })); const other = row('2026-12-28', at(9), at(10));
  const all = [...rows, other];
  assert.deepEqual(M.reach(all, rows[1], 'one'), [rows[1]]);
  assert.deepEqual(M.reach(all, rows[1], 'later'), [rows[1], rows[2]]);
  assert.deepEqual(M.reach(all, rows[1], 'all'), rows);
  assert.deepEqual(M.reach(all, other, 'all'), [other], 'a single schedule reaches only itself');
  const before = { day: days[1], start: at(9), end: at(10) }; const after = { day: '2026-12-29', start: at(13), end: at(14, 30) };
  assert.deepEqual(M.follow(rows[2], before, after), { starts_at: M.stampOf('2027-01-05', at(13)), ends_at: M.stampOf('2027-01-05', at(14, 30)) }, 'Monday 9 became Tuesday 1 PM for the later ones too');
});

test('undo and redo walk the same steps, and quick presses are one step', async () => {
  let clock = 0; const seen = []; const H = M.createHistory({ limit: 3, now: () => clock });
  const step = (name, key) => ({ key, undo: async () => { seen.push(`-${name}`); }, redo: async () => { seen.push(`+${name}`); } });
  H.push(step('a')); H.push(step('b', 'k')); clock = 100; const joined = H.push(step('c', 'k'));
  assert.equal(H.isLast(joined), true);
  await H.undo(); assert.deepEqual(seen, ['-b'], 'the joined step goes back to where the first press began');
  await H.redo(); assert.deepEqual(seen, ['-b', '+c'], 'and forward to where the last one ended');
  clock = 9000; H.push(step('d', 'k')); await H.undo(); assert.equal(seen.at(-1), '-d', 'after a pause it is a step of its own');
  H.push(step('e')); assert.equal(H.canRedo(), false, 'a new step ends the way forward');
  const bad = { undo: async () => { throw new Error('no'); }, redo: async () => {} }; H.push(bad);
  await assert.rejects(H.undo(), /no/); assert.equal(H.isLast(bad) || H.canUndo(), true, 'a step that failed can be tried again');
  H.clear(); assert.equal(await H.undo(), null);
});

function fixture(t, options) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-calendar-')); const open = [];
  t.after(() => { for (const s of open) { try { s.close(); } catch { /* already closed */ } } fs.rmSync(root, { recursive: true, force: true }); });
  return { root, open: more => { const s = createWorkspace(root, more); open.push(s); return s; }, options };
}

test('one step on the calendar is saved whole or not at all', t => {
  const store = fixture(t).open(); const project = store.createProject('user-a', 'Essay'); const series = randomUUID();
  const rows = ['2026-12-21', '2026-12-28'].map(day => row(day, at(9), at(10), { series_id: series, project_id: project, theme: 'tone-3', location: 'Room 4' }));
  store.saveEvents('user-a', { put: rows });
  assert.deepEqual(store.listEvents('user-a').map(e => [e.id, e.series_id, e.project_id, e.theme, e.location]), rows.map(r => [r.id, series, project, 'tone-3', 'Room 4']));
  const later = M.timesFor(rows[0], { day: '2026-12-22', start: at(11), end: at(12) });
  store.saveEvents('user-a', { put: [{ id: rows[0].id, ...later }], remove: [rows[1].id] });
  const [left] = store.listEvents('user-a');
  assert.deepEqual([left.starts_at, left.title, left.location, left.series_id], [later.starts_at, 'Physics', 'Room 4', series], 'what was not given stays');
  assert.throws(() => store.saveEvents('user-a', { put: [{ id: left.id, title: 'Changed' }, { id: randomUUID(), title: '' }] }));
  assert.equal(store.listEvents('user-a')[0].title, 'Physics', 'a step that fails half-way changes nothing');
  assert.throws(() => store.saveEvents('user-a', { put: [{ id: left.id, starts_at: later.ends_at }] }), /after its start/);
  assert.throws(() => store.saveEvents('user-a', { put: [{ ...left, id: 'x' }] }), /not valid/);
  assert.throws(() => store.saveEvents('user-a', { put: [{ id: left.id, theme: 'tone-11' }] }), /theme/);
  assert.throws(() => store.saveEvents('user-a', { put: [{ id: left.id, series_id: 'x' }] }), /not valid/);
});

test('another account neither changes nor removes a schedule', t => {
  const store = fixture(t).open(); const mine = row('2026-12-21', at(9), at(10)); store.saveEvents('user-a', { put: [mine] });
  assert.throws(() => store.saveEvents('user-b', { put: [{ id: mine.id, title: 'Taken' }] }), /not found/);
  store.saveEvents('user-b', { remove: [mine.id] });
  assert.deepEqual(store.listEvents('user-a').map(e => e.title), ['Physics']);
  const theirs = store.createProject('user-b', 'Private');
  assert.throws(() => store.saveEvents('user-a', { put: [{ id: mine.id, project_id: theirs }] }), /project in this account/);
});

test('a deleted schedule comes back with its own id, without links that are gone', t => {
  const store = fixture(t).open(); const project = store.createProject('user-a', 'Essay'); const task = store.createTask('user-a', 'Outline', null, project);
  const one = row('2026-12-21', at(9), at(10), { project_id: project, task_id: task, event_type: 'Task schedule' });
  store.saveEvents('user-a', { put: [one] }); const saved = store.listEvents('user-a')[0];
  store.saveEvents('user-a', { remove: [one.id] }); store.deleteTask('user-a', task, 'keep-events');
  assert.throws(() => store.saveEvents('user-a', { put: [saved] }), /task in this account/);
  store.saveEvents('user-a', { put: [saved], restore: true });
  assert.deepEqual(store.listEvents('user-a').map(e => [e.id, e.project_id, e.task_id]), [[one.id, project, null]]);
});

test('a study session that was deleted by mistake comes back as one', t => {
  const box = fixture(t); const store = box.open(); const one = row('2026-12-21', at(9), at(10)); store.saveEvents('user-a', { put: [one] });
  const db = new DatabaseSync(path.join(box.root, 'workspace.sqlite')); const stamp = new Date().toISOString();
  db.prepare("INSERT INTO subjects (id, user_id, profile, name, created_at, updated_at) VALUES ('s1', 'user-a', 'study', 'Biology', ?, ?)").run(stamp, stamp);
  db.prepare("INSERT INTO learning_journeys (id, user_id, subject_id, title, created_at, updated_at) VALUES ('j1', 'user-a', 's1', 'Cycle 1', ?, ?)").run(stamp, stamp);
  db.prepare("INSERT INTO learning_schedule (id, user_id, event_id, journey_id, kind, created_at, updated_at) VALUES ('c1', 'user-a', ?, 'j1', 'session', ?, ?)").run(one.id, stamp, stamp);
  const links = () => db.prepare('SELECT event_id, journey_id, kind FROM learning_schedule').all().map(r => [r.event_id, r.journey_id, r.kind]);
  store.saveEvents('user-a', { remove: [one.id] }); assert.deepEqual(links(), [], 'the link goes with it');
  store.saveEvents('user-a', { put: [one], restore: true }); assert.deepEqual(links(), [[one.id, 'j1', 'session']]);
  db.close();
});

test('a calendar from before repeating schedules keeps everything and gets a backup first (migration 4)', t => {
  const box = fixture(t); const old = box.open({ migrations: WORKSPACE_MIGRATIONS.slice(0, 3) });
  const id = old.createEvent('user-a', 'Kept', M.stampOf('2026-12-21', at(9)), M.stampOf('2026-12-21', at(10))); old.close();
  const store = box.open();
  assert.deepEqual(store.listEvents('user-a').map(e => [e.id, e.title, e.series_id]), [[id, 'Kept', null]]);
  assert.equal(fs.readdirSync(box.root).filter(name => /\.bak-v3-/.test(name)).length, 1);
});
