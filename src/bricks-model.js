'use strict';
/* Brick by brick (ADR-017): the wall the student builds, one brick for every day with learning. Pure: numbers in, places out.
   A brick that was laid stays, also after a missed day; only the days in a row start again. A row is seven bricks. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwBricksModel = factory();
})(globalThis, function () {
  const ROW = 7; const GAP = 8;
  const placeOf = n => ({ row: Math.floor((n - 1) / ROW), col: (n - 1) % ROW });

  /* The wall as it is seen in a window of w × h with its newest brick, number n. Rows are laid with half a brick of offset and cross the
     whole window, so the end bricks are cut by its edge; when the newest one would be, the view moves half a brick to show it whole.
     Returns { bw, bh, bricks: [{ n, x, y, state: 'laid' | 'new' | 'free', near }], floor, brick }: `near` counts the
     bricks between this one and the new one in its row, `floor` is where the ground begins (null when the wall goes on below). */
  function wall(n, w, h) {
    const cell = w / (ROW - 0.5); const bw = cell - GAP; const bh = Math.round(Math.min(bw * 0.42, h * 0.13)); const step = bh + GAP;
    const top = Math.round(h * 0.66); const at = placeOf(n); const odd = at.row % 2; const bricks = [];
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
    return { bw: Math.round(bw), bh, bricks, floor, brick: bricks.find(b => b.state === 'new'), full: at.col === ROW - 1 };
  }
  /* The line under the words. */
  function said(n, streak) {
    if (n <= 1) return 'The first brick is in place.';
    const row = streak > 1 ? `, ${streak} in a row` : ''; return `${n} days of learning${row}.`;
  }
  return { ROW, GAP, placeOf, wall, said };
});
