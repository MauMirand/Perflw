'use strict';
/* The one button that fills the question bank (ADR-021), on the Question bank and on Benchmarks. First the files: question-maker.js makes
   what the skills and the final exam lack, at once and without AI. Then, for what the files could not give, the AI writer; its drafts wait
   for the student's check (ADR-007). While it works the button reads "Skewing." → "Skewing.." → "Skewing..." (owner, 2026-11-27).
   learning-quiz.js passes what this file needs of the page. */
(function () {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const BM = window.PerflwBenchmarks; const QP = window.PerflwQuestionPlan; const QS = window.PerflwQuestionShelf; const QW = window.PerflwQuestionWriter;
  const D = () => window.learningData;
  /* Which kinds of question the AI writer uses for a skill. */
  const TYPES = { recognition: ['truefalse', 'choice'], recall: ['choice'], understanding: ['choice', 'explain'], application: ['choice'] };
  const plans = new WeakMap(); // the questions as last read → what is missing

  function create({ paint, say, host, toast, refresh, action }) {
    const planOf = S => { if (!plans.has(S.allQuestions)) plans.set(S.allQuestions, QP.planOf({ topics: S.topics, questions: S.allQuestions })); return plans.get(S.allQuestions); };
    const running = S => Boolean(S.gen && S.gen.running);
    const label = S => `Skewing${'.'.repeat(S.gen.dots || 1)}`;
    /* main: the page's one filled button. topicId: only that topic. */
    function button(S, { text = '', main = true, topicId = '' } = {}) {
      const busy = running(S); const name = text || (planOf(S).toMake ? 'Make questions' : 'Make more questions'); const why = `Makes what is missing from your files${QW.canWrite(S.ai) ? `, then ${QW.isOn(S.ai) ? QW.nameOf(S.ai) : 'AI'} writes the rest for you to check` : ''}`;
      return `<button class="btn ${main ? 'qz-go' : 'btn-quiet'} qz-gen${busy ? ' running' : ''}" type="button" data-qz="fill"${topicId ? ` data-id="${esc(topicId)}"` : ''} aria-busy="${busy}"${busy ? ' disabled' : ''} title="${esc(why)}"><span class="qz-gen-spark" aria-hidden="true"></span><span data-qz-gen-label>${busy ? label(S) : esc(name)}</span></button>`;
    }
    const at = g => `Writing with AI, topic ${g.i} of ${g.total}: ${g.topic}. You can keep working.`;
    /* What the last press did, on the page it was pressed on. */
    function banner(S) {
      const g = S.gen; if (!g || g.mode !== S.mode) return '';
      const made = g.made ? `<strong>${BM.plural(g.made, 'new question')}</strong> from your files.` : '';
      if (g.running) return `<p class="qz-gen-status" role="status">${made ? `${made} ` : ''}<span data-qz-gen-status>${g.total ? esc(at(g)) : 'Reading your files…'}</span></p>`;
      const left = S.allQuestions.filter(q => g.saved.includes(q.id) && q.review === 'unreviewed').length; const lines = [];
      if (g.error) lines.push(esc(g.error));
      if (g.waiting) lines.push(`${g.waiting === 1 ? 'One file is' : `${g.waiting} files are`} still being read. Try again in a moment.`);
      if (g.short && !g.error) lines.push(`${made || left ? 'For' : 'Your files hold no more questions. For'} the ${g.short === 1 ? 'one' : g.short} still missing, ${QW.canWrite(S.ai) ? 'add a file or write your own' : `turn on AI in Settings or write your own`}.`);
      if (g.bare.length) lines.push(`${esc(BM.and(g.bare.length > 3 ? [...g.bare.slice(0, 2), `${g.bare.length - 2} more`] : g.bare))} ${g.bare.length === 1 ? 'has' : 'have'} no file yet. Add one and Perflw makes ${g.bare.length === 1 ? 'its' : 'their'} questions.`);
      if (!made && !left && !lines.length) lines.push('Your files hold no more questions. Add a file, or write your own.');
      const text = [made, left ? `<strong>${left} written with AI</strong>, waiting for your check.` : '', ...lines].filter(Boolean).join(' ');
      return `<div class="qz-gen-done" role="status"><span>${text}</span>${left ? `<span class="qz-row">${action('ai-approve-all', `Approve all ${left}`)}${action('bank-review', 'Check them', true)}</span>` : ''}</div>`;
    }
    function dots(S) {
      clearInterval(S.genTick);
      S.genTick = setInterval(() => { if (!running(S)) { clearInterval(S.genTick); return; } S.gen.dots = (S.gen.dots % 3) + 1; const el = host(S); if (el) el.querySelectorAll('[data-qz-gen-label]').forEach(x => { x.textContent = label(S); }); }, 420);
    }
    /* How many of a topic's skill are new, for the slots that drop in: 'topic:skill' → n. */
    const freshOf = (S, ids) => { const out = new Map(); const own = new Set(ids); for (const q of S.allQuestions) if (own.has(q.id)) { const k = `${q.topicId}:${q.dimension}`; out.set(k, (out.get(k) || 0) + 1); } return out; };
    async function run(S, topicId = '') {
      if (running(S)) return;
      if (S.mode === 'bank' && S.shelfOpen == null && planOf(S).missing) S.shelfOpen = true; // stays open, so that the new ones are seen dropping in
      const g = S.gen = { running: true, mode: S.mode, dots: 1, made: 0, saved: [], i: 0, total: 0, topic: '', short: 0, bare: [], waiting: 0, error: '' }; S.fresh = new Map();
      dots(S); paint(S); say('Making questions.');
      try {
        const out = await D().questionsFill({ subjectId: S.subjectId, topicId: topicId || undefined }); g.made = out.made.length; g.waiting = out.waiting;
        g.bare = out.left.filter(t => !t.file && !t.notes).map(t => t.title); g.short = out.left.filter(t => t.notes || t.file && t.file !== 'pending').reduce((n, t) => n + t.count, 0);
        const todo = QW.canWrite(S.ai) ? out.left.filter(t => t.notes || t.file === 'ready') : []; g.total = todo.length; if (todo.length) { g.i = 1; g.topic = todo[0].title; }
        if (g.made) { await refresh(S); S.fresh = freshOf(S, out.made); if (S.mode === g.mode) paint(S); S.fresh = new Map(); if (window.PerflwSound) window.PerflwSound.play('flow'); }
        for (const [i, t] of todo.entries()) {
          g.i = i + 1; g.topic = t.title; const line = host(S) && host(S).querySelector('[data-qz-gen-status]'); if (line) line.textContent = at(g);
          if (QW.isOn(S.ai)) { // the cloud model writes the whole set of a topic at once
            const got = await D().questionsGenerate({ subjectId: S.subjectId, topicId: t.topicId, types: ['choice'], dimensions: t.skills.map(s => s.name), counts: Object.fromEntries(t.skills.map(s => [s.name, s.count])), count: t.count });
            g.saved.push(...got.saved.map(q => q.id)); g.short -= Math.min(t.count, got.saved.length); continue;
          }
          for (const { name, count } of t.skills) { // one skill at a time, so that each gets as many as it lacks
            const got = await D().questionsGenerate({ subjectId: S.subjectId, topicId: t.topicId, types: TYPES[name], dimensions: [name], count });
            g.saved.push(...got.saved.map(q => q.id)); g.short -= Math.min(count, got.saved.length);
          }
        }
      } catch (error) { g.error = error.message; }
      g.running = false; clearInterval(S.genTick); if (g.saved.length) await refresh(S);
      if (S.mode === g.mode) paint(S);
      const n = g.made + g.saved.length; const text = n ? `${BM.plural(n, 'new question')}${g.saved.length ? `, ${g.saved.length} to check` : ''}.` : 'No new questions this time.'; toast(text); say(text);
    }
    /* Questions that came another way (pasted from a chat): the same banner, with one press to approve them all. */
    const wrote = (S, ids) => { S.gen = { running: false, mode: 'bank', dots: 1, made: 0, saved: ids, i: 0, total: 0, topic: '', short: 0, bare: [], waiting: 0, error: '' }; };
    return { planOf, button, banner, run, wrote, panel: (S, options) => QS.panel(planOf(S), { ...options, fresh: S.fresh || new Map() }), slots: (S, topicId, name) => { const row = planOf(S).topics.find(t => t.topicId === String(topicId)); const s = row && row.skills.find(x => x.name === name); return s ? { html: QS.slots(s, (S.fresh || new Map()).get(`${row.topicId}:${name}`) || 0), text: QS.said(s) } : null; } };
  }
  window.PerflwQuestionFill = { create };
})();
