/* The round player (ADR-015): one question on the screen, big answers, the result at once, and a page at the end that says what
   changed. A round is a practice assessment; learning-round-ipc.js chooses its questions and keeps the answers.

   learning.js shows html() inside its page and gives the keys to key(). After the first paint this module only patches what
   changed, so an answer never repaints the page. */
(function () {
  'use strict';
  const D = () => window.learningData; const MO = window.PerflwMotion; const DR = window.PerflwDrift; const SND = window.PerflwSound; const SM = window.PerflwSoundModel; const BK = window.PerflwBricks; const RS = window.PerflwLearningRounds; const GAP = '_____';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = { x: svg('<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'), next: svg('<path d="M4 10h11.5M11 5.5l4.5 4.5-4.5 4.5"/>'), bolt: svg('<path d="M11 2.8 4.8 11h4.4L8.6 17.2 15.2 9h-4.6z"/>'), again: svg('<path d="M15.8 10a5.8 5.8 0 1 1-1.9-4.3M15.8 3.4v3.4h-3.4"/>') };
  const YES = ['Right', 'Exactly', 'Yes, that is it', 'Well done', 'Right again'];
  const AUTO = 950; // ms a right answer stays before the next question comes by itself
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  let H = null; let R = null; let after = null; // after: { leave(to), next(next), done(end) } from learning.js
  const $ = selector => { const root = document.querySelector('[data-lr]'); return root && root.querySelector(selector); };
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const instant = q => q.type !== 'explain';
  const isRight = f => f.status === 'graded' && f.score >= f.max * (f.attempt === 2 ? 0.5 : 1);
  const now = () => R.queue[R.at]; const itemOf = id => R.items.get(id);

  function begin(round, subject) {
    stop();
    R = { ...round, subject, items: new Map(round.assessment.items.map(i => [i.id, i])), queue: round.assessment.items.map(i => ({ id: i.id })), at: 0, told: {}, row: 0, best: 0, right: 0, verdicts: {}, pairs: new Map(), busy: false, phase: 'ask', end: null, enter: true, ai: null, startedAt: 0 };
    if (D().aiStatus) D().aiStatus().then(s => { if (R) { R.ai = s && s.available ? s : null; } }).catch(() => {});
  }
  function stop() { if (!R) return; clearTimeout(R.auto); clearInterval(R.tick); clearTimeout(R.brick); }

  /* One of the two characters stands on the strip at the bottom, beside the question, and takes part: it wonders, is glad with the
     student or shrugs, and Rondo brings a missed question back in its hole. Strata asks to be taught (ADR-023).
     It stands on the right, so Rondo is turned around to face the question. Without pictures, or without room beside the question, it is not there. */
  const SC = window.PerflwScenes; const pics = () => Boolean(SC && H.pictures && H.pictures.get());
  const hostOf = () => { const { id, again } = now(); const { type } = itemOf(id).question; return again ? ['ask', 'fetch'] : type === 'explain' ? ['tell', 'wait'] : type === 'truefalse' ? ['ask', 'lean'] : ['ask', 'think']; };
  const hostHtml = () => { if (!pics()) return ''; const [who, move] = hostOf(); return `<div class="lr-host" data-lr-host>${SC.actor(who, move, { turned: who === 'ask' })}</div>`; };
  function hostDoes(moves) { const el = $('[data-lr-host] .sc-who'); if (el) SC.play(el, moves); }
  function hostAsks() {
    const box = $('[data-lr-host]'); if (!box) return; const [who, move] = hostOf(); const el = box.firstElementChild;
    if (el.dataset.who !== who) { box.innerHTML = SC.actor(who, move, { turned: who === 'ask' }); SC.play(box.firstElementChild, move, { fresh: true }); } else SC.play(el, move);
  }
  const GLAD = ['clap', 'aha', 'nod']; const SORRY = ['shake', 'shrug'];

  // ───────── the question
  const WORD = { choice: 'Pick one', truefalse: 'True or false?', matching: 'Match the pairs', explain: 'Teach it' };
  function kicker(q, again) {
    const own = q.type === 'choice' && q.prompt.includes(GAP) ? 'Fill the gap' : WORD[q.type] || '';
    return again ? `Once more. ${own}` : own;
  }
  const options = q => (q.type === 'truefalse' ? [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }] : (q.payload && q.payload.options) || []);
  function promptHtml(q) {
    if (q.type === 'truefalse' && q.payload && q.payload.statement) return esc(q.payload.statement);
    return esc(q.prompt).replace(GAP, '<span class="lr-gap" data-lr-gap><b>&nbsp;</b></span>');
  }
  function answersHtml(q) {
    if (q.type === 'matching') {
      const tile = (side, o) => `<button class="lr-opt lr-pair" type="button" data-lr="${side}" data-v="${esc(o.id)}" aria-pressed="false"><kbd></kbd><span>${esc(o.text)}</span></button>`;
      return `<div class="lr-pairs" role="group" aria-label="Pick a word, then what belongs to it"><div>${q.payload.left.map(o => tile('left', o)).join('')}</div><div>${q.payload.right.map(o => tile('right', o)).join('')}</div></div>`;
    }
    if (q.type === 'explain') return `<textarea class="field lr-text" data-lr-text rows="6" maxlength="4000" aria-label="Your explanation" placeholder="Say it simply, as if your friend missed the class."></textarea>`;
    const rows = options(q); const short = rows.every(o => o.text.length <= 44);
    return `<div class="lr-opts${short ? ' two' : ''}${q.type === 'truefalse' ? ' tf' : ''}" role="group" aria-label="Answers">${rows.map((o, i) => `<button class="lr-opt" type="button" data-lr="pick" data-v="${esc(o.id)}"><kbd>${q.type === 'truefalse' ? o.text[0] : i + 1}</kbd><span>${esc(o.text)}</span></button>`).join('')}</div>`;
  }
  function cardHtml() {
    const { id, again } = now(); const q = itemOf(id).question;
    return `<div class="lr-card" data-lr-card>
        <p class="lr-kicker${again ? ' again' : ''}">${again ? ICON.again : ''}${esc(kicker(q, again))}</p>
        <h1 class="lr-prompt${promptHtml(q).length > 170 ? ' long' : ''}" tabindex="-1" data-lr-prompt>${promptHtml(q)}</h1>
        ${answersHtml(q)}
      </div>`;
  }
  const pct = () => (R.at / Math.max(1, R.queue.length)) * 100;
  function footHtml() {
    const { id } = now(); const q = itemOf(id).question;
    if (q.type === 'explain') return `<div class="lr-foot-in"><p class="lr-tip">Two or three sentences are enough.</p><div class="lr-do"><button class="btn btn-quiet" type="button" data-lr="skip">Show me</button><button class="btn" type="button" data-lr="compare">Compare</button></div></div>`;
    const tip = q.type === 'matching' ? 'Pick a word, then what belongs to it.' : q.type === 'truefalse' ? 'Press T or F, or click.' : `Press 1 to ${options(q).length}, or click.`;
    return `<div class="lr-foot-in"><p class="lr-tip">${tip}</p><div class="lr-do">${R.kind === 'sprint' ? '' : '<button class="btn btn-quiet" type="button" data-lr="skip">I don’t know</button>'}</div></div>`;
  }
  function html() {
    if (!R) return '';
    if (R.phase === 'end') return endHtml();
    const sprint = R.kind === 'sprint';
    return `<div class="ln-root lr" data-lr data-tone="${H.toneOf(R.subject.id)}">
      <header class="lr-top focus-bar"><button class="icon-btn lr-x" type="button" data-lr="leave" aria-label="End the round" title="End the round. What you answered counts (Esc)">${ICON.x}</button>
        <div class="lr-bar${sprint ? ' time' : ''}" role="progressbar" aria-label="${sprint ? 'Time left' : 'Progress'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct())}"><i data-lr-bar${sprint ? '' : ` data-pct="${pct()}"`}></i></div>
        <span class="lr-count" data-lr-count>${countHtml()}</span></header>
      <div class="lr-stage" data-lr-stage>${cardHtml()}</div>
      <div class="lr-ground">${hostHtml()}<footer class="lr-foot" data-lr-foot>${footHtml()}</footer></div>
    </div>`;
  }
  const countHtml = () => (R.kind === 'sprint' ? `<b>${R.right}</b><small data-lr-sec>${R.left == null ? R.seconds : R.left} s</small>` : R.row >= 2 ? `<b class="lr-row">${ICON.bolt}${R.row} in a row</b>` : `<small>${Math.min(R.at + 1, R.queue.length)} of ${R.queue.length}</small>`);

  function mount() {
    if (!R) return;
    if (R.phase === 'end') { mountEnd(); return; }
    if (R.enter) { R.enter = false; if (DR) DR.wave('touch', null, 1.6); const p = $('[data-lr-prompt]'); if (p) p.focus({ preventScroll: true }); if (R.kind === 'sprint') countdown(); const host = $('[data-lr-host] .sc-who'); if (host) SC.play(host, ['enter', host.dataset.move], { fresh: true, delay: 120 }); }
    const text = $('[data-lr-text]'); if (text) text.focus();
  }
  /* The next question slides in where the last one was; the bar and the count go on from their last value. */
  function show() {
    R.phase = 'ask'; const stage = $('[data-lr-stage]'); const foot = $('[data-lr-foot]'); if (!stage) return;
    stage.innerHTML = cardHtml(); foot.className = 'lr-foot'; foot.innerHTML = footHtml(); sync(); hostAsks();
    const card = stage.firstElementChild; stage.scrollTop = 0; if (SND) SND.play('flow'); if (DR) DR.flow(-150);
    if (!MO.reduced()) card.animate([{ opacity: 0, transform: `translateX(${R.kind === 'sprint' ? 26 : 54}px)` }, { opacity: 1, transform: 'none' }], { duration: R.kind === 'sprint' ? 130 : 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    const target = $('[data-lr-text]') || $('[data-lr-prompt]'); if (target) target.focus({ preventScroll: true });
  }
  function sync() {
    const bar = $('.lr-bar'); if (bar && R.kind !== 'sprint') { const done = R.phase === 'told' || R.phase === 'mark' ? ((R.at + 1) / R.queue.length) * 100 : pct(); bar.setAttribute('aria-valuenow', String(Math.round(done))); $('[data-lr-bar]').style.width = `${done}%`; }
    const count = $('[data-lr-count]'); if (count) count.innerHTML = countHtml();
  }

  // ───────── the sprint's clock
  function countdown() {
    const bar = $('[data-lr-bar]'); R.startedAt = Date.now(); R.left = R.seconds; if (!bar) return;
    bar.style.width = '100%'; if (!MO.reduced()) bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: R.seconds * 1000, easing: 'linear', fill: 'forwards' });
    R.tick = setInterval(() => {
      R.left = Math.max(0, R.seconds - Math.floor((Date.now() - R.startedAt) / 1000)); const s = $('[data-lr-sec]'); if (s) { s.textContent = `${R.left} s`; s.classList.toggle('soon', R.left <= 10); }
      if (!R.left) { clearInterval(R.tick); if (R.phase !== 'end') finish(); }
    }, 250);
  }

  // ───────── answering
  const fail = error => { R.busy = false; H.toast(error.message || 'That did not work.', { error: true }); };
  async function answer(response) {
    const { id, again } = now(); const q = itemOf(id).question; if (R.busy || R.phase !== 'ask') return;
    R.busy = true; const mine = R;
    try {
      if (again) await D().assessmentRetry({ assessmentId: R.assessment.id, itemId: id });
      await D().assessmentSaveAnswer({ itemId: id, response });
      const f = await D().assessmentCheck({ assessmentId: R.assessment.id, itemId: id });
      if (R !== mine || R.phase === 'end') return;
      R.busy = false; R.phase = 'told'; tell(q, f, response, again);
    } catch (error) { if (R === mine) fail(error); }
  }
  const textOf = (q, f) => (q.type === 'truefalse' ? (f.key.correct ? 'True' : 'False') : q.type === 'choice' ? (f.key.correct || []).map(x => (options(q).find(o => o.id === x) || {}).text).join(', ') : '');
  function tell(q, f, response, again) {
    const right = isRight(f); const { id } = now(); R.told[id] = f;
    if (right) { R.row += 1; R.best = Math.max(R.best, R.row); R.right += 1; } else R.row = 0;
    const later = !right && !again && R.kind !== 'sprint' && R.queue.filter(x => x.again).length < 6; if (later) R.queue.push({ id, again: true });
    if (q.type === 'matching') pairsTold(q, f);
    else {
      const picked = q.type === 'truefalse' ? [String(response.value)] : response.choice || []; const key = q.type === 'truefalse' ? [String(f.key.correct)] : f.key.correct || [];
      for (const b of document.querySelectorAll('[data-lr] [data-lr="pick"]')) { const own = key.includes(b.dataset.v); b.disabled = true; b.classList.remove('picked'); b.classList.add(own ? 'right' : picked.includes(b.dataset.v) ? 'wrong' : 'rest'); if (own) b.querySelector('kbd').innerHTML = ICON.check; else if (picked.includes(b.dataset.v)) b.querySelector('kbd').innerHTML = ICON.x; }
      const gap = $('[data-lr-gap]'); if (gap) { gap.classList.add('full', right ? 'right' : 'wrong'); gap.firstElementChild.textContent = textOf(q, f); }
    }
    sync(); effects(right, response.dontKnow);
    say(right ? 'Right.' : `Not quite. ${textOf(q, f)}`);
    if (R.kind === 'sprint') { R.auto = setTimeout(next, right ? 260 : 620); return; }
    const source = (f.source || [])[0]; const quote = source && source.quote ? source.quote : ''; const shownBy = q.type === 'choice' && q.prompt.includes(GAP); // the filled sentence is the quote
    const why = right ? '' : f.explanation || (shownBy || q.type === 'matching' ? '' : quote && quote !== (q.payload && q.payload.statement) ? `Your file says: ${window.PerflwStudyGuide.said(quote)}` : '');
    const word = right ? YES[(R.right - 1) % YES.length] : response.dontKnow ? 'Now you know' : 'Not quite';
    const foot = $('[data-lr-foot]'); const last = R.at === R.queue.length - 1;
    foot.className = `lr-foot ${right ? 'right' : 'wrong'}`;
    foot.innerHTML = `<div class="lr-foot-in"><div class="lr-said" role="status"><strong>${right ? ICON.check : ''}${esc(word)}</strong>${!right && textOf(q, f) && !shownBy ? `<p>The answer is <b>${esc(textOf(q, f))}</b>.</p>` : ''}${why ? `<p>${esc(why)}</p>` : ''}${later ? '<p class="lr-later">It comes back once more in this round.</p>' : ''}<div data-lr-why></div></div>
      <div class="lr-do">${!right && R.ai ? '<button class="btn btn-quiet" type="button" data-lr="why">Explain it</button>' : ''}<button class="btn" type="button" data-lr="next" data-lr-focus>${last ? 'Finish' : 'Next'}${ICON.next}</button></div></div>`;
    $('[data-lr-focus]').focus({ preventScroll: true });
    if (right && !f.explanation && q.type !== 'matching' && !MO.reduced()) { const b = $('[data-lr-focus]'); b.classList.add('lr-auto'); R.auto = setTimeout(next, AUTO); }
  }
  function effects(right, gaveUp) {
    // The sound and the wave through the floating shapes come from the same place: the tile that was chosen.
    const from = $(right ? '.lr-opt.right' : '.lr-opt.wrong') || $('[data-lr-gap]') || $('[data-lr-card]');
    if (SND) SND.play(right ? 'right' : gaveUp ? 'page' : 'wrong', { row: R.row });
    if (DR) DR.wave(right ? 'right' : gaveUp ? 'touch' : 'wrong', from, right && R.row >= 3 ? 1.5 : 1);
    if (R.kind !== 'sprint' || right) hostDoes(right ? (R.row > 0 && R.row % 3 === 0 ? ['cheer', 'clap'] : GLAD[R.right % GLAD.length]) : gaveUp ? 'nod' : SORRY[R.at % SORRY.length]);
    if (MO.reduced()) return;
    const card = $('[data-lr-card]'); const hit = $('.lr-opt.right');
    if (right) { if (hit) { hit.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); sparks(hit, 14); } }
    else if (card) card.animate([0, -9, 8, -5, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: 'ease-out' });
  }
  /* Small pieces in the subject's colors; they fly from the middle of an element and are gone. */
  function sparks(el, n, far = 1, root = document.querySelector('[data-lr]')) {
    const r = el.getBoundingClientRect(); const box = document.createElement('span'); box.className = 'lr-sparks'; box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` }); if (!root) return; root.append(box);
    for (let i = 0; i < n; i += 1) {
      const p = document.createElement('i'); p.className = `c${i % 4}`; box.append(p); const a = (Math.PI * 2 * i) / n + (i % 3) * 0.2; const d = (70 + (i * 37) % 60) * far; const x = Math.cos(a) * d * 1.5; const y = Math.sin(a) * d;
      p.animate([{ transform: 'translate(0, 0) scale(1)', opacity: 1 }, { transform: `translate(${x}px, ${y}px) rotate(${180 + i * 40}deg) scale(1)`, opacity: 1, offset: 0.55 }, { transform: `translate(${x * 1.1}px, ${y + 60 * far}px) rotate(${360 + i * 40}deg) scale(.6)`, opacity: 0 }], { duration: 620 + (i % 5) * 90 + far * 120, easing: 'cubic-bezier(0.15, 0.7, 0.4, 1)', fill: 'forwards' });
    }
    setTimeout(() => box.remove(), 1400);
  }

  // ───────── pairs: a word, then what belongs to it. The last pair hands the answer in.
  function pickPair(button) {
    if (R.phase !== 'ask' || R.busy) return;
    const q = itemOf(now().id).question; const all = [...document.querySelectorAll('[data-lr] .lr-pair')]; const lefts = all.filter(b => b.dataset.lr === 'left'); const rights = all.filter(b => b.dataset.lr === 'right');
    const held = () => lefts.find(b => b.getAttribute('aria-pressed') === 'true'); const hold = b => lefts.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    if (button.dataset.lr === 'left') { const on = held() === button; if (R.pairs.has(button.dataset.v)) R.pairs.delete(button.dataset.v); hold(on ? null : button); }
    else {
      const word = held() || lefts.find(b => !R.pairs.has(b.dataset.v)); if (!word) return;
      for (const [l, r] of R.pairs) if (r === button.dataset.v) R.pairs.delete(l);
      R.pairs.set(word.dataset.v, button.dataset.v); hold(lefts.find(b => !R.pairs.has(b.dataset.v)) || null);
    }
    const number = new Map(lefts.map((b, i) => [b.dataset.v, i + 1]));
    lefts.forEach(b => { const on = R.pairs.has(b.dataset.v); b.classList.toggle('set', on); b.querySelector('kbd').textContent = on ? number.get(b.dataset.v) : ''; });
    rights.forEach(b => { const own = [...R.pairs].find(([, r]) => r === b.dataset.v); b.classList.toggle('set', Boolean(own)); b.querySelector('kbd').textContent = own ? number.get(own[0]) : ''; });
    if (R.pairs.size === q.payload.left.length) { const pairs = [...R.pairs]; answer({ pairs }); }
  }
  /* Each word shows its own meaning beside it; the ones that were wrong are marked. */
  function pairsTold(q, f) {
    const truth = new Map(f.key.pairs || []); const box = $('.lr-pairs'); if (!box) return; const [, side] = box.children; const byId = new Map([...side.children].map(b => [b.dataset.v, b]));
    [...box.children[0].children].forEach((b, i) => {
      const ok = R.pairs.get(b.dataset.v) === truth.get(b.dataset.v); const mate = byId.get(truth.get(b.dataset.v)); b.disabled = true; b.setAttribute('aria-pressed', 'false');
      for (const x of [b, mate]) { if (!x) continue; x.disabled = true; x.classList.remove('set'); x.classList.add(ok ? 'right' : 'wrong'); x.querySelector('kbd').textContent = i + 1; }
      if (mate) side.append(mate);
    });
    for (const b of side.children) if (!b.classList.contains('right') && !b.classList.contains('wrong')) b.classList.add('rest');
    R.pairs = new Map();
  }

  // ───────── teaching: write it, then tick what you said. With AI, the Answer Grader ticks first.
  async function compare(skip) {
    if (R.busy) return; const { id } = now(); const text = ($('[data-lr-text]') || {}).value || '';
    if (!skip && (text.trim().match(/\S+/g) || []).length < 3) { H.toast('Write a sentence first, or press Show me.'); return; }
    R.busy = true; const mine = R;
    try {
      await D().assessmentSaveAnswer({ itemId: id, response: skip ? { text: '', dontKnow: true } : { text } });
      const f = await D().assessmentCheck({ assessmentId: R.assessment.id, itemId: id }); if (R !== mine) return;
      R.busy = false; R.phase = 'mark'; hostDoes(skip ? 'explain' : 'nod'); if (!skip) R.taught = (R.taught || 0) + 1; R.verdicts[id] = {}; R.mark = { id, text: skip ? '' : text, rubric: f.key.rubric || [], reasons: {}, by: '' }; paintMark();
      if (!skip && R.ai) grade();
    } catch (error) { if (R === mine) fail(error); }
  }
  function markHtml() {
    const M = R.mark; const given = R.verdicts[M.id]; const q = itemOf(M.id).question;
    return `<div class="lr-card wide" data-lr-card><p class="lr-kicker">Teach it</p><h1 class="lr-prompt long" tabindex="-1" data-lr-prompt>${esc(q.prompt)}</h1>
      <div class="lr-compare">${M.text ? `<div><h2>You wrote</h2><p class="lr-mine">${esc(M.text)}</p></div>` : ''}<div><h2>${M.text ? 'Tick what you said' : 'This is what belongs in it'}</h2>
        ${M.rubric.map(c => `<button class="lr-tick${given[c.id] === 'met' ? ' on' : ''}" type="button" role="checkbox" aria-checked="${given[c.id] === 'met'}" data-lr="tick" data-v="${esc(c.id)}"${M.text ? '' : ' disabled'}><i>${ICON.check}</i><span>${esc(c.criterion)}${M.reasons[c.id] ? `<small>${esc(M.reasons[c.id])}</small>` : ''}</span></button>`).join('')}
        ${M.by ? `<p class="lr-by">${esc(M.by)}</p>` : ''}</div></div></div>`;
  }
  function paintMark() {
    const stage = $('[data-lr-stage]'); if (!stage) return; const last = R.at === R.queue.length - 1; const M = R.mark; const n = Object.values(R.verdicts[M.id]).filter(v => v === 'met').length;
    stage.innerHTML = markHtml(); const foot = $('[data-lr-foot]'); foot.className = 'lr-foot';
    foot.innerHTML = `<div class="lr-foot-in wide"><p class="lr-tip">${M.text ? `${n} of ${M.rubric.length} said.` : 'Read it once, then go on.'}</p><div class="lr-do"><button class="btn" type="button" data-lr="next" data-lr-focus>${last ? 'Finish' : 'Next'}${ICON.next}</button></div></div>`; sync();
  }
  async function grade() {
    const mine = R; const M = R.mark; M.by = 'The Answer Grader is reading your answer…'; paintMark();
    try {
      const g = await D().roundGrade({ itemId: M.id }); if (R !== mine || R.mark !== M || R.phase !== 'mark') return;
      for (const v of g.verdicts) { R.verdicts[M.id][v.id] = v.verdict === 'missing' ? 'missing' : 'met'; if (v.reason) M.reasons[v.id] = v.reason; }
      M.by = `Checked by the Answer Grader${g.by ? ` (${g.by})` : ''}. You decide: click a line to change it.`;
    } catch { M.by = ''; }
    if (R === mine && R.mark === M && R.phase === 'mark') paintMark();
  }
  async function explain(button) {
    const mine = R; const { id } = now(); const box = $('[data-lr-why]'); if (!box) return; button.disabled = true; box.innerHTML = '<p class="lr-wait">The Subject Assistant is reading your file…</p>';
    try { const e = await D().roundExplain({ itemId: id }); if (R === mine && box.isConnected) box.innerHTML = `<p>${esc(e.text)}</p><p class="lr-by">Subject Assistant${e.by ? ` (${esc(e.by)})` : ''}, from your file</p>`; }
    catch (error) { if (box.isConnected) box.innerHTML = `<p class="lr-wait">${esc(error.message)}</p>`; }
  }

  // ───────── on, and the end
  function next() {
    clearTimeout(R.auto); if (!['told', 'mark'].includes(R.phase) || R.busy) return;
    if (R.at >= R.queue.length - 1) { finish(); return; }
    R.at += 1; R.pairs = new Map(); show();
  }
  /* Everything answered counts, also when the round ends early. `quiet`: leave without the last page. */
  async function finish({ quiet = false } = {}) {
    if (!R || R.finishing) return null; stop(); R.finishing = true; if (R.startedAt) R.spent = Math.min(R.seconds, Math.max(1, Math.round((Date.now() - R.startedAt) / 1000))); const mine = R;
    try {
      const end = await D().roundFinish({ assessmentId: R.assessment.id, verdicts: R.verdicts }); if (R !== mine) return end;
      if (quiet || end.empty) { R = null; if (after) after.leave(end); return end; }
      R.end = end; R.phase = 'end'; if (after) after.done(end); return end;
    } catch (error) { if (R === mine) { R.finishing = false; fail(error); if (quiet) { R = null; if (after) after.leave(null); } } return null; }
  }
  const NEXT = { topic: n => n.title, review: n => plural(n.due, 'review'), teach: n => `Teach it, ${n.title}`, mix: () => 'Mixed round' };
  function endHtml() {
    const E = R.end; const all = E.total && E.right === E.total; const P = window.PerflwLearningPath; const word = E.next && NEXT[E.next.kind];
    const title = E.kind === 'sprint' ? `${E.right} right in ${R.spent || R.seconds} seconds` : E.kind === 'teach' ? (R.taught ? `You taught ${plural(R.taught, 'part')}` : 'Read today, taught next time') : all ? (E.total === 1 ? 'Right' : `All ${E.total} right`) : `${E.right} of ${E.total} right`;
    const sub = E.kind === 'sprint' ? (E.right > E.best ? (E.best ? `Your best yet. It was ${E.best}.` : 'Your first sprint. Beat it next time.') : E.best ? `Your best is ${E.best}.` : '') : E.later ? `${E.later} more on the second try.` : R.best >= 3 ? `${R.best} in a row.` : '';
    const look = E.missed.filter(m => m.type !== 'matching'); // pairs say nothing without their tiles
    const moved = E.topics.filter(t => RS.step(t.after) > RS.step(t.before));
    const rows = [...moved, ...E.topics.filter(t => !moved.includes(t))].slice(0, 3);
    return `<div class="ln-root lr lr-end" data-lr data-tone="${H.toneOf(R.subject.id)}">
      <header class="lr-top focus-bar"><button class="icon-btn lr-x" type="button" data-lr="close" aria-label="Back to ${esc(R.back || R.subject.name)}" title="Back to ${esc(R.back || R.subject.name)} (Esc)">${ICON.x}</button><strong>${esc(R.title || R.subject.name)}</strong></header>
      <div class="lr-stage"><div class="lr-final">
        <h1 tabindex="-1" data-lr-prompt>${esc(title)}</h1>${sub ? `<p class="lr-sub">${esc(sub)}</p>` : ''}
        <div class="lr-gains">
          ${rows.map(t => `<div class="lr-gain" data-lr-gain="${esc(t.after)}">${P.ring(t.before, 58)}<span><strong>${esc(t.title)}</strong><small>${RS.step(t.after) > RS.step(t.before) ? `Up to ${P.LEVEL[t.after]}` : P.LEVEL[t.after]}</small></span></div>`).join('')}
          <div class="lr-gain days">${P.weekHtml(E.week)}<span><strong>${E.streak === 1 ? 'First day in a row' : `${E.streak} days in a row`}</strong><small>${E.firstToday ? 'Today counts now' : 'Today is done'}</small></span></div>
        </div>
        ${look.length ? `<section class="lr-missed" aria-label="Look at these again"><h2>Look at ${look.length === 1 ? 'this' : 'these'} again</h2><ul>${look.slice(0, 4).map(m => `<li><p>${m.prompt.includes(GAP) ? esc(m.prompt).replace(GAP, `<b>${esc(m.correct)}</b>`) : esc(m.prompt)}</p>${m.type === 'explain' || m.prompt.includes(GAP) ? '' : `<b>${m.type === 'truefalse' ? `This is ${esc(m.correct.toLowerCase())}.` : esc(m.correct)}</b>`}</li>`).join('')}</ul>${look.length > 4 ? `<small>and ${look.length - 4} more</small>` : ''}</section>` : ''}
      </div></div>
      <div class="lr-ground">${pics() ? `<div class="lr-host both" data-lr-host>${SC.actor('ask', 'nod')}${SC.actor('tell', 'nod')}</div>` : ''}<footer class="lr-foot"><div class="lr-foot-in"><div class="lr-do"><button class="btn btn-quiet" type="button" data-lr="close">Back to ${esc(R.back || R.subject.name)}</button></div><div class="lr-do">${R.kind === 'sprint' ? '<button class="btn btn-quiet" type="button" data-lr="again">Sprint again</button>' : ''}${word ? `<button class="btn lr-go" type="button" data-lr="go" data-lr-focus>${ICON.next}<span>Next: ${esc(word(E.next))}</span></button>` : E.next && E.next.kind === 'final' ? '<button class="btn lr-go" type="button" data-lr="final" data-lr-focus><span>See the final exam</span></button>' : ''}</div></div></footer></div></div>`;
  }
  function mountEnd() {
    const title = $('[data-lr-prompt]'); const go = $('[data-lr-focus]'); if (go) go.focus({ preventScroll: true }); else if (title) title.focus({ preventScroll: true });
    if (R.shown) return; R.shown = true; say(`${title ? title.textContent : 'Round done'}.`); const E = R.end; const P = window.PerflwLearningPath;
    const up = E.topics.some(t => RS.step(t.after) > RS.step(t.before)); const good = E.total >= 3 && E.right >= E.total * 0.8;
    const how = E.kind === 'teach' ? 'done' : up ? 'win' : SM ? SM.outcome(E.right, E.total) : 'done';
    { const [a, b] = document.querySelectorAll('[data-lr] .lr-host.both .sc-who'); if (a) { SC.play(a, how === 'win' ? ['cheer', 'sway'] : how === 'lose' ? 'shrug' : 'wave', { fresh: true, delay: 200 }); SC.play(b, how === 'win' ? ['cheer', 'clap'] : how === 'lose' ? 'point' : 'nod', { fresh: true, delay: 380 }); } }
    if (SND) SND.play(how, { level: up }); if (DR) DR.wave(how === 'win' ? 'right' : how === 'lose' ? 'wrong' : 'touch', title, how === 'win' ? 2 : 1);
    if (BK && BK.due(E.days)) { const mine = R; R.brick = setTimeout(() => { if (R === mine) layBrick(); }, up ? 2100 : 1500); }
    const raise = () => { for (const el of document.querySelectorAll('[data-lr-gain]')) P.setRing(el.querySelector('.lp-ring'), el.dataset.lrGain); };
    if (MO.reduced()) { raise(); return; }
    setTimeout(raise, 380); if (title && (up || good)) setTimeout(() => { if (title.isConnected) sparks(title, 34, 2.2); }, 160);
  }

  /* The first round of a day lays a brick (bricks.js): a moment after its result, or at once when the student goes on before. Only here
     a brick falls. */
  function layBrick() { if (!R || !R.brick) return null; clearTimeout(R.brick); R.brick = 0; BK.laid(R.end.days); return BK.play({ days: R.end.days, streak: R.end.streak, tone: H.toneOf(R.subject.id) }); }

  // ───────── clicks and keys
  function click(event) {
    if (!R) return false; const friend = event.target.closest('.lr-host .sc-who'); if (friend) { SC.poke(friend); return true; }
    const b = event.target.closest('[data-lr]:not(.lr)'); if (!b) return false;
    if (R.phase === 'end') { const laid = layBrick(); if (laid) { laid.then(() => { if (b.isConnected) b.click(); }); return true; } }
    switch (b.dataset.lr) {
      case 'pick': { if (R.phase !== 'ask' || R.busy) return true; b.classList.add('picked'); const q = itemOf(now().id).question; answer(q.type === 'truefalse' ? { value: b.dataset.v === 'true' } : { choice: [b.dataset.v] }); return true; }
      case 'left': case 'right': pickPair(b); return true;
      case 'skip': if (instant(itemOf(now().id).question)) answer({ dontKnow: true }); else compare(true); return true;
      case 'compare': compare(false); return true;
      case 'tick': { const v = R.verdicts[R.mark.id]; v[b.dataset.v] = v[b.dataset.v] === 'met' ? 'missing' : 'met'; paintMark(); const el = $(`[data-lr="tick"][data-v="${CSS.escape(b.dataset.v)}"]`); if (el) el.focus({ preventScroll: true }); return true; }
      case 'why': clearTimeout(R.auto); explain(b); return true;
      case 'next': next(); return true;
      case 'leave': finish(); return true;
      case 'close': close(); return true;
      case 'go': { const n = R.end.next; const s = R.subject; if (after) after.next(s.id, n); return true; }
      case 'again': if (after) after.next(R.subject.id, { kind: 'sprint' }); return true;
      case 'final': { const s = R.subject; R = null; if (after) after.final(s.id); return true; }
      default: return false;
    }
  }
  function close() { R = null; if (after) after.leave(null); }
  function key(event) {
    if (!R || !document.querySelector('[data-lr]') || event.ctrlKey || event.metaKey || event.altKey) return false;
    const take = () => { event.preventDefault(); event.stopPropagation(); return true; };
    if (event.key === 'Escape') { if (R.phase === 'end') { const mine = R; const laid = layBrick(); if (laid) laid.then(() => { if (R === mine) close(); }); else close(); } else finish(); return take(); }
    if (R.phase === 'end') return false;
    const typing = event.target.matches && event.target.matches('textarea');
    if (R.phase === 'ask' && !typing) {
      const q = itemOf(now().id).question; const k = event.key.toLowerCase();
      if (q.type === 'choice' || q.type === 'truefalse') {
        const all = [...document.querySelectorAll('[data-lr] [data-lr="pick"]')]; const b = q.type === 'truefalse' && 'tf'.includes(k) ? all[k === 't' ? 0 : 1] : /^[1-9]$/.test(k) ? all[Number(k) - 1] : null;
        if (b) { b.click(); return take(); }
      }
      return false;
    }
    if (['told', 'mark'].includes(R.phase) && event.key === 'Enter' && !(event.target.matches && event.target.matches('[data-lr="tick"], [data-lr="why"]'))) { next(); return take(); }
    return false;
  }

  window.PerflwLearningRound = {
    init: (helpers, hooks) => { H = helpers; after = hooks; }, begin, html, mount, click, key, finish, sparks,
    active: () => Boolean(R), playing: () => Boolean(R && R.phase !== 'end'), subjectId: () => (R ? R.subject.id : null), forget: () => { stop(); R = null; },
    /* The student went somewhere else in the middle of a round: what was answered counts, and nothing is shown. */
    settle: () => { const r = R; stop(); R = null; if (r && !r.finishing) D().roundFinish({ assessmentId: r.assessment.id, verdicts: r.verdicts }).catch(() => {}); },
  };
})();
