'use strict';
/* Words for the question maker (ADR-021): small text helpers, the word lists, verbs with their forms, and pairs of opposites.
   question-language.js reads sentences with them. Main process only, pure. */
const list = v => (Array.isArray(v) ? v : []);
const UNEVEN = /\s\s|[^\S ]|^ | $/; // most texts are even already, and looking is quicker than replacing
const squash = text => { const t = String(text == null ? '' : text); return UNEVEN.test(t) ? t.replace(/\s+/g, ' ').trim() : t; };
const safe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
const bare = text => squash(text).replace(/[.!;,:]+$/, '');
const setOf = (...lines) => new Set(lines.join(' ').split(/\s+/));

/* A stable number for a text: ids and every choice that would otherwise need chance come from it. */
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const mixed = (rows, seed, of = String) => rows.map(row => ({ row, k: hash(`${seed}:${of(row)}`) })).sort((a, b) => a.k - b.k).map(x => x.row);

// ───────── words
/* Words that say nothing about the subject. */
const COMMON = setOf('six seven eight nine ten a an the this that these those it its they them their there here he she we you i one two three four five some any each every both many more most much few',
  'other another same such own no not only very also just than then so and or but nor if as at by for from in into of off on onto out over to under up with without',
  'about after before between during through is are was were be been being am do does did done has have had having can could may might must shall should will would',
  'what when where which who whom whose why how page slide section chapter part figure table example examples note notes unit lesson topic subject file document',
  'thing things way ways kind kinds type types number numbers people time use used using make makes made get gets give gives given take takes show shows shown',
  'ang ng mga sa ay si sina ni nina kay nang noong isang isa ito iyon niya nila kanyang kaniyang ating kanilang upang para dahil kapag kung mayroon hindi din rin lamang bawat samantalang',
  'because while although since whereas until unless however therefore thus hence called mean means include includes including first second third new old good different important');
/* There are no two of these: "moneys" is no word to choose. */
const UNCOUNTED = /^(money|cash|information|food|water|air|energy|heat|research|equipment|evidence|knowledge|behaviou?r|oxygen|blood|growth|trade|labou?r|inflation|output|equity|software|hardware|bile|saliva|dna|rna)$/i;
/* Too general to be asked for on their own. */
const PALE = setOf('right left large small long short main high low great certain several various general common whole single own full half other person place result',
  'hot cold warm cool thin thick dense light heavy young big tiny deep wide fast slow strong weak equal real legal social political economic major minor',
  'work body surface process form word name known day days hour hours minute minutes second seconds week weeks month months year years century centuries',
  'difference amount level rate fair safe fact idea order point case part side set group');

/* "German" and "Germans": said of people and things, no word to ask for. */
const PEOPLE = /^(american|british|chinese|christian|dutch|european|filipino|french|german|greek|indian|islamic|italian|japanese|jewish|muslim|roman|russian|spanish)s?$/i;

/* The same small words are asked about thousands of times in a long file. */
const remembered = (fn, most = 20000) => { const kept = new Map(); return key => { let v = kept.get(key); if (v === undefined) { if (kept.size >= most) kept.clear(); kept.set(key, v = fn(key)); } return v; }; };
/* "alleles" and "allele" are one word here; so are "Punnett square" and "Punnett squares". */
const stem = remembered(word => {
  const w = word.toLowerCase(); if (w.length <= 4) return w;
  return w.replace(/(ies)$/, 'y').replace(/(sses|shes|ches|xes|[^aeiou]oes)$/, m => m.slice(0, -2)).replace(/([^s])s$/, '$1');
});
const words = text => String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
const known = new Map(); // a text → its words, since the same sentences are compared many times
function stems(text) {
  if (!known.has(text)) { if (known.size > 6000) known.clear(); known.set(text, new Set(words(text).map(stem))); }
  return known.get(text);
}
const shares = (a, b) => { const x = stems(a); return [...stems(b)].some(s => x.has(s) && !COMMON.has(s)); };

