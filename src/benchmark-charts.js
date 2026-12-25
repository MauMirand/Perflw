'use strict';
/* The small charts of the Benchmarks, results and subject pages, as HTML strings. The numbers and sentences come from
   benchmarks.js; positions are data attributes (data-pct, data-x, data-v), because the page's CSP blocks style="…" in markup.
   Every chart says its values in words too, so nothing depends on color alone.
   Loaded by the renderer (script tag → window.PerflwBenchCharts) and by the tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./benchmarks'));
  else root.PerflwBenchCharts = factory(root.PerflwBenchmarks);
})(globalThis, function (BM) {
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const STEPS = BM.ORDER.slice(1); // Emerging to Mastered; "Not assessed" has no place on the plot
  const at = level => (BM.rank(level) - 0.5) * (100 / STEPS.length);

  /* A topic's level as a short bar: four steps, filled up to the level. The word stands beside it. */
  const levelBar = level => `<span class="lv-bar" aria-hidden="true"><i data-pct="${BM.rank(level) * 25}"></i></span>`;

  /* One row per topic: a ring at the pre-test level, a dot at the level now, a line between them. */
  function levelPlot(topics, chosenId) {
    const rows = topics.map(t => {
      const now = t.post.level; const pre = t.pre.level; const id = String(t.topicId); const on = id === String(chosenId);
      const words = now === 'not_assessed' ? 'not assessed yet' : `${pre === 'not_assessed' ? '' : `${BM.LEVELS[pre]} in the pre-test, `}${BM.LEVELS[now]} now`;
      let marks = '<span class="bm-none">Not assessed yet</span>';
      if (now !== 'not_assessed') {
        const a = pre === 'not_assessed' ? null : at(pre); const b = at(now);
        marks = `${a !== null && a !== b ? `<i class="bm-line" data-x="${Math.min(a, b)}" data-w="${Math.abs(b - a)}"></i><i class="bm-ring" data-x="${a}"></i>` : ''}<i class="bm-dot${a === b ? ' same' : ''}" data-x="${b}"></i>`;
      }
      return `<li><button class="bm-row${on ? ' on' : ''}" type="button" data-qz="bench-topic" data-id="${esc(id)}" aria-pressed="${on}" aria-label="${esc(t.title)}: ${esc(words)}"><span class="bm-name">${esc(t.title)}</span><span class="bm-track" aria-hidden="true">${marks}</span></button></li>`;
    }).join('');
    return `<div class="bm-plot"><div class="bm-axis" aria-hidden="true"><span></span><span class="bm-steps">${STEPS.map(s => `<span>${BM.LEVELS[s]}</span>`).join('')}</span></div><ul class="bm-rows" aria-label="Level by topic">${rows}</ul></div>`;
  }

  const legend = `<p class="bm-legend" aria-hidden="true"><span><i class="k-ring"></i>Pre-test</span><span><i class="k-now"></i>Now</span><span><i class="k-need"></i>Needed for Proficient</span></p>`;
  /* The four skills of one topic, each with its bar, the pre-test value, what Proficient needs, and a line in words. */
  function skillMeters(topic, name) {
    return `${legend}<ul class="bm-skills">${BM.skills(topic).map(s => `<li class="bm-skill"><span class="bm-skill-name">${s.label}</span>
        <span class="bm-meter" aria-hidden="true"><span class="bm-fill">${s.now == null ? '' : `<i data-pct="${s.now}" data-bar="${esc(`${name}:${topic.topicId}:${s.name}`)}"></i>`}</span>${s.need == null || s.now == null ? '' : `<i class="bm-need" data-x="${s.need}"></i>`}${s.before == null ? '' : `<i class="bm-ring" data-x="${s.before}"></i>`}</span>
        <b class="bm-num">${s.now == null ? 'None' : `${s.now}%`}</b><span class="bm-note">${esc(s.text)}${s.before == null ? '' : `<span class="sr-only">. Pre-test: ${s.before}%</span>`}</span></li>`).join('')}</ul>`;
  }

  /* Every test of the cycle as a column, with the pass mark of the final exam as a dashed line.
     tests = [{ id, label, date, percent }], passMark = percent or null. */
  function testBars(tests, passMark) {
    return `<div class="bm-tests"${passMark == null ? '' : ` data-mark="${passMark}"`}>${passMark == null ? '' : '<i class="bm-mark" aria-hidden="true"></i>'}
      <ol>${tests.map(t => `<li><button class="bm-test" type="button" data-qz="results" data-id="${esc(t.id)}" aria-label="${esc(`${t.label}, ${t.date}: ${t.percent}%`)}" title="Open this result"><span class="bm-col" aria-hidden="true"><b>${t.percent}%</b><i data-v="${t.percent}"></i></span><span class="bm-test-name">${esc(t.label)}</span><span class="bm-test-date">${esc(t.date)}</span></button></li>`).join('')}</ol></div>`;
  }

  /* data-x, data-w and data-v become positions and sizes (percent). Bars (data-pct) are filled by motion.js. */
  function place(scope) {
    for (const el of scope.querySelectorAll('[data-x]')) el.style.left = `${el.dataset.x}%`;
    for (const el of scope.querySelectorAll('.bm-line[data-w]')) el.style.width = `${el.dataset.w}%`;
    for (const el of scope.querySelectorAll('[data-v]')) el.style.setProperty('--v', el.dataset.v);
    for (const el of scope.querySelectorAll('[data-mark]')) el.style.setProperty('--mark', el.dataset.mark);
  }

  return Object.freeze({ levelBar, levelPlot, skillMeters, testBars, place });
});
