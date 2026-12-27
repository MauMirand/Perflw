'use strict';
/* A made-up student who forgets, for the learning benchmark (ADR-030). Not a real person: a set of rules for one memory, fitted to a
   published experiment, so that two ways of learning can be compared under the same rules.

   A fact is either taken in or not. One that was taken in is remembered after t days with the chance (1 + t / hold) ^ -SLOPE; `hold` grows
   when the fact is read again after a while, and more when it is recalled. The numbers are fitted to two experiments, and
   test/learning-student.test.js holds the fit against their figures:
   - Roediger and Karpicke (2006), "Test-enhanced learning", Psychological Science 17: one sitting, asked again after up to a week;
   - Larsen, Butler and Roediger (2009), "Repeated testing improves long-term retention relative to repeated study", Medical Education 43:
     three sittings two weeks apart, asked again after six months. Here the student keeps 7 to 8 points more than those people in both
     groups; the distance between the groups, which is what the benchmark compares, is right.

   A guess, because neither tells: a multiple-choice question trains less than recalling freely. */
const SLOPE = 0.225;
const FIRST = Object.freeze({ taken: 0.72, again: 0.25, laterDay: 0.5, corrected: 0.72, hold: 0.39, recalled: 2.5 });
const MASSED = 1.7; const SPACED = 0.8; const REREAD = 2; const CHOICE = 0.75; const MAX_HOLD = 2000;

/* A fixed row of chances, so a run can be repeated. */
function chances(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function createStudent(seed) {
  const chance = chances(seed); const facts = new Map();
  const of = id => { if (!facts.has(id)) facts.set(id, { has: false, hold: 0, at: null, recalls: 0 }); return facts.get(id); };
  const kept = (f, day) => (f.has ? Math.pow(1 + Math.max(0, day - f.at) / f.hold, -SLOPE) : 0);
  /* Reads a sentence. `corrected`: it stands under a question that was just answered wrong. */
  function read(id, day, { corrected = false } = {}) {
    const f = of(id); const new_ = f.at === null; const there = kept(f, day);
    if (!f.has) { if (chance() < (new_ ? FIRST.taken : corrected ? FIRST.corrected : day - f.at > 0.5 ? FIRST.laterDay : FIRST.again)) { f.has = true; f.hold = FIRST.hold; } } else f.hold = Math.min(MAX_HOLD, f.hold * (1 + REREAD * (1 - there)));
    f.at = day;
  }
  /* Tries to recall it; `options`: how many answers a question offers, 0 for recalling freely. → was the answer right */
  function recall(id, day, { options = 0 } = {}) {
    const f = of(id); const there = kept(f, day); const knows = chance() < there;
    if (!knows) return options > 1 && chance() < 1 / options;
    const grow = MASSED + SPACED * (1 - there); const share = options ? CHOICE : 1;
    f.hold = Math.min(MAX_HOLD, f.recalls ? f.hold * Math.pow(grow, share) : Math.max(f.hold * Math.pow(grow, share), FIRST.recalled * share)); f.recalls += 1; f.at = day; return true;
  }
  const knows = (id, day) => kept(of(id), day);
  return { read, recall, knows, chance };
}
module.exports = { createStudent, chances };
