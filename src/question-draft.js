'use strict';
/* Whole questions by the AI on this computer (ADR-032), for understanding and application. The rules in question-kinds.js turn a sentence
   around; a model can set two ideas against each other and think of the mistake a student makes.

   One request is one question about one sentence, with the part of the file around it. A small model needs three things for that:
     two model questions of Opus 5.6 that fit the sentence (question-models.js),
     an order to think in, given by the shape of the reply: first the idea, then the question, and each wrong answer after its mistake,
     checks that do not trust it: the form (problemOf), then the question answered from the file without the key, and each of its answers
     judged on its own, so that a second right one is found (holds).
   Main process only. Pure but for the `ask` and `check` it is given: no I/O, no clock, no chance. */
const LANG = require('./question-language');
const { MODELS } = require('./question-models');
const { clip, factsOf, definitionOf } = require('./question-facts');
const { list, squash, cap, mixed, stem, words, COMMON } = LANG;

const letters = 'abcdef';
const meant = text => [...new Set(words(text).filter(w => !COMMON.has(w)).map(stem))];
/* The part of the words of `a` that `b` has too, from 0 to 1. */
const part = (a, b) => { const own = meant(a); const has = new Set(meant(b)); return own.length ? own.filter(w => has.has(w)).length / own.length : 0; };
const alike = (a, b) => Math.min(part(a, b), part(b, a));

// ───────── what a sentence gives
const COMPARES = /\b(whereas|while|unlike|instead of|rather than|in contrast|on the other hand|differs?|compared (?:to|with)|than|but)\b/i;
const REASON = /\b(because|so that|therefore|due to|thanks to|in order to|since)\b|,\s+so\s/i;
const FOLLOWS = /\b(when|if|causes?|caused|leads? to|results? in|increases?|decreases?|reduces?|raises?|lowers?|makes?|prevents?|allows?|helps?|protects?|creates?)\b/i;
const LIMITS = /\d\s?%|\b(percent|per|times|twice|half|double|must|only|cannot|never|at least|at most|up to|within \d+|required|may not|no more than)\b/i;
function kindOf(text) {
  if (REASON.test(text)) return 'cause'; if (/^(when|if|once|after)\b/i.test(text)) return 'effect'; if (COMPARES.test(text)) return 'compare'; if (FOLLOWS.test(text)) return 'effect';
  if (LIMITS.test(text)) return 'rule'; return definitionOf(text, { told: true }) ? 'meaning' : 'part';
}
/* Which sentences a skill takes first. */
const FIRST = { understanding: ['cause', 'compare', 'effect', 'rule', 'part', 'meaning'], application: ['effect', 'rule', 'cause', 'compare', 'meaning', 'part'] };
const SKILLS = Object.keys(FIRST);

/* Says what the file is about, not how something is: "The legal form decides who gets the profit and who pays". */
const THIN = /\b(who|what|which|how|where) \w+.*\b(and|,) (who|what|which|how|where)\b|\b(there are|consists? of|includes?|is called|are called|the following)\b/i;

const WINDOW = 1100; // characters of the file around the sentence
/* What happened once ("Rizal was shot in Manila on 30 December 1896") cannot happen again in a new case. */
const ONCE = text => /\b1\d{3}\b|\b20\d\d\b/.test(text) && LANG.PAST.test(text);
/* The sentences of a topic that a question can be about, each with the part of the file it stands in: [{ text, kind, section, around }].
   The parts of the file take turns, so that a set of questions covers all of it. */
function spotsOf(sections, skill) {
  const facts = factsOf(sections); const at = facts.map((f, i) => {
    let from = i; let to = i; let size = f.text.length; const same = j => facts[j] && facts[j].at === f.at;
    for (let grew = true; grew;) { grew = false; for (const j of [from - 1, to + 1]) if (same(j) && size + facts[j].text.length <= WINDOW) { size += facts[j].text.length; if (j < from) from = j; else to = j; grew = true; } }
    return { text: f.text, kind: kindOf(f.text), section: f.section, key: f.key, part: f.at, around: facts.slice(from, to + 1).map(x => x.text) };
  });
  const fits = s => skill !== 'application' || !ONCE(s.text);
  /* The best kinds of the whole topic first; within a kind the parts of the file take turns. */
  const rank = s => Math.floor(FIRST[skill].indexOf(s.kind) / 2) + (s.key ? 0 : 1) + (THIN.test(s.text) ? 3 : 0); const seen = new Map();
  return at.filter(fits).map((s, i) => ({ s, i, rank: rank(s) })).sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map(x => { const k = `${x.rank} ${x.s.part}`; const turn = seen.get(k) || 0; seen.set(k, turn + 1); return { ...x, turn }; }).sort((a, b) => a.rank - b.rank || a.turn - b.turn || a.i - b.i).map(x => x.s);
}

