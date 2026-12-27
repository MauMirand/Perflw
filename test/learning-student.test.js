'use strict';
/* The made-up student of the learning benchmark forgets like the people of a published experiment (learning-student.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStudent } = require('./learning-student');

/* Roediger and Karpicke (2006): S = read the text, T = recall it freely without seeing it again; share recalled after a delay in days. */
const FIVE_MINUTES = 5 / 1440;
const REPORTED = [['SS', FIVE_MINUTES, 0.81], ['SS', 2, 0.54], ['SS', 7, 0.42], ['ST', FIVE_MINUTES, 0.75], ['ST', 2, 0.68], ['ST', 7, 0.56], ['SSSS', FIVE_MINUTES, 0.83], ['SSSS', 7, 0.40], ['SSST', FIVE_MINUTES, 0.78], ['SSST', 7, 0.56], ['STTT', FIVE_MINUTES, 0.71], ['STTT', 7, 0.61]];

test('the made-up student remembers what the people of the experiment remembered, within eight points', () => {
  const s = createStudent(7); const N = 4000; let off = 0;
  for (const [plan, delay, reported] of REPORTED) {
    let sum = 0; for (let i = 0; i < N; i += 1) { const id = `${plan}${delay}${i}`; [...plan].forEach((step, n) => { const day = n * FIVE_MINUTES; if (step === 'S') s.read(id, day); else s.recall(id, day); }); sum += s.knows(id, (plan.length - 1) * FIVE_MINUTES + delay); }
    const got = sum / N; off += Math.abs(got - reported); assert.ok(Math.abs(got - reported) <= 0.08, `${plan} after ${delay.toFixed(2)} days: ${got.toFixed(2)}, reported ${reported}`);
  }
  assert.ok(off / REPORTED.length <= 0.05, `off by ${(off / REPORTED.length).toFixed(3)} on average`);
});

/* Larsen, Butler and Roediger (2009): taught on day 0, then three times either read again or asked with correction (days 0, 14, 28). */
test('after months, being asked beats reading again by as much as it did for real people', () => {
  const s = createStudent(5); const N = 6000; const kept = { read: 0, asked: 0 };
  for (const way of ['read', 'asked']) for (let i = 0; i < N; i += 1) {
    const id = `${way}${i}`; s.read(id, 0); for (const day of [FIVE_MINUTES, 14, 28]) if (way === 'read') s.read(id, day); else if (!s.recall(id, day)) s.read(id, day + FIVE_MINUTES, { corrected: true });
    kept[way] += s.knows(id, 180) / N;
  }
  assert.ok(Math.abs(kept.read - 0.26) <= 0.09 && Math.abs(kept.asked - 0.39) <= 0.09, JSON.stringify(kept)); assert.ok(Math.abs(kept.asked - kept.read - 0.13) <= 0.03, `${(kept.asked - kept.read).toFixed(2)}, reported 0.13`);
});

test('a question that offers answers can be guessed, and a wrong one is learned from its correction', () => {
  const s = createStudent(3); let right = 0; for (let i = 0; i < 4000; i += 1) right += s.recall(`g${i}`, 0, { options: 4 }) ? 1 : 0; assert.ok(Math.abs(right / 4000 - 0.25) < 0.03);
  s.read('g1', 0, { corrected: true }); let known = 0; for (let i = 0; i < 2000; i += 1) { s.read(`c${i}`, 0, { corrected: true }); known += s.knows(`c${i}`, 0); } assert.ok(known / 2000 > 0.6);
  const [a, b] = [createStudent(9), createStudent(9)]; for (let i = 0; i < 50; i += 1) { a.read(`x${i}`, 0); b.read(`x${i}`, 0); } assert.deepEqual([...Array(50)].map((_, i) => a.knows(`x${i}`, 3)), [...Array(50)].map((_, i) => b.knows(`x${i}`, 3)), 'the same seed, the same student');
});
