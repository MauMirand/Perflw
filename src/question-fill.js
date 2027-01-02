'use strict';
/* The one button that fills the question bank (ADR-021), on the Question bank and on Benchmarks. First the files: question-maker.js makes
   what the skills and the final exam lack, at once and without AI. Then, for what the files could not give, the AI writer; its drafts wait
   for the student's check (ADR-007). While it works the button reads "Skewing." → "Skewing.." → "Skewing..." (owner, 2026-11-27).
   learning-quiz.js passes what this file needs of the page. */
(function () {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const BM = window.PerflwBenchmarks; const QP = window.PerflwQuestionPlan; const QS = window.PerflwQuestionShelf;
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
      const busy = running(S); const name = text || (planOf(S).toMake ? 'Make questions' : 'Make more questions'); const why = `Makes what is missing from your files${S.ai.available ? ', then writes the rest with AI for you to check' : ''}`;
      return `<button class="btn ${main ? 'qz-go' : 'btn-quiet'} qz-gen${busy ? ' running' : ''}" type="button" data-qz="fill"${topicId ? ` data-id="${esc(topicId)}"` : ''} aria-busy="${busy}"${busy ? ' disabled' : ''} title="${esc(why)}"><span class="qz-gen-spark" aria-hidden="true"></span><span data-qz-gen-label>${busy ? label(S) : esc(name)}</span></button>`;
    }
    const at = g => {
      if (!g.count) return `Writing with AI, topic ${g.i} of ${g.total}: ${g.topic}. You can keep working.`;
      const n = g.saved.length - g.had; const left = n ? Math.max(1, Math.round((Date.now() - g.since) / n * (g.count - n) / 60000)) : 0; // from how long the last ones took on this computer
      return `Writing question ${Math.min(n + 1, g.count)} of ${g.count} about ${g.topic}. ${left ? `About ${BM.plural(left, 'minute')} left. ` : ''}You can keep working.`;
    };
    /* What the last press did, on the page it was pressed on. */
    function banner(S) {
      const g = S.gen; if (!g || g.mode !== S.mode) return '';
      const made = g.made ? `<strong>${BM.plural(g.made, 'new question')}</strong> from your files.` : '';
      if (g.running) return `<p class="qz-gen-status" role="status">${made ? `${made} ` : ''}<span data-qz-gen-status>${g.total ? esc(at(g)) : 'Reading your files…'}</span>${g.total ? ` ${action('ai-stop', g.stop ? 'Stopping…' : 'Stop', true)}` : ''}</p>`;
      const left = S.allQuestions.filter(q => g.saved.includes(q.id) && q.review === 'unreviewed').length; const lines = [];
      if (g.error) lines.push(esc(g.error));
      if (g.waiting) lines.push(`${g.waiting === 1 ? 'One file is' : `${g.waiting} files are`} still being read. Try again in a moment.`);
      if (g.short && !g.error) lines.push(`${made || left ? 'For' : 'Your files hold no more questions. For'} the ${g.short === 1 ? 'one' : g.short} still missing, ${S.ai.available ? 'add a file or write your own' : `turn on AI in Settings or write your own`}.`);
      if (g.bare.length) lines.push(`${esc(BM.and(g.bare.length > 3 ? [...g.bare.slice(0, 2), `${g.bare.length - 2} more`] : g.bare))} ${g.bare.length === 1 ? 'has' : 'have'} no file yet. Add one and Perflw makes ${g.bare.length === 1 ? 'its' : 'their'} questions.`);
      if (g.stop && !left) lines.push('Stopped.');
      if (g.alone && !left && !lines.length) lines.push('No question was good enough this time. Press Write them again, and other parts of your file are tried.');
      if (!made && !left && !lines.length) lines.push('Your files hold no more questions. Add a file, or write your own.');
      const text = [made, left ? `<strong>${left} written with AI</strong>, waiting for your check.` : '', ...lines].filter(Boolean).join(' ');
      return `<div class="qz-gen-done" role="status"><span>${text}</span>${left ? `<span class="qz-row">${action('bank-review', left === 1 ? 'Check it' : 'Check them', true)}${left > 1 ? action('ai-approve-all', `Approve all ${left}`, true) : ''}</span>` : ''}</div>`;
    }
    function dots(S) {
      clearInterval(S.genTick);
      S.genTick = setInterval(() => { if (!running(S)) { clearInterval(S.genTick); return; } S.gen.dots = (S.gen.dots % 3) + 1; const el = host(S); if (el) el.querySelectorAll('[data-qz-gen-label]').forEach(x => { x.textContent = label(S); }); }, 420);
    }
    /* How many of a topic's skill are new, for the slots that drop in: 'topic:skill' → n. */
    const freshOf = (S, ids) => { const out = new Map(); const own = new Set(ids); for (const q of S.allQuestions) if (own.has(q.id)) { const k = `${q.topicId}:${q.dimension}`; out.set(k, (out.get(k) || 0) + 1); } return out; };
    const showAt = (S, g) => { const line = host(S) && host(S).querySelector('[data-qz-gen-status]'); if (line) line.textContent = at(g); };
    /* The AI's part for one topic. A larger model is asked for one at a time, each saved at once, so that Stop loses nothing
       (ADR-032); a smaller one gets the whole order in one request. → how many it gave */
    async function ask(S, g, { topicId, skills, count }) {
      const order = { subjectId: S.subjectId, topicId };
      g.had = g.saved.length; g.count = S.ai.whole ? count : 0; g.since = Date.now(); showAt(S, g);
      const take = got => { g.saved.push(...got.saved.map(q => q.id)); return got; };
      if (!S.ai.whole) return take(await D().questionsGenerate({ ...order, types: [...new Set(skills.flatMap(name => TYPES[name]))], dimensions: skills, count })).saved.length;
      const open = [...skills]; const given = () => g.saved.length - g.had;
      for (let turn = 0; given() < count && open.length && turn < count * 2 && !g.stop; turn += 1) {
        const skill = open[turn % open.length]; const got = take(await D().questionsGenerate({ ...order, types: TYPES[skill].filter(t => t !== 'explain'), dimensions: [skill], count: 1 }));
        if (!got.saved.length && got.exhausted) open.splice(open.indexOf(skill), 1); // nothing left in the file for this skill
        showAt(S, g);
      }
      return given();
    }
    const begin = (S, more = {}) => { S.gen = { running: true, mode: S.mode, dots: 1, made: 0, saved: [], had: 0, count: 0, i: 0, total: 0, topic: '', short: 0, bare: [], waiting: 0, error: '', stop: false, ...more }; S.fresh = new Map(); dots(S); return S.gen; };
    async function end(S, g) {
      g.running = false; clearInterval(S.genTick); if (g.saved.length) await refresh(S);
      if (S.mode === g.mode) paint(S);
      const n = g.made + g.saved.length; const text = n ? `${BM.plural(n, 'new question')}${g.saved.length ? `, ${g.saved.length} to check` : ''}.` : g.stop ? 'Stopped.' : 'No new questions this time.'; toast(text, { later: true }); say(text);
    }
    /* Only the AI, for one topic. A model that can is asked for what the files' own words cannot give: understanding and application. */
    const lookAgain = async S => { if (S.ai.available) S.ai = await D().aiStatus().catch(() => S.ai); }; // is there room for the larger model now?
    async function write(S, topicId, count) {
      if (running(S)) return; const topic = S.topics.find(t => String(t.id) === String(topicId)); if (!topic) return;
      await lookAgain(S); if (running(S)) return;
      const g = begin(S, { alone: true, i: 1, total: 1, topic: topic.title, count: S.ai.whole ? count : 0, since: Date.now() }); paint(S); say('Writing questions with AI.');
      try { await ask(S, g, { topicId: topic.id, skills: S.ai.whole ? ['understanding', 'application'] : ['understanding', 'application', 'recall'], count }); } catch (error) { if (!g.stop) g.error = error.message; }
      await end(S, g);
    }
    function stop(S) { const g = S.gen; if (!running(S) || g.stop) return; g.stop = true; if (S.mode === g.mode) paint(S); D().questionsStop().catch(() => {}); }
    async function run(S, topicId = '') {
      if (running(S)) return;
      if (S.mode === 'bank' && S.shelfOpen == null && planOf(S).missing) S.shelfOpen = true; // stays open, so that the new ones are seen dropping in
      const g = begin(S); paint(S); say('Making questions.');
      try {
        const out = await D().questionsFill({ subjectId: S.subjectId, topicId: topicId || undefined }); g.made = out.made.length; g.waiting = out.waiting;
        g.bare = out.left.filter(t => !t.file && !t.notes).map(t => t.title); g.short = out.left.filter(t => t.notes || t.file && t.file !== 'pending').reduce((n, t) => n + t.count, 0);
        if (out.left.length) await lookAgain(S);
        const todo = S.ai.available ? out.left.filter(t => t.notes || t.file === 'ready') : []; g.total = todo.length; if (todo.length) { g.i = 1; g.topic = todo[0].title; }
        if (g.made) { await refresh(S); S.fresh = freshOf(S, out.made); if (S.mode === g.mode) paint(S); S.fresh = new Map(); if (window.PerflwSound) window.PerflwSound.play('flow'); }
        for (const [i, t] of todo.entries()) {
          g.i = i + 1; g.topic = t.title;
          for (const { name, count } of t.skills) { if (g.stop) break; g.short -= Math.min(count, await ask(S, g, { topicId: t.topicId, skills: [name], count })); } // one skill at a time, so that each gets as many as it lacks
        }
      } catch (error) { if (!g.stop) g.error = error.message; }
      await end(S, g);
    }
    return { planOf, button, banner, run, write, stop, panel: (S, options) => QS.panel(planOf(S), { ...options, fresh: S.fresh || new Map() }), slots: (S, topicId, name) => { const row = planOf(S).topics.find(t => t.topicId === String(topicId)); const s = row && row.skills.find(x => x.name === name); return s ? { html: QS.slots(s, (S.fresh || new Map()).get(`${row.topicId}:${name}`) || 0), text: QS.said(s) } : null; } };
  }
  window.PerflwQuestionFill = { create };
})();
