'use strict';
/* The lines of a section → statements a question can be made from (ADR-028). A file does not only have whole sentences. It has lists under
   a line that ends in a colon, words with their meaning ("Validity – the degree to which …"), rows of a table, and half sentences on slides
   whose other half is the title. Each becomes one statement that can stand alone, in the words of the file:

     { text, raw, kind: 'sentence' }
     { text, raw, kind: 'term', word, meaning }     "Validity: the degree to which …"
     { text, raw, kind: 'list', lead, items, order } "The small intestine has three parts: duodenum, jejunum and ileum."
     { text, raw, kind: 'row', name, cells: [{ head, text }] }

   `raw` is the line as the file has it, `order`: the items follow each other (steps, stages). Main process only, pure. */
const TPL = require('./question-templates');
const { sentencesOf } = require('./sentence-ends');
const { squash, cap, bare, words, stem, verbOf, COMMON, NOUNISH } = require('./question-lexicon');

/* "[3]" and "(Reyes, 2018)" point to a source and say nothing about the subject. */
const CITED = /\s?\[\d+(?:[,–-]\s?\d+)*\]|\s\((?:see\s)?\p{Lu}[\p{L}'’.&, -]*,?\s(?:19|20)\d{2}[a-z]?(?:,\sp+\.\s?\d+)?\)/gu;
const uncited = text => squash(text.replace(CITED, ''));

// ───────── a title as the name of a thing
const NO_THING = new RegExp('^(overview|introduction|summary|conclusion|background|recap|definitions?|examples?|advantages|disadvantages|benefits|causes|challenges|characteristics|effects|features|functions|history'
  + '|importance|principles|problems|purposes?|reasons|results|roles?|solutions|tasks|tools|types|kinds|uses|key .*|main .*|common .*|general .*|other .*|case.*)$', 'i');
/* "Transport Layer" and "What is the marketing mix?" name something a half sentence below them can be about; "Why use layers?" does not. */
function thingOf(title) {
  const t = TPL.cleanTitle(title).replace(/\s*\([^)]*\)$/, ''); const m = /^what (?:is|are) (?:an?\s|the\s)?(.+?)\??$/i.exec(t); const name = m ? m[1] : t;
  if (TPL.isGeneric(title) || TPL.isAside(title) || NO_THING.test(name) || /[?:]|\s(and|or|vs\.?|versus|&)\s/i.test(name) || !m && /^(what|how|why|when|where|who)\b/i.test(name)) return '';
  return words(name).length <= 5 ? cap(name === name.toUpperCase() && /\s/.test(name) ? name.toLowerCase() : name) : '';
}

// ───────── words with their meaning
const NO_WORD = /^(notes?|examples?|remember|reminders?|important|warning|tip|hint|answer|question|source|figure|table|step|reference|and|or|but|the following|e\.g|i\.e|q|a|week|page|date|time|time limit|prepared by|instructor|name)\b\.?(\s\d+)?$/i;
const TERM_LINE = /^(["“']?[\p{L}\p{N}][^:.!?=]{0,58}?["”']?)\s*(?::|\s[–—-]{1,2})\s+(\S.{5,})$/u;
/* "Validity – the degree …" and "Validity: the degree …" → { word, meaning }. */
function termIn(text) {
  const m = TERM_LINE.exec(squash(text)); if (!m) return null; const word = m[1].replace(/^["“']|["”']$/g, '').trim(); const meaning = bare(m[2]);
  if (NO_WORD.test(word) || words(word).length > 5 || /^(it|this|these|they|there|if|when|because)\b/i.test(word) || /\b(is|are|was|were|has|have|include|includes)\b/i.test(word) || /:\s*$/.test(m[2])) return null;
  return words(meaning).length < 2 ? null : { word, meaning };
}
const ROW = /^([^:]{1,80}): ([^=;]{1,60} = [^;]+(?:; [^=;]{1,60} = [^;]+)*)$/;
function rowIn(text) {
  const m = ROW.exec(squash(text)); if (!m) return null;
  return { name: m[1], cells: m[2].split('; ').map(c => { const i = c.indexOf(' = '); return { head: c.slice(0, i), text: bare(c.slice(i + 3)) }; }) };
}

// ───────── half sentences
/* "Responsible for routing packets …", "Delivers data from one program to another", "Introduced by E. Jerome McCarthy in 1960". */
const NO_START = /^(is|are|was|were|has|have|can|could|may|must|will|also|introduced|invented|discovered|developed|founded|known|used|made|found|called|responsible|based|caused|located|composed|consists?|able|needed|considered|defined|written)\s/i;
/* "The amount of money customers pay", "Anything that can be offered": a thing without a verb of its own. */
const PLAIN_THING = /^(?:(?:two|three|one) or more (?:\p{L}+\s){1,3}?(?:that|which|who|connected|working|joined|\p{L}+ed|\p{L}+ing)\s|(anything|something|anyone|someone|set|sets|group|groups|series|activities|process|ability|study|collection|sum|total|part|parts|type|form|branch|unit|system|method|act|state|two or more|one or more)\s(of|that|which|who|where|used|by|to|in)\b)/iu;
function isHalf(text) {
  const [first = '', second = ''] = text.split(' '); if (NO_START.test(text) || /^(makes|gives|shows|uses|takes|gets|comes|goes|becomes|works|does|includes)\s/i.test(text)) return true; const verb = verbOf(first);
  return Boolean(verb && verb.form === 's' && !NOUNISH.has(verb.base)) || /^\p{Lu}\p{Ll}+s$/u.test(first) && !/(ss|us|is)$/.test(first) && /^(the|an?|its|their|all|every|each)$/.test(second) && Boolean(verb);
}
function isThing(text) {
  if (PLAIN_THING.test(text) || /^(how|where|what)\s[^?]+$/i.test(text)) return true;
  const m = /^(an?|the|any|one)\s((?:[\p{L}-]+\s){1,3}?)(of|that|which|who|whose|used|made|for|where)\s/iu.exec(text); if (!m) return false;
  return !words(m[2]).slice(1).some(w => verbOf(w) || /[^s]s$/.test(w) && /^an?$/i.test(m[1])) && !/^\p{L}+\s(is|are)\b/iu.test(text);
}

// ───────── "It is about 6 meters long"
const SUBJECT = /^((?:an?|the)\s)?([\p{L}][\p{L}\p{N}'’ -]{1,50}?)\s(is|are|was|were|has|have|contains?|\p{L}+s)\s/iu;
const manyOf = (name, verb) => (/^(is|was|has|contains)$/i.test(verb) ? false : /^(are|were|have|contain)$/i.test(verb) ? true : null);
/* The thing the sentence before was about takes the place of "It" or "They", when both are one or both are many. */
const DULL = /^(process|idea|reason|way|case|method|effect|means|period|time|result|change|theory|reaction|event|point|view|system|act|kind|type|law|rule|step|stage|practice|word|term|name|fact|problem|question|answer|difference|approach|situation|condition)s?$/i;
function named(text, before) {
  // "These plates move …" after "The lithosphere is broken into 15 plates"
  const these = /^(These|Those|This|That)\s(\p{L}+)\s(?=\p{Ll})/u.exec(text); if (these && before) { const w = these[2].toLowerCase(); return !DULL.test(w) && !COMMON.has(w) && !verbOf(w) && words(before).some(x => stem(x) === stem(w)) ? `The ${these[2]}${text.slice(these[0].length - 1)}` : ''; }
  const p = /^(It|They)\s(\p{Ll}+)\s/u.exec(text); const m = p && before && SUBJECT.exec(before); if (!m || /^(it|they|this|these|that|there|in|on|at|by|as|if|when|after|before|because|we|you|he|she)\b/i.test(before) || words(m[2]).length > 5) return '';
  if (/^(seems?|appears?|means?|takes?|follows?|happens?)$/.test(p[2]) || /\b(it|they)\b/i.test(text.slice(3)) || /,|\band\b/.test(m[2])) return '';
  const many = manyOf(m[2], m[3]); const wants = p[1] === 'They'; if (many !== null && many !== wants || many === null && wants) return '';
  return `${m[1] || ''}${m[2]}${text.slice(p[1].length)}`;
}

/* "Its elements are:" after "The four-fold test determines …" → "The elements of the four-fold test are:". */
function owned(lead, before) {
  const m = /^(?:its|their)\s(.{3,50}?)\s(are|include|is)(.{0,20}:)$/i.exec(lead); const of = m && before && SUBJECT.exec(before); if (!of) return lead;
  const [, art = '', name] = of; return words(name).length > 5 || /,/.test(name) ? lead : `The ${m[1]} of ${art.toLowerCase()}${name} ${m[2]}${m[3]}`;
}

// ───────── lists
const plainItem = text => squash(text).replace(/[;,.]?\s*(?:\b(?:and|or))?[;,.]?$/i, '').trim();
const itemName = text => plainItem(text).replace(/,\s(which|who|that|where|such as|e\.g\.)\b.*$|\sthat\s(is|are|was|were|has|have|must|can)\b.*$/i, '').replace(/\s\([^)]*\)$/, '');
/* An item that is the name of something, not a sentence. */
function isName(text) {
  const t = itemName(text); const n = words(t).length; const verb = verbOf(t.split(' ')[0]);
  return n >= 1 && n <= 8 && !/[.!?]\s|[:=]|\s[–—]\s/.test(t) && !/\b(is|are|was|were|has|have|had|can|could|shall|must|may|will|does|do|means|refers|if|when|because)\b/i.test(t)
    && !(verb && (verb.form === 's' && !NOUNISH.has(verb.base) || /^\S+\s(the|an?|your|each|every|all)\s/i.test(t))) && !words(t).slice(1).some(w => { const v = verbOf(w); return v && v.form === 's' && !NOUNISH.has(v.base); });
}
/* "the juridical tie, which binds the parties to the obligation" → a whole sentence. */
function relative(text) {
  const m = /^((?:an?\s|the\s)?[^,]{3,70}),\s(?:which|who)\s((?:is|are|can|must|may|has|have|\p{L}+s)\s.{8,})$/iu.exec(plainItem(text));
  return m && isName(m[1]) && words(m[1]).length <= 6 && !words(m[1]).slice(1).some(w => (verbOf(w) || {}).form === 's') ? `${cap(m[1])} ${m[2]}.` : '';
}
const titleLine = title => TPL.cleanTitle(title).replace(/\s*\([^)]*\)$|\?$/g, '');
const joined = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/* "80: HTTP", "Port 443: HTTPS": at least three pairs of a name and something short make a small table with one column. */
const PAIR = /^([^:=]{1,40}?)(?::|\s[–—=-])\s+(\S.{0,60})$/u;
function pairsIn(items, title) {
  const rows = items.map(t => PAIR.exec(plainItem(t))); if (rows.length < 3 || !rows.every(Boolean) || items.every(termIn) || rows.some(m => NO_WORD.test(m[1]))) return null;
  return rows.map(m => ({ name: m[1].trim(), cells: [{ head: title, text: m[2] }] }));
}

/* lines: [{ kind: 'p'|'li'|'sub', text }] of one section, title: its title. */
function statementsOf(lines, title) {
  const out = []; let head = title; let lead = ''; let run = []; let before = ''; let under = false; // under: `head` is a line inside the section
  const add = (kind, text, raw, more = {}) => { const t = squash(text); if (t) out.push({ kind, text: t, raw: squash(raw), ...more }); };
  function say(raw, listed = false) { // one sentence, term, row or half sentence
    if (/^\[\d+\]/.test(raw)) return; // a footnote
    const text = uncited(raw); const row = rowIn(text); if (row) { add('row', text, raw, row); return; }
    const term = termIn(text); if (term) { add('term', `${cap(term.word)}: ${term.meaning}.`, raw, term); before = ''; return; }
    const whole = listed && relative(text); if (whole) { add('sentence', whole, raw); before = whole; return; }
    const thing = /[.!?]$/.test(text) ? '' : thingOf(head);
    if (isHalf(text) || !/[.!?]$/.test(text) && isThing(text)) {
      if (!thing) { if (!isHalf(text)) add('sentence', text, raw); return; }
      const verb = /^(is|are|was|were|has|have|can|may|must|will|consists?)\s/i.exec(text); const many = /[^su]s$/.test(thing); // "are reports that …" below "Financial statements"
      if (verb ? /^(is|was|has|consists)$/i.test(verb[1]) && many || /^(are|were|have|consist)$/i.test(verb[1]) && !many : many && isHalf(text) && /^\S+s\s/.test(text)) return;
      if (verb) { add('sentence', `${thing} ${text.charAt(0).toLowerCase()}${text.slice(1)}`, raw, { half: true }); return; }
      if (isThing(text) && !out.some(s => s.word === thing)) add('term', `${thing}: ${bare(text)}.`, raw, { word: thing, meaning: bare(text) }); else add('sentence', `${thing}: ${text}`, raw, { half: true });
      return;
    }
    const own = named(text, before); add('sentence', own || text, raw); before = own || text;
  }
  function endRun() {
    const items = run.map(t => t.replace(/^\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)]\s+(?=\S)/, '')); run = [];
    const table = pairsIn(items, titleLine(bare(lead) || head)); if (table && titleLine(bare(lead) || head)) { table.forEach((r, i) => add('row', `${r.name}: ${r.cells[0].head} = ${r.cells[0].text}`, items[i], r)); lead = ''; return; } let caption = lead; lead = '';
    for (let i = 0; i < items.length; i += 1) {
      if (/:$/.test(items[i])) { caption = items[i]; continue; }
      let n = i; while (n < items.length && isName(items[n])) n += 1;
      const said = caption || (i === 0 && n === items.length ? head : ''); const names = items.slice(i, n); const ordered = TPL.ORDERED.test(`${caption} ${caption ? '' : head}`);
      if (said && names.length >= 2 && names.length <= 9 && !TPL.isAside(said) && !TPL.isGeneric(said)) {
        const list = names.map(itemName); const line = bare(uncited(said)); const from = !caption;
        add('list', `${from ? titleLine(line) : line}: ${joined(list)}.`, `${caption || `${titleLine(line)}:`} ${names.map(plainItem).join(', ')}`, { lead: from ? titleLine(line) : line, titled: from, items: list, order: ordered });
        names.forEach(t => { const whole = relative(t); if (whole) add('sentence', whole, t); }); i = n - 1; caption = ''; continue;
      }
      const terms = items.slice(i).map(t => termIn(uncited(t))); const upTo = terms.findIndex(t => !t); const some = upTo < 0 ? terms : terms.slice(0, upTo);
      if (i === 0 && some.length >= 3 && TPL.ORDERED.test(`${caption} ${head}`)) add('list', `${bare(caption) || TPL.cleanTitle(head)}: ${joined(some.map(t => t.word))}.`, items.slice(0, some.length).join(' '), { lead: bare(caption) || TPL.cleanTitle(head), titled: !caption, items: some.map(t => t.word), order: true });
      const named = bare(caption) || (under ? bare(head) : ''); const steps = i === 0 && named && items.length >= 3 && items.length <= 8 && TPL.ORDERED.test(named) && items.every(t => words(t).length <= 14 && !termIn(t));
      if (steps) { add('list', `${named}: ${joined(items.map(bare))}.`, `${named}: ${items.join(' ')}`, { lead: named, titled: !caption, items: items.map(bare), order: true, long: true }); return; }
      sentencesOf(items[i]).forEach(t => say(t, true)); caption = '';
    }
  }
  for (const line of lines) {
    const text = squash(line.text).replace(/^[•▪‣]\s*/, ''); if (!text) continue;
    if (line.kind === 'li') { run.push(text); before = run.length > 1 ? '' : before; continue; }
    if (run.length) endRun();
    const all = sentencesOf(text); const opens = line.kind === 'sub' && !/\b(is|are|includes?|has|have|consists?)\b/i.test(all[all.length - 1]); // "Steps in starting a company:" is a title, "Its elements are:" a sentence
    const last = line.kind === 'sub' || /:$/.test(all[all.length - 1]) ? all.pop() : ''; all.forEach(t => say(t));
    if (opens) { head = last; under = true; lead = ''; before = ''; } else lead = last && owned(`${bare(last)}:`, before);
  }
  if (run.length) endRun();
  return out;
}

const isWord = text => !NO_WORD.test(String(text || '').trim());
module.exports = { isWord, statementsOf, termIn, rowIn, thingOf, isThing, isHalf, named, uncited };
