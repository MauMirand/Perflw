/* The companion (ADR-033), the part without a page: where Rondo and the panel stand, what Rondo can be asked on a page, what the
   AI is told about that page, and the few sentences that Perflw understands without any AI ("add … to today"). Pure, so it is
   tested without a window. companion.js draws it, companion-page.js reads the page.

   Loaded by the renderer (window.PerflwCompanionModel) and by unit tests (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PerflwCompanionModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SIZE = 52;   // px: Rondo as a ball
  const EDGE = 16;   // px: the nearest it and the chat come to the edge of the window
  const SIDE = 10;   // px: at the left and right it comes nearer, into the empty margin of the page
  const TOP = 50;    // px: below the window buttons, for Rondo and for the panel
  const NEAR = 40;   // px: let go this close to a side, it goes to the side
  const GAP = 12;    // px between Rondo and the panel
  const BUBBLE = Object.freeze({ width: 300, height: 300 }); // the usual chat: one line to write in, and the last answer over it. No higher than this
  const PANEL = Object.freeze({ width: 380, height: 560, start: 420, least: 300 }); // the large one, only when asked for; start: with a greeting it is lower than with a talk
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  const num = v => typeof v === 'number' && Number.isFinite(v);

  // ───────── where it stands
  /* A place is kept as two shares (0 to 1) of the room that there is, so it stays in its corner when the window gets another size. */
  const room = win => ({ x: Math.max(1, win.w - SIZE - 2 * SIDE), y: Math.max(1, win.h - SIZE - EDGE - TOP) });
  const cleanPlace = (place, or = { x: 1, y: 1 }) => (place && num(place.x) && num(place.y) ? { x: clamp(place.x, 0, 1), y: clamp(place.y, 0, 1) } : { ...or });
  function toPixels(place, win) { const r = room(win); const p = cleanPlace(place); return { x: Math.round(SIDE + p.x * r.x), y: Math.round(TOP + p.y * r.y) }; }
  function toPlace(at, win) { const r = room(win); return { x: clamp((at.x - SIDE) / r.x, 0, 1), y: clamp((at.y - TOP) / r.y, 0, 1) }; }
  /* Where it comes to rest after it was let go at `at` with a speed in px per ms: it rolls on a little, stays inside, and does not stop just beside a side. */
  function settle(at, speed, win) {
    const right = win.w - SIZE - SIDE; const low = win.h - SIZE - EDGE; const on = 130;
    let x = clamp(at.x + clamp(speed.x, -2, 2) * on, SIDE, right); let y = clamp(at.y + clamp(speed.y, -2, 2) * on, TOP, low);
    if (x - SIDE < NEAR) x = SIDE; else if (right - x < NEAR) x = right;
    if (y - TOP < NEAR) y = TOP; else if (low - y < NEAR) y = low;
    return { x: Math.round(x), y: Math.round(y) };
  }
  /* The bubble stands beside Rondo, or above or below when no side has room, and is as high as its words. It holds on to the end that
     Rondo stands at, so the line to write in stays where it is while an answer comes. → { x, width, most, side, low, top or bottom } */
  function bubbleAt(at, win) {
    const width = Math.min(BUBBLE.width, win.w - 2 * EDGE); const left = at.x - GAP - EDGE; const right = win.w - (at.x + SIZE + GAP) - EDGE; const side = Math.max(left, right) < width ? 'over' : left >= right ? 'left' : 'right'; const low = at.y + SIZE / 2 > win.h / 2;
    const x = side === 'left' ? at.x - GAP - width : side === 'right' ? at.x + SIZE + GAP : clamp(at.x + SIZE / 2 - width / 2, EDGE, win.w - EDGE - width); const off = side === 'over' ? SIZE + GAP : 0;
    const top = at.y + off; const bottom = win.h - at.y - SIZE + off; const most = Math.min(BUBBLE.height, low ? win.h - bottom - TOP : win.h - top - EDGE);
    return { x: Math.round(x), width: Math.round(width), most: Math.round(most), side, low, ...(low ? { bottom: Math.round(bottom) } : { top: Math.round(top) }) };
  }
  /* The large panel stands beside Rondo, on the side with more room, and grows away from the nearer end of the window. In a window so
     narrow that neither side fits, it stands above or below. */
  function panelAt(at, win, tall = PANEL.height) {
    const width = Math.min(PANEL.width, win.w - 2 * EDGE); const left = at.x - GAP - EDGE; const right = win.w - (at.x + SIZE + GAP) - EDGE;
    const side = Math.max(left, right) < width ? 'over' : left >= right ? 'left' : 'right'; const low = at.y + SIZE / 2 > win.h / 2;
    const most = win.h - TOP - EDGE; let height; let y; let x;
    if (side === 'over') {
      const space = low ? at.y - GAP - TOP : win.h - EDGE - (at.y + SIZE + GAP); height = Math.min(tall, Math.max(PANEL.least, space)); x = clamp(at.x + SIZE / 2 - width / 2, EDGE, win.w - EDGE - width);
      y = clamp(low ? at.y - GAP - height : at.y + SIZE + GAP, TOP, win.h - EDGE - height);
    } else {
      height = Math.min(tall, most); x = side === 'left' ? at.x - GAP - width : at.x + SIZE + GAP; y = clamp(low ? at.y + SIZE - height : at.y, TOP, win.h - EDGE - height);
    }
    return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height), side, low };
  }
  /* Messages of the app (toasts) come up at the bottom right. Where they go so that they cover neither Rondo nor the open panel: above Rondo,
     or beside the panel. → { right, bottom } */
  function toastAt(ball, panel, win, usual = 22, zone = { w: 360, h: 130 }) {
    if (!ball) return { right: usual, bottom: usual };
    if (!panel) { const there = ball.y + SIZE > win.h - zone.h && ball.x + SIZE > win.w - usual - zone.w; return { right: usual, bottom: there ? Math.round(win.h - ball.y) + GAP : usual }; }
    const rects = [{ ...ball, w: SIZE, h: SIZE }, panel]; let right = usual; for (const r of [...rects].sort((a, b) => (b.x + b.w) - (a.x + a.w))) if (r.y + r.h > win.h - zone.h && r.x + r.w > win.w - right - zone.w && r.x < win.w - right) right = win.w - r.x + 12;
    return { right: win.w - right < 320 ? usual : right, bottom: usual };
  }

  // ───────── when it is there
  /* A test, a round and a lesson are the student's own work: the companion stays away. In Chat the whole page is the talk. */
  const shown = ({ on = true, signedIn = false, view = '', busy = false, test = false, playing = false } = {}) => Boolean(on && signedIn && view !== 'chat' && !busy && !test && !playing);

  // ───────── what it can be asked here
  const ASKS = Object.freeze({
    today: ['Plan my day', 'What should I do first?', 'What is still open?'],
    projects: ['Which project needs me first?', 'What is due soon?'],
    project: ['What is due next?', 'Sum up this page', 'Turn this into small steps'],
    learning: ['What should I study today?', 'Make a study plan for this week'],
    subject: ['What should I study next here?', 'Give me a tip to remember this'],
    study: ['Explain this simply', 'Give me an example', 'What is most important here?'],
    settings: ['What can you do?'],
    other: ['What can you do?', 'Help me start'],
    picked: ['Explain this', 'Say it in simple words', 'Give me an example'],
  });
  /* page: { kind, title, topic, picked } → up to three things to press. */
  function asks(page) {
    if (page.picked) return ASKS.picked.map(text => ({ label: text, ask: text }));
    const kind = Object.hasOwn(ASKS, page.kind) ? page.kind : 'other'; const list = ASKS[kind].map(text => ({ label: text, ask: text }));
    if (kind === 'subject' && page.topic) list.unshift({ label: `Explain ${page.topic} simply`, ask: `Explain ${page.topic} simply` });
    if (page.play) list.splice(1, 0, { label: 'Quiz me', act: 'play' });
    return list.slice(0, 3);
  }
  function hello(name, hour) {
    const first = String(name || '').trim().split(/\s+/)[0]; const part = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return `${part}${first ? `, ${first}` : ''}${hour < 5 ? '?' : ''}`;
  }

  // ───────── what the AI is told
  const line = text => String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  /* The day in plain lines, from what Today shows. What is over or done stands apart: a small model takes it for open otherwise. */
  function dayText({ date, time, events = [], todos = [], routine = [] }) {
    const list = (title, rows) => (rows.length ? `${title}:\n${rows.map(r => `- ${r}`).join('\n')}` : `${title}: none`);
    return [`It is ${date}, ${time}.`, list('Schedules today', events.map(e => line(`${e.when} ${e.title}${e.place ? ` (${e.place})` : ''}${e.over ? ', over' : ''}`))),
      list('To-dos still open today', todos.filter(t => !t.done).map(t => line(`${t.title}${t.time ? `, ${t.time}` : ''}`))), ...(todos.some(t => t.done) ? [`Already done today: ${todos.filter(t => t.done).map(t => line(t.title)).join(', ')}`] : []),
      list('Daily routine still open', routine.filter(r => !r.done).map(r => line(r.title)))].join('\n');
  }
  /* lines: [{ text, seen }] in the order of the page. A page that is too long starts a little before what is on the screen now. */
  function pageText(lines, limit = 4200) {
    const kept = []; let last = '';
    for (const item of lines) { const text = line(item.text); if (!text || text === last) continue; last = text; kept.push({ text, seen: Boolean(item.seen) }); }
    const size = kept.reduce((n, item) => n + item.text.length + 1, 0); let from = 0;
    if (size > limit) { const first = kept.findIndex(item => item.seen); let back = Math.floor(limit * 0.15); from = Math.max(0, first); while (from > 0 && back - kept[from - 1].text.length > 0) { from -= 1; back -= kept[from].text.length; } }
    let out = from ? '[…]' : ''; for (let i = from; i < kept.length; i += 1) { const next = `${out ? '\n' : ''}${kept[i].text}`; if (out.length + next.length > limit) { out += `${next.slice(0, Math.max(0, limit - out.length))}\n[…]`; break; } out += next; }
    return out;
  }

  // ───────── what Perflw does itself
  const TIME = /\s*\b(?:at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?=\s|$|[.,!])/i; const DAY = /\s*\b(?:for\s+|on\s+)?(today|tonight|tomorrow)\b/i;
  const LIST = /\s*\b(?:to|on|in)\s+(?:my\s+|the\s+)?(?:to-?\s?do(?:\s?list|s)?|list|tasks?|plan)\b/i; const INTO = /\s*\b(?:to|for|on)\s+(today|tomorrow)\b/i;
  /* "Add call the registrar to today", "remind me to pay the fee tomorrow at 5 pm", "to do: buy ink" → { text, days, time }, or null
     when it is something else. It only takes sentences that clearly ask for a to-do; everything else goes to the AI. */
  function todoIn(message) {
    const said = line(message); if (!said || said.length > 220 || /\?$/.test(said)) return null;
    let rest = ''; let sure = false;
    const remind = /^(?:please\s+)?remind me (?:to|about)\s+(.+)$/i.exec(said); const todo = /^to-?\s?do\s*:\s*(.+)$/i.exec(said); const add = /^(?:please\s+)?(?:add|put)\s+(.+)$/i.exec(said);
    if (remind || todo) { rest = (remind || todo)[1]; sure = true; } else if (add) { rest = add[1]; sure = LIST.test(rest) || INTO.test(rest); }
    if (!sure) return null;
    let time = ''; let days = 0; const clock = TIME.exec(rest);
    if (clock) {
      let h = Number(clock[1]); const m = Number(clock[2] || 0); const half = (clock[3] || '').toLowerCase().replace(/\./g, ''); if (h > 23 || m > 59 || (half && (h < 1 || h > 12))) return null;
      if (half === 'pm' && h < 12) h += 12; else if (half === 'am' && h === 12) h = 0; else if (!half && !clock[2] && h >= 1 && h <= 6) h += 12; // "at 5" is in the afternoon
      time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; rest = rest.replace(clock[0], ' ');
    }
    const into = INTO.exec(rest) || DAY.exec(rest); if (into) { days = into[1].toLowerCase() === 'tomorrow' ? 1 : 0; rest = rest.replace(into[0], ' '); }
    const text = line(rest.replace(LIST, ' ')).replace(/^["“”']+|["“”'.!,]+$/g, '').trim(); if (text.length < 2) return null;
    return { text: text[0].toUpperCase() + text.slice(1), days, time };
  }

  /* The talk goes on where it was on the same day. A new day begins with a greeting; the older ones are in the list. */
  const goesOn = (chat, now = new Date()) => { const at = chat && new Date(chat.updated_at); return Boolean(at && !Number.isNaN(at.getTime()) && at.toDateString() === now.toDateString()); };

  return { SIZE, EDGE, SIDE, TOP, GAP, PANEL, cleanPlace, toPixels, toPlace, settle, bubbleAt, panelAt, toastAt, shown, asks, hello, dayText, pageText, todoIn, goesOn };
});
