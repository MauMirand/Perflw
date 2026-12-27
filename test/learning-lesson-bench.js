'use strict';
/* Does Learning teach what is in a file? (ADR-030). The PDFs and what is in them are those of the question benchmark
   (test/fixtures/pdf-bench); words.json there names the words a student has to understand, written down before any lesson was looked at.

   Lessons, one line for each file:
     taught        how many of the file's facts stand on a page
     no lesson     lines that are no lesson (references, tasks, headers) or half a sentence
     words         how many of the words to understand get their meaning in the lesson
     too early     words a page or a game uses before they are explained, without a way to open the meaning
     goals         "What you can do after it" lines that say nothing or are wrong English
     asked         how many of the taught facts have a question for the round after the part

   Practice, for a subject of seven files: a made-up student (learning-student.js) does what the app offers next, ten minutes a day for two
   weeks, in the app's own handlers with a real database. Beside it the same student who reads the files again and again in the same minutes, and one
   who always gets asked the best thing. `after a week` is the share of the facts that student can recall one week after the last day.

   Usage: node test/learning-lesson-bench.js [files …] [--set held] [--list] [--why] [--no-practice | --practice] [--students 6] [--from <root>] [--json] */
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { truthOf, placeOf, covers, tokens, DIR } = require('./pdf-question-bench');
const { createStudent } = require('./learning-student');
const args = process.argv.slice(2); const flag = n => args.includes(`--${n}`); const opt = (n, d = '') => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const VALUED = ['--set', '--from', '--students']; const wanted = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const ROOT = opt('from') ? path.resolve(opt('from')) : path.join(__dirname, '..'); const src = name => require(path.join(ROOT, 'src', name));
const intel = src('learning-intel'); const lessons = src('lesson-maker'); const maker = src('question-maker'); const TPL = src('question-templates');
const WORDS = JSON.parse(fs.readFileSync(path.join(DIR, 'words.json'), 'utf8'));
const norm = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const stem = text => norm(text).split(' ').map(w => w.replace(/(?<=\p{L}{3})(?:es|s)$/u, '')).join(' ');
const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '-');

