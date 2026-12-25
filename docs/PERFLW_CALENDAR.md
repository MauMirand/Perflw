# The calendar on Today

This describes what is built (ADR-010, ADR-014). It replaces the notes on the first calendar page, which no longer exists; they are
in the history of this file. The original product input is `Perflw_CALENDAR_CODEX_BLUEPRINT.md`.

## What a person can do

| Do this | It does |
|---|---|
| Draw over empty time in the day or the week | A new schedule of that length |
| Drag a schedule | Another time; in the week also another day, in the month another day at the same time |
| Drag one of its ends | Longer or shorter |
| Hold Shift while dragging | Steps of 5 minutes instead of 15 |
| Hold Ctrl or Alt while dropping | A copy; the first one stays |
| Hold it over the arrows beside the date | The next or previous day, week or month opens and it can be dropped there |
| Hold it at the end of the hours | Earlier or later hours appear. The small arrows beside the hours do the same |
| Escape while dragging | Everything is as before |
| Drag a to-do onto an hour or a day | It gets that time as a schedule, or that day |
| Right-click a schedule | Edit, Duplicate, Copy, next day, next week, Delete, and eight colors |
| Right-click empty time | A new schedule, or paste the copied one |
| Arrow keys on a schedule | A quarter of an hour (left, right) or a day (up, down). Shift with left or right moves its end |
| Ctrl+Z, Ctrl+Y | Undo and redo, for every change on the calendar since the app was opened |
| Ctrl+C, Ctrl+V, Ctrl+D, Delete | Copy, paste under the pointer, duplicate, delete |
| D, W, M, T, N | Day, week, month, today, new schedule |

A schedule can repeat every day, on weekdays, every week on chosen days, every two weeks or every month, until a date (200 times at
most). Changing one of them changes that one; the message then offers *Later ones too*. The panel asks "this one", "this and later" or
"all of them". Nothing asks before deleting; the message has *Undo*.

## Where it is

| File | Responsibility |
|---|---|
| `src/calendar-model.js` | The rules, without a page: snapping, moving, resizing, repeating, overlaps, the undo history. Unit tests |
| `src/schedule-blocks.js` | The schedules as rows, the blocks that show them, and the panel |
| `src/calendar-edit.js` | Every change: shown at once, saved as one step, taken back when saving fails. Also the menu and the keys |
| `src/calendar-drag.js` | What the pointer holds and where it would land |
| `src/calendar.css`, `src/schedule-blocks.css` | How it looks |
| `src/renderer.js` | The three views of Today and their data |
| `saveEvents` in `src/workspace.js` | One step in one transaction: rows to put, ids to remove |

## Limits

- Times are stored as instants and shown in the time zone of the computer. Repeating schedules are made with local times, so a class
  stays at 9:00 when the clock changes.
- Repeating schedules are ordinary rows with a common `series_id`. One without an end date is not possible.
- There are no all-day schedules, no reminders and no import or export of calendar files.
- The undo history is not kept when the app closes.

## Checks

`npm test` (`test/calendar.test.js`) covers the rules and saving, `npm run test:calendar` does the table above in the running app
with a real mouse and real keys, and `npm run bench:speed` measures how evenly the screen follows a schedule that is carried.
