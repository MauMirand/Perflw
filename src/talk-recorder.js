/* The microphone for practicing a talk (ADR-039). open() asks for it, begin() records and says how loud it is, stop() gives the recording and lets go
   of the microphone, and so does cancel() at any time. Nothing is written to the disk and nothing is sent anywhere.

   The loudness comes from the samples of the track itself (MediaStreamTrackProcessor): an AudioContext would open the sound card and can hold the whole window
   for a moment (sound.js). */
(function () {
  'use strict';
  const STEP = window.PerflwTalkModel.STEP; const WHY = {
    NotAllowedError: 'Windows does not let Perflw use the microphone. Open Settings, Privacy & security, Microphone, and allow it for desktop apps.', NotFoundError: 'No microphone was found. Connect one and try again.', NotReadableError: 'Another app is using the microphone. Close it and try again.',
  };
  async function open({ level = () => {}, lost = () => {} } = {}) {
    let stream; try { if (!navigator.mediaDevices || !window.MediaStreamTrackProcessor) throw new Error('missing'); stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (error) { throw new Error(WHY[error.name] || 'The microphone could not be used on this computer.'); }
    const [track] = stream.getAudioTracks(); const copy = track.clone(); const levels = []; const parts = []; let over = false; let sum = 0; let count = 0;
    let recorder = null; const free = () => { over = true; for (const t of [track, copy]) t.stop(); }; track.addEventListener('ended', () => { if (!over) lost(); });
    const begin = () => { try {
      recorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 48000 }); recorder.addEventListener('dataavailable', e => { if (e.data.size) parts.push(e.data); }); recorder.start(1000);
      const reader = new window.MediaStreamTrackProcessor({ track: copy }).readable.getReader();
      (async () => {
        let box = new Float32Array(0);
        while (!over) { const { value, done } = await reader.read(); if (done) break; const n = value.numberOfFrames; const per = Math.round(value.sampleRate * STEP); if (box.length !== n) box = new Float32Array(n); value.copyTo(box, { planeIndex: 0, format: 'f32-planar' }); value.close(); for (const v of box) { sum += v * v; count += 1; if (count === per) { const db = Math.max(-90, 10 * Math.log10(sum / per + 1e-12)); levels.push(Math.round(db * 10) / 10); level(db); sum = 0; count = 0; } } }
      })().catch(() => { if (!over) lost(); });
    } catch { free(); throw new Error('The recording could not start on this computer.'); } };
    return { begin, cancel: () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); free(); }, stop: () => new Promise(resolve => { const end = () => { free(); resolve({ blob: new Blob(parts, { type: 'audio/webm' }), levels }); }; if (recorder.state === 'inactive') end(); else { recorder.addEventListener('stop', end, { once: true }); recorder.stop(); } }) };
  }
  /* A recording to listen to. It does not know its own length until it was once sent to its end. */
  function player(blob, { end = () => {} } = {}) {
    const url = URL.createObjectURL(blob); const a = new Audio(url); let ready = false; const known = new Promise(resolve => { const done = () => { if (ready) return; ready = true; a.currentTime = 0; resolve(); }; a.addEventListener('loadedmetadata', () => { if (Number.isFinite(a.duration)) done(); else { a.addEventListener('seeked', done, { once: true }); a.currentTime = 1e7; } }, { once: true }); a.addEventListener('error', () => { ready = true; resolve(); }, { once: true }); }); a.addEventListener('ended', () => { if (ready) end(); });
    return { play: () => known.then(() => a.play()), pause: () => a.pause(), seek: s => known.then(() => { a.currentTime = s; }), at: () => (ready ? a.currentTime : 0), on: () => !a.paused, close: () => { a.pause(); a.removeAttribute('src'); URL.revokeObjectURL(url); } };
  }
  window.PerflwTalkRecorder = Object.freeze({ open, player });
})();
