/* Reading a lesson aloud (ADR-040): where a sentence starts and ends in the text on the screen, and which voice reads it. Pure. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sentence-ends')); else root.PerflwListenModel = factory(root.PerflwSentenceEnds);
})(typeof window === 'undefined' ? globalThis : window, function (ENDS) {
  'use strict';
  const SPEEDS = Object.freeze({ slow: 0.8, normal: 1, fast: 1.25 }); const LONGEST = 260;
  /* { text, from, to } for every sentence, as places in `text`. Spaces may be of any kind. A very long sentence is cut at a comma, because
     some Windows voices stop in the middle of one. */
  function sentencesIn(text) {
    const places = []; let flat = ''; const whole = String(text == null ? '' : text);
    for (let i = 0; i < whole.length; i += 1) { if (/\s/.test(whole[i])) { if (flat && !flat.endsWith(' ')) { flat += ' '; places.push(i); } } else { flat += whole[i]; places.push(i); } }
    const out = []; let at = 0;
    for (const sentence of ENDS.sentencesOf(flat)) {
      const from = flat.indexOf(sentence, at); if (from < 0) continue; at = from + sentence.length; let rest = sentence; let start = from;
      while (rest.length > LONGEST) { const comma = Math.max(rest.lastIndexOf(', ', LONGEST), rest.lastIndexOf('; ', LONGEST)); const cut = comma > 60 ? comma + 1 : rest.lastIndexOf(' ', LONGEST); if (cut < 1) break; out.push([start, rest.slice(0, cut)]); rest = rest.slice(cut + 1); start += cut + 1; }
      out.push([start, rest]);
    }
    return out.filter(([, s]) => /[\p{L}\p{N}]/u.test(s)).map(([from, s]) => ({ text: s, from: places[from], to: places[from + s.length - 1] + 1 }));
  }
  /* Only voices of this computer: some that Windows offers send the text to a server, and Perflw works offline (ADR-031). English first,
     because the lessons of this app speak English around the words of the file. */
  function voicesOf(all) {
    const own = [...(all || [])].filter(v => v && v.localService === true); const english = own.filter(v => /^en\b/i.test(v.lang)); return english.length ? english : own;
  }
  const voiceFor = (all, name) => { const own = voicesOf(all); return own.find(v => v.name === name) || own.find(v => v.default) || own[0] || null; };
  /* "Microsoft Zira - English (United States)" is Zira. */
  const shortName = name => String(name || '').replace(/^Microsoft\s+/, '').replace(/\s+(Desktop|Mobile)\b.*$/, '').replace(/\s+-\s.*$/, '').trim() || 'Voice';
  const speedOf = name => SPEEDS[name] || SPEEDS.normal;
  return Object.freeze({ SPEEDS, sentencesIn, voicesOf, voiceFor, shortName, speedOf });
});
