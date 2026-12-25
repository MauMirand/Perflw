'use strict';
/* The 13 stages of a learning cycle, shown as four phases: Prepare, Learn, Practice, Prove. The stages in the store do
   not change; this only says which phase a stage belongs to and what to do next in it. Pure logic: no DOM.
   Loaded by the renderer (script tag → window.PerflwCyclePhases) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwCyclePhases = factory();
})(globalThis, function () {
  const PHASES = Object.freeze([
    { id: 'prepare', label: 'Prepare', stages: ['material', 'pretest_setup', 'pretest'] },
    { id: 'learn', label: 'Learn', stages: ['diagnostic', 'targeted_notes', 'main_learning'] },
    { id: 'practice', label: 'Practice', stages: ['practice', 'mistake_analysis', 'supplementary', 'final_learning'] },
    { id: 'prove', label: 'Prove', stages: ['final_exam', 'report', 'retention'] }
  ].map(p => Object.freeze({ ...p, stages: Object.freeze(p.stages) })));
  /* What to do in each stage, in the words of the page. */
  const NEXT = Object.freeze({
    material: 'Add your files', pretest_setup: 'Choose the pre-test questions', pretest: 'Take the pre-test', diagnostic: 'Read about what you missed',
    targeted_notes: 'Read your targeted notes', main_learning: 'Study your weak topics',
    practice: 'Practice', mistake_analysis: 'Look at your mistakes', supplementary: 'Go over the extra material', final_learning: 'Review before the final exam',
    final_exam: 'Take the final exam', report: 'Read your report', retention: 'Check what you still know'
  });
  const phaseOf = stage => PHASES.find(p => p.stages.includes(stage)) || PHASES[0];
  const nextStep = stage => NEXT[stage] || NEXT.material;
  /* done / now / todo for each phase. No stage yet means nothing is done and Prepare is next; a finished cycle has all four done. */
  function phaseStates(stage, finished = false) {
    const at = PHASES.indexOf(phaseOf(stage));
    return PHASES.map((p, i) => ({ id: p.id, label: p.label, state: finished || i < at ? 'done' : i === at ? 'now' : 'todo' }));
  }
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  /* The four boxes on the subject page: a tick, one line of text, and what can be done from there. Only the phase the cycle is in
     has the main button; the phase after it may offer a quiet one, so a student is never held back.
     ctx = { stage, finished, topics, questions, open: { diagnostic, practice, final }, pre: { correct, total } | null, notes,
             mistakes, due, ready (a Review session is done), short (approved questions the exam still needs), final: { passed, percent } | null, retention: { eligible, on } | null }.
     → [{ id, label, state, text, action: { id, label } | null, quiet: boolean }] */
  function boxes(ctx) {
    const stage = ctx.stage || 'material'; const open = ctx.open || {};
    // Once the Review session is done, the final exam is what comes next, whatever stage was stored last.
    const at = ctx.ready && !ctx.final && stage === 'final_learning' ? 'final_exam' : stage;
    const states = phaseStates(at, ctx.finished);
    const act = (id, label) => ({ id, label });
    const say = {
      prepare(state) {
        if (ctx.pre) return { text: `Pre-test done, ${ctx.pre.correct} of ${ctx.pre.total}`, action: null };
        if (state === 'done') return { text: 'No pre-test taken', action: null };
        if (open.diagnostic) return { text: 'Your pre-test is not finished', action: act('diagnostic', 'Resume') };
        if (!ctx.topics) return { text: 'Add your files first', action: act('upload', 'Add files') };
        if (!ctx.questions) return { text: 'Write questions for the pre-test', action: act('bank', 'Add questions') };
        return { text: `${plural(ctx.questions, 'question')} ready`, action: act('diagnostic', 'Take pre-test') };
      },
      learn(state) {
        if (state === 'done') return { text: ctx.notes ? plural(ctx.notes, 'targeted note') : 'Studied', action: null };
        if (state === 'todo') return { text: 'Notes from your mistakes', action: null };
        if (stage === 'diagnostic' && ctx.mistakes && !ctx.notes) return { text: `From the ${ctx.mistakes === 1 ? 'one' : ctx.mistakes} you missed`, action: act('make-notes', 'Make notes') };
        if (stage !== 'main_learning' && ctx.notes) return { text: `Read ${plural(ctx.notes, 'targeted note')}`, action: act('notes', 'Start reading') };
        return { text: 'Study your weak topics', action: act('study', 'Study') };
      },
      practice(state) {
        if (open.practice && state !== 'done') return { text: 'Your practice is not finished', action: act('practice', 'Resume') };
        if (state === 'done') return { text: 'Practiced', action: null };
        const text = ctx.due ? `${plural(ctx.due, 'review')} due` : state === 'now' ? 'Your weak topics come first' : 'After your notes';
        return { text, action: ctx.questions ? act('practice', 'Practice') : null };
      },
      prove(state) {
        if (open.final) return { text: 'Your exam is not finished', action: act('final', 'Resume') };
        if (ctx.final && ctx.final.passed === false) return { text: `Not passed, ${ctx.final.percent}%`, action: act('final-results', 'See result') };
        if (ctx.final && state !== 'todo') {
          const passed = ctx.final.passed ? `Passed with ${ctx.final.percent}%` : `Final exam done, ${ctx.final.percent}%`;
          if (ctx.retention && ctx.retention.eligible && stage !== 'retention') return { text: 'See what you still know', action: act('retention', 'Retention check') };
          return { text: ctx.retention && ctx.retention.on && stage !== 'retention' ? `${passed}. Check again on ${ctx.retention.on}` : passed, action: act('final-results', 'See report') };
        }
        // Without a pre-test there is nothing to review against, so the exam is open once practice starts (D9). A test final moves
        // the cycle to its last stages too, while the real exam is still to come.
        const late = PHASES[2].stages.includes(stage) || PHASES[3].stages.includes(stage);
        if (ctx.ready || (!ctx.pre && late)) return ctx.short ? { text: `The exam needs ${plural(ctx.short, 'more question')}`, action: act('final', 'Test final') } : { text: 'The final exam is open', action: act('final', 'Set up exam') };
        return { text: late ? 'Opens after a Review session' : 'Final exam and report', action: late ? act('review', 'Start review') : null };
      },
    };
    const now = states.findIndex(p => p.state === 'now');
    return states.map((p, i) => {
      const box = say[p.id](p.state);
      const shown = p.state === 'now' || i === now + 1 || (p.id === 'prove' && (open.final || ctx.finished));
      return { ...p, text: box.text, action: shown ? box.action : null, quiet: p.state !== 'now' };
    });
  }
  return Object.freeze({ PHASES, NEXT, phaseOf, nextStep, phaseStates, boxes });
});