// ───────── the request
const STR = { type: 'string' }; const object = properties => ({ type: 'object', properties, required: Object.keys(properties) });
const WRONG = { type: 'array', minItems: 3, maxItems: 3, items: object({ mistake: STR, answer: STR }) };
const FORMAT = { understanding: object({ idea: STR, question: STR, right: STR, wrong: WRONG }), application: object({ idea: STR, given: STR, question: STR, right: STR, wrong: WRONG }) };
const ANSWER = object({ reason: STR, answer: { type: 'string', enum: [...letters.slice(0, 4), 'none'] } });
const JUDGED = object(Object.fromEntries([...letters.slice(0, 4)].map(l => [l, { type: 'string', enum: ['right', 'wrong', 'partly'] }])));
const TASK = {
  understanding: 'Ask WHY it is so, HOW it works, WHAT WOULD HAPPEN if something were different, or WHAT THE DIFFERENCE is. The student must have understood the idea; knowing the sentence by heart is not enough, so do not just turn the sentence into a question.',
  application: 'Tell a NEW short situation (one or two sentences) with a person, a thing or a number that the file does not have, and ask what happens, what to do or which one it is. The student must use the idea to decide. Do not name the idea in the question. Say everything that decides the answer, also what kind of thing it is when the file has different rules for different kinds. Numbers must work out exactly.',
};
/* Two that fit: the same skill and kind of sentence, then the same skill only. Never one about the student's own subject. */
function modelsFor(spot, skill, turn = 0) {
  const own = MODELS.filter(m => m.skill === skill && part(m.line, spot.around.join(' ')) < 0.5); const near = mixed(own.filter(m => m.kind === spot.kind), spot.text, m => m.line); const other = mixed(own.filter(m => m.kind !== spot.kind), spot.text, m => m.line);
  return [near[turn % Math.max(1, near.length)], turn || near.length < 2 ? other[turn % other.length] : near[1]].filter(Boolean);
}
const shown = m => `Sentence: "${m.line}"\n${JSON.stringify({ idea: m.idea, ...(m.given ? { given: m.given } : {}), question: m.question, right: m.right, wrong: m.wrong })}`;
function draftPrompt({ topicTitle, title, spot, skill, before = [], wrongBefore = '', turn = 0 }) {
  return `Write ONE multiple-choice question for a student who learns "${topicTitle}".

FROM THE FILE${title ? `, part "${title}"` : ''}:
${spot.around.map(t => `- ${t}`).join('\n')}

ASK ABOUT THE IDEA IN THIS SENTENCE: "${spot.text}"

${TASK[skill]}

Fill in the JSON in this order:
"idea": what a student has to understand to answer, in one sentence.
${skill === 'application' ? `"given": the facts of your situation that decide the answer, in one sentence.
` : ''}"question": the question${skill === 'application' ? ', with every one of these facts' : ''}, in your own short words. It makes sense without the file and never mentions a file, text, page or part.
"right": the one right answer. The file proves it.
"wrong": three times: first the "mistake" a real student makes here, in at most 8 words (turns the direction around, mixes up two ideas of the file, takes the result for the reason), then the "answer" that student would pick. By the file each of them is clearly false, no two say the same, and the question itself does not rule it out.
All four answers have the same form and about the same length, at most 10 words. The question does not contradict itself and does not give the answer away.
Write in the language of the file.
${before.length ? `\nThe student has these questions already. Ask something else:\n${before.map(p => `- ${clip(p, 120)}`).join('\n')}\n` : ''}${wrongBefore ? `\nYour last question was not used: ${wrongBefore} Write a better one.\n` : ''}
Two good questions about OTHER subjects, to show the form. Do not copy their content:

${modelsFor(spot, skill, turn).map(shown).join('\n\n')}

Now your question about "${clip(spot.text, 160)}". Reply with the JSON object only.`;
}
/* The two checks: answer it from the file, the reason first; then judge every answer on its own. */
const ask = (spot, prompt, options) => `FILE:
${spot.around.map(t => `- ${t}`).join('\n')}

QUESTION: ${prompt}
${options.map((o, i) => `(${letters[i]}) ${o}`).join('\n')}`;
const solvePrompt = ({ spot, prompt, options }) => `Answer the question with what the FILE says.

${ask(spot, prompt, options)}

Reply with ONE JSON object: {"reason":"<at most 12 words>","answer":"<the letter of the one right answer, or none if no answer is right or the question contradicts itself>"}`;
const judgePrompt = ({ spot, prompt, options }) => `A student may give any of these answers. Judge each answer on its own with what the FILE says.

${ask(spot, prompt, options)}

"right": a teacher must accept it as an answer to this question. "partly": it could be defended. "wrong": the file or the question rules it out.
Reply with ONE JSON object: {"a":"…","b":"…","c":"…","d":"…"}`;

