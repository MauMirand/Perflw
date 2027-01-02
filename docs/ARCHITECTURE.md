# Perflw architecture and engineering standards

Owner: Claude A (lead architect). Verified against `e9cc8ae` (app code as of `a54858c`) on 2026-11-23.
Product name in code and package: **Perflw** (formerly Impct Intelligence).

## 1. System shape

Offline-first Electron 38 desktop app, Windows x64, Node 22. No framework, no bundler: plain CommonJS in the
main process and plain scripts in the renderer.

```
Renderer (sandboxed, contextIsolation, CSP 'self')     src/index.html + renderer.js, learning*.js, projects.js, ...
        │  window.perflw.*  (contextBridge)
Preload                                                src/preload.js
        │  ipcRenderer.invoke(channel, ...args)  →  { ok, value } | { ok:false, error }
Main process                                           src/main.js  (handle() wrapper, assertSender)
        ├── auth.js            accounts + sessions      node:sqlite
        ├── workspace.js       planner, projects, learning, focus, chat, finance   node:sqlite
        ├── automation/*       agents, skills, providers, Ollama, chat engine, packages
        └── learning-workflow / -intel / -images / -agents   document pipeline → files under userData
Data: %APPDATA%\Perflw  (SQLite DBs, learning-files/<account>/..., encrypted session + API keys via safeStorage)
Generated visuals: perflw-sandbox: scheme, iframe sandbox="allow-scripts", no-network CSP
```

### The Tauri shell (ADR-036, branch `feature/tauri`)
The same rules and pages with another shell around them:

```
Page (WebView2)      src/* copied by scripts/tauri-prepare.js into src-tauri/page
   bridge.js         runs src/preload.js as it is; one request = [channel][JSON][bytes] to the command `ask`
   reader.mjs        a worker: src/pdf-reader.js with pdf.js, for the back end
Window (Rust)        src-tauri/app: main.rs (requests, schemes), host.rs (window, dialogs, offline lock), system.rs (Windows)
Rules (QuickJS)      src-tauri/engine: src/main.js and all it needs, unchanged, on a thread of its own
   js/*.js           what Node and Electron would give them: fs, sqlite, crypto, fetch, `electron`
   src/*.rs          what does the work: db, files, secrets, pictures, process, net
```
The rules reach the computer only through the functions in `native.rs`. When a file in `src/` needs something of Node or Electron
that no file used before, it has to be added in `engine/js`; `npm run tauri:test` shows it. `PERFLW_TEST_…` works only in a build
with the feature `test-hooks`.

For speed, `app/build.rs` compiles the rules into the program and `tauri-prepare.js` joins the page into `theme.js`, `all.css` and
`all.js` (each script in a function of its own). After a change in `src/`, run `npm run tauri:prepare` and build again; with `.` as the
argument a build for checks reads the rules from the disk instead.

### Layer rules
- **Domain rules are pure modules** with unit tests: `project-model.js`, `topic-model.js`, `home-layout.js`,
  `chat-render.js`. New business rules go in a pure module first, UI second.
- **Main owns all I/O.** The renderer never touches the file system or network; it calls a channel.
- **Every IPC channel** is registered through `handle()` in `main.js`, which checks the sender and wraps the
  result. Channel names are `area:verb` (`workspace:`, `learning:`, `automation:`, `agents:`, `skills:`,
  `chat:`, `auth:`, `providers:`, `planner:`, `window:`, `app:`). About 120 channels exist today.
- **Every handler re-derives the user** (`requireUser()`) and checks ownership of any id it receives
  (example: `workspace.topicFile(user.id, fileId)` before touching annotation files). Never trust an id from
  the renderer.
- **Inputs from the renderer are normalized in main** (see `cleanAnnotations`): type-check, clamp lengths and
  counts, whitelist enums.

### Security baseline (keep it)
`nodeIntegration:false`, `contextIsolation:true`, `sandbox:true`, window-open denied, navigation blocked,
strict CSP in `index.html`, external links only via `shell.openExternal` after URL parsing. Secrets only via
`safeStorage`. A change that weakens any of these needs an explicit architect review.

