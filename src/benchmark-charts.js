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
  const STEPS = BM.ORDER.slice(1); // Emerging to Mastered; "Not assessed" is the start of the stairs

  /* A topic's level as a short bar: four steps, filled up to the level. The word stands beside it. */
  const levelBar = level => `<span class="lv-bar" aria-hidden="true"><i data-pct="${BM.rank(level) * 25}"></i></span>`;

  const levelOf = t => t.post.level; const reached = level => BM.rank(level); // 0 for "Not assessed", 4 for "Mastered"
  /* The topics as a list to choose from, each with its level as a short bar and in words. */
  function topicList(topics, chosenId) {
    return `<ul class="bm-topics" aria-label="Level by topic">${topics.map(t => {
      const now = levelOf(t); const pre = t.pre.level; const id = String(t.topicId); const on = id === String(chosenId);
      const words = now === 'not_assessed' ? 'not assessed yet' : `${pre === 'not_assessed' ? '' : `${BM.LEVELS[pre]} in the pre-test, `}${BM.LEVELS[now]} now`;
      return `<li><button class="bm-row${on ? ' on' : ''}" type="button" data-qz="bench-topic" data-id="${esc(id)}" aria-pressed="${on}" aria-label="${esc(t.title)}: ${esc(words)}"><span class="bm-name">${esc(t.title)}</span><span class="bm-word">${BM.LEVELS[now]}</span>${levelBar(now)}</button></li>`;
    }).join('')}</ul>`;
  }
  /* The four levels as stairs. The round character stands on the topic's level, the tall one waits at the top, a flag marks the
     next goal, and the step of the pre-test says so. `who`: draws a character (mascots.js), so that this file needs none. */
  function stairs(topic, who) {
    const now = reached(levelOf(topic)); const pre = reached(topic.pre.level); const goal = now >= 3 ? 4 : 3; const steps = ['Start', ...STEPS.map(s => BM.LEVELS[s])];
    const say = now ? `${topic.title} is ${BM.LEVELS[levelOf(topic)]}, step ${now} of 4.${pre ? ` The pre-test was ${BM.LEVELS[topic.pre.level]}.` : ''}` : `${topic.title} has no level yet.`;
    return `<div class="bm-stairs" role="img" aria-label="${esc(say)}" data-at="${now}" data-topic="${esc(topic.topicId)}">${steps.map((name, k) => `<div class="bm-step${k && k <= now ? ' done' : ''}${k && k === now ? ' here' : ''}" data-k="${k}">${k === goal && now < 4 ? `<svg class="bm-flag" viewBox="0 0 24 34" aria-hidden="true"><path class="pole" d="M5 33V3"/><path class="cloth" d="M5 4h15l-4.5 5.5L20 15H5z"/></svg>` : ''}<span class="bm-step-name">${name}</span>${pre && k === pre ? '<span class="bm-was"><i></i>Pre-test</span>' : ''}</div>`).join('')}
      <div class="bm-climber" data-climber>${who('ask', now === 4 ? 'cheer' : now ? 'wave' : 'wonder')}</div><div class="bm-guide">${who('tell', now === 4 ? 'clap' : now ? 'wave' : 'wait')}</div></div>`;
  }

  const legend = `<p class="bm-legend" aria-hidden="true"><span><i class="k-ring"></i>Pre-test</span><span><i class="k-now"></i>Now</span><span><i class="k-need"></i>Needed for Proficient</span></p>`;
  /* The four skills of one topic, each with its bar, the pre-test value, what Proficient needs, and a line in words. */
  function skillMeters(topic, name) {
    return `${legend}<ul class="bm-skills">${BM.skills(topic).map(s => `<li class="bm-skill"><span class="bm-skill-name">${s.label}</span>
        <span class="bm-meter" aria-hidden="true"><span class="bm-fill">${s.now == null ? '' : `<i data-pct="${s.now}" data-bar="${esc(`${name}:${topic.topicId}:${s.name}`)}"></i>`}</span>${s.need == null || s.now == null ? '' : `<i class="bm-need" data-x="${s.need}"></i>`}${s.before == null ? '' : `<i class="bm-ring" data-x="${s.before}"></i>`}</span>
        <b class="bm-num">${s.now == null ? 'None' : `${s.now}%`}</b><span class="bm-note">${esc(s.text)}${s.before == null ? '' : `<span class="sr-only">. Pre-test: ${s.before}%</span>`}</span></li>`).join('')}</ul>`;
  }

  /* The four skills of one topic as rings. A mark on the ring says what Proficient needs, a dot what the pre-test was. */
  function skillRings(topic, bank = () => null) { // bank(skill) → { html, text }: how many questions there are to ask
    const turn = v => Math.round(v * 3.6 * 10) / 10; const ring = '<circle cx="50" cy="50" r="42"';
    return `<ul class="bm-rings">${BM.skills(topic).map(s => `<li class="bm-ring-of" data-skill="${s.name}"><span class="bm-round"><svg viewBox="0 0 100 100" aria-hidden="true">${ring} class="rest"/>${s.now ? `${ring} class="now" pathLength="100" stroke-dasharray="${s.now} 100" data-ring="${s.now}"/>` : ''}${s.need == null ? '' : `<path class="need" d="M50 1v15" transform="rotate(${turn(s.need)} 50 50)"/>`}${s.before == null || !s.now ? '' : `<circle class="was" cx="50" cy="8" r="4.5" transform="rotate(${turn(s.before)} 50 50)"/>`}</svg><b class="bm-num">${s.now == null ? '<span class="sr-only">No score</span>' : `${s.now}%`}</b></span>
      <span class="bm-skill-name">${s.label}</span><span class="bm-note">${esc(s.text)}${s.before == null ? '' : `<span class="sr-only">. Pre-test: ${s.before}%</span>`}</span>${(b => (b ? `<span class="bm-bank" title="${esc(b.text)} in your bank">${b.html}<span class="sr-only">. ${esc(b.text)} in your bank</span></span>` : ''))(bank(s.name))}</li>`).join('')}</ul>${ringLegend}`;
  }
  const ringLegend = '<p class="bm-legend" aria-hidden="true"><span><i class="k-need"></i>Needed for Proficient</span><span><i class="k-was"></i>Pre-test</span></p>';
  /* What the final exam still needs, as a wall: a brick for each approved question. At most 60 bricks, so one can stand for several. */
  function wall(have, need) {
    const each = Math.ceil(need / 60); const all = Math.ceil(need / each); const laid = have >= need ? all : Math.min(all - 1, Math.floor(have / each));
    return `<div class="bm-wall" role="img" aria-label="${Math.min(have, need)} of ${need} approved questions">${Array.from({ length: all }, (_, k) => `<i${k < laid ? ' class="on"' : ''}></i>`).join('')}</div>`;
  }

  /* Every test of the cycle as a column, with the pass mark of the final exam as a dashed line.
     tests = [{ id, label, date, percent }], passMark = percent or null. */
  function testBars(tests, passMark) {
    return `<div class="bm-tests"${passMark == null ? '' : ` data-mark="${passMark}"`}>${passMark == null ? '' : '<i class="bm-mark" aria-hidden="true"></i>'}
      <ol>${tests.map(t => `<li><button class="bm-test" type="button" data-qz="results" data-id="${esc(t.id)}" aria-label="${esc(`${t.label}, ${t.date}: ${t.percent}%`)}" title="Open this result"><span class="bm-col" aria-hidden="true"><b>${t.percent}%</b><i data-v="${t.percent}"></i></span><span class="bm-test-name">${esc(t.label)}</span><span class="bm-test-date">${esc(t.date)}</span></button></li>`).join('')}</ol></div>`;
  }

  /* data-x and data-v become positions and sizes (percent). Bars (data-pct) are filled by motion.js. */
  function place(scope) {
    for (const el of scope.querySelectorAll('[data-x]')) el.style.left = `${el.dataset.x}%`;
    for (const el of scope.querySelectorAll('[data-v]')) el.style.setProperty('--v', el.dataset.v);
    for (const el of scope.querySelectorAll('[data-mark]')) el.style.setProperty('--mark', el.dataset.mark);
  }

  return Object.freeze({ levelBar, topicList, stairs, skillRings, wall, skillMeters, testBars, place });
});
