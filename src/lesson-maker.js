'use strict';
/* Lesson maker (ADR-018): turns the text of a file into a lesson of short pages, without AI. Pure: no I/O, no clock, no chance, so
   the same file always gives the same lesson and what a student has read stays read.

   Input: `sections` = intel.sectionText(analysis): [{ number, level, title, page, lines: [{ kind: 'p'|'li'|'sub', text }] }], and the
   same file's analysis for the words of the whole file. Output:

     { title, words: [{ word, meaning }], parts: [{ key, title, ideas, pages: [...] }] }

   A long file becomes several parts of a few ideas each; a part is one sitting. The pages of a part:
     start   what it is about, and what the student can do after it
     idea    one idea: a first sentence in large type, then blocks (text, words, points, steps, why, number, example, watch)
     pairs, gap, truth, order, sort, cards   a small game about the ideas just read; nothing of it is counted
     back    say it back without looking, then uncover the points
     end     what was learned

   An idea also has `beats`: the same blocks as a talk between two characters (lesson-scenes.js).

   Every sentence is the file's own. Text is "rich": a list of strings and marks ({ w, t } = a word whose meaning can be opened,
   { k } = the word the sentence explains). */
const intel = require('./learning-intel');
const QM = require('./question-maker');
const TPL = require('./question-templates');
const { rowIn, isWord } = require('./question-lines');
const { meaningsIn, keyOf } = require('./lesson-words');
const { linesOf, asShown } = require('./lesson-lines');
const { cleanTitle } = TPL;
const { scenesFor, many } = require('./lesson-scenes');

