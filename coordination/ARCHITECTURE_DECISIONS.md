# Perflow — Architecture Decision Records

**Last Updated:** 2026-11-23

---

## 1. Purpose

This document records important architectural and technical decisions made throughout Perflow's development.

Its purpose is to:
- Maintain technical consistency.
- Preserve the reasoning behind decisions.
- Prevent contradictory implementations.
- Help future developers understand the system.
- Track changes in architectural direction.

---

## 2. Decision Status

| Status | Meaning |
|---|---|
| PROPOSED | Suggested but not approved |
| ACCEPTED | Approved for implementation |
| REJECTED | Considered and declined |
| DEPRECATED | Previously accepted but no longer recommended |
| SUPERSEDED | Replaced by a newer decision |

Only accepted decisions should be treated as established architectural rules.

---

## 3. Existing Architecture Baseline

**Status:** Assessed 2026-11-23 by Claude A at commit `e9cc8ae`. This table records **what the code does
today**, not approved decisions. Each row is verified in the source.

| Category | Current Decision |
|---|---|
| Programming language | JavaScript (CommonJS, no TypeScript), HTML, CSS. Node 22. |
| Application framework | Electron 38.8.6 (desktop, Windows x64). **EOL since 2026-03-10** (see ADR-001, proposed). |
| UI architecture | No UI framework. One `src/index.html` loads plain renderer scripts (`renderer.js`, `projects.js`, `learning*.js`, `chat*.js`, `automation.js`, `schedule-blocks.js`, …) that render HTML strings into views. A frameless window with an icon rail, a collapsible sidebar and a main panel. 4 stylesheets. |
| Process model & security | Renderer `sandbox:true`, `contextIsolation:true`, `nodeIntegration:false`; strict CSP; navigation and window-open blocked. `src/preload.js` exposes one API object over `contextBridge`. About 120 IPC channels named `area:verb`, all registered through `handle()` in `src/main.js`, which checks the sender and returns `{ok, value}` / `{ok:false, error}`. Handlers re-derive the user and check ownership. |
| Data persistence | `node:sqlite` (`DatabaseSync`, experimental in Node 22): `accounts.sqlite` (users, sessions) and `workspace.sqlite` (about 25 tables: planner, projects, tasks, events, milestones, goals, learning, focus, chat, automation; finance tables unused). Files (uploads, notes `.md`, annotations, agent and skill packages) under `%APPDATA%\Perflw`. Secrets via Electron `safeStorage`. Schema evolves through `CREATE TABLE IF NOT EXISTS` and column-existence checks, with no version number. |
| State management | Main process: SQLite is the source of truth. Renderer: an in-memory state object in `renderer.js`, refreshed through IPC, with UI preferences in `localStorage` (`perflw*` keys). No state library. |
| Application structure | `src/` flat, with main-side modules (`main`, `auth`, `workspace`, `learning-workflow/-intel/-images/-agents/-import`, `automation/*`) and renderer modules side by side; pure domain modules (`project-model`, `topic-model`, `home-layout`, `chat-render`) shared and unit-tested. |
| Build system | None for code (no bundler or transpiler). Packaging: `scripts/build.js` with `@electron/packager` 18.4.4 → `dist/Perflw-win32-x64`, trimming unused runtime files and pdf.js builds. |
| Testing framework | `node --test` unit tests (13 files, 126 tests); a custom Electron E2E smoke test over DevTools (`test/electron-smoke.js`); feature smokes and quality benchmarks. No CI, no linter. |
| Distribution method | Unpacked folder plus a desktop shortcut (`scripts/setup-windows.ps1`). No installer, auto-update or code signing found. |
| AI integration | Local Ollama by default (chat model plus an OCR model for images); optional OpenAI, Anthropic, Gemini or OpenAI-compatible providers using the user's own key. |
| Dependencies | Runtime: `pdfjs-dist` 5.4.296 (pinned). Dev: `electron` ^38.3.0, `@electron/packager` ^18.3.6. |

Do not invent or prematurely standardize technologies.

---

## 4. Product Architecture Principles

The following are guiding principles rather than fixed technology decisions.

### Modularity
Keep unrelated responsibilities separated into understandable modules.

### Maintainability
Prefer clear implementations over unnecessarily abstract systems.

### Data Integrity
Protect user data and prevent accidental loss or corruption.

### Local-First Consideration
Prioritize a dependable local experience where consistent with the existing product direction.

### User Experience
Technical architecture should support responsive, intuitive, and predictable interactions.

### Extensibility
Allow future features without requiring unnecessary rewrites.

---

## 5. Architecture Decision Record Template

Create a new record for every significant technical decision.

### ADR-XXX — Decision Title

**Date:** YYYY-MM-DD  
**Status:** PROPOSED  
**Author:** Claude A / Claude B / Project Owner  
**Reviewed By:**  
**Related Tasks:** PF-XXX

#### 1. Context

What problem or requirement prompted this decision?

#### 2. Problem

What needs to be resolved?

#### 3. Options Considered

**Option A**
- Advantages:
- Disadvantages:

**Option B**
- Advantages:
- Disadvantages:

**Option C**
- Advantages:
- Disadvantages:

#### 4. Decision

What approach was selected?

#### 5. Reasoning

Why was this option selected over the alternatives?

#### 6. Consequences

Positive consequences:
- 

Trade-offs:
- 

Potential risks:
- 

#### 7. Implementation Requirements

- [ ] Required changes identified.
- [ ] Relevant agents informed.
- [ ] Implementation completed.
- [ ] Tests completed.
- [ ] Documentation updated.

#### 8. Approval

**Project Owner Approval:** Pending  
**Final Status:** PROPOSED

---

## 6. Approved Decisions

Accepted in principle by the project owner on 2026-11-23 (full text stays in §7 under each ADR):

| ADR | Decision | Owner decision |
|---|---|---|
| ADR-002 | Versioned, transactional migrations with backup; mandatory gate before Learning System tables | D1 |
| ADR-003 (amended) | Safe user-data file I/O: atomic write with bounded retry; busy reads throw, never "empty"; corrupt JSON moved aside | Owner in chat, 2026-11-23 (fully ACCEPTED) |
| ADR-006 | Evidence-based mastery replaces manual mastery %; historical values preserved; thresholds configurable initial defaults | D2, D4 |
| ADR-007 | AI is optional; AI output provisional, validated (code-computed scores) and attributed; AI questions in practice at once, human review before pre-tests/finals | D3; remainder owner 2026-11-23 (ACCEPTED; relayed) |
| — (roadmap) | First Learning milestone = offline walking skeleton (M-L1) | D5 |
| ADR-004 | Learning data in SQLite as additive migration 2; note bodies stay Markdown | Owner, 2026-11-23 (ACCEPTED; relayed by the desktop orchestrator session) |
| ADR-005 | Learning module boundaries (pure models, one store, coach, thin handlers); one-object IPC arguments | Owner, 2026-11-23 (ACCEPTED; relayed) |
| ADR-008 | Study sessions are focus entries; scheduled learning = calendar events + `learning_schedule` link | Owner, 2026-11-23 (ACCEPTED; relayed) |

Still PROPOSED: ADR-001.

---

## 7. Proposed Decisions

Record decisions currently being evaluated.

Do not implement major proposed changes until they are approved.

### ADR-001 — Upgrade Electron off the end-of-life 38.x line

**Date:** 2026-11-23  
**Status:** PROPOSED  
**Author:** Claude A  
**Reviewed By:**  
**Related Tasks:** PF-005

- **Context**: the installed Electron is 38.8.6, the last 38.x release (2026-03-10), which is now end-of-support
  (Electron schedule; the v38.8.6 notes carry an end-of-support warning). Electron supports the latest 3 majors.
  The app opens untrusted PDFs, Office files and AI output in Chromium.
- **Options**: (A) move to the newest supported major; (B) move to the oldest supported major, with fewer changes
  but a shorter support window; (C) stay on 38, which is not acceptable for a product handling untrusted
  content.
- **Recommendation**: A, after PF-004 restores the E2E net. Check `node:sqlite` API changes in the newer
  bundled Node, the pdf.js worker loading, `@electron/packager` compatibility, and the custom protocol schemes.
- **Risks**: `node:sqlite` behavior changes; the Chromium rendering changes the smoke screenshots.
- **Approval**: Project Owner: Pending.

### ADR-002 — Versioned, transactional schema migrations

**Date:** 2026-11-23  
**Status:** PROPOSED  
**Author:** Claude A  
**Related Tasks:** PF-006

- **Context**: `src/workspace.js` and `src/auth.js` evolve the schema through column-existence checks, with no
  version and no backup. One table rebuild (`planner_items`, `src/workspace.js:139-153`) runs as a single
  `exec('BEGIN;…COMMIT;')`, so an error mid-way leaves the transaction open.
- **Options**: (A) `PRAGMA user_version` plus an ordered migration list, each migration in
  `BEGIN IMMEDIATE…COMMIT` with `ROLLBACK`, and a DB file copy before the first pending migration; (B) keep the
  ad hoc checks and only wrap the rebuild in try/rollback; (C) adopt a migration library, which would be a new
  dependency.
- **Recommendation**: A, with no new dependency. Version 1 equals today's schema and is idempotent, so
  existing installs pass through unchanged.
- **Note (2026-11-23, HO-013):** a database with a newer `user_version` than the app knows is opened as is. This is safe
  only while every migration is additive (ADR-004). A future migration that is not purely additive must also make
  older app versions refuse the file (e.g. a minimum-version marker checked before migrating).
- **Approval**: Project Owner: **ACCEPTED in principle 2026-11-23** (decision D1). Mandatory gate before any
  Learning System table (gate G1). Implementation: PF-006.

### ADR-003 — One atomic-write helper for user-data files

**Date:** 2026-11-23  
**Status:** PROPOSED  
**Author:** Claude A  
**Related Tasks:** PF-007

- **Context**: writers differ. Some write a temp file and rename it, with `0o600`; `agents.json` is written in
  place (`src/learning-agents.js:283`); annotations skip the file mode (`src/main.js:481`).
- **Recommendation**: a single `writeFileAtomic(file, data, { mode = 0o600 })` (temp file in the same folder,
  then rename), used for every user-data write.