// ───────── from a reply to a question
const tidyAnswer = text => cap(squash(text).replace(/^\(?[a-d][).:]\s+/i, '').replace(/^["“]|["”]$/g, '').replace(/\.$/, ''));
function tidy(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const wrong = list(raw.wrong).map(w => tidyAnswer(w && typeof w === 'object' ? w.answer : w)); const mistakes = list(raw.wrong).map(w => squash(w && w.mistake));
  return { idea: squash(raw.idea), given: squash(raw.given), prompt: cap(squash(raw.question)), right: tidyAnswer(raw.right), wrong, mistakes };
}
const POINTS_AT = /\b(slides?|pages?|sections?|chapters?|figures?|excerpts?)\s*#?\s*\d+|\b(the|this|your) (file|excerpt|passage|slide|text|sentence|lesson)\b|\baccording to\b/i;
const ASKS_DEEPER = /\b(why|how|what (happens|happened|would|will|makes|does|did|is the (danger|difference|reason|effect|risk))|which|differ(s|ent|ence)?|explains?|reasons?|results?|effects?|causes?|leads?|gains?|because)\b/i;
/* The words of `a` stand in `b` in the same order, next to each other: "Raise interest rates", "Raise interest rates to fight inflation". A
   list is another answer: "Cyan", "Cyan and yellow". */
const inside = (a, b) => { const x = words(a); const y = words(b); if (x.length < 2 || x.length >= y.length) return false; const at = y.findIndex((_, i) => x.every((w, j) => y[i + j] === w)); return at >= 0 && !/^(and|or|not|but)$/.test(y[at + x.length] || '') && !/^(and|or|not|no)$/.test(y[at - 1] || ''); };
/* The file says `t` in one of its half sentences: then it is no wrong answer to "What is the difference?". */
const told = (t, around) => { const own = meant(t); return own.length > 2 && around.flatMap(x => x.split(/[,;:]|\b(?:whereas|while|but)\b/i)).some(x => { let at = 0; for (const w of words(x).map(stem)) if (w === own[at]) at += 1; return at === own.length; }); };
/* Why a draft cannot be used, or ''. The words go back to the model, so they say what to do better. `strict`: it has another try. */
function problemOf(q, { spot, skill, before = [], strict = false }) {
  if (!q || q.prompt.length < 15 || !q.right || q.wrong.length !== 3 || q.wrong.some(w => !w)) return 'A question or an answer is missing.';
  const all = [q.right, ...q.wrong]; const plain = all.map(t => words(t).join(' ') || t); const file = spot.around.join(' ');
  if (new Set(plain).size !== 4) return 'Two of its answers are the same.';
  if (all.some((a, i) => all.some((b, j) => i !== j && inside(a, b)))) return 'Two of its answers say the same.';
  if (!/\?$/.test(q.prompt)) return 'It does not ask anything.';
  if (q.prompt.length > (skill === 'application' ? 330 : 220) || all.some(t => t.length > 130)) return 'It is too long.';
  if ([q.prompt, ...all].some(t => POINTS_AT.test(t))) return 'It talks about the file instead of the idea.';
  if (/\b(all|none|both|neither) of (the above|these|them)\b/i.test(all.join(' | '))) return 'It answers with "all of the above".';
  if (q.right.length > 45 && q.right.length > Math.max(...q.wrong.map(w => w.length)) * 1.6) return 'Its right answer is much longer than the wrong ones.';
  if (MODELS.some(m => alike(m.question, q.prompt) > 0.55)) return 'It copies an example.';
  if (words(q.right).length > 1 && part(q.right, q.prompt) > 0.75) return 'The question already says the right answer.';
  if (alike(spot.text, q.prompt) > 0.85) return 'It only repeats the sentence as a question.';
  if (skill === 'understanding' && !ASKS_DEEPER.test(q.prompt)) return 'It asks for a fact, not for an explanation.';
  if (skill === 'understanding' && /\bdiffer(s|ent|ence|ences)?\b/i.test(q.prompt) && q.wrong.some(w => told(w, spot.around))) return 'One of its wrong answers is true and names a part of the difference.';
  if (skill === 'understanding' && strict && /^(why|how)\b/i.test(q.prompt) && part(spot.text, `${q.prompt} ${q.right}`) >= 0.75 && part(`${q.prompt} ${q.right}`, spot.text) >= 0.5) return 'The sentence says this already. Ask what would happen if something were different, or what follows from it.';
  if (skill === 'application' && q.given && part(q.given, q.prompt) < 0.5) return `The question leaves out what decides it: "${clip(q.given, 120)}"`;
  if (skill === 'application' && meant(q.prompt).filter(w => !meant(file).includes(w)).length < 3) return 'It tells no new situation.';
  return before.some(p => alike(p, q.prompt) > 0.6) ? 'It repeats an earlier question.' : '';
}
/* → what is wrong with it, or ''. Neither request shows which answer is meant to be right. */
async function holds(check, spot, q) {
  const order = mixed([q.right, ...q.wrong], q.prompt); const back = [...order].reverse(); const at = options => letters[options.indexOf(q.right)];
  const said = await check(solvePrompt({ spot, prompt: q.prompt, options: order }), { temperature: 0, maxTokens: 80, format: ANSWER, think: false });
  if (!said || String(said.answer || '').trim().toLowerCase() !== at(order)) return { calls: 1, reason: 'Answered from the file, its right answer is not the right one.' };
  const judged = await check(judgePrompt({ spot, prompt: q.prompt, options: back }), { temperature: 0, maxTokens: 40, format: JUDGED, think: false }) || {};
  if (judged[at(back)] !== 'right') return { calls: 2, reason: 'Its right answer is not clearly right by the file.' };
  const also = back.filter((o, i) => o !== q.right && judged[letters[i]] !== 'wrong');
  return { calls: 2, order, reason: also.length ? `"${also[0]}" could be right as well.` : '' };
}

