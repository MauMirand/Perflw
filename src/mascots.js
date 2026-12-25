'use strict';
/* The two characters of the lessons (ADR-019): a round one that asks and a tall one that answers. They are the two halves of the logo,
   one in the subject's color and one in the color of the text, so they fit every theme. Drawn for Perflw: no files, no licenses.

   A character is built from parts that can move on their own: the whole, two legs, a back and a front arm with their hands, the look of
   the eyes, two kinds of eyes and four mouths. svg() draws it standing still; mascot-moves.js says how the parts move. Both face the
   middle, so the tall one is the mirrored one: "front" is always the side of the other character.

   What a hand holds is a small picture (pictograms.js), and each place has its own hat for the tall one. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pictograms'));
  else root.PerflwMascots = factory(root.PerflwPictograms);
})(globalThis, function (PG) {
  /* Hands, seen from the shoulders: front [x, y, bend], back [x, y, bend]. */
  const POSE = Object.freeze({
    stand: [[14, 46, 10], [-14, 46, -10]], ask: [[17, -14, 28], [-20, 42, -12]], think: [[-6, 2, 30], [-18, 42, -14]], tell: [[52, -22, 16], [-14, 40, -24]], point: [[60, -36, 6], [-14, 40, -24]], up: [[20, -62, 12], [-14, 40, -24]],
    hold: [[36, -50, 18], [-30, 30, -16]], cheer: [[34, -56, 14], [-34, -56, -14]], shrug: [[42, 2, 24], [-42, 2, -24]], wave: [[24, -60, 22], [-14, 44, -12]], wave2: [[48, -46, 18], [-14, 44, -12]], walk: [[34, 26, 12], [-32, 28, -12]], walk2: [[-10, 36, 12], [10, 36, -12]], wait: [[-18, 34, 26], [18, 36, -26]],
    open: [[46, -4, 18], [-40, 4, -18]], stop: [[48, -40, 30], [-24, 34, -20]], head: [[-14, -58, 34], [-18, 42, -14]], reach: [[64, -4, 8], [-26, 26, -18]], clap: [[-10, 8, 34], [14, 10, -34]], hips: [[4, 26, 34], [-4, 26, -34]],
  });
  const MOUTH = Object.freeze({ calm: 'smile', sure: 'smile', happy: 'open', wonder: 'o', oops: 'flat' });
  const LOOK = Object.freeze({ over: [0.9, -0.2], up: [0.5, -1], down: [0.6, 0.8], front: [0, 0], out: [-0.8, 0] });
  /* Where the parts sit: shoulders, eyes and mouth. */
  const BUILD = Object.freeze({
    ask: { front: [140, 138], back: [60, 136], eyes: [[86, 120], [122, 120]], r: 13, mouth: [104, 146], legs: [82, 118], hip: 172, top: 66 },
    tell: { front: [138, 128], back: [62, 128], eyes: [[84, 80], [118, 80]], r: 11, mouth: [101, 110], legs: [84, 116], hip: 178, top: 36 },
  });
  const whoOf = who => (who === 'tell' ? 'tell' : 'ask'); const poseOf = name => POSE[Object.hasOwn(POSE, name) ? name : 'stand']; const n2 = v => Math.round(v * 100) / 100;

  /* The line of an arm and the place of its hand; side 'front' or 'back'. */
  function hand(who, side, pose) { const [sx, sy] = BUILD[whoOf(who)][side]; const [x, y] = poseOf(pose)[side === 'front' ? 0 : 1]; return [sx + x, sy + y]; }
  function arm(who, side, pose) {
    const [sx, sy] = BUILD[whoOf(who)][side]; const [x, y, bend] = poseOf(pose)[side === 'front' ? 0 : 1]; const lift = Math.max(0, Math.min(1, (10 - y) / 20)); // an arm that goes up bends outwards
    return `M${sx} ${sy}Q${n2(sx + x / 2 + bend * (0.7 + 0.3 * lift))} ${n2(sy + y / 2 + 16 * lift)} ${sx + x} ${sy + y}`;
  }
  const lookAt = (who, look) => { const [x, y] = LOOK[look] || LOOK.over; const { r } = BUILD[whoOf(who)]; return [n2(x * r * 0.34), n2(y * r * 0.34)]; };

  const on = (name, now) => (name === now ? ' on' : '');
  function faceOf(who, mood, look) {
    const { eyes, r, mouth: [x, y] } = BUILD[who]; const kind = MOUTH[mood] || 'smile'; const glad = mood === 'happy'; const [lx, ly] = lookAt(who, look);
    return `<g class="eyes${glad ? '' : ' on'}"><g class="lids">${eyes.map(([ex, ey]) => `<ellipse class="white" cx="${ex}" cy="${ey}" rx="${r}" ry="${n2(r * 1.12)}"/>`).join('')}<g class="look" transform="translate(${lx} ${ly})">${eyes.map(([ex, ey]) => `<circle class="dark" cx="${ex}" cy="${ey}" r="${n2(r * 0.56)}"/><circle class="white" cx="${n2(ex + r * 0.2)}" cy="${n2(ey - r * 0.22)}" r="${n2(r * 0.17)}"/>`).join('')}</g></g></g>
      <g class="glad${glad ? ' on' : ''}">${eyes.map(([ex, ey]) => `<path class="line" d="M${n2(ex - r * 0.8)} ${ey + 3}q${n2(r * 0.8)} ${n2(-r * 1.4)} ${n2(r * 1.6)} 0"/>`).join('')}</g>
      <path class="line mouth smile${on('smile', kind)}" d="M${x - 9} ${y}q9 9 18 0"/><path class="fill mouth open${on('open', kind)}" d="M${x - 11} ${y - 3}h22a11 12 0 0 1-22 0z"/><ellipse class="fill mouth o${on('o', kind)}" cx="${x}" cy="${y + 2}" rx="5" ry="6"/><path class="line mouth flat${on('flat', kind)}" d="M${x - 10} ${y + 4}q5-6 10-2t10-2"/>`;
  }
  const BODY = {
    ask: '<path class="body" d="M100 74c34 0 56 23 56 54s-22 52-56 52-56-21-56-52 22-54 56-54z"/><path class="body" d="M98 76c-4-14 2-26 16-28 9-1 12 9 4 12-8 2-9 8-8 17z"/><ellipse class="cheek" cx="68" cy="143" rx="8" ry="5"/><ellipse class="cheek" cx="140" cy="143" rx="8" ry="5"/>',
    tell: '<rect class="body" x="56" y="34" width="88" height="152" rx="44"/>',
  };
  const GLASS = '<path class="glass" d="M68 80a16 16 0 1 0 32 0a16 16 0 1 0-32 0M102 80a16 16 0 1 0 32 0a16 16 0 1 0-32 0M100 79h2"/>';
  /* What the tall one wears in a place. */
  const HAT = Object.freeze({
    class: '<path class="hat" d="M100 14L52 32l48 18 48-18z"/><path class="hat" d="M72 40v12c14 9 42 9 56 0V40l-28 10z"/><path class="hat-line" d="M142 34v18"/><circle class="hat-line-end" cx="142" cy="55" r="4"/>',
    city: '<path class="hat" d="M62 50c0-24 16-38 38-38s38 14 38 38z"/><path class="hat-line" d="M54 52h92"/><path class="hat-cut" d="M92 13h16v24H92z"/>',
    farm: '<path class="hat" d="M72 44c0-22 10-30 28-30s28 8 28 30z"/><path class="hat-line" d="M46 48c30 8 78 8 108 0"/><path class="hat-band" d="M73 40h54"/>',
    lab: '<path class="hat-band" d="M57 62q43-12 86 0"/><circle class="hat-glass" cx="84" cy="54" r="12"/><circle class="hat-glass" cx="117" cy="54" r="12"/>',
    state: '<path class="hat" d="M100 136l-20-11v22zM100 136l20-11v22z"/><circle class="hat" cx="100" cy="136" r="6"/>',
    shop: '<path class="hat" d="M66 128h68l6 58c-22 6-58 6-80 0z"/><path class="hat-line thin" d="M72 128l-8-14M128 128l8-14"/><path class="hat-cut" d="M84 150h32v16H84z"/>',
  });
  const HATS = Object.freeze(Object.keys(HAT));

  /* who: 'ask' (round, left) or 'tell' (tall, right). prop: a small picture in the front hand. An unknown pose stands, an unknown look
     goes to the other character. */
  function svg(who, { pose = 'stand', mood = 'calm', look = 'over', prop = '', hat = '' } = {}) {
    const own = whoOf(who); const b = BUILD[own]; const flip = own === 'tell'; const held = prop && PG ? PG.inner(prop) : ''; const [bx, by] = hand(own, 'back', pose); const [fx, fy] = hand(own, 'front', pose);
    const leg = i => `<g class="leg${i}"><path class="leg" d="M${b.legs[i]} ${b.hip}V204"/><path class="foot" d="M${b.legs[i] - 6} 206h12"/></g>`;
    const thing = held ? `<g class="prop" transform="${flip ? 'scale(-1 1) ' : ''}translate(-32 -66) scale(.667)">${held}</g>` : '';
    const inside = `<g class="all">${leg(0)}${leg(1)}<path class="arm back" d="${arm(own, 'back', pose)}"/><g class="hand back" transform="translate(${bx} ${by})"><circle r="8"/></g>
      <g class="top">${BODY[own]}${flip && Object.hasOwn(HAT, hat) && ['shop', 'state'].includes(hat) ? HAT[hat] : ''}${faceOf(own, mood, look)}${flip ? GLASS : ''}${flip && Object.hasOwn(HAT, hat) && !['shop', 'state'].includes(hat) ? HAT[hat] : ''}</g>
      <path class="arm front" d="${arm(own, 'front', pose)}"/><g class="hand front" transform="translate(${fx} ${fy})">${thing}<circle r="8"/></g></g>`;
    return `<svg class="mc ${own}" viewBox="0 0 200 216" data-pose="${Object.hasOwn(POSE, pose) ? pose : 'stand'}" aria-hidden="true"><ellipse class="shade" cx="100" cy="210" rx="44" ry="6"/>${flip ? `<g transform="translate(200 0) scale(-1 1)">${inside}</g>` : inside}</svg>`;
  }
  return { svg, arm, hand, lookAt, mouthOf: mood => MOUTH[mood] || 'smile', MOUTHS: Object.freeze(['smile', 'open', 'o', 'flat']), POSES: Object.freeze(Object.keys(POSE)), MOODS: Object.freeze(Object.keys(MOUTH)), LOOKS: Object.freeze(Object.keys(LOOK)), HATS };
});
