'use strict';
/* Application questions with an AI (ADR-022): the model writes only the case. What is asked about it, the right answer and the wrong ones
   come from the file, as in question-kinds.js.

   A small model that writes the whole question leaves the file behind: in a trial (qwen2.5 3B, 2026-12-26) 12 of 14 were of no use, some
   about the example in the prompt. "Ana's bakery earns 40,000 pesos and spends 55,000" is something it can do.

   A frame is one sentence of the file that a case can belong to:
     idea    "Revenue is the money a company earns …"            the case is an example of the word
     effect  "When expenses are higher than revenue, …"          the first half happens in the case, the second half is asked
     does    "Dividends decrease equity."                        the same with what something brings about
   A case is kept when the model, asked blind and twice, finds the idea or the first half in it again among others of the file.
   Main process only. Pure but for the `ask` it is given: no I/O, no clock, no chance. */
const LANG = require('./question-language');
const KINDS = require('./question-kinds');
const { clip, factsOf, termsOf, definitionOf } = require('./question-facts');
const { readingOf, likeness, proper } = require('./question-reading');
const { list, squash, cap, mixed, stem, words, shares, COMMON } = LANG;

const NONE = 'None of these fits the case';
const ONLY_ONE = /^the (most|least|only|first|last|largest|smallest|highest|lowest|oldest|main)\b/i; // there is no second one to tell about
const letters = 'abcdef';

// ───────── words
const meant = text => [...new Set(words(text).filter(w => !COMMON.has(w)).map(stem))];
/* The part of the words of `a` that `b` has too, from 0 to 1. */
function part(a, b) { const own = meant(a); const has = new Set(meant(b)); return own.length ? own.filter(w => has.has(w)).length / own.length : 0; }
const opposite = text => { const hit = LANG.oppositeIn(text); return hit ? LANG.turned(text, hit) : ''; };

// ───────── ideas: a word, its meaning and words that are not meant
/* "A price ceiling is a legal maximum price; a price floor is a legal minimum price." gives two. `own`: what only the word says. */
function meaningsOf(fact) {
  return fact.text.split(/;\s+/).map(t => definitionOf(cap(t), { told: true })).filter(d => d && !/\b(this|these|those|such)\b/i.test(d.meaning))
    .map(d => ({ ...d, own: meant(d.word).filter(w => !meant(d.meaning).includes(w)) })).filter(d => d.own.length);
}
/* Could the case be an example of both? "Customers" are stakeholders, and a double bond is a covalent bond. */
const inside = (a, b) => meant(a).every(w => meant(b).includes(w));
const CONTRAST = /\b(above|below|unlike|instead|whereas|while|but|not|than|either)\b/i;
function apart(d, x, all) {
  if (inside(d.word, x.word) || inside(x.word, d.word) || shares(x.word, d.meaning) && !shares(x.word, d.word)) return false;
  if (x.meaning) { const turned = opposite(d.meaning); return part(d.meaning, x.meaning) < 0.5 || Boolean(turned) && part(turned, x.meaning) > part(d.meaning, x.meaning); }
  return !shares(x.word, d.word) && !all.some(f => shares(f.text, d.word) && shares(f.text, x.word) && !CONTRAST.test(f.text));
}
function ideas(fact, { all, R, defined }) {
  return meaningsOf(fact).filter(d => !proper(R.lower(d.word)) && !ONLY_ONE.test(d.meaning)).flatMap(d => {
    const near = rows => mixed(rows.filter(x => !proper(R.lower(x.word)) && apart(d, x, all)), fact.text, x => x.word).sort((a, b) => likeness(d.word, b.word) - likeness(d.word, a.word));
    const others = [];
    for (const x of [...near(defined), ...near(R.terms.map(word => ({ word })))]) if (others.length < 3 && !others.some(o => inside(o.word, x.word) || inside(x.word, o.word))) others.push(x);
    if (others.length < 2) return []; const says = x => (x.meaning ? `${cap(x.word)}: ${x.meaning}` : cap(x.word));
    return [{ kind: 'idea', fact, happens: says(d), word: d.word, hidden: d.own, asks: 'Which word fits this best?', right: cap(d.word), wrong: others.map(x => cap(x.word)), check: [d, ...others].map(says) }];
  });
}