## 2. Persistence

- SQLite through `node:sqlite` (`DatabaseSync`), `PRAGMA foreign_keys = ON`.
- **Schema evolution is versioned** (PF-006, ADR-002) through `src/db-migrate.js`:
  `migrate(db, { name, migrations, backup })`. The version is `PRAGMA user_version`; `migrations` is an ordered
  list `{ version, up(db) }` numbered 1, 2, 3, …. Each pending migration runs in its own `BEGIN IMMEDIATE … COMMIT`
  together with the `user_version` update; on error it rolls back and throws a plain-language message.
  `PRAGMA foreign_keys = ON` is set per connection before migrating (it is a no-op inside a transaction).
- **Migration lists**: `WORKSPACE_MIGRATIONS` (`src/workspace.js`) and `ACCOUNT_MIGRATIONS` (`src/auth.js`).
  Version 1 of each is the former startup bootstrap, idempotent, so every pre-PF-006 install (version 0, any
  subset of old columns) reaches the same shape. Workspace v1 includes the tables of the automation modules
  (`createAutomationSchema`, `createSessionSchema`, `createConnectionSchema`); their store constructors no
  longer run DDL. A new schema change is a new numbered migration, never an edit of an applied one. Version 2
  holds the Learning System tables (LS-005), version 3 adds `tasks.started_at` (ADR-013), version 4 adds `events.series_id`
  (ADR-014).
- **Backup**: before the first pending migration on a file that already has tables, a `VACUUM INTO` copy is
  written next to it as `<file>.bak-v<from>-<timestamp>` (written as `.tmp`, checked with `quick_check`, then
  renamed); the newest 3 are kept. A failed backup stops the upgrade before any change. The live file is never
  moved or deleted. A file whose version is newer than the app knows is left untouched.
- Files: write to `<file>.tmp` then `rename` (atomic on the same volume), mode `0o600`. Not every writer does
  this yet (PF-007, ADR-003).

## 3. Testing

| Command | What it proves | Runtime |
|---|---|---|
| `npm test` | Unit tests over pure modules and the stores (`node --test`) | ~100 s |
| `npm run test:electron` | Drives the real app through the UI over the DevTools protocol, with screenshots | minutes |
| `npm run test:projects` | The project page with real keys, mouse, clipboard and a restart | ~15 s |
| `npm run test:calendar` | The calendar with a real mouse and real keys: dragging, repeating, undo, a restart | ~15 s |
| `npm run test:rounds` | Learning with a real mouse and keys: first file, rounds, second try, sprint, Teach it, the AI helpers with a stand-in model | ~20 s |
| `npm run test:lab` | The coding lab, in six parts to run side by side (`node test/lab-smoke.js solve`, `deep`, `project`, `own`, `places`, `looks`): all puzzles solved in the app, stepping through code, an endless loop, the sealed frame, every window size and theme | ~5 min, ~2 min side by side |
| `npm run test:hands` | The hands-on lab, in three parts to run side by side (`node test/hands-smoke.js tasks`, `boards`, `looks`): all tasks solved with a real mouse, boards written, played and kept, every window size and theme | ~1.5 min, ~1 min side by side |
| `npm run test:talk` | Practicing a talk, with a made-up voice from a sound file as the microphone: recorded, measured, played, and the microphone closed after every way out | ~40 s |
| `npm run test:listen` | Reading a lesson aloud, with a stand-in for the Windows voice: what is said, what is marked, when it waits, and that no online voice is used | ~50 s |
| `npm run test:copy` | Saving a copy of all data, taking it back over a restart, changing the password | ~15 s |
| `npm run test:learning`, `test:pdf`, `test:automation` | Feature smoke runs. `test:learning` and `test:pdf` use the same port, so run them one after the other | varies |
| `npm run test:companion` | The companion with a real mouse and real keys: dragging, the bubble and the panel in both window sizes, closing with a press on the page, a to-do, own answers, the AI (a stand-in) with the page and selected text, Chat, a lesson, Settings, Reduce motion | ~50 s |
| `npm run test:offline` | Starts the app, uses it with a stand-in model and reads in Electron's own network log and at the main process that nothing but this computer was reached (ADR-031) | ~15 s |
| `bench:*`, `diag:*` | Quality benchmarks, not pass/fail gates | varies |

