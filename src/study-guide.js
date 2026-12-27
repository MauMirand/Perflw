/* What the guide on the study page says (ADR-023): one of the two characters stands above the key points with one thing at a time.
   Pure: what is known about the open file and topic goes in, one message comes out. learning-guide.js draws it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwStudyGuide = factory();
})(globalThis, function () {
  'use strict';
  const WHERE = { diagnostic: 'your pre-test', final: 'your final exam', retention: 'your retention check' };
  const WRITTEN = ['explain', 'essay'];
  const one = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();

  /* The two halves under a missed question: what the student said and what is right. A written answer has no single right one, so it
     shows what belongs in it; a half with nothing to say is left out. */
  function answers(q) {
    const right = one(q.correctAnswer); const own = one(q.answer); const written = WRITTEN.includes(q.type);
    const mine = own && own === right ? { label: 'Right on the second try', text: '' } : q.dontKnow ? { label: 'You did not know', text: '' } : own ? { label: written ? 'You wrote' : 'You answered', text: own } : { label: 'You left it open', text: '' };
    return { mine, right: right ? { label: written ? 'What belongs in it' : 'Correct', text: right } : null };
  }

  const busy = (title, text) => ({ kind: 'busy', who: 'tell', move: 'read', title, text });
  /* a: the analysis of the file (learning-workflow.js), or null while it is not known. missed: the questions missed in this topic.
     at: which of them. closed: the student put them aside. won: one of them was just answered right. */
  function pick({ hasFile = true, analysis: a = null, missed = [], at = 0, closed = false, won = false } = {}) {
    if (!hasFile) return null;
    if (won) return { kind: 'won', who: 'ask', move: 'cheer', title: 'You got it this time', text: 'That question is off your list.' };
    if (missed.length && !closed) {
      const i = ((at % missed.length) + missed.length) % missed.length; const q = missed[i];
      return { kind: 'missed', who: 'ask', move: 'fetch', title: `You missed this in ${WHERE[q.kind] || 'practice'}`, text: one(q.prompt).replace(/_{5}\.?/, '…'), q, i, of: missed.length };
    }
    if (!a || a.status === 'pending') return busy('I am reading your file', 'The key points come in a moment.');
    if (a.status === 'failed' || a.status === 'error') return { kind: 'failed', who: 'ask', move: 'shrug', title: 'I could not read this file', text: one(a.error) || 'You can still read it here and write on it.' };
    if (a.images && a.images.reading) { const { done, total } = a.images.reading; return busy('I am reading the pictures', `Picture ${Math.min(done + 1, total)} of ${total}. New key points come when I am done.`); }
    if (a.empty && !(a.sections || []).some(s => s.number || s.keyPoints.length)) {
      const pictures = a.images && a.images.total > a.images.read;
      return { kind: 'empty', who: 'ask', move: 'shrug', title: pictures ? 'The text is in the pictures' : 'I found no text here', text: pictures ? 'I could not read them yet. You can still read the file and write on it.' : 'You can still read the file and write on it.' };
    }
    if (a.enrichment && a.enrichment.overview) return { kind: 'overview', who: 'tell', move: 'explain', title: 'In short', text: one(a.enrichment.overview), ai: true };
    return { kind: 'tip', who: 'tell', move: 'point', title: 'Worth remembering', text: 'Tap a point and I show you where it stands in the file.' };
  }

  /* "Commonwealth Period: The Rice Share Tenancy Act …" → a short name and the point itself. A sentence with a colon later on stays whole. */
  function pointParts(text) {
    const m = /^([\p{Lu}\p{N}][^:.!?]{0,48}): (?=\S)(.{12,})$/su.exec(String(text || ''));
    return m && m[1].split(/\s+/).length <= 7 ? { name: m[1], text: cells(m[2]) } : { name: '', text: String(text || '') };
  }
  /* A row of a table is kept as "Partnership: Owners = Two or more persons; Liability = Unlimited" (pdf-layout.js). For reading it is
     "Partnership. Owners: Two or more persons. Liability: Unlimited". */
  const CELLS = /^[^=;]{3,60} = [^;=]+(; [^=;]{3,60} = [^;=]+)*$/; // "F = ma" is a formula
  const cells = text => (CELLS.test(text) ? text.split('; ').map(c => c.replace(' = ', ': ')).join('. ') : text);
  function said(text) { const m = /^([^:]{1,80}): (.+)$/s.exec(one(text)); return m && CELLS.test(m[2]) ? `${m[1]}. ${cells(m[2])}` : one(text); }
  /* The sections worth a place in the list: not the outline of a presentation, its last "Questions?" or the references, and not a title page
     with nothing on it. */
  const ASIDE = /^((table of )?contents|(?:(?:lesson|lecture|course|topic|session|class) )?(?:agenda|outline)|references?( list)?|bibliography|works cited|sources|(any )?questions( and answers)?\??|thank you.*|acknowledge?ments?)$/i;
  function worth(sections) {
    const bare = s => !s.description && !(s.keyPoints || []).length && !(s.picture || []).length; const inside = (s, x) => s.number && String(x.number || '').startsWith(`${s.number}.`);
    const out = sections.filter((s, i) => (s.number || !bare(s)) && !ASIDE.test(one(s.title).replace(/^[\dIVX]+[.)]\s+/, '')) && !(i === 0 && bare(s) && !sections.every(bare) && !sections.some(x => inside(s, x))));
    return out.length ? out : sections;
  }
  return { pick, answers, pointParts, said, worth };
});
