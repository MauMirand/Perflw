'use strict';
/* The frame every kind of question is put in (ADR-021). Main process only, pure. */
const { mixed } = require('./question-lexicon');

const GAP = '_____';
/* The options in an order that the seed decides, so the same file always gives the same question. */
function choice(answer, others, seed) {
  const texts = mixed([answer, ...others], seed);
  return { options: texts.map((text, i) => ({ id: 'abcdef'[i], text })), correct: ['abcdef'[texts.indexOf(answer)]], multiple: false };
}
const ask = (dimension, difficulty, prompt, payload, explanation = '') => (payload ? { type: 'choice', dimension, difficulty, prompt, explanation, payload } : null);

module.exports = { GAP, choice, ask };
