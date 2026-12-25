'use strict';
/* Where a sentence ends and where only an abbreviation does: "Article II, Sec. 21", "Act No. 496", "Pres. C. Aquino". Used by the reader
   of files (learning-intel.js) and by the question maker (question-facts.js). Pure. */
const ALWAYS = /\b(e\.g|i\.e|etc|vs|viz|cf|approx|ca|al|inc|ltd)\.$/i;
const NUMBERED = /\b(sec|secs|art|arts|no|nos|par|ch|chap|p|pp|vol|fig|figs|eq|ex)\.$/i; // only before a number
const NAMED = /(^|[\s(])(Pres|Dr|Mr|Mrs|Ms|Prof|Gen|Gov|Sen|Rep|Hon|Atty|Engr|St|Sta|Sto|Jr|Sr|Col|Capt|Lt|Rev|Fr)\.$/; // only as a title
const INITIAL = /(^|[\s.(])\p{Lu}\.$/u; // "C. Aquino", but not "vitamin C. The body …"
const STARTS = /^(the|a|an|it|its|this|that|these|those|they|he|she|we|you|in|on|at|as|if|when|while|for|from|with|by|to|but|and|or|so|there|here|both|each|all|some|many|most|one|two|not|no|what|which|who|how|why|where|after|before|because|although|however|therefore|thus)\b/i;

/* True when `text` only stops for an abbreviation and `next` goes on with the same sentence. */
function goesOn(text, next) {
  const after = String(next || '');
  if (ALWAYS.test(text)) return true;
  if (NUMBERED.test(text)) return /^[("“]?(\d|[IVXLC]+\b)/.test(after);
  if (NAMED.test(text)) return /^\p{Lu}/u.test(after) && !STARTS.test(after);
  return INITIAL.test(text) && /^\p{Lu}/u.test(after) && !STARTS.test(after);
}

/* "The laws of this time include:" and "… as stated in Article II, Sec." say nothing alone: the rest stands somewhere else. */
const LEAD_IN = /[:;,]\s*$/;
const BROKEN = /(\s(the|a|an|of|and|or|to|in|by|for|with|from|that|which|is|are)|\b(Secs?|Arts?|Nos?|Pres|Figs?|Vol)\.)$/;
const isWholeThought = text => { const t = String(text || '').trim(); return Boolean(t) && !LEAD_IN.test(t) && !BROKEN.test(t); };

module.exports = { goesOn, isWholeThought };