Do not pipe a test command into `tail`/`head` when you need its result; the pipe hides the exit code. Use
`cmd > log 2>&1; echo EXIT=$?`.

`test:electron`, `test:projects`, `test:calendar` and `test:rounds` load `test/quiet-window.js` before the app: the test window opens behind the
others, never takes the focus and gets no mouse or keys from the person at the computer, so both can work at the same time.

**Every git worktree runs `npm ci` before `npm run test:electron`.** The main process finds a parent folder's
`node_modules`, but the renderer loads pdf.js by URL from `<app>/node_modules` (`src/learning-pdf.js:23`), so a
worktree without its own install fails in the PDF viewer. Since PF-004 the smoke test stops at start with that
instruction.

**Tauri.** `npm run tauri:prepare`, then in `src-tauri`: `cargo build --release -p perflw -p perflw-engine --features perflw/test-hooks`.
`npm run tauri:test` runs the unit tests inside the engine (all but the six files that need `node:vm`). The smoke tests start whatever
`electron` stands for: put the built `perflw.exe` as `electron.exe` in a folder and name it in `ELECTRON_OVERRIDE_DIST_PATH`.
`node test/tauri-smoke.js` checks what only this shell has, `node test/tauri-smoke.js memory` measures. GitHub Actions does all of
it on Windows for both shells on each push to `feature/tauri`; "installer" in the commit message also builds the installer.
`node test/tauri-weight.js` (Windows) compares start time and memory of both shells in turns, and `node test/speed-bench.js` the time of
each step. `tauri-measure.yml` runs them for a commit with "[measure]" in its message; the checks are then left out unless it also says
"[checks]". `PERFLW_TEST_TIMES=1` prints what the start and each request took.

## 4. Recommended conventions (proposed by Claude A; `CLAUDE.md` §7 is the approved standard)

1. **Correctness first**: a bug fix starts with a failing test that reproduces it.
2. **Pure logic gets unit tests; UI behavior gets a step in `electron-smoke.js`.** A feature is not done
   without both where both apply.
3. **No new runtime dependency** without architect approval (source, version pinned, license, size). Today
   there is exactly one: `pdfjs-dist`.
4. **Data safety**: any schema change is a migration (once PF-006 lands), runs in a transaction, and has a test
   that upgrades an old database. Never drop user data without a backup.
5. **Untrusted input**: renderer arguments, uploaded files, AI output and imported packages are all untrusted.
   Validate in main and size-limit everything.
6. **Small modules**: a new file should stay under ~600 lines. Do not add more to `renderer.js` (120 KB);
   put new features in their own module.
7. **Style**: CommonJS, 2-space indent, single quotes, `const` by default, early returns, comments say *why*.
   User-facing error text is plain language with no internals.

8. **Motion and measured styles** go through `src/motion.js`. The CSP drops `style="…"` in markup without a visible
   error, so markup carries data attributes (`data-pct`, `data-depth`) and `PerflwMotion.fill()` applies them; a unit
   test guards this. Styles that need motion sit under `body.moves`. An entrance that moves the page uses
   `animation-fill-mode: backwards`, because a kept transform shifts fixed layers inside it.
   A change of screen goes through `PerflwMotion.change(update, { kind, parts, lead, box, at })`. `kind` says how the screens relate
   (`down`/`up` in the menu, `next`/`prev` beside it, `in`/`out` one level). Do not write a second kind of page animation. `update`
   runs at once, inside the click, and only then the new screen moves into place with `transform` and `opacity` (ADR-012). While it
   moves, `getBoundingClientRect()` gives the moving place: measure inside `update`, or use `offsetTop`. Only a new color theme
   uses the browser's view transition, because it shows both screens.
   **Speed.** Write a page first and measure it once. Never put a file into the page as a data URL: a picture of the account gets
   an address from `src/pictures.js` in the size it is shown in. Free what a page holds when it is left (`PerflwPdfViewer.sweep()`).
   `npm run bench:speed` shows the time of every click; compare before and after a change to a page.
