'use strict';
/* How well a question bank is filled (ADR-021), as HTML strings: every topic has a slot for each question a skill asks for. A filled slot is
   a question, a slot with a border waits for the student's check, an empty one is missing. The numbers come from question-plan.js; the same
   is said in words, so nothing depends on color alone. Loaded by the renderer (window.PerflwQuestionShelf) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./benchmarks'), require('./question-plan'));
  else root.PerflwQuestionShelf = factory(root.PerflwBenchmarks, root.PerflwQuestionPlan);
})(globalThis, function (BM, QP) {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* skill = { name, have, waiting, want }; `fresh`: how many of them were just made, so they can drop in. */
  function slots(skill, fresh = 0) {
    const laid = Math.min(skill.want, skill.have); const wait = Math.min(skill.want - laid, skill.waiting); const from = laid - Math.min(laid, fresh);
    return `<span class="qs-slots" aria-hidden="true">${Array.from({ length: skill.want }, (_, i) => `<i class="${i < laid ? `on${i >= from ? ' fresh' : ''}` : i < laid + wait ? 'wait' : ''}"></i>`).join('')}</span>`;
  }
  const said = s => `${s.have >= s.want ? BM.plural(s.have, 'question') : `${s.have} of ${s.want} questions`}${s.waiting ? `, ${s.waiting} to check` : ''}`;

  /* Topics down, skills across. Every field shows its questions when it is pressed. */
  function table(plan, { topicId = '', skill = '', fresh = new Map() } = {}) {
    const names = QP.SKILLS.map(k => BM.SKILLS[k]);
    return `<div class="qs-table" role="group" aria-label="Questions by topic and skill"><div class="qs-row qs-heads" aria-hidden="true"><span></span>${names.map(n => `<span>${n}</span>`).join('')}</div>
      ${plan.topics.map(t => `<div class="qs-row"><span class="qs-topic" title="${esc(t.title)}">${esc(t.title)}</span>${t.skills.map(s => { const on = topicId === t.topicId && skill === s.name;
        return `<button class="qs-cell${on ? ' on' : ''}${s.missing ? ' short' : ''}" type="button" data-qz="bank-cell" data-id="${esc(t.topicId)}" data-skill="${s.name}" aria-pressed="${on}" aria-label="${esc(`${t.title}, ${s.name}: ${said(s)}`)}">${slots(s, fresh.get(`${t.topicId}:${s.name}`) || 0)}<span class="qs-n">${s.have}</span></button>`; }).join('')}</div>`).join('')}</div>`;
  }
  const key = '<p class="qs-key" aria-hidden="true"><span><i class="on"></i>Ready</span><span><i class="wait"></i>Waiting for your check</span><span><i></i>Missing</span></p>';
  /* The panel of the Question bank. Closed once nothing is missing, so that it does not stand in the way. */
  function panel(plan, options = {}) {
    if (!plan.topics.length) return '';
    return `<details class="qs-panel" data-qs-panel${options.open == null ? (plan.missing ? ' open' : '') : options.open ? ' open' : ''}><summary><span class="qs-say">${esc(QP.say(plan))}</span></summary>${table(plan, options)}${key}</details>`;
  }

  return Object.freeze({ slots, said, table, panel });
});
