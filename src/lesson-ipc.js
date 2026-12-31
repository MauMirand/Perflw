'use strict';
/* IPC handlers of the lessons (ADR-018): a file as short pages to learn from, before the round asks about it.

   lesson-maker.js makes the pages each time from the file's text. What is kept is only what the maker cannot know: which parts were
   read, the page the student stopped at, the part a round has not asked about yet, and the plain words a model wrote. One JSON file
   per subject, learning-files/<account>/lessons/<subjectId>.json, removed with the subject. Reading is not an answer, so nothing here
   touches the levels, the reviews or the days in a row.

   Registered by learning-ipc.js, which passes its own helpers. No Electron import, so it runs in the tests. */
const path = require('node:path');
const maker = require('./lesson-maker');
const { linesOf } = require('./lesson-scenes');
const templates = require('./question-templates');
const { uncited } = require('./question-lines');
const { writeFileAtomic, readJsonFile } = require('./safe-file');
const { remember } = require('./remember');

const fail = message => { throw new Error(message); };
const SAVE_AFTER = 800; // ms: turning pages does not write each time
const norm = text => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function registerLessons({ on, workspace, textOf, coach, dataDir, now }) {
  const topicRow = (u, subjectId, topicId) => workspace.listTopics(u, subjectId).rows.find(r => r.kind === 'topic' && String(r.id) === String(topicId)) || fail('Topic not found.');

  // ───────── what is kept
  const kept = new Map(); const timers = new Map(); const blank = () => ({ parts: 0, done: {}, at: {}, ask: '', plain: {} });
  const fileOf = (u, subjectId) => { if (!/^[\w-]{1,80}$/.test(String(subjectId)) || !/^[\w-]{1,80}$/.test(String(u))) fail('Subject not found.'); return path.join(dataDir, 'learning-files', String(u), 'lessons', `${subjectId}.json`); };
  function book(u, subjectId) {
    const file = fileOf(u, subjectId); if (kept.has(file)) return kept.get(file);
    const read = readJsonFile(file, null); const own = read && read.topics && typeof read.topics === 'object' ? read : { version: 1, topics: {} };
    for (const id of Object.keys(own.topics)) own.topics[id] = { ...blank(), ...own.topics[id] };
    kept.set(file, own); return own;
  }
  const record = (u, subjectId, topicId) => { const { topics } = book(u, subjectId); const id = String(topicId); if (!topics[id]) topics[id] = blank(); return topics[id]; };
  function save(u, subjectId, soon = false) {
    const file = fileOf(u, subjectId); clearTimeout(timers.get(file)); timers.delete(file);
    const write = () => {
      timers.delete(file); try { workspace.listTopics(u, subjectId); } catch { kept.delete(file); return; } // the subject was deleted in the meantime
      writeFileAtomic(file, JSON.stringify(kept.get(file)));
    };
    if (!soon) { write(); return; }
    const timer = setTimeout(() => { try { write(); } catch { /* the next page or the end of the part writes it */ } }, SAVE_AFTER); if (timer.unref) timer.unref(); timers.set(file, timer);
  }

  // ───────── the lesson of a topic
  const none = new Set(); // topics whose file has no text to learn from (a scan): not offered again while the app runs
  const lessonFor = remember(maker.lessonFor, 4);
  function read(u, subjectId, topicId) {
    const row = topicRow(u, subjectId, topicId); if (!row.fileId || !textOf) return { row, status: 'none' };
    const file = textOf(u, row.fileId); if (!file || file.status !== 'ready') return { row, status: file ? file.status : 'failed' };
    const own = new Set(templates.sectionsOf(templates.topicOf(row, workspace.listTopics(u, subjectId).rows), { sections: file.text }).map(s => s.number)); // a topic that is one part of its file learns that part
    const lesson = lessonFor({ topic: { title: row.title, fileId: row.fileId }, sections: file.text.filter(s => own.has(s.number)), file });
    if (lesson.parts.length) none.delete(String(row.id)); else none.add(String(row.id));
    return { row, status: 'ready', lesson, sources: file.sources };
  }
  /* A part that is still in the file: what was read in an older version of it no longer counts. */
  const doneOf = (rec, lesson) => lesson.parts.filter(p => rec.done[p.key]);

  on('lesson:open', ['subjectId', 'topicId', 'part'], (u, a) => {
    const { row, status, lesson } = read(u, a.subjectId, a.topicId);
    if (status === 'pending') return { waiting: true, topicId: row.id };
    if (status === 'failed') fail('This file could not be read. Open it to try again, or add another one.');
    if (status === 'none') fail('Add a file to this topic first. Its pages are made from it.');
    if (!lesson.parts.length) return { empty: true, topicId: row.id };
    const rec = record(u, a.subjectId, row.id); if (rec.parts !== lesson.parts.length) { rec.parts = lesson.parts.length; save(u, a.subjectId, true); }
    const part = lesson.parts.find(p => p.key === a.part) || lesson.parts.find(p => !rec.done[p.key]) || lesson.parts[0];
    const at = rec.done[part.key] ? 0 : Math.min(Math.max(0, rec.at[part.key] || 0), part.pages.length - 2); const ideas = new Set(part.pages.map(p => p.key).filter(Boolean));
    return {
      topicId: row.id, title: row.title, fileId: row.fileId, words: lesson.words, at, part: { key: part.key, title: part.title, n: lesson.parts.indexOf(part) + 1, pages: part.pages },
      parts: lesson.parts.map(p => ({ key: p.key, title: p.title, ideas: p.ideas, done: Boolean(rec.done[p.key]) })), plain: Object.fromEntries(Object.entries(rec.plain).filter(([k]) => ideas.has(k))),
    };
  });
  on('lesson:seen', ['subjectId', 'topicId', 'part', 'at'], (u, a) => {
    topicRow(u, a.subjectId, a.topicId); const rec = record(u, a.subjectId, a.topicId); if (typeof a.part !== 'string' || !Number.isInteger(a.at) || a.at < 0 || a.at > 400) fail('That page is not in this lesson.');
    rec.at[a.part.slice(0, 40)] = a.at; save(u, a.subjectId, true); return true;
  });
  on('lesson:done', ['subjectId', 'topicId', 'part'], (u, a) => {
    const { row, status, lesson } = read(u, a.subjectId, a.topicId); const part = status === 'ready' && lesson.parts.find(p => p.key === a.part); if (!part) fail('This part is no longer in the file.');
    const rec = record(u, a.subjectId, row.id); const first = !rec.done[part.key]; rec.parts = lesson.parts.length; rec.done[part.key] = new Date(now()).toISOString(); delete rec.at[part.key]; if (first) rec.ask = part.key;
    save(u, a.subjectId); const next = lesson.parts.find(p => !rec.done[p.key]);
    return { first, done: doneOf(rec, lesson).length, of: lesson.parts.length, next: next ? { key: next.key, title: next.title } : null };
  });

  /* The Subject Assistant says one idea in plain words, from the student's own file (learning-coach.js checks it). Written once, then kept. */
  const writing = new Map();
  on('lesson:plain', ['subjectId', 'topicId', 'idea'], async (u, a) => {
    if (!coach || !coach.plainWords) fail('AI is not available in this build.');
    const { row, status, lesson } = read(u, a.subjectId, a.topicId); if (status !== 'ready') fail('This file is not ready.');
    const rec = record(u, a.subjectId, row.id); if (rec.plain[a.idea]) return rec.plain[a.idea];
    const idea = lesson.parts.flatMap(p => p.pages).find(p => p.kind === 'idea' && p.key === a.idea); if (!idea) fail('This page is no longer in the file.');
    const key = `${u}:${row.id}:${a.idea}`; if (writing.has(key)) return writing.get(key);
    const work = (async () => {
      const out = await coach.plainWords(u, { topicTitle: lesson.title, title: idea.title, text: maker.plainText(idea), talk: linesOf(idea) }); if (!out) return { none: true };
      const own = { plain: out.plain, ...(out.direct ? { direct: out.direct } : {}), by: (out.provenance && out.provenance.model) || '' }; rec.plain[a.idea] = own; save(u, a.subjectId, true); return own;
    })();
    writing.set(key, work); try { return await work; } finally { writing.delete(key); }
  });

  // ───────── for the rounds and the path (learning-round-ipc.js)
  return {
    /* The lesson is worked out before anybody asks for it. */
    ahead(u, subjectId, topicId) { read(u, subjectId, topicId); },
    /* What the path needs to know of a topic: { parts, done, ask, begun }, or null when it has nothing to learn from. */
    stateOf(u, subjectId, row) {
      if (!textOf || !row.fileId || none.has(String(row.id))) return null; let rec; try { rec = book(u, subjectId).topics[String(row.id)]; } catch { return null; }
      if (!rec) return { parts: 0, done: 0, ask: '', begun: false }; const done = Object.keys(rec.done).length;
      return { parts: rec.parts, done: Math.min(done, rec.parts || done), ask: rec.ask, begun: Object.values(rec.at).some(n => n > 0) };
    },
    /* A test for questions: is the sentence it asks about on the pages of this part? null when the part is gone. */
    asksAbout(u, subjectId, topicId, key) {
      let out; try { out = read(u, subjectId, topicId); } catch { return null; } const part = out.status === 'ready' && out.lesson.parts.find(p => p.key === key); if (!part) return null;
      const said = ` ${part.texts.map(norm).join(' ')} `; return q => { const s = (q.source || [])[0]; const quote = norm(uncited((s && s.quote) || '')).slice(0, 80).trim(); return quote.length >= 8 && said.includes(quote); };
    },
    /* A round asked about the topic: the next part can be read. */
    asked(u, subjectId, topicId) { let rec; try { rec = book(u, subjectId).topics[String(topicId)]; } catch { return; } if (rec && rec.ask) { rec.ask = ''; save(u, subjectId, true); } },
  };
}

module.exports = { registerLessons };
