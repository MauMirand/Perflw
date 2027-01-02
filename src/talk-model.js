/* Practicing a talk (ADR-039): what a talk is, what the loudness of a recording says about it, and the one thing to work on next. Pure,
   so the page, the handlers and the tests share it.

   A recording is measured, not understood: time, pauses and loudness. Which points were said is for the student to tick while listening. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.PerflwTalkModel = factory();
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const STEP = 0.05; // seconds per level
  const PAUSE = 0.6; const LONG = 2; const CLICK = 0.12; const MINUTES = [1, 2, 3, 5, 10]; const MOST = { title: 60, points: 12, point: 140, text: 2000, takes: 30, seconds: 15 * 60 };
  const STARTERS = [
    { title: 'Explain a topic from class', minutes: 2, text: 'What the topic is, in one sentence\nWhy it matters\nAn example everybody knows\nWhat to remember' },
    { title: 'Report on something you read', minutes: 3, text: 'What it is and who wrote it\nThe main idea\nThe strongest proof for it\nWhat you think of it\nOne question for the class' },
    { title: 'Defend an opinion', minutes: 2, text: 'What you think\nYour best reason\nWhat others say against it\nWhy you still think so' },
    { title: 'Introduce yourself', minutes: 1, text: 'Your name and what you study\nOne thing you like to do\nWhy you are here' },
  ];
  const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high; const clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  const pointsOf = text => String(text).split(/\r?\n/).map(l => l.trim().slice(0, MOST.point)).filter(Boolean).slice(0, MOST.points);
  function cleanTake(t) {
    if (!t || typeof t !== 'object' || !Number.isFinite(Date.parse(t.at)) || !['seconds', 'spoken', 'longest'].every(k => typeof t[k] === 'number' && t[k] >= 0 && t[k] <= MOST.seconds + 5) || !whole(t.pauses, 0, 2000)) return null;
    return { at: new Date(t.at).toISOString(), seconds: t.seconds, spoken: t.spoken, longest: t.longest, pauses: t.pauses, said: whole(t.said, 0, MOST.points) ? t.said : 0, of: whole(t.of, 0, MOST.points) ? t.of : 0 };
  }
  function cleanTalk(item) {
    const a = item && typeof item === 'object' && !Array.isArray(item) ? item : {}; if (typeof a.id !== 'string' || !/^talk-[a-z0-9-]{4,40}$/.test(a.id) || typeof a.text !== 'string' || a.text.length > MOST.text) return null;
    return { id: a.id, title: (typeof a.title === 'string' ? a.title.trim().slice(0, MOST.title) : '') || 'My talk', text: a.text, minutes: MINUTES.includes(a.minutes) ? a.minutes : 2, takes: (Array.isArray(a.takes) ? a.takes : []).map(cleanTake).filter(Boolean).slice(-MOST.takes) };
  }

  const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]; const middle = list => at([...list].sort((a, b) => a - b), 0.5);
  /* levels: loudness in decibels (0 is the loudest a file can hold), one for every STEP seconds. What counts as voice depends on how loud
     this room and this microphone are, so nobody has to set anything. */
  function measure(levels) {
    const seconds = levels.length * STEP; const nothing = { heard: false, seconds, spoken: 0, pauses: [], start: 0, longest: 0, stretch: 0, loud: -90, fade: 0 }; if (!levels.length) return nothing;
    const sorted = [...levels].sort((a, b) => a - b); const floor = at(sorted, 0.03); /* somebody who hardly stops still breathes */ const top = at(sorted, 0.95); if (top < -56) return nothing;
    const line = Math.max(-62, Math.min(floor + 10, top - 12)); const runs = []; levels.forEach((v, i) => { const on = v > line; const last = runs[runs.length - 1]; if (last && last.on === on) last.to = i + 1; else runs.push({ on, from: i, to: i + 1 }); });
    const voice = runs.filter(r => r.on && (r.to - r.from) * STEP >= CLICK); if (!voice.length) return nothing; const pauses = []; let stretch = 0; let from = voice[0].from; let silent = 0;
    for (let i = 1; i < voice.length; i += 1) { const a = voice[i - 1].to * STEP; const b = voice[i].from * STEP; if (b - a < PAUSE - 1e-6) continue; pauses.push({ from: a, to: b }); silent += b - a; stretch = Math.max(stretch, a - from * STEP); from = voice[i].from; }
    const start = voice[0].from * STEP; const end = voice[voice.length - 1].to * STEP; stretch = Math.max(stretch, end - from * STEP); const loudIn = (a, b) => { const own = levels.filter((v, i) => v > line && i * STEP >= a && i * STEP < b); return own.length ? middle(own) : null; }; const third = (end - start) / 3; const first = loudIn(start, start + third); const last = loudIn(end - third, end);
    return { heard: true, seconds, spoken: end - start - silent, pauses, start, longest: pauses.reduce((n, p) => Math.max(n, p.to - p.from), 0), stretch, loud: loudIn(0, seconds), fade: first !== null && last !== null && end - start >= 20 ? first - last : 0 };
  }
  /* How a class takes it at this moment, from the loudness so far: it listens, nods, waits for the next word, leans in because it cannot
     hear, or looks at the clock. Only the last minute counts, so this costs the same at any length. */
  function moodOf(levels, talk) {
    const seconds = levels.length * STEP; if (seconds < 3) return 'listen'; const last = levels.slice(-Math.round(60 / STEP)); const sorted = [...last].sort((a, b) => a - b); const top = at(sorted, 0.95); if (top < -56) return 'lean';
    const line = Math.max(-62, Math.min(at(sorted, 0.03) + 10, top - 12)); let silent = 0; for (let i = last.length - 1; i >= 0 && last[i] <= line; i -= 1) silent += STEP; if (silent >= LONG) return 'wait'; if (seconds > talk.minutes * 60 * 1.2) return 'time';
    const now = last.slice(-Math.round(6 / STEP)); const voice = now.filter(v => v > line); if (voice.length && middle(voice) < -42) return 'lean'; return seconds >= 5 && voice.length > now.length * 0.5 ? 'nod' : 'listen';
  }
  const longOnes = m => m.pauses.filter(p => p.to - p.from >= LONG);
  /* One thing at a time, the most important first. { good, head, text } */
  function advice(m, talk) {
    const goal = talk.minutes * 60; const long = longOnes(m); const say = (head, text, good = false) => ({ good, head, text });
    if (!m.heard) return say('I heard no voice', 'Check in Windows which microphone is used, and come closer to it.'); if (m.seconds < goal * 0.5) return say('Say more', `You stopped after ${clock(m.seconds)} of ${clock(goal)}. Give one of your points an example.`);
    if (m.seconds > goal * 1.2) return say('Too long', `You took ${clock(m.seconds)}, and you have ${clock(goal)}. Which point can go?`); if (long.length >= 2) return say('Find your next point faster', `${long.length} times you were silent for 2 seconds or more. Practice the step from one point to the next.`);
    if (m.stretch > 40) return say('Take a breath', `You talked for ${Math.round(m.stretch)} seconds without a pause. Stop for a moment after each point.`); if (m.start > 4) return say('Start at once', `You began after ${Math.round(m.start)} seconds. Learn your first sentence by heart.`);
    if (m.fade >= 5) return say('Stay loud until the end', 'Your voice got quieter toward the end. The last sentence is the one people remember.'); if (m.loud < -42) return say('Speak up', 'The recording is very quiet. Speak to somebody in the last row, or come closer to the microphone.'); return say('Good pace', `The time fits${long.length ? ', and only one pause was long' : ', and your pauses are short'}. Now try it without looking at your points.`, true);
  }
  /* The loudness in so many bars, 0 to 1, for the picture. */
  function barsOf(levels, n = 150) { if (!levels.length) return []; const top = Math.max(-40, ...levels); const many = Math.min(n, levels.length); return Array.from({ length: many }, (_, i) => { const part = levels.slice(Math.floor(i * levels.length / many), Math.max(Math.floor((i + 1) * levels.length / many), Math.floor(i * levels.length / many) + 1)); return Math.max(0, Math.min(1, (Math.max(...part) - top + 42) / 42)); }); }
  return Object.freeze({ STEP, PAUSE, LONG, MINUTES, MOST, STARTERS, clock, pointsOf, cleanTake, cleanTalk, measure, moodOf, longOnes, advice, barsOf });
});
