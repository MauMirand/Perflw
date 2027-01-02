/* The hands-on lab (ADR-038): the tasks of every field that is not coding, and the rules that say what happens. Data and pure functions
   only, so the page, the handlers and the tests share them.

   A field is a list of tasks of one kind. A kind has the same four functions, so another field needs an entry in KINDS here and a stage
   in hands-stage.js:

     begin(task)          the arrangement the student starts from
     clean(task, state)   the same arrangement with only what belongs in it, or null: it comes from a file or from the page
     judge(task, state)   { results: [{ ok, got }], say }, one result per goal; `say` tells what is wrong, in words, never the answer
     solve(task)          an arrangement that is right (for the tests, and after the last hint) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.PerflwHandsTasks = factory();
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
  const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const money = n => `₱${n.toLocaleString('en-US')}`;

  // ───────── the market: 100 glasses wide, ₱100 high. One peso more: one buyer less and one glass more.
  const clamp = n => Math.max(0, Math.min(100, n));
  const MOST_SHIFT = 40; const STEP = 5;
  function marketOf(t, s) {
    const meet = 50 + (s.d - s.s) / 2; const free = t.auto ? meet : s.price; const price = t.can.includes('cap') ? Math.min(free, s.cap) : free;
    const want = clamp(100 - price + s.d); const bring = clamp(price + s.s);
    return { meet, price, want, bring, sold: Math.min(want, bring), short: Math.max(0, want - bring), over: Math.max(0, bring - want) };
  }
  const shifted = (v, by) => (v === by ? '' : !v ? 'none' : Math.sign(v) !== Math.sign(by) ? 'way' : 'far');
  const market = {
    begin: t => ({ price: 50, d: 0, s: 0, cap: 100, ...t.start }),
    clean(t, s) { const a = plain(s); const ok = [a.price, a.cap].every(v => whole(v, 0, 100) && v % STEP === 0) && [a.d, a.s].every(v => whole(v, -MOST_SHIFT, MOST_SHIFT) && v % STEP === 0); return ok ? { price: a.price, d: a.d, s: a.s, cap: a.cap } : null; },
    judge(t, s) { const m = marketOf(t, s); const results = t.goals.map(g => ({ ok: Boolean(g.ok(m, s)), got: '' })); return { results, say: results.every(r => r.ok) ? '' : t.wrong(m, s) }; },
    solve: t => ({ ...market.begin(t), ...t.answer }),
  };
  const gap = m => (m.short ? `${m.short} buyers go home without juice. What does the price have to do?` : `${m.over} glasses are left over. What does the price have to do?`);
  const MARKET = [
    { id: 'find-the-price', title: 'Find the price that fits', can: ['price'], start: { price: 80 }, answer: { price: 50 },
      task: ['You run the only juice market in town. At ₱80 the sellers bring a lot, but few people buy.', 'Drag the price until every glass finds a buyer.'],
      goals: [{ say: 'No glass is left over and nobody goes without', ok: m => m.want === m.bring }], wrong: gap,
      hints: ['A lower price brings more buyers, and fewer sellers.', 'Look for the place where the two lines cross.'], learned: 'Where the lines cross, buyers want exactly what sellers bring. That is the equilibrium price.' },
    { id: 'too-cheap', title: 'Too cheap to last', can: ['price'], start: { price: 50 }, answer: { price: 30 },
      task: ['Sell so cheaply that exactly 40 people go home without juice.'], goals: [{ say: '40 people go without', ok: m => m.short === 40 }],
      wrong: m => (m.over ? `Now ${m.over} glasses are left over. That is the other way round.` : m.short ? `${m.short} people go without, not 40.` : 'Right now everybody gets a glass.'),
      hints: ['Below the crossing more people want juice than there are glasses.', 'Each ₱10 below the crossing leaves 20 more people without.'], learned: 'Below the equilibrium price there is a shortage: people want more than sellers bring.' },
    { id: 'hot-day', title: 'A very hot day', can: ['d', 'price'], start: {}, answer: { d: 20, price: 60 },
      task: ['It is 38 degrees. At every price, 20 more people want juice. The sellers have not changed.', 'Move the line that changes, then find the new price.'],
      goals: [{ say: 'The right line shows the hot day', ok: (m, s) => s.d === 20 }, { say: 'No shortage and nothing left over', ok: m => m.want === m.bring }],
      wrong: (m, s) => ({ none: 'The heat has not reached the market yet. Who changes, the buyers or the sellers?', way: 'Now fewer people want juice. On a hot day it is the other way round.', far: `You moved it by ${Math.abs(s.d)} people. The day brings 20 more.`, '': gap(m) })[shifted(s.d, 20)],
      hints: ['The buyers change, so drag the line of the buyers.', 'More at every price: the whole line goes to the right.', 'After that, drag the price to the new crossing.'], learned: 'More demand moves the whole line to the right. Price and amount both go up.' },
    { id: 'dear-oranges', title: 'Oranges get expensive', can: ['s', 'price'], start: {}, answer: { s: -20, price: 60 },
      task: ['A storm ruined half the oranges. At every price, sellers bring 20 glasses fewer.', 'Move the line that changes, then find the new price.'],
      goals: [{ say: 'The right line shows the storm', ok: (m, s) => s.s === -20 }, { say: 'No shortage and nothing left over', ok: m => m.want === m.bring }],
      wrong: (m, s) => ({ none: 'The storm has not reached the market yet. Who changes, the buyers or the sellers?', way: 'Now sellers bring more. After the storm it is the other way round.', far: `You moved it by ${Math.abs(s.s)} glasses. The storm took 20.`, '': gap(m) })[shifted(s.s, -20)],
      hints: ['The sellers change, so drag the line of the sellers.', 'Fewer at every price: the whole line goes to the left.'], learned: 'Less supply moves the line to the left. The price goes up, but fewer glasses are sold.' },
    { id: 'price-by-law', title: 'A highest price by law', can: ['cap'], auto: true, start: { cap: 80 }, answer: { cap: 40 },
      task: ['The town wants cheap juice and sets a highest price. At ₱80 the law changes nothing.', 'Set it so that it does change something: exactly 20 people go without.'],
      goals: [{ say: 'The law changes the price', ok: (m, s) => s.cap < m.meet }, { say: '20 people go without', ok: m => m.short === 20 }],
      wrong: (m, s) => (s.cap >= m.meet ? `The market stays at ${money(m.meet)} by itself. A limit above that does nothing.` : `${m.short} people go without, not 20.`),
      hints: ['A highest price only counts when it is below the crossing.', 'Each ₱10 below the crossing leaves 20 people without.'], learned: 'A price ceiling only works below the equilibrium. Then juice is cheaper, but not everybody gets some.' },
    { id: 'sell-more', title: 'Sell more at the same price', can: ['d', 's'], auto: true, start: {}, answer: { d: 20, s: 20 },
      task: ['The market finds its own price now. You move the two lines.', 'Make it sell 70 glasses, still at ₱50.'],
      goals: [{ say: 'The price is still ₱50', ok: m => m.price === 50 }, { say: '70 glasses are sold', ok: m => m.sold === 70 }],
      wrong: m => (m.price !== 50 ? `The price went to ${money(m.price)}. Something has to pull it back.` : `${m.sold} glasses are sold at ₱50, not 70.`),
      hints: ['Move one line and watch the price. Which way does the other line pull it?', 'Both lines go to the right, equally far.'], learned: 'When demand and supply grow equally, more is sold and the price stays.' },
  ];

  // ───────── the ledger: every event is booked left (debit) and right (credit)
  const ACCOUNTS = {
    cash: { name: 'Cash', kind: 'owns' }, equipment: { name: 'Equipment', kind: 'owns' }, supplies: { name: 'Supplies', kind: 'owns' }, receivable: { name: 'Accounts receivable', kind: 'owns', note: 'Customers owe you' },
    payable: { name: 'Accounts payable', kind: 'owes', note: 'You owe suppliers' }, capital: { name: 'Owner’s capital', kind: 'yours' }, sales: { name: 'Sales', kind: 'earned' }, rent: { name: 'Rent expense', kind: 'spent' },
  };
  const KINDS_OF = { owns: 'The shop has it', owes: 'The shop owes it', yours: 'It is yours', earned: 'Earned', spent: 'Used up' };
  const chipsOf = t => t.events.flatMap((e, event) => e.book.map(([amount, account, side]) => ({ event, amount, account, side })));
  const placeOf = c => `${c.account}:${c.side}`;
  const SIDES = ['left', 'right'];
  const ledger = {
    begin: () => ({ put: {} }),
    clean(t, s) { const put = plain(plain(s).put); const n = chipsOf(t).length; const places = new Set(t.accounts.flatMap(a => SIDES.map(side => `${a}:${side}`))); return Object.entries(put).every(([i, at]) => whole(Number(i), 0, n - 1) && String(Number(i)) === i && places.has(at)) ? { put: { ...put } } : null; },
    judge(t, s) {
      const chips = chipsOf(t); let say = '';
      const results = t.events.map((e, event) => {
        const own = chips.map((c, i) => ({ c, at: s.put[i] })).filter(x => x.c.event === event); const need = own.map(x => `${x.c.amount} ${placeOf(x.c)}`).sort(); const have = own.map(x => `${x.c.amount} ${x.at || ''}`).sort(); const ok = need.every((x, i) => x === have[i]);
        if (!ok && !say) {
          const where = t.events.length > 1 ? `Number ${event + 1}: ` : ''; const open = own.filter(x => !x.at); const sum = side => own.filter(x => x.at && x.at.endsWith(side)).reduce((n, x) => n + x.c.amount, 0);
          const extra = own.find(x => x.at && !need.some(y => y.split(' ')[1].split(':')[0] === x.at.split(':')[0])); const turned = own.find(x => x.at && !need.includes(`${x.c.amount} ${x.at}`) && need.includes(`${x.c.amount} ${x.at.split(':')[0]}:${x.at.endsWith('left') ? 'right' : 'left'}`));
          say = where + (open.length ? `${money(open[0].c.amount)} is not in the book yet.` : sum('left') !== sum('right') ? `left has ${money(sum('left'))}, right has ${money(sum('right'))}. They have to be equal.` : extra ? `“${ACCOUNTS[extra.at.split(':')[0]].name}” does not change here. What else does?` : turned ? `“${ACCOUNTS[turned.at.split(':')[0]].name}” is the right account, but on the wrong side.` : 'the accounts are right, the amounts are not.');
          say = say.replace(/^[a-z]/, c => c.toUpperCase());
        }
        return { ok, got: '' };
      });
      return { results, say };
    },
    solve: t => ({ put: Object.fromEntries(chipsOf(t).map((c, i) => [i, placeOf(c)])) }),
  };
  const RULE = 'What the shop has grows on the left and shrinks on the right.'; const OTHER = 'What the shop owes, what is yours and what it earns grow on the right.';
  const LEDGER = [
    { id: 'own-money', title: 'Your first money', accounts: ['cash', 'capital'], task: ['You open a small coffee shop and put ₱5,000 of your own money into it.', 'Put the amount where it belongs, once on a left side and once on a right side.'],
      events: [{ say: 'You put in ₱5,000', book: [[5000, 'cash', 'left'], [5000, 'capital', 'right']] }], hints: [RULE, 'The shop has more cash now. The other side says whose money it is.'], learned: 'Every event is booked twice: left (debit) what came in, right (credit) where it came from.' },
    { id: 'coffee-machine', title: 'Buy a coffee machine', accounts: ['cash', 'equipment', 'capital'], open: { cash: 5000, capital: 5000 }, task: ['You buy a coffee machine for ₱3,000 and pay in cash.'],
      events: [{ say: 'A machine for ₱3,000, paid in cash', book: [[3000, 'equipment', 'left'], [3000, 'cash', 'right']] }], hints: ['Two things change: one the shop gets and one it gives away.', RULE], learned: 'One thing you have turned into another. The shop is not poorer, so your capital stays as it is.' },
    { id: 'beans-later', title: 'Beans now, money later', accounts: ['cash', 'supplies', 'payable'], open: { cash: 2000 }, task: ['Your supplier brings beans for ₱800. You will pay next month.'],
      events: [{ say: 'Beans for ₱800, to pay next month', book: [[800, 'supplies', 'left'], [800, 'payable', 'right']] }], hints: ['No cash moves today.', OTHER], learned: 'A promise to pay is a debt. It waits in accounts payable until you pay it.' },
    { id: 'first-sales', title: 'The first customers', accounts: ['cash', 'supplies', 'sales', 'payable'], open: { cash: 2000, supplies: 800, payable: 800 }, task: ['On the first day you sell coffee for ₱1,200. Everybody pays in cash.'],
      events: [{ say: 'Coffee sold for ₱1,200 in cash', book: [[1200, 'cash', 'left'], [1200, 'sales', 'right']] }], hints: [RULE, OTHER], learned: 'Cash went up on the left, and sales say on the right why: you earned it.' },
    { id: 'part-now', title: 'Part now, the rest later', accounts: ['cash', 'equipment', 'payable', 'capital'], open: { cash: 3200, equipment: 3000, payable: 800, capital: 5000 }, task: ['You buy an oven for ₱3,000. You pay ₱1,000 in cash today and owe the rest.', 'This one needs three places.'],
      events: [{ say: 'An oven for ₱3,000, ₱1,000 paid today', book: [[3000, 'equipment', 'left'], [1000, 'cash', 'right'], [2000, 'payable', 'right']] }], hints: ['The whole oven is in the shop, also the part you owe.', 'One amount on the left equals two on the right.'], learned: 'An event can touch three accounts. Left and right are still equal.' },
    { id: 'a-week', title: 'A whole week', accounts: ['cash', 'receivable', 'payable', 'capital', 'sales', 'rent'], open: { cash: 4000, payable: 800, capital: 3200 }, task: ['Four things happened this week. Book all of them.', 'Each account shows what it holds, so you can follow your cash.'],
      events: [{ say: 'An office orders coffee for ₱900 and will pay on Friday', book: [[900, 'receivable', 'left'], [900, 'sales', 'right']] }, { say: 'You pay ₱1,500 rent', book: [[1500, 'rent', 'left'], [1500, 'cash', 'right']] }, { say: 'Friday: the office pays its ₱900', book: [[900, 'cash', 'left'], [900, 'receivable', 'right']] }, { say: 'You pay the ₱800 you owed for beans', book: [[800, 'payable', 'left'], [800, 'cash', 'right']] }],
      hints: ['The office owes you money until Friday. You earned it already.', 'Rent is used up. Like the things you have, it grows on the left.', 'Paying a debt makes it smaller, and a debt shrinks on the left.'], learned: 'You earn when you sell, not when the money comes. And paying a debt is not a cost.' },
  ];
  for (const t of LEDGER) t.goals = t.events.map(e => ({ say: e.say }));
  /* What an account holds: what it grows on its own side, less the other. */
  function balanceOf(t, s, account) { const grows = ['owns', 'spent'].includes(ACCOUNTS[account].kind) ? 'left' : 'right'; return chipsOf(t).reduce((n, c, i) => (!s.put[i] || s.put[i].split(':')[0] !== account ? n : n + (s.put[i].endsWith(grows) ? c.amount : -c.amount)), (t.open && t.open[account]) || 0); }

  // ───────── circuits: a battery of 9 volt, lamps of 10 ohm. Every wire has a little resistance, so its current is known too.
  const VOLT = 9; const LAMP = 10; const WIRE = 0.01; const INNER = 0.05; const FULL = VOLT / (LAMP + INNER);
  const ENDS = { battery: ['+', '-'], lamp: ['a', 'b'], switch: ['a', 'b'], twoway: ['c', '1', '2'] };
  const endsOf = t => t.parts.flatMap(p => ENDS[p.is].map(e => `${p.id}.${e}`));
  /* What flows: nodal analysis, one equation per connection point. */
  function currentsOf(t, s) {
    const nodes = endsOf(t); const at = Object.fromEntries(nodes.map((n, i) => [n, i])); const n = nodes.length; const A = nodes.map((_, i) => { const row = Array(n + 1).fill(0); row[i] = 1e-9; return row; });
    const join = (a, b, ohm) => { const g = 1 / ohm; const [i, j] = [at[a], at[b]]; A[i][i] += g; A[j][j] += g; A[i][j] -= g; A[j][i] -= g; };
    for (const [a, b] of s.wires) join(a, b, WIRE);
    for (const p of t.parts) { const id = e => `${p.id}.${e}`; if (p.is === 'battery') { join(id('+'), id('-'), INNER); A[at[id('+')]][n] += VOLT / INNER; A[at[id('-')]][n] -= VOLT / INNER; } else if (p.is === 'lamp') join(id('a'), id('b'), LAMP); else if (p.is === 'switch') { if (s.on[p.id]) join(id('a'), id('b'), WIRE); } else join(id('c'), id(s.on[p.id] ? '2' : '1'), WIRE); }
    for (let c = 0; c < n; c += 1) { let best = c; for (let r = c + 1; r < n; r += 1) if (Math.abs(A[r][c]) > Math.abs(A[best][c])) best = r; [A[c], A[best]] = [A[best], A[c]]; for (let r = 0; r < n; r += 1) { if (r === c || !A[r][c]) continue; const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k += 1) A[r][k] -= f * A[c][k]; } }
    const v = Object.fromEntries(nodes.map((name, i) => [name, A[i][n] / A[i][i]])); const lamps = {}; for (const p of t.parts) if (p.is === 'lamp') lamps[p.id] = Math.abs(v[`${p.id}.a`] - v[`${p.id}.b`]) / LAMP / FULL;
    const b = t.parts.find(p => p.is === 'battery'); const out = (VOLT - (v[`${b.id}.+`] - v[`${b.id}.-`])) / INNER; return { lamps, wires: s.wires.map(([x, y]) => (v[x] - v[y]) / WIRE), short: out > 20 };
  }
  const switchesOf = t => t.parts.filter(p => p.is === 'switch' || p.is === 'twoway').map(p => p.id);
  /* Every way the switches can stand. */
  const waysOf = t => { const ids = switchesOf(t); return Array.from({ length: 2 ** ids.length }, (_, k) => Object.fromEntries(ids.map((id, i) => [id, Boolean(k & (1 << i))]))); };
  const bright = (x, want = 1) => Math.abs(x - want) < 0.06; const dark = x => x < 0.03;
  const circuit = {
    begin: t => ({ wires: [], on: Object.fromEntries(switchesOf(t).map(id => [id, false])) }),
    clean(t, s) {
      const a = plain(s); const ends = new Set(endsOf(t)); if (!Array.isArray(a.wires) || a.wires.length > 40) return null; const seen = new Set();
      for (const w of a.wires) { if (!Array.isArray(w) || w.length !== 2 || w[0] === w[1] || !w.every(e => ends.has(e))) return null; const key = [...w].sort().join(' '); if (seen.has(key)) return null; seen.add(key); }
      const on = plain(a.on); return { wires: a.wires.map(w => [...w]), on: Object.fromEntries(switchesOf(t).map(id => [id, on[id] === true])) };
    },
    judge(t, s) {
      const all = waysOf(t).map(on => ({ on, ...currentsOf(t, { ...s, on }) })); const short = all.some(x => x.short); const results = t.goals.map(g => ({ ok: !short && Boolean(g.ok(all)), got: '' }));
      return { results, short, say: results.every(r => r.ok) ? '' : short ? 'Short circuit: somewhere the current runs from plus to minus past every lamp. Take that wire out.' : t.wrong(all, s) };
    },
    solve: t => ({ ...circuit.begin(t), wires: t.answer.map(w => w.split(' ')) }),
  };
  const never = (all, id) => all.every(x => dark(x.lamps[id]));
  const CIRCUITS = [
    { id: 'light-it', title: 'Light the lamp', parts: [{ id: 'B', is: 'battery', x: 150, y: 210 }, { id: 'L', is: 'lamp', x: 490, y: 210, name: 'Lamp' }], answer: ['B.+ L.a', 'L.b B.-'],
      task: ['Here are a battery and a lamp. Connect them so that the lamp shines.', 'Click one dot and then another, or drag from dot to dot. Click a wire to take it away.'], goals: [{ say: 'The lamp shines', ok: all => bright(all[0].lamps.L) }], wrong: (all, s) => (s.wires.length < 2 ? 'The current needs a way there and a way back.' : 'No closed way through the lamp yet. Follow it with your finger from plus to minus.'),
      hints: ['Current only flows in a circle.', 'One wire from plus to the lamp, one from the lamp back to minus.'], learned: 'Current needs a closed circuit: out of the battery, through the lamp and back.' },
    { id: 'add-a-switch', title: 'Add a switch', parts: [{ id: 'B', is: 'battery', x: 130, y: 290 }, { id: 'S', is: 'switch', x: 320, y: 110, name: 'Switch' }, { id: 'L', is: 'lamp', x: 510, y: 290, name: 'Lamp' }], answer: ['B.+ S.a', 'S.b L.a', 'L.b B.-'],
      task: ['Build it so that the switch turns the lamp on and off.', 'Click the switch to try it.'], goals: [{ say: 'Switch on: the lamp shines', ok: all => bright(all[1].lamps.L) }, { say: 'Switch off: it is dark', ok: all => dark(all[0].lamps.L) && !dark(all[1].lamps.L) }],
      wrong: all => (never(all, 'L') ? 'The lamp stays dark, also with the switch on.' : 'The lamp does not care about the switch. Does the current have a way around it?'), hints: ['The switch is a gap that you can close. It has to lie in the circle.', 'Battery, switch, lamp and back to the battery.'], learned: 'An open switch is a gap in the circuit. Nothing flows, anywhere.' },
    { id: 'in-a-row', title: 'Two lamps in a row', parts: [{ id: 'B', is: 'battery', x: 130, y: 250 }, { id: 'L', is: 'lamp', x: 340, y: 110, name: 'Lamp 1' }, { id: 'M', is: 'lamp', x: 510, y: 290, name: 'Lamp 2' }], answer: ['B.+ L.a', 'L.b M.a', 'M.b B.-'],
      task: ['Make one circle with both lamps in it. Watch how brightly they shine.'], goals: [{ say: 'Both shine, each at half', ok: all => bright(all[0].lamps.L, 0.5) && bright(all[0].lamps.M, 0.5) }],
      wrong: all => (bright(all[0].lamps.L) && bright(all[0].lamps.M) ? 'Both shine fully, so each has its own way. Here the same current goes through both.' : 'Not both lamps lie in the circle yet.'), hints: ['There is only one way, and it leads through both lamps.', 'Connect the first lamp directly to the second.'], learned: 'In series the lamps share the voltage. Each one is dimmer, and if one breaks, both go out.' },
    { id: 'side-by-side', title: 'Both at full light', parts: [{ id: 'B', is: 'battery', x: 130, y: 210 }, { id: 'L', is: 'lamp', x: 480, y: 110, name: 'Lamp 1' }, { id: 'M', is: 'lamp', x: 480, y: 300, name: 'Lamp 2' }], answer: ['B.+ L.a', 'L.b B.-', 'B.+ M.a', 'M.b B.-'],
      task: ['The same battery and two lamps. This time both shine as brightly as one alone.', 'A dot can hold more than one wire.'], goals: [{ say: 'Both lamps shine fully', ok: all => bright(all[0].lamps.L) && bright(all[0].lamps.M) }],
      wrong: all => (bright(all[0].lamps.L, 0.5) ? 'They share one way, so each gets half.' : 'One lamp has no way of its own yet.'), hints: ['Each lamp needs its own way from plus to minus.', 'Four wires: two for each lamp.'], learned: 'In parallel each lamp gets the whole voltage. This is how the lamps at home are connected.' },
    { id: 'only-one', title: 'A switch for only one', parts: [{ id: 'B', is: 'battery', x: 120, y: 205 }, { id: 'L', is: 'lamp', x: 500, y: 100, name: 'Hall' }, { id: 'S', is: 'switch', x: 330, y: 330, name: 'Switch' }, { id: 'M', is: 'lamp', x: 510, y: 330, name: 'Room' }], answer: ['B.+ L.a', 'L.b B.-', 'B.+ S.a', 'S.b M.a', 'M.b B.-'],
      task: ['The lamp in the hall always shines. The lamp in the room has a switch.'], goals: [{ say: 'The hall always shines fully', ok: all => all.every(x => bright(x.lamps.L)) }, { say: 'The switch turns the room on and off', ok: all => dark(all[0].lamps.M) && bright(all[1].lamps.M) }],
      wrong: all => (all.some(x => !bright(x.lamps.L)) ? 'The hall does not always shine fully. Does its current go through something else?' : never(all, 'M') ? 'The room never gets light.' : 'The room does not follow the switch.'), hints: ['First give the hall its own way, as before.', 'Then the second way: switch and room in a row.'], learned: 'A switch only acts on its own branch. The other branch does not notice.' },
    { id: 'the-stairs', title: 'The light on the stairs', parts: [{ id: 'B', is: 'battery', x: 110, y: 300 }, { id: 'S', is: 'twoway', x: 210, y: 110, name: 'Downstairs' }, { id: 'T', is: 'twoway', x: 430, y: 110, flip: true, name: 'Upstairs' }, { id: 'L', is: 'lamp', x: 520, y: 300, name: 'Lamp' }], answer: ['B.+ S.c', 'S.1 T.1', 'S.2 T.2', 'T.c L.a', 'L.b B.-'],
      task: ['One lamp, two switches: one downstairs, one upstairs. Whichever you flip, the light changes.', 'These switches have no off. They lead the current one way or the other.'],
      goals: [{ say: 'Flipping downstairs always changes the light', ok: all => dark(all[0].lamps.L) !== dark(all[1].lamps.L) && dark(all[2].lamps.L) !== dark(all[3].lamps.L) }, { say: 'Flipping upstairs always changes the light', ok: all => dark(all[0].lamps.L) !== dark(all[2].lamps.L) && dark(all[1].lamps.L) !== dark(all[3].lamps.L) }],
      wrong: all => { const lit = all.filter(x => !dark(x.lamps.L)).length; return lit ? `The lamp shines in ${lit} of the 4 ways the switches can stand. It should be 2, always after one flip.` : 'The lamp never shines. Try both switches.'; }, hints: ['Each switch sends the current to one of two dots. Two wires can run between the switches.', 'Connect the two dots of one switch with the two dots of the other.'], learned: 'Two wires run between the switches. Light comes when both lead to the same one.' },
  ];

  // ───────── reactions: no atom appears, none gets lost
  const ELEMENTS = { H: 'Hydrogen', O: 'Oxygen', C: 'Carbon', N: 'Nitrogen', Fe: 'Iron' };
  const around = (is, n, far, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI + turn; return [is, Math.round(Math.cos(a) * far * 100) / 100, Math.round(Math.sin(a) * far * 100) / 100]; });
  /* Where the atoms of a molecule lie, for the drawing; 1 is about the size of an atom. */
  const MOLECULES = {
    H2: [['H', -0.42, 0], ['H', 0.42, 0]], O2: [['O', -0.55, 0], ['O', 0.55, 0]], N2: [['N', -0.5, 0], ['N', 0.5, 0]], Fe: [['Fe', 0, 0]], H2O: [['H', -0.68, 0.5], ['H', 0.68, 0.5], ['O', 0, 0]], CO2: [['O', -1, 0], ['O', 1, 0], ['C', 0, 0]], NH3: [...around('H', 3, 0.8, Math.PI / 2), ['N', 0, 0]],
    CH4: [...around('H', 4, 0.86, Math.PI / 4), ['C', 0, 0]], Fe2O3: [['O', -1.35, 0.3], ['Fe', -0.7, -0.15], ['O', 0, 0.4], ['Fe', 0.7, -0.15], ['O', 1.35, 0.3]], C3H8: [['H', -1.75, 0], ['H', 1.75, 0], ...[-1, 0, 1].flatMap(x => [['H', x, -0.85], ['H', x, 0.85]]), ['C', -1, 0], ['C', 0, 0], ['C', 1, 0]], C6H12O6: [...around('H', 12, 2.05, 0.26), ...around('O', 6, 1.6), ...around('C', 6, 0.9)],
  };
  const countIn = (f, el) => MOLECULES[f].filter(a => a[0] === el).length;
  const elementsOf = t => [...new Set([...t.left, ...t.right].flatMap(f => MOLECULES[f].map(a => a[0])))].sort();
  const talliesOf = (t, s) => elementsOf(t).map(el => ({ el, name: ELEMENTS[el], left: t.left.reduce((n, f, i) => n + s.n[i] * countIn(f, el), 0), right: t.right.reduce((n, f, i) => n + s.n[t.left.length + i] * countIn(f, el), 0) }));
  const common = (a, b) => (b ? common(b, a % b) : a); const MOST_OF = 9;
  const atoms = {
    begin: t => ({ n: [...t.left, ...t.right].map(() => 1) }),
    clean(t, s) { const { n } = plain(s); return Array.isArray(n) && n.length === t.left.length + t.right.length && n.every(x => whole(x, 1, MOST_OF)) ? { n: [...n] } : null; },
    judge(t, s) {
      const off = talliesOf(t, s).filter(x => x.left !== x.right); const same = !off.length; const least = s.n.reduce(common) === 1; const x = off[0];
      return { results: [{ ok: same, got: '' }, { ok: same && least, got: '' }], say: !same ? `${x.name}: ${x.left} on the left, ${x.right} on the right. ${x.left > x.right ? 'Some would disappear.' : 'Some would come from nowhere.'}` : least ? '' : `It fits, but every number can be divided by ${s.n.reduce(common)}.` };
    },
    solve: t => ({ n: [...t.answer] }),
  };
  const ATOMS = [
    { id: 'make-water', title: 'Make water', left: ['H2', 'O2'], right: ['H2O'], answer: [2, 1, 2], task: ['Hydrogen burns with oxygen and becomes water.', 'Change how many of each there are until the atoms on both sides are the same.'], hints: ['Oxygen comes in pairs, but water needs only one.', 'Start with two waters, then count the hydrogen.'], learned: 'You may only change how many molecules there are, never the molecule itself.' },
    { id: 'make-ammonia', title: 'From air to fertilizer', left: ['N2', 'H2'], right: ['NH3'], answer: [1, 3, 2], task: ['Nitrogen from the air and hydrogen become ammonia. Farms all over the world live on this reaction.'], hints: ['Nitrogen comes in pairs, so at least two ammonia appear.', 'Two ammonia hold six hydrogen atoms.'], learned: 'Start with the atom that comes in pairs, then count the others.' },
    { id: 'burn-gas', title: 'Burn natural gas', left: ['CH4', 'O2'], right: ['CO2', 'H2O'], answer: [1, 2, 1, 2], task: ['Methane burns on a stove. It becomes carbon dioxide and water.'], hints: ['Leave oxygen for last. It is in two places on the right.', 'Four hydrogen atoms make two waters.'], learned: 'Leave the element that stands alone, here oxygen, for last. It upsets nothing else.' },
    { id: 'make-rust', title: 'Iron rusts', left: ['Fe', 'O2'], right: ['Fe2O3'], answer: [4, 3, 2], task: ['Iron lies in wet air and turns into rust.'], hints: ['Oxygen comes in twos on the left and in threes on the right.', 'Which number can be made from twos and also from threes?'], learned: 'Twos and threes meet at six. The smallest common multiple solves it.' },
    { id: 'burn-propane', title: 'The gas tank', left: ['C3H8', 'O2'], right: ['CO2', 'H2O'], answer: [1, 5, 3, 4], task: ['A gas tank for cooking holds propane. Burn it.'], hints: ['First carbon, then hydrogen, oxygen last.', 'Three carbon dioxide and four water. How many oxygen atoms is that?'], learned: 'Carbon, hydrogen, oxygen: in this order nearly every burning works out.' },
    { id: 'make-sugar', title: 'What a leaf does', left: ['CO2', 'H2O'], right: ['C6H12O6', 'O2'], answer: [6, 6, 1, 6], task: ['A leaf takes carbon dioxide and water, and with sunlight makes sugar and oxygen.'], hints: ['One sugar holds six carbon atoms. Where do they come from?', 'Carbon, then hydrogen, and oxygen last.'], learned: 'This is photosynthesis. The oxygen that is left over is the one you breathe.' },
  ];
  for (const t of ATOMS) t.goals = [{ say: 'The same atoms on both sides' }, { say: 'The smallest numbers that fit' }];

  // ───────── boards: to connect, to put in order, to sort. The student writes them, for any subject.
  const BOARD = { text: 4000, title: 60, word: 90 };
  const MAKE = {
    connect: { name: 'Connect', about: 'Words with what belongs to them', title: 'My pairs', how: 'One pair on each line, with = between the two.', example: 'Mitochondria = makes energy for the cell\nNucleus = holds the DNA\nRibosome = builds proteins\nCell membrane = decides what gets in' },
    order: { name: 'Put in order', about: 'Steps, events, anything with an order', title: 'My steps', how: 'One step on each line, in the right order. Perflw mixes them.', example: 'Ask a question\nMake a guess you can test\nRun the experiment\nLook at the results\nSay what you found' },
    sort: { name: 'Sort', about: 'Things into the groups they belong to', title: 'My groups', how: 'One group on each line: its name, a colon, then its things with commas.', example: 'Solid: ice, iron, wood\nLiquid: water, oil, milk\nGas: steam, oxygen' },
  };
  const same = s => s.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();
  /* What the student's text says. `trouble`: why it cannot be played yet, in words. */
  function readBoard(kind, text) {
    const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean); const long = lines.flatMap(l => (kind === 'connect' ? l.split('=') : kind === 'sort' ? l.split(/[:,]/) : [l])).find(w => w.trim().length > BOARD.word); const twice = list => list.find((w, i) => list.findIndex(x => same(x) === same(w)) !== i); let trouble = long ? `“${long.trim().slice(0, 30)}…” is too long. Keep each part under ${BOARD.word} letters.` : '';
    const no = text2 => { if (!trouble) trouble = text2; };
    if (kind === 'connect') {
      const pairs = lines.map(l => { const i = l.indexOf('='); return i < 0 ? null : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }); const bad = pairs.findIndex(p => !p || !p[0] || !p[1]); if (bad >= 0) no(`Line ${bad + 1} needs two parts with = between them.`); const good = pairs.filter(p => p && p[0] && p[1]);
      const d = twice(good.map(p => p[0])); if (d) no(`“${d}” is there twice on the left.`); if (good.length < 2) no('Write at least 2 pairs.'); if (good.length > 8) no('More than 8 pairs do not fit. Make a second board for the rest.'); return { pairs: good, trouble };
    }
    if (kind === 'order') { const d = twice(lines); if (d) no(`“${d}” is there twice.`); if (lines.length < 3) no('Write at least 3 steps.'); if (lines.length > 9) no('More than 9 steps do not fit. Make a second board for the rest.'); return { steps: lines, trouble }; }
    const groups = lines.map(l => { const i = l.indexOf(':'); return i < 0 ? null : { name: l.slice(0, i).trim(), things: l.slice(i + 1).split(',').map(w => w.trim()).filter(Boolean) }; }); const bad = groups.findIndex(g => !g || !g.name || !g.things.length); if (bad >= 0) no(`Line ${bad + 1} needs a name, a colon and at least one thing.`);
    const good = groups.filter(g => g && g.name && g.things.length); const d = twice(good.map(g => g.name)) || twice(good.flatMap(g => g.things)); if (d) no(`“${d}” is there twice.`); if (good.length < 2) no('Write at least 2 groups.'); if (good.length > 4) no('More than 4 groups do not fit.'); if (good.flatMap(g => g.things).length > 16) no('More than 16 things do not fit. Make a second board for the rest.'); return { groups: good, trouble };
  }
  /* An order that leaves as few as possible in their right place. Every `turn` has another one, so nobody learns the places by heart. */
  function mixed(n, turn = 0) {
    if (n < 2) return [0]; if (n === 2) return [1, 0]; const all = []; for (const jump of [5, 3, 7, 2, 1]) for (let from = 1; from < n; from += 1) if (common(n, jump) === 1 && jump < n) { const list = Array.from({ length: n }, (_, i) => (i * jump + from) % n); all.push({ list, stay: list.filter((v, i) => v === i).length, plain: jump === 1 }); }
    const least = Math.min(...all.filter(x => !x.plain).map(x => x.stay), 1); const good = all.filter(x => x.stay <= least && (!x.plain || n === 3)); return good[turn % good.length].list;
  }
  function cleanBoard(item) {
    const a = plain(item); if (typeof a.id !== 'string' || !/^own-[a-z0-9-]{4,40}$/.test(a.id) || !Object.prototype.hasOwnProperty.call(MAKE, a.kind) || typeof a.text !== 'string' || a.text.length > BOARD.text) return null;
    return { id: a.id, kind: a.kind, title: (typeof a.title === 'string' ? a.title.trim().slice(0, BOARD.title) : '') || MAKE[a.kind].title, text: a.text, solved: a.solved === true };
  }
  function boardTask(item, turn = 0) {
    const b = readBoard(item.kind, item.text); const sayDone = { connect: 'Every pair is right', order: 'Every step is in its place', sort: 'Everything is in its group' }[item.kind];
    return { id: item.id, own: true, field: 'boards', kind: item.kind, title: item.title, ...b, things: b.groups ? b.groups.flatMap((g, group) => g.things.map(name => ({ name, group }))) : [], task: [], goals: [{ say: sayDone }], hints: [], learned: 'Your own board, and you know it.', turn };
  }
  const connect = {
    begin: () => ({ links: {} }),
    clean(t, s) { const links = plain(plain(s).links); const n = t.pairs.length; const to = Object.values(links); return Object.keys(links).every(k => String(Number(k)) === k && whole(Number(k), 0, n - 1)) && to.every(v => whole(v, 0, n - 1)) && new Set(to).size === to.length ? { links: { ...links } } : null; },
    /* Two words may share the same partner: then either of its two cards is right. */
    right: (t, s, i) => s.links[i] !== undefined && same(t.pairs[s.links[i]][1]) === same(t.pairs[i][1]),
    judge(t, s) { const good = t.pairs.filter((_, i) => connect.right(t, s, i)).length; const open = t.pairs.length - Object.keys(s.links).length; return { results: [{ ok: good === t.pairs.length, got: '' }], say: good === t.pairs.length ? '' : open ? `${open === 1 ? 'One pair is' : `${open} pairs are`} still open.` : `${good} of ${t.pairs.length} are right.` }; },
    solve: t => ({ links: Object.fromEntries(t.pairs.map((_, i) => [i, i])) }),
  };
  const order = {
    begin: t => ({ order: mixed(t.steps.length, t.turn) }),
    clean(t, s) { const o = plain(s).order; return Array.isArray(o) && o.length === t.steps.length && o.every(v => whole(v, 0, o.length - 1)) && new Set(o).size === o.length ? { order: [...o] } : null; },
    right: (t, s, i) => s.order[i] === i,
    judge(t, s) { const good = s.order.filter((v, i) => v === i).length; return { results: [{ ok: good === s.order.length, got: '' }], say: good === s.order.length ? '' : `${good} of ${s.order.length} are in the right place.` }; },
    solve: t => ({ order: t.steps.map((_, i) => i) }),
  };
  const sort = {
    begin: () => ({ into: {} }),
    clean(t, s) { const into = plain(plain(s).into); return Object.entries(into).every(([k, v]) => String(Number(k)) === k && whole(Number(k), 0, t.things.length - 1) && whole(v, 0, t.groups.length - 1)) ? { into: { ...into } } : null; },
    right: (t, s, i) => s.into[i] === t.things[i].group,
    judge(t, s) { const good = t.things.filter((_, i) => sort.right(t, s, i)).length; const open = t.things.length - Object.keys(s.into).length; return { results: [{ ok: good === t.things.length, got: '' }], say: good === t.things.length ? '' : open ? `${open} still to sort.` : `${good} of ${t.things.length} are in the right group.` }; },
    solve: t => ({ into: Object.fromEntries(t.things.map((x, i) => [i, x.group])) }),
  };

  const KINDS = { market, ledger, circuit, atoms, connect, order, sort };
  const FIELDS = [
    { id: 'market', kind: 'market', title: 'Economics', about: 'Run a market and move its prices', tone: 2, tasks: MARKET, won: 'You can read a market' }, { id: 'ledger', kind: 'ledger', title: 'Accounting', about: 'Keep the books of a small shop', tone: 4, tasks: LEDGER, won: 'You kept the books of a whole week' },
    { id: 'circuits', kind: 'circuit', title: 'Circuits', about: 'Connect batteries, lamps and switches', tone: 6, tasks: CIRCUITS, won: 'You can wire a house' }, { id: 'atoms', kind: 'atoms', title: 'Chemistry', about: 'Balance reactions, atom by atom', tone: 8, tasks: ATOMS, won: 'No atom gets lost with you' },
  ];
  const ALL = FIELDS.flatMap((f, fieldAt) => f.tasks.map((t, i) => Object.assign(t, { field: f.id, kind: f.kind, fieldAt, n: i + 1, of: f.tasks.length })));
  const solvedBy = results => results.every(r => r.ok);
  return Object.freeze({ FIELDS, ALL, KINDS, MAKE, BOARD, ACCOUNTS, KINDS_OF, SIDES, ENDS, MOLECULES, ELEMENTS, MOST_OF, MOST_SHIFT, STEP, money, marketOf, chipsOf, balanceOf, currentsOf, waysOf, talliesOf, mixed, readBoard, cleanBoard, boardTask, solvedBy });
});
