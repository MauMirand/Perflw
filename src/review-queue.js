'use strict';
/* Which questions of a subject are really due, and how much of what it knows was never asked (ADR-030). The boxes and days of each question
   are in the database (learning-insight.js, nextReview); this is what the path, the rounds and Benchmarks make of them.
   No Electron import, so it runs in the tests. */
const rounds = require('./learning-rounds');

const keyOf = q => rounds.factOf(q) || `#${q.id}`; // a question without a sentence behind it stands for itself

/* Several questions ask about one sentence, and each has its own day. A question the student had right waits while a later one about the same
   sentence went right too and is not due itself: the sentence is known until then. One that went wrong always comes back.
   `due`: Set of ids, `rows`: the questions of the subject, `seen`: Map(id → { at, right }). → the due ones that are needed */
function needed(due, rows, seen) {
  const last = new Map(); // sentence → the question about it that was answered last, when that went right
  for (const q of rows) { const s = seen.get(String(q.id)); const k = keyOf(q); if (s && (!last.has(k) || s.at >= last.get(k).at)) last.set(k, { id: String(q.id), at: s.at, right: s.right }); }
  return rows.filter(q => {
    const id = String(q.id); if (!due.has(id)) return false; const s = seen.get(id); const l = last.get(keyOf(q));
    return !s || !s.right || !l || l.id === id || !l.right;
  });
}

function createReviews({ store, today }) {
  const bank = (u, subjectId) => store().listFacts(u, { subjectId }).map(q => ({ ...q, playable: rounds.playable(q) }));
  function read(u, subjectId) {
    const due = store().dueReviews(u, { subjectId, today: today() }).map(r => String(r.questionId)); const seen = store().lastAnswers(u, { subjectId }); return { due: new Set(due), seen };
  }
  return {
    /* → { play, teach, all }: ids of the due questions a round can ask, of those it has the student explain, and all of them (the practice of Benchmarks asks every kind). */
    dueOf(u, subjectId, { due, seen } = read(u, subjectId)) {
      if (!due.size) return { play: [], teach: [], all: [] };
      const rows = needed(due, bank(u, subjectId), seen); const order = [...due]; const at = q => order.indexOf(String(q.id)); rows.sort((a, b) => at(a) - at(b)); const ids = list => list.map(q => q.id);
      return { play: ids(rows.filter(q => q.playable)), teach: ids(rows.filter(rounds.written)), all: ids(rows), topicOf: new Map(rows.map(q => [q.id, String(q.topicId)])) };
    },
    /* How many sentences of each topic have a question in the bank and were never asked about: Map(topicId → number). */
    unasked(u, subjectId, seen = store().lastAnswers(u, { subjectId })) {
      const rows = bank(u, subjectId).filter(q => q.playable); const met = new Set(rows.filter(q => seen.has(String(q.id))).map(q => `${q.topicId} ${keyOf(q)}`)); const out = new Map();
      for (const k of new Set(rows.map(q => `${q.topicId} ${keyOf(q)}`))) if (!met.has(k)) { const id = k.slice(0, k.indexOf(' ')); out.set(id, (out.get(id) || 0) + 1); }
      return out;
    },
  };
}
module.exports = { createReviews, needed };
