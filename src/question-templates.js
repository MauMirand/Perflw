'use strict';
/* What is a section, a title and a sentence in a file's analysis (spec §4.8.2, LS-015). Used by the question maker (question-facts.js,
   question-kinds.js), the lessons and the AI writer. Pure: no I/O.

   A file = { sections: [{ number, title, description, keyPoints[], page }] }, a topic = { id, title }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwQuestionTemplates = factory();
})(globalThis, function () {

const norm = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const list = v => (Array.isArray(v) ? v : []);
const clip = (text, max) => { const s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };

/* A row of the subject's topics as sectionsOf wants it. `whole`: no other topic has its file, so all of the file is its own. An upload makes
   one topic with the name of the file, and slides often begin with a title slide of that name: it alone would leave nothing to learn. */
const topicOf = (row, rows) => ({ id: row.id, title: row.title, fileId: row.fileId, whole: Boolean(row.fileId) && !list(rows).some(r => r.id !== row.id && r.fileId === row.fileId) });

/* The sections that belong to a topic: of a file with several topics the section with the topic's title and everything below it (number
   prefix), else every section. */
function sectionsOf(topic, file) {
  const all = list(file && file.sections); if (topic.whole) return all;
  const own = all.find(s => norm(s.title) === norm(topic.title));
  if (!own || !own.number) return all;
  const prefix = `${own.number}.`;
  return all.filter(s => s === own || String(s.number || '').startsWith(prefix));
}

/* Text taken from slides is not always a sentence. Its beginning can be lost ("are reports that summarize …", "Shows the balance of …"),
   or it is a heading: in capitals, or with a capital on every long word and no full stop. */
const LOST = /^(?:is|are|was|were|be|been|has|have|had|can|could|may|might|will|would|must|shall|should|do|does|and|or|but|nor|so|than|that|which|who|whose|whom|of|to|for|from|with|by|as)\s|^\p{Ll}+\s+(?:the|an?|its|their)\s/u;
const NO_SUBJECT = /^(?!(?:unless|besides|towards|sometimes|perhaps|always|afterwards|regardless)\s)\p{L}+(?<![aisu])s\s+(?:the|an?)\s/iu;
function isHeading(text) {
  const letters = text.match(/\p{L}/gu) || []; if (letters.filter(l => /\p{Lu}/u.test(l)).length > letters.length * 0.6) return true;
  const long = text.match(/\p{L}{4,}/gu) || []; return !/[.!]["”)]?$/.test(text) && long.length >= 4 && long.every(w => /^\p{Lu}/u.test(w));
}
const isWhole = text => !LOST.test(text) && !NO_SUBJECT.test(text) && !isHeading(text);
/* A line without its bullet, and without a heading that runs into it: "STATEMENT OF CHANGES IN EQUITY The statement shows …". */
const SHOUT = /^(?:[\p{Lu}\d&'’,()–-]+[:.]?\s+){2,}(?=\p{Lu}\p{Ll}|An?\s+\p{Ll})/u;
function tidy(text) {
  const line = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().replace(/^[•\-–*]\s*/, ''); const head = SHOUT.exec(line);
  return head && /\p{Lu}{5}/u.test(head[0]) ? line.slice(head[0].length) : line;
}

/* "Slide 19", "Page 3", "Section 2.1", "Untitled": a title that names a place in the file, not an idea (owner, 2026-11-27). */
const GENERIC = /^\s*((slide|page|section|part|chapter|sheet|figure|item)\s*#?\s*[\d.]+[a-z]?|untitled( \w+)?|[\d.]+)\s*$/i;
const isGeneric = title => GENERIC.test(String(title || ''));
/* The idea a section is about: its title, or for a generic title the opening of its description (or first key point). */
function ideaOf(section) {
  if (!isGeneric(section.title)) return section.title;
  const text = String(section.description || list(section.keyPoints)[0] || '').replace(/^(this|the) (slide|page|section) (shows|explains|describes|covers|is about|discusses)\s*/i, '');
  const first = text.split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, '');
  return clip(first, 90);
}

/* Parts of a file that are about the file and not about its subject. */
const ASIDE = /^((learning |lesson |course |intended learning )?(objectives?|goals?|outcomes?|targets?)|what you will learn|references?( list)?|bibliography|works cited|sources|table of contents|contents|(?:(?:lesson|lecture|course|topic|session|class) )?(?:agenda|outline)|questions( and answers)?\??|any questions\??|q ?(&|and) ?a|thank you.*|acknowledge?ments?|about (me|the author).*|further reading|suggested readings?|homework|assignments?|(review|discussion|guide|study|practice) questions|check your (understanding|knowledge)|(self[- ]?)?(quiz|test|assessment|check)|activity|exercises?)$/i;
const isAside = title => ASIDE.test(cleanTitle(title));
/* "2.1 Punnett squares" and "IV. Punnett squares" → "Punnett squares", but "Civil war" and "C programming" stay as they are. */
const cleanTitle = title => clip(title, 200).replace(/^(?:chapter|unit|lesson|module|topic)\s+\d+\s*[:.–—-]\s*(?=\S)/i, '').replace(/^(?:\d+(?:\.\d+)*[.):]?|[IVXL]{1,5}[.):]|[A-Z][.)])\s+(?=\S)/, '');
/* What lists under such a title come in an order that matters. */
const ORDERED = /\b(steps?|stages?|phases?|procedure|sequence|how to|path of|process of|life ?cycle|in (this )?order|timeline|layers)\b/i;

return { ORDERED, isAside, cleanTitle, topicOf, sectionsOf, isGeneric, ideaOf, isWhole, tidy };
});
