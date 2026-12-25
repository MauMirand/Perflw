'use strict';
/* What the Projects page shows about all projects at once: what is due next, how far each project is, and the next two weeks.
   Pure logic: no DOM, no storage (tests load it with require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./project-model'), require('./project-plan'));
  else root.PerflwProjectHomeModel = factory(root.PerflwProjectModel, root.PerflwProjectPlan);
})(globalThis, function (M, L) {
  /* How many tasks of each project wait, are being done and are done. */
  function standing(tasks) {
    const out = new Map();
    for (const t of tasks || []) {
      if (!t.project_id) continue;
      if (!out.has(t.project_id)) out.set(t.project_id, { todo: 0, doing: 0, done: 0, total: 0 });
      const at = out.get(t.project_id); at[L.stageOf(t)]++; at.total++;
    }
    return out;
  }
  /* What has to be done next in all projects that are not finished: late things first, then by day, then what has no day yet. */
  function dueNext({ projects = [], tasks = [], milestones = [], today, limit = 6 }) {
    const names = new Map(projects.filter(p => !p.archived_at && p.status !== 'completed').map(p => [p.id, p.name])); const rank = { high: 0, normal: 1, low: 2 };
    const rows = [
      ...tasks.map(t => ({ kind: 'task', id: t.id, projectId: t.project_id, title: t.title, day: t.due_at ? M.localDay(t.due_at) : null, priority: M.priorityOf(t.priority), open: !t.completed_at })),
      ...milestones.map(m => ({ kind: 'milestone', id: m.id, projectId: m.project_id, title: m.title, day: M.localDay(m.due_at), priority: 'normal', open: !m.completed_at }))
    ].filter(r => r.open && names.has(r.projectId));
    rows.sort((a, b) => (a.day || '9999').localeCompare(b.day || '9999') || rank[a.priority] - rank[b.priority] || a.title.localeCompare(b.title));
    return { total: rows.length, rows: rows.slice(0, limit).map(({ open, ...r }) => ({ ...r, project: names.get(r.projectId), late: !!r.day && r.day < today })) };
  }
  /* The next 14 days with everything that is planned on them. `more` is what the three marks of a day do not show. */
  function fortnight(entries, today, days = 14) {
    const on = new Map(); for (const e of entries || []) { if (e.done) continue; if (!on.has(e.day)) on.set(e.day, []); on.get(e.day).push(e); }
    return Array.from({ length: days }, (_, i) => {
      const day = L.addDays(today, i); const all = on.get(day) || []; const ids = [...new Set(all.map(e => e.projectId))];
      return { day, count: all.length, projects: ids.slice(0, 3), deadline: all.some(e => e.kind === 'deadline'), titles: all.map(e => e.title) };
    });
  }
  return Object.freeze({ standing, dueNext, fortnight });
});
