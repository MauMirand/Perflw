'use strict';
/* What a file gives (its lesson, its questions) is worked out from the same text each time a page or a round is opened. This keeps the
   last few answers of such a function. The key is everything the function was given, so another text, title or setting is always worked
   out anew; what comes back is frozen, because the next one gets the same. Only for functions that depend on nothing but what they are given. */
const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };

function remember(work, most = 6) {
  const kept = new Map(); // key → answer, the one used last at the end
  return given => {
    const key = JSON.stringify(given); const known = kept.has(key); const answer = known ? kept.get(key) : frozen(work(given));
    kept.delete(key); kept.set(key, answer); if (kept.size > most) kept.delete(kept.keys().next().value); return answer;
  };
}
module.exports = { remember };