9. **Look (ADR-009).** Colours, page margins and sizes are tokens in `:root` of `src/styles.css`. A subject or project gets its
   colour from `src/tones.js` (`data-tone="0"` to `"8"`), never from a hex value in a page. Lilac (`--now`) is only for now and
   next, green and red (`--right`, `--wrong`) only for right and wrong. A page has one light button at most.
   **Themes (ADR-011).** `src/theme.js` runs in `<head>` and puts `data-theme` and `data-mode` on `<html>` before the first paint.
   Black is in `styles.css`, the other themes in `themes.css`, and each gives every token a value. A stylesheet uses a token, never
   a color of its own; for a see-through one write `rgb(from var(--text) r g b / .1)`. Only what looks the same in every theme keeps
   its own colors (covers, photos, the white study paper and the marks on it). `test/theme.test.js` checks the tokens, the
   contrast of the pairs that are used, and that no other color slips in.
10. **Words about progress come from pure modules.** `src/cycle-phases.js` turns the 13 stored stages into the four phases and
   their next step; `src/benchmarks.js` turns levels and skill scores into sentences with the limits of `mastery-model.js`.
   `src/benchmark-charts.js` draws them and has no numbers of its own. Reading `journey:evaluation` for display uses `peek`.
11. **Study and tests fill the window** through `body.focus-study` and `body.focus-quiz`; both hide the menu.
12. **Text of a project page (ADR-013).** The text of a block is plain; its formatting is a list of ranges in `data.marks`. Change
   both only through `rich-text.js` and `richOf`/`withRich`/`itemsOf`/`withItems` of `project-model.js`, so ranges move with the
   words. `<pj-line>` is the editable line and answers to `value`, `selectionStart` and `setSelectionRange` like a text field. A
   change made by the app goes through `line.apply()`; the browser keeps only the `inputType` names it knows. Every edit of a page
   goes through `change()` or `structural()` in `projects.js`, which feed the one undo history and the saving. Foreign HTML is only
   read in an inert document (`MD.ready()` and `MD.fromHtml()`) and never put into the page.
   A page of more than 60 blocks is written in parts when it opens; `blockEl()` and any key or press complete it first.
13. **A change on the calendar is one step (ADR-014).** It goes through `save()` in `calendar-edit.js` as `{ put, remove }`: the screen
   changes at once, `workspace:saveEvents` stores it in one transaction, and the opposite step goes into the undo history. Nothing
   else writes `events` from the calendar. Rules about times are in `calendar-model.js`. While something is carried
   (`PerflwCalendarDrag.active()`) nothing may paint Today again.
14. **The sidebar only slides (`src/sidebar.js`).** `.sidebar` is the room it takes; what is seen is `.side-clip`, moved with a
   transform. The page gets its new width once and its parts slide from where they were. Only what is outside `.side-clip` may be a
   drag region of the window, because such a region is not cut off with it.
15. **A learning round is an ordinary practice assessment (ADR-015).** `learning-round-ipc.js` opens it with `config.round`, so its
   answers, reviews and levels go the same way as those of every other test, and the answer key stays in the main process until an
   item is answered. Which questions a round holds, what is next on the path and the days in a row are decided in
   `learning-rounds.js`; questions from a file are written in `question-maker.js`. Both are pure. Lists of tests leave rounds out
   (`isRound` in `learning-quiz.js`). A question made from a file has an id that starts with `mk-` and is the same each time the file
   is read, so deleting one only retires it, or it would come back.
16. **What floats, sounds and falls (ADR-016, ADR-017).** `drift.js` (shapes behind Learning), `sound.js` (clicks and results) and
   `bricks.js` (the daily brick) each have a pure model beside them with the numbers. Pages only call `PerflwDrift.show/wave/flow`,
   `PerflwSound.play(name)` and `PerflwBricks.play({ days, streak, tone, fall })`. Something that never ends must stop when it is covered,
   hidden or behind another window, and moves with `transform` only. A new sound is notes in `sound-model.js`, not a file. Never open an
   `AudioContext` in the page: it stops the window for half a second on a busy computer. Test windows are muted in `main.js`.