// ───────── what follows from what
const SOMETIMES = /\s(usually|often|also|always|generally|mainly|mostly|normally|then|still|sometimes)$/i;
/* Something that happens, not a thing: "a rise in demand", "a net loss", but not "greenhouses". */
const EVENT = /\b(rise|fall|increase|decrease|drop|change|improvement|growth|decline|gain|loss|lack|shortage|surplus|excess|reduction|shift|introduction|dividends?)\b/i;
const clear = text => meant(text).filter(w => !LANG.PALE.has(w)).length >= 2 && !/,/.test(text); // "the difference is very large": of what?
/* What happens first, among other things that could happen instead. */
function among(first, fact, R) {
  const turned = opposite(first); const seen = [first, ...(turned ? [turned] : [])]; const free = t => clear(t) && !seen.some(s => shares(s, t));
  const pool = [...R.effects.filter(x => !x.past).map(x => x.cause), ...R.doings.filter(x => !x.past && EVENT.test(x.who)).map(x => x.who.replace(SOMETIMES, '')), ...mixed(R.clauses.filter(c => c.f !== fact && !c.still).map(c => c.text), fact.text)];
  for (const t of pool) if (seen.length < 4 && free(t)) seen.push(t);
  return seen.length < 3 ? null : seen.map(cap);
}
function follows(fact, { R }) {
  const { effect, doing } = R.read.get(fact.text);
  const frame = (kind, first, then, q, asks) => {
    const check = q && among(first, fact, R); if (!check) return []; const texts = q.payload.options.map(o => o.text); const right = texts['abcdef'.indexOf(q.payload.correct[0])];
    return [{ kind, fact, happens: cap(first), hidden: [], then, asks, right, wrong: texts.filter(t => t !== right), check }];
  };
  if (effect) return effect.past || !clear(effect.cause) ? [] : frame('effect', effect.cause, effect.effect, KINDS.OF_A_SENTENCE.effect(fact, R), 'What follows from this?');
  if (!doing || doing.past || doing.named != null || !LANG.CAUSING.has(doing.verb) || !EVENT.test(doing.who) || /,/.test(doing.who) || proper(R.lower(doing.who))) return [];
  return frame('does', doing.who.replace(SOMETIMES, ''), doing.does, KINDS.OF_A_SENTENCE.does(fact, R), 'What does this do?');
}

/* sections: those of the topic; file: the whole analysis, for the wrong answers. */
function framesOf(sections, file) {
  const facts = factsOf(sections); if (!facts.length) return []; const source = file && list(file.sections).length ? file : { sections };
  const every = factsOf(source.sections); const known = new Set(every.map(f => f.text)); const all = [...every, ...facts.filter(f => !known.has(f.text))];
  const read = { all, R: readingOf(all, termsOf(source, all), list(source.keywords).map(squash)), defined: all.flatMap(meaningsOf) };
  const own = facts.map(f => [...follows(f, read), ...ideas(f, read)]);
  return [...own.flatMap(x => x.slice(0, 1)), ...own.flatMap(x => x.slice(1))];
}