// ───────── the files
const cache = new Map();
async function load(id) {
  if (cache.has(id)) return cache.get(id);
  const doc = truthOf(fs.readFileSync(path.join(DIR, 'text', `${id}.txt`), 'utf8')); const analysis = intel.analyze(await intel.extractBlocks(fs.readFileSync(path.join(DIR, 'pdf', `${id}.pdf`)), 'pdf'), { fileName: `${doc.title}.pdf`, fileType: 'pdf' });
  const cite = t => t.replace(/\s?\[\d+\]|\s\([A-Z][\p{L}&,. ]*,? \d{4}\)/gu, ''); for (const u of doc.units) if (!/^\[\d/.test(u.text)) u.text = cite(u.text); // a lesson leaves the citations out
  const own = { id, doc, facts: doc.units.filter(u => u.fact), analysis: { ...analysis, status: 'ready' }, text: { ...analysis, status: 'ready', text: intel.sectionText(analysis) } }; cache.set(id, own); return own;
}

// ───────── a lesson
const flat = t => (Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('') : t || '');
const linesOf = page => page.blocks.flatMap(b => (b.items ? b.items.map(i => (i.word ? `${i.word}: ${i.meaning}` : flat(i))) : b.kind === 'why' ? [`${b.what} because ${b.because}`] : [flat(b.text)]));
const saysOf = page => (page.kind === 'idea' ? [page.title, ...page.blocks.map(b => b.caption || ''), ...linesOf(page)].join(' ') : page.kind === 'gap' ? [page.before, page.after, ...page.options].join(' ') : page.kind === 'sort' ? [...page.bins, ...page.items.map(i => i.text)].join(' ') : page.kind === 'order' ? page.steps.join(' ') : page.kind === 'truth' ? page.text : page.kind === 'pairs' ? page.pairs.map(p => `${p.word} ${p.meaning}`).join(' ') : '');
const opened = page => new Set((page.blocks || []).flatMap(b => [b.text, ...(b.items || [])]).filter(Array.isArray).flat().filter(x => x && x.w != null).map(x => stem(x.t)));
const explains = (page, word) => page.kind === 'idea' && page.blocks.some(b => (b.items || []).some(i => i.word && stem(i.word) === word) || (Array.isArray(b.text) && b.text.some(x => x && x.k && stem(x.k) === word)));
const holds = (text, word) => ` ${stem(text)} `.includes(` ${word} `);
const factsOn = (page, facts) => { const said = saysOf(page); return facts.filter(f => covers(said, f)); };
const EMPTY = /\b(introduction|overview|background|basics|general provisions|basic principles|definition|conclusion)\b/i;
function poorGoal(goal, corpus) {
  if (/\p{Lu}{4,}(?:\s+\p{Lu}{2,})+/u.test(goal) || EMPTY.test(goal) || TPL.isGeneric(goal.replace(/^Explain /, '')) || /^Explain (?:why|how|what) .*\?/.test(goal)) return true;
  const m = /^Say what (.+) (is|are|means?)$/.exec(goal); return Boolean(m && m[2] === 'are' && !/ and /.test(m[1]) && new RegExp(`\\b${m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is\\b`, 'i').test(corpus));
}
function lessonOf({ id, doc, facts, text }) {
  const topic = { id: 't', title: doc.title, fileId: 'f', whole: true }; const started = process.hrtime.bigint(); const lesson = lessons.lessonFor({ topic, sections: text.text, file: text }); const ms = Number(process.hrtime.bigint() - started) / 1e6;
  const pages = lesson.parts.flatMap(p => p.pages); const ideas = pages.filter(p => p.kind === 'idea'); const corpus = text.text.flatMap(s => s.lines.map(l => l.text)).join(' ');
  const lines = ideas.flatMap(p => p.blocks.flatMap(b => linesOf({ blocks: [b] }).map(line => {
    const plain = placeOf(line, doc); const more = plain.ok || !b.caption ? [] : [`${b.caption} ${line}`, `${b.caption} ${linesOf({ blocks: [b] }).join(' ')}`].map(t => placeOf(t, doc)); return { line, at: more.find(m => m.ok) || plain, title: p.title }; // a line under its caption, or a row of a table
  }))); const bad = lines.filter(l => l.at.unit.junk || !l.at.ok);
  const on = new Map(); ideas.forEach(p => factsOn(p, facts).forEach(f => on.set(f, p))); const taught = facts.filter(f => on.has(f));
  const known = new Set(lesson.words.map(w => stem(w.word))); const keys = WORDS[id] || []; const meant = keys.filter(k => known.has(stem(k)));
  const early = keys.filter(k => { const w = stem(k); const at = pages.findIndex(p => explains(p, w)); if (at < 0) return false; return pages.slice(0, at).some(p => p.kind !== 'start' && holds(saysOf(p), w) && !opened(p).has(w) && !(p.kind === 'idea' && holds(p.title, w))); });
  const goals = lesson.parts.flatMap(p => p.pages[0].goals); const poor = goals.filter(g => poorGoal(g, corpus));
  const questions = maker.questionsFor({ subjectId: 's', topic, file: text }); const asked = taught.filter(f => questions.some(q => (q.source || []).some(s => covers(s.quote, f))));
  const games = pages.filter(p => ['pairs', 'order', 'sort', 'gap', 'truth'].includes(p.kind));
  return { id, set: doc.set, ms, lesson, facts: facts.length, taught: taught.length, untaught: facts.filter(f => !on.has(f)).map(f => f.text), lines: lines.length, bad, keys: keys.length, meant: meant.length, unmeant: keys.filter(k => !meant.includes(k)), early, goals: goals.length, poor, asked: asked.length, unasked: taught.filter(f => !asked.includes(f)).map(f => f.text), parts: lesson.parts.length, pages: ideas.length, games: games.length };
}

// ───────── practice: the app's own handlers over a database in memory
const T0 = Date.parse('2026-11-02T02:00:00.000Z'); const DAY = 86400000; const SPEED = 180 / 60; // words a second
const secondsFor = text => (norm(text).split(' ').length / SPEED) + 2; const TAKES = { choice: 14, truefalse: 9, matching: 35, explain: 70, game: 20, card: 5, told: 6 };
function appWith(files) {
  const { DatabaseSync } = require('node:sqlite'); const { WORKSPACE_MIGRATIONS } = src('workspace'); const { createLearningStore } = src('learning-store'); const { registerLearningIpc } = src('learning-ipc');
  const db = new DatabaseSync(':memory:'); for (const m of WORKSPACE_MIGRATIONS) m.up(db); const T = new Date(T0).toISOString(); const stamps = { created_at: T, updated_at: T };
  const put = (table, v) => { const c = Object.keys(v); db.prepare(`INSERT INTO ${table} (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`).run(...Object.values(v)); };
  put('subjects', { id: 's1', user_id: 'u', profile: 'study', name: 'Subject', ...stamps });
  files.forEach((f, n) => { put('subject_files', { id: f.id, user_id: 'u', subject_id: 's1', name: `${f.doc.title}.pdf`, stored_name: f.id, type: 'pdf', size: 1, created_at: T }); put('subject_topics', { id: `t-${f.id}`, user_id: 'u', subject_id: 's1', kind: 'topic', title: f.doc.title, file_id: f.id, position: n, ...stamps }); });
  const store = createLearningStore(db); const handlers = new Map(); const clock = { now: T0 }; const byId = new Map(files.map(f => [f.id, f])); const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perflw-bench-'));
  const rows = db.prepare('SELECT id, title, kind, file_id AS fileId FROM subject_topics ORDER BY position').all();
  registerLearningIpc({ handle: (c, f) => handlers.set(c, f), requireUser: () => ({ id: 'u' }), workspace: { learningStore: () => store, getSubject: () => ({ name: 'Subject' }), listTopics: () => ({ rows }) }, dataDir, now: () => clock.now, analysisOf: (u, id) => byId.get(id).analysis, textOf: (u, id) => byId.get(id).text });
  return { call: (c, a) => handlers.get(c)(a), store, clock, close: () => { db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}
const quotesOf = new Map(); // question source → the facts it is about
const factsIn = (quote, files) => { const key = `${files.map(f => f.id)}|${quote}`; if (!quotesOf.has(key)) quotesOf.set(key, files.flatMap(f => f.facts.filter(x => covers(quote, x)).map(x => `${f.id}:${x.text}`))); return quotesOf.get(key); };

function follow(files, seed, { days = 14, minutes = 10 } = {}) {
  const app = appWith(files); const student = createStudent(seed); const spent = []; const asked = new Map(); const missed = new Map(); const back = []; const kinds = {}; const rounds = []; const stops = [];
  try {
    for (let day = 0; day < days; day += 1) {
      let left = minutes * 60; const begin = left; let finals = 0; app.clock.now = T0 + day * DAY; const now = () => day + (begin - left) / 86400; const use = s => { left -= s; app.clock.now += Math.round(s * 1000); };
      for (let n = 0; n < 12 && left > 45; n += 1) {
        const next = app.call('learning:pulse', { subjectIds: ['s1'] }).subjects[0].next; let kind = next.kind; if (kind === 'final') { kind = 'mix'; finals += 1; } kinds[kind] = (kinds[kind] || 0) + 1; stops.push(`${day + 1}:${next.kind}`);
        if (kind === 'learn') {
          const open = app.call('lesson:open', { subjectId: 's1', topicId: next.topicId }); const file = files.find(f => `t-${f.id}` === next.topicId); const id = x => `${file.id}:${x.text}`;
          for (const page of open.part.pages) {
            if (page.kind === 'idea') { use(secondsFor(saysOf(page))); factsOn(page, file.facts).forEach(f => student.read(id(f), now())); }
            else if (['gap', 'truth', 'sort', 'pairs', 'order'].includes(page.kind)) { use(TAKES.game); for (const f of factsOn({ ...page, ...(page.kind === 'gap' ? { kind: 'truth', text: `${page.before}${page.answer}${page.after}` } : page.kind === 'truth' ? { text: page.fixed || page.text } : {}) }, file.facts)) if (!student.recall(id(f), now(), { options: 3 })) student.read(id(f), now(), { corrected: true }); }
            else if (page.kind === 'back') { use(30); for (const f of factsOn({ kind: 'truth', text: page.points.join(' ') }, file.facts)) if (!student.recall(id(f), now())) student.read(id(f), now()); }
            else if (page.kind === 'cards') use(TAKES.card * page.cards.length);
          }
          app.call('lesson:done', { subjectId: 's1', topicId: next.topicId, part: open.part.key }); continue;
        }
        let round; try { round = app.call('round:start', { subjectId: 's1', kind, ...(next.topicId ? { topicId: next.topicId } : {}), ...(next.part && kind === 'topic' ? { part: next.part } : {}) }); } catch (error) { stops.push(error.message); break; }
        const items = app.store.getAssessment('u', { assessmentId: round.assessment.id }).items; const verdicts = {}; const again = []; rounds.push({ day, kind, n: items.length });
        for (const item of items) {
          const q = item.snapshot; const p = q.payload; const about = [...new Set((q.source || []).flatMap(s => factsIn(s.quote, files)))]; use(TAKES[q.type] || 14); const options = q.type === 'choice' ? p.options.length : q.type === 'truefalse' ? 2 : q.type === 'matching' ? 4 : 0;
          const got = about.map(f => { if (missed.has(f)) { back.push(day - missed.get(f)); missed.delete(f); } asked.set(f, (asked.get(f) || 0) + 1); return student.recall(f, now(), { options }); }); const right = about.length ? got.every(Boolean) : student.chance() < 0.6;
          const response = q.type === 'choice' ? { choice: [right ? p.correct[0] : p.options.find(o => !p.correct.includes(o.id)).id] } : q.type === 'truefalse' ? { value: right ? p.correct : !p.correct } : q.type === 'matching' ? { pairs: right ? p.pairs : p.pairs.map((x, i) => [x[0], p.pairs[(i + 1) % p.pairs.length][1]]) } : { text: 'In my own words.' };
          app.call('assessment:saveAnswer', { itemId: item.id, response }); if (q.type === 'explain') verdicts[item.id] = Object.fromEntries((p.rubric || []).map(c => [c.id, right ? 'met' : 'missing']));
          if (!right) { use(TAKES.told); about.forEach((f, i) => { if (!got[i]) { student.read(f, now(), { corrected: true }); missed.set(f, day); } }); if (q.type !== 'explain') again.push({ about, options, type: q.type }); }
        }
        for (const a of again) { use(TAKES[a.type]); a.about.forEach(f => student.recall(f, now(), { options: a.options })); } // the missed ones come once more at the end of a round
        app.call('round:finish', { assessmentId: round.assessment.id, verdicts });
      }
      spent.push(begin - left);
    }
    const due = app.store.dueReviews('u', { subjectId: 's1', today: new Date(T0 + days * DAY).toISOString().slice(0, 10) }).length; const all = files.flatMap(f => f.facts.map(x => `${f.id}:${x.text}`));
    return { student, all, spent, asked, back, waiting: missed.size, kinds, due, stops, rounds };
  } finally { app.close(); }
}
/* The same student with the same minutes, who reads the files from the first line to the last, again and again. */
function reread(files, seed, spent) {
  const student = createStudent(seed); const lines = files.flatMap(f => f.doc.units.filter(u => !u.junk).map(u => ({ id: u.fact ? `${f.id}:${u.text}` : '', takes: norm(u.text).split(' ').length / SPEED }))); let i = 0;
  spent.forEach((seconds, day) => { let left = seconds; while (left > 0) { const l = lines[i % lines.length]; i += 1; left -= l.takes; if (l.id) student.read(l.id, day + (seconds - left) / 86400); } });
  return { student, times: i / lines.length };
}
/* As good as it gets under these rules: every fact is read once, then always the one is asked that is nearest to being forgotten. */
function best(files, seed, spent) {
  const student = createStudent(seed); const todo = files.flatMap(f => f.facts.map(x => ({ id: `${f.id}:${x.text}`, takes: norm(x.text).split(' ').length / SPEED }))); const read = [];
  spent.forEach((seconds, day) => { let left = seconds; const share = Math.ceil(todo.length / Math.max(1, 5 - day)); let n = 0;
    while (left > 0) { const now = day + (seconds - left) / 86400; if (todo.length && n < share) { const f = todo.shift(); left -= f.takes; n += 1; student.read(f.id, now); read.push(f.id); continue; } const id = read.reduce((a, b) => (student.knows(b, now) < student.knows(a, now) ? b : a)); left -= TAKES.choice; if (!student.recall(id, now, { options: 4 })) { left -= TAKES.told; student.read(id, now, { corrected: true }); } } });
  return { student };
}
const SUBJECTS = [['A', 'tuned and held', ['digestion', 'monetary', 'memory', 'tectonics', 'networks', 'worldwar', 'research']], ['B', 'tuned and held', ['labor', 'contracts', 'marketing', 'microbes', 'renaissance', 'panitikan', 'business']], ['C', 'fresh', ['accounting', 'constitution', 'celldivision', 'ecosystems', 'acids', 'motion', 'vitalsigns']]];
async function practice(names, students) {
  const files = []; for (const n of names) files.push(await load(n)); const mean = rows => rows.reduce((a, b) => a + b, 0) / Math.max(1, rows.length); const runs = [];
  for (let k = 0; k < students; k += 1) {
    const a = follow(files, 100 + k); const b = reread(files, 100 + k, a.spent); const c = best(files, 100 + k, a.spent); const share = (s, day) => mean(a.all.map(f => s.knows(f, day))); const days = a.spent.length;
    runs.push({ minutes: a.spent.reduce((x, y) => x + y, 0) / 60, next: share(a.student, days), week: share(a.student, days + 6), month: share(a.student, days + 29), rereadWeek: share(b.student, days + 6), rereadMonth: share(b.student, days + 29), bestWeek: share(c.student, days + 6), bestMonth: share(c.student, days + 29), asked: mean(a.all.map(f => (a.asked.has(f) ? 1 : 0))), twice: mean(a.all.map(f => ((a.asked.get(f) || 0) >= 2 ? 1 : 0))), back: mean(a.back), waiting: a.waiting, due: a.due, times: b.times, never: a.all.filter(f => !a.asked.has(f)), kinds: a.kinds, stops: a.stops, rounds: a.rounds });
  }
  const m = key => mean(runs.map(r => r[key])); return { names, facts: files.reduce((n, f) => n + f.facts.length, 0), runs, ...Object.fromEntries(['minutes', 'next', 'week', 'month', 'rereadWeek', 'rereadMonth', 'bestWeek', 'bestMonth', 'asked', 'twice', 'back', 'waiting', 'due', 'times'].map(k => [k, m(k)])) };
}

// ───────── printing
const table = (heads, rows) => { const wide = heads.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)) + 2); for (const r of [heads, ...rows]) console.log(r.map((c, i) => (i ? String(c).padStart(wide[i]) : String(c).padEnd(wide[i]))).join('')); };
async function main() {
  const names = fs.readdirSync(path.join(DIR, 'text')).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4)).filter(n => !wanted.length || wanted.includes(n)); const out = { lessons: [], practice: [] };
  if (!flag('practice')) for (const n of names) { const r = lessonOf(await load(n)); if (!opt('set') || r.set === opt('set')) out.lessons.push(r); }
  if (!flag('no-practice') && !wanted.length) for (const [name, set, group] of SUBJECTS) if (!opt('set') || set.includes(opt('set'))) out.practice.push({ name, set, ...(await practice(group, Number(opt('students', 6)))) });
  if (flag('json')) { console.log(JSON.stringify({ lessons: out.lessons.map(({ lesson: _l, ...r }) => ({ ...r, bad: r.bad.map(b => b.line) })), practice: out.practice.map(({ runs: _r, ...p }) => p) }, null, 1)); return; }
  if (out.lessons.length) {
    const cells = (name, r) => [name, r.facts, pct(r.taught, r.facts), pct(r.bad.length, r.lines), pct(r.meant, r.keys), r.early.length, `${r.poor.length}/${r.goals}`, pct(r.asked, r.taught), `${r.parts}/${r.pages}/${r.games}`]; const rows = [];
    for (const set of ['tuned', 'held', 'fresh']) { const own = out.lessons.filter(r => r.set === set); if (!own.length) continue; own.forEach(r => rows.push(cells(r.id, r))); const all = own.reduce((a, r) => { for (const k of ['facts', 'taught', 'lines', 'meant', 'keys', 'goals', 'asked', 'parts', 'pages', 'games']) a[k] = (a[k] || 0) + r[k]; for (const k of ['bad', 'early', 'poor']) a[k] = [...(a[k] || []), ...r[k]]; return a; }, {}); rows.push(cells(`ALL ${set}`, all)); }
    table(['Lesson', 'facts', 'taught', 'no lesson', 'words', 'too early', 'poor goals', 'asked', 'parts/pages/games'], rows);
  }
  for (const r of out.lessons) {
    if (flag('why')) { console.log(`\n== ${r.id}`); for (const [name, list] of [['not taught', r.untaught], ['no lesson', r.bad.map(b => `${b.at.unit.junk ? '(aside) ' : ''}${b.line}`)], ['no meaning', r.unmeant], ['too early', r.early], ['goal', r.poor], ['not asked', r.unasked]]) for (const t of list) console.log(`  ${name}: ${t}`); }
    if (flag('list')) { console.log(`\n== ${r.id}`); for (const p of r.lesson.parts) { console.log(`# ${p.title}`); for (const g of p.pages) console.log(g.kind === 'idea' ? `  ${g.title}${g.more ? ' (more)' : ''}\n${g.blocks.map(b => `     ${b.kind}${b.caption ? ` "${b.caption}"` : ''}: ${linesOf({ blocks: [b] }).join(' | ')}`).join('\n')}` : `  [${g.kind}] ${JSON.stringify({ ...g, kind: undefined, beats: undefined, pics: undefined }).slice(0, 460)}`); } }
  }
  if (out.practice.length) {
    console.log(''); table(['Two weeks, ten minutes a day', 'facts', 'minutes', 'asked', 'twice', 'missed: back in', 'still waiting', 'after a week', 'rereading', 'best', 'after a month', 'rereading', 'best'],
      out.practice.map(p => [`Subject ${p.name}, ${p.names.length} files (${p.set})`, p.facts, Math.round(p.minutes), pct(p.asked, 1), pct(p.twice, 1), `${p.back.toFixed(1)} days`, p.waiting.toFixed(1), pct(p.week, 1), pct(p.rereadWeek, 1), pct(p.bestWeek, 1), pct(p.month, 1), pct(p.rereadMonth, 1), pct(p.bestMonth, 1)]));
    if (flag('why')) for (const p of out.practice) { console.log(`\n== ${p.name}: ${p.names.join(', ')}\n  read ${p.times.toFixed(1)} times over; ${JSON.stringify(p.runs[0].kinds)}; reviews waiting at the end ${p.due.toFixed(0)}\n  ${p.runs[0].stops.join(' ')}`); const never = new Map(); for (const r of p.runs) for (const f of r.never) never.set(f, (never.get(f) || 0) + 1); for (const [f, n] of never) if (n === p.runs.length) console.log(`  never asked: ${f}`); }
  }
}
if (require.main === module) main().catch(error => { console.error(`FAIL: ${error.stack}`); process.exit(1); });
module.exports = { load, lessonOf, practice, follow, reread, best };
