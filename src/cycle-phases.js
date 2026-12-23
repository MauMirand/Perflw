'use strict';
/* The 13 stages of a learning cycle, shown as four phases: Prepare, Learn, Practice, Prove. The stages in the store do
   not change; this only says which phase a stage belongs to and what to do next in it. Pure logic: no DOM.
   Loaded by the renderer (script tag → window.PerflwCyclePhases) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwCyclePhases = factory();
})(globalThis, function () {
  const PHASES = Object.freeze([
    { id: 'prepare', label: 'Prepare', stages: ['material', 'pretest_setup', 'pretest', 'diagnostic'] },
    { id: 'learn', label: 'Learn', stages: ['targeted_notes', 'main_learning'] },
    { id: 'practice', label: 'Practice', stages: ['practice', 'mistake_analysis', 'supplementary', 'final_learning'] },
    { id: 'prove', label: 'Prove', stages: ['final_exam', 'report', 'retention'] }
  ].map(p => Object.freeze({ ...p, stages: Object.freeze(p.stages) })));
  /* What to do in each stage, in the words of the page. */
  const NEXT = Object.freeze({
    material: 'Add your files', pretest_setup: 'Choose the pre-test questions', pretest: 'Take the pre-test', diagnostic: 'See where you stand',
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
  return Object.freeze({ PHASES, NEXT, phaseOf, nextStep, phaseStates });
});