17. **A lesson is made each time, only the student's place is kept (ADR-018).** `lesson-maker.js` (pure) turns the text of a file
   (`sectionText` in `learning-intel.js`) into parts and pages; the same file gives the same pages and the same keys. `lesson-ipc.js`
   keeps what the maker cannot know (parts read, page, plain words by a model) in
   `learning-files/<account>/lessons/<subjectId>.json`. Every sentence on a page is the file's own, except the block "In plain words",
   which names the model. Reading writes no answers, so it moves no level, no review and no day. `learning-lesson.js` and
   `learning-round.js` have the same interface, and `player()` in `learning.js` says which of the two is on the screen.
18. **A scene is data, the characters are a kit, and a model only directs (ADR-019).** `lesson-scenes.js` (pure, no model) gives each idea its
   `beats` (who asks what, which blocks of the page answer, which picture, which movement for each character) and a `place`.
   `learning-scenes.js` draws and plays them. The kit: `mascots.js` (Rondo and Strata, drawn from
   *channels*, a few numbers such as lean, arms, look and mouth), `mascot-moves.js` (a movement turns a time into channels, `rest()` is how it
   stands afterwards), `mascot-stage.js` (one clock for all characters; it changes only the attributes that differ and stops when nobody moves,
   ADR-025), `pictograms.js` with `picture-words.js` (which word gets which picture) and `scene-places.js`. With reduced motion only `rest()` is shown. A new movement, picture or place is one entry in its file; `FOR` in `mascot-moves.js` says who may do
   a movement, and `MEANS` which ones a model may choose. What it returns is checked against that list in `learning-coach.js`; a wrong name is dropped
   and the rules' choice stays. Whatever the characters say as a fact is a sentence of the file.
   What a sentence says is drawn too (ADR-026): `concept-drawings.js` (pure) turns a sentence, a section or the years of a file into a small description such as `{ kind: 'cause', from, to }`,
   `concept-art.js` draws it. Main adds it to the answer of `learning:analysis` as `art`; it is not stored. A new kind is one reader there, one entry in `DRAW` here, and its line in `WORTH`.
   For a subject without pictures of its own (ADR-027), `word-drawings.js` (pure) reads a short sentence as who, verb and rest and draws it in boxes, or counts and ranges as dots and a line. `fieldsOf` in `picture-words.js` tells what a file is about, so that a word with two meanings only brings its picture into the right subject.
19. **What moves the window takes every click, whatever lies on top.** `-webkit-app-region: drag` and `no-drag` are added up in the order of
   the document; `z-index` does not count. A bar at the top leaves out the 148 px of the window buttons, and what lies directly in `body` is `no-drag`. A
   test that presses with `el.click()` cannot feel this. `test/page-faults.js` can: `DEAD` lists what cannot be pressed, `BROKEN` lists words
   that break in the middle. Use both in the smoke test of a new page.
20. **Question cards and Benchmarks (ADR-020).** `question-cards.js` turns a stored question into a card and says which cards show; the buttons on
   it are the actions of `learning-quiz.js`. `benchmark-charts.js` draws the stairs, rings, columns and the wall. `isWhole` and `tidy` in
   `question-templates.js` decide which line of a file is a sentence one can ask about.