- **Amendment 2026-11-23 (after PF-004)**: Claude B reproduced on Windows that `renameSync` onto a file another
  process holds open throws `EPERM`, and `readFileSync` under an exclusive handle throws `EBUSY`
  (`test/learning-state-io.test.js`, independently re-run by Claude A: both reproduce). Worse than a failed write:
  `readJson` (`src/learning-workflow.js:59`) turns **any** read error into "empty", and the next save overwrites the
  file. The same read-swallow-then-write pattern exists for learning preferences (`learning-workflow.js:499-510`)
  and the learning-agent registry (`src/learning-agents.js:279-374`, which also writes in place). The decision is
  therefore widened to **two** helpers in one module (e.g. `src/safe-file.js`):
  1. `writeFileAtomic(file, data, { mode = 0o600 })`: temp file in the same folder → `renameSync`; on
     `EPERM`/`EBUSY`/`EACCES` retry with bounded backoff (total wait ≤ ~500 ms, synchronous, because the callers
     rely on no `await` between read and write); on final failure delete the temp file and throw a plain-language
     error.
  2. `readJsonFile(file, fallback)`: `ENOENT` → fallback; `EBUSY`/`EPERM`/`EACCES` → same bounded retry, then
     **throw** (never return the fallback); invalid JSON → move the file aside to `<name>.corrupt-<timestamp>` and
     return the fallback, so nothing is silently overwritten.
  3. Callers doing read-modify-write must not write when the read threw.
  4. When a status cannot be persisted (the workflow's "failed" save), the status is still kept in memory and
     emitted, so the UI never waits forever.
- **Trade-off**: a synchronous retry can block the main process for up to ~0.5 s in the rare held-file case;
  accepted over making the state code async.
- **Approval**: Project Owner: **ACCEPTED** (as amended), approved by the project owner in chat on 2026-11-23.
  Implementation: PF-007.

### ADR-004 — Learning System data lives in SQLite (additive migration 2), note bodies stay Markdown

**Date:** 2026-11-23 · **Status:** ACCEPTED (owner, 2026-11-23) · **Author:** Claude A · **Related:** LS-005, LS-006, spec §6

- **Context**: no assessment, journey or session data exists. Learning today mixes SQLite (subjects, topics,
  files) and JSON/Markdown files (analysis, saved notes in `intel/<subjectId>/state.json`).
- **Options**: (A) new SQLite tables for journeys, questions, assessments, items, answers, sessions, materials,
  schedule links, review boxes; Markdown files only for note bodies; (B) extend the per-subject JSON files;
  (C) one generic JSON "learning_records" table.
- **Decision (proposed)**: A. Mastery needs queries across topics, kinds and time, with foreign keys and cascades;
  JSON files cannot do that safely, and a generic table loses constraints.
- **Constraints**: purely additive (`CREATE TABLE`/`INDEX` only, no change to existing tables) as **migration 2**
  of PF-006/ADR-002; upgrade test from a v1 fixture. Fallback only if ADR-002 is rejected: `IF NOT EXISTS` for these
  additive tables. No mastery table: mastery is computed (ADR-006).
- **Note (2026-11-23, within the accepted scope):** owner decisions D8/D10 add `assessments.attempt`,
  `assessments.retake_of` and `learning_materials.parent_material_id` + kind `side_note_ai` to migration 2; D13 adds
  `learning_sessions.visited`. Still
  `CREATE TABLE` only; no existing table changes. Spec §6.2.
- **Approval**: Project Owner: ACCEPTED 2026-11-23 (owner decision relayed by the desktop orchestrator session).

### ADR-005 — Learning module boundaries and object-argument IPC

**Date:** 2026-11-23 · **Status:** ACCEPTED (owner, 2026-11-23) · **Author:** Claude A · **Related:** LS-002–LS-007, spec §6.1, §6.3

- **Context**: existing channels use long positional arguments (`workspace:createTask` 12, `createEvent` 10;
  `src/preload.js:60,64`); renderer files are already large (R7).
- **Decision (proposed)**: rules in pure modules (`assessment-model`, `mastery-model`, `learning-insight`, same
  dual-load pattern as `topic-model.js`); all SQL in one `learning-store.js`; AI jobs in `learning-coach.js` via
  `ecosystem.runAgent`; thin handlers in `main.js`; new renderer modules per screen. Every new channel takes **one
  object argument**. Answer keys are never sent to the renderer for an in-progress diagnostic/final.
- **Trade-off**: new channels differ in style from old ones; old ones are not rewritten (CLAUDE.md §7).
- **Approval**: Project Owner: ACCEPTED 2026-11-23 (owner decision relayed by the desktop orchestrator session).

### ADR-006 — Evidence-based mastery replaces the manual subject mastery %

**Date:** 2026-11-23 · **Status:** PROPOSED · **Author:** Claude A · **Related:** LS-003, LS-025, spec §5

- **Context**: `subjects.mastery` and `subjects.minutes` are typed by the student (`src/learning.js:830-834`) and
  shown as "N% mastery". The brief forbids mastery without assessment evidence.
- **Decision (proposed)**: topic-level levels (Not assessed / Emerging / Developing / Proficient / Mastered)
  computed by a pure function from graded answers with documented weights and thresholds (spec §5.4);
  recognition-only evidence capped at Developing; Mastered needs a final exam and a delayed retention check. Subject
  summary = "n of m topics Proficient+", never an averaged %. Time = sum of learning focus entries.
- **Migration**: columns and values kept (no destructive change); the old value is shown read-only as a labelled
  self-estimate and never used in calculations (spec §5.5); edit fields removed in LS-025.
- **Configurability (D4)**: all weights and thresholds in one versioned `DEFAULT_MASTERY_CONFIG`; functions accept
  an override; results record `configVersion`; values are initial defaults to validate through use.
- **Approval**: Project Owner: **ACCEPTED in principle 2026-11-23** (decisions D2 and D4).

### ADR-007 — AI is optional; AI output is provisional, validated and attributed

**Date:** 2026-11-23 · **Status:** ACCEPTED (owner, 2026-11-23) · **Author:** Claude A · **Related:** LS-015–LS-019, LS-032, spec §4.4, §6.4, §6.6

- **Decision (proposed)**: every stage works without a model (manual + template questions, deterministic grading,
  rubric self-grading, deterministic targeted notes). AI questions must pass `validateQuestion` and cite a source
  chunk from their input; AI grades return per-criterion verdicts as JSON and **code computes the score**; grades
  are `provisional` until the student accepts or adjusts them; low-confidence grades don't count toward mastery.
  Every AI artifact stores provider, model, agent, prompt version and time, and shows an "AI" chip.
- **D3 (accepted)**: generated questions are usable immediately in practice; they need human review
  (`review:'approved'`) before appearing in pre-tests, final exams or retention checks.
- **Approval**: Project Owner: **D3 ACCEPTED in principle 2026-11-23**; D5 (offline walking skeleton first) accepted
  and consistent with this ADR. The rest of the ADR (validation, code-computed scores, provenance): **ACCEPTED
  2026-11-23** (owner chose "Accept" in the desktop orchestrator session's question dialog).

### ADR-008 — Study sessions are focus entries; scheduled learning is calendar events plus a link table

**Date:** 2026-11-23 · **Status:** ACCEPTED (owner, 2026-11-23) · **Author:** Claude A · **Related:** LS-012, LS-026, spec §7

- **Context**: `focus_entries`/`active_timers` and `events` already exist and are shown in the calendar and timer.
- **Decision (proposed)**: a study session runs the existing timer with `source:'learning'` and links its
  `focus_entry_id`; scheduled sessions/checks are ordinary `events` rows plus a `learning_schedule` link
  (`event_id` FK CASCADE). Existing tables are not altered. Avoids a parallel time-tracking or calendar system.
- **Approval**: Project Owner: ACCEPTED 2026-11-23 (owner decision relayed by the desktop orchestrator session).

---

### ADR-009 — One black look, one menu, and the learning cycle shown as four phases

**Date:** 2026-12-23 · **Status:** Direction ACCEPTED (owner, 2026-12-23); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-054, ADR-006

- **Context**: the owner asked for a better and cleaner UI. Three directions were drawn. The owner chose the black one with parts
  of the light one (the day as a line of time, the week as rows), asked for study, quiz and benchmark screens, and then chose
  "Build it" for the combined design.
- **Decision**: near-black surfaces without nested boxes; the icon rail and the sidebar become one menu with Today, Calendar,
  Learning, Projects, Chat and Automate; one accent (lilac) for now and next; one colour per subject or project from
  `src/tones.js`; study and tests fill the window.
- **Learning**: the 13 stages stay in the database unchanged. The screen shows four phases (`src/cycle-phases.js`). The gauge and
  the score ring are replaced by Benchmarks: per topic, pre-test against now against what Proficient needs. No single score for a
  subject, as ADR-006 says.
- **Not changed**: data model, IPC rules, mastery model, exam rules, keyboard paths, offline behaviour. One read-only channel was
  added (`learning:mistakes`).
- **Consequences**: Activities and Analytics stay unreachable from the menu, as before (PF-019 is still the owner's decision).

### ADR-010 — One page for time, and one way to move between screens

**Date:** 2026-12-23 · **Status:** Direction ACCEPTED (owner, 2026-12-23); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-055, amends ADR-009 (menu)

- **Context**: after trying the black design the owner asked that Today and Calendar be one page, that the app be less complex, and
  that pages and features get proper transitions.
- **Decision, time**: `home` (Today) is the only page for time and shows a day, a week or a month (`prefs.range`). The `calendar`
  view, the plan panel, the vertical hour grid, the day strip and the flags are removed. Time always runs from left to right. A
  schedule is a block, a to-do with a time is a dot, and the whole list of to-dos stands only on its day.
- **Decision, motion**: every change of screen uses the browser's View Transition API through `PerflwMotion.change()`. Reasons: old
  and new screen can move together without two live copies of a page, a name or a surface can travel from one screen to the other,
  and nothing in the page has to wait for the motion. The earlier page animations and the cloned project page are removed.
- **Alternatives**: keeping two pages with a shared component (still two places for one question); an animation library (a new
  dependency for what Chromium has).
- **Compatibility**: no data or IPC change. A saved `calendar` page or calendar view opens Today.
- **Consequences**: the app relies on Chromium 125 or newer for transition types (Electron 38 has 140). Without it, or with reduced
  motion, screens change at once.

### ADR-011 — Color themes are sets of tokens

**Date:** 2026-12-25 · **Status:** Direction ACCEPTED (owner, 2026-12-25); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-056, extends ADR-009

- **Context**: the owner asked for a switch of color theme in Settings. The black design had about 150 colors written into the
  stylesheets beside its tokens.
- **Decision**: a theme is one block of token values, chosen by `data-theme` on `<html>`. There are five: Black (default), Midnight and
  Forest are dark, Daylight and Paper are light. `data-mode` (`dark`, `light`) is for the few rules that depend on it. The choice is
  a preference of this computer (`perflw-ui-v2`, `theme`), like the other view settings, and is applied before the first paint.
- **Rules that hold in every theme**: `--now` only for now and next (and one half of the logo), green and red only for right and wrong, text at WCAG AA contrast.
- **Alternatives**: following the system's light or dark setting (the owner asked for a switch; it can be added as a sixth choice);
  free color pickers (most choices would be hard to read).
- **Compatibility**: no data change. One new IPC channel, `window:mode`, sets the window's background color. An unknown saved theme opens Black.
- **Consequences**: a new color needs a token with a value in all five themes, and a test enforces it.

### ADR-012 — The page changes first and moves after; pictures have an address

**Date:** 2026-12-25 · **Status:** Direction ACCEPTED (owner, 2026-12-25: "its currently laggy"); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-057, amends ADR-010 (motion)

- **Context**: the owner found the app laggy. Measured on the owner's computer, a click waited 74 to 171 ms for the new page with
  motion on and 12 to 45 ms with motion off. A view transition takes a picture of the old screen before the page may change, and
  restyles the document. Beside that, every photo went into the page as a data URL of up to 7 MB and was decoded in full each time
  the page was written.
- **Decision, motion**: `PerflwMotion.change()` changes the page inside the click and then animates the new, live elements with
  `transform` and `opacity` only. The meaning of the movements (ADR-010) stays: menu up and down, sideways, one level in or out, a
  name or a surface that travels. The old screen is no longer shown while the new one comes in. A color theme keeps the view
  transition, because its circle needs both screens and it is a rare action.
- **Decision, pictures**: `perflw-image://p/<file>?w=<size>` replaces the data URL. The main process answers for the signed-in
  account only and keeps a smaller copy in `profiles/<user>/small`, made on first use. The CSP allows the scheme for images only.
- **Alternatives**: shorter view transitions (the wait is before the motion, so it stays); no motion (the owner asked for
  transitions); thumbnails in the database (a migration for something that can be made again at any time).
- **Compatibility**: no change to the databases. The stored pictures stay as they are; the folder `small` can be deleted at any time.
- **Consequences**: clicks and drags hit the real page while it moves, so nothing has to pass them on. Code that measures the page
  while it moves gets the moving place (see `docs/ARCHITECTURE.md`, item 8).

### ADR-013 — A project page writes like a document and plans like a student

**Date:** 2026-12-25 · **Status:** Direction ACCEPTED (owner, 2026-12-25: "enhance the project page as if it we're better than notion"); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-058, PF-027

- **Context**: the editor had plain text only, lists without levels, no paste with structure, and one task list. Copying every
  feature of a general tool would work against "less complex". What such a tool cannot know without setup is the student's own
  time: the deadline, the schedules and the subjects are already in Perflow.
- **Decision, writing**: formatting is a list of ranges beside the plain text (`data.marks`), list levels are `data.levels`. Each
  line is one `<pj-line contenteditable="plaintext-only">`; the page keeps its own history and stays the source of truth.
- **Decision, views**: Page, Board and Timeline show the same task rows. There is nothing to set up, and no new kind of record.
  `tasks.started_at` (migration 3) makes the stage Doing.
- **Decision, time**: the page proposes; nothing is planned until the person presses the button, and one Undo takes it back.
- **Alternatives**: an editor library (a large dependency, and its own document model beside ours); one editable area for the whole
  page (the browser would own the structure); Markdown as the stored text (search, older versions and the cards would show signs);
  custom database views (setup work, the opposite of what was asked).
- **Compatibility**: an older version of the app reads the text of the new pages and ignores the ranges. But a database at version 3
  is refused by a version of the app that knows only version 2; the backup `workspace.sqlite.bak-v2-…` is made before the change.
- **Consequences**: text fields inside a block (code, table cells, body of a toggle) stay plain. Links lead to the web, a project or a
  subject only. A list has five levels at most.

### ADR-014 — Every change on the calendar is one step that can be undone; repeating schedules are ordinary rows

**Date:** 2026-12-25 · **Status:** Direction ACCEPTED (owner, 2026-12-25: "make calendar more functional flexible, move-able and drag-able schedule to move it or create"); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-059, PF-028, PF-029

- **Context**: schedules could be drawn and edited in a panel, but not moved. Dragging is quick, so it also goes wrong quickly, and a
  question before every change would take that speed away.
- **Decision, steps**: every change is `{ put, remove }`. The screen changes at once, one transaction stores it
  (`workspace:saveEvents`), and its opposite goes into a history for Ctrl+Z. Deleting no longer asks; its message has *Undo*. If
  saving fails, the screen goes back and says why.
- **Decision, repeating**: a schedule that repeats is stored as one row for every time, up to 200, with a common `events.series_id`
  (migration 4). A change is for one row; the message or the panel extends it to the later ones or to all.
- **Decision, dragging**: pointer events and no drag library. What is held is drawn once for each frame and nothing is saved before
  the drop.
- **Alternatives**: a stored rule with exceptions (RFC 5545) needs a second way to read events in Today, the project page, the
  learning schedule and the free times, for schedules that rarely pass 200 times; a calendar library brings its own look and
  storage; asking "this one or all?" in the middle of every drag.
- **Compatibility**: older versions of the app refuse a database at version 4. The backup `workspace.sqlite.bak-v3-…` is made before
  the change. `events.theme` can now be `tone-1` to `tone-8`, a color that was picked by hand.
- **Consequences**: a repeating schedule always has an end date. The undo history ends when the app closes. A study session that was
  deleted by mistake gets its link to the subject back only in the same run of the app.

### ADR-015 — Learning is a path of short rounds; questions come from the student's file first, AI adds to them

**Date:** 2026-12-25 · **Status:** Direction ACCEPTED (owner, 2026-12-25: "redone the learning feature, remake it, make it simple, and something that works and fun", and "recycle our ai's and agentic features toward the learning"); implementation SUBMITTED, not reviewed · **Author:** Claude · **Related:** HO-060, PF-030, PF-031, ADR-005, ADR-006

- **Context**: Learning had a preview panel, a cycle with phases, a question bank, a pre-test, practice and an exam. Before the first
  question a student had to write or approve questions, start a cycle and choose a test. Without a local AI model there was close to
  nothing to answer.
- **Decision, one thing to press**: every page of Learning offers the next round. The app chooses it: reviews that are due, then the
  topic that is begun, then the next one on the path. The learning cycle starts by itself with the first round.
- **Decision, questions without AI**: `question-maker.js` writes questions from the sentences of the file. The right answer is always
  what the file says, and the wrong choices are other words of the same file. It is deterministic, with no model, network or clock.
- **Decision, the AI keeps its place**: the agents and skills are unchanged and are used where they help: *Explain it* after a wrong answer,
  *Compare* in Teach it, the Question Writer for more questions, and the Document Analyzer and Subject Assistant on the study
  page as before. Each has a way to go on without a model.
- **Decision, no second record of learning**: a round is a practice assessment. Levels keep the rules of `mastery-model.js`; choosing
  among given answers alone still never reaches Proficient. There are no points, lives or leagues.
- **Kept**: subjects, files, questions, reviews, scores, the pre-test, practice, the final exam, Benchmarks. The four phases moved to
  Benchmarks. Only the preview panel is gone.
- **Alternatives**: a separate game with its own points (two truths about what a student knows); questions from AI only (does not work
  on a computer without a model, and every question needs a review first); flash cards only (recognition, which the mastery rules cap).
- **Compatibility**: no migration. A round is a row that older versions read as a practice test.
- **Consequences**: made questions ask what the file says, not what it implies. Files without full sentences (a scan, a deck of
  pictures) give none until the Image Reader has read them, and such a topic is not offered as the next round. The writer is tuned to
  English sentences.

### ADR-016 — Shapes and sounds answer the student, are made in code, and stop when nobody needs them

**Status:** Accepted by the owner's request of 2026-12-25 · **Branch:** `feature/black-redesign` · **Tasks:** PF-032, PF-033

**Owner's words:** "abstract moving shapes that are a bit offset color from the background that hovering like they are on the space, with
interaction they get a bump or sped up, a slight wave or change of color towards the interaction", and "add sfx interaction, victory,
lose, neutral flow like clicking or interacting with buttons".

**Decision**
- The shapes lie behind Learning and its rounds only, not behind Today or Projects, where text and time come first. This is our reading
  of the request; the picture that came with it shows Learning.
- `drift-model.js` decides how they move and is pure. `drift.js` draws them as about ten elements that are moved with `transform` only:
  20 frames a second while they float, 60 for a moment after a touch. Nothing runs while a test or the notes cover them, while the window
  is hidden or not in front, or with Reduce motion. Benchmarks, the question bank and the schedule lie over the subject page but have no
  background: the shapes go on behind them and are never cut at an edge that cannot be seen (2026-12-26, owner report). When frames come much too late six times in a row, they rest for 12 seconds.
- A wrong answer sends a light-red wave from the chosen tile, a right one a green wave, everything else the color of the subject. "I
  don't know" is not wrong and gets no red. Red and green keep their one meaning (ADR-009).
- Sounds are notes in `sound-model.js` (pure). `sound.js` makes every sound once, a moment after the app has opened, with an
  `OfflineAudioContext`, keeps it as a short recording in memory (20 takes, 2.7 MB) and plays it with a media element. No sound files, no
  license, no network. One listener gives every button its quiet click; a place with its own sound calls `PerflwSound.play()`.
- The page never opens an `AudioContext`. The first version did, and on the owner's computer the first click then held up the whole
  window for 496 to 569 ms, also when the computer was calm.
- Settings, Sounds: Off, Quiet, Normal. Normal is the default because the owner asked for the sounds.

**Alternatives:** a canvas or WebGL scene (redraws the window all the time), CSS animations without a model (cannot be pushed), recorded
sound files (size and licenses), a live `AudioContext` (stops the window when it opens the sound card), a hidden window only for sound
(another process of about 50 MB).

**Consequences:** a page that wants the shapes calls `PerflwDrift.show(true, tone)` and has no background of its own. Text over a shape
must stay readable; `test/theme.test.js` checks it in all five themes.

### ADR-017 — Brick by brick: one brick for every day with learning, and a brick stays

**Status:** Accepted by the owner's request of 2026-12-25 · **Branch:** `feature/black-redesign` · **Task:** PF-034

**Owner's words:** "it happens when you do a daily streak, it drops a brick from the top [...] it hits its side bricks which is a perfect
placement and a word appear 'You built this brick by brick' just a clean minimalist animation big that covers the entire screen".

**Decision**
- The first round of a day lays one brick, right after the result of that round. It is shown once a day.
- The wall counts days with learning, not days in a row. A missed day takes no brick away; only the number of days in a row starts again.
  A wall that falls down would punish the student for one bad day.
- Nothing new is stored: the days come from the answers that are saved anyway. Only "shown today" is kept in `localStorage`.
- A click or a key shows the finished wall at once, the next one closes it, so the reward never holds anybody up. With Reduce motion
  only the finished wall is shown.
- **Changed by the owner on 2026-12-25** ("Only after the daily quizz streak [...] zoomed in like this, this should be its default size we
  still keep the left sidebar panel just the center panel gets the animation"): the brick is 45% as wide as the page, in the middle, with
  its neighbours cut by the edges (`zoom()`, measured from the owner's picture). It fills the page beside the sidebar and no longer the
  window. The last page of a round shows the sidebar again, so nothing jumps when the brick comes. A click in the sidebar ends it.
- A brick falls only after the first round of a day. "See your wall" on the Learning page lets nothing fall: the view steps back from the
  newest brick until the whole wall is seen (`wall()`).
- Places of the bricks are in `bricks-model.js` (pure); the newest brick is always whole on the page.

**Consequences:** days are counted over ten years of answers in place of 400 days.

### ADR-018 — A file becomes a lesson: short pages to learn from, before the round asks

**Status:** Accepted by the owner's request of 2026-12-25 · **Branch:** `feature/black-redesign` · **Task:** PF-036

**Owner's words:** "I was thinking of the study area to be something we could upload a topic and it turns into a learn-able page like similar
to this one, but ofc the format is ours I just want ours to feel like a real learning app for the learning page feature". Two study apps of
the owner (law and color) came with it as examples of the feel.

**Decision**
- *Learn* comes before *Play*. A new topic with a file offers its lesson first, then a round about the part that was read, then the next
  part. A topic that was played before stays as it was; its lesson can be opened at any time.
- The pages are made without a model, from the file's own sentences (`lesson-maker.js`). So a lesson works offline, opens at once, and says
  nothing that is not in the file. What a sentence is (a meaning, a reason, steps, an example, a warning) decides how the page looks.
- One idea on a page, a small game after every two or three ideas, never two quick games in a row, "say it back" at the end. A part has at
  most seven ideas; the maker aims at five.
- Nothing in a lesson is counted: a wrong tap says so and the student goes on. Levels, reviews, days and bricks come from rounds only.
- When a model is on, the Subject Assistant adds "In plain words" under the file's own words, with its name. It is asked for the idea on
  the screen and one ahead, checked in code (no new numbers, words in common with the text), and kept.
- The design is Perflw's own (colors of the subject, round player's frame, tokens of all five themes). Nothing was copied from the examples.

**Alternatives:** pages written by a model (needs a model, slow on the owner's computer, can say wrong things); one long scrolling page
(the owner's examples show one step at a time).

**Consequences:** a file that is only pictures has no lesson and says so. How good a page is depends on how the file is written: a list of
key words gives lists, whole sentences give explanations.

### ADR-019 — Two characters act a lesson out; the app draws, the rules or a model direct

**Status:** Accepted by the owner's requests of 2026-12-25 · **Branch:** `feature/black-redesign` · **Task:** PF-037

**Owner's words:** "are we able to put a real senarious or visuals for learning like a person in drawn or a mascot interacting with another
mascot for learnings, represents visual learning cater experience to help visually prefered people"; the owner picked "Shape friends" from the
looks shown; then "we should do assets and movement for these mascots" and "that directing is its only work left then we load those movements
and motion animation".

**Decision**
- Each idea of a lesson is a scene of a few beats. The round character asks, the tall one answers. The answer is always a sentence of the
  student's file; the question is made by rules from what kind of sentence it is. A scene needs no model and works offline.
- Everything on the stage is our own kit: 68 pictures, two characters with 21 movements, 8 places, hats. No image model and no library.
- A model, when one is on, only directs. In the same call as the plain words it chooses a movement for each line from the names of the kit, and
  the app checks each name. The rules keep the lines whose movement is clear (a warning, an example, a reason, steps) and choose the place.
- "It is like ..." is gone from "In plain words" (ADR-018): a comparison cannot be checked against the file, and one was wrong. A sentence
  with a number that the file does not have, or gives as "around", is dropped too.
- Pictures can be switched off (`P`, *Settings*); then a lesson looks as in ADR-018. Reduce motion shows every beat standing still.
- Nothing moves all the time except a blink every few seconds.

**Why the model does nothing more:** trials on the owner's computer with the installed small model (qwen2.5, 3B). As a writer of scenes it had
the right form with a wrong fact in it, and took 53 seconds. As a writer of questions from daily life it told of a bike in the rain and
asked what happened in 1764. As a set designer it put a market in a living room. Choosing a movement for a line is what it does well, in
about 3 seconds for an idea (`npm run bench:director`). A wrong movement looks odd at worst, a wrong fact is learned.

**Alternatives:** pictures by an image model (none is installed, slow, different every time); a model that writes the scene (see above); a video
or an animation library (weight, and no way to act out a file it has never seen).

**Consequences:** a sentence without a picture word gets none, which is better than a wrong one. A new subject may need new pictures or words
in `picture-words.js`.

### ADR-020 — Questions are cards with a pocket, Benchmarks is a staircase

**Status:** Accepted by the owner's request of 2026-12-25 · **Branch:** `fix/window-buttons` · **Task:** PF-039

**Owner's words:** "we need better design ui/ux on the benchmarks. question bank format desing should look like question pocjkts having its own
like box with question and correct answers"

**Decision**
- **Question bank.** Every question is a box of its own. On its face stand the kind, how hard it is, the question and the answers to choose
  from. At the bottom is a pocket, and the right answer stands in it on a green slip. "Hide answers" pushes every slip into its pocket, and a
  press on a pocket gives one back, so the bank can be used to test oneself. The pocket also holds the buttons of the question. Cards stand
  under the name of their topic. The rarely used ways to add questions are behind "More ways to add".
- **Benchmarks.** The page had four charts to read. Now the level of a topic is a staircase of four steps: the round character stands on the
  step of today and walks up to it, a flag marks the next goal, the step of the pre-test says so. The four skills are rings, with a mark for what
  Proficient needs. The tests stay columns. The final exam is a wall with a brick for every approved question. A list of topics to choose
  from shows only when there is more than one.
- The rules of before hold: no single score for a subject, each chart also says its values in words, green and red mean only right and
  wrong, the accent marks only what is on now or needed next, one light button per page.
- The step Prove and the box Final exam say the same: with fewer approved questions than the exam needs, Prove names the number that is
  missing instead of "The final exam is open".

**Alternatives:** a table of questions (what it was: long rows, the answer hard to find); cards that turn over (the answer needs a press for
each question, and motion for reading a list); one dot plot for all topics (what it was: correct, but nobody reads it at a glance).

**Consequences:** `question-cards.js` and `question-cards.css`, `benchmarks.css` are new; `levelPlot` is gone from `benchmark-charts.js`. The
characters of ADR-019 are used outside lessons for the first time, through the same drawing and movements.

### ADR-021 — The question maker reads what a sentence says, and a bank is filled by skill

**Status:** Accepted by the owner's request of 2026-12-25 · **Branch:** `feature/question-maker` · **Tasks:** PF-040, PF-041, PF-042

**Owner's words:** "we need better enhanced question maker, we need to enhance our benchmarks when it comes to making the question banks"

**What was wrong.** On four sample files the maker gave 21 questions, 16 of them true or false, 13 of those the sentence of the file as it is. There were
no application questions, and "explain it" was the only kind for understanding. A topic needs understanding answers to become Proficient, so it could not
get there, and nothing on the page said why. A file with a title slide of the same name as its topic gave the questions of that slide only.

**Decision**
- **The maker reads a sentence before it asks.** Rules find a reason ("because", "so"), an effect ("when …"), what something does, a case of an idea, a
  claim, a definition. Each gives its own kind of question. The right answer is still the file's own words. Wrong ones are the right one turned into its
  opposite, or what the file says about something else. A rule that is not sure gives nothing.
- **A topic wants 2 recognition, 4 recall, 4 understanding and 2 application questions**, the final exam 50 in all. Benchmarks and the question bank
  show this as slots, and one button fills them: from the files first, then with the AI writer. The AI writer's questions wait for the student's check (ADR-007).
- **The AI writer gets one skill at a time.** Application has a prompt of its own that asks for a new everyday case. Code checks that a
  case is new and that an understanding question asks for a reason. A choice is answered blind twice, the second time with its options turned around.
- **Better questions replace unused ones.** Questions of the first version that were never in a test, never edited and never thrown away are
  replaced by at least as many new ones when the bank is read. Everything else stays as it is.
- **The only topic of a file has all of the file**, whatever its slides are called.

**Alternatives:** let the model write everything (slow, needs Ollama, and a small model gets facts wrong when it writes freely); a language library for
grammar (a large dependency for a handful of patterns); more true or false questions (they fill the bank but not the skills).

**Consequences:** English sentences only, like the rules before. The first draft kinds of `question-templates.js` are gone. The word lists in
`question-lexicon.js` decide what is found; a sentence with a verb that is not in them only gives a missing word or true or false.

### ADR-022 — For an application question the model writes only the case

**Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `fix/ai-application-questions` · **Task:** PF-044

**What was wrong.** ADR-021 let the model write the whole application question. Measured for the first time with the real model (qwen2.5 3B on the
owner's computer, 2026-12-26, sample files): 14 of 14 passed the checks, about 2 were of use. Four were about the bees of the example in the prompt, one
about a garden for a file on chemical bonds, some had a wrong key. Answering its own question blind does not help when the question has left the file.

**Decision**
- **The model writes one or two sentences: a case.** `question-cases.js` picks a sentence of the file that a case can belong to: an idea with its meaning,
  what follows when something happens, or what something brings about. The question, the right answer and the wrong ones are the file's own.
- **Code refuses a case** that uses the word it should lead to, tells the result, repeats the meaning, copies an example of the prompt or comes twice.
- **The model reads the case again, blind and twice,** and must find its idea among the other ideas of the file, the close ones too, with "none" as an answer.
- **What happened once gets no case.** A file on history without ideas gives no application questions, and the model is not started for it.
- **A wrong answer must be wrong.** What else brings something about may be true as well (a net loss lowers retained earnings, and it decreases equity). So
  "What does … do?" offers the other direction, no change, and what only describes something. This holds for the questions without AI too: the kind `brings`
  took the place of `does` there, and unused questions of the old kind are replaced.

**Alternatives:** a stricter check of whole questions by shared words (stops the bees, not the wrong keys); a larger model (slower, and not on every computer).

**Consequences:** fewer application questions, for the file must have an idea or a cause. A small model can still tell a case with a wrong detail, above all in
chemistry, so these questions keep waiting for the student's check (ADR-007). Understanding questions still are written whole by the model.

### ADR-023 — The study page: the file first, and a character that says one thing at a time

**Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `feature/study-page` · **Task:** PF-045

**What was wrong.** The owner asked for "a cleaner and better ui/ux when it comes to viewing topics" and for mascots "on the study/learning area feature".
A list of one topic took a column of its own, the tools lay on the file, the name of the file stood on the page four times, and the key points
showed broken sentences ("… as stated in Article II, Sec."), lead-ins without their list and an empty "Correct".

**Decision**
- **The file has the room.** The topics are a menu under the title. Marking tools, page number and zoom stand in one row under the file. What one seldom
  needs (name of the file, versions, notes by a model) is in "About this file" at the end of the key points. "Quiz me" is the one primary button.
- **One message at a time.** `study-guide.js` (pure) picks what the guide says: a question just answered right, a missed question, how the
  reading is going, the file in short, or a tip. The round character asks and does not know, the tall one explains, as in the lessons (ADR-019).
- **The characters have a job wherever they stand:** one at the next step on the Learning page and on the card of a topic, one on the strip of a round where it reacts to
  an answer, both on its last page. They wave once when a page opens and then stand still, answer to a click, and go away with the pictures setting. On narrow
  windows they leave first.
- **A key point is a whole thought.** `sentence-ends.js` says where a sentence ends, for the key points and for the question maker. A line that only
  leads to a list, or ends in the middle, is no key point. Headings in capitals are shown calmly; the stored title stays as it is.
- **Files are analyzed again once** (`ANALYSIS_VERSION` 3), in the background, when they are opened. Nothing of the student's changes.

**Alternatives:** keep the column of topics and make it narrower (still a column for one line); a character with a speech bubble over the file (covers what is read).

**Consequences:** more moving pictures on more pages, so nothing there may run without end. A Word file has no pages of its own: a key point there carries
the page of its heading, and the viewer finds the words when they stand on the next one.

### ADR-024 — Every subject has a color of its own

**Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `feature/subject-colors` · **Task:** PF-046

**What was wrong.** The owner: "We need better color characteristic each subject". There were 8 colors for subjects and projects together, given by turns, so with
seven subjects two of them often had the same one. All eight had the same lightness and little strength (the closest two were 6 apart, OKLab x 100), and a subject showed
its color only as a dot or a pale letter.

**Decision**
- **Ten colors of equal weight.** The same lightness and the same strength, only the hue differs (the tenth is gray), so none stands out. The first version had strong colors
  that also differed in lightness; the owner saw it and asked for colors that are "neutral to one another". The seven given first are at least 5 apart (OKLab x 100), the last
  ones 4: calm colors are closer to each other, and the letter on the tile tells the rest, also for people who see fewer colors.
- **The soft shade belongs to the theme:** the card of the theme with 13 to 15 % of the color, mixed by the browser, so the cards sit together in all five themes.
- **No two subjects share one** while there are ten or fewer (`settle` in `tones.js`). The older subject keeps its color, once. What was deleted no longer counts.
- **The student can choose** (Edit subject, Color). A color that another subject has is exchanged, so the rule holds without a refusal.
- **A subject is a tile with its letter, a project stays a dot.** The tile stands in the sidebar, on Today, on the subject's page and on the study page. The card of a
  subject and its chosen topic carry the soft shade.
- **A schedule without a subject or project is gray,** no longer blue, which is now the color of a subject. A color chosen for one schedule stays.

**Alternatives:** any color from a color wheel (unreadable text, and close to right, wrong or now); a picture per subject (there is one already, chosen by the student).

**Consequences:** colors are kept with the other interface settings on the computer, not in the database. From the eleventh subject on a color comes twice.

### ADR-025 — Rondo and Strata are the mascots

**Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `feature/duet-mascots` · **Task:** PF-047 · Replaces the look of the two characters in ADR-019 and how they move; who says what stays.

**What was asked.** The owner: "We need better mascots, try making that with claude duet" and "more better mascots that fits perflw design". Claude Duet designed four pairs with
drawing code. All four were shown inside a lesson of the app, and the owner chose Rondo and Strata.

**Decision**
- **Rondo asks, Strata explains.** Rondo is a ring like the logo and has the color of the logo in each theme (`--rondo`, lighter in the light themes so that the face stays readable). It rolls in and out,
  and a missed question comes back in its hole. Strata is three slabs, like the bricks of the daily streak, in three colors of its own (`--strata-1` to `-3`); the slabs lift apart when it explains and turn into stairs when it points or counts.
- **The colors are Rondo's and Strata's own, not the subject's.** So they are the same two in every subject. What they hold and wear (question card, book, hat) has the color of the subject.
  This is the one place besides the logo where the color of the logo is not "now".
- **Channels instead of keyframes per part.** A movement is a function of time that gives about twenty numbers; the drawing follows from them. One movement works for both, a hand can reach a place, and movements glide into each other
  from wherever the character stands. The names of the movements stayed, so lessons and the model that directs did not change. New: `fetch` (a missed question) and `read` (a file is being read).
- **They stand still when nothing happens,** but for a blink, a glance or a breath every few seconds. The clock runs only while somebody moves.

**Alternatives:** the other three pairs (Crease and Blot, Jot and Sedge, Barrow and Taper); Claude Duet's code as it is (it moves all the time, has fixed colors, and no hats, pictures or walk for the lessons).

**Consequences:** drawing both characters takes 0.2 ms per frame in the container. The code for the drawing was written for Perflw after the design; it loads nothing and has no license of its own.

### ADR-026 — A sentence that says how things belong together is drawn that way

**Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `feature/concept-drawings` · **Task:** PF-048 · Builds on ADR-019

**What was asked.** The owner: "could we make study have more illustrative elements that relates to the concepts". The key points of a topic had no picture at all, and a lesson showed
what a sentence is about (a coin, a leaf), not what it says.

**Decision**
- **Rules read the relation, the app draws it.** `concept-drawings.js` (pure, no model) finds what goes in and comes out, what moves what up or down, a whole and its parts, several things that act on one, a sum, a share,
  the years of a file, steps, the two sides of a title, and demand and supply. The words in a drawing are the file's own. `concept-art.js` draws it with the small pictures of ADR-019.
- **No drawing is better than a wrong one.** A reader returns nothing for a sentence it does not clearly understand: names of at most four words, no "it" or "they", no "not". A direction that the file does not tell is not claimed
  (a curve that "shifts" gets both sides).
- **One drawing for each section of the key points,** under its heading. Where no sentence can be drawn: the place and up to three pictures of what the section is about. A click shows the sentence in the file. The same drawing is never shown twice in a file.
- **In a lesson the drawing stands between Rondo and Strata** in place of the single picture, when it has at most four things.
- **It is made when a file is opened and never stored,** so files that were added before get theirs too, and better rules need no new analysis.
- 48 new small pictures (124 now). A longer word decides over a shorter one ("chemical energy" over "chemical").

**Alternatives:** pictures by an image model (none installed, slow, not checkable, see ADR-019); the local model picks the kind of drawing (not needed: the rules were right on the sentences of the sample files, and answer at once); one small picture beside
every key point (more to look at, says less).

**Consequences:** the rules read English sentences. A subject with other words gets scenes until its words are in `picture-words.js`. The setting that switches the characters off switches the drawings off as well.

### ADR-027 — A topic the pictures do not know is drawn with its own words

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-26 · **Branch:** `feature/drawings-any-topic` · **Task:** PF-049

**Context:** The owner asked whether the pictures can run out when a new topic is uploaded. They can. On 53 sections of 12 subjects that nobody had drawn for (music, philosophy, data structures, statistics, nursing and others), 21 got a fitting drawing, 3 one that said little, 14 none, and 15 a wrong one, against the rule of ADR-026 that no drawing is better than a wrong one. The cause: one word was enough for a picture, and many words mean something else in another subject ("an array *stores* items" got a market stall).

**Decision:**
1. The words of a picture are of two kinds (`picture-words.js`). Sure words bring it anywhere. Loose words (`LOOSE`) only count in a file that is about their field, which its sure words tell (`fieldsOf`, two of them in a longer file).
2. Four drawings need no picture (`word-drawings.js`, pure): `count` (so many of something), `range` (from here to there), `versus` (two sides next to each other), `link` (who does what, as in a mind map). They are boxes, dots and a line with the sentence's own words, so they cannot run out.
3. A drawing whose things mostly have no picture shows all of them as words, not a mix.
4. A place with pictures only stands for a section when its title names the picture or two pictures belong there. Otherwise the sentence is drawn.
5. Nothing is cut from a sentence. One that is too long, or points at something outside of it ("it", "this"), stays without a drawing.
6. Files in Filipino: the plain words for 42 pictures, and sentences with "ay".

**Not chosen:** pictures made by a model (the local ones cannot, and the app works offline), more and more pictures (never complete), and letting the local model choose a picture (slow, and it was often wrong when it wrote questions, ADR-022).

**Consequences:** A new subject is explained mostly by words in boxes. Pictures for a subject the owner studies often can still be added, each with its words, and they are used at once.

### ADR-028 — A PDF is read by its layout, and every line of it can be asked about

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-27 · **Branch:** `feature/pdf-question-bench` · **Task:** PF-050 · Builds on ADR-021

**Context:** The owner asked for a full benchmark of the way from an uploaded PDF to its questions, and for a better way. There was none: `bench:questions` starts from clean text. On eight new PDFs with marked facts the app asked about 56% of the facts, 8% of the questions were broken or did not match the file, and 9% were about headers, captions or references. Two causes. A PDF only says where each piece of text stands, so tables, two columns, running heads and words cut at the end of a line arrived as wrong sentences. And the maker only asked about whole sentences with a verb, while slides and reviewers mostly have half sentences, lists and "word: meaning".

**Decision:**
1. The PDF part leaves `learning-intel.js`. `pdf-reader.js` talks to pdf.js, `pdf-layout.js` is pure: columns, tables, running heads and feet, footnotes, cut words, headings by size, weight, number or bookmark.
2. A row of a table is kept as one line with the head of each column: `Partnership: Owners = Two or more persons; Liability = Unlimited`. `said` in `study-guide.js` writes it for reading.
3. `question-lines.js` (pure) turns lines into statements: a word and its meaning, a member of a list, a step, a row, a half sentence that gets its subject from the heading. The text of the source stays the file's own line.
4. `question-lists.js` holds the kinds for them: what belongs to a list and what does not, what comes next, what a table says for a thing. Two things that fit are never offered next to each other.
5. Wrong answers are words of the same kind from the file. A false statement only swaps a word the file explains, a name, a number or a word with a clear opposite, and is dropped when the file says it elsewhere.
6. Files read before are read again (`ANALYSIS_VERSION` 4), and unused questions of earlier versions make room (`VERSION` 3). Answered, edited and thrown-away ones stay.
7. `npm run bench:pdf` measures the whole way on 16 PDFs. Eight are for tuning, eight are held back. `test/pdf-questions.test.js` keeps the numbers from falling.

**Not chosen:** letting the local model read or structure the PDF (minutes per file, and it changes words), another PDF library (pdf.js gives all that is needed), and more questions per fact instead of more facts.

**Consequences:** About twice as many questions from the same file. The first start after the update reads the uploaded files once more, and the short version by AI is written again for files whose text changed. Application questions still come almost only from the AI writer (ADR-022). A scan without text is still read by the Image Reader and is not part of this benchmark.

### ADR-029 — Better wrong answers offline, and Claude Opus 5.6 as a writer the student turns on

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-27; parts 2 to 4 (the Opus writer) superseded by ADR-031 · **Branch:** `feature/question-quality` · **Task:** PF-051 · Builds on ADR-021, ADR-022, ADR-028

**Context:** The owner asked for questions at the level of Claude Opus 5.6. The bar was set first: Opus 5.6 wrote eight questions for each of ten files (`test/fixtures/pdf-bench/model/`). Then 108 questions (42 old, 42 new, 24 of Opus) were mixed and graded without their origin on five marks: true by the file, worth asking, clear, wrong answers a student could believe, needs thinking. The rules without a model reach the level of a careful worksheet, not that of Opus: they can turn a sentence, not think of a new situation.

**Decision:**
1. Wrong answers come from rivals: words of the same group, part or head in the file (`question-rivals.js`). A sentence can be asked from its other side ("Which one loses value when prices rise?", `question-turns.js`).
2. Opus 5.6 writes only when the student chooses it on the Question bank. Two ways: their own Anthropic key ("Written by"), or a chat of their own by copy and paste, which needs no key and sends nothing by itself (`question-author.js`, `question-writer.js`).
3. It gets every line of the topic with a number and must name the line that proves each answer. What it returns is checked: a line that exists, four different answers, none much longer, not a repeated line, not a question the bank has. With a key a second request answers the questions without the key and drops those where it disagrees.
4. Everything it writes waits for the student. One press approves a set.
5. Unused questions of earlier versions make room (`VERSION` 4).
6. `npm run bench:quality` counts what a program can count: how many ask for more than recall, how many repeat the file word for word, how many wrong answers are rivals.

**Not chosen:** Opus as the default (it costs money and sends the text of a file to Anthropic, who keeps requests for up to 30 days), a larger local model (A1's computer writes whole questions badly already, ADR-022), and an automatic grade shown to the student.

**Consequences:** Without Opus the questions are a little better than before, with it much better. A set for a whole file costs roughly 10 to 30 US cents with a key; that is an estimate from the length of the files, no paid request was made. The request and the reading of the answer were tested against a stand-in server and with a real answer of Opus 5.6 pasted by hand.

### ADR-030 — Learning is measured: lessons against marked facts, practice with a made-up student

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-27 · **Branch:** `feature/question-quality` · **Task:** PF-052 · Builds on ADR-015, ADR-018, ADR-023

**Context:** The owner asked for a benchmark on learning. Nothing measured whether a lesson teaches what a file says, or whether the path makes it stay.

**Decision:**
1. `npm run bench:lesson` has two parts. Lessons: 22 PDFs with 462 marked facts and key words written down before the lessons were looked at (`words.json`). Is each fact in the lesson, is each line a lesson and not a footnote, does each key word get its meaning, is a word used before it is explained, is each goal a goal, is each fact asked about.
2. Practice: a made-up student (`test/learning-student.js`) learns seven files for two weeks, ten minutes a day, through the app's own handlers. What it remembers follows a forgetting curve fitted to two published experiments (Roediger and Karpicke 2006; Larsen, Butler and Roediger 2009); `test/learning-student.test.js` keeps it near their numbers. It is compared with rereading for the same minutes and with asking every fact at the best moment.
3. What it showed and what changed. (a) The path offered reviews that no round can play and stopped there: due written answers now lead to "Teach it", and only playable ones count (`review-queue.js`). (b) A mixed round never made new questions and a topic was called done with half of its facts unasked: new facts come first, and a topic with four or more of them is asked before its last steps. (c) Of two questions about one sentence, one known answer is enough. (d) Half of the key words had no meaning in the lesson: `lesson-words.js` finds the sentence that explains a word also where it does not say "X is a …". (e) Footnotes, sources, captions, tasks and notices stay out of a lesson (`lesson-lines.js`). (f) What Rondo asks and the goals are whole sentences.
4. `test/learning-lesson-bench.test.js` holds the limits.

**Not chosen:** showing the student a predicted memory score (a made-up student is no proof about a real one), and changing the review intervals to please the model.

**Consequences:** More of each file is asked and reviewed, so two weeks take the full ten minutes a day; before, the path often had nothing left. For short, dense one-page files rereading them many times is about as good in the model; it takes the same time and nobody measured whether a student would do it. Real students have not been measured.

### ADR-031 — Perflw works without the internet, through one door that knows only this computer

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-27 · **Branch:** `feature/fully-offline` · **Task:** PF-053 · Supersedes parts 2 to 4 of ADR-029 and the online providers of the agent system

**Context:** The owner wants the app to rely on online sources for none of its own functions. A list of everything that could leave the computer was made by reading the code and by watching the running app. Found: the online AI services with their keys, two agent tools (`fetch_url`, `call_api`), cloud models that Ollama itself passes on to its online service, the Opus writer of ADR-029, a spelling dictionary that Electron fetched from a Google server without being asked, and calls between browsers (WebRTC), which a generated visual could have used to get out.

**Decision:**
1. `src/offline.js` is the only file that may open a connection. `localFetch` accepts `localhost`, `127.0.0.1` and `[::1]` and treats a redirect as an error.
2. The browser half of Electron gets no web at all: names are not looked up, a proxy that does not exist takes whatever still wants to leave, web requests are cancelled, the spell check has no language to download, WebRTC may only use the proxy.
3. Removed: Anthropic, OpenAI, Gemini and every address outside this computer; the web and external API permissions and tools; the Opus option with both of its ways. Cloud models of Ollama are not offered and are refused.
4. Kept: Ollama and other AI apps on this computer (LM Studio, llama.cpp). A link the student clicks still opens in their browser after a question, because that is the student going online, not the app.
5. Data of an older version is not touched: a saved online service stays in the database, is listed under "Not used any more" and is never contacted. Only the student removes it. An agent that used one says so and asks for another model. An old web permission is ignored and leaves the agent's file when the settings are saved.
6. Two guards. `test/offline.test.js` reads all files of `src` and fails when another one uses the network or a page loads something from a website. `npm run test:offline` starts the app, uses it, and reads what it tried to reach in Electron's own network log and at every connection of the main process.

**Not chosen:** a switch "offline / online" (then the app would still rely on a setting being right), only hiding the online services, and blocking the app in the firewall of Windows (needs administrator rights and does not travel with the app).

**Consequences:** Spelling is no longer underlined in red. Questions at the level of Opus 5.6 are not possible any more: 14% of the offline questions had all five marks, 88% of those by Opus (ADR-029); a larger local model is the next thing to try. Installing Ollama and pulling a model need the internet once. A script inside a skill that the student wrote or imported and approves for each run is a program of its own and could open a connection.

### ADR-032 — A larger local model writes whole questions, only while the computer has room for it

**Date:** 2026-12-26 · **Status:** Accepted, merged on the owner's word of 2026-12-27 · **Branch:** `feature/local-question-writer` · **Task:** PF-054 · Builds on ADR-022, ADR-031

**Context:** Without the internet the questions are far from those of Claude Opus 5.6 (ADR-029, ADR-031). The owner chose "Newer local AI plus Opus examples": qwen3.5:4b (3.3 GB), with example questions written by Opus 5.6 built into Perflw. Measured on the owner's laptop (4 GB of graphics memory with about 2 GB free, 15 GB of normal memory with 1.8 to 4 GB free), the model writes usable questions but takes about 2.9 GB of normal memory until almost nothing is left. The owner then chose "New local AI, only with free memory".

**Decision:**
1. Understanding: the model writes the whole question about one sentence, with the part of the file around it and two of 24 examples by Opus 5.6 (`question-models.js`). It names the idea first, then the question, the right answer, and three mistakes with their answers. A question has to pass the checks of its form, then the model answers it twice without knowing the key (`question-draft.js`).
2. Application: the model writes only the case, as in ADR-022. Whole application questions were good about half the time.
3. Only a model with 4 billion parameters or more in its name does this. A smaller one keeps the old way and the old rules (skill `learning-question-writing`); the larger one has its own (`learning-whole-questions`).
4. A model that the graphics card cannot take whole is never an agent's own model. The Question Writer borrows it while enough memory is free: 1.15 times its size plus 500 MB, about 4.0 GB for qwen3.5:4b. Otherwise the small model writes, and the page says what the larger one waits for. A model that a person picked for the writer is kept.
5. While it writes, the free memory is read every other second. Below 600 MB the request ends, the model leaves the memory at once and the student is told. Stop does the same. Otherwise it leaves after 30 seconds.
6. One question per request, saved at once, with the time left on the page.

**Not chosen:** the larger model as the writer's own model (it made the laptop slow), an update of Ollama (needs its own yes), letting the model think first (not needed for usable questions), whole questions by a 3B model (three of four were of no use), and question packs written by Opus outside the app (offered, the owner chose this one).

**Consequences:** Better questions come only when programs are closed: on the owner's laptop 1.8 to 4 GB were free during the measurements, so there the larger model will rarely start by itself. The quality is below that of Opus. macOS does not say how much memory it can give back, so the larger model is not borrowed there.

### ADR-033 — The companion: Rondo on every page, with a small chat beside it

**Date:** 2026-12-27 · **Status:** Accepted, merged on the owner's word of 2026-12-27 · **Branch:** `feature/companion` · **Task:** PF-055 · Builds on ADR-019, ADR-025, ADR-031

**Context:** The owner asked for the chat as "a circle mascot which we can move around and drag where ever we go and if we click it opens a chat box panel similar to notion its like a personal assistant or companion". Chat was a page of its own that knew nothing of the page the student came from. Read on the owner's laptop, the small model (qwen2.5:3b) got 4 of 8 questions about the day wrong: it began a plan with a to-do that was done, invented a due date, and answered "Move the study group to 6 PM" with "Ok, changed", although it cannot change anything.

**Decision:**
1. Rondo is a ball of 52 px on every page, at first in the empty margin at the bottom right. It can be put anywhere and stays there, as a share of the window, so it fits another size too. Near an edge it goes to the edge. The study page has its own place for it, because it has a chat of its own on the right. Arrow keys move it, Ctrl+J opens it, Settings switches it off.
2. It steps aside where the work is the student's own: tests, rounds, lessons, "brick by brick", the sign-in, and on the Chat page, where the whole page is the talk.
3. A click opens a bubble of 300 px, never higher than 300 px: the line to write in, two suggestions, and only the last question with its answer, shown from its first line. It closes with a press anywhere on the page, on another page and with Escape, and keeps what was typed. An answer from before does not come back by itself. The whole talk, earlier talks and the switch for the page are in a large panel that opens only from a button in the bubble. The first version opened that panel at once (380×420 to 560 px, open across pages); the owner found it annoying and wants the page to stay clear.
   Both hold an ordinary conversation of the Chat page. `chat.js` draws and sends it, only one of the two is ever on screen, and a button opens the same talk in Chat. After midnight it starts a new one.
4. What Perflw knows, Perflw answers itself, without the AI (`companion-answers.js`): plan the day, what comes first, what is open, due or on tomorrow, a short time, the next step in Learning, and what the companion can do. "Add … to today" makes a to-do, with Undo. These answers are exact, come at once and work without any AI.
5. A request to move, delete or change something gets fixed words: nothing was changed, and where the student does it. When an answer of the AI still begins with such a claim, the engine corrects it under the answer.
6. Everything else goes to the AI on this computer, with the text of the open page or the selected text, cut to 4,200 letters around what is on screen. It is sent with one question and not stored. The student can leave the page out. The page is marked as material, not as an instruction. An answer of the AI says that it can be wrong.
7. A conversation without a model takes the one that Learning uses, so only one is in memory. Skills of Learning's own helpers no longer load themselves into conversations.
8. Movement has an end: nothing runs while nobody touches Rondo, and with Reduce motion it stands still.

**Not chosen:** replacing the Chat page (long talks, workflows and settings need the room), letting the AI change the plan by tools (a 3B model does not call them reliably, and a wrong change costs more than a missing one), a second kind of saved chat, and a mascot that walks around by itself (it would be in the way and cost power).

**Consequences:** The free questions still depend on a small model, and its answers are of mixed quality (HO-078). The phrases that Perflw answers itself are English. A page whose text is drawn as a picture gives the companion nothing to read.

### ADR-034 — A coding lab inside Learning: the student writes and runs code (2026-12-31)

**Status:** PROPOSED on `feature/coding-lab`. The owner chose "Coding lab, JavaScript first" on a decision card.

**Context:** The owner asked for "immersive" learning: "for coding, I get to code on the actual app", type, solve puzzles, be more involved. Lessons have small games, but nothing in which a student makes something.

**Decision:**
1. The lab is a full window like a lesson: the puzzle, the code, and what the code does. It opens from a card under Practice on the Learning page and belongs to no subject.
2. Sixteen puzzles in three groups: moving Rondo over a map, printing and functions, small pages that work. Three ways: write, fix, and put blocks in order (click or drag). Every puzzle is open from the start.
3. The puzzles are written by hand and a test solves each of them. The local model does not write any: a puzzle that cannot be solved, or a wrong check, costs a beginner more than a missing one.
4. The code runs in the sealed frame that chat visuals already use (`perflw-sandbox://`): no network, no files, no storage, no bridge to the app. A loop without end is stopped after 3 seconds by removing the frame; the page of the app goes on meanwhile. What the frame reports is cleaned and shown as text.
5. No new dependency. The editor is a text field over the same text in colors (`highlight` of `chat-render.js`).
6. Code and solved puzzles are kept in `learning-files/<account>/lab.json`. No migration. A solved puzzle does not touch levels, reviews or the days in a row.
7. The floating shapes are off in the lab, because they cost processor time.
8. (Added after the owner asked to polish it "from UI to functionality to its system design".) The lab has four parts: `lab-puzzles.js` (data), `lab-runner.js` (the sealed frame), `lab-editor.js` (the text field), `lab-stage.js` (what the code does, one entry per kind of puzzle), led by `lab.js` through five named states (ready, running, playing, paused, told). Another kind of puzzle or another language needs an entry in the stage and a runner, not a change of the page.
9. The frame notes the line of the student's code for every step and every printed line. So a run can be played, stepped and dragged back with the line lit, and an error made by one of Rondo's words shows the student's line. A moment is computed from the steps alone (`stateAt`), so going back shows the same as playing.
10. The code runs once, complete, in the frame; what the student steps through is its record. The student can therefore not change a value in the middle of a run.
11. Two pages of free play have no checks and are not counted. The page of the student is asked every 2.5 seconds if it still answers and is taken away if not.

12. (Added after the owner asked for the gaps.) 31 puzzles in five groups, compared with MDN's JavaScript fundamentals: objects, list places, `push`, `length`, `&&`, `||`, `else if`, `%`, `===`, `const`, text methods, chance, own commands, nested loops and comments are new. A new way, `predict`: the student says what a program prints before it may run. The last puzzle begins with comments only.
13. In printing puzzles the code gets a note after each statement of what its names hold (`traced()` in `lab-runner.js`), on the same line, so lines keep their numbers. Only lines that are surely one whole statement get one, and unusual code is run as it is. That shows names while they change, without a parser as a dependency.

14. (Added after the owner asked for more complex learning in the lab, "especially coding".) 21 harder puzzles in five more groups, 52 in all. What is new is how they work, not only what they ask:
    - *One program, several maps.* The same code runs on up to three maps or rows, each run between brackets in the same frame, and every check has to be true on each. It stops at the first that goes wrong and says which. So a rule is needed in place of counted steps, up to a maze.
    - *Bars* (`bars` in `lab-stage.js`): the student's own sorting and binary search, step by step, with compares, swaps and looks counted.
    - *Bug hunts*: a longer program by somebody else and a complaint in words.
    - *A project*: a quiz game in six steps. A step begins with the student's own code of the step before (`from`); the last one gives only the goal.
15. Solved puzzles come back after 3 days, then 7, 21 and 60; after a look at the old code the next day. They begin from the start, without hints and words to click. `again` in `lab.json` holds step and day per puzzle. The same puzzle comes back, not a new one with the same idea. Guesses and project steps do not come back. This does not touch the reviews of the student's files.

**Not chosen:** Monaco or CodeMirror (megabytes for sixteen short programs), Python first (its runtime has to be packed into the app), a model that grades code (the checks run the code and are exact).

**Consequences:** Python needs a runtime inside the app and a new way to run it; the puzzles, checks and page can stay. Checks look at results, and in a few puzzles for one word such as `for`. A student can fool them, which harms nobody.

### ADR-035 — A copy of all data that the student can save and take back (2026-12-31)

**Status:** PROPOSED on `feature/coding-lab`. The owner chose "Both, lab first" on a decision card (the lab, then a copy of the data and changing the password).

**Context:** Everything lives in one folder on one computer. Automatic copies were made only before a change of the database format, and lie on the same disk. A password could not be changed.

**Decision:**
1. *Settings, Your data, Save a copy* writes a plain folder where the student chooses: both databases (`VACUUM INTO`, checked), the study files, the pictures, the agents. All accounts on the computer. Who is signed in is left out. A label file comes last, so an unfinished folder is never taken for a copy.
2. *Take back a copy* checks the folder, asks, puts it beside the data and starts Perflw again. The exchange happens before a database is open. What was there before moves to `before-restore-<time>` in the data folder; nothing is deleted. Stopped at any move, it goes on at the next start or goes back; a test stops it at every single one.
3. The copy is not encrypted, and Settings says so. A password for it would be one more thing to lose.
4. *Settings, Account, Password* needs the present password, has the rules of a new account, counts wrong tries like the sign-in, and ends other sign-ins.

**Consequences:** The settings of the page (theme, sounds) are not in the copy. Keys of local AI apps are, encrypted for this Windows account, so another computer cannot read them. A forgotten password still cannot be reset; that needs a decision (a recovery code, for example). `before-restore-…` folders stay until the student deletes them.

### ADR-036 — A second shell on Tauri, with the native back end in Rust (2026-12-31)

**Status:** PROPOSED on `feature/tauri`. The owner asked: "could we rebuilt everything on tauri and possibly try to check if everything is kept intact? properly rewrite the back end, make sure everything works".

**Context:** The Electron app carries a whole browser: 294 MB as a folder, about 103 MB compressed. The owner wants a public release that is small and runs well on weak computers. Windows already has a browser part (WebView2) that Tauri uses. The back end is 78 files with 17,197 lines and 673 unit tests that say what it must do.

**Decision:**
1. *Everything native is written anew in Rust* (`src-tauri/engine`, `src-tauri/app`): databases, files, encryption, pictures, other programs, the connection to a local AI, the window, dialogs, the offline lock.
2. *The rules stay the one source they are.* `src/*.js`, `main.js` included, runs unchanged inside the Rust program, in QuickJS, on a thread of its own. Rewriting 17,197 lines of rules by hand would mean two versions that drift apart, and no test could say that nothing was lost. This way the same unit tests and the same page checks hold for both shells. A rule that turns out to be slow can move to Rust one by one.
3. *The pages are the same files.* `scripts/tauri-prepare.js` copies them and changes four things in the copies (the addresses Windows gives to our own schemes, the folder of pdf.js, the icon, spell checking). It stops when a text it changes is gone. `src/preload.js` runs as it is, on a bridge (`app/js/bridge.js`).
4. *PDFs are read by the page*, in a worker, with the same `pdf-reader.js`: pdf.js is about ten times slower in QuickJS.
5. *Its own folder of data*, `%APPDATA%\Perflw Tauri`, so that the two never open the same databases. *Save a copy* and *Take back a copy* (ADR-035) carry the data over.
6. *The locks of ADR-031 hold.* The engine can connect to this computer only, below the rules. The browser half gets the same switches as before. Calls between browsers needed one more (`--webrtc-ip-handling-policy`); without it a call in the page reached the internet.
7. *Each request of the page carries a key*, new at each start. On Windows Tauri puts its functions into every frame, also the sealed one for generated visuals; without the key such a frame gets no answer.
8. *Work is done when the app is built, not when it starts* (after the owner asked for more speed and less memory). `src-tauri/app/build.rs` compiles the rules, so the program carries them ready to run. `tauri-prepare.js` puts the 95 files of the page into three. The build stops when two page scripts would declare the same name at the top. The window is made while the rules load.
9. *What was worked out is kept* (`src/remember.js`): the lessons and questions of a file are the same as long as the file is, and for the next topic they are prepared a moment before the student asks. Both shells get this.
10. *A round begins and ends as one step in the database* (`store.together`). Before, one start waited for the disk four times and one end nine times, about 25 ms each on Windows. A failure now also leaves nothing half done. The way the databases are written (journal, synchronous) was not changed.
11. *Behind another program the browser half gives memory back.* After half a minute without focus the window sets WebView2's memory target to low, and back to normal when it comes to the front. Nothing in the page stops.

**Consequences:** The installer is about 7 MB and needs WebView2, which Windows 11 has and Windows 10 usually has; the installer fetches it if not, which needs the internet once. The browser part is updated by Windows and not by us: no more waiting for Electron versions, but a page can meet a newer browser than it was tested with. Measured in turns on one Windows server (HO-086): it needs somewhat less memory than Electron (109 to 114 MB when quiet, 65 to 114 MB behind another program), it starts 0.05 to 0.1 s later, starting a round takes about as long, and Benchmarks about 0.03 to 0.05 s longer. An earlier note here said "about 270 MB in both": that counted memory the app had only asked for, or that was not cleaned up yet. The sign-in, the keys of local AI apps, and the settings of the page (theme, sounds) do not move over. Two shells have to be checked until the owner chooses one.

### ADR-037 — Room for the student's own ideas in the coding lab (2027-01-01)

**Status:** PROPOSED on `feature/lab-own-ideas`, which begins at `feature/tauri` (`1c4afe7`).

**Context:** The owner wrote "we should allow creative freedom from our user to express and practice their own ideas to challange the brain", with a picture of `while (…) { … } else { … }` refused in "Walk until the wall". Eight puzzles also refused answers that work but are written another way than the one taught.

**Decision:**
1. *A way that works counts.* In those eight, the taught word (`for`, `while`, `&&`, `map` and so on) is an extra (`extra: true`). Who reaches the goal another way has solved it, and Strata names the extra as a further challenge. Five puzzles keep the word as a must, because without it the answer can simply be printed (`console.log(70)`).
2. *An idea said another way is understood.* `ideaOf()` in `lab-runner.js` knows what beginners and people from other languages write (else after a loop, `elif`, `repeat`, `until`, `and`, `print`, a missing bracket around a question) and says how JavaScript puts it. It only speaks when the code already failed, at the line that failed.
3. *Things of one's own*, at the top of the page of all puzzles: a world (drawn with the mouse or the keys, then solved by code), a page (what is on it and what it does), a program. They have a name, are saved while writing, and can be deleted with Undo. A solved puzzle can be taken as a beginning ("Make it your own"). "Give me an idea" offers a push written by hand, never an answer.
4. They are kept in `learning-files/<account>/lab-own.json`, apart from `lab.json`, because an older version writes only the parts it knows and would lose them. At most 60 per account. What comes in is checked by `cleanOwn()`.
5. An own page runs in the same sealed frame as every other code of the lab.

**Consequences:** Own things are not judged, except that a world knows if its flag is reached and its stars are picked up. They count for nothing and cannot be shared yet.

## 8. Deprecated and Superseded Decisions

Preserve historical decisions here.

For every superseded decision, reference the newer ADR.

### ADR-038 — A hands-on lab for other subjects, with its own code and files

**Status:** PROPOSED (built on `feature/lab-own-ideas`, waits for the owner)

**Context:** The owner wants the lab to be more flexible and to cover more than coding. The coding lab runs the student's code in a sealed frame; other subjects have nothing to run, but something to move.

**Decision:**
1. A lab of its own (`hands.js`), so the coding lab cannot break. It shares the look of `lab.css` and the life of a player in `learning.js`.
2. The arrangement the student makes is the only state. What is drawn and what is checked both follow from it through pure functions in `hands-tasks.js`, which the page, the handlers and the tests share. A new subject is an entry in `KINDS` and a stage in `hands-stage.js`.
3. What a move does is shown at once; whether it solves the task is only said after Check, in words that name the mistake and not the answer.
4. Everything that can be dragged also works with clicks and with the keys. No meaning lies in a color alone.
5. The student writes boards as plain lines of text, for any subject. No AI is involved, and the text is only ever shown as text.
6. Progress and boards lie in `hands.json` and `hands-own.json`. Like the coding lab it is practice: it changes no level, review or day in a row.

**Consequences:** Tasks are written by hand, so each new subject is work. Circuits are calculated (nodal analysis), so wrong circuits behave as real ones do.

### ADR-039 — The microphone, for practicing a talk

**Status:** PROPOSED (built on `feature/lab-own-ideas`, waits for the owner)

**Context:** The owner wants to practice speaking, first presenting in class. Everything has to work offline, and until now the app refused every permission of the browser.

**Decision:**
1. One permission is given: the microphone without the camera, to the top page of the app itself. Frames with pages by an AI or by the student never get it.
2. The microphone is open from the countdown to the end of a recording. Every way out closes it: Stop, Cancel, Escape, another page, a sign-out.
3. The sound stays in memory until the next recording or until the student leaves. Only numbers are written down (`hands-talks.json`).
4. A recording is measured, not understood: time, pauses, loudness. No grade for an accent or for content, because that would be unreliable without a large model. The student ticks the points while listening.
5. Loudness is read from the samples of the track (`MediaStreamTrackProcessor`), because an `AudioContext` can hold the window (ADR-016).
6. One piece of advice at a time, the most important first.

**Consequences:** What counts as voice follows from the recording itself, so it fits loud rooms and weak microphones, within limits. Turning speech into text would be a separate decision, with a model to download.

### ADR-040 — A lesson is read aloud by a voice of this computer

**Status:** PROPOSED (built on `feature/lab-own-ideas`, waits for the owner)

**Context:** The owner wants learning by ear from both sides: the student speaks (ADR-039), and the app speaks. Windows brings voices, and the browser half can use them.

**Decision:**
1. `speechSynthesis` with voices that say `localService`. Online voices send the text to a server, so they are never offered (ADR-031).
2. One utterance per sentence. Not every voice reports words, and long utterances can stop.
3. The sentence is marked with the CSS Custom Highlight API, so the page and its buttons are not rebuilt.
4. While listening, ideas turn by themselves. A why leaves a moment to think before its answer. A game waits for the student, and the last page ends it. Looking up a word pauses it.
5. Nothing is read before the student asks for it, in every lesson again.

**Consequences:** No download and no model. The voices of Windows sound plain. Better local voices would be a download and a decision of their own.

### ADR-041 — The labs are places, and the place follows from the work

**Status:** PROPOSED (built on `feature/lab-own-ideas`, waits for the owner)

**Context:** The owner asked to polish the whole app, the labs first, and to make them more immersive. The labs worked, but they showed forms and diagrams: a chart with dots, a dark map, an empty box for printed lines, two characters as the whole audience.

**Decision:**
1. Every task has a place around it (`hands-scenes.js`, `lab-places.js`, `talk-class.js`): a juice stall, a coffee shop, a room at night, a kitchen or a field; an island, a printer, a flight of stairs; a class.
2. A place only shows what follows from the arrangement or from the steps of the code. It never knows more than the check, and it never says that something is right before the check does.
3. A place moves because something happened, and then it is still. What moves by itself (waves, the flag) stops after a few rounds, so a page that is only read costs nothing. With reduced motion everything is simply there.
4. The drawing is brought to its new state in place (`patch()` in `motion.js`), so transitions go on from where they are and the focus stays.
5. Sounds belong to things: a step, a star, a coin, a bar that sounds as high as it is. They are made like all others (ADR-016).
6. The class in the speaking practice reacts to loudness alone (`moodOf()` in `talk-model.js`): it listens, nods, waits, leans in, looks at the clock, and claps at the end. It never laughs or leaves.
7. A recording stays until the next one has begun. Changing the points, Cancel and a missing microphone no longer throw it away.
8. News of something that ran in the background waits while the student is in a round, a lesson or a lab (`later` of `toast()`).

**Consequences:** A new field of the hands-on lab works without a place; one can be added later as an entry. The pictures are code, so there are no files and no licenses. Changes point 2 of ADR-040 a little: English voices come first, but the others can be chosen in Settings.

---

## 9. Decision Authority

### Claude A
- Evaluates architectural alternatives.
- Identifies technical trade-offs.
- Proposes decisions.
- Maintains architectural consistency.

### Claude B
- Provides implementation feedback.
- Identifies technical limitations.
- Suggests alternatives when necessary.

### Project Owner
- Approves major architectural changes.
- Decides between competing product and technical priorities.
- Has final authority over architectural direction.

---

## 10. Change Management

Before changing an established architectural decision:

1. Identify the existing ADR.
2. Explain why it should change.
3. Evaluate alternatives.
4. Identify migration requirements.
5. Assess compatibility risks.
6. Obtain necessary approval.
7. Create a new ADR.
8. Update affected documentation.

Never silently replace an established architectural decision.