// ───────── verbs
/* Only verbs that say what something does. Without a list "costs" in "Input costs, technology and …" would pass for one. */
const DOING = setOf('absorb accept act add affect allow anger apply attract balance become begin block borrow break bring build buy carry cause change check choose circulate',
  'clean collect combine come compare compete conduct connect consist contain contribute control convert cool coordinate copy cover create cut damage decide declare',
  'decrease defend define deliver depend describe destroy determine develop digest direct discourage discover divide drive earn eat eliminate employ enable encourage',
  'end ensure enter establish evaluate exchange exist expand explain export express extend fight filter find fix flow follow force form found fund gain generate govern',
  'grow guide happen heat help hire hold identify implement import improve increase indicate influence inform inherit invest join keep kill lay lead learn let limit link',
  'list live lose lower maintain manage measure meet move need obtain occur offer open operate organize owe own pass pay perform pick plan play please pollinate pollute',
  'prepare present preserve prevent produce promote protect provide pull pump push raise react read receive recognize record recycle reduce reflect regulate reject release',
  'remain remove repair repel replace report represent require resist respond return reveal rise run save sell send separate serve set settle share shift show sign sink',
  'slide slope slow solve speed spend split spread start stimulate stop store strengthen suffer summarize supply support take teach test tend tie track trade train transfer',
  'transform transmit transport travel trigger turn unite vary want waste weaken win work write',
  'adapt bind collapse colonize communicate condense decompose detect dissolve dominate emit encode exert extract freeze fuse infect inhibit interact invade melt multiply neutralize penetrate permit persuade predict',
  'publish purify replicate restore secrete stabilize supervise surround survive tolerate translate undergo unify');
/* Verbs that say one thing brings another about: understanding, not only remembering. */
const CAUSING = setOf('affect allow attract cause change convert create damage decrease destroy determine drive enable encourage ensure force generate help improve increase',
  'influence lead let limit lower prevent produce promote protect pull push raise reduce regulate release repel require shift stimulate stop strengthen transform trigger weaken');
/* Nouns as often as verbs: "High harvest shares paid as rent …" shares nothing. */
const NOUNISH = setOf('act balance benefit break cause change control copy damage direct display exchange extend filter find flow follow force form fund govern grow guide heat',
  'help hold influence lead limit link measure move need offer order organize pass pay pick plan play present produce pull pump push record repair report result run set share',
  'shift sign slide slope speed spread start stop store supply support take teach test tie track trade train transfer transport travel turn work');
/* Asked for by name ("What does a water molecule contain?"), not with "What does … do?". The value is the small word that follows. */
const NAMED = { consist: 'of', depend: 'on', come: 'from' };
for (const v of setOf('contain cover describe earn explain hold indicate list measure need own owe produce record report represent require show store summarize want')) NAMED[v] = '';
/* What these say is not worth a question. */
const VAGUE = setOf('act become begin compare compete end enter exist happen live meet occur react receive remain respond serve take tend vary');
const IRREGULAR = Object.fromEntries('became become, began begin, bought buy, broke break, brought bring, built build, chose choose, fought fight, found find, gave give, grew grow'
  .concat(', held hold, kept keep, laid lay, led lead, lost lose, made make, sent send, sold sell, spent spend, taught teach, took take, won win, wrote write').split(', ').map(p => p.split(' ')));

