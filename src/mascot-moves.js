'use strict';
/* How the two characters move (ADR-019). Pure: a movement is a few key moments, tracks() turns it into the keyframes of each part.

   A key moment: [when 0..1, { pose, mood, look, x, y, turn, wide, tall, step }]. Only what changes is written down.
     pose, mood, look   names from mascots.js        x, y   where the whole character is, in units of its drawing (200 wide)
     turn               degrees it leans, towards the other one     wide, tall   how far it is squeezed or stretched
     step               degrees the two legs swing
   The last moment is how it stays, and that is what the page shows at once when motion is reduced.

   Who may do what is in FOR; a model that directs a scene chooses from these names and can do nothing else. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mascots'));
  else root.PerflwMoves = factory(root.PerflwMascots);
})(globalThis, function (MC) {
  const squash = { wide: 1.07, tall: 0.9 }; const flat = { wide: 1, tall: 1 };
  const MOVES = Object.freeze({
    // ───────── the one who asks
    wonder: { ms: 900, keys: [[0, {}], [0.35, { pose: 'ask', mood: 'wonder', look: 'up', turn: -5 }], [0.65, { turn: 4 }], [1, { pose: 'ask', mood: 'wonder', look: 'up', turn: 0 }]] },
    think: { ms: 1500, keys: [[0, {}], [0.2, { pose: 'think', mood: 'wonder', look: 'up', turn: -4 }], [0.5, { look: 'out', turn: -6 }], [0.8, { look: 'up', turn: 3 }], [1, { pose: 'think', mood: 'wonder', look: 'up', turn: 0 }]] },
    scratch: { ms: 1300, keys: [[0, {}], [0.2, { pose: 'head', mood: 'oops', look: 'out', turn: 5 }], [0.35, { y: -2, turn: 7 }], [0.5, { y: 0, turn: 4 }], [0.65, { y: -2, turn: 7 }], [0.8, { y: 0, turn: 5, look: 'over' }], [1, { pose: 'head', mood: 'oops', look: 'over', turn: 3 }]] },
    look: { ms: 1300, keys: [[0, {}], [0.25, { pose: 'stand', look: 'out', turn: -4 }], [0.5, { look: 'up', turn: 0 }], [0.75, { look: 'over', turn: 5 }], [1, { pose: 'stand', look: 'over', turn: 0 }]] },
    lean: { ms: 900, keys: [[0, {}], [0.4, { pose: 'reach', mood: 'wonder', look: 'over', turn: 9, x: 8 }], [0.7, { turn: 7 }], [1, { pose: 'open', mood: 'wonder', look: 'over', turn: 4, x: 4 }]] },
    aha: { ms: 1000, keys: [[0, {}], [0.18, { pose: 'stand', ...squash, y: 4, mood: 'wonder' }], [0.42, { pose: 'cheer', mood: 'happy', y: -34, wide: 0.96, tall: 1.06 }], [0.64, { y: 0, ...squash }], [0.8, { y: -7, ...flat }], [1, { pose: 'cheer', mood: 'happy', y: 0 }]] },
    surprise: { ms: 800, keys: [[0, {}], [0.25, { pose: 'shrug', mood: 'wonder', look: 'front', x: -10, y: -16 }], [0.5, { y: 0, ...squash }], [0.7, flat], [1, { pose: 'shrug', mood: 'oops', look: 'over', x: -4 }]] },
    // ───────── the one who answers
    explain: { ms: 1700, keys: [[0, {}], [0.15, { pose: 'tell', mood: 'happy', y: -4 }], [0.3, { pose: 'open', mood: 'calm', y: 0, turn: 3 }], [0.48, { pose: 'tell', mood: 'happy', y: -4 }], [0.64, { pose: 'open', mood: 'wonder', y: 0, turn: -2 }], [0.82, { pose: 'tell', mood: 'happy', y: -3, turn: 2 }], [1, { pose: 'tell', mood: 'calm', y: 0, turn: 0 }]] },
    point: { ms: 1100, keys: [[0, {}], [0.25, { pose: 'point', mood: 'happy', turn: 7, x: 5 }], [0.45, { pose: 'open', turn: 2, x: 0 }], [0.65, { pose: 'point', turn: 7, x: 5 }], [1, { pose: 'point', mood: 'calm', turn: 3, x: 2 }]] },
    show: { ms: 900, keys: [[0, {}], [0.2, { pose: 'wait', ...squash }], [0.5, { pose: 'hold', mood: 'happy', y: -8, wide: 0.98, tall: 1.04 }], [0.7, { y: 0, wide: 1.03, tall: 0.97 }], [1, { pose: 'hold', mood: 'happy', ...flat, look: 'up' }]] },
    count: { ms: 1600, keys: [[0, {}], [0.15, { pose: 'up', mood: 'happy', y: -5 }], [0.28, { pose: 'hold', y: 0 }], [0.45, { pose: 'up', y: -5 }], [0.58, { pose: 'hold', y: 0 }], [0.75, { pose: 'up', y: -5 }], [1, { pose: 'up', mood: 'calm', y: 0 }]] },
    stop: { ms: 1000, keys: [[0, {}], [0.25, { pose: 'stop', mood: 'oops', look: 'over', turn: -6, x: -3 }], [0.5, { turn: -2 }], [0.7, { turn: -5 }], [1, { pose: 'stop', mood: 'sure', turn: 0, x: 0 }]] },
    wait: { ms: 1200, keys: [[0, {}], [0.25, { pose: 'wait', mood: 'calm', look: 'over', y: -3 }], [0.5, { y: 0, turn: -3 }], [0.75, { y: -3, turn: 3 }], [1, { pose: 'wait', mood: 'calm', look: 'over', y: 0, turn: 0 }]] },
    // ───────── both
    nod: { ms: 900, keys: [[0, {}], [0.2, { pose: 'stand', wide: 1.03, tall: 0.95, look: 'down' }], [0.4, { ...flat, look: 'over' }], [0.6, { wide: 1.03, tall: 0.95, look: 'down' }], [1, { pose: 'stand', mood: 'calm', ...flat, look: 'over' }]] },
    shake: { ms: 900, keys: [[0, {}], [0.2, { pose: 'hips', mood: 'oops', turn: -7, look: 'out' }], [0.42, { turn: 7, look: 'over' }], [0.62, { turn: -6, look: 'out' }], [0.82, { turn: 4, look: 'over' }], [1, { pose: 'hips', mood: 'oops', turn: 0, look: 'over' }]] },
    shrug: { ms: 900, keys: [[0, {}], [0.3, { pose: 'shrug', mood: 'oops', look: 'up', y: -5, wide: 0.98, tall: 1.03 }], [0.6, { turn: 4 }], [1, { pose: 'shrug', mood: 'wonder', look: 'over', y: 0, turn: 0, ...flat }]] },
    wave: { ms: 1300, keys: [[0, {}], [0.16, { pose: 'wave', mood: 'happy', y: -8 }], [0.32, { pose: 'wave2', y: 0 }], [0.48, { pose: 'wave' }], [0.64, { pose: 'wave2' }], [0.8, { pose: 'wave' }], [1, { pose: 'wave', mood: 'happy', y: 0 }]] },
    cheer: { ms: 1300, keys: [[0, {}], [0.1, { ...squash, mood: 'happy' }], [0.27, { pose: 'cheer', y: -30, wide: 0.97, tall: 1.05 }], [0.44, { pose: 'open', y: 0, ...squash }], [0.62, { pose: 'cheer', y: -24, wide: 0.98, tall: 1.04 }], [0.8, { y: 0, ...squash }], [1, { pose: 'cheer', mood: 'happy', ...flat }]] },
    clap: { ms: 1200, keys: [[0, {}], [0.15, { pose: 'open', mood: 'happy' }], [0.28, { pose: 'clap', y: -4 }], [0.42, { pose: 'open', y: 0 }], [0.55, { pose: 'clap', y: -4 }], [0.7, { pose: 'open', y: 0 }], [0.83, { pose: 'clap', y: -4 }], [1, { pose: 'open', mood: 'happy', y: 0 }]] },
    sway: { ms: 1800, keys: [[0, {}], [0.15, { pose: 'wave', mood: 'happy', turn: -9, x: -6 }], [0.35, { pose: 'cheer', turn: 9, x: 6, y: -5 }], [0.55, { pose: 'wave', turn: -9, x: -6, y: 0 }], [0.75, { pose: 'cheer', turn: 9, x: 6, y: -5 }], [1, { pose: 'cheer', mood: 'happy', turn: 0, x: 0, y: 0 }]] },
    enter: { ms: 1100, keys: [[0, { pose: 'walk', x: -170, step: 22 }], [0.2, { pose: 'walk2', x: -128, y: -7, step: -22 }], [0.4, { pose: 'walk', x: -84, y: 0, step: 22 }], [0.6, { pose: 'walk2', x: -42, y: -7, step: -22 }], [0.8, { pose: 'walk', x: 0, y: 0, step: 10 }], [1, { pose: 'stand', mood: 'calm', x: 0, y: 0, step: 0 }]] },
  });
  const NAMES = Object.freeze(Object.keys(MOVES));
  /* The movements that fit a role in a talk. The first ones are the plainest. */
  const FOR = Object.freeze({
    ask: Object.freeze(['wonder', 'think', 'look', 'lean', 'scratch', 'nod', 'shrug', 'aha', 'surprise', 'shake', 'cheer', 'clap', 'wave']),
    tell: Object.freeze(['explain', 'point', 'show', 'count', 'stop', 'nod', 'shake', 'shrug', 'wait', 'cheer', 'clap', 'wave']),
  });
  /* What a movement says, for the model that directs. The ones without a line here belong to the start, the end and the games
     (a cheer, a wave), or say that something is wrong, which a small model did where nothing was. */
  const MEANS = Object.freeze({
    ask: Object.freeze({ wonder: 'asks something new', think: 'a hard question', look: 'looks from one thing to the other', lean: 'curious, wants to hear more', scratch: 'confused', nod: 'understands', shrug: 'does not know', aha: 'suddenly gets it', surprise: 'did not expect that' }),
    tell: Object.freeze({ explain: 'explains an idea', point: 'points at the picture', show: 'gives an example', count: 'counts steps or numbers', stop: 'warns of a mistake', nod: 'says yes', wait: 'lets Round think' }),
  });
  const START = Object.freeze({ pose: 'stand', mood: 'calm', look: 'over', x: 0, y: 0, turn: 0, wide: 1, tall: 1, step: 0 });

  /* The key moments with everything filled in. `from`: the pose the character has now, so that no arm jumps. */
  function moments(name, from = {}) {
    const move = MOVES[name] || MOVES.nod; let now = { ...START, ...from }; return move.keys.map(([at, change]) => { now = { ...now, ...change }; return { at, ...now }; });
  }
  /* How it stays: what svg() of mascots.js needs. */
  function endOf(name) { const last = moments(name); const { pose, mood, look } = last[last.length - 1]; return { pose, mood, look }; }
  const n2 = v => Math.round(v * 1000) / 1000;
  /* tracks(): the keyframes of each part, for element.animate(): { ms, parts: { all, leg0, leg1, armFront, handFront, armBack, handBack, look, eyes, glad, smile, open, o, flat } }.
     A part that stays as it is has none. A face changes at once, everything else glides. */
  const tracks = (who, name, from = {}) => ({ ms: (MOVES[name] || MOVES.nod).ms, parts: partsOf(who, moments(name, from)) });
  /* A walk of `steps` steps; the page itself carries the character along. */
  function stride(who, steps, way = 1) {
    const all = [{ at: 0, ...START }]; for (let i = 1; i < steps * 2; i += 1) all.push({ ...START, at: i / (steps * 2), pose: i % 4 === 1 ? 'walk' : i % 4 === 3 ? 'walk2' : 'stand', look: way < 0 ? 'out' : 'over', y: i % 2 ? -6 : 0, turn: 4 * way, step: i % 2 ? (i % 4 === 1 ? 24 : -24) : 0 }); all.push({ ...START, at: 1 });
    return partsOf(who, all);
  }
  function partsOf(who, all) { const still = list => list.every(k => JSON.stringify({ ...k, offset: 0 }) === JSON.stringify({ ...list[0], offset: 0 })); const parts = {};
    const put = (part, make) => { const list = all.map(m => ({ offset: m.at, easing: 'ease-in-out', ...make(m) })); if (!still(list)) parts[part] = list; };
    put('all', m => ({ transform: `translate(${n2(m.x)}px, ${n2(m.y)}px) rotate(${n2(m.turn)}deg) scale(${n2(m.wide)}, ${n2(m.tall)})` })); put('leg0', m => ({ transform: `rotate(${n2(m.step)}deg)` })); put('leg1', m => ({ transform: `rotate(${n2(-m.step)}deg)` }));
    for (const side of ['front', 'back']) { const own = side === 'front' ? 'Front' : 'Back'; put(`arm${own}`, m => ({ d: `path("${MC.arm(who, side, m.pose)}")` })); put(`hand${own}`, m => { const [x, y] = MC.hand(who, side, m.pose); return { transform: `translate(${x}px, ${y}px)` }; }); }
    put('look', m => { const [x, y] = MC.lookAt(who, m.look); return { transform: `translate(${x}px, ${y}px)` }; });
    const face = (part, is) => { const list = all.map(m => ({ offset: m.at, opacity: is(m) ? 1 : 0, easing: 'steps(1, jump-end)' })); if (list.some(k => k.opacity !== list[0].opacity)) parts[part] = list; };
    face('eyes', m => m.mood !== 'happy'); face('glad', m => m.mood === 'happy'); for (const kind of MC.MOUTHS) face(kind, m => MC.mouthOf(m.mood) === kind);
    return parts;
  }
  return { MOVES, NAMES, FOR, MEANS, moments, endOf, tracks, stride, has: (who, name) => (FOR[who] || []).includes(name) };
});
