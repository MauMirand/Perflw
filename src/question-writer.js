'use strict';
/* Who writes the questions, on the Question bank under "More ways to add" (ADR-029): the model on this computer, or Claude Opus 5.6 through
   the student's own Anthropic key. It stays off until it is chosen here, and what it costs and sends stands next to the choice.
   Pure: returns HTML. Loaded by the renderer (script tag → window.PerflwQuestionWriter) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.PerflwQuestionWriter = factory();
})(globalThis, function () {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const authorOf = ai => (ai && ai.author) || { on: '', choices: [] };
  const isOn = ai => Boolean(authorOf(ai).on);
  const canWrite = ai => Boolean(ai && ai.available) || isOn(ai);
  const nameOf = ai => { const a = authorOf(ai); const c = a.choices.find(x => x.connectionId === a.on); return c ? c.name : 'AI'; };
  const NOTE = 'It gets the text of the topic you choose. Anthropic charges your key, roughly 10 to 30 US cents for a whole file, and keeps requests for up to 30 days.';
  function section(ai, topics) {
    const a = authorOf(ai); const can = canWrite(ai); const why = can ? '' : (ai && ai.reason) || '';
    const lead = isOn(ai) ? 'It writes a set for the whole topic and checks its own answers. The drafts wait for your review.' : can ? 'Each draft quotes your file and waits for your review.' : why;
    const by = a.choices.length ? `<label class="qp-by"><span>Written by</span><select class="field" data-qz-author><option value="">The model on this computer</option>${a.choices.map(c => `<option value="${esc(c.connectionId)}"${c.connectionId === a.on ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>${isOn(ai) ? `<p class="qp-note">${NOTE}</p>` : ''}`
      : '<p class="qp-note">Claude Opus 5.6 writes the best questions. To use it, add your Anthropic key on the Agents page under LLM APIs.</p>';
    return `<section role="group" aria-label="Write questions with AI"><h2>With AI, for one topic</h2><p>${esc(lead)}</p>${by}<div class="qz-row"><select class="field" data-qz-ai-topic aria-label="Topic">${(topics || []).map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select><input class="field" data-qz-ai-count type="number" min="1" max="25" value="${isOn(ai) ? 12 : 25}" aria-label="How many"><button class="btn btn-quiet" type="button" data-qz="ai-generate"${can ? ' title="Drafts from your file, each quoting it; they wait for your review"' : ` disabled title="${esc(why)}"`}>Write them</button></div></section>`;
  }
  return Object.freeze({ isOn, canWrite, nameOf, section });
});
