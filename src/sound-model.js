'use strict';
/* The sounds of the app as notes (ADR-016). Pure: names in, notes out; sound.js plays them. They are made on this computer, so there are
   no files and no licenses.

   A note: { at, f, to, dur, gain, voice }. `at` and `dur` in seconds, `f` in Hz (`to`: where it glides), gain 0 to 1.
   Voices: 'mallet' (a wooden bar, bright and short), 'soft' (the same with a cloth over it), 'tick' (a fingertip), 'air' (a breath),
   'thud' (something heavy lands). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwSoundModel = factory();
})(globalThis, function () {
  const LEVELS = Object.freeze({ off: 0, quiet: 0.4, normal: 1 });
  const C4 = 261.63; const up = steps => C4 * 2 ** (steps / 12); // halftones above middle C
  const LADDER = [12, 14, 16, 19, 21, 24, 26, 28]; // five notes that always fit together; answers in a row climb it
  const note = (at, f, dur, gain, voice = 'mallet', to = f) => ({ at, f, to, dur, gain, voice });

  const SOUNDS = {
    // Neutral: something was pressed, a page changed, a box was ticked, the next question came.
    tap: () => [note(0, 620, 0.05, 0.42, 'tick', 440)],
    page: () => [note(0, up(7), 0.09, 0.11, 'soft'), note(0.045, up(12), 0.12, 0.11, 'soft')],
    on: () => [note(0, up(16), 0.1, 0.14), note(0.06, up(21), 0.18, 0.15)],
    off: () => [note(0, up(14), 0.1, 0.13, 'soft'), note(0.06, up(9), 0.14, 0.13, 'soft')],
    flow: () => [note(0, 480, 0.2, 0.2, 'air', 1700)],
    // Answers. Right answers in a row climb; a wrong one is low and soft, never a buzzer.
    right: ({ row = 1 } = {}) => { const n = Math.max(0, Math.min(5, row - 1)); return [note(0, up(LADDER[n]), 0.26, 0.26), note(0.075, up(LADDER[n + 2]), 0.42, 0.3)]; },
    wrong: () => [note(0, up(-3), 0.24, 0.3, 'soft'), note(0.12, up(-7), 0.4, 0.3, 'soft')],
    // The end of a round.
    win: ({ level = false } = {}) => [[0, 12], [0.09, 16], [0.18, 19], [0.3, 24]].map(([at, s]) => note(at, up(s), 0.55, 0.27))
      .concat([[0.46, 16], [0.46, 19], [0.46, 24]].map(([at, s]) => note(at, up(s), 1.1, 0.15)), level ? [[0.62, 31], [0.7, 36]].map(([at, s]) => note(at, up(s), 0.7, 0.09)) : []),
    done: () => [note(0, up(12), 0.4, 0.2), note(0.11, up(19), 0.6, 0.2)],
    // Brick by brick (bricks.js): it falls, it lands, it closes up to its neighbour, the wall stands.
    fall: () => [note(0, 260, 1.45, 0.36, 'air', 1500)],
    land: () => [note(0, 190, 0.42, 0.7, 'thud', 58), note(0, up(-10), 0.2, 0.3, 'soft'), note(0, 520, 0.13, 0.5, 'air', 170)],
    snug: () => [note(0, 940, 0.05, 0.42, 'tick', 620), note(0.01, up(24), 0.3, 0.17)],
    built: () => [[0, 12, 0.2], [0.1, 19, 0.2], [0.2, 24, 0.2], [0.34, 28, 0.13]].map(([at, s, g]) => note(at, up(s), 1.1, g)),
    // The labs (ADR-041): what the things on the table sound like. Short and dry, because they come often.
    notch: () => [note(0, 760, 0.045, 0.2, 'tick', 600)],
    coin: () => [note(0, up(28), 0.1, 0.1), note(0.05, up(33), 0.3, 0.13)],
    flip: () => [note(0, 320, 0.05, 0.42, 'tick', 200), note(0.03, 1100, 0.04, 0.2, 'tick', 800)],
    pop: () => [note(0, 420, 0.07, 0.34, 'tick', 900)],
    glow: () => [note(0, up(12), 0.3, 0.12, 'soft'), note(0.08, up(19), 0.55, 0.14, 'soft')],
    short: () => [note(0, 210, 0.3, 0.55, 'thud', 60), note(0, 2400, 0.16, 0.2, 'air', 500)],
    react: () => [note(0, 380, 0.9, 0.24, 'air', 2200), note(0.95, up(7), 0.5, 0.1, 'soft'), note(1.0, up(16), 0.5, 0.09, 'soft')],
    step: () => [note(0, 300, 0.05, 0.26, 'tick', 210)],
    turn: () => [note(0, 560, 0.045, 0.16, 'tick', 760)],
    star: () => [note(0, up(24), 0.14, 0.14), note(0.06, up(31), 0.34, 0.15)],
    bump: () => [note(0, 170, 0.2, 0.45, 'thud', 75)],
    print: () => [0, 0.03, 0.06, 0.09].map((at, i) => note(at, 980 - (i % 2) * 160, 0.04, 0.13, 'tick', 760)),
    // A bar is as high as it sounds, so a sorted row is a scale.
    bar: ({ row = 1 } = {}) => [note(0, up(LADDER[Math.max(0, Math.min(7, row - 1))] - 5), 0.16, 0.15)],
    // A class that claps: many short bursts, close together at first.
    applause: () => Array.from({ length: 26 }, (_, i) => note(0.02 + (i / 26) ** 1.25 * 1.3 + ((i * 7) % 5) * 0.008, 1000 + ((i * 37) % 9) * 110, 0.05, 0.24 - i * 0.006, 'air', 800 + ((i * 53) % 7) * 90)),
    lose: () => [[0, 7, 0.32], [0.17, 4, 0.32], [0.36, 0, 0.8]].map(([at, s, dur]) => note(at, up(s), dur, 0.28, 'soft')),
  };
  const NAMES = Object.freeze(Object.keys(SOUNDS));
  const notes = (name, options) => (SOUNDS[name] ? SOUNDS[name](options) : []);
  /* A take is one sound as it is recorded. Only a few change with their options: `right` and `bar` climb, `win` is longer with a new level. */
  const ROWS = { right: 6, bar: 8 };
  const takeOf = (name, { row = 1, level = false } = {}) => (ROWS[name] ? `${name}${Math.max(1, Math.min(ROWS[name], row))}` : name === 'win' && level ? 'win+' : name);
  const TAKES = Object.freeze(NAMES.flatMap(name => (ROWS[name] ? Array.from({ length: ROWS[name] }, (_, i) => ({ row: i + 1 })) : name === 'win' ? [{}, { level: true }] : [{}]).map(options => ({ key: takeOf(name, options), name, options }))));
  const levelOf = value => (value in LEVELS ? LEVELS[value] : LEVELS.normal);
  const lengthOf = list => list.reduce((end, n) => Math.max(end, n.at + n.dur), 0);
  /* How a round went: at least 80% right wins, less than half loses. A round too short to say is only done. */
  const outcome = (right, total) => (total < 3 ? 'done' : right >= total * 0.8 ? 'win' : right < total * 0.5 ? 'lose' : 'done');
  return { LEVELS, NAMES, TAKES, takeOf, notes, levelOf, lengthOf, outcome };
});
