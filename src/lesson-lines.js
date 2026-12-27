'use strict';
/* The lines of a section as a lesson reads them (ADR-030): without what belongs to the paper and not to the subject (footnotes, sources,
   captions of figures, review questions and tasks), without citations inside a sentence, and with the line that opens a list as its caption.
   Main process only. Pure. */
const { uncited } = require('./question-lines');
const { sentencesOf } = require('./sentence-ends');
const squash = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();

/* What follows such a line as a list is a task, not a lesson. */
const TASK = /^(check your (understanding|knowledge|progress|answers?)|(review|discussion|guide|guiding|study|practice|self-check|comprehension|sample|test) questions?|questions? (for|to) (review|discussion|think about|answer)|think about it|test yourself|exercises?|activity|activities|assignment|homework|seatwork|quiz)( \d+)?\s*[:.]?$/i;
const PAPER = /^\[\d+\]|^(figure|fig\.|table|photo|image|chart|diagram|map)\s?\d+(\.\d+)?\b(?!.*\b(shows?|is|are)\b)|^(sources?|references?|adapted from|retrieved from|image credits?|credits?)\s*:|^next (meeting|week|time|session|class)\b|^((long |short )?quiz|exam|deadline|submission)\s(is\s)?(next|this|on|tomorrow|due)\b|^(please |remember to |don't forget to |do not forget to )(read|bring|submit|review|pass|study|answer)\b/i;
const SOURCE = /^\p{Lu}[\p{L}’'. -]{1,60}?(?:,\s(?:\p{Lu}\.[\s-]?)+(?:[,&\s]+\p{Lu}[\p{L}’'-]+,\s(?:\p{Lu}\.[\s-]?)+)*|\.\s)\((?:19|20)\d{2}[a-z]?\)\./u; // "Santos, M. (2021)."
const MARK = /^\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+(?=\S)/;
const END = /\s*[;,](\s(and|or))?$/i;

/* A sentence of the file as it stands in the lesson: no citation, no list number, no "; and" at its end. */
const asShown = text => uncited(squash(text)).replace(MARK, '').replace(END, '');

function linesOf(lines) {
  const out = []; let task = false; const rows = Array.isArray(lines) ? lines : [];
  rows.forEach((line, i) => {
    const text = squash(line.text); if (!text) return;
    if (line.kind !== 'li') task = TASK.test(text); if (task || PAPER.test(text) || SOURCE.test(text)) return;
    const next = rows[i + 1]; const said = uncited(text);
    if (line.kind === 'li') { if (!/\?$/.test(said)) out.push({ ...line, text: said.replace(MARK, '').replace(END, '') }); return; }
    if (line.kind === 'p' && /:$/.test(said) && next && next.kind === 'li') { const all = sentencesOf(said); const last = all.pop(); if (all.length) out.push({ ...line, text: all.join(' ') }); out.push({ ...line, kind: 'sub', text: last.replace(/:$/, '') }); return; }
    out.push({ ...line, text: said });
  });
  return out;
}
module.exports = { linesOf, asShown };
