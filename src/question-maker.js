'use strict';
/* Question maker (ADR-015): questions for the learning rounds, made from a file's analysis without AI. Pure: no I/O, no clock,
   no chance. The same file gives the same questions with the same ids, so making them again adds nothing twice.

   Input: `topic` = { id, title, fileId }, `file` = { sections: [{ number, title, description, keyPoints[], page }], mainPoints[], keywords[] }.
   Output: questions shaped for `validateQuestion` (origin 'template'), each with the sentence it came from as its source.

   Every question asks about a sentence of the student's own file, and the right answer is what the file says:
   - gap: a sentence with one word (or number) missing, and words of the same file to choose from;
   - truth: a sentence as it is, or with one word exchanged for another word of the file;
   - meaning: "Gene is a stretch of DNA …" asked as "What does gene mean?" or the other way round;
   - about: which of four sentences is about a part of the file;
   - match: words and their meanings, or parts and what they say;
   - teach: explain a part in your own words, with its points as the list to check against. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./question-templates'));
  else root.PerflwQuestionMaker = factory(root.PerflwQuestionTemplates);
})(globalThis, function (TPL) {
  const GAP = '_____';
  const list = v => (Array.isArray(v) ? v : []);
  const squash = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  const clip = (text, max) => { const s = squash(text); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };
  const safe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

  /* A stable number for a text: ids and every choice that would otherwise need chance come from it. */
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const mixed = (rows, seed, of = String) => rows.map(row => ({ row, k: hash(`${seed}:${of(row)}`) })).sort((a, b) => a.k - b.k).map(x => x.row);

  /* "alleles" and "allele" are one word here; so are "Punnett square" and "Punnett squares". */
  const stem = word => { const w = word.toLowerCase(); return w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/(sses|shes|ches|xes)$/, m => m.slice(0, -2)).replace(/([^s])s$/, '$1') : w; };
  const words = text => String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  const known = new Map(); // a text → its words, since the same sentences are compared many times
  function stems(text) {
    if (!known.has(text)) { if (known.size > 6000) known.clear(); known.set(text, new Set(words(text).map(stem))); }
    return known.get(text);
  }
  const shares = (a, b) => { const x = stems(a); return [...stems(b)].some(s => x.has(s) && !COMMON.has(s)); };

  const COMMON = new Set(('a an the this that these those it its they them their there here he she we you i one two three four five some any each every both many more most much few '
    + 'other another same such own no not only very also just than then so and or but nor if as at by for from in into of off on onto out over to under up with without about after before '
    + 'between during through is are was were be been being am do does did done has have had having can could may might must shall should will would what when where which who whom whose why how '
    + 'page slide section chapter part figure table example examples note notes unit lesson topic subject file document thing things way ways kind kinds type types number numbers people time '
    + 'use used using make makes made get gets give gives given take takes show shows shown called mean means include includes including first second third new old good different important').split(/\s+/));

  /* The sentences of a file that can carry a question, each with its section. */
  const ABBR = /\b(e\.g|i\.e|etc|vs|fig|no|dr|mr|mrs|ms|st|prof|inc|ltd|approx|ca|cf|al)\.$/i;
  function sentences(text) {
    const out = []; let cur = '';
    for (const piece of squash(text).split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"“(])/u)) {
      cur = cur ? `${cur} ${piece}` : piece;
      if (ABBR.test(cur)) continue;
      out.push(cur); cur = '';
    }
    if (cur) out.push(cur);
    return out;
  }
  const cleanTitle = title => squash(title).replace(/^\s*(\d+(\.\d+)*|[ivxlc]+)[.):]?\s+(?=\S)/i, '');
  const UNTOLD = /^(it|its|they|their|this|that|these|those|he|she|his|her|here|there|such|both|each|one|another)\b/i; // a sentence that needs the one before it
  function usable(text) {
    const n = words(text).length; if (!TPL.isWhole(text)) return false;
    return !/^(how|why|what|when|where|who|which)\b/i.test(text) && text.length >= 24 && text.length <= 230 && n >= 5 && n <= 38 && !/\?\s*$/.test(text) && !/https?:|www\.|@|…$/.test(text)
      && !/^(see|refer|click|note|source|references?|copyright)\b/i.test(text) && (text.match(/[^\p{L}\p{N}\s.,;:'’"“”()%-]/gu) || []).length <= 4;
  }
  function factsOf(sections) {
    const out = []; const seen = new Set();
    list(sections).forEach((section, at) => {
      if (!section) return;
      for (const text of [...sentences(section.description), ...list(section.keyPoints).flatMap(sentences)]) {
        const clean = TPL.tidy(text); const key = words(clean).join(' ');
        if (!usable(clean) || seen.has(key)) continue;
        seen.add(key); out.push({ text: clean, section, at });
      }
    });
    return out;
  }

  /* "X is Y": the word and its meaning. A pronoun or a whole clause as X is not a word to learn. */
  const NOT_A_WORD = /^(it|this|that|these|those|they|there|here|he|she|we|you|i|one|what|which|who|when|where|if|as|in|on|at|for|with|by|from|because|although|while|since|each|every|all|some|many|most|both|only|another|such|its|their|his|her|our|your|my|no|not)\b/i;
  /* After a bare "is" or "are" a meaning names a thing: "a …", "the …", "two of …", or "folds of …", "proteins that …". */
  const NAMING = /^(an?|the|any|one|two|three|all|every|each|part|what|when|how|where|anything|something)\b|^(?![\p{L}-]*(able|ible|ous|ful|less|ed|ing|ic|ical|ive|er|est|ant|ent)\s)[\p{L}-]+(\s[\p{L}-]+){0,3}\s(of|that|which|who|whose|where|made|used|with|for|in|between|from)\b/iu;
  function definitionOf(text, { told = false } = {}) { // told: for reading, where a meaning may use the word itself
    const m = /^(?:(?:an?|the)\s+)?([\p{L}\p{N}][\p{L}\p{N}'’\- ]{1,48}?)\s+(is defined as|are defined as|is known as|are known as|is called|are called|refers to|means|is|are)\s+(.{12,170})$/iu.exec(text.replace(/[.!]+$/, ''));
    if (!m) return null;
    const word = squash(m[1]); const meaning = squash(m[3]);
    if (NOT_A_WORD.test(word) || words(word).length > 4 || words(word).every(w => COMMON.has(w)) || words(meaning).length < 3 || /^(not|also|very|often|usually|always|never|only|called|used|found|made|known|enough|important)\b/i.test(meaning)) return null;
    if (!told && shares(word, meaning)) return null; // the meaning would give the word away
    if (/^(is|are)$/i.test(m[2]) && !NAMING.test(meaning)) return null; // "Metals are malleable because …" says something about metals, not what they are
    return { word, meaning: cap(meaning), plural: /^are/i.test(m[2]) };
  }

  /* A name inside a sentence: one to three words with a capital ("Pugad Lawin"). Months and days are no names to learn. */
  const NAME = /(?<=[\p{Ll},;:] )(\p{Lu}[\p{L}'’-]{2,}(?: \p{Lu}[\p{L}'’-]{2,}){0,2})/gu;
  const TIME = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
  /* The words a gap may ask for: the file's keywords, the names of its parts and every word it defines, each written as the file
     writes it inside a sentence ("Britain", "NADPH", "allele"). */
  function termsOf(file, facts) {
    const all = `\n${facts.map(f => f.text).join('\n')}`; const found = new Map();
    const hits = term => { if (!found.has(term)) found.set(term, [...all.matchAll(finder(term))].map(m => ({ first: all[m.index - 1] === '\n', text: m[0] }))); return found.get(term); };
    const out = new Map();
    const written = t => { const inside = hits(t).filter(h => !h.first).map(h => h.text); return inside.find(x => /^\p{Ll}/u.test(x)) || inside[0] || (/^\p{Lu}{2,}/u.test(t) ? t : t.toLowerCase()); };
    const add = raw => {
      const t = squash(raw).replace(/^(an?|the)\s+/i, ''); const parts = words(t);
      if (!t || t.length < 3 || t.length > 40 || parts.length > 3 || !/\p{L}/u.test(t)) return;
      if (parts.every(w => COMMON.has(w) || w.length < 3)) return;
      const key = parts.map(stem).join(' '); if (!out.has(key)) out.set(key, t);
    };
    for (const f of facts) { const d = definitionOf(f.text); if (d) add(d.word); }
    for (const s of list(file.sections)) if (s && s.title && !TPL.isGeneric(s.title)) { const t = cleanTitle(s.title); if (words(t).length <= 3 && !/^overview$/i.test(t)) add(t); if (/\sand\s/i.test(t)) t.split(/\s+and\s+/i).forEach(add); }
    for (const k of list(file.keywords)) add(k);
    for (const f of facts) for (const m of f.text.matchAll(NAME)) if (!TIME.test(m[1])) add(m[1]);
    // "punnett" is no word of its own when it only stands in "Punnett square"; a word the sentences never use teaches nothing.
    const keys = [...out.keys()];
    for (const k of keys) {
      const n = hits(out.get(k)).length; if (!n) { out.delete(k); continue; }
      if (!k.includes(' ') && keys.some(x => x !== k && out.has(x) && x.split(' ').length > 1 && x.split(' ').includes(k) && hits(out.get(x)).length >= n)) out.delete(k);
    }
    return [...new Map([...out.values()].map(written).map(t => [t.toLowerCase(), t])).values()];
  }
  const finders = new Map();
  function finder(term) {
    if (finders.size > 4000) finders.clear();
    if (!finders.has(term)) finders.set(term, finderOf(term));
    return finders.get(term);
  }
  const finderOf = term => new RegExp(`(?<![\\p{L}\\p{N}-])${term.split(/\s+/).map(w => safe(w.replace(/(?<=\p{L}{3})s$/iu, ''))).join('s?\\s+')}(?:e?s)?(?![\\p{L}\\p{N}-])`, 'giu');
  const plural = word => /[^s]s$/i.test(word);

  /* How well another word stands in for the right one: the same kind of word is harder to rule out. */
  function likeness(word, other) {
    const a = word.toLowerCase(); const b = other.toLowerCase();
    return (words(a).length === words(b).length ? 2 : 0) + (plural(a) === plural(b) ? 2 : 0) + (a.slice(-3) === b.slice(-3) ? 3 : a.slice(-2) === b.slice(-2) ? 1 : 0)
      - (/(ic|al|ent|ous|ive|ble)$/.test(b) && !/(ic|al|ent|ous|ive|ble)$/.test(a) ? 4 : 0) // "covalent" does not stand where "molecule" stood
      + (/^[aeiou]/.test(a) === /^[aeiou]/.test(b) ? 1 : 0) - (proper(other) !== proper(word) ? 3 : 0) - Math.min(3, Math.abs(a.length - b.length) / 4);
  }
  const proper = text => /^\p{Lu}/u.test(text);
  const shaped = (word, like) => { // the form that fits the place: plural like the right answer, a capital where it had one
    let w = word;
    if (plural(like) && !proper(w) && !plural(w) && /\p{L}$/u.test(w) && !/(ic|al|ive|ant|ent|ous|ing|ed|ness|ism|[aeiou])$/i.test(w)) w = /[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
    else if (!plural(like) && plural(w) && !proper(w) && /[^aiou]s$/i.test(w) && !/ics$/i.test(w)) w = /ies$/i.test(w) ? `${w.slice(0, -3)}y` : w.replace(/(?<=ss|sh|ch|x|z)es$|s$/i, '');
    return proper(like) ? cap(w) : w;
  };
  /* `word` stands first in its sentence, so its capital may only come from there; `plain` is how the file writes it elsewhere. */
  function standIns(word, sentence, terms, seed, count, plain = word) {
    const inside = stems(sentence);
    const pool = terms.filter(t => !shares(t, word) && !words(t).some(w => inside.has(stem(w)) && !COMMON.has(w)));
    return mixed(pool, seed).map(t => ({ t: shaped(t, word), n: likeness(plain, t) })).sort((a, b) => b.n - a.n).map(x => x.t)
      .filter((t, i, all) => t.toLowerCase() !== word.toLowerCase() && all.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i).slice(0, count);
  }

  /* The number of a sentence that can be asked for: a year, a percentage or a count of two digits and more. */
  const NUMBER = /(?<![\p{L}\p{N}.,/:-])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(%|\s?percent)?(?![\p{L}\p{N}/:-]|[.,]\d)/giu;
  function numberIn(text) {
    const all = [...text.matchAll(NUMBER)]; if (all.length !== 1) return null;
    const [whole, digits, unit] = all[0]; const value = Number(digits.replace(/,/g, '')); const year = !unit && /^\d{4}$/.test(digits) && value >= 1000 && value <= 2100;
    if (!year && !unit && value < 10) return null;
    const near = year ? [value - 10, value + 4, value + 12, value - 3, value + 25] : unit ? [value / 2, value * 2, 100 - value, value + 10, value - 10] : [value * 2, value / 2, value + 10, value * 10, value - 5];
    const write = n => `${digits.includes(',') ? n.toLocaleString('en-US') : String(n)}${unit || ''}`;
    const others = [...new Set(near.map(n => (Number.isInteger(value) ? Math.round(n) : Math.round(n * 10) / 10)))].filter(n => n > 0 && n !== value && (!unit || n <= 100) && (!year || n <= 2100)).slice(0, 3).map(write);
    return others.length >= 2 ? { at: all[0].index, text: whole, others } : null;
  }

  /* The place in a sentence a gap goes to: the longest word of the file in it that stands there once. */
  function gapIn(text, terms) {
    let best = null;
    for (const term of terms) {
      const hits = [...text.matchAll(finder(term))]; if (hits.length !== 1) continue;
      const [found] = hits[0]; const rest = text.slice(0, hits[0].index) + text.slice(hits[0].index + found.length);
      if (shares(found, rest)) continue;
      const score = words(found).length * 10 + found.length - (hits[0].index === 0 ? 4 : 0);
      if (!best || score > best.score) best = { at: hits[0].index, text: found, plain: hits[0].index === 0 ? term : found, score };
    }
    return best;
  }
  /* "a" or "an" before the gap would tell which word fits. */
  const unarticled = (before, answers) => {
    const m = /(^|\s)(an?)\s+$/i.exec(before); if (!m) return before;
    return new Set(answers.map(a => /^[aeiou]/i.test(a))).size === 1 ? before : `${before.slice(0, m.index + m[1].length)}${m[2].charAt(0)}(n) `;
  };

  // ───────── one function per kind of question; each gives null when the sentence does not carry it
  const choice = (answer, others, seed) => { const texts = mixed([answer, ...others], seed); return { options: texts.map((text, i) => ({ id: 'abcdef'[i], text })), correct: ['abcdef'[texts.indexOf(answer)]], multiple: false }; };
  function gap(fact, terms) {
    const number = numberIn(fact.text); const spot = number || gapIn(fact.text, terms); if (!spot) return null;
    const others = number ? number.others : standIns(spot.text, fact.text, terms, fact.text, 3, spot.plain); if (others.length < 2) return null;
    const before = unarticled(fact.text.slice(0, spot.at), [spot.text, ...others]);
    return { type: 'choice', dimension: 'recall', difficulty: 2, prompt: `${before}${GAP}${fact.text.slice(spot.at + spot.text.length)}`, explanation: '', payload: choice(spot.text, others, fact.text) };
  }
  function truth(fact, terms) {
    const base = { type: 'truefalse', dimension: 'recognition', difficulty: 1, prompt: 'True or false, going by your file?' };
    const number = numberIn(fact.text); const spot = number || gapIn(fact.text, terms);
    const other = !spot ? null : number ? number.others[0] : standIns(spot.text, fact.text, terms, `${fact.text}?`, 1, spot.plain)[0];
    if (hash(`${fact.text}#`) % 2 && other) {
      const before = fact.text.slice(0, spot.at).replace(/(^|\s)(an?)(\s+)$/i, (_, a, art, b) => `${a}${/^[aeiou]/i.test(other) ? `${art.charAt(0)}n` : art.charAt(0)}${b}`);
      return { ...base, explanation: `Your file says: ${fact.text}`, payload: { statement: `${before}${other}${fact.text.slice(spot.at + spot.text.length)}`, correct: false, requireJustification: false } };
    }
    return { ...base, explanation: '', payload: { statement: fact.text, correct: true, requireJustification: false } };
  }
  function meaning(fact, defined, terms) {
    const own = definitionOf(fact.text); if (!own) return null;
    const name = terms.find(t => t.toLowerCase() === own.word.toLowerCase()) || own.word;
    const rest = mixed(defined.filter(d => !shares(d.word, own.word) && d.meaning !== own.meaning), fact.text, d => d.word).slice(0, 3); if (rest.length < 2) return null;
    if (hash(`${fact.text}=`) % 2) return { type: 'choice', dimension: 'recognition', difficulty: 2, prompt: `What ${own.plural ? 'do' : 'does'} “${own.word}” mean?`.replace(`“${own.word}”`, `“${name}”`), explanation: fact.text, payload: choice(clip(own.meaning, 200), rest.map(d => clip(d.meaning, 200)), fact.text) };
    return { type: 'choice', dimension: 'recall', difficulty: 2, prompt: `Which word has this meaning? ${own.meaning}.`, explanation: fact.text, payload: choice(cap(own.word), rest.map(d => cap(d.word)), fact.text) };
  }
  function about(fact, facts) {
    const title = cleanTitle(fact.section.title); if (TPL.isGeneric(fact.section.title) || /^(overview|introduction|summary|conclusion)$/i.test(title) || shares(title, fact.text)) return null;
    const seen = new Set([fact.at]);
    const others = mixed(facts.filter(f => !shares(title, f.text) && !shares(title, f.section.title)), fact.text, f => f.text).filter(f => !seen.has(f.at) && seen.add(f.at)).slice(0, 3);
    if (others.length < 2) return null;
    return { type: 'choice', dimension: 'recognition', difficulty: 3, prompt: `Which of these is about ${title}?`, explanation: '', payload: choice(clip(fact.text, 300), others.map(f => clip(f.text, 300)), fact.text) };
  }
  /* "A Punnett square shows every pair" beside "Punnett squares" needs no thought, so the part's own name leaves its text. */
  function nameless(title, text) {
    const m = new RegExp(`^(?:(?:an?|the)\\s+)?${finder(title).source}\\s+(?=\\p{L})`, 'iu').exec(text); const rest = m ? cap(text.slice(m[0].length)) : text;
    return shares(title, rest) ? '' : rest;
  }
  const PLAIN = /^(overview|introduction|summary|conclusion|.*\s(and|or|&|vs\.?|versus)\s.*)$/i; // "Genotype and phenotype" is two words, not one
  function match(topic, own) {
    const pairs = []; const add = (left, right, fact) => { if (right && pairs.length < 5 && !pairs.some(p => shares(p.left, left) || p.right === right)) pairs.push({ left: cap(left), right: clip(right.replace(/[.]$/, ''), 160), fact }); };
    for (const f of own) { const d = definitionOf(f.text); if (d) add(d.word, d.meaning, f); }
    for (const f of own) { const t = cleanTitle(f.section.title); if (!TPL.isGeneric(f.section.title) && !PLAIN.test(t) && !pairs.some(p => p.fact === f)) add(t, nameless(t, f.text), f); }
    if (pairs.length < 3) return null;
    return { type: 'matching', dimension: 'recognition', difficulty: 2, prompt: 'Match each word with what your file says about it.', explanation: '', facts: pairs.map(p => p.fact),
      payload: { left: pairs.map((p, i) => ({ id: `l${i}`, text: p.left })), right: pairs.map((p, i) => ({ id: `r${i}`, text: p.right })), pairs: pairs.map((_, i) => [`l${i}`, `r${i}`]) } };
  }
  /* "Teach it": one per part with two points or more, and the topic as a whole when it has few such parts. */
  function teach(topic, own) {
    const out = []; const ask = (name, facts) => ({ type: 'explain', dimension: 'understanding', difficulty: 3, prompt: `Explain ${name} as if you teach it to a friend.`, explanation: '', facts: facts.slice(0, 3),
      payload: { maxWords: 120, rubric: facts.slice(0, 4).map((f, i) => ({ id: `c${i}`, criterion: f.text, points: 1 })) } });
    const parts = new Map(); for (const f of own) parts.set(f.at, [...(parts.get(f.at) || []), f]);
    for (const facts of parts.values()) {
      const s = facts[0].section; const title = cleanTitle(s.title);
      if (facts.length >= 2 && !TPL.isGeneric(s.title) && !/^(overview|introduction|summary|conclusion)$/i.test(title)) out.push(ask(title, facts));
    }
    if (out.length < 2 && own.length >= 2) {
      const firsts = [...parts.values()].map(f => f[0]); const whole = firsts.length >= 2 ? firsts : own;
      if (!TPL.isGeneric(topic.title)) out.push(ask(cleanTitle(topic.title), whole));
    }
    return out.slice(0, 6);
  }

  /* A question of this module whose sentence would not be taken today: made before a rule above existed. */
  const isBroken = q => String(q.id).startsWith('mk-') && list(q.source).some(s => s.quote && !s.quote.endsWith('…') && (TPL.tidy(s.quote) !== s.quote || !usable(s.quote)));
  function sourceOf(fileId, fact) {
    const ref = { fileId, section: clip(fact.section.title, 200), quote: clip(fact.text, 300) };
    if (Number.isInteger(fact.section.page) && fact.section.page >= 1) ref.page = fact.section.page;
    return ref;
  }
  /* All questions one topic can give, in the order to use them: the parts take turns, and so do the kinds. */
  function questionsFor({ subjectId, topic, file }) {
    if (!topic || topic.id == null || !topic.fileId || !file) return [];
    let sections = TPL.sectionsOf(topic, file).filter(s => s && s.title);
    let facts = factsOf(sections); const all = factsOf(file.sections);
    if (!facts.length) { sections = [{ title: topic.title, keyPoints: list(file.mainPoints).map(p => squash(p).replace(/^[^:.]{2,60}:\s+/, '')) }]; facts = factsOf(sections); }
    const terms = termsOf(file, all.length ? all : facts);
    const defined = (all.length ? all : facts).map(f => definitionOf(f.text)).filter((d, i, rows) => d && rows.findIndex(x => x && shares(x.word, d.word)) === i);
    const out = []; const seen = new Set();
    const add = (kind, made, from) => {
      if (!made) return; const { facts: used, ...q } = made; const key = `${kind}:${q.payload.statement || q.prompt}`; if (seen.has(key)) return; seen.add(key);
      out.push({ ...q, id: `mk-${topic.id}-${kind}-${hash(`${from.map(f => f.text).join('|')}`).toString(36)}`, subjectId, topicId: topic.id, origin: 'template', review: 'approved', points: 1, source: (used || from).slice(0, 5).map(f => sourceOf(topic.fileId, f)) });
    };
    const kinds = [['gap', f => gap(f, terms)], ['truth', f => truth(f, terms)], ['meaning', f => meaning(f, defined, terms)], ['about', f => about(f, all.filter(x => !UNTOLD.test(x.text)))]];
    const told = facts.filter(f => !UNTOLD.test(f.text)); const played = told.length >= 3 ? told : facts;
    const lanes = new Map(); played.forEach(f => lanes.set(f.at, [...(lanes.get(f.at) || []), f]));
    const turns = []; const depth = Math.max(0, ...[...lanes.values()].map(l => l.length));
    for (let i = 0; i < depth; i += 1) for (const lane of lanes.values()) if (lane[i]) turns.push(lane[i]);
    const whole = match(topic, played);
    for (let step = 0; step < kinds.length; step += 1) {
      turns.forEach((f, i) => { const [kind, make] = kinds[(i + step) % kinds.length]; add(kind, make(f), [f]); });
      if (step === 0 && whole) add('match', whole, whole.facts);
    }
    for (const t of teach(topic, facts)) { const rubric = t.payload.rubric; if (rubric.length >= 2) add('teach', { ...t, points: undefined }, t.facts); }
    return out.map(q => (q.type === 'explain' ? { ...q, points: q.payload.rubric.length } : q));
  }

  return Object.freeze({ GAP, sentences, shares, usable, questionsFor, factsOf, definitionOf, termsOf, numberIn, isBroken, hash, mixed });
});