// ───────── the case
const FORMAT = { type: 'object', properties: { case: { type: 'string' } }, required: ['case'] };
const ANSWER = { type: 'object', properties: { answer: { type: 'string', enum: ['a', 'b', 'c', 'd', 'e'] } }, required: ['answer'] };
/* From daily life and from no school subject: a copied example is easy to find (caseProblem). */
const EXAMPLE = {
  idea: { of: '"Recycling: used things are made into new ones"', text: 'Lito brings 40 empty jars to a workshop. The next week they are melted into drinking glasses.' },
  effect: { of: '"a bottle of water freezes"', text: 'Nena leaves a full bottle of water in the freezer overnight.' },
};
function casePrompt({ topicTitle, frame, avoid, wrongBefore }) {
  const idea = frame.kind === 'idea'; const example = EXAMPLE[idea ? 'idea' : 'effect'];
  return `Write a short case for students who learn about "${topicTitle}".

${idea ? 'THE IDEA' : 'WHAT HAPPENS'}: "${frame.happens}"

Tell ONE thing that happens in real life ${idea ? 'and is a clear example of this idea' : 'and in which exactly this happens'}. One or two short sentences.
Name who or what it is about, such as a person, a shop, a village, a plant or a substance, and use a number if it helps. It must belong to "${topicTitle}".
${idea ? `Never use the word "${frame.word}" and do not explain it.` : `Stop there: do not tell what follows from it. Never say this: "${squash(frame.then)}".`} Ask nothing.
${avoid.length ? `Tell something else than: ${avoid.map(x => `"${x}"`).join('; ')}\n` : ''}${wrongBefore ? `Your last case was not used: ${wrongBefore}\n` : ''}
Reply with ONE JSON object and nothing else. For ${example.of} it would be:
${JSON.stringify({ case: example.text })}`;
}
/* What the model wrote, as whole sentences. Small models like to ask the question too; that is left out. */
function tidyCase(raw) {
  const text = squash(raw).replace(/^["“'\s]+|["”'\s]+$/g, '').replace(/^(the )?case( study)?\s*:\s*/i, '');
  const told = (text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?](?=\S)[^.!?]*)*/g) || []).map(squash).filter(s => s && !/\?$/.test(s)).slice(0, 3).join(' ');
  return told && cap(/[.!]$/.test(told) ? told : `${told}.`);
}
const POINTS_AT = /\b(the|this) (excerpt|passage|slide|text|idea|example|case)\b|\bexample of\b/i;
function caseProblem(text, frame, before) {
  const n = words(text).length; const example = EXAMPLE[frame.kind === 'idea' ? 'idea' : 'effect'].text;
  if (n < 6 || n > 55) return 'It is not one or two short sentences.';
  if (POINTS_AT.test(text)) return 'It talks about the text instead of telling a case.';
  if (part(text, example) > 0.5) return 'It copies the example.';
  if (frame.hidden.some(w => meant(text).includes(w))) return `It uses the word "${frame.word}".`;
  if (frame.then && part(frame.then, text) > 0.6) return 'It already tells what follows.';
  if (meant(text).filter(w => !meant(`${frame.fact.text} ${frame.happens}`).includes(w)).length < 3) return 'It only repeats the file and tells nothing new.';
  return before.some(x => part(text, x) > 0.6) ? 'It is the same case again.' : '';
}
/* Which of these fits the case? Asked twice, the second time turned around, with "none" as the last way out. */
function checkPrompt(text, options) {
  return `Read the case. Which line fits it?

CASE: ${text}

${options.map((o, i) => `(${letters[i]}) ${o}`).join('\n')}
(${letters[options.length]}) ${NONE}

Reply with ONE JSON object only: {"answer":"<the letter of the one line that fits>"}`;
}
async function fits(check, text, frame) {
  const order = mixed(frame.check, text); let calls = 0;
  for (const options of [order, [...order].reverse()]) {
    const got = await check(checkPrompt(text, options), { temperature: 0, maxTokens: 24, format: ANSWER, think: false }); calls += 1;
    if (!got || String(got.answer || '').trim().toLowerCase() !== letters[options.indexOf(frame.check[0])]) return { ok: false, calls };
  }
  return { ok: true, calls };
}

/* `ask` and `check` send a prompt and return the JSON of the reply, or null. Every sentence gets one case first; a second one only when more
   are wanted than the file has sentences for. `before`: the cases there are already, [{ prompt, quotes }]; their sentences come last.
   → { questions, rejected: [{ reason }], calls } */
const TRIES = 6; // prompts for each question that is wanted, so that a hard file does not keep the computer busy
async function writeCases(ask, check, { topicTitle, frames, count, before = [] }) {
  const questions = []; const rejected = []; const told = before.map(b => String(b.prompt || '')); let calls = 0; let tries = count * TRIES;
  const quoted = new Set(before.flatMap(b => list(b.quotes))); const has = f => quoted.has(clip(f.fact.text, 300)); const inTurn = [...frames.filter(f => !has(f)), ...frames.filter(has)];
  for (const frame of [...inTurn, ...inTurn]) {
    let wrongBefore = '';
    for (let turn = 0; turn < 2 && questions.length < count && tries > 0; turn += 1) {
      tries -= 1; calls += 1; const got = await ask(casePrompt({ topicTitle, frame, avoid: told.slice(-3), wrongBefore }), { temperature: turn ? 0.8 : 0.6, maxTokens: 160, format: FORMAT, think: false });
      const text = tidyCase(got && got.case); let reason = text ? caseProblem(text, frame, told) : 'The model did not return a case.';
      if (!reason) { const seen = await fits(check, text, frame); calls += seen.calls; if (!seen.ok) reason = `Read again, the case does not show it${frame.kind === 'idea' ? ' clearly' : ''}.`; }
      if (reason) { rejected.push({ reason, text }); wrongBefore = reason; continue; }
      const options = mixed([frame.right, ...frame.wrong], text); told.push(text);
      questions.push({ type: 'choice', dimension: 'application', difficulty: frame.kind === 'idea' ? 2 : 3, prompt: `${text} ${frame.asks}`, fact: frame.fact,
        payload: { options: options.map((o, i) => ({ id: letters[i], text: o })), correct: [letters[options.indexOf(frame.right)]], multiple: false } });
      break;
    }
  }
  return { questions, rejected, calls };
}

module.exports = { framesOf, casePrompt, tidyCase, caseProblem, checkPrompt, writeCases, NONE };
