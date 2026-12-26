'use strict';
/* Which place of scene-places.js goes with the pictures of a page or of a section (ADR-019). Pure. */
/* The place that most of the pictures belong to, a classroom when none does. `beats`: [{ pic } | { pics }]. */
const PLACES = Object.freeze({
  shop: 'money price market up down level company credit goods buy truck target share few many cup', lab: 'atom bond flask bolt metal cell dna germ upper lower same pair divide health search sugar oxygen carbon membrane battery mito enzyme chain lung bone eye heat wave magnet weight', state: 'law veto vote house leader judge sign scroll prison candle', city: 'factory work train place crowd machine computer net road robot phone tool mine cloth',
  farm: 'plant leaf tree sun water sky farm animal stone fire land rain bird fish moon ice church', home: 'home food person heart music lock clock family mail', world: 'ship world war flag crown deal star map rocket trophy',
});
const PLACE_OF = new Map(Object.entries(PLACES).flatMap(([place, pics]) => pics.split(' ').map(p => [p, place])));
function placeOf(beats) {
  const count = new Map(); for (const n of beats.flatMap(b => [b.pic, ...(b.pics || [])])) { const place = PLACE_OF.get(n); if (place) count.set(place, (count.get(place) || 0) + 1); }
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a))[0] || 'class';
}
module.exports = { PLACES, placeOf };
