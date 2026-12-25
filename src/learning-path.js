/* The Learning page and a subject's path as HTML strings (ADR-015): the next round, the days in a row, the subjects with their
   topics as small rings, and the card of the chosen topic. learning.js holds the state and the clicks.

   A ring has four parts, one per level of the mastery model, so a level is seen and also said in words beside it. */
(function () {
  'use strict';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const svg = d => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    learn: svg('<path d="M5 3.5h10v13H5zM8 7h4M8 10h4"/>'), play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.6 4.2v11.6c0 .6.7 1 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8c-.5-.3-1.2 0-1.2.7z"/></svg>',
    bolt: svg('<path d="M11 2.8 4.8 11h4.4L8.6 17.2 15.2 9h-4.6z"/>'), read: svg('<path d="M10 5.2C8.4 4.1 6 3.8 3.5 4v11c2.5-.2 4.9.1 6.5 1.2 1.6-1.1 4-1.4 6.5-1.2V4c-2.5-.2-4.9.1-6.5 1.2zM10 5.2v11"/>'),
    teach: svg('<path d="M4 5.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 16 5.5v6a1.5 1.5 0 0 1-1.5 1.5H9.5L6 16v-3h-.5A1.5 1.5 0 0 1 4 11.5z"/>'),
    flag: svg('<path d="M5.5 17V3.5M5.5 4.2c3-1.6 5.5 1.4 9 0v7c-3.5 1.4-6-1.6-9 0"/>'), file: svg('<path d="M10 13V4M6.5 7.5 10 4l3.5 3.5M4 13.5V16h12v-2.5"/>'), check: svg('<path d="m4.5 10.5 3.6 3.6 7.4-8"/>'),
  };
  const RS = window.PerflwLearningRounds; const LEVEL = window.PerflwBenchmarks.LEVELS;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // ───────── rings and days
  const TURN = 2 * Math.PI * 19; const PART = TURN / 4; const GAP = 5;
  function ring(level, size = 40, inside = '') {
    const n = RS.step(level); const arc = i => `<circle class="${i < n ? 'on' : ''}" cx="22" cy="22" r="19" stroke-dasharray="${(PART - GAP).toFixed(2)} ${(TURN - PART + GAP).toFixed(2)}" transform="rotate(${-90 + i * 90 + (GAP / TURN) * 180} 22 22)"/>`;
    return `<span class="lp-ring s${size} n-${n}" data-level="${esc(level)}"><svg viewBox="0 0 44 44" fill="none" aria-hidden="true">${[0, 1, 2, 3].map(arc).join('')}</svg>${inside || (n === 4 ? `<i class="lp-in">${ICON.check}</i>` : '')}</span>`;
  }
  /* Lights the parts one after the other, from the level the ring shows now. */
  function setRing(el, level) {
    if (!el) return; const n = RS.step(level); const from = RS.step(el.dataset.level); el.dataset.level = level; el.classList.remove(`n-${from}`); el.classList.add(`n-${n}`); if (n > from) el.classList.add('grew');
    el.querySelectorAll('circle').forEach((c, i) => { c.style.transitionDelay = i >= from ? `${(i - from) * 160}ms` : ''; c.classList.toggle('on', i < n); });
  }
  const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const weekHtml = week => `<span class="lp-week" role="img" aria-label="${week.some(d => d.on) ? `Learned on ${week.map((d, i) => (d.on ? DAY[i] : '')).filter(Boolean).join(', ')}` : 'Nothing learned this week yet'}">${week.map(d => `<i class="${d.on ? 'on' : ''}${d.today ? ' today' : ''}${d.later ? ' later' : ''}">${d.on ? ICON.check : d.letter}</i>`).join('')}</span>`;

  // ───────── words
  /* What comes next in a subject, in one line (its card here and on Today). */
  function nextWords(path) {
    const n = path && path.next; if (!n) return '';
    const soon = path.soon ? `${{ session: 'Study session', practice: 'Practice', retention: 'Retention check', final: 'Final exam' }[path.soon.kind] || 'Planned'} on ${new Date(path.soon.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : '';
    const own = { add: 'Add a file to start', write: 'No questions yet', learn: `Learn: ${n.title}`, topic: `Next: ${n.title}`, review: `${plural(n.due || 0, 'review')} due`, teach: `Teach it: ${n.title}`, final: 'Ready for the final exam', mix: 'Keep it fresh' }[n.kind] || '';
    return [own, soon].filter(Boolean).join(', ');
  }
  /* What brings a topic one level up, said to the student. */
  function hint(t) {
    if (!t) return '';
    if (!t.ready) return t.file ? 'This file has no text to ask about. Write a question yourself, or add another file.' : 'Add a file and it becomes pages to learn from, with questions. Or write a question yourself.';
    if (t.way === 'keep') return 'Mastered. The reviews keep it that way.';
    if (t.way === 'exam') return 'You know this. The final exam can make it Mastered.';
    if (t.way === 'teach') return 'You know the words. Explain it in your own words to reach Proficient.';
    if (t.learn) return t.lesson.parts > 1 ? `Part ${t.lesson.done + 1} of ${t.lesson.parts}. Read it page by page, then a round asks about it.` : 'Read it as short pages first, then a round asks about it.';
    if (t.lesson && t.lesson.ask) return 'You read it. Six quick questions make it stay.';
    if (!t.items) return 'Six quick questions show where you are.';
    if (RS.spent(t)) return 'You know every question here. Add a file, or write more, to go further.';
    return t.level === 'developing' ? 'A few more from memory bring you close to Proficient.' : 'Right answers bring you to Developing.';
  }

  // ───────── the Learning page
  /* The subject to go on with: reviews first, then the one touched last that can be played. */
  function lead(subjects, paths) {
    const can = subjects.filter(s => { const p = paths.get(s.id); return p && !['add', 'write'].includes(p.next.kind); });
    const by = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); const begun = can.filter(s => paths.get(s.id).topics.some(t => t.items));
    return can.filter(s => paths.get(s.id).next.kind === 'review').sort(by)[0] || begun.sort(by)[0] || can.sort(by)[0] || null;
  }
  /* Which of the two characters stands with a next step, and how: the tall one shows a lesson and waits to be taught, the round one plays
     along. friend(who, move) draws it, or nothing when the pictures are off (learning-guide.js). */
  const WITH = { learn: ['tell', 'show'], lesson: ['tell', 'show'], teach: ['tell', 'wait'], final: ['tell', 'count'], reading: ['ask', 'think'] };
  const beside = (kind, friend) => (friend ? friend(...(WITH[kind] || ['ask', 'wave'])) : '');
  function heroHtml(s, path, tone, friend) {
    const n = path.next; const at = path.topics.find(t => t.id === n.topicId); const title = n.kind === 'review' ? `Go over ${plural(n.due, 'review')}` : n.kind === 'final' ? 'The final exam' : n.kind === 'mix' ? 'Mixed round' : n.title;
    const what = n.kind === 'teach' ? 'Explain two parts in your own words.' : n.kind === 'learn' ? (n.of > 1 ? `Part ${n.part} of ${n.of}. Short pages, one idea at a time.` : 'Short pages, one idea at a time, then a round.') : n.kind === 'final' ? 'Every topic is Proficient. It is time.' : n.kind === 'review' ? 'Questions you have seen, just before you would forget them.' : `${plural(n.kind === 'mix' ? RS.SIZE.mix : at && !at.file ? Math.min(RS.SIZE.topic, at.questions) : RS.SIZE.topic, 'question')}, about 2 minutes.`;
    return `<section class="lp-hero" data-tone="${tone}" aria-labelledby="lp-hero-t"><div class="lp-hero-text"><p class="lp-of">${esc(s.name)}${n.kind === 'teach' ? ', teach it' : ''}</p><h2 id="lp-hero-t">${esc(title)}</h2><p class="lp-what">${what}</p>
        <button class="lp-play" type="button" data-ln="play-next" data-id="${esc(s.id)}">${n.kind === 'learn' ? ICON.learn : ICON.play}<span>${n.kind === 'final' ? 'Open' : n.kind === 'learn' ? 'Learn' : 'Play'}</span></button></div>
      <div class="lp-hero-art" aria-hidden="true">${beside(n.kind, friend)}${ring(at ? at.level : 'proficient', 132, `<i class="lp-in">${n.kind === 'final' ? ICON.flag : n.kind === 'teach' ? ICON.teach : n.kind === 'learn' ? ICON.learn : ICON.play}</i>`)}</div></section>`;
  }
  const daysHtml = P => `<section class="lp-days" aria-label="Days in a row"><p class="lp-streak"><b>${P.streak}</b><span>${P.streak === 1 ? 'day' : 'days'} in a row</span></p>${weekHtml(P.week)}<p class="lp-note">${P.today ? 'Today is done.' : P.streak ? 'One round keeps it going.' : 'One round starts it.'}</p>${P.days ? `<button class="link-btn lp-wall" type="button" data-ln="wall">See your wall, ${plural(P.days, 'brick')}</button>` : ''}</section>`;
  function subjectHtml(s, path, { art, tone, dots, fresh }) {
    const topics = path ? path.topics : []; const shown = topics.slice(0, 14);
    return `<div class="ln-pocket ln-subject${fresh ? ' ln-pocket-new' : ''}" role="button" tabindex="0" data-ln-subject="${esc(s.id)}" data-tone="${tone}" aria-label="${esc(s.name)}. Open its path">
      ${art}<span class="ln-pocket-title">${esc(s.name)}</span><span class="ln-pocket-next" data-ln-next="${esc(s.id)}">${esc(nextWords(path)) || '\u00a0'}</span>
      <span class="lp-mini" aria-hidden="true">${shown.map(t => `<i class="n-${RS.step(t.level)}"></i>`).join('')}${topics.length > shown.length ? `<small>+${topics.length - shown.length}</small>` : ''}</span>
      ${path && !['add', 'write', 'final'].includes(path.next.kind) ? `<button class="lp-go" type="button" data-ln="play-next" data-id="${esc(s.id)}" aria-label="${path.next.kind === 'learn' ? `Learn ${esc(path.next.title)} in` : 'Play the next round of'} ${esc(s.name)}" title="${path.next.kind === 'learn' ? 'Learn' : 'Play the next round'}">${path.next.kind === 'learn' ? ICON.learn : ICON.play}</button>` : ''}
      <button class="ln-more" type="button" data-ln="menu" data-id="${esc(s.id)}" aria-label="Options for ${esc(s.name)}" aria-haspopup="menu" title="Options">${dots}</button></div>`;
  }
  const newHtml = busy => `<button class="lp-new" type="button" data-ln="create" data-lp-new><span class="lp-new-i">${ICON.file}</span><strong>${busy ? 'Reading your file…' : 'New subject'}</strong><span>${busy ? 'A moment, please.' : 'Click, or drop a file here'}</span></button>`;
  /* With nothing in it yet, the page shows the three steps and one way to begin. */
  const emptyHtml = friend => `<section class="lp-first" data-tone="3"><div class="lp-first-top"><h2>Turn a topic into pages you can learn from</h2>${friend ? friend('ask', 'wave') + friend('tell', 'show') : ''}</div><ol><li><b>1</b><span><strong>Add a file</strong>A PDF, slides, a Word file or notes.</span></li><li><b>2</b><span><strong>Learn it page by page</strong>One idea at a time, with small games between.</span></li><li><b>3</b><span><strong>Play short rounds</strong>Questions from your file fill the ring of each topic.</span></li></ol></section>`;

  // ───────── the card of the chosen topic
  /* One button leads: Learn for a topic that was not read yet, then Play, then Teach it. The others stay quiet. */
  function topicCard(t, row, { more, ai, writing, reading, busy, friend }) {
    const known = t || { level: 'not_assessed', items: 0, ready: true, way: 'play', questions: 0 }; const wait = reading || busy; const lead = known.learn ? 'lesson' : known.way === 'teach' && !(known.lesson && known.lesson.ask) ? 'teach' : 'play';
    const button = (kind, icon, word) => `<button class="${lead === kind ? 'lp-play' : 'btn btn-quiet'}" type="button" data-ln="${kind}" data-id="${esc(row.id)}"${wait ? ' disabled' : ''}>${reading && lead === kind ? '' : icon}<span>${reading && lead === kind ? 'Reading your file…' : word}</span></button>`;
    const own = { lesson: known.lesson ? button('lesson', ICON.learn, 'Learn') : '', play: button('play', ICON.play, 'Play'), teach: known.teachable && (known.items || lead === 'teach') ? button('teach', ICON.teach, 'Teach it') : '' };
    const buttons = [lead, ...['play', 'teach', 'lesson'].filter(k => k !== lead)].map(k => own[k]).join('');
    const read = row.fileId ? `<button class="btn btn-quiet" type="button" data-ln="topic-open" data-id="${esc(row.id)}" title="Open the file with your notes">${ICON.read}<span>File</span></button>` : '';
    return `<div class="lp-top">${ring(known.level, 76)}<div><h2>${esc(row.title)}</h2><p class="lp-level">${LEVEL[known.level]}</p></div>${beside(reading || writing ? 'reading' : lead, friend)}</div>
      <p class="lp-hint">${esc(hint(known))}</p>
      <div class="lp-do">${known.ready ? buttons + read : `<button class="lp-play" type="button" data-ln="upload">${ICON.file}<span>Add files</span></button><button class="btn btn-quiet" type="button" data-ln="write">Write a question</button>${read}`}</div>
      ${ai && row.fileId && known.ready ? (ai.available ? `<button class="lp-ai" type="button" data-ln="ai-more" data-id="${esc(row.id)}"${writing ? ' disabled' : ''}>${ICON.bolt}<span>${writing ? 'The Question Writer is reading your file…' : 'More questions from the Question Writer'}</span></button>` : `<p class="lp-ai off">${ICON.bolt}<span>AI helpers are off. ${esc(ai.reason)}</span></p>`) : ''}
      ${more}`;
  }
  function finalCard(path) {
    const left = path ? path.topics.filter(t => RS.step(t.level) < 3).length : 0;
    return `<div class="lp-top"><span class="lp-flag">${ICON.flag}</span><div><h2>Final exam</h2><p class="lp-level">${path && path.finalDone ? 'Taken' : left ? `${plural(left, 'topic')} to go` : 'Ready'}</p></div></div>
      <p class="lp-hint">${path && path.finalDone ? 'Your result and your report are in Benchmarks.' : 'Timed, over every topic, with a pass mark. 80% on a topic there and 70% from memory a week later make it Mastered.'}</p>
      <div class="lp-do"><button class="${left && !(path && path.finalDone) ? 'btn btn-quiet' : 'lp-play'}" type="button" data-ln="final-open">${path && path.finalDone ? 'See the result' : 'Open the exam'}</button><button class="btn btn-quiet" type="button" data-ln="pretest">Pre-test</button></div>
      <p class="lp-note">The pre-test asks a little of everything first, so you can skip what you know.</p>`;
  }

  window.PerflwLearningPath = Object.freeze({ ICON, LEVEL, ring, setRing, weekHtml, nextWords, hint, lead, heroHtml, daysHtml, subjectHtml, newHtml, emptyHtml, topicCard, finalCard });
})();
