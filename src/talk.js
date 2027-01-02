/* Practicing a talk in the hands-on lab (ADR-039): write the points, speak to Rondo and Strata, and see how long it took, where it went
   silent and what to work on next. learning.js shows html(), then calls mount(); click() and key() get its events.

   The states: plan (points and time), count (three seconds to get ready), on (the microphone is open), told (the recording, its picture and
   the advice). talk-model.js measures, talk-recorder.js has the microphone, talk-class.js is the class that listens. A recording stays in
   memory until the next one has begun, or until the student leaves; only its numbers are kept. */
(function () {
  'use strict';
  const T = window.PerflwTalkModel; const REC = window.PerflwTalkRecorder; const MO = window.PerflwMotion; const SND = window.PerflwSound; const SC = window.PerflwScenes; const CL = window.PerflwTalkClass;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); const { clock } = T;
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = { x: svg('<path d="m5 5 10 10M15 5 5 15"/>'), all: svg('<rect x="3.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="3.5" width="5" height="5" rx="1.4"/><rect x="3.5" y="11.5" width="5" height="5" rx="1.4"/><rect x="11.5" y="11.5" width="5" height="5" rx="1.4"/>'), bin: svg('<path d="M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6"/>'), pen: svg('<path d="m4.5 15.5.7-3L13 4.7l2.3 2.3-7.8 7.8z"/>'), mic: svg('<rect x="7.5" y="3" width="5" height="9" rx="2.5"/><path d="M4.8 9.6a5.2 5.2 0 0 0 10.4 0M10 14.8V17"/>'), stop: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="2"/></svg>', play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.6 4.2v11.6c0 .6.7 1 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8c-.5-.3-1.2 0-1.2.7z"/></svg>', pause: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="3.6" height="12" rx="1"/><rect x="11.4" y="4" width="3.6" height="12" rx="1"/></svg>' };
  let H = null; let after = null; let S = null; let timer = 0;
  const root = () => document.querySelector('[data-talk]'); const $ = s => { const r = root(); return r && r.querySelector(s); }; const points = () => T.pointsOf(S.talk.text); const goal = () => S.talk.minutes * 60;
  const say = text => { const live = document.querySelector('#sr-live'); if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };

  // ───────── what is kept
  function save() {
    clearTimeout(timer); timer = 0; if (!S) return; const mine = S; const text = JSON.stringify(S.talk); if (text === S.kept) return; S.kept = text; if (!S.list.includes(S.talk)) S.list.unshift(S.talk);
    window.learningData.handsTalk({ item: S.talk }).catch(error => { mine.kept = ''; H.toast(error.message || 'Your talk could not be saved.', { error: true }); });
  }
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 700); };
  /* A talk from the list, or a new one from a beginning. A new one is only kept once something was written or said. */
  function begin({ talk = null, from = {}, list }) { const t = talk || T.cleanTalk({ id: `talk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, text: '', takes: [], ...from }); S = { talk: t, list, kept: JSON.stringify(t), state: 'plan', edit: !t.takes.length, hide: false, left: 0, mic: null, turn: 0, beat: 0, since: 0, levels: [], result: null, play: null, said: [], trouble: '', asking: false }; }

  // ───────── the page
  const lastTake = () => S.talk.takes[S.talk.takes.length - 1];
  function leftHtml() {
    const list = points(); const told = S.state === 'told'; const busy = S.state === 'on' || S.state === 'count'; const title = S.edit ? `<input class="lab-name" data-talk-name maxlength="${T.MOST.title}" value="${esc(S.talk.title)}" aria-label="What your talk is about" spellcheck="false">` : `<h1 tabindex="-1" data-talk-title>${esc(S.talk.title)}</h1>`;
    const write = `<label class="hd-write"><span>One point on each line. Only key words, not whole sentences.</span><textarea data-talk-text maxlength="${T.MOST.text}" placeholder="What it is about&#10;Your main point&#10;An example&#10;What to remember">${esc(S.talk.text)}</textarea></label>`;
    const item = (p, i) => (told ? `<li><button type="button" data-talk-do="said" data-v="${i}" role="checkbox" aria-checked="${Boolean(S.said[i])}"><i>${S.said[i] ? svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>') : ''}</i><span>${esc(p)}</span></button></li>` : `<li><i>${i + 1}</i><span>${esc(p)}</span></li>`);
    const shown = S.hide && !told ? '<p class="tk-hidden">Your points are hidden. You can do it.</p>' : list.length ? `<ol class="tk-points${told ? ' told' : ''}">${list.map(item).join('')}</ol>` : '<p class="tk-hidden">No points written. Just talk.</p>';
    return `<section class="lab-task" aria-label="Your talk"><p class="lr-kicker">Speaking<span>${S.talk.minutes} ${S.talk.minutes === 1 ? 'minute' : 'minutes'}</span></p>${title}${told && list.length ? '<p>Listen, and tick what you said.</p>' : ''}</section>
      <div class="hd-own">${S.edit ? `${write}<div class="lab-tools tk-time" role="group" aria-label="How long">${T.MINUTES.map(n => `<button type="button" data-talk-do="time" data-v="${n}" aria-pressed="${S.talk.minutes === n}">${n} min</button>`).join('')}</div>` : `${shown}${busy ? '' : `<div class="tk-tools"><button class="btn btn-quiet" type="button" data-talk-do="edit">${ICON.pen}Change</button>${told || !list.length ? '' : `<button class="btn btn-quiet" type="button" data-talk-do="hide" aria-pressed="${S.hide}">${S.hide ? 'Show points' : 'Hide points'}</button>`}</div>`}`}</div>`;
  }
  function takesHtml() { const list = S.talk.takes.slice(-6); if (list.length < 2) return ''; const from = S.talk.takes.length - list.length; return `<section class="tk-takes" aria-label="Your takes"><h2>Your takes</h2><ol>${list.map((t, i) => `<li${i === list.length - 1 ? ' class="now"' : ''}><b>${from + i + 1}</b><span>${clock(t.seconds)}</span><span>${t.longest >= T.LONG ? `${t.longest.toFixed(0)} s silent` : 'no long pause'}</span>${t.of ? `<span>${t.said} of ${t.of} points</span>` : ''}</li>`).join('')}</ol></section>`; }
  function toldHtml() {
    const { m } = S.result; const bars = T.barsOf(S.result.levels); const long = T.longOnes(m); const n = bars.length; const x = s => (s / m.seconds) * 600; const a = T.advice(m, S.talk);
    const wave = `<div class="tk-wave" data-talk-wave tabindex="0" role="slider" aria-label="Place in the recording" aria-valuemin="0" aria-valuemax="${Math.round(m.seconds)}" aria-valuenow="0" aria-valuetext="0:00"><svg viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">${long.map(p => `<rect class="gap" x="${x(p.from)}" y="0" width="${x(p.to - p.from)}" height="120" rx="3"/>`).join('')}${bars.map((v, i) => `<path d="M${(i + 0.5) * 600 / n} ${60 - 3 - v * 52}V${60 + 3 + v * 52}"/>`).join('')}</svg>${long.map((p, i) => `<small data-left="${(p.from + p.to) / 2 / m.seconds}" data-i="${i}">${(p.to - p.from).toFixed(0)} s</small>`).join('')}<i data-talk-head></i></div>`;
    const fact = (b, text) => `<div><b>${b}</b><span>${text}</span></div>`; const good = m.seconds >= goal() * 0.5 && m.seconds <= goal() * 1.2;
    return `<div class="tk-told"><div class="lab-coach"><div class="lab-coach-who">${SC.actor('tell', a.good ? 'clap' : 'show', { on: 'data-talk-do' })}</div><div><div class="lab-say ${a.good ? 'ok' : 'hint'}" data-talk-advice><p><b>${a.head}</b>${a.text}</p></div></div></div>
      ${wave}<div class="tk-listen"><button class="icon-btn tk-play" type="button" data-talk-do="play" aria-label="Listen">${ICON.play}</button><span data-talk-at>0:00</span><span>${clock(m.seconds)}</span></div>
      <div class="tk-facts">${fact(clock(m.seconds), `of ${clock(goal())}${good ? ', fits' : ''}`)}${m.heard ? fact(long.length, `${long.length === 1 ? 'long pause' : 'long pauses'}, 2 s or more`) + fact(`${Math.round((m.spoken / m.seconds) * 100)}%`, 'of the time you spoke') : ''}</div>${takesHtml()}</div>`;
  }
  function stageHtml() {
    if (S.state === 'told') return toldHtml();
    if (S.state === 'on') return `<div class="tk-live"><div class="tk-words"><div class="tk-clock" role="timer" aria-label="Time"><b data-talk-clock>0:00</b><span>of ${clock(goal())}</span></div><div class="tk-bar"><i data-talk-bar></i></div><div class="tk-level" aria-hidden="true">${'<i></i>'.repeat(24)}</div><p class="tk-note" data-talk-note>Recording. Speak to the class.</p></div>${CL.html()}</div>`;
    if (S.state === 'count') return `<div class="tk-live"><div class="tk-words"><div class="tk-clock"><b class="tk-count" data-talk-count>${S.left}</b></div><p class="tk-note">Stand up, breathe in, look at somebody.</p></div>${CL.html()}</div>`;
    const t = lastTake(); return `<div class="tk-live"><div class="tk-words">${S.trouble ? `<p class="hd-warn tk-trouble" role="alert">${esc(S.trouble)}</p>` : `<p class="tk-say">${S.talk.takes.length ? 'Ready for another try?' : 'Your class is here.'}</p><p class="tk-note">${t ? `Last time: ${clock(t.seconds)} of ${clock(goal())}.` : 'Write your points, then record yourself. The sound stays on this computer and is gone when you leave.'}</p>`}${S.result ? '<button class="link-btn" type="button" data-talk-do="back">Back to your last recording</button>' : ''}${takesHtml()}</div>${CL.html()}</div>`;
  }
  function footHtml() {
    const main = { plan: ['record', `${ICON.mic}${S.asking ? 'Opening…' : S.talk.takes.length ? 'Record again' : 'Record'}`], count: ['cancel', `${ICON.x}Cancel`], on: ['stop', `${ICON.stop}Stop`], told: ['record', `${ICON.mic}Record again`] }[S.state]; const idle = S.state === 'plan' || S.state === 'told';
    return `<div class="lr-do">${idle ? `<button class="btn btn-quiet" type="button" data-talk-do="remove">${ICON.bin}Delete</button>` : ''}</div><p class="lr-tip">${{ plan: 'The microphone is only open while you record.', count: '', on: 'Space or Stop ends the recording.', told: 'Click in the picture to listen from there.' }[S.state]}</p><div class="lr-do"><button class="btn" type="button" data-talk-do="${main[0]}" data-talk-main${S.asking ? ' disabled' : ''}>${main[1]}</button></div>`;
  }
  const html = () => (S ? `<div class="ln-root lr ll lab hands talk" data-talk data-tone="7"><header class="lr-top focus-bar"><button class="icon-btn lr-x" type="button" data-talk-do="leave" aria-label="Close" title="Close. Your points are kept (Esc)">${ICON.x}</button><button class="icon-btn lab-all" type="button" data-talk-do="hub" aria-label="All tasks" title="All tasks">${ICON.all}</button><span class="lr-count"></span></header>
      <div class="hd-body"><div class="hd-left" data-talk-left>${leftHtml()}</div><section class="hd-scene" aria-label="Your talk" data-talk-stage>${stageHtml()}</section></div><footer class="lr-foot ll-foot"><div class="lr-foot-in" data-talk-foot>${footHtml()}</div></footer></div>` : '');
  function dress() { for (const s of root().querySelectorAll('.tk-wave small')) s.style.setProperty('left', `${Number(s.dataset.left) * 100}%`); }
  function paint({ focus = '[data-talk-main]' } = {}) { const box = root(); if (!box) return; $('[data-talk-left]').innerHTML = leftHtml(); $('[data-talk-stage]').innerHTML = stageHtml(); $('[data-talk-foot]').innerHTML = footHtml(); dress(); const b = focus && $(focus); if (b && !b.disabled) b.focus({ preventScroll: true }); if (!MO.reduced()) $('[data-talk-stage]').firstElementChild.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); }
  const wire = box => {
    if (box.talkReady) return; box.talkReady = true; box.addEventListener('input', e => { if (!S) return; if (e.target.matches('[data-talk-text]')) S.talk.text = e.target.value; else if (e.target.matches('[data-talk-name]')) S.talk.title = e.target.value.trim().slice(0, T.MOST.title) || 'My talk'; else return; e.stopPropagation(); saveSoon(); });
    box.addEventListener('pointerdown', e => { const w = e.target.closest('[data-talk-wave]'); if (!w || e.button) return; const go = x => { const r = w.getBoundingClientRect(); seek(Math.max(0, Math.min(1, (x - r.left) / r.width)) * S.result.m.seconds); }; go(e.clientX); w.setPointerCapture(e.pointerId); w.onpointermove = m => { if (m.buttons & 1) go(m.clientX); }; w.onpointerup = () => { w.onpointermove = null; }; });
  };
  function mount() { const box = root(); if (!S || !box) return; wire(box); dress(); const b = S.edit && !S.talk.text ? $('[data-talk-text]') : $('[data-talk-main]'); if (b) b.focus({ preventScroll: true }); }

  // ───────── recording. `turn` counts on with every start and every end, so an answer that comes too late finds that it is no longer wanted.
  function halt() { if (!S) return; S.turn += 1; clearInterval(S.beat); S.beat = 0; if (S.mic) S.mic.cancel(); S.mic = null; S.asking = false; if (S.play) S.play.pause(); }
  /* The recording is gone: a new one has begun, or the student leaves. */
  function forget() { if (!S) return; if (S.play) S.play.close(); S.play = null; S.result = null; }
  /* Back to the recording that is still there. The points may have changed: what was ticked stays ticked. */
  function back() { const ticked = new Set(S.ticked); S.said = points().map(p => ticked.has(p)); S.state = 'told'; S.edit = false; S.trouble = ''; paint({ focus: '[data-talk-do="play"]' }); shown(); }
  async function record() {
    if (S.asking) return; halt(); save(); const mine = S; const { turn } = S; Object.assign(S, { trouble: '', asking: true, edit: false }); if (S.state === 'told') S.state = 'plan'; paint({ focus: '' });
    const end = () => { if (S !== mine || S.turn !== turn) return; if (S.state === 'on') stop(); else { halt(); S.state = 'plan'; S.trouble = 'The microphone is gone. Connect it and try again.'; paint(); } };
    let mic; try { mic = await REC.open({ level: db => { if (S === mine && S.state === 'on') S.levels.push(db); }, lost: end }); } catch (error) { if (S !== mine || S.turn !== turn) return; S.asking = false; S.trouble = error.message; paint(); say(error.message); return; }
    // The answer can take a while: the microphone is closed again when the student has gone on.
    if (S !== mine || S.turn !== turn) { mic.cancel(); return; } Object.assign(S, { mic, asking: false, state: 'count', left: 3 }); paint(); say('3'); S.beat = setInterval(() => { S.left -= 1; if (S.left > 0) { $('[data-talk-count]').textContent = S.left; say(String(S.left)); return; } go(); }, 800);
  }
  /* The recording itself begins after the countdown, so it holds nothing else. */
  function go() {
    clearInterval(S.beat); try { S.mic.begin(); } catch (error) { halt(); S.state = 'plan'; S.trouble = error.message; paint(); return; } forget(); Object.assign(S, { state: 'on', levels: [], since: performance.now() }); paint(); S.beat = setInterval(tick, 100);
  }
  function tick() {
    const s = (performance.now() - S.since) / 1000; $('[data-talk-clock]').textContent = clock(Math.floor(s)); const bar = $('[data-talk-bar]'); bar.style.setProperty('--share', Math.min(1, s / goal())); bar.classList.toggle('over', s > goal() * 1.2); const db = Math.max(-90, ...S.levels.slice(-3)); const on = Math.round(Math.max(0, Math.min(1, (db + 62) / 50)) * 24); [...$('.tk-level').children].forEach((x, i) => x.classList.toggle('on', i < on));
    const mood = T.moodOf(S.levels, S.talk); CL.take(root(), mood); const note = s > 4 && S.levels.length && Math.max(...S.levels) < -56 ? 'I hear nothing. Is the right microphone connected?' : s > goal() * 1.2 ? 'Your time is over. Come to your last sentence.' : s > goal() * 0.85 ? 'Almost there. Come to your last point.' : mood === 'lean' ? 'They lean in to hear you. A little louder.' : mood === 'wait' ? 'They wait for you. Take the next point.' : 'Recording. Speak to the class.'; const box = $('[data-talk-note]'); if (box.textContent !== note) box.textContent = note; if (s >= T.MOST.seconds) stop();
  }
  async function stop() {
    if (!S || S.state !== 'on' || !S.mic) return; const mine = S; const { mic } = S; S.mic = null; clearInterval(S.beat); S.turn += 1; const { turn } = S; const { blob, levels } = await mic.stop(); if (S !== mine || S.turn !== turn) return;
    const m = T.measure(levels); S.result = { m, levels }; S.said = points().map(() => false); S.ticked = []; S.state = 'told'; if (m.heard) { const r = v => Math.round(v * 10) / 10; S.talk.takes = [...S.talk.takes, { at: new Date().toISOString(), seconds: r(m.seconds), spoken: r(m.spoken), longest: r(m.longest), pauses: m.pauses.length, said: 0, of: points().length }].slice(-T.MOST.takes); save(); }
    S.play = REC.player(blob, { end: () => { if (S === mine) shown(); } }); paint({ focus: '[data-talk-do="play"]' }); const a = T.advice(m, S.talk); if (SND) SND.play(m.heard ? 'applause' : 'flow'); say(`${clock(m.seconds)}. ${a.head}. ${a.text}`);
  }
  // ───────── listening
  function shown() { if (!S || S.state !== 'told' || !S.play || !root()) return; const s = Math.min(S.play.at(), S.result.m.seconds); const w = $('[data-talk-wave]'); w.style.setProperty('--at', s / S.result.m.seconds); w.setAttribute('aria-valuenow', Math.round(s)); w.setAttribute('aria-valuetext', clock(s)); $('[data-talk-at]').textContent = clock(Math.floor(s)); const on = S.play.on(); const b = $('[data-talk-do="play"]'); if (b.dataset.on !== String(on)) { b.dataset.on = on; b.innerHTML = on ? ICON.pause : ICON.play; b.setAttribute('aria-label', on ? 'Pause' : 'Listen'); } if (on) requestAnimationFrame(shown); }
  const seek = s => { const mine = S.play; mine.seek(Math.max(0, Math.min(S.result.m.seconds - 0.05, s))).then(() => { if (S && S.play === mine) shown(); }); };
  function toggle() { const mine = S.play; if (!mine) return; if (mine.on()) { mine.pause(); shown(); return; } mine.play().then(() => { if (S && S.play === mine) shown(); }, () => H.toast('The recording could not be played.', { error: true })); }
  function tickPoint(i) { S.said[i] = !S.said[i]; S.ticked = points().filter((p, k) => S.said[k]); const t = lastTake(); if (S.result.m.heard && t) { t.said = S.said.filter(Boolean).length; saveSoon(); } $('[data-talk-left]').innerHTML = leftHtml(); const b = $(`[data-talk-do="said"][data-v="${i}"]`); if (b) b.focus({ preventScroll: true }); const row = $('.tk-takes .now span:last-child'); if (row && t && t.of) row.textContent = `${t.said} of ${t.of} points`; }

  // ───────── clicks and keys
  function away(to) { halt(); forget(); save(); S = null; after[to](); }
  function remove() {
    const { talk, list } = S; halt(); forget(); clearTimeout(timer); const at = list.indexOf(talk); S = null; if (at < 0) { after.hub(); return; } list.splice(at, 1); after.hub(); const gone = window.learningData.handsTalkRemove({ id: talk.id }).catch(error => { list.splice(at, 0, talk); after.again(); H.toast(error.message || 'It could not be deleted.', { error: true }); });
    H.toast(`“${talk.title}” is deleted.`, { action: { label: 'Undo', run: () => gone.then(() => window.learningData.handsTalk({ item: talk })).then(() => { if (!list.includes(talk)) list.splice(at, 0, talk); after.again(); }).catch(error => H.toast(error.message, { error: true })) } });
  }
  function click(event) {
    if (!S) return false; const b = event.target.closest('[data-talk-do]'); if (!b) return Boolean(event.target.closest('[data-talk]')); const v = Number(b.dataset.v);
    switch (b.dataset.talkDo) {
      case 'record': record(); break; case 'stop': stop(); break; case 'cancel': halt(); if (S.result) back(); else { S.state = 'plan'; paint(); } break; case 'back': back(); break; case 'play': toggle(); break; case 'said': tickPoint(v); break; case 'leave': away('leave'); break; case 'hub': away('hub'); break; case 'remove': remove(); break; case 'poke': SC.poke(b); break;
      case 'edit': halt(); S.state = 'plan'; S.edit = true; paint({ focus: '[data-talk-text]' }); break; case 'hide': S.hide = !S.hide; paint({ focus: '[data-talk-do="hide"]' }); break;
      case 'time': S.talk.minutes = v; saveSoon(); paint({ focus: `[data-talk-do="time"][data-v="${v}"]` }); break; default: break;
    }
    return true;
  }
  function key(event) {
    if (!S || !root()) return false; const take = () => { event.preventDefault(); event.stopPropagation(); return true; }; const el = event.target; const writing = el.matches && el.matches('textarea, input');
    if (event.key === 'Escape') { if (S.state === 'on') stop(); else if (S.state === 'count') { halt(); S.state = 'plan'; paint(); } else if (writing) $('[data-talk-main]').focus(); else away('leave'); return take(); }
    if (event.key === ' ' && S.state === 'on') { if (!event.repeat) stop(); return take(); } if (el.matches && el.matches('[data-talk-wave]') && S.play) { const by = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2 }[event.key]; if (by) { seek(S.play.at() + by); return take(); } if (event.key === ' ' || event.key === 'Enter') { toggle(); return take(); } } return false;
  }
  const drop = () => { if (S) { halt(); save(); } S = null; }; window.addEventListener('pagehide', drop);
  window.PerflwTalk = { init: (helpers, hooks) => { H = helpers; after = hooks; }, begin, html, mount, click, key, active: () => Boolean(S), playing: () => Boolean(S), subjectId: () => null, forget: drop, settle: drop, reset: () => { clearTimeout(timer); halt(); S = null; }, at: () => (S ? { state: S.state, trouble: S.trouble, title: S.talk.title, takes: S.talk.takes.length, heard: S.result ? S.result.m : null, playing: Boolean(S.play && S.play.on()), place: S.play ? S.play.at() : 0 } : null) };
})();
