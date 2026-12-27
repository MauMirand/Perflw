/* The companion (window.PerflwCompanion, ADR-033): Rondo as a ball that stays with the student on every page. It can be put anywhere,
   and a click opens a bubble beside it: one line to write in and the last answer, so that the page stays readable. It closes with a click on
   the page. Only when asked for it becomes a large panel with the whole talk. The talk itself is an ordinary conversation of the Chat
   page: chat.js shows and sends it, because only one of the two is ever on screen (on the Chat page the companion steps aside).

   Here: the ball (drag, roll, keyboard), its small movements, and the bubble or panel around the talk. Where things stand and what a sentence
   means is in companion-model.js, what the page says in companion-page.js.

   What it costs is kept small: nothing runs while nobody touches it, a movement ends by itself, and with Reduce motion it stands still. */
(function () {
  'use strict';
  const M = window.PerflwCompanionModel; const P = window.PerflwCompanionPage; const MC = window.PerflwMascots; const MV = window.PerflwMoves; const ST = window.PerflwStage; const MO = window.PerflwMotion;
  const LIFT = 5;            // px the pointer moves before a press is a drag
  const STEP = 24;           // px for one press of an arrow key
  const TURN = 360 / (Math.PI * M.SIZE); // degrees it rolls for one px
  const BALL = Object.freeze({ ...MC.STAND, tuck: 1, gx: 0, gy: 0, sig: 0.3 });
  const UP = Object.freeze({ ...MC.STAND, gx: 0, front: 0.9, back: 0.35, brow: 0.2, sig: 0.6 });
  let H = null; // from renderer.js
  let el = null; let ball = null; let art = null; let panel = null;
  const K = { at: { x: 0, y: 0 }, drag: null, chat: null, kind: '', title: '', know: true, picked: '', draft: '', busy: false, news: false, body: 'start', big: false, from: '', asked: '', key: '', ai: null, dropped: 0 };

  const esc = value => H.esc(value); const $ = (selector, root = document) => root.querySelector(selector);
  const win = () => ({ w: window.innerWidth, h: window.innerHeight });
  const pref = () => H.prefs().companion;
  const seen = () => Boolean(el && !el.hidden); const isOpen = () => Boolean(panel);
  const row = id => H.state().chats.find(c => c.id === id) || null;

  // ───────── how it moves
  const look = { who: 'ask' };
  function pose(to, ms = 260, then = null) {
    const from = ST.now(art) || BALL; if (MO.reduced()) { ST.set(art, to, look); if (then) then(); return; }
    ST.run(art, { ms, end: to, f: t => MV.blend(from, to, t * 1000 / ms) }, { ...look, then });
  }
  /* How it stands when nothing happens: a ball, or on its feet beside the open panel with its eyes on it. */
  const calm = () => (isOpen() ? { ...UP, gx: el.dataset.side === 'left' ? -0.9 : 0.9, front: 0.3, back: 0.2 } : K.news ? UP : BALL);
  const rest = (ms = 320) => { if (!K.drag) pose(calm(), ms); };
  function act(name) { if (K.drag) return; if (MO.reduced()) { rest(); return; } ST.run(art, MV.play(name, ST.now(art) || BALL), { ...look, then: () => rest() }); }
  /* While the AI works: hand on the chin and three dots. After a few turns it holds still, the panel shows that work goes on. */
  function think(round = 0) {
    if (!K.busy || K.drag) return; const wave = t => Math.sin(t / 2.6 * 2 * Math.PI); const at = t => ({ ...MC.STAND, h: -7 + 2.5 * wave(t), gx: 0.55, gy: -0.9, mouth: 'flat', brow: 0.25, sig: 0.45, hold: 1, spot: 'chin', thing: 'dots', show: 1, k: (t / 1.3) % 1 });
    if (MO.reduced() || round > 3) { ST.set(art, at(0.4), look); return; }
    const go = () => ST.run(art, { ms: 2600, end: at(2.599), f: at }, { ...look, then: () => think(round + 1) }); if (round) go(); else pose(at(0), 220, go);
  }

  // ───────── where it is
  const study = () => K.kind === 'study'; // the study page has its own chat on the right, so Rondo has a place of its own there
  function home() {
    const own = study() ? pref().study : pref().place; if (own) return M.toPixels(own, win());
    const side = study() && $('.ln-side'); const box = side && side.getBoundingClientRect(); const corner = M.toPixels(null, win());
    return box && box.width > 80 ? { x: Math.max(M.SIDE, Math.round(box.left) - M.SIZE - M.EDGE), y: corner.y } : corner;
  }
  function put(at) {
    K.at = at; el.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`; const panelBox = isOpen() ? fit() : null; if (K.drag) return;
    const free = M.toastAt(seen() ? at : null, panelBox && { x: panelBox.x, y: panelBox.y, w: panelBox.width, h: panelBox.height }, win()); const css = document.documentElement.style; css.setProperty('--toast-right', `${free.right}px`); css.setProperty('--toast-bottom', `${free.bottom}px`);
  }
  function keep(at) { const place = M.toPlace(at, win()); const p = pref(); if (study()) p.study = place; else p.place = place; H.save(); }
  /* Rolls from where it is to `to`. It ends upright, so it turns a little more or less than the way is long. */
  function rollTo(to, ms = 360) {
    const from = { ...K.at }; const way = Math.hypot(to.x - from.x, to.y - from.y); const now = ST.now(art) || BALL; put(to); keep(to);
    if (MO.reduced() || way < 1) { rest(200); return; }
    el.animate([{ transform: `translate3d(${from.x}px, ${from.y}px, 0)` }, { transform: el.style.transform }], { duration: ms, easing: MO.EASE || 'cubic-bezier(.2, .8, .2, 1)' });
    const turn = now.roll + Math.sign(to.x - from.x || 1) * way * TURN; const end = Math.round(turn / 360) * 360;
    ST.run(art, { ms, end: { ...BALL, roll: 0 }, f: t => { const p = 1 - (1 - Math.min(1, t * 1000 / ms)) ** 3; return { ...BALL, roll: now.roll + (end - now.roll) * p }; } }, { ...look, then: () => rest() });
  }

  function onDown(event) {
    if (event.button !== 0) return; K.picked = P.picked() || (isOpen() ? K.picked : ''); ball.setPointerCapture(event.pointerId);
    K.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { ...K.at }, roll: 0, lifted: false, track: [] };
  }
  function onMove(event) {
    const d = K.drag; if (!d || event.pointerId !== d.id) return; const dx = event.clientX - d.x; const dy = event.clientY - d.y;
    if (!d.lifted) { if (Math.hypot(dx, dy) < LIFT) return; d.lifted = true; el.classList.add('held'); if (panel && !K.big) close({ focus: false }); document.body.classList.add('co-moving'); ST.stop(art); }
    const { w, h } = win(); const at = { x: Math.max(4, Math.min(w - M.SIZE - 4, d.from.x + dx)), y: Math.max(M.TOP, Math.min(h - M.SIZE - 4, d.from.y + dy)) };
    d.roll += (at.x - K.at.x) * TURN; d.track.push({ x: event.clientX, y: event.clientY, t: event.timeStamp }); if (d.track.length > 6) d.track.shift();
    if (!d.frame) d.frame = requestAnimationFrame(() => { d.frame = 0; if (K.drag !== d) return; put(d.now); if (!MO.reduced()) ST.set(art, { ...BALL, roll: d.roll, wide: 0.5, brow: 0.3, mouth: 'o' }, look); }); d.now = at;
  }
  function onUp(event) {
    const d = K.drag; if (!d || event.pointerId !== d.id) return; K.drag = null; cancelAnimationFrame(d.frame); el.classList.remove('held'); document.body.classList.remove('co-moving'); if (!d.lifted) return;
    K.dropped = event.timeStamp; // the click that follows a drag is not a click
    if (event.type === 'pointercancel') { put(d.from); rest(); return; } if (d.now) K.at = d.now;
    const a = d.track[0]; const b = d.track[d.track.length - 1]; const time = a && b ? b.t - a.t : 0; const still = b && event.timeStamp - b.t > 60; const speed = time > 8 && !still ? { x: (b.x - a.x) / time, y: (b.y - a.y) / time } : { x: 0, y: 0 };
    rollTo(M.settle(K.at, speed, win()));
  }
  function onBallKey(event) {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]; if (!way || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault(); event.stopPropagation(); const far = event.shiftKey ? STEP * 5 : STEP; const { w, h } = win();
    rollTo({ x: Math.max(M.SIDE, Math.min(w - M.SIZE - M.SIDE, K.at.x + way[0] * far)), y: Math.max(M.TOP, Math.min(h - M.SIZE - M.EDGE, K.at.y + way[1] * far)) }, 180);
  }

  // ───────── the panel
  function fit() {
    if (!K.big) {
      const b = M.bubbleAt(K.at, win()); el.dataset.side = b.side; Object.assign(panel.style, { width: `${b.width}px`, height: 'auto', left: `${b.x}px`, top: b.low ? 'auto' : `${b.top}px`, bottom: b.low ? `${b.bottom}px` : 'auto', transform: 'none' });
      panel.style.setProperty('--most', `${b.most}px`); panel.dataset.side = b.side; panel.dataset.low = b.low ? 'yes' : 'no'; const r = panel.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height };
    }
    const box = M.panelAt(K.at, win(), K.body === 'start' ? M.PANEL.start : M.PANEL.height); el.dataset.side = box.side; Object.assign(panel.style, { left: '0', top: '0', bottom: 'auto' });
    panel.style.width = `${box.width}px`; panel.style.height = `${box.height}px`; panel.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`; panel.dataset.side = box.side; panel.dataset.low = box.low ? 'yes' : 'no'; return box;
  }
  const placeOf = at => `${at.kind}:${at.id || at.title}:${at.topic || ''}`; // a page, as far as the talk is concerned
  const pageOf = at => `${at.kind}:${at.id || at.title}`; // a page, as far as the open chat is concerned
  const pageName = () => (K.picked ? 'Selected text' : K.title);
  /* The line under the message field; chat.js asks for it again whenever the turn begins or ends. */
  function bar(busy) {
    const about = K.picked ? `<button class="co-page" type="button" data-co="unpick" aria-label="Leave out the selected text" title="Leave out the selected text">${H.icon('page')}<span>Selected text</span>${H.icon('x')}</button>`
      : `<button class="co-page" type="button" data-co="know" aria-pressed="${K.know}" title="${K.know ? 'Rondo reads this page for its answer. Press to leave it out.' : 'Rondo does not read this page. Press to let it.'}">${H.icon('page')}<span>${esc(pageName())}</span></button>`;
    const more = K.big ? '' : `<button class="icon-btn co-big" type="button" data-co="big" aria-label="Show the whole chat" title="Show the whole chat">${BIG}</button>`; const send = busy ? `<button class="icon-btn solid chat-send" type="button" data-chat="stop" aria-label="Stop" title="Stop">${H.icon('stop')}</button>` : `<button class="icon-btn solid chat-send" type="submit" aria-label="Send message" title="Send (Enter)">${H.icon('send')}</button>`;
    return `<div class="chat-bar co-bar">${about}<span class="chat-bar-space"></span>${more}${send}</div>`;
  }
  const paintBar = () => { const host = panel && $('[data-chat-bar-host]', panel); if (host) host.innerHTML = bar(Boolean(K.chat && H.chat.isBusy(K.chat))); };
  function startHtml() {
    const S = H.state(); const asks = M.asks({ ...P.here(), title: K.title, picked: K.picked }); const off = K.ai && K.ai.available === false;
    if (!K.big) return `<div class="co-start"><div class="co-done" data-co-done aria-live="polite"></div><div class="co-asks">${asks.slice(0, 2).map(askHtml).join('')}</div></div>`;
    return `<div class="co-start"><h2>${esc(M.hello(S.user && S.user.displayName, new Date().getHours()))}</h2><p>${K.picked ? 'You selected some text. What about it?' : 'What can I do for you here?'}</p>
        ${off ? `<p class="co-off">${esc(K.ai.reason || 'No AI is running on this computer.')} <button class="link-btn" type="button" data-co="agents">AI on this computer</button></p>` : ''}
        <div class="co-asks">${asks.map(askHtml).join('')}</div>
        <div class="co-done" data-co-done aria-live="polite"></div></div>`;
  }
  const askHtml = a => `<button type="button" data-co="${a.act === 'play' ? 'play' : 'ask'}" data-ask="${esc(a.ask || '')}">${esc(a.label)}</button>`;
  /* In a talk that goes on: what can be asked about a page that the talk has not been to yet. */
  function paintMore() {
    const box = panel && $('.co-more', panel); if (!box) return; const at = P.here(); const isNew = K.big && K.body === 'talk' && !K.busy && (K.picked || K.asked !== placeOf(at));
    box.innerHTML = isNew ? M.asks({ ...at, picked: K.picked }).slice(0, 2).map(askHtml).join('') : '';
  }
  function listHtml() {
    const list = H.state().chats.slice(0, 12);
    return `<div class="co-list" role="list">${list.length ? list.map(c => `<button type="button" role="listitem" data-co="open" data-id="${esc(c.id)}"${c.id === K.chat ? ' aria-current="true"' : ''}><strong>${esc(c.title)}</strong><small>${esc(H.stamp(c.updated_at))}</small></button>`).join('') : '<p class="co-none">No earlier chats yet.</p>'}</div>`;
  }
  function paintHead() {
    if (!panel || !K.big) return; const now = K.chat && row(K.chat); const text = now ? now.title : 'New chat'; const t = $('.co-title', panel); $('span', t).textContent = text; t.setAttribute('aria-expanded', String(K.body === 'list'));
    $('[data-co="new"]', panel).disabled = !K.chat;
  }
  function paintBody() {
    if (!panel) return; const body = $('.co-body', panel); panel.dataset.body = K.body; paintHead();
    if (K.body === 'talk') { body.innerHTML = `<div class="chat-messages" aria-live="polite" data-chat-messages${K.big ? '' : ' data-still'}></div>`; H.chat.mount(); if (K.big) { const box = $('.chat-messages', body); box.scrollTop = box.scrollHeight; } } else body.innerHTML = K.body === 'list' ? listHtml() : startHtml(); paintMore();
  }
  /* From the greeting to a talk the panel grows; everything else changes at once. */
  function show(body) {
    const grows = panel && K.big && (K.body === 'start') !== (body === 'start') && !MO.reduced(); K.body = body; paintBody(); if (!panel) return;
    if (grows) { const box = panel; box.classList.add('grows'); setTimeout(() => box.classList.remove('grows'), 260); } put(K.at); const list = K.big && $('.chat-messages', panel); if (list) list.scrollTop = list.scrollHeight;
  }
  const back = () => show(K.chat ? 'talk' : 'start');

  const BIG = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="11.5,4 16,4 16,8.5"/><polyline points="8.5,16 4,16 4,11.5"/><line x1="16" y1="4" x2="11.5" y2="8.5"/><line x1="4" y1="16" x2="8.5" y2="11.5"/></svg>';
  function build() {
    const button = (act, label, icon) => `<button class="icon-btn" type="button" data-co="${act}" aria-label="${label}" title="${label}">${H.icon(icon)}</button>`;
    const box = document.createElement('section'); box.className = `co-panel${K.big ? '' : ' small'}`; box.id = 'co-panel'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Rondo, your companion');
    box.innerHTML = `<div class="co-card">${K.big ? `<header class="co-head"><button class="co-title" type="button" data-co="list" aria-expanded="false" title="Earlier chats"><span></span>${H.icon('down')}</button><span class="co-room"></span>${button('new', 'New chat', 'plus')}${button('chat', 'Open in Chat', 'out')}${button('close', 'Close', 'x')}</header>` : ''}
        <div class="co-body"></div><div class="co-asks co-more"></div>
        <div class="chat-foot co-foot" data-chat-foot><div class="chat-pop" data-chat-pop role="dialog" hidden></div><div class="chat-suggest" data-chat-suggest role="listbox" aria-label="Commands" hidden></div>
          <form class="chat-composer chat-card co-form" data-form="companion"><textarea class="field field-area chat-card-input" id="chat-input" name="content" rows="1" maxlength="8000" placeholder="${K.big ? 'Ask, or say “add … to today”' : 'Ask, or add a to-do'}" aria-label="Message to Rondo"></textarea><div data-chat-bar-host>${bar(false)}</div></form></div></div>`;
    return box;
  }
  /* Opens as a bubble. An answer that nobody has seen yet is shown, an older one is not: then there is only the line to write in. */
  async function open({ big = false } = {}) {
    if (!seen() || panel) return; const last = pref().chat && row(pref().chat); K.chat = last && (K.busy || M.goesOn(last)) ? last.id : null; const fresh = K.news || K.busy; K.news = false; el.classList.remove('news');
    K.big = big; K.from = pageOf(P.here()); K.body = K.chat && (big || fresh) ? 'talk' : 'start'; panel = build(); document.body.append(panel); ball.setAttribute('aria-expanded', 'true'); ball.setAttribute('aria-label', 'Close the chat'); fit(); put(K.at);
    if (K.chat) await H.messages(K.chat); if (!panel) return; paintBody(); paintBar();
    if (!MO.reduced()) $('.co-card', panel).animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    const input = $('#chat-input', panel); input.value = K.draft; input.focus({ preventScroll: true }); if (K.busy) think(); else rest(260);
    later(); if (window.learningData && window.learningData.aiStatus) window.learningData.aiStatus().then(ai => { const was = K.ai && K.ai.available; K.ai = ai; if (panel && K.big && K.body === 'start' && was !== ai.available && ai.available === false) paintBody(); }).catch(() => {});
  }
  function close({ instant = false, focus = true } = {}) {
    if (!panel) return; const old = panel; const input = $('#chat-input', old); K.draft = input ? input.value : ''; K.picked = ''; const inside = old.contains(document.activeElement);
    H.chat.closePop(); panel = null; old.querySelectorAll('[id],[data-chat-messages]').forEach(x => { x.removeAttribute('id'); delete x.dataset.chatMessages; }); // a new page may have the same names at once
    ball.setAttribute('aria-expanded', 'false'); ball.setAttribute('aria-label', 'Ask Rondo'); if (inside && focus && seen()) ball.focus({ preventScroll: true });
    if (instant || MO.reduced()) old.remove(); else { old.inert = true; $('.co-card', old).animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95)' }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => old.remove()); }
    put(K.at); if (!K.busy) rest(260);
  }
  const toggle = () => (panel ? close() : open());
  /* From the bubble to the large panel: the same talk, all of it. */
  async function enlarge() { const text = $('#chat-input', panel).value; close({ instant: true, focus: false }); K.draft = text; await open({ big: true }); }

  // ───────── the talk
  function use(id) { K.chat = id; pref().chat = id; H.save(); }
  async function say(text) {
    const said = String(text || '').trim(); if (!said) return false; if (K.chat && H.chat.isBusy(K.chat)) { H.toast('Still working on the last message. Stop it first.'); return false; }
    const todo = M.todoIn(said); if (todo) { await addTodo(todo); return true; }
    if (!K.chat || !row(K.chat)) { const id = await H.newTalk(H.state().view === 'learning' ? 'learning' : 'personal'); if (!panel) return true; use(id); show('talk'); } else if (K.body !== 'talk') show('talk');
    K.asked = placeOf(P.here()); const list = !K.big && $('.chat-messages', panel); if (list) list.scrollTop = 0; H.chat.send(said); K.picked = ''; paintMore(); paintBar(); return true;
  }
  async function addTodo(todo) {
    const made = await H.addTodo(todo); const note = document.createElement('div'); note.className = 'msg-note is-command co-note'; const text = document.createElement('span'); text.textContent = `Added to ${todo.days ? 'tomorrow' : 'today'}: ${made.text}${made.when ? `, ${made.when}` : ''}`;
    const undo = document.createElement('button'); undo.type = 'button'; undo.className = 'link-btn'; undo.textContent = 'Undo'; undo.dataset.co = 'undo'; undo.dataset.id = made.id; note.append(text, undo);
    if (K.body === 'list') back(); const host = panel && ($('[data-co-done]', panel) || $('.chat-messages', panel)); if (!host) return; const none = $('.chat-empty', host); if (none) none.remove();
    if (host.matches('[data-co-done]')) host.replaceChildren(note); else { host.append(note); host.scrollTop = host.scrollHeight; } act('nod');
  }
  /* For chat.js: what goes along with a message from here. */
  const page = said => P.read({ know: K.know, selected: K.picked, said });
  function onEvent(event) {
    if (!K.chat || event.chatId !== K.chat) return;
    if (event.type === 'turn-start') { K.busy = true; think(); paintMore(); } else if (event.type === 'title') setTimeout(paintHead, 60);
    else if (event.type === 'turn-end') {
      const was = K.busy; K.busy = false; if (!seen()) return; paintMore(); if (event.status !== 'completed') { act(event.status === 'cancelled' ? 'nod' : 'shrug'); return; } if (!was) return;
      if (isOpen()) act('nod'); else { K.news = true; el.classList.add('news'); ball.setAttribute('aria-label', 'Rondo has an answer'); act('aha'); H.announce('Rondo has an answer.'); }
    }
  }

  /* mouse: pressed with the mouse, so the next thing is typing; with the keyboard the focus stays where it is. */
  async function onAct(button, mouse) {
    const id = button.dataset.id;
    switch (button.dataset.co) {
      case 'close': close(); break;
      case 'big': await enlarge(); break;
      case 'list': if (K.body === 'list') back(); else show('list'); break;
      case 'new': K.chat = null; K.busy = false; pref().chat = null; H.save(); show('start'); paintBar(); $('#chat-input', panel).focus(); break;
      case 'open': use(id); K.busy = H.chat.isBusy(id); K.asked = ''; await H.messages(id); show('talk'); paintBar(); $('#chat-input', panel).focus(); break;
      case 'chat': { const talk = K.chat; close({ instant: true, focus: false }); H.openTalk(talk); break; }
      case 'agents': close({ instant: true, focus: false }); H.go('agents'); break;
      case 'know': K.know = !K.know; paintBar(); $(mouse ? '#chat-input' : '[data-co="know"]', panel).focus(); break;
      case 'unpick': K.picked = ''; paintBar(); paintMore(); if (K.body === 'start') paintBody(); $('#chat-input', panel).focus(); break;
      case 'play': { const at = P.here(); close({ focus: false }); H.play(at.id); break; }
      case 'ask': $('#chat-input', panel).focus(); await say(button.dataset.ask).catch(() => {}); break;
      case 'undo': { const note = button.closest('.co-note'); await H.dropTodo(id); if (note) note.remove(); const input = panel && $('#chat-input', panel); if (input) input.focus(); break; }
      default: break;
    }
  }

  /* A page loads its parts one after the other, and a project or a topic opens without a new page: look again a little later. */
  let again = 0;
  function later() { clearTimeout(again); again = setTimeout(() => { refresh(); again = setTimeout(refresh, 700); }, 160); }
  function refresh() {
    if (!panel || !seen()) return; const at = P.here(); const key = JSON.stringify(at); if (key === K.key) return; K.key = key; K.title = at.title; paintBar(); paintMore(); if (K.body === 'start' && !$('.co-note', panel)) paintBody();
  }
  /* Called after every change of page (renderer.js, learning.js) and when the body says that a test or the sign-in begins or ends. */
  function sync() {
    if (!el) return; const S = H.state(); const signedIn = Boolean(S.user) && !document.body.classList.contains('is-auth'); const at = signedIn ? P.here() : { kind: '', title: '' }; const moved = at.kind !== K.kind; K.kind = at.kind; K.title = at.title;
    const there = M.shown({ on: pref().on !== false, signedIn, view: S.view, test: document.body.classList.contains('focus-quiz'), playing: at.playing });
    if (!signedIn) { K.chat = null; K.draft = ''; K.busy = false; K.news = false; el.classList.remove('news'); }
    if (!there) { if (panel) close({ instant: true, focus: false }); if (!el.hidden) { el.hidden = true; put(K.at); } return; }
    const came = el.hidden; el.hidden = false; if (came || moved) { if (!K.drag) put(home()); if (came) { ST.set(art, calm(), look); if (!MO.reduced()) ball.animate([{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' }); } }
    if (panel && pageOf(at) !== K.from) close({ focus: false }); // it belonged to the last page
    if (panel) { if (K.chat && !row(K.chat)) { K.chat = null; show('start'); } else if (K.body === 'start') paintBody(); paintBar(); paintHead(); later(); }
  }

  function init(helpers) {
    H = helpers; if (!M || !MC || !ST || !H.chat) return; P.init(H.page);
    el = document.createElement('div'); el.className = 'co'; el.hidden = true;
    el.innerHTML = '<button class="co-ball" type="button" aria-label="Ask Rondo" aria-haspopup="dialog" aria-expanded="false" aria-controls="co-panel" aria-keyshortcuts="Control+J" title="Ask Rondo (Ctrl+J). Drag it anywhere."><span class="co-art" aria-hidden="true"></span></button>';
    document.body.append(el); ball = el.firstElementChild; art = $('.co-art', el); ST.set(art, BALL, look);
    ball.addEventListener('pointerdown', onDown); ball.addEventListener('pointermove', onMove); ball.addEventListener('pointerup', onUp); ball.addEventListener('pointercancel', onUp); ball.addEventListener('keydown', onBallKey); ball.addEventListener('dragstart', event => event.preventDefault());
    ball.addEventListener('click', event => { if (event.detail && event.timeStamp - K.dropped < 250) return; toggle(); });
    ball.addEventListener('pointerenter', () => { if (!K.drag && !K.busy && !isOpen()) pose(UP, 220); }); ball.addEventListener('pointerleave', () => { if (!K.drag && !K.busy) rest(); });
    // A press anywhere on the page closes the chat, so it is never in the way. What was typed is kept.
    document.addEventListener('pointerdown', event => { if (panel && !panel.contains(event.target) && !el.contains(event.target) && !event.target.closest('.toasts')) close({ focus: false }); }, true);
    document.addEventListener('click', event => { if (panel) later(); const button = event.target.closest('[data-co]'); if (button && !button.disabled) onAct(button, event.detail > 0).catch(error => H.toast(error.message || 'That did not work.', { error: true })); });
    document.addEventListener('submit', event => {
      if (!event.target.matches('[data-form="companion"]')) return; event.preventDefault(); event.stopImmediatePropagation(); const input = $('#chat-input', event.target); const text = input.value; if (!text.trim()) return;
      say(text).then(sent => { if (sent && input.value === text) { input.value = ''; input.style.height = ''; K.draft = ''; } }).catch(() => {}); // the reason is already on the screen, and the text stays
    }, true);
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'j' && seen()) { event.preventDefault(); if (!panel) K.picked = P.picked(); toggle(); return; }
    });
    // Escape belongs to the panel while one is in it. On the window, before anything else: a study page closes with it too, and must not hear it.
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !panel || !panel.contains(event.target)) return; event.preventDefault(); event.stopPropagation(); if ($('[data-chat-pop]:not([hidden]),[data-chat-suggest]:not([hidden])', panel)) { H.chat.closePop(); return; }
      if (K.body === 'list') { back(); $('#chat-input', panel).focus(); } else close();
    }, true);
    window.addEventListener('resize', () => { if (seen() && !K.drag) put(home()); });
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (window.chatData) window.chatData.onEvent(onEvent); sync();
  }
  window.PerflwCompanion = { init, sync, open, close, toggle, isOpen, on: () => Boolean(el) && pref().on !== false, chatId: () => (panel && K.body === 'talk' ? K.chat : null), bar, page, state: () => ({ shown: seen(), open: isOpen(), at: { ...K.at }, chat: K.chat, busy: K.busy, news: K.news, body: K.body, big: K.big }) };
})();
