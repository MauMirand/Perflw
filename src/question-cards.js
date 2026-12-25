'use strict';
/* The question bank as cards (ADR-020): every question is a box of its own, with the right answer on a slip that stands in the box's
   pocket. HTML strings from a question of the store; the buttons use the actions of learning-quiz.js (data-qz). Pure: no DOM.
   Loaded by the renderer (script tag → window.PerflwQuestionCards) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwQuestionCards = factory();
})(globalThis, function () {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = body => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const ICON = {
    choice: svg('<circle cx="4" cy="4.5" r="1.6"/><path d="M8.2 4.5H14M8.2 11.5H14"/><circle cx="4" cy="11.5" r="1.6" fill="currentColor"/>'), truefalse: svg('<path d="m2 5.4 2 2 3.6-4.2M9.4 9.4l4.2 4.2M13.6 9.4l-4.2 4.2"/>'),
    matching: svg('<circle cx="3.6" cy="4" r="1.6"/><circle cx="12.4" cy="12" r="1.6"/><path d="M5.2 4H8v8h2.8"/>'), explain: svg('<path d="M2.5 3.5h11v7.4H8L4.8 13.4v-2.5H2.5z"/>'), essay: svg('<path d="M3 13l.8-3L11 2.8l2.2 2.2L6 12.2z"/>'),
    check: svg('<path d="m3.5 8.4 3 3 6-6.8"/>'), edit: svg('<path d="M3 13l.8-3L11 2.8l2.2 2.2L6 12.2z"/>'), away: svg('<path d="M2.6 5.6h10.8v7.6H2.6zM2 2.8h12v2.8H2zM6.4 8.4h3.2"/>'), back: svg('<path d="M3 8a5 5 0 1 0 1.6-3.7M4.4 1.9v2.6H7"/>'),
    bin: svg('<path d="M3 4.4h10M6.2 4.2V2.6h3.6v1.6M4.4 4.6l.6 8.8h6l.6-8.8"/>'), file: svg('<path d="M4 2.5h5.2L12 5.3v8.2H4z"/><path d="M9 2.5v3h3"/>')
  };
  const TYPES = Object.freeze({ choice: 'Multiple choice', truefalse: 'True or false', matching: 'Matching', explain: 'Explain', essay: 'Essay' });
  const HARD = Object.freeze(['', 'Easy', 'Medium', 'Hard']);
  const cap = text => (text ? text[0].toUpperCase() + text.slice(1) : '');

  /* A true or false question whose prompt says nothing of its own ("True or false, going by your file?"): the statement is what it asks. */
  const asks = q => (q.type === 'truefalse' && q.payload && q.payload.statement && /^(is it )?true or false\b/i.test(String(q.prompt || '').trim()) ? q.payload.statement : q.prompt) || '';
  /* What stands on the slip, and the answers one could choose from. → { lines: [text], more: n, options: [{ text, right }] } */
  function answerOf(q) {
    const p = q.payload || {}; const none = { lines: [], more: 0, options: [] };
    if (q.type === 'truefalse') return { ...none, lines: [p.correct ? 'True' : 'False'] };
    if (q.type === 'choice') { const right = new Set(p.correct || []); const options = (p.options || []).map(o => ({ text: o.text, right: right.has(o.id) })); return { ...none, lines: options.filter(o => o.right).map(o => o.text), options }; }
    if (q.type === 'matching') {
      const name = (list, id) => ((list || []).find(x => x.id === id) || {}).text || ''; const pairs = (p.pairs || []).map(([l, r]) => `${name(p.left, l)}: ${name(p.right, r)}`);
      return { ...none, lines: pairs.slice(0, 2), more: Math.max(0, pairs.length - 2) };
    }
    if (p.modelAnswer) return { ...none, lines: [p.modelAnswer] };
    const rows = (p.rubric || []).map(r => r.criterion); return { ...none, lines: rows.slice(0, 2), more: Math.max(0, rows.length - 2) };
  }
  /* "_____" in a question is a blank to fill. */
  const asked = text => esc(text).replace(/_{3,}/g, '<i class="qp-blank" role="img" aria-label="blank"></i>');

  /* q: a question of the store. extra: { source: { text, file, page, quote } | null, confirm, draft }. */
  function card(q, { source = null, confirm = false, draft = false } = {}) {
    const id = esc(q.id); const { lines, more, options } = answerOf(q); const waits = !draft && q.review === 'unreviewed'; const out = q.status === 'retired'; const no = q.review === 'rejected';
    const tool = (action, icon, label, more = '') => `<button class="icon-btn qp-tool" type="button" data-qz="${action}" data-id="${id}" aria-label="${label}" title="${label}"${more}>${ICON[icon]}</button>`;
    const act = (action, label, quiet) => `<button class="btn btn-sm${quiet ? ' btn-ghost' : ''}" type="button" data-qz="${action}" data-id="${id}">${label}</button>`;
    const note = out ? 'Retired' : no ? 'Rejected' : draft ? '' : `${cap(q.dimension)}`;
    const tools = draft ? `${act('tpl-skip', 'Skip', true)}${act('tpl-accept', 'Add')}`
      : waits ? `${tool('edit', 'edit', 'Edit')}${act('q-reject', 'Reject', true)}${act('q-approve', 'Approve')}`
        : `${source && source.file ? tool('source', 'file', esc(`Open ${source.text}`), ` data-file="${esc(source.file)}" data-page="${esc(source.page)}" data-text="${esc(source.quote)}"`) : ''}${no ? act('q-approve', 'Approve instead', true) : ''}${tool('edit', 'edit', 'Edit')}${out ? tool('restore', 'back', 'Put back into the bank') : tool('retire', 'away', 'Retire')}${q.used ? '' : tool('delete', 'bin', 'Delete')}`;
    return `<li class="qz-q qp${out || no ? ' off' : ''}" data-id="${id}">
      <div class="qp-face"><p class="qp-top"><span class="qp-kind">${ICON[q.type] || ''}${esc(TYPES[q.type] || q.type)}</span>${waits ? '<span class="qp-new">Written by AI, check it</span>' : `<span class="qp-hard" data-n="${Number(q.difficulty) || 0}" role="img" aria-label="${HARD[q.difficulty] || ''}" title="${HARD[q.difficulty] || ''}"><i></i><i></i><i></i></span>`}</p>
        <p class="qz-q-prompt">${asked(asks(q))}</p>
        ${options.length ? `<ul class="qp-opts" aria-label="Answers to choose from">${options.map(o => `<li${o.right ? ' class="key"' : ''}>${esc(o.text)}</li>`).join('')}</ul>` : ''}</div>
      <div class="qp-pocket"><button class="qp-peek" type="button" data-qz="q-peek" data-id="${id}" aria-expanded="false" title="Show the answer"><span class="sr-only">Show the answer</span></button>
        <div class="qp-slip"${lines.length ? '' : ' hidden'}>${ICON.check}<div><span class="sr-only">${lines.length > 1 ? 'Answers: ' : 'Answer: '}</span>${lines.map(t => `<p class="qz-q-key">${esc(t)}</p>`).join('')}${more ? `<p class="qp-rest">and ${more} more</p>` : ''}</div></div>
        <div class="qp-front">${confirm ? `<span class="qp-note" role="alert">Delete it for good?</span><span class="qp-tools">${act('delete-no', 'Keep', true)}${act('delete-yes', 'Delete')}</span>` : `<span class="qp-note">${esc(note)}</span><span class="qp-tools">${tools}</span>`}</div></div></li>`;
  }

  /* Which questions the list shows. filter = { topicId, type, skill, show: '' in use | 'review' | 'retired' }. */
  function pick(questions, { topicId = '', type = '', skill = '', show = '' } = {}) {
    const inUse = q => q.status === 'active' && q.review !== 'rejected';
    return questions.filter(q => (!topicId || String(q.topicId) === String(topicId)) && (!type || q.type === type) && (!skill || q.dimension === skill) && (show === 'retired' ? !inUse(q) : show === 'review' ? inUse(q) && q.review === 'unreviewed' : inUse(q)));
  }
  /* The questions under the names of their topics, in the order of the topics. → [{ title, questions }] */
  function groups(questions, topics) {
    const by = new Map(); for (const q of questions) { const id = String(q.topicId); if (!by.has(id)) by.set(id, []); by.get(id).push(q); }
    const out = topics.filter(t => by.has(String(t.id))).map(t => ({ title: t.title, questions: by.get(String(t.id)) })); const known = new Set(topics.map(t => String(t.id)));
    const rest = questions.filter(q => !known.has(String(q.topicId))); if (rest.length) out.push({ title: 'No topic', questions: rest }); return out;
  }

  return Object.freeze({ card, asks, answerOf, pick, groups, TYPES });
});