/* `ask` and `check` send a prompt and return the JSON of the reply, or null. `before`: questions the topic has already; `exclude`: sentences
   that have one, or that gave none before. → { questions: [{ type, dimension, …, line, section }], rejected: [{ reason, text }], calls,
   exhausted, tried: the sentences that gave no question } */
const TRIES = 4; // requests for each question that is wanted, so that a hard file does not keep the computer busy
async function writeDrafts(ask, check, { topicTitle, sections, skill, count, before = [], exclude = [], think = false }) {
  const done = new Set(exclude.map(t => words(t).join(' '))); const spots = spotsOf(sections, skill).filter(s => !done.has(words(s.text).join(' '))); const questions = []; const rejected = []; const tried = []; let calls = 0; let tries = count * TRIES;
  for (const spot of spots) {
    let wrongBefore = ''; const title = /^\s*((slide|page|section|part|chapter)\s*#?\s*[\d.]+|untitled.*|[\d.]+)\s*$/i.test(spot.section.title || '') ? '' : squash(spot.section.title);
    for (let turn = 0; turn < 2 && questions.length < count && tries > 0; turn += 1) {
      tries -= 1; calls += 1; const known = [...before, ...questions.map(x => x.prompt)];
      const near = known.map(p => [p, part(p, spot.text)]).filter(([, n]) => n > 0.2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p]) => p);
      const q = tidy(await ask(draftPrompt({ topicTitle, title, spot, skill, before: near, wrongBefore, turn }), { temperature: turn ? 0.7 : 0.5, maxTokens: think ? 3000 : 420, format: FORMAT[skill], think }));
      let reason = problemOf(q, { spot, skill, before: known, strict: !turn }); let seen = null;
      if (!reason) { seen = await holds(check, spot, q); calls += seen.calls; reason = seen.reason; }
      if (reason) { rejected.push({ reason, text: q ? `${q.prompt} *${q.right} | ${q.wrong.join(' | ')}` : '' }); wrongBefore = reason; continue; }
      questions.push({ type: 'choice', dimension: skill, difficulty: skill === 'application' ? 3 : 2, prompt: q.prompt, idea: q.idea, line: spot.text, section: spot.section,
        payload: { options: seen.order.map((text, i) => ({ id: letters[i], text })), correct: [letters[seen.order.indexOf(q.right)]], multiple: false } });
      break;
    }
    if (questions.length && questions[questions.length - 1].line === spot.text) { if (questions.length >= count) break; } else tried.push(spot.text);
    if (tries <= 0) break;
  }
  return { questions, rejected, calls, tried, exhausted: !spots.length };
}

/* Which models can do it: with 3 billion parameters three of four drafts were of no use, with 4 most were (ADR-032). A name without a size
   is taken for a small one. */
const able = model => Number((/(\d+(?:\.\d+)?)b\b/i.exec(String(model || '')) || [])[1] || 0) >= 4;

module.exports = { SKILLS, able, kindOf, spotsOf, modelsFor, draftPrompt, solvePrompt, judgePrompt, tidy, problemOf, writeDrafts };