21. **From a file to a question (ADR-021).** All pure, main process: `question-lexicon.js` (word lists, verbs, opposites), `question-language.js`
   (what one sentence says: a reason, an effect, a case; null when not sure), `question-facts.js` (the usable sentences and words of a file),
   `question-reading.js` (a whole file, read once), `question-kinds.js` (one function per kind of question), `question-maker.js` (which of them,
   in which order). A new kind is one function in `question-kinds.js` and one line in `SHARE`/`WORTH`. `question-plan.js` says what a bank
   lacks per topic and skill (`WANT`), in the page and in the main process. `question-supply.js` is the only place that saves what the
   maker made. `question-lines.js` turns a line of a file into statements (word and meaning, list, step, row of a table, half sentence), `question-lists.js` has
   the kinds of question for them (ADR-028). When a rule changes the questions so much that old ones should go, raise `VERSION` in `question-maker.js`: unused questions of
   an older version are replaced, used, edited and thrown-away ones are left alone. Which sections belong to a topic is asked with
   `topicOf(row, rows)` and `sectionsOf`: the only topic of a file has all of it.
   A PDF is read in `pdf-reader.js` (pdf.js) and `pdf-layout.js` (pure: columns, tables, running heads, cut words, headings). After a change to any of these
   run `npm run bench:pdf`; `-- --why` lists what was missed, `-- --list` every question. Read the questions, not only the numbers. For a fair number on a new
   file add one to `test/fixtures/pdf-bench` that the change was not made for.
   Wrong answers come from `question-rivals.js`, sentences asked from their other side from `question-turns.js` (ADR-029).
   Which reviews are needed and which sentences nobody asked about is `review-queue.js` (ADR-030). A lesson reads a section through `lesson-lines.js`
   and gets its words from `lesson-words.js`. After a change to any of these run `npm run bench:lesson` and `npm run bench:quality`.
22. **What the AI writer may do (ADR-022).** For recognition, recall and understanding `learning-coach.js` asks for a whole question and checks it. For
   application `question-cases.js` asks for a case only; what is asked and all answers come from the file. After a change to a prompt or a check run
   `npm run bench:questions -- --ai qwen2.5:3b` where Ollama is, and read the questions: the count of accepted ones says nothing about their quality.
   A model of 4B or more writes understanding questions whole (`question-draft.js`, examples in `question-models.js`, ADR-032; `npm run bench:writer`).
   `writerModel` in `learning-agents.js` decides which model writes: one that the graphics card cannot take whole only while enough memory is free, and
   `withLarger` in `learning-coach.js` ends it when memory runs low. A check sets the free memory with `test/free-memory.js`.
23. **The study page and its guide (ADR-023).** `viewerView` in `learning.js` draws the page: the file, one row under it (`[data-ann-bar]`, `[data-pdfv-page]`,
   `[data-pdfv-zoom]`, filled by `learning-annotate.js` and `learning-pdf.js`), and the panel of `learning-study.js`. `study-guide.js` (pure) decides what the
   guide says, `learning-guide.js` draws it. `figure(ctx, who, move)` there puts a character on any page of Learning and gives nothing when the pictures are off, so a
   page must read well without it; `greet(root)` lets them wave once. Where a sentence ends is asked in `sentence-ends.js` only. When the reader of files changes
   what it stores, raise `ANALYSIS_VERSION` in `learning-workflow.js`.
24. **Subject colors (ADR-024).** `tones.js` (pure) says which subject has which of the ten tones, `[data-tone="n"]` turns a tone into colors: `--tone` (full), `--tone-ink` (on
   it), `--tone-bg` and `--tone-fg` (soft shade and its text), `--tone-live`. Dark values are in `styles.css`, light ones in `themes.css`; `test/theme.test.js` checks their contrast in every
   theme. Ask `toneOf(id)`, never pick a number. `tile(subject)` is the mark of a subject, `dot(id)` that of a project.
25. **The places of the labs (ADR-041).** `hands-scenes.js` (around the tasks of the hands-on lab), `lab-places.js` (island, printer, who stands on the
   bars; used by `lab-stage.js`) and `talk-class.js` draw and move; the rules stay in `hands-tasks.js`, `lab-puzzles.js` and `talk-model.js`. A place gets the
   arrangement or the step and shows what follows from it. `PerflwMotion.patch(box, html)` brings a drawing to its next state without rebuilding it:
   elements with the same `data-key` or `data-flip` stay, `[data-keep]` and inline styles are left alone.

## 5. Multi-agent workflow

Defined in `CLAUDE.md` §5–6 and the files in `coordination/`. Two additions from experience:

- Capture real exit codes (`cmd > log 2>&1; echo EXIT=$?`); a pipe to `tail` reports success on failure.
- Never use a bare `git stash`: the stash stack is shared by every worktree.
