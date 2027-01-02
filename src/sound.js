'use strict';
/* Plays the sounds of sound-model.js (window.PerflwSound, ADR-016). No files, no network: every sound is made once with Web Audio,
   after the app has opened, and kept as a short recording in memory.
   One listener gives every button of the app its quiet click; pages with a sound of their own call play().

   The page itself never opens the sound card. An AudioContext does that inside the click that needs it, and on a busy Windows computer
   the whole window then stood still for half a second and more. An OfflineAudioContext only calculates, on its own thread, and a media
   element is played by the browser's media thread, so a click costs the page nothing. */
(function () {
  const M = window.PerflwSoundModel; const RATE = 44100;
  const LEAD = 0.006; const TAIL = 0.75;  // s: what the limiter holds back, and the room after the last note
  const FEW = 4; const SAME = 3;          // sounds made in one go, players of one sound for clicks in quick succession
  let level = M ? M.levelOf('normal') : 0; let played = 0; let started = 0; let last = ''; let making = null; const players = new Map(); // take → its players

  // ───────── the instruments
  function room(c) {
    const gain = c.createGain(); gain.gain.value = 0.9; const guard = c.createDynamicsCompressor(); guard.threshold.value = -10; guard.ratio.value = 6; gain.connect(guard); guard.connect(c.destination);
    const size = Math.round(c.sampleRate * 0.9); const wave = c.createBuffer(2, size, c.sampleRate); // a small room
    for (let ch = 0; ch < 2; ch += 1) { const d = wave.getChannelData(ch); for (let i = 0; i < size; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3.2; }
    const far = c.createConvolver(); far.buffer = wave; const wet = c.createGain(); wet.gain.value = 0.16; far.connect(wet); wet.connect(gain);
    const noise = c.createBuffer(1, Math.round(c.sampleRate * 1.6), c.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i += 1) n[i] = Math.random() * 2 - 1;
    return { c, gain, far, noise };
  }
  /* One tone that is struck and dies away. Starts and ends at zero, so there is no crack. */
  function tone(chain, start, n, f, to, gain, dur, target) {
    const { c } = chain; const o = c.createOscillator(); const g = c.createGain(); o.frequency.setValueAtTime(f, start); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, start + dur * 0.8);
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start + (n.voice === 'soft' ? 0.012 : 0.004)); g.gain.exponentialRampToValueAtTime(0.0004, start + dur); g.gain.linearRampToValueAtTime(0, start + dur + 0.02);
    o.connect(g); g.connect(target); o.start(start); o.stop(start + dur + 0.03);
  }
  function strike(chain, n, base) {
    const { c } = chain; const start = base + n.at; const { gain } = n;
    if (n.voice === 'air') {
      const s = c.createBufferSource(); s.buffer = chain.noise; const band = c.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.9; band.frequency.setValueAtTime(n.f, start); band.frequency.exponentialRampToValueAtTime(n.to, start + n.dur);
      const g = c.createGain(); g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start + n.dur * 0.35); g.gain.linearRampToValueAtTime(0, start + n.dur); s.connect(band); band.connect(g); g.connect(chain.gain); s.start(start); s.stop(start + n.dur + 0.02); return;
    }
    const sum = c.createGain(); sum.connect(chain.gain); const plain = n.voice === 'tick' || n.voice === 'thud'; if (!plain) sum.connect(chain.far);
    tone(chain, start, n, n.f, n.to, gain, n.dur, sum); if (plain) return;
    // The overtones of a struck bar are gone long before its tone. Under a cloth there are hardly any.
    const bright = n.voice === 'mallet' ? 1 : 0.35; tone(chain, start, n, n.f * 2, n.to * 2, gain * 0.16 * bright, n.dur * 0.6, sum); tone(chain, start, n, n.f * 3.93, n.to * 3.93, gain * 0.2 * bright, Math.min(0.09, n.dur * 0.4), sum);
  }

  // ───────── the recordings
  /* 16-bit WAV of one part of a rendered buffer, without the silence at its end. */
  function wav(buffer, from, to) {
    const ch = [buffer.getChannelData(0), buffer.getChannelData(1)]; let end = Math.min(to, buffer.length); while (end > from + 1 && Math.abs(ch[0][end - 1]) < 0.0004 && Math.abs(ch[1][end - 1]) < 0.0004) end -= 1;
    const n = end - from; const out = new DataView(new ArrayBuffer(44 + n * 4)); const word = (at, text) => { for (let i = 0; i < 4; i += 1) out.setUint8(at + i, text.charCodeAt(i)); };
    word(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); word(8, 'WAVE'); word(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, RATE, true); out.setUint32(28, RATE * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); word(36, 'data'); out.setUint32(40, n * 4, true);
    const pcm = new Int16Array(out.buffer, 44); const fade = Math.min(n, 400);
    for (let i = 0; i < n; i += 1) { const soft = Math.min(1, (n - i) / fade) * 32767; pcm[i * 2] = Math.max(-1, Math.min(1, ch[0][from + i])) * soft; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, ch[1][from + i])) * soft; }
    return new Blob([out.buffer], { type: 'audio/wav' });
  }
  const idle = () => new Promise(resolve => { requestIdleCallback(() => resolve(), { timeout: 2000 }); });
  function player(url) {
    const a = new Audio(); a.preload = 'auto'; a.src = url; a.addEventListener('ended', () => { a.currentTime = 0; }); return a; // back at the start, ready for the next click
  }
  async function make() {
    for (let i = 0; i < M.TAKES.length; i += FEW) {
      await idle(); const takes = M.TAKES.slice(i, i + FEW).map(t => ({ ...t, notes: M.notes(t.name, t.options) })); let end = 0;
      for (const t of takes) { t.at = end; end += M.lengthOf(t.notes) + TAIL; }
      const c = new OfflineAudioContext(2, Math.ceil((end + LEAD) * RATE), RATE); const chain = room(c); for (const t of takes) for (const n of t.notes) strike(chain, n, t.at);
      const buffer = await c.startRendering();
      for (const t of takes) { await idle(); const from = Math.round((t.at + LEAD) * RATE); const blob = wav(buffer, from, from + Math.round((M.lengthOf(t.notes) + TAIL - LEAD) * RATE)); const url = URL.createObjectURL(blob); players.set(t.key, { blob, url, list: [player(url)] }); }
    }
  }
  /* Makes the sounds, once and only when they are wanted. Resolves when all of them can be played. */
  function ready() { if (!making) making = make().catch(() => { players.clear(); }); return making; } // without them the app is silent, and works

  function play(name, options = {}) {
    if (!M || !M.NAMES.includes(name) || document.hidden) return; played += 1; last = name; if (!level) return;
    const take = players.get(M.takeOf(name, options)); if (!take) { ready(); return; } // not made yet: no sound rather than a late one
    let a = take.list.find(p => p.paused || p.ended); if (!a) { if (take.list.length < SAME) { a = player(take.url); take.list.push(a); } else { a = take.list.shift(); take.list.push(a); a.currentTime = 0; } }
    a.volume = level; a.play().then(() => { started += 1; }, () => {}); // a computer without a sound card stays silent
  }

  // ───────── every button: a quiet click, once
  const PRESS = 'button, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], summary, a[href], label.btn';
  const OWN = '[data-lr="pick"], [data-lr="next"], [data-ll="next"], [data-ll="back"], [data-ll="to"], [data-ll="game"], [data-ll="why"], [data-hd-do="more"], [data-hd-do="less"], [data-hd-do="put"], [data-hd-do="dot"], [data-hd-do="cut"]'; // an answer and a turned page have their own (learning-round.js, learning-lesson.js)
  const PAGE = '.nav-item, [data-go], [data-ln="back"], [data-ln-subject], .toggle-pill';
  /* What a click sounds like: '' when the place has a sound of its own or nothing happens there. */
  function soundOf(target) {
    const el = target.closest && target.closest(PRESS); if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return '';
    return el.matches(OWN) ? '' : el.matches(PAGE) ? 'page' : 'tap';
  }
  window.addEventListener('click', event => { if (!event.isTrusted && !event.detail) return; const name = soundOf(event.target); if (name) play(name); }, { capture: true });
  window.addEventListener('change', event => { const t = event.target; if (event.isTrusted && t.matches && t.matches('input[type="checkbox"]')) play(t.checked ? 'on' : 'off'); }, { capture: true });

  window.PerflwSound = {
    play, ready, setLevel: value => { level = M ? M.levelOf(value) : 0; if (level) setTimeout(ready, 1200); }, // not while the app is still opening
    state: () => ({ level, played, started, last, takes: [...players.keys()] }), recording: key => (players.get(key) || {}).blob || null,
  };
})();