/* "slopes" → { base: 'slope', form: 's' }, "slope" → 'base', "sloped" → 'past', "curve" → null. `more`: verbs that count besides DOING. */
function verbOf(word, more = null) {
  const known = b => DOING.has(b) || Boolean(more && more.has(b)); const w = String(word).toLowerCase(); if (known(w)) return { base: w, form: 'base' };
  for (const [end, by] of [[/ies$/, 'y'], [/(?<=ss|sh|ch|x|z|o)es$/, ''], [/s$/, '']]) if (end.test(w) && known(w.replace(end, by))) return { base: w.replace(end, by), form: 's' };
  if (Object.hasOwn(IRREGULAR, w)) return { base: IRREGULAR[w], form: 'past' };
  const base = /ed$/.test(w) && [w.replace(/ied$/, 'y'), w.slice(0, -2), w.slice(0, -1), w.slice(0, -3)].find(known);
  return base ? { base, form: 'past' } : null;
}
const third = base => (/[^aeiou]y$/.test(base) ? `${base.slice(0, -1)}ies` : /(ss|sh|ch|x|z|o)$/.test(base) ? `${base}es` : `${base}s`);
const PAST = /\b(was|were|had|did|became|began|led|made|took|rose|fell|grew|came|went|won|lost|gave|held|wrote|broke|fought|\p{Ll}{3,}ed)\b/iu;

// ───────── opposites
const VERB_PAIRS = ['increase increases increased increasing / decrease decreases decreased decreasing', 'rise rises rose rising / fall falls fell falling',
  'raise raises raised raising / lower lowers lowered lowering', 'expand expands expanding / shrink shrinks shrinking', 'gain gains gained gaining / lose loses lost losing',
  'attract attracts attracting / repel repels repelling', 'strengthen strengthens strengthening / weaken weakens weakening', 'buy buys buying / sell sells selling',
  'accept accepts accepting / reject rejects rejecting', 'import imports importing / export exports exporting', 'include includes / exclude excludes',
  'encourage encourages encouraged encouraging / discourage discourages discouraged discouraging', 'improve improves improved improving / worsen worsens worsened worsening',
  'absorb absorbs absorbing / release releases releasing', 'overstate overstates overstated overstating / understate understates understated understating',
  'succeed succeeds succeeded succeeding / fail fails failed failing', 'unite unites uniting / divide divides dividing'];
const WORD_PAIRS = ['higher lower', 'high low', 'highest lowest', 'above below', 'upward downward', 'upwards downwards', 'maximum minimum', 'largest smallest', 'larger smaller',
  'bigger smaller', 'longer shorter', 'faster slower', 'quickly slowly', 'stronger weaker', 'strong weak', 'strongest weakest', 'positive negative', 'positively negatively',
  'internal external', 'inside outside', 'surplus shortage', 'surpluses shortages', 'profit loss', 'profits losses', 'debit credit', 'inflow outflow', 'inflows outflows',
  'buyers sellers', 'buyer seller', 'dominant recessive', 'fixed variable', 'current noncurrent', 'direct indirect', 'directly indirectly', 'formal informal', 'public private',
  'urban rural', 'early late', 'earlier later', 'easier harder', 'scarce abundant', 'long-term short-term', 'metal non-metal', 'demand supply', 'domestic foreign',
  'majority minority', 'superior inferior', 'active passive', 'ascending descending', 'northern southern', 'eastern western', 'victory defeat', 'solvent insolvent',
  'voluntary compulsory'];
const OPPOSITE = new Map(); const DIRECTION = new Set(); // DIRECTION: the verbs among them
const pair = (x, y) => { OPPOSITE.set(x, y); OPPOSITE.set(y, x); };
for (const row of VERB_PAIRS) { const [a, b] = row.split(' / ').map(x => x.split(' ')); a.forEach((w, i) => { pair(w, b[i]); DIRECTION.add(w); DIRECTION.add(b[i]); }); }
for (const row of WORD_PAIRS) pair(...row.split(' '));
'reduce reduces reduced reducing'.split(' ').forEach((w, i) => { OPPOSITE.set(w, 'increase increases increased increasing'.split(' ')[i]); DIRECTION.add(w); }); // one way only: the opposite of "increase" stays "decrease"

module.exports = { list, remembered, squash, safe, cap, bare, hash, mixed, stem, words, stems, shares, COMMON, PALE, PEOPLE, UNCOUNTED, DOING, CAUSING, NOUNISH, NAMED, VAGUE, verbOf, third, PAST, OPPOSITE, DIRECTION };
