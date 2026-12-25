'use strict';
/* Plays the sounds of sound-model.js (window.PerflwSound, ADR-016). Made with Web Audio when they are needed: no files, no network.
   One listener gives every button of the app its quiet click; pages with a sound of their own call play().
   The sound card is let go after half a minute without a sound, and nothing is opened before the first click. */
(function () {
  const M = window.PerflwSoundModel; const IDLE = 30000;
  let ctx = null; let out = null; let level = M ? M.levelOf('normal') : 0; let idle = 0; let played = 0; let last = '';

  function open(context = null) { // the same chain for the app and for a recording of it (offline context)
    const c = context || new AudioContext({ latencyHint: 'interactive' });
    const gain = c.createGain(); gain.gain.value = 0.9; const guard = c.createDynamicsCompressor(); guard.threshold.value = -10; guard.ratio.value = 6; gain.connect(guard); guard.connect(c.destination);
    const size = Math.round(c.sampleRate * 0.9); const wave = c.createBuffer(2, size, c.sampleRate); // a small room
    for (let ch = 0; ch < 2; ch += 1) { const d = wave.getChannelData(ch); for (let i = 0; i < size; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3.2; }
    const far = c.createConvolver(); far.buffer = wave; const wet = c.createGain(); wet.gain.value = 0.16; far.connect(wet); wet.connect(gain);
    const noise = c.createBuffer(1, Math.round(c.sampleRate * 0.5), c.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i += 1) n[i] = Math.random() * 2 - 1;
    return { c, gain, far, noise };
  }
  /* One tone that is struck and dies away. Starts and ends at zero, so there is no crack. */
  function tone(chain, start, n, f, to, gain, dur, target) {
    const { c } = chain; const o = c.createOscillator(); const g = c.createGain(); o.frequency.setValueAtTime(f, start); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, start + dur * 0.8);
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start + (n.voice === 'soft' ? 0.012 : 0.004)); g.gain.exponentialRampToValueAtTime(0.0004, start + dur); g.gain.linearRampToValueAtTime(0, start + dur + 0.02);
    o.connect(g); g.connect(target); o.start(start); o.stop(start + dur + 0.03);
  }
  function strike(chain, n, base, volume) {
    const { c } = chain; const start = base + n.at; const gain = n.gain * volume;
    if (n.voice === 'air') {
      const s = c.createBufferSource(); s.buffer = chain.noise; const band = c.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.9; band.frequency.setValueAtTime(n.f, start); band.frequency.exponentialRampToValueAtTime(n.to, start + n.dur);
      const g = c.createGain(); g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(gain, start + n.dur * 0.35); g.gain.linearRampToValueAtTime(0, start + n.dur); s.connect(band); band.connect(g); g.connect(chain.gain); s.start(start); s.stop(start + n.dur + 0.02); return;
    }
    const sum = c.createGain(); sum.connect(chain.gain); const plain = n.voice === 'tick' || n.voice === 'thud'; if (!plain) sum.connect(chain.far);
    tone(chain, start, n, n.f, n.to, gain, n.dur, sum); if (plain) return;
    // The overtones of a struck bar are gone long before its tone. Under a cloth there are hardly any.
    const bright = n.voice === 'mallet' ? 1 : 0.35; tone(chain, start, n, n.f * 2, n.to * 2, gain * 0.16 * bright, n.dur * 0.6, sum); tone(chain, start, n, n.f * 3.93, n.to * 3.93, gain * 0.2 * bright, Math.min(0.09, n.dur * 0.4), sum);
  }

  function wake() {
    if (!level) return false;
    if (!ctx) { try { out = open(); ctx = out.c; } catch { level = 0; return false; } } // a computer without a sound card stays silent
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    clearTimeout(idle); idle = setTimeout(() => { ctx.suspend().catch(() => {}); }, IDLE); return true;
  }
  function play(name, options = {}) {
    if (!M || !M.NAMES.includes(name) || document.hidden) return; played += 1; last = name; if (!wake()) return;
    const at = ctx.currentTime + 0.005; for (const n of M.notes(name, options)) strike(out, n, at, level);
  }

  // ───────── every button: a quiet click, once
  const PRESS = 'button, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], [role="option"], summary, a[href], label.btn';
  const OWN = '[data-lr="pick"], [data-lr="next"]'; // the answer and the next question have their own (learning-round.js)
  const PAGE = '.nav-item, [data-go], [data-ln="back"], [data-ln-subject], .toggle-pill';
  /* What a click sounds like: '' when the place has a sound of its own or nothing happens there. */
  function soundOf(target) {
    const el = target.closest && target.closest(PRESS); if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return '';
    return el.matches(OWN) ? '' : el.matches(PAGE) ? 'page' : 'tap';
  }
  window.addEventListener('pointerdown', () => { if (level) wake(); }, { passive: true, capture: true }); // awake before the click arrives
  window.addEventListener('click', event => { if (!event.isTrusted && !event.detail) return; const name = soundOf(event.target); if (name) play(name); }, { capture: true });
  window.addEventListener('change', event => { const t = event.target; if (event.isTrusted && t.matches && t.matches('input[type="checkbox"]')) play(t.checked ? 'on' : 'off'); }, { capture: true });

  window.PerflwSound = { play, setLevel: value => { level = M ? M.levelOf(value) : 0; if (!level && ctx) ctx.suspend().catch(() => {}); }, state: () => ({ level, played, last, open: ctx ? ctx.state : 'closed' }), open, strike };
})();