const PART = Object.freeze({ most: 7, aim: 5 }); // ideas
const FULL = 4.4;                                 // how much one page carries (weights in WEIGHT)
const WEIGHT = Object.freeze({ lead: 1.2, text: 1, word: 0.7, why: 1.1, number: 1, example: 1, watch: 1, point: 0.45, caption: 0.3 });
const list = v => (Array.isArray(v) ? v : []);
const squash = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
const low = text => (/^(\p{Lu}{2}|\p{Lu}[\p{Lu}\d.-]|I\b)/u.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const bare = text => text.replace(/[.;:,]+$/, '');
const count = text => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
const norm = text => squash(text).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');

// ───────── what a sentence is good for
const BACK = /^(they|it|its|their|them|this|these|those|such|he|she|his|her|here|there|both|sellers then|then)\b/i; // needs the sentence before it
const MIX = /\b(confus(e|ed|ing)|mix(ed)? up|mistake[ns]?|misconception|wrongly|do not think|not the same as)\b/i;
const LIMIT = /\b(exceptions?|not enough|never|unless|cannot|not all|even if|but not|not always)\b/i;
const EXAMPLE = /\b(for example|for instance|e\.g\.|(classic|good|common|typical) example|imagine|suppose)\b/i;
const ORDERED = /\b(steps?|stages?|phases?|procedure|sequence|how to|path of|process of|life cycle|in (this )?order|timeline)\b/i;
const SKIP = /^(references?|bibliography|works cited|sources|table of contents|contents|(?:(?:lesson|lecture|course|topic|session|class) )?(?:agenda|outline)|questions\??|thank you.*|acknowledge?ments?|about (me|the author).*|further reading|homework|assignment)$/i;
const GOALS = /^((learning |lesson )?(objectives?|goals?|outcomes?|targets?)|what you will learn)$/i;
const RECAP = /^(summary|conclusion|recap|key takeaways?|takeaways|in short|review)$/i;
const NOISE = /https?:|www\.|@|^(source|image|photo|credit|copyright|©)/i;

/* A "watch out" that tells the student to go back to the notes keeps only what it warns of. */
const warned = text => squash(text.replace(/,?\s+so (please )?(check|read|review|remember|see|study)\b[^.]*\.?$/i, '.')).replace(/\.\.$/, '.');
const readable = text => text.length >= 4 && /\p{L}{2}/u.test(text) && !NOISE.test(text) && (text.match(/[^\p{L}\p{N}\s.,;:'’"“”()%°/+=→×–-]/gu) || []).length <= 6;

/* "X is Y" (question-maker.js), "Y are called X", "…, which is called X" and "X measures Y". → { word, meaning } */
const TERM = String.raw`((?:an?|the)\s+)?([\p{L}][\p{L}\p{N}'’\- ]{2,40}?)`;
const articleOf = text => ((/^(an?|the)\s/i.exec(text) || [''])[0] || '').toLowerCase();
function wordIn(text) {
  const own = QM.definitionOf(text, { told: true }); if (own && !/^(an?|the)\s+(\S+\s+)?example\b/i.test(own.meaning)) return { word: own.word, meaning: own.meaning, art: articleOf(text), plural: own.plural };
  const plain = bare(text); let m = new RegExp(String.raw`^(.{14,150}?),? (?:which |and )?(?:is|are) (?:called|known as|termed) ${TERM}$`, 'iu').exec(plain);
  if (m && count(m[3]) <= 4 && !/\b(because|if|when)\b/i.test(m[1])) return { word: m[3], meaning: cap(bare(squash(m[1]))), art: m[2] ? articleOf(m[2]) : '' };
  m = new RegExp(String.raw`^${TERM} (measures?|describes?|stands? for) (.{14,170})$`, 'iu').exec(plain);
  if (m && count(m[2]) <= 4 && !BACK.test(m[2])) return { word: m[2], meaning: cap(`${m[3]} ${m[4]}`), art: articleOf(text) };
  return null;
}
/* "Metals are malleable because layers of ions can slide" → what happens, and the reason. */
function reasonIn(text) {
  const m = /^(.{12,150}?),?\s+because\s+(?!of\b)(.{12,170})$/i.exec(bare(text)); if (!m || /\b(only|just|not|simply|mainly|mostly|partly|largely|precisely)$/i.test(m[1]) || /\bbecause\b/i.test(m[2]) || count(m[1]) < 3) return null;
  return { what: squash(m[1]), because: squash(m[2]) };
}
function numberOf(text) {
  if (text.length > 170) return null; const n = QM.numberIn(text); if (!n || !(/%|percent/i.test(n.text) || /^\d{4}$/.test(n.text) || /,\d{3}/.test(n.text))) return null;
  return { value: n.text.replace(/\s?percent/i, '%') };
}

// ───────── a section's lines → units in the file's order
/* A unit is a sentence with the ones that lean on it: { type: 'say', text, first }, or { type: 'list', caption, items }. */
function unitsOf(lines) {
  const out = []; let caption = '';
  const say = text => {
    const warn = MIX.test(text); if (!warn && (intel.isTalk(text) || /\?$/.test(text))) return; // a question without its answer teaches nothing
    const clean = warn ? warned(text) : text; if (!readable(clean)) return;
    const prev = out[out.length - 1];
    if (prev && prev.type === 'say' && BACK.test(clean) && !warn && prev.text.length + clean.length < 270) { prev.text += ` ${clean}`; prev.more.push(clean); return; }
    out.push({ type: 'say', text: clean, first: clean, more: [] });
  };
  for (const line of lines) {
    const text = squash(line.text).replace(/^[•\-–*▪‣]\s*/, ''); if (!text) continue;
    if (line.kind === 'sub') { caption = text; continue; }
    if (line.kind === 'li') {
      const row = rowIn(text); if (row) { out.push({ type: 'list', caption: row.name, items: row.cells.map(c => (row.cells.length > 1 ? `${cap(c.head)}: ${low(c.text)}` : cap(c.text))), row: true }); caption = ''; continue; } // a row of a table
      if (!readable(text)) continue; const prev = out[out.length - 1];
      if (prev && prev.type === 'list' && !caption) prev.items.push(text); else out.push({ type: 'list', caption, items: [text] });
      caption = ''; continue;
    }
    if (caption) { const words = squash(text); if (count(words) <= 40 && words.length <= 220 && isWord(caption)) { out.push({ type: 'word', word: caption, meaning: words }); caption = ''; continue; } caption = ''; }
    QM.sentences(text).forEach(say);
  }
  return out.flatMap(u => {
    if (u.type !== 'list') return [u];
    const named = u.items.map(i => /^([\p{L}\p{N}][^:–—]{1,46}?)\s*(?::|\s[–—-])\s+(\S.{7,})$/u.exec(i)); // "Allele: one version of a gene"
    if (named.every(Boolean) && u.items.length >= 2 && !u.row) return [...(u.caption && !ORDERED.test(u.caption) ? [] : []), { type: 'words', caption: u.caption, items: named.map(m => ({ word: cap(m[1]), meaning: cap(m[2]) })), steps: ORDERED.test(u.caption) }];
    return [u];
  });
}

/* A title with two sides ("Genotype and phenotype") whose sides each open a sentence: the two stand beside each other. */
function sidesOf(title, units) {
  const m = /^(.{3,40}?)\s+(?:and|vs\.?|versus|or)\s+(.{3,40})$/i.exec(title); if (!m) return null;
  const root = side => norm(side).split(' ')[0].replace(/s$/, ''); const roots = [root(m[1]), root(m[2])]; if (roots[0] === roots[1] || roots.some(r => r.length < 3)) return null;
  const opens = (u, i) => { if (u.type !== 'say' || MIX.test(u.text)) return false; const w = norm(u.first).split(' ').slice(0, 4).map(x => x.replace(/s$/, '')); return w.includes(roots[i]) && !w.includes(roots[1 - i]); };
  const found = [0, 1].map(i => units.find(u => opens(u, i))); if (!found.every(Boolean)) return null;
  const items = found.map((u, i) => { const d = wordIn(u.first); return { word: cap(m[i + 1]), meaning: d && norm(d.word) === norm(m[i + 1]) ? `${bare(d.meaning)}.${u.more.length ? ` ${u.more.join(' ')}` : ''}` : u.text, defined: Boolean(d) }; });
  return { block: { kind: 'compare', items, texts: found.map(u => u.text) }, rest: units.filter(u => !found.includes(u)) };
}

// ───────── units → the blocks of a page
function blockOf(unit, title) {
  if (unit.type === 'word') return [{ kind: 'words', items: [{ word: cap(unit.word), meaning: unit.meaning }] }];
  if (unit.type === 'words') return [unit.steps ? { kind: 'steps', caption: unit.caption, items: unit.items.map(i => `${i.word}: ${low(i.meaning)}`) } : { kind: 'words', caption: unit.caption, items: unit.items }];
  if (unit.type === 'list') {
    const said = unit.caption || title; const steps = unit.items.length >= 3 && (ORDERED.test(said) || /^(first|step \d)/i.test(unit.items[0]));
    return [{ kind: steps ? 'steps' : 'points', caption: unit.caption, items: unit.items.map(i => i.replace(/^step \d+\s*[:.)-]?\s*/i, '')) }];
  }
  const { text } = unit; const alone = !unit.more.length;
  if (MIX.test(text)) return [{ kind: 'watch', text }];
  const word = wordIn(unit.first); const cut = word && /,\s+(?:whereas|while|but)\s+(\S.+)$/i.exec(bare(unit.first)); // "Mass is …, whereas weight is …" explains two words
  if (cut) { const other = alone && wordIn(cap(cut[1])); return other ? [{ kind: 'words', items: [word, other].map(w => ({ word: cap(w.word), art: w.art, plural: w.plural, meaning: `${bare(w.meaning)}.` })), text }] : [{ kind: 'text', text }]; }
  if (word) return [{ kind: 'words', items: [{ word: cap(word.word), art: word.art, meaning: `${bare(word.meaning)}.${unit.more.length ? ` ${unit.more.join(' ')}` : ''}` }], text, word: word.word }];
  if (EXAMPLE.test(text)) return [{ kind: 'example', text: cap(text.replace(/^(for example|for instance|e\.g\.),?\s+/i, '')) }];
  const why = alone && reasonIn(text); if (why) return [{ kind: 'why', ...why, text }];
  const number = alone && numberOf(text); if (number) return [{ kind: 'number', ...number, text }];
  if (LIMIT.test(text)) return [{ kind: 'watch', text }];
  return [{ kind: 'text', text }];
}
const weigh = b => (b.kind === 'compare' ? 1.8 : b.kind === 'words' ? b.items.length * WEIGHT.word : b.items ? (b.caption ? WEIGHT.caption : 0) + b.items.length * WEIGHT.point : WEIGHT[b.kind] || 1);

/* The blocks of one page in reading order: the first sentence large, warnings and examples last, only one of each loud kind. */
function pageOf(blocks) {
  const out = []; const late = []; const loud = new Set(); const plain = b => ({ kind: 'text', text: b.text });
  blocks.forEach((b, i) => {
    if (b.kind === 'compare') { out.unshift(b); return; }
    if (i === 0 && b.text && ['text', 'words', 'number', 'watch', 'why'].includes(b.kind) && b.text.length <= 260) { out.push({ kind: 'lead', text: b.text, word: b.word || '' }); return; }
    const mixed = b.kind === 'watch' && MIX.test(b.text) && late.findIndex(x => x.kind === 'watch'); if (mixed !== false && mixed >= 0) out.push(plain(late.splice(mixed, 1, b)[0])); // what students mix up is the better warning
    else if (['why', 'number', 'example', 'watch'].includes(b.kind)) { if (loud.has(b.kind)) { out.push(plain(b)); return; } loud.add(b.kind); (['example', 'watch'].includes(b.kind) ? late : out).push(b); }
    else { const words = b.kind === 'words' && !b.caption && out.find(x => x.kind === 'words' && !x.caption); if (words) words.items.push(...b.items); else out.push(b); }
  });
  return [...out, ...late.sort((a, b) => (a.kind === 'example' ? 0 : 1) - (b.kind === 'example' ? 0 : 1))];
}
/* Splits what is too much for one page. A page is filled evenly, so the last one is not left with a single line. */
function pagesOf(blocks) {
  const cut = blocks.flatMap(b => { if (!b.items || weigh(b) <= FULL) return [b]; const n = Math.ceil(weigh(b) / FULL); const size = Math.ceil(b.items.length / n); return Array.from({ length: n }, (_, i) => ({ ...b, items: b.items.slice(i * size, (i + 1) * size), from: i * size, whole: b.items })).filter(x => x.items.length); });
  const total = cut.reduce((n, b) => n + weigh(b), 0); const n = Math.max(1, Math.ceil(total / FULL)); const share = total / n; const pages = [[]]; let load = 0;
  for (const b of cut) { if (pages[pages.length - 1].length && load + weigh(b) / 2 > share) { pages.push([]); load = 0; } pages[pages.length - 1].push(b); load += weigh(b); }
  return pages.map(pageOf);
}

// ───────── the ideas of a file
function ideasOf(sections, fileTitle, corpus) {
  const own = intel.ownCapitals({ chunks: [{ text: corpus }] }); const calm = text => (/^\p{Lu}{5,}$/u.test(text) && !own.has(text) ? cap(text.toLowerCase()) : intel.calmTitle(text, own)); // "CONTRACTS" → "Contracts"
  const ideas = []; let goals = []; let recap = []; let line = ''; let top = 0; let parent = '';
  sections.forEach((s, at) => {
    const raw = cleanTitle(s.title); const title = calm(raw); if (s.level <= 1) { top += 1; parent = s.level === 1 ? title : ''; }
    const units = unitsOf(linesOf(s.lines)); const items = units.flatMap(u => (u.type === 'list' ? u.items : u.type === 'say' ? [u.text] : []));
    if (GOALS.test(title)) { goals = items.slice(0, 3).map(t => cap(bare(t))); return; }
    if (RECAP.test(title) && items.length >= 2) { recap = items.slice(0, 4); return; }
    if (SKIP.test(title) || !units.length) return;
    const small = !s.level && units.length === 1 && units[0].type === 'say' && units[0].text.length < 90; // a line under the file's title
    if (small || (!s.level && units.every(u => u.type === 'say' && count(u.text) < 9))) { line = line || units[0].text; if (sections.length > 1) return; }
    const named = !s.level || TPL.isGeneric(s.title) ? (s.level ? TPL.ideaOf({ title: s.title, description: units[0].text || '', keyPoints: units[0].items }) : fileTitle) : title;
    const two = s.level && units.length <= 8 ? sidesOf(title, units) : null;
    pagesOf([...(two ? [two.block] : []), ...(two ? two.rest : units).flatMap(u => blockOf(u, title))]).forEach((blocks, i) => ideas.push({ title: named, raw: named === title ? raw : named, of: s.level > 1 && parent && norm(parent) !== norm(title) ? parent : '', page: s.page, more: i, blocks, top, at }));
  });
  return { ideas, goals, recap, line };
}
const textsOf = idea => idea.blocks.flatMap(b => (b.texts ? b.texts : b.kind === 'words' ? b.items.map(i => `${i.word}: ${i.meaning}`) : b.items ? b.items : [b.text])).filter(Boolean);
const wordsOf = idea => idea.blocks.flatMap(b => (b.kind === 'words' || (b.kind === 'compare' && b.items.every(i => i.defined)) ? b.items : b.kind === 'lead' && b.word ? [{ ...(wordIn(QM.sentences(b.text)[0] || '') || {}), word: cap(b.word) }] : [])).filter(w => w.meaning);

/* A few ideas each, along the file's own top headings where they fit. */
function partsOf(ideas) {
  if (ideas.length <= PART.most) return ideas.length ? [ideas] : [];
  const groups = []; for (const idea of ideas) { const g = groups[groups.length - 1]; if (g && g[0].top === idea.top) g.push(idea); else groups.push([idea]); }
  const small = groups.flatMap(g => { if (g.length <= PART.most) return [g]; const n = Math.ceil(g.length / PART.aim); const size = Math.ceil(g.length / n); return Array.from({ length: n }, (_, i) => g.slice(i * size, (i + 1) * size)).filter(x => x.length); });
  const out = [];
  for (const g of small) { const last = out[out.length - 1]; if (last && last.length + g.length <= PART.aim) last.push(...g); else out.push([...g]); }
  if (out.length > 1 && out[out.length - 1].length < 3 && out[out.length - 2].length + out[out.length - 1].length <= PART.most) out[out.length - 2].push(...out.pop());
  return out;
}
const inside = title => title.replace(/^(The|An?|What|How|Why|When|Where|Who)(?=\s)/, w => w.toLowerCase()); // a title behind other words
function partTitle(ideas, corpus) {
  const all = [...new Set(ideas.map(i => i.of || i.title))]; const telling = all.filter(t => !/^(introduction|overview|background|summary)$|\?$/i.test(t)); const names = telling.length ? telling : all; if (names.length === 1) return names[0];
  const [a, b] = [names[0], names[names.length - 1]]; if (names.length === 2 && a.length + b.length <= 40) return `${a} and ${low2(b, corpus)}`;
  return a.length + b.length <= 56 ? `${a} to ${/\s\p{Lu}/u.test(a) ? inside(b) : low2(b, corpus)}` : a;
}
/* What the title rules ask of the text of the file, read once: every word as written, the words with a capital in the middle of a sentence,
   and how often one, two or ("the …") three words stand together. */
let lastSeen = null;
function seenIn(corpus) {
  if (lastSeen && lastSeen.corpus === corpus) return lastSeen;
  const written = new Set(corpus.match(/\p{L}+/gu) || []); const inside = new Set([...corpus.matchAll(/[\p{Ll},;] (\p{Lu}[\p{L}\p{N}’'-]*)/gu)].map(m => m[1])); const times = new Map(); const all = corpus.toLowerCase().split(/[^\p{L}-]+/u).filter(Boolean);
  const add = key => times.set(key, (times.get(key) || 0) + 1); all.forEach((w, i) => { add(w); if (i + 1 < all.length) add(`${w} ${all[i + 1]}`); if (w === 'the' && i + 2 < all.length) add(`the ${all[i + 1]} ${all[i + 2]}`); });
  return (lastSeen = { corpus, written, inside, times: text => times.get(text) || 0 });
}
/* A title inside a sentence, the way the file writes it there: "Dominant and recessive" → "dominant and recessive". */
function low2(title, corpus) {
  const own = title.split(' ').filter(w => /^\p{Lu}\p{Ll}/u.test(w)); const seen = seenIn(corpus); const known = w => /^(the|an?|of|in|and|across)$/i.test(w) || ['', 's', 'es'].some(end => seen.written.has(w.toLowerCase().replace(/s$/, '') + end));
  if (own.length === 1 && title.startsWith(own[0]) && !/['’]s$/.test(own[0]) && !seen.inside.has(own[0])) return title.charAt(0).toLowerCase() + title.slice(1); // "Mouth and esophagus": the capital is there because the title begins
  return own.every(known) ? title.replace(/(?<![\p{L}])\p{Lu}(?=\p{Ll})/gu, c => c.toLowerCase()) : inside(title);
}

/* The same as something one can talk about, with "the" where the file nearly always says it: "Stomach" → "the stomach", "Acids defined" → "acids", "The war spreads" → "how the war spreads". */
function named(title, corpus) {
  const said = low2(title.replace(/\s(defined|explained|compared|at a glance)$/i, ''), corpus); if (/^the \p{Ll}+ (begins|breaks|changes|ends|expands|fails|falls|grows|moves|rises|spreads|starts|works)$/u.test(said)) return `how ${said}`; if (!/^\p{Ll}[\p{L}-]*( \p{Ll}[\p{L}-]*)?$/u.test(said) || /^(an?|the|how|why|what|when|where|who)\b/.test(said)) return said;
  const { times } = seenIn(corpus); const the = times(`the ${said}`); return the > 0 && the * 2 > times(said) ? `the ${said}` : said;
}

/* What the student can do after a part: one thing per idea, then up to three that differ in kind, in the order of the pages. */
const answer = title => { const m = /^what (is|are) (.+)\?$/i.exec(title); return m ? `Say what ${m[2]} ${m[1].toLowerCase()}` : `Answer “${cap(title)}”`; }; // a title that asks
const LEANING = /\b(it|they|them|he|she|his|her|him|its|their|this|these|those)\b/i; // "rejected his idea" says too little on its own
function goalsOf(ideas, given, corpus) {
  if (given.length) return given; const all = [];
  ideas.forEach((idea, at) => {
    if (idea.more) return; const own = wordsOf(idea).filter(w => !/^(introduction|growth|maturity|decline|beginning|middle|end|start)$/i.test(w.word)); const names = own.map(w => low2(w.word, corpus)); const title = named(idea.title, corpus); const has = kind => idea.blocks.find(b => b.kind === kind); const because = has('why'); const why = because && !LEANING.test(because.what) ? because : null; const single = names.length && own[0].plural === false; const steps = has('steps'); const two = has('compare');
    const [kind, text] = two ? ['apart', `Tell ${two.items.map(i => low2(i.word, corpus)).join(' and ')} apart`] : steps ? ['steps', /^(the )?steps\b/i.test(title) ? `Put the ${title.replace(/^the /i, '')} in order` : `Put the steps of ${title} in order`] : why && why.what.length <= 70 ? ['why', `Say why ${low2(low(why.what), corpus)}`]
      : names.length === 2 ? ['words', `Say what ${names[0]} and ${names[1]} mean`] : names.length && own[0].art == null && own[0].plural == null ? ['word', `Say what ${names[0]} ${many(names[0]) ? 'mean' : 'means'}`] : names.length ? ['word', `Say what ${own[0].art || ''}${names[0]} ${!single && many(names[0]) ? 'are' : 'is'}`] : /^(introduction|overview|background|basics|tools|tasks|examples?|definitions?|general provisions|basic principles)$/i.test(title) || TPL.isGeneric(idea.title) ? ['', ''] : ['explain', /\?$/.test(title) ? answer(title) : /^(what|how|why|when|where|who)\s/i.test(title) ? `Say ${title.replace(/^\p{Lu}/u, c => c.toLowerCase()).replace(/\?$/, '')}` : `Explain ${title}`];
    if (text && !all.some(x => norm(x.text) === norm(text))) all.push({ kind, text, at });
  });
  const out = []; const used = new Set(); for (const once of [true, false]) for (const g of all) { if (out.length >= 3 || out.includes(g) || (once && used.has(g.kind))) continue; used.add(g.kind); out.push(g); }
  return out.sort((a, b) => a.at - b.at).map(g => g.text);
}

// ───────── the small games: made from what the pages before them say
const pick = (rows, seed, n) => QM.mixed(rows, seed, r => (typeof r === 'string' ? r : r.word || r.text || r.prompt)).slice(0, n);
const brief = (text, most = 110) => { const first = QM.sentences(text)[0] || text; return bare(first.length > most ? `${first.slice(0, most - 3).replace(/\s+\S*$/, '')}…` : first); };
/* One idea in one line, for "Say it back": a list item gets its title in front, since it often has no subject of its own. */
function pointOf(idea) {
  const b = idea.blocks[0]; if (b.kind === 'compare') return b.items.map(i => (i.defined ? `${i.word}: ${low(brief(i.meaning))}` : brief(i.meaning))).join('. ');
  if (b.kind === 'points' || b.kind === 'steps') return `${idea.title}: ${b.items.slice(0, 3).map(t => low(brief(t))).join(', ')}`;
  return brief(textsOf(idea).find(t => count(t) >= 4) || '', 170);
}
const GAMES = {
  pairs({ words, seed }) { const rows = pick(words.filter(w => count(w.meaning) >= 2 && !QM.shares(w.word, w.meaning)), seed, 4); return rows.length >= 3 ? { kind: 'pairs', pairs: rows.map(w => ({ word: w.word, meaning: brief(w.meaning) })) } : null; },
  order({ ideas }) { const b = ideas.flatMap(i => i.blocks.map(x => ({ x, i }))).find(({ x }) => x.kind === 'steps' && !x.whole && x.items.length >= 3 && x.items.length <= 6); return b ? { kind: 'order', title: b.x.caption || b.i.title, steps: b.x.items.map(t => brief(t)) } : null; },
  sort({ ideas, seed }) {
    const own = new Map(); for (const i of ideas) { const rows = i.blocks.flatMap(b => (b.kind === 'points' ? b.items : b.kind === 'words' ? [] : [b.text])).filter(Boolean).map(t => brief(t)).filter(t => t.length >= 12 && t.length <= 110 && !BACK.test(t)); own.set(i.title, [...(own.get(i.title) || []), ...rows]); }
    const names = [...own.keys()]; const keys = t => norm(t).split(' ').filter(w => w.length > 3).map(w => w.slice(0, 6)); const tells = (t, title) => keys(title).some(k => norm(t).includes(k));
    for (let a = 0; a < names.length; a += 1) for (let b = a + 1; b < names.length; b += 1) {
      const [A, B] = [names[a], names[b]]; const good = t => !tells(t, A) && !tells(t, B); const x = own.get(A).filter(good).slice(0, 3); const y = own.get(B).filter(good).slice(0, 3);
      if (x.length >= 2 && y.length >= 2 && A.length <= 40 && B.length <= 40) return { kind: 'sort', bins: [A, B], items: QM.mixed([...x.map(text => ({ text, bin: 0 })), ...y.map(text => ({ text, bin: 1 }))], seed, r => r.text) };
    }
    return null;
  },
  gap({ questions }) { const q = questions.find(x => x.type === 'choice' && x.prompt.includes(QM.GAP)); if (!q) return null; const [before, after] = q.prompt.split(QM.GAP); return { kind: 'gap', before, after, options: q.payload.options.map(o => o.text), answer: q.payload.options.find(o => o.id === q.payload.correct[0]).text }; },
  truth({ questions }) { const q = questions.find(x => x.type === 'truefalse'); return q ? { kind: 'truth', text: q.payload.statement, correct: q.payload.correct, fixed: q.payload.correct ? '' : q.explanation.replace(/^Your file says: /, '') } : null; },
};
/* Not the same game twice in a part while another one can be made; order and pairs are the better ones, so they come first. */
function gameFor(ctx, used) {
  const kinds = ['order', 'pairs', 'sort', 'gap', 'truth']; const ranked = [...kinds].sort((a, b) => (used.get(a) || 0) - (used.get(b) || 0) || kinds.indexOf(a) - kinds.indexOf(b));
  for (const k of ranked) { if (['order', 'pairs', 'sort'].includes(k) && used.has(k)) continue; const game = GAMES[k](ctx); if (game) { used.set(k, (used.get(k) || 0) + 1); return game; } }
  return null;
}

// ───────── words that open their meaning
/* Text → strings and marks. Each word of the list is marked once a page, and never the word the page itself explains. */
function richer(words) {
  const rows = words.map((w, i) => ({ i, re: new RegExp(`(?<![\\p{L}\\p{N}-])${w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(?<=\p{L}{3})s$/iu, '')}(?:e?s)?(?![\\p{L}\\p{N}-])`, 'iu'), size: w.word.length })).sort((a, b) => b.size - a.size);
  return (text, { seen, key = '' }) => {
    const hits = []; const free = (a, b) => hits.every(h => b <= h.at || a >= h.at + h.t.length);
    if (key) { const m = new RegExp(`(?<![\\p{L}\\p{N}])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').exec(text); if (m) hits.push({ at: m.index, t: m[0], k: true }); }
    for (const r of rows) {
      const m = r.re.exec(text); if (!m || !free(m.index, m.index + m[0].length)) continue;
      hits.push({ at: m.index, t: m[0], w: seen.has(r.i) ? null : r.i }); seen.add(r.i); // a word already opened or explained here stays plain, and so does "memory" inside "short-term memory"
    }
    const out = []; let at = 0; for (const h of hits.sort((a, b) => a.at - b.at)) { if (h.at > at) out.push(text.slice(at, h.at)); if (h.k) out.push({ k: h.t }); else if (h.w === null) out.push(h.t); else out.push({ w: h.w, t: h.t }); at = h.at + h.t.length; }
    if (at < text.length) out.push(text.slice(at)); return out.reduce((all, x) => { if (typeof x === 'string' && typeof all[all.length - 1] === 'string') all[all.length - 1] += x; else all.push(x); return all; }, []);
  };
}

/* The whole lesson. `topic` = { id, title, fileId }, `file` = the analysis (for the questions the games come from). */
function lessonFor({ topic, sections, file }) {
  const corpus = ` ${list(sections).flatMap(s => list(s.lines).map(l => l.text)).join(' \n ')}`; const title = cleanTitle(topic.title); const { ideas, goals, recap, line } = ideasOf(list(sections), title, corpus); if (!ideas.length) return { title, words: [], parts: [] };
  const seenWords = new Set();
  const facts = QM.factsOf(list(sections)); const loose = meaningsIn(facts, QM.termsOf({ sections: list(sections), keywords: file && file.keywords }, facts)); // words a sentence explains without "X is a …"
  const words = [...ideas.flatMap(wordsOf), ...loose].filter(w => { const k = keyOf(w.word); if (!k || seenWords.has(k)) return false; seenWords.add(k); return true; }).map(w => ({ word: w.word, meaning: brief(w.meaning), said: w.said ? norm(asShown(w.said)) : '' })).slice(0, 80);
  const rich = richer(words); const index = new Map(words.map((w, i) => [keyOf(w.word), i]));
  const explainedOn = texts => { const all = ` ${norm(texts.join(' '))} `; return words.flatMap((w, i) => (w.said && all.includes(` ${w.said} `) ? [i] : [])); }; // a sentence does not open the word it explains
  const questions = QM.questionsFor({ subjectId: 's', topic: { id: 'l', title, fileId: topic.fileId || 'f' }, file: file || { sections: [] } }).map(q => ({ ...q, said: norm(((q.source || [])[0] || {}).quote || '').slice(0, 60) }));
  const groups = partsOf(ideas); const whole = groups.length === 1;
  const parts = groups.map((own, n) => {
    const key = `p${QM.hash(own.map(i => i.raw).join('|') + (textsOf(own[0])[0] || '')).toString(36)}`; const name = whole ? title : partTitle(own, corpus);
    const wins = goalsOf(own, n === 0 && whole ? goals : [], corpus); const strict = own.flatMap(wordsOf); const has = new Set(strict.map(w => keyOf(w.word))); const ownWords = [...strict, ...explainedOn(own.flatMap(textsOf)).map(i => words[i]).filter(w => !has.has(keyOf(w.word)))];
    const told = file && file.enrichment && file.enrichment.overview ? QM.sentences(file.enrichment.overview)[0] : ''; const about = n === 0 ? line || (told && told.length <= 200 ? told : '') : '';
    const firstAt = new Map(); own.forEach((idea, i) => [...wordsOf(idea).map(w => index.get(keyOf(w.word))), ...explainedOn(textsOf(idea))].forEach(w => { if (w != null && !firstAt.has(w)) firstAt.set(w, i); }));
    const early = (q, at) => q.type === 'choice' && q.payload.options.some(o => (firstAt.get(index.get(keyOf(o.text))) || 0) > at); // it offers a word that is explained later
    const pages = [{ kind: 'start', title: name, line: about, goals: wins, ideas: own.length, words: ownWords.length }];
    const used = new Map(); let since = []; const asked = new Set(); let games = 0;
    own.forEach((idea, i) => {
      const seen = new Set([...wordsOf(idea).map(w => index.get(keyOf(w.word))).filter(x => x != null), ...explainedOn(textsOf(idea))]);
      const blocks = idea.blocks.map(({ whole: _w, word, ...b }) => ({ ...b, ...(b.text ? { text: rich(b.text, { seen, key: b.kind === 'lead' ? word : '' }) } : {}), ...(b.kind === 'points' || b.kind === 'steps' ? { items: b.items.map(t => rich(t, { seen })) } : {}) }));
      pages.push({ kind: 'idea', key: `i${QM.hash(textsOf(idea).join('|')).toString(36)}`, n: i + 1, title: idea.title, said: named(idea.title, corpus), of: idea.of, page: idea.page, more: idea.more > 0, blocks });
      since.push(idea); const left = own.length - 1 - i; const due = since.length >= 2 && left !== 1 ? true : left === 0;
      if (!due || games >= 4) return;
      const said = norm(since.flatMap(textsOf).join(' ')); const here = questions.filter(q => q.said.length > 12 && said.includes(q.said) && !asked.has(q.id) && !early(q, i));
      const game = gameFor({ ideas: since, words: [...since.flatMap(wordsOf), ...explainedOn(since.flatMap(textsOf)).map(i => words[i])], questions: here, seed: key + i }, used); if (!game) return;
      const q = here.find(x => (game.kind === 'gap' && x.type === 'choice' && x.prompt.includes(QM.GAP)) || (game.kind === 'truth' && x.type === 'truefalse')); if (q) for (const x of here) if (x.said === q.said) asked.add(x.id);
      pages.push(game); games += 1; since = [];
    });
    const cards = [...new Map(ownWords.map(w => [keyOf(w.word), { word: w.word, meaning: brief(w.meaning) }])).values()]; if (cards.length >= 2) pages.push({ kind: 'cards', cards: pick(cards, key, 6) });
    const firsts = own.filter(i => !i.more).map(pointOf).filter(Boolean); const points = (n === groups.length - 1 && recap.length ? recap.map(t => brief(t)) : firsts.length >= 2 ? firsts : own.flatMap(textsOf).map(t => brief(t))).slice(0, 4);
    if (points.length >= 2) pages.push({ kind: 'back', title: name, points });
    pages.push({ kind: 'end', title: name, goals: wins, ideas: own.length, words: cards.length, games });
    return { key, title: name, ideas: own.length, texts: own.flatMap(textsOf), pages: scenesFor(pages) };
  });
  return { title, words: words.map(({ said: _said, ...w }) => w), parts };
}

/* The words of an idea page as one text, for the model that says it more plainly. */
function plainText(page) {
  const flat = t => (Array.isArray(t) ? t.map(x => (typeof x === 'string' ? x : x.k || x.t)).join('') : t || ''); const stop = t => (/[.!?]$/.test(t) ? t : `${t}.`);
  return page.blocks.map(b => (b.items ? b.items.map(i => (i.word ? stop(`${i.word}: ${i.meaning}`) : stop(flat(i)))).join(' ') : b.kind === 'why' ? stop(`${b.what} because ${b.because}`) : stop(flat(b.text)))).join(' ');
}

module.exports = { plainText, lessonFor, wordIn, reasonIn, unitsOf, PART };
