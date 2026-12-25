'use strict';
/* Brick by brick (ADR-017): the wall the student builds, one brick for every day with learning. Pure: numbers in, places out.
   A brick that was laid stays, also after a missed day; only the days in a row start again. A row is seven bricks. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwBricksModel = factory();
})(globalThis, function () {
  const ROW = 7; const GAP = 8;
  const WIDE = 0.45; const FLAT = 0.415; const JOINT = 0.043; const ROUND = 0.053; // the owner's picture: a brick of 188 × 78 in a view of 415, 8 apart
  const TOP = 0.66; // where the newest row begins
  const placeOf = n => ({ row: Math.floor((n - 1) / ROW), col: (n - 1) % ROW });

  /* The wall as it is seen in a window of w × h with its newest brick, number n. Rows are laid with half a brick of offset and cross the
     whole window, so the end bricks are cut by its edge; when the newest one would be, the view moves half a brick to show it whole.
     Returns { bw, bh, bricks: [{ n, x, y, state: 'laid' | 'new' | 'free', near }], floor, brick }: `near` counts the
     bricks between this one and the new one in its row, `floor` is where the ground begins (null when the wall goes on below). */
  function wall(n, w, h) {
    const cell = w / (ROW - 0.5); const bw = cell - GAP; const bh = Math.round(Math.min(bw * 0.42, h * 0.13)); const step = bh + GAP;
    const top = Math.round(h * TOP); const at = placeOf(n); const odd = at.row % 2; const bricks = [];
    const pan = !odd && at.col === ROW - 1 ? -0.5 : odd && at.col === 0 ? 0.5 : 0; const deep = Math.ceil((h - top) / step);
    for (let down = 0; down <= deep && at.row - down >= 0; down += 1) {
      const row = at.row - down; const shift = (row % 2 ? -0.5 : 0) + pan;
      const from = down && shift > 0 ? -1 : 0; const to = down && shift < -0.5 ? ROW : ROW - 1; // a finished row fills the window's edge too
      for (let col = from; col <= to; col += 1) {
        const number = row * ROW + col + 1; const state = number === n ? 'new' : number < n ? 'laid' : 'free';
        bricks.push({ n: number, x: Math.round((col + shift) * cell + GAP / 2), y: top + down * step, state, near: down ? null : Math.abs(col - at.col), down });
      }
    }
    const lowest = top + Math.min(deep, at.row) * step; const floor = lowest + step >= h ? null : lowest + step - GAP / 2;
    return { bw: Math.round(bw), bh, gap: GAP, round: 10, bricks, floor, brick: bricks.find(b => b.state === 'new'), full: at.col === ROW - 1 };
  }
  /* The same wall from close by: the newest brick in the middle, its neighbours cut by the edges. This is how it is laid. The wall goes on
     to both sides here, so there is always a brick to close up to, except on the very first day. Same answer as wall(). */
  function zoom(n, w, h) {
    const bw = Math.round(Math.min(w * WIDE, h * 0.27 / FLAT)); const bh = Math.round(bw * FLAT); const gap = Math.max(6, Math.round(bw * JOINT)); const cell = bw + gap; const step = bh + gap;
    const top = Math.round(h * TOP); const left = Math.round((w - bw) / 2); const far = Math.ceil(left / cell) + 1; const at = placeOf(n); const deep = Math.min(at.row, Math.ceil((h - top) / step)); const bricks = [];
    for (let down = 0; down <= deep; down += 1) {
      for (let d = -far; d <= far; d += 1) {
        const x = left + d * cell - (down % 2 ? Math.round(cell / 2) : 0); const number = n + d - down * ROW; if (x + bw <= 0 || x >= w || (down === 0 && number < 1)) continue;
        bricks.push({ n: number, x, y: top + down * step, state: down || d < 0 ? 'laid' : d ? 'free' : 'new', near: down ? null : Math.abs(d), down });
      }
    }
    const under = top + (deep + 1) * step; return { bw, bh, gap, round: Math.round(bw * ROUND), bricks, floor: under >= h ? null : Math.round(under - gap / 2), brick: bricks.find(b => b.state === 'new'), full: at.col === ROW - 1 };
  }
  /* The line under the words. */
  function said(n, streak) {
    if (n <= 1) return 'The first brick is in place.';
    const row = streak > 1 ? `, ${streak} in a row` : ''; return `${n} days of learning${row}.`;
  }
  return { ROW, GAP, placeOf, wall, zoom, said };
});
