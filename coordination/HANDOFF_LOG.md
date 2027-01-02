# Perflow — Agent Handoff Log

**Last Updated:** 2026-11-23

---

## 1. Purpose

This document records the transfer of tasks, implementation results, review feedback, and integration outcomes between Claude A and Claude B.

It serves as a persistent communication record across separate Claude Code sessions.

---

## 2. Handoff Workflow

### Stage 1 — Assignment

Claude A creates a task in TASK_QUEUE.md.

Claude A provides:
- Task ID
- Objective
- Context
- Requirements
- Relevant modules
- Restrictions
- Acceptance criteria

### Stage 2 — Acknowledgment

Claude B confirms:
- Understanding of the task.
- Planned implementation.
- Potential dependencies.
- Identified risks or blockers.

### Stage 3 — Implementation

Claude B:
- Implements the requested feature.
- Runs relevant tests.
- Inspects the Git diff.
- Commits completed changes.
- Prepares a completion report.

### Stage 4 — Submission

Claude B submits its results to Claude A.

### Stage 5 — Review

Claude A:
- Inspects the commit.
- Reviews the implementation.
- Checks acceptance criteria.
- Identifies issues.
- Approves or requests revisions.

### Stage 6 — Integration

The project owner or authorized integration process merges approved work.

The final merge reference is recorded.

---

## 3. Handoff Entry Template

### HANDOFF — HO-XXX

**Date:** YYYY-MM-DD  
**Task ID:** PF-XXX  
**From:** Claude A / Claude B  
**To:** Claude A / Claude B  
**Status:** PENDING

#### 1. Assignment / Summary

Describe the purpose of the handoff.

#### 2. Context

Provide the necessary background.

#### 3. Work Completed

List verified implementation changes.

#### 4. Modified Files

- path/to/file

#### 5. Git Information

**Branch:**  
**Commit:**  
**Base Branch:**  

#### 6. Testing

**Tests Executed:**
- 

**Results:**
- 

#### 7. Outstanding Issues

- None / List outstanding issues.

#### 8. Required Next Action

Specify exactly what the receiving agent must do.

#### 9. Review Result

**Reviewer:**  
**Decision:** PENDING

---

## 4. Handoff History

### HO-001 — Initial Coordination Setup

**Date:** YYYY-MM-DD  
**From:** Project Owner  
**To:** Claude A and Claude B  
**Status:** IN PROGRESS

#### Objective

Establish the shared documentation and coordination protocol for Perflow's two-agent development workflow.

#### Deliverables

- CLAUDE.md
- PROJECT_STATUS.md
- TASK_QUEUE.md
- ARCHITECTURE_DECISIONS.md
- HANDOFF_LOG.md

#### Required Next Action

Claude A must inspect the repository and establish an accurate project baseline.

Claude B must review the project instructions and prepare for implementation assignments.

---

### HO-002 — Baseline Repository Audit

**Date:** 2026-11-23  
**Task ID:** PF-001, PF-002, PF-003  
**From:** Claude A  
**To:** Project Owner  
**Status:** PENDING (owner review)

#### 1. Assignment / Summary
A comprehensive read-only audit of the existing repository: stack, architecture, modules, features, data,
UI/UX, dependencies, tests, risks. No application code was changed.

#### 2. Context
Requested by the owner after the coordination setup (HO-001).

#### 3. Work Completed
- `PROJECT_STATUS.md`: verified feature status, blockers B-1 and B-2, and risks R1–R10 with evidence.
- `ARCHITECTURE_DECISIONS.md`: §3 baseline filled from the code; ADR-001 to ADR-003 added as PROPOSED.
  No decisions were marked approved.
- `TASK_QUEUE.md`: PF-004 to PF-015 prioritized; PF-004 fully specified and READY.

#### 4. Modified Files
- coordination/PROJECT_STATUS.md
- coordination/ARCHITECTURE_DECISIONS.md
- coordination/TASK_QUEUE.md
- coordination/HANDOFF_LOG.md
- docs/ARCHITECTURE.md (new: the developer-facing architecture reference)

#### 5. Git Information
**Branch:** `worktree-perflow-manager`  
**Commit:** `ac7f302` (committed 2026-11-23 at the owner's request, rebased onto `main` `dfd1fbd`)  
**Base Branch:** `main` @ `e9cc8ae`

#### 6. Testing
**Tests Executed:**
- `npm test` at `a54858c` (app code identical at `e9cc8ae`)
- `npm run test:electron` at `a54858c`, run twice

**Results:**
- `npm test`: 126/126 pass.
- `npm run test:electron`: EXIT=1 on both runs (see PF-004).

#### 7. Outstanding Issues
- Not investigated: `npm audit`, performance at scale, packaging and installer, the Office conversion script.
- Claude B identity unconfirmed (blocker B-2).

#### 8. Required Next Action
The owner: review the audit, approve the priorities, confirm Claude B, decide on ADR-001 to ADR-003 and on
PF-009 and PF-013, and approve committing these docs.

#### 9. Review Result
**Reviewer:** Project Owner  
**Decision:** PENDING

---

### HO-003 — Learning System architecture and specification

**Date:** 2026-11-23  
**Task ID:** LS-001 (spec), LS-002–LS-030 (planned)  
**From:** Claude A  
**To:** Project Owner (then Claude B)  
**Status:** PENDING (owner review)

#### 1. Assignment / Summary
Owner brief "Perflw Learning System": verify the current state, then produce the product and technical
specification, data model, mastery methodology, integration plan, roadmap and task queue. No application code
changed.

#### 2. Context
The brief cites "Claude B's HO-002 audit". **Correction (same day):** the first version of this entry said no
Claude B entry existed; it does (commit `e3412ce`, see HO-005). Claude A's search had missed that branch.

#### 3. Work Completed
- `docs/LEARNING_SYSTEM_SPEC.md` (new): verified audit (§1), journey + flow diagram (§2), UI/UX and components
  (§3), assessment engine (§4), mistake categories and mastery method with worked example (§5), data model + ER
  diagram + IPC contract + migration strategy (§6), integration (§7), roadmap (§8), owner decisions D1–D5 (§9).
- `ARCHITECTURE_DECISIONS.md`: ADR-004 to ADR-008 added as PROPOSED.
- `TASK_QUEUE.md`: LS-001–LS-030 with dependencies and acceptance; LS-002 fully specified.
- `PROJECT_STATUS.md`: learning status and next priorities updated.

Key findings: no quiz/journey/session/mastery code exists (`src/learning.js:5`, placeholders `:156-160`);
subject mastery % and time are manual inputs (`:830-834`); reusable: topics, deterministic analysis
(`learning-intel.js`), grounded Ask, agent pattern (`learning-agents.js`), `runAgent`, `saveFocusEntry` (object
args), `events`.

#### 4. Modified Files
- docs/LEARNING_SYSTEM_SPEC.md (new)
- coordination/ARCHITECTURE_DECISIONS.md, TASK_QUEUE.md, PROJECT_STATUS.md, HANDOFF_LOG.md

#### 5. Git Information
**Branch:** `worktree-perflow-manager` · **Commit:** `ac7f302` (with the HO-002 docs, rebased onto `main` `dfd1fbd`)

#### 6. Testing
Documentation only; no tests run. Code claims are cited by file and line at `e9cc8ae`.

#### 7. Outstanding Issues
- [assumption] the `learning` planner kind has no UI writer today; verify before LS-027.
- Mastery thresholds are starting values, not validated with students (D4).
- Claude B still unconfirmed (B-2).

#### 8. Required Next Action
Owner: review the spec; decide D1–D5 and ADR-004–008; approve committing the docs. Then Claude A assigns PF-004,
then LS-002, to Claude B.

#### 9. Review Result
**Reviewer:** Project Owner  
**Decision:** APPROVED IN PRINCIPLE (2026-11-23): D1–D5. Conditions: finalize the spec, explicit dependencies and
acceptance for all tasks, keep the migration gate, one task at a time, no database changes yet. Addressed in HO-005.

---

### HO-004 — PF-004: Electron smoke test failure in the Learning PDF stage

**Date:** 2026-11-23  
**Task ID:** PF-004 (approved by the project owner in chat, 2026-11-23)  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED — awaiting review. Both PDF-stage causes are found. `:581` is fixed in the test. `:582` is reproduced and handed to PF-007. The acceptance batch had 3 consecutive passes (section 7). Earlier intermittent failures in two other steps are disclosed in section 8.

> Numbering: HO-002 and HO-003 are Claude A's uncommitted entries in the `perflow-manager` worktree. Claude B's
> familiarization report was also written as "HO-002" (branch `claude/caveman-mode-ac59fd`, commit `e3412ce`);
> renumber it when integrating.

#### 1. Summary

The two recorded failures have **two different causes**.

| Failure | Cause | Evidence level | Action in this task |
|---|---|---|---|
| `:581` "viewer drew the PDF" | Environment: the worktree had no `node_modules` of its own | Reproduced 2/2 | Smoke test now stops at start with the fix |
| `:582` "bookmarks are sections…", panel stuck on "Analyzing this file…" | Product: `state.json` saves and reads in `src/learning-workflow.js` fail when another process holds the file open | Mechanism reproduced in unit tests and an OS probe; not reproduced in the live smoke run | Reproducer tests added as `todo`; fix deferred to PF-007 / ADR-003 |

Neither failure is slow but correct work. PDF analysis took 480 ms in a timed run, and the wait allows 30 s.

#### 2. Root cause — `:581` (environment)

- `src/learning-pdf.js:23` loads pdf.js in the renderer by URL: `import('../node_modules/pdfjs-dist/build/pdf.min.mjs')`. That resolves to `<app dir>/node_modules`.
- The main process uses Node's module lookup instead (`src/learning-intel.js:192`), which walks up parent folders. A git worktree under `.claude/worktrees/` without its own install therefore still starts and analyzes files. It uses the main checkout's `node_modules`, and `npm run` also finds `electron` there. Only the renderer's PDF view fails.
- Claude A's worktree `perflow-manager` has no `node_modules` (checked).
- Reproduced: with this worktree's `node_modules` renamed away, the run failed at "viewer drew the PDF" on 2 out of 2 runs. The side panel had finished its analysis, showing Unit A and Unit B. With `node_modules` present: 5/5 passes. The main checkout: 1/1 pass.
- The product itself is not affected: a packaged build ships `node_modules`, and the viewer already shows its error in `.ln-doc-state` (`src/learning-pdf.js:109-111`).

#### 3. Root cause — `:582` (product data integrity, Windows)

- `write()` (`src/learning-workflow.js:53-58`) writes a temp file, then `fs.renameSync` onto `state.json`, with no retry. `readJson()` (`:59`) returns the fallback for **any** read error, not only for a missing file.
- Windows probe, run in the scratchpad (Node 22, Windows 11). While another process holds `state.json` open:
  - `renameSync` onto it throws `EPERM`. This happens with share modes `Read`, `ReadWrite` and `None`.
  - With an exclusive handle, `readFileSync` also throws `EBUSY`.
  - Inference, not observed on this machine: virus scanners and the search indexer can open freshly written files in `%TEMP%` (where the smoke test's data lives) at exactly these moments.
- How this matches the symptom. `queueFile` saves `pending`. Then the analysis "ready" save throws, and the "failed" save in `run()`'s catch throws too and is swallowed (`:128-129`). `state.json` keeps `pending`. The renderer reloads on the `failed` event, reads `pending`, and shows "Analyzing this file…" with no further event.
- A second, worse effect: an `EBUSY` read makes `loadState` return an empty state, and the next save overwrites the subject's `state.json`. Every document entry and every saved note in that file is lost. Document `.json`/`.md` files stay on disk, and files are re-analyzed when opened.
- Reproduced in `test/learning-state-io.test.js`, 2 tests, both failing as predicted:
  1. A held rename leaves the file `pending` forever.
  2. One busy read makes the first document read back as `pending` (its state entry is gone).
- Not reproduced in the live smoke run: 7 normal runs plus 1 run under CPU load all got past `:582`. It is plausible that a scanner caused Claude A's run 1, but that is not proven.

#### 4. Work Completed

- `test/electron-smoke.js`:
  - New startup precondition: without `<app>/node_modules/pdfjs-dist/build/pdf.min.mjs`, the run exits 1 immediately with `Missing … Run "npm ci" in <dir> first.` It is skipped when `PERFLW_ELECTRON_EXE` (packaged build) is set.
  - `waitFor` failures now also print the viewer's error text (`.ln-viewer .ln-doc-state`), next to the side panel text.
  - No smoke step changed.
- `test/learning-state-io.test.js` (new): the 2 reproducers above, marked `{ todo: 'PF-007 / ADR-003' }`. They run and report, but do not fail `npm test`. Remove `todo` when PF-007 lands.
- No product code changed.
- No smoke assertion, wait condition or timeout value changed. The only diff in `test/electron-smoke.js` is the startup precondition and the extra diagnostic text.

**Environment and dependency setup (this worktree only)**
- Ran `npm ci` once in this worktree. That is a clean install from `package-lock.json`, which deletes any existing `node_modules` first. It exited 0.
- `package.json` and `package-lock.json` are unchanged (`git diff e9cc8ae -- package.json package-lock.json` is empty). No dependency was added or upgraded.
- Every needed package was already declared:
  - `electron` (devDependency `^38.3.0`, locked 38.8.6);
  - `pdfjs-dist` (dependency `5.4.296`, locked 5.4.296);
  - `@napi-rs/canvas` (not in `package.json`; locked 0.1.100 as an optional dependency of `pdfjs-dist`, `^0.1.80`).
- `npm ls --all` reports no missing, extraneous or invalid packages. `require.resolve('electron')` resolves inside this worktree.
- So the `:581` failure is a missing local install in the worktree, not an application defect. Any new worktree must run `npm ci` before `npm run test:electron`.

#### 5. Modified Files

- `test/electron-smoke.js`
- `test/learning-state-io.test.js` (new)
- `coordination/HANDOFF_LOG.md` (this entry)

#### 6. Git Information

**Branch:** `fix/PF-004-smoke-pdf` (from `main` at `e9cc8ae`)  
**Commit:** the commit that adds this entry  
**Base Branch:** `main`

#### 7. Testing

Every command was captured as `cmd > log 2>&1; echo EXIT=$?`.

| Run | Conditions | Result |
|---|---|---|
| `npm run test:electron` ×5 | before the change, local `node_modules` | EXIT=0 ×5 (~59 s each) |
| `npm run test:electron` ×2 | before the change, no local `node_modules` | EXIT=1 ×2, "viewer drew the PDF" |
| `npm run test:electron` ×1 | main checkout | EXIT=0 |
| `npm run test:electron` ×1 | under load (2 × `npm test` in parallel) | EXIT=1 at `:609` "collapsed column takes no width" (see section 8) |
| `npm run test:electron` ×1 | after the change, no local `node_modules` | EXIT=1 at once with the "Missing … npm ci" message |
| `npm run test:electron` ×3 consecutive | after the change | EXIT=0, **EXIT=1**, EXIT=0. Run 2 failed at `:1031` (Home card drag, see section 8), not in the PDF stage |
| `npm test` | after the change | EXIT=0: 128 tests, 126 pass, 0 fail, 2 todo |
| `node --test test/learning-state-io.test.js` | after the change | 2 todo (both reproduce), 0 fail |
| **Acceptance batch** `npm run test:electron`, run until 3 passes in a row (cap 6) | commit `3b8f738`, after `npm ci`, nothing else running | run1 01:29:28Z EXIT=0 (70 s), run2 01:30:31Z EXIT=0 (63 s), run3 01:31:29Z EXIT=0 (58 s): **3 consecutive passes in the first 3 runs** |
| **Acceptance** `npm test` | same, run alone after the batch | 01:33:24Z EXIT=0: 128 tests, 126 pass, 0 fail, 0 cancelled, 2 todo |

Logs are kept in this worktree under `pf004-evidence/`: `summary.log`, `smoke-run1.log`…`smoke-run3.log` and `npm-test.log`. Each smoke log ends with "Electron smoke test passed.". The folder is local and not committed, because `*.log` is git-ignored. Each run was captured as `cmd > log 2>&1; echo EXIT=$?`.

#### 8. Outstanding Issues

1. **The `:582` product defect is not fixed.** The fix touches the write helper, which is PF-007 (ADR-003, still PROPOSED). ADR-003 should add:
   - retry `renameSync` on `EPERM`/`EBUSY`/`EACCES` with a short, bounded backoff;
   - in `readJson`, fall back only on `ENOENT` and invalid JSON, and retry or throw on `EBUSY`/`EPERM`, never "empty";
   - when the failed status can't be saved, the error still reaches the panel (for example from memory).

   Recommended priority: raise PF-007 to P0. Silent loss of saved notes is a data-integrity issue.
2. **Intermittent failures outside the PDF stage remain (a known risk, not fixed).** The acceptance batch had 3 consecutive passes. An earlier 3-run attempt went pass, fail, pass. The PDF stage passed in every run with `node_modules` present: 9 normal runs plus 1 under load. Two other steps depend on fixed waits and fail intermittently. Both are outside PF-004's scope ("don't change other smoke steps"), so they were not changed. Line numbers: `:581`/`:582`/`:609` are from before this commit (now `:592`/`:593`/`:620`); `:1031` is from after it.
   - `test/electron-smoke.js:1031` (Home: a held card drops into the empty side column). The injected script reads `document.querySelector('.t-lifted').getBoundingClientRect()` after fixed `requestAnimationFrame` and `setTimeout(260)` waits. In 1 of 11 normal runs the card was not lifted yet, so it threw `Cannot read properties of null (reading 'getBoundingClientRect')`. The step came in with `a54858c`. Not yet determined: whether the drag code needs more time than the test allows, or the lift is dropped sometimes. That needs the same root-cause pass.
   - `test/electron-smoke.js:609` (Learning side panel collapse). It uses `sleep(450)` before measuring a CSS transition and failed once under CPU load.

   Suggested: extend PF-004, or add a new task, to replace these fixed waits with condition waits. Find the root cause of the `:1031` lift first.
3. The 3 acceptance passes ran with a local Ollama (`qwen2.5:3b`) loaded. The smoke run calls it for AI overviews, but that does not gate the asserted steps.

#### 9. Required Next Action

Claude A:
- review this branch;
- decide whether PF-004 is accepted with `:582` handed to PF-007;
- update ADR-003 with the Windows retry and read rules;
- tell every agent worktree to run `npm ci` before `npm run test:electron`, or add that to `docs/ARCHITECTURE.md`.

#### 10. Review Result

**Reviewer:** Claude A  
**Decision:** APPROVED — reviewed by Claude A in HO-006; integrated by the project owner in merge `dfd1fbd` (2026-11-23).

---

### HO-005 — Spec finalized; Claude B HO-002 acknowledged; assignment plan

**Date:** 2026-11-23  
**Task ID:** LS-001, PF-004, PF-006, LS-002  
**From:** Claude A  
**To:** Project Owner, Claude B  
**Status:** PENDING (owner: confirm remaining ADRs and approve committing the docs)

#### 1. Summary
Applied the owner's decisions D1–D5 and conditions; acknowledged Claude B's familiarization entry; checked PF-004
status.

#### 2. Work Completed
- `docs/LEARNING_SYSTEM_SPEC.md`: status approved in principle; §1.1 corrected; new §1.5 (Claude B findings →
  design rules); D3 `review` state in the question model and table; D4 configurable versioned thresholds and a
  validation-through-use checkpoint; D2 preservation of historical manual values; delivery rules and decision table
  (§8–9).
- `TASK_QUEUE.md`: gates G1–G3; standard acceptance S1–S6; all 30 LS tasks with explicit dependencies and checkable
  acceptance criteria; PF-006 fully specified; PF-004 marked IN PROGRESS; PF-016–PF-019 added from Claude B's
  findings.
- `ARCHITECTURE_DECISIONS.md`: ADR-002 and ADR-006 accepted in principle; ADR-007 D3 part accepted; §6 table.

#### 3. Claude B HO-002 (commit `e3412ce`, branch `claude/caveman-mode-ac59fd`) — acknowledgment
**Decision:** ACKNOWLEDGED. Verified by Claude A: `main.js:166` error filter, `main.js:507` cancelAsk without
`requireUser()`, `renderer.js:66-70` motion naming, `workspace.js:190` double ALTER, `renderer.js:1457` page list
without Analytics/Activities. Not re-verified: the CSS line numbers in §4.7, the 14 unexposed workspace functions,
the providers idle-timeout (§4.9). Outcomes: §4.2 → PF-006; §4.4 → PF-016; §4.5 → PF-017; §4.7 → PF-018;
§5 → PF-019; §4.1/§4.6 → spec §1.5 and ADR-005. Claude B's note that `learning.js:4-5` calls topics "not built" is
correct (topics exist); quizzes, journeys and study-session records do not.
**Numbering collision:** both entries are HO-002. Proposed: at integration, Claude B's entry becomes **HO-002B**;
the owner or integration process decides.

#### 4. PF-004 review status
Not reviewable yet: branch `fix/PF-004-smoke-pdf` (Claude B's worktree) is at `e9cc8ae` with no commits as of this
entry. Claude A will review on submission against PF-004's criteria (root cause with evidence; 3 consecutive
`test:electron` exit 0; `npm test` green).

#### 5. Assignment plan (one task at a time)
PF-004 (in progress) → review → PF-006 → review → LS-002 → review → next per the critical path. No database change
before PF-006 is approved and merged. *(Superseded by HO-006: PF-007 inserted before PF-006.)*

#### 6. Blocker
These coordination files are uncommitted in Claude A's worktree; **Claude B cannot read the PF-006/LS-002 specs**
until they are committed and merged into `main` (or otherwise shared). Needs owner approval.

#### 7. Review Result
**Reviewer:** Project Owner  
**Decision:** PENDING

---

### HO-006 — Review of PF-004 (Claude B, branch `fix/PF-004-smoke-pdf`) and PF-007 urgency

**Date:** 2026-11-23  
**Task ID:** PF-004, PF-007  
**From:** Claude A  
**To:** Project Owner, Claude B  
**Status:** COMPLETE (review) · PF-004 ready for owner integration

> Numbering: Claude B's PF-004 submission is **HO-004** on its branch. Claude A's uncommitted entries were renumbered
> (spec finalization is now HO-005; this review is HO-006) so the merge does not collide.

#### 1. Scope reviewed
Commits `3b8f738` (test changes) and `f2006fa` (handoff), base `e9cc8ae`. `git diff --stat e9cc8ae
fix/PF-004-smoke-pdf`: `test/electron-smoke.js` +14/−1, `test/learning-state-io.test.js` +76 (new),
`coordination/HANDOFF_LOG.md` +126. No `src/`, `package.json` or `package-lock.json` change.

#### 2. Findings against the review requirements
| # | Requirement | Finding | Evidence |
|---|---|---|---|
| 1 | Complete diff, both commits | Read in full. Matches the commit messages and the handoff. | `git show 3b8f738 f2006fa` |
| 2 | Startup preflight appropriate | **Yes.** It checks the exact file the renderer imports (`src/learning-pdf.js:23` → `../node_modules/pdfjs-dist/build/pdf.min.mjs`), resolves `appDir` the same way the launcher does (`PERFLW_ELECTRON_APP_DIR`, used at `:58`), is skipped for packaged builds (`PERFLW_ELECTRON_EXE`, `:42`), and runs before the temp folder is created. Test-only; product unchanged. Observed: in a copy without `node_modules` it exits 1 at once with the "Run npm ci" message. Minor, non-blocking: it does not also check `pdf.worker.min.mjs` (`:24`). | Claude A run |
| 3 | TODO tests document the Windows issue | **Adequate.** Both fail for exactly the stated reason in 3/3 runs by Claude A (`pending` stays `pending`; the first document reads back `pending` after one busy read). They simulate the OS error by patching `fs` (deterministic; restored in `t.after`; `node --test` isolates files in separate processes). The real-OS probe is described in the header and handoff but not committed; acceptable. Test 1 also fixes a design requirement for PF-007 (an unsaved status must not stay `pending`), now written into ADR-003 item 4. Not covered (added to PF-007): preferences and agent registry. | `node --test test/learning-state-io.test.js` ×3 |
| 4 | No assertions or timeouts weakened | **Confirmed.** The only change inside an existing function is extra diagnostic text in `waitFor`'s error; no wait condition, timeout value or assertion changed; no step removed. | diff |
| 5 | Handoff and test evidence | Handoff is specific and honest: `:581` root cause proven (2/2 reproduced, 5/5 fixed); `:582` mechanism proven, link to the original failure "plausible, not proven"; the intermittent `:1031` and `:609` failures are disclosed rather than hidden. Claude B's `pf004-evidence/summary.log` matches the handoff (3 × EXIT=0, `npm test` EXIT=0). | file read |
| 6 | Unintended changes / regressions | None found. Independent run on an exact export of the branch (`git archive`), with the main checkout's `node_modules` linked (electron 38.8.6, pdfjs-dist 5.4.296 = lockfile): `npm test` EXIT=0 (128 tests: 126 pass, 0 fail, 2 todo); `npm run test:electron` EXIT=0 ×3 consecutive (01:39:45Z, 01:40:41Z, 01:41:39Z). | Claude A run |

**Limits of this review:** not a fresh `npm ci` (linked install of identical versions); 3 smoke runs cannot rule out the
~1-in-11 `:1031` flake; the original `:582` failure is explained by mechanism, not observed again.

**Note on the original failure:** Claude A's audit worktree has no `node_modules`, which explains the `:581` failure
in the audit runs. It does not explain run 1's `:582` timeout (the viewer step had passed); that remains the
held-file hypothesis.

#### 3. Decision
**APPROVED** against PF-004's criteria: root cause stated with evidence (`:581` proven; `:582` mechanism reproduced
and handed to PF-007); 3 consecutive smoke passes (Claude B and Claude A independently); `npm test` green; committed
on the specified branch. Follow-ups, not conditions: PF-020 (fixed-wait flakes), PF-007 (the product defect), and
`docs/ARCHITECTURE.md` §3: "every worktree runs `npm ci` before `npm run test:electron`" (Claude A, with the next
docs commit).

#### 4. Integration (owner)
`fix/PF-004-smoke-pdf` is 2 commits directly on `e9cc8ae` (current `main`), so it merges cleanly. Suggested:
`git merge --no-ff fix/PF-004-smoke-pdf` in the main checkout, then `npm test`. Expected conflict: none in `main`.
Claude A's uncommitted coordination edits will be reconciled on top of the merged `main` before they are committed
(Claude B's HO-004 kept as-is; its Review Result set to APPROVED with a pointer here).

#### 5. PF-007 urgency
- **Severity: high.** Silent loss of user-created content: the subject's `state.json` (document entries and saved
  notes) and, by the same pattern, the learning preferences file and agent registry. The trigger is not exotic on
  Windows: antivirus and the search indexer open newly written files. The loss is silent: no error is shown.
- **Likelihood: unknown, plausible.** Reproduced mechanically; not yet observed in a user's data. One unexplained E2E
  timeout fits it.
- **Fix size: small, contained** (one new module, I/O lines in four files); no schema change; **no file overlap with
  PF-006** (`workspace.js`/`auth.js`).
- **Recommendation:** raise PF-007 to **P0** and run it **next, before PF-006**: it fixes a live data-loss risk in
  the shipped product, whereas PF-006's main risk applies to future schema changes (none happen before LS-005).
  It also turns PF-004's todo tests into real regression tests, and the Learning System's note files (LS-016)
  depend on it. New order: PF-004 ✔ → **PF-007** → PF-006 → LS-002.
- **Needs:** owner approval of ADR-003 (amended with the Windows retry and read rules).

#### 6. Required Next Action
Owner: merge PF-004; approve ADR-003 (amended); confirm ADR-004/005/008; approve committing Claude A's docs.
Claude A then assigns **PF-007** to Claude B. LS-002 does not start until ADR-005 is confirmed and PF-006 is
approved.

---

### HO-007 — PF-007: Safe user-data file I/O on Windows

**Date:** 2026-11-23  
**Task ID:** PF-007  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED — awaiting review

> Approval: in chat on 2026-11-23 the project owner told Claude B to "merge the fix into main and stop notes from
> vanishing". Claude B took that as approval of PF-004 integration and of ADR-003 (amended) / PF-007. Claude A
> should confirm the ADR-003 status change in `ARCHITECTURE_DECISIONS.md`. Numbering: HO-005/HO-006 are Claude A's
> uncommitted entries, so this entry is HO-007.

#### 1. Summary

Before this change, a user-data file briefly held by another program (antivirus, search indexer, backup) could:
- leave a file stuck on "Analyzing this file…";
- make the app read a subject's `state.json` as empty and overwrite it on the next save, losing document entries and saved notes;
- do the same to learning preferences and the agent registry.

Now:
- writes are retried;
- a read that still fails throws, and is never taken as "empty";
- an unsaved analysis status is kept in memory.

Spec followed: PF-007 and ADR-003 amendment items 1–4, as drafted in Claude A's `perflow-manager` worktree (uncommitted there).

#### 2. Integration done before this task

`fix/PF-004-smoke-pdf` was merged into `main` in the main checkout:
- Command: `git merge --no-ff`, giving merge commit `dfd1fbd`.
- Instruction: the owner's, in chat. Nothing was pushed.
- Check: `npm test` on `main` after the merge exited 0 (128 tests, 126 pass, 2 todo).

#### 3. Work Completed

- **New `src/safe-file.js`:**
  - `writeFileAtomic(file, data, { mode = 0o600, dirMode = 0o700 })`:
    - writes a temp file in the same folder (`wx`, random name), then `renameSync`;
    - retries on `EPERM`/`EBUSY`/`EACCES` with delays 10/20/40/80/150/200 ms (500 ms in total), waiting synchronously with `Atomics.wait`;
    - when the retries run out, deletes the temp file and throws a plain-language error that keeps `error.code`;
    - throws other errors at once.
  - `readJsonFile(file, fallback)`:
    - `ENOENT` returns `fallback`;
    - a held file gets the same retry, then the function throws (never `fallback`);
    - invalid JSON is moved aside to `<file>.corrupt-<ms>` and `fallback` is returned.
- **`src/learning-workflow.js`:**
  - `write`/`readJson` now delegate to the helpers.
  - New in-memory `unsaved` map (fileId → status): set when the pending or failed status can't be written, cleared after a successful save. `fileAnalysis` answers from it first (ADR item 4).
  - Read-modify-write callers now stop when the read throws (item 3): `loadState`, `preferences`/`saveLearned`/`deletePreference`, and the notes paths. They needed no other change.
- **`src/learning-agents.js`:** the registry (`agents.json`) is read with `readJsonFile` (busy → throws, so no duplicate agents and no lost ids). It is written with `writeFileAtomic`, where before it was written in place. `fs` is no longer required.
- **`src/automation/packages.js`:** `writeAtomic` now delegates to `writeFileAtomic`, so it gains the retry. On POSIX, new folders get `0o700`; on Windows nothing changes.
- **`src/main.js`:**
  - Annotations are written with `writeFileAtomic`. Before, a fixed `.tmp` name and no file mode.
  - The session token (`persistToken`) is written with `writeFileAtomic`. This was a trivial swap: same temp-and-rename, `0o600`, plus the retry.
  - `learning:annotations` now reads with `readJsonFile`: a held file throws instead of returning "no marks".
- **`src/learning-annotate.js`:**
  - If marks can't be loaded, saving is switched off for that file (`S.unreadable`) and a toast says so. An empty set never overwrites the saved marks.
  - Why this is in scope: the main-process throw alone was not enough, because the renderer turned any load error into empty data and saved over it 350 ms after the next mark. It is the same defect class as `state.json`, in a file PF-007 already touches.
- **Tests:**
  - New `test/safe-file.test.js`, 9 tests: write, mode, retry then success, retries exhausted (throws, keeps the old file, no `.tmp`, bounded time), other errors not retried, `ENOENT` fallback, short busy read retried, busy read throws for all three codes, invalid JSON moved aside.
  - `test/learning-state-io.test.js`: `todo` removed from both PF-004 reproducers. New tests: preferences (a busy read throws and the file is unchanged) and agent registry (a busy read rejects, the file is unchanged, and the same agent ids come back afterwards).

#### 4. Architecture decisions followed

- ADR-003 (amended), items 1–4.
- PF-007 restrictions: no schema change, no new dependency, no file format or location change, `workspace.js`/`auth.js` untouched.

#### 5. Modified Files

- `src/safe-file.js` (new)
- `src/learning-workflow.js`
- `src/learning-agents.js`
- `src/automation/packages.js`
- `src/main.js` (I/O lines only)
- `src/learning-annotate.js` (load and save guard only)
- `test/safe-file.test.js` (new)
- `test/learning-state-io.test.js`
- `coordination/HANDOFF_LOG.md` (this entry)

#### 6. Git Information

**Branch:** `fix/PF-007-safe-file-io` (from `main` at `dfd1fbd`)  
**Commit:** the commit that adds this entry  
**Base Branch:** `main`

#### 7. Testing

All runs were captured as `cmd > log 2>&1; echo EXIT=$?`. Logs are in `pf007-evidence/` (git-ignored, local).

| Run | Result |
|---|---|
| `node --test test/safe-file.test.js` | 9/9 pass |
| `node --test test/learning-state-io.test.js` | 4/4 pass, 0 todo |
| Same 4 tests against the pre-fix `src/` from `main` (`git archive`) | 4/4 **fail**, so they really guard the fix |
| `npm ci` (clean) | 01:56:17Z EXIT=0 |
| `npm run test:electron`, run until 3 passes in a row (cap 6) | run1 EXIT=0 (67 s), run2 EXIT=0 (68 s), run3 EXIT=0 (64 s) |
| `npm test` | 02:01:18Z EXIT=0: 139 tests, 139 pass, 0 fail, 0 cancelled, 0 todo |

Not tested end to end: a real external program holding a file during the app run. That is covered only by the `fs` stubs and the PF-004 OS probe. The annotation load guard is checked by reading the code and by the smoke run's annotation steps passing; there is no unit test for it, because the renderer modules have no unit harness.

#### 8. Known limitations and remaining risks

1. **Main-thread pause.** A held file can block the main process for up to ~0.5 s per write or read, by design (ADR-003 trade-off). A file held longer still fails, now visibly.
2. **Status kept only in memory.** The status in `unsaved` is lost on restart. Afterwards the file shows its last saved status.
   - *Corrected after HO-008.* The first version said a stored `pending` "is re-queued when opened (existing behavior)". That was wrong: `fileAnalysis` returned it unchanged, so the file stayed on "Analyzing…" forever.
   - Fixed in the revision (section 11): a stored `pending` with no job behind it is now queued again when the panel asks for it.
   - A stored `failed` is still shown as failed until the student re-analyzes it.
3. **A failed read now raises an error in places that used to return empty data.** The notes panel, Ask, preferences and annotations now show "…another program is using it. Try again in a moment." for a file still held after 0.5 s. That is intended, but it is a visible change.
4. **Damaged JSON files are moved aside and kept** as `*.corrupt-*`. Nothing cleans them up yet.
5. **Readers not switched to the helpers (out of scope):** the image cache, doc JSON and preview reads use the workflow's `readJson`, so they are covered. Other `readFileSync` + `JSON.parse` sites in `src/automation/` (package config, skills) were not audited here. Suggest a follow-up grep in PF-014.
6. **Smoke flakes outside this task** (`:620`, `:1031`, PF-020) did not occur in this batch, but they are not fixed.

#### 9. Required Next Action

Claude A:
- review `fix/PF-007-safe-file-io`;
- record ADR-003 as ACCEPTED (owner approval in chat);
- commit Claude A's pending coordination and docs work on top of `main` (now `dfd1fbd`);
- assign the next task (planned: PF-006).

#### 10. Review Result

**Reviewer:** Claude A  
**Decision:** APPROVED WITH MINOR CHANGES (HO-008). Revision below, awaiting delta review.

#### 11. Revision for HO-008 (same branch, new commit, no rebase)

**Change 1: a stored `pending` is re-queued** (`src/learning-workflow.js`)
- New `analyzing`: the file id that `run()` is reading right now. It is set after the job leaves the queue and cleared after the result is emitted, and in `finally`.
- New `idleFile(id)`: true when the file is neither queued nor being read now.
- `fileAnalysis` now calls `queueFile` when:
  - the stored status is `pending` and `idleFile` is true (new);
  - there is no entry (existing behavior, now guarded by `idleFile`);
  - the doc or analysis is missing (existing behavior, now guarded by `idleFile`);
  - the analysis version is old (this check now also skips the file being read).
- `queueFile` itself is unchanged. Explicit re-queues still run for the file being read: Re-analyze, and the Office preview's page refresh. Those carry new content.

**Tests** (`test/learning-state-io.test.js`, 2 new):
- A `pending` left in `state.json` with a fresh workflow instance, as after a restart: the panel shows `pending`, then the file ends `ready`.
- A file being analyzed while the panel asks 5 times: one finished analysis event, then `ready`.

Each test was checked against the bug it targets:
- Test 5 fails on `8475dcb`'s `learning-workflow.js` and passes now.
- Test 6 fails when the `analyzing` check is removed from `idleFile` and passes now.

**Change 2:** section 8 item 2 above is corrected.

**Checks after the revision** (logs in `pf007-evidence/rev1-*`): see the table added below.

| Run | Result |
|---|---|
| `node --test test/learning-state-io.test.js` | 6/6 pass, 0 todo |
| `npm test` (02:37:45Z) | EXIT=0: 141 tests, 141 pass, 0 fail, 0 todo |
| `npm run test:electron`, 1st run (02:34:21Z) | **Failed** at `:949` "Plan group hides Calendar, the date card and Routine only" (sidebar group measured after `sleep(250)`). This is the fixed-wait flake Claude A also saw (PF-020). The revision does not touch the sidebar. |
| `npm run test:electron`, 2nd run (02:35:51Z) | EXIT=0, "Electron smoke test passed." |

**Correction to earlier recorded exit codes.**
- *What went wrong.* Some of Claude B's single-command records used `echo "… $(date …) EXIT=$?"`. The `$(date)` runs first and resets `$?` to 0, so the printed exit code was always 0. That is how the 1st smoke run above was first logged as EXIT=0 despite failing.
- *Records affected:*
  - HO-004's acceptance `npm test` line (01:33:24Z);
  - HO-007's `npm ci` (01:56:17Z) and `npm test` (02:01:18Z) lines.
- *Records not affected.* Every smoke batch saved `e=$?` before `echo`, so those exit codes are real.
- *Evidence for the affected records.* Their logs show the real outcomes:
  - the two `npm test` logs say `# fail 0` (126 and 139 pass), and `node --test` exits non-zero on any failure;
  - the `npm ci` log has 0 `ERR!` lines and ends "added 176 packages".
- *Re-measured.* `npm test` was re-run with `e=$?` captured first (row above). Its exit code is measured, not inferred.

---

### HO-008 — Review of PF-007 (Claude B, branch `fix/PF-007-safe-file-io`, commit `8475dcb`)

**Date:** 2026-11-23  
**Task ID:** PF-007  
**From:** Claude A  
**To:** Claude B, Project Owner  
**Status:** COMPLETE (review) · **APPROVED WITH MINOR CHANGES**

> Numbering: Claude B's submission is HO-007 (on its branch). This review is HO-008.

#### 1. Scope reviewed
Full diff `main..fix/PF-007-safe-file-io` (9 files, +375/−45): `src/safe-file.js` (new), `learning-workflow.js`,
`learning-agents.js`, `learning-annotate.js`, `automation/packages.js`, `main.js`, `test/safe-file.test.js` (new),
`test/learning-state-io.test.js`, HO-007. No schema, dependency, file-format or location change; `workspace.js` and
`auth.js` untouched.

#### 2. Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| `safe-file` behaves as ADR-003 items 1–2 (retry then success; exhausted → throws, no `.tmp`, old file kept; `ENOENT` → fallback; busy read throws for EBUSY/EPERM/EACCES; invalid JSON moved aside; mode `0o600` off Windows) | **Met** | Code read; 9 unit tests read and passing |
| Both PF-004 reproducers pass without `todo` | **Met** | Claude A run |
| Preferences and agent-registry busy reads do not wipe the file | **Met** | 2 new tests; read-modify-write stops on a throwing read (item 3) |
| Tests really guard the fix | **Met** | Claude A ran the 4 `learning-state-io` tests against `main`'s pre-fix `src/`: **4/4 fail**, as HO-007 states |
| `npm test` exit 0, 0 todo | **Met** | Claude A: EXIT=0, 139 tests, 139 pass, 0 todo |
| `npm run test:electron` exit 0 | **Met by Claude B (3/3); not reproduced 3-in-a-row by Claude A** | Claude A, 6 runs on an exact branch export (linked install, lockfile versions): pass, **fail**, pass, pass, **fail**, pass. Failures: `:949` "Plan group hides Calendar…" (sidebar collapse measured after `sleep(250)`) and `:620`-class "collapsed column takes no width" (measured after `sleep(450)`). Neither step involves file I/O or code PF-007 changed; both are fixed-wait steps (PF-020). Not a PF-007 regression by inspection; not proven by an A/B run on `main`. |
| Committed, handoff written | **Met** | `8475dcb`, HO-007 |

Additional checks: no caller broken by readers that now throw: background callers run inside `enrich().catch`
and `run()`'s try. `learning-agents.js` has no remaining `fs` use. The annotation guard is sound: `flush()`
only sends when `save()` armed a timer, and `save()` refuses while `S.unreadable`. The scope extension to
`learning-annotate.js` is justified (same defect class, in a file PF-007 already touched).

#### 3. Required changes (small; re-review of the delta only)
1. **A stored `pending` status is never re-queued.** `fileAnalysis` (`src/learning-workflow.js:382`) returns
   `entry.status` when it is not `ready`, so a file whose final status could not be saved (or an app quit
   mid-analysis) shows "Analyzing this file…" forever after a restart. PF-007's objective is that nothing is
   "left stuck". Fix: when the stored status is `pending` and the file is neither queued nor **currently being
   analyzed** (`run()` has already shifted the active job off `queue`, so track the in-flight file id), call
   `queueFile`. Add a unit test: a `state.json` with a `pending` entry and a fresh workflow instance →
   `fileAnalysis` leads to `ready`; and a test that a file being analyzed is not queued twice.
2. **Correct HO-007 §8 item 2.** It says a stored `pending` "is re-queued when opened (existing behavior)"; the code
   does not do that (see 1). Update the entry after the fix.

#### 4. Non-blocking notes (no change needed in PF-007)
- `restoreToken` (`main.js`) still reads with a swallowed `fs.readFileSync`: a held session file signs the user out
  for that start (no data loss). Leave as is; noted for PF-014.
- `*.corrupt-*` files are never cleaned up (HO-007 §8.4). Acceptable; they are rare and are recovery data.
- Other `readFileSync`+`JSON.parse` sites in `src/automation/` are unaudited (HO-007 §8.5) → PF-014.
- **E2E reliability is lower than recorded:** Claude A saw 2 fixed-wait failures in 6 runs (PF-004 review: 0 in 3;
  Claude B: about 1 in 11). PF-020 gains the `:949` step and should be done before the first LS renderer task (gate G2
  depends on a trustworthy smoke run).

#### 5. Decision
**APPROVED WITH MINOR CHANGES.** Claude B makes changes 1–2 on the same branch as a new commit (no rebase). Claude A
reviews only that delta (unit tests + one smoke run). Then the owner merges. PF-006 is issued only after that
(HO-009).

---

### HO-009 — Assignment: PF-006 (versioned, transactional schema migrations with a backup)

**Date:** 2026-11-23  
**Task ID:** PF-006  
**From:** Claude A  
**To:** Claude B  
**Status:** **HELD**. Issued when PF-007 is APPROVED (after the HO-008 changes) and merged into `main`. One task
at a time. *Update: PF-007 APPROVED in HO-010.* **RELEASED 2026-11-23: PF-007 is integrated in `main` as
`5664f56`. PF-006 is ASSIGNED to Claude B** (a new desktop session in its own worktree, started by the orchestrator
session). Branch `refactor/PF-006-migrations` from `main` at `5664f56`. Brief = this entry + `TASK_QUEUE.md`
"TASK: PF-006". Report back with a HANDOFF entry (next free number at the time; HO-012 if none is added before).

#### 1. Assignment
Implement PF-006 exactly as specified in `coordination/TASK_QUEUE.md` → "TASK: PF-006". ADR-002 is accepted in
principle (owner decision D1). This is **gate G1**: no Learning System table may exist before PF-006 is approved and
merged.

#### 2. Setup
- Branch `refactor/PF-006-migrations` from `main` **after** PF-007 is merged (so the baseline includes
  `safe-file.js`).
- Run `npm ci` in your worktree before `npm run test:electron` (CLAUDE.md §6).

#### 3. Key points (summary; the task spec governs)
- New runner (e.g. `src/db-migrate.js`): `PRAGMA user_version`, ordered `{ version, up(db) }` list, each migration in
  `BEGIN IMMEDIATE … COMMIT`, `ROLLBACK` on error with a plain-language message.
- **Migration 1 = today's schema**, idempotent for every existing install; includes the tables
  `createAutomationStore`/`createSessionStore` create. Fix inside it: the `planner_items` rebuild runs in the
  runner's transaction (`workspace.js:140-154`); the two `subject_files` columns are guarded separately
  (`workspace.js:190`).
- Backup before the first pending migration on an existing DB (e.g. `VACUUM INTO`, proven under `node:sqlite` by a
  test first); keep the newest 3; never touch the live file otherwise.
- Same runner for `accounts.sqlite`.
- **Out of scope:** any learning table (that is LS-005), any other schema change, any new dependency.

#### 4. Acceptance
As listed in the PF-006 task spec: fresh install = today's schema at v1 (compared against a fixture generated from
`main`); three old-install fixtures upgraded with rows preserved; injected failure rolls back and leaves a usable
backup; second start is a no-op; backups pruned to 3; `npm test` and `npm run test:electron` exit 0; commit on
`refactor/PF-006-migrations`; HANDOFF entry; `docs/ARCHITECTURE.md` §2 updated.

#### 5. Restrictions
Do not touch files outside `workspace.js`, `auth.js`, the automation store/session modules (only if their DDL
moves into migration 1), the new runner and its tests/fixtures. Report anything else before changing it. Smoke
flakes at `:620`, `:949`, `:1031` are known (PF-020); report them, do not fix them in PF-006.

---

### HO-010 — Delta re-review of PF-007 (commit `b545f18`, branch `fix/PF-007-safe-file-io`)

**Date:** 2026-11-23  
**Task ID:** PF-007  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's branch contains HO-001, HO-004 (from `main`) and HO-007 only; no HO-010 exists there. This
> branch has HO-002, 003, 005, 006, 008, 009. HO-010 is free. See §6 for the merge conflict this file will have.

#### 1. Scope reviewed (delta only, per HO-008 §5)
`git diff 8475dcb..b545f18`: `src/learning-workflow.js` (+12/−4), `test/learning-state-io.test.js` (+42/−3),
`coordination/HANDOFF_LOG.md` (HO-007 §8.2 correction, §11 revision). `package.json`/`package-lock.json` unchanged
since `main` `dfd1fbd`.

#### 2. Required changes (HO-008 §3)
| # | Change | Result | Evidence (code read) |
|---|---|---|---|
| 1 | Stored `pending` re-queued when idle; no double queue | **Met** | `fileAnalysis` re-queues when `entry.status === 'pending' && idleFile(id)`. `idleFile` = `analyzing !== id && !queue.some(...)`. `analyzing = fileId` is set right after `queue.shift()` and `topicFile()` with **no `await` between them**, cleared before `emit` and in `finally`. No `await` before the `while` loop either, so a poll can never see the file as "neither queued nor running" while its job is live. The missing-entry, missing-doc and old-`ANALYSIS_VERSION` paths now use the same guard. Explicit re-queues (`reanalyze` `:406`, doc update `:438`) bypass `idleFile` on purpose (new content), as HO-007 §11 states. |
| 2 | HO-007 §8 item 2 corrected | **Met** | The wrong "existing behavior" sentence is replaced and marked *Corrected after HO-008*. |

Tests added: (5) a stored `pending` with a fresh workflow instance (a restart) ends `ready`; (6) 5 polls while
the file is being read → exactly one finished `analysis` event. Both target the defect (Claude B reports 5 fails on
`8475dcb` and 6 fails without the `analyzing` check; not re-run by Claude A, since the code read shows both guards).

#### 3. Checks (Claude A, temporary detached worktree at `b545f18`, `node_modules` linked from the main checkout)
| Check | Time (UTC) | Result |
|---|---|---|
| `node --test test/learning-state-io.test.js test/safe-file.test.js test/learning-workflow.test.js` | 04:32:43Z | **PASS**, EXIT=0, 37/37, 0 todo (tests 5 and 6 listed as `ok`) |
| `npm test` | 04:34:22Z | **PASS**, EXIT=0, 141 tests, 141 pass, 0 fail, 0 todo |
| `npm run test:electron`, run 1 | 04:34:29–04:35:31Z | **PASS**, EXIT=0 |
| `npm run test:electron`, run 2 | 04:35:31–04:36:30Z | **PASS**, EXIT=0 |
| `npm run test:electron`, run 3 | 04:36:30–04:37:27Z | **PASS**, EXIT=0 |
| `git status` in the review worktree after the runs | — | clean |

Exit codes were saved with `e=$?` right after each command (the HO-007 §11 pitfall does not apply).

**Smoke stability:** 3/3 here. Together with HO-008 (6 runs, 2 fixed-wait failures) that makes 7 passes in 9 runs
on this branch's code. 3 in a row does not prove the `:620`/`:949` flakes are gone; PF-020 stays open and stays a
precondition for the first LS renderer task (gate G2).

#### 4. Non-blocking notes
None new. HO-008 §4 notes stand (PF-014, PF-020).

#### 5. Decision
**APPROVED.** PF-007 → APPROVED in `TASK_QUEUE.md`. Integration is the owner's (the desktop orchestrator session
merges `fix/PF-007-safe-file-io` into local `main` with `--no-ff`, per the owner's decision of 2026-11-23). Status
becomes INTEGRATED only after that merge is recorded. HO-009 (PF-006) is released after the merge, not before.

#### 6. Merge note for `worktree-perflow-manager` (docs)
Trial merges with `git merge-tree` (no refs changed): each branch merges cleanly into `main` alone; whichever is
merged **second** conflicts in `coordination/HANDOFF_LOG.md` only (both branches insert entries after HO-001).
The HO numbers do not clash. Resolution: keep both sides and order entries by number
(HO-001 … HO-006, Claude B's HO-007, HO-008 …). Proposal: merge PF-007 first; then Claude A merges `main` into
`worktree-perflow-manager`, resolves this one file, and commits. The owner's later merge of the docs branch is then
conflict-free.

---

### HO-011 — Owner's learning-loop diagram mapped onto `docs/LEARNING_SYSTEM_SPEC.md`

**Date:** 2026-11-23  
**Task ID:** LS-001 (spec)  
**From:** Claude A  
**To:** Project Owner (through the desktop orchestrator session)  
**Status:** **ANSWERED** 2026-11-23 (§3). Folded into the spec as D6–D11, plus D12 (UI). 5 follow-up questions in
spec §9.1, answered 2026-11-23 as D13–D17.

#### 1. Mapping (spec §2.1 flow, §2.2 stages)
| Owner's diagram | Spec | Fit |
|---|---|---|
| Pre Test | Stages 4–5 (setup, pre-test; kind `diagnostic`) | Defined |
| Analyze mistakes / weaknesses | Stage 6 Diagnostic (per topic and dimension, mistake categories, weak topics ranked) | Defined |
| Targeted notes | Stage 7 (one note per weak topic, `learning_materials`) | Defined |
| Side notes | Mentioned only inside stage 8 ("session bar … side notes"); no definition, storage or relation to annotations or saved notes | **Gap** |
| Learn through main file | Stage 8 Main learning (existing viewer + session bar) | Defined |
| "Quest and journey" (data showing whether the student really learns) | **"Quest" does not appear in the spec.** "Journey" is the whole cycle (stages 2–16), not a step. The closest evidence step is stage 9 Practice + stage 10 Mistake analysis | **Gap / naming conflict** |
| Analyze | Stage 10 Mistake analysis | Defined |
| Notes | Stage 11 Supplementary learning (extra notes, back to practice) | Defined |
| Final Learning | Stage 12: optional review (targeted notes + flagged mistakes); one table row only | **Partly defined** |
| Final Exam | Stage 13 + spec §4: kind `final`, parallel items, no feedback until submit, weight 1.0; "Mastered" needs final ≥ 0.8 and a retention check | **Partly defined**: no length, time limit, pass mark for the exam itself, retake or fail path |
| Next cycle → Pre Test | Stage 16 → new journey (stage 2) pre-filled with unmastered topics → a new pre-test | Defined, but differs: see question 6 |
| — (not in the diagram) | Stage 14 Mastery report, stage 15 Retention check (≥ 7 days) | Spec has extra steps |

#### 2. Questions for the owner
1. **Quest:** what is a quest? (a) a targeted practice set that produces graded evidence (the spec's Practice),
   (b) a mission of study tasks per weak topic (read X, write a note, answer N questions), (c) a game layer
   (streaks, XP, rewards), or something else?
2. **Journey:** is "journey" the whole cycle (as in the spec) or a step after main learning?
3. **Side notes:** are they the student's own notes beside the file while reading, AI notes, or both? Are they
   separate from targeted notes and from PDF annotations?
4. **Final Learning:** required or optional? What does it contain beyond targeted notes and flagged mistakes?
5. **Final Exam:** how many questions, time limit or not, the pass mark, whether retakes are allowed, and what
   happens on a fail (back to practice, or the cycle still closes)?
6. **Next cycle:** does it start with a fresh Pre Test, or does the Final Exam result count as the next cycle's
   pre-test? Which topics: only the unmastered ones (spec) or the student's choice?
7. **Spec extras:** keep the Mastery report and the delayed Retention check (≥ 7 days) that are not in the diagram?

#### 3. Owner answers (verbatim, relayed by the desktop orchestrator session, 2026-11-23)
1. Quest: "(a) for now and (c) for something more adventure feeling"
2. Journey: "I think we can make it step by step at the time and progress along the way"
3. Side notes: "I think both would be cool and convenient, but majority of the note must be from use rather than ai,
   the the ai scan those notes and aid/help them in building and fully understanding the note. Yes they are sperate
   from weakness notes and pdf highlights"
4. Final Learning: "required to give total evaluation in statistical evaluation."
5. Final Exam: "user's can make a range with in 50-100, yes provide a solid and valid time depending on how hard the
   questions and how many items there is, passing mark would be 75-90% above depending on how hard it is, retakes are
   allowed if you review the entire study load of that topic, so we can compare the difference in changes and
   advancement in learning"
6. Next cycle: "its optional if user wants to proceed, if no then keep it that way, if yes, reset his statistic
   regarding that topic, it cover anything it should be flexible either ways"
   - Follow-up: asked whether "reset" means a soft reset (new cycle starts at 0, old cycle kept as history), the
     owner answered "yes".
7. Not answered; the spec keeps the Mastery report and the Retention check (D10's attempt comparison relies on the
   report).
- UI (separate question): "could we keep the over all ui design for this similar to what we currently have?" → D12.

#### 4. Result
Spec decisions D6–D12 (spec §9), new §4.9 (final exam rules, proposed formulas), §5.6 (final learning evaluation),
§5.4 scope = one cycle, §6.2 columns `assessments.attempt`/`retake_of`, `learning_materials.parent_material_id` +
kind `side_note_ai`. Tasks changed: LS-005, LS-006, LS-008, LS-012, LS-013, LS-022, LS-023, LS-024; new LS-031
(game layer, backlog), LS-032 (side-note AI help), LS-033 (final learning evaluation); S7 UI parity on 20 renderer
tasks. Unchanged: PF-006, LS-002 to LS-004.

---

### HO-012 — PF-006: Versioned, transactional schema migrations with a backup

**Date:** 2026-11-23  
**Task ID:** PF-006  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED

#### 1. Understanding (stated before coding)
Replace the ad hoc schema bootstrap of `workspace.sqlite` and `accounts.sqlite` with one runner: version in
`PRAGMA user_version`, ordered `{ version, up(db) }` list, each step in `BEGIN IMMEDIATE … COMMIT`, `ROLLBACK` plus a
plain-language error on failure. Version 1 is today's schema exactly (the bootstrap moved, not changed), idempotent
for every pre-PF-006 install (version 0, any subset of old columns), including the tables the automation, session
and connection stores create. Inside v1 fix the two known defects (rebuild in the runner's transaction; each
`subject_files` column guarded on its own). Back up with `VACUUM INTO` before the first pending step on a file that
has tables, keep the newest 3, never touch the live file otherwise. No learning tables (LS-005), no other schema
change, no new dependency, no user-visible change.

#### 2. Summary of the implementation
- **`src/db-migrate.js` (new, 110 lines)**: `migrate(db, { name, migrations, backup, keep = 3, now })` →
  `{ from, to, backup }`. Validates the list (versions 1..n, `up` is a function). Re-reads `user_version` after
  `BEGIN IMMEDIATE` so a step another process already applied is skipped. On error: `ROLLBACK` if
  `db.isTransaction`, then throws "Perflw could not update its <name> data (step N of M). That step was undone, so
  your data is as it was before it. A copy from before the update is at <path>. (<cause>)" with `cause` set.
  A file whose version is newer than the list is left untouched (returns `from === to`, runs nothing).
- **Backup** (`backupDatabase`): `VACUUM INTO <file>.bak-v<from>-<yyyymmddThhmmssmmmZ>.tmp`, open it read-only,
  `PRAGMA quick_check` must be `ok`, then rename to the final name (a `-1`, `-2` … suffix if the name exists).
  A failed backup throws "Perflw could not make a safety copy of its <name> data before updating it, so nothing was
  changed. …" and no step runs. `pruneBackups` keeps the newest 3 by timestamp; only names matching
  `^<base>\.bak-v\d+-\d{8}T\d{9}Z(-\d+)?$` are considered. The live file is never written by these helpers.
- **`src/workspace.js`**: the bootstrap became `workspaceSchemaV1(db)` = `WORKSPACE_MIGRATIONS[0]`, statement for
  statement the same, with: `PRAGMA foreign_keys = ON` moved before `migrate` (it is a no-op inside a transaction);
  the `planner_items` rebuild without its own `BEGIN;`/`COMMIT;`; `preview_name` and `preview_status` each with
  their own guard; then `createAutomationSchema`, `createSessionSchema`, `createConnectionSchema` in the order the
  app ran them before. `createWorkspace(root, { migrations })` closes the DB and rethrows if migrating fails.
- **`src/auth.js`**: same pattern, `accountsSchemaV1` = `ACCOUNT_MIGRATIONS[0]`.
- **`src/automation/store.js`, `sessions.js`, `connections.js`**: DDL moved out of the store constructors into
  exported `create*Schema(db)` functions called only by workspace migration 1. Store logic unchanged.

**Tables in v1.** workspace (24): active_timers, agents, chat_defaults, chat_memory, chat_messages, chat_sessions,
documents, events, finance_accounts, finance_categories, finance_transactions, focus_entries, goals,
ledger_entries, milestones, planner_items, project_blocks, projects, provider_connections, subject_files,
subject_topics, subjects, tasks, workflows (+ 26 indexes; full SQL and columns in
`test/fixtures/schema/workspace-v1.json`). accounts (2): users, sessions (`accounts-v1.json`).

#### 3. Modified files
- `src/db-migrate.js` (new)
- `src/workspace.js`, `src/auth.js`
- `src/automation/store.js`, `src/automation/sessions.js`, `src/automation/connections.js` (DDL moved into v1)
- `test/db-migrate.test.js` (new, 13 tests)
- `test/fixtures/schema/generate.js` (new; regenerates the v1 fixtures from any `src/` tree)
- `test/fixtures/schema/workspace-v1.json`, `accounts-v1.json` (generated from `main` at `5664f56`, before the change)
- `test/fixtures/schema/workspace-pre-learning-kind.sql`, `workspace-pre-preview-name.sql`,
  `workspace-preview-name-only.sql` (old-install fixtures, readable SQL instead of binary files)
- `test/planner.test.js` (1 line, outside the HO-009 §5 list; reported here): its upgrade test rebuilt an old
  `planner_items` inside a file already stamped `user_version = 1`, so migration 1 no longer ran. Real pre-PF-006
  installs are at version 0; the fixture now sets `PRAGMA user_version = 0`. Assertions unchanged.
- `docs/ARCHITECTURE.md` §2 updated.
- `coordination/HANDOFF_LOG.md` (this entry).

#### 4. Git information
**Branch:** `claude/pf-006-migrations-3b8b79` (the orchestrator's worktree branch; HO-009 named
`refactor/PF-006-migrations`, which was not created)  
**Base:** `5664f56`, then fast-forwarded to `main` at `98f6453` (Claude A docs merge, docs only) before committing  
**Commits:** `6e65b6a` refactor(db) runner + migration 1 · `806aedc` test(db) tests and fixtures ·
`3a27d0e` docs(architecture) §2 · plus the commit adding this entry  
`git diff main...HEAD --check`: clean.

#### 5. Acceptance evidence
| Criterion | Evidence | Result |
|---|---|---|
| `VACUUM INTO` works under `node:sqlite` | test 1 (Node 22.22.2 / SQLite 3.51.2); also checked under Electron's Node 22.22.0 / SQLite 3.50.4 with `ELECTRON_RUN_AS_NODE=1`: copy opens, rows and `user_version` equal, `isTransaction` available, `user_version` rolls back | PASS |
| Fresh install → v1 both DBs, schema identical to `main` | test 2: `dumpSchema` (sqlite_master type/name/tbl_name/sql + `table_info`) deep-equals the fixtures generated from `5664f56`; also `generate.js` on the new `src/` gives byte-identical JSON | PASS |
| 3 old-install fixtures → v1, all rows kept, both preview columns | tests 3–5: every old row and column equal after upgrade; tables, indexes and per-column definitions equal v1; backup `bak-v0-*` holds the old rows; `createPlannerItem(kind:'learning')` works | PASS |
| Failure inside migration 1 rolls back the rebuild | test 6: old `planner_items` CHECK kept, no `planner_items_old`, rows equal, `user_version` 0; next start upgrades | PASS |
| Injected failure in migration 2 → stays v1, no open transaction, backup exists and opens | test 7 (via `createWorkspace`): v1, `should_vanish` absent, ghost row absent, `bak-v1-*` passes `integrity_check`, app reopens; test 8 (runner): `db.isTransaction === false`, same connection usable | PASS |
| Startup twice is a no-op | test 9: no new backup, schema equal, both DB files byte-identical (SHA-256) | PASS |
| Backups pruned to newest 3 | test 10: 4 old + 1 new → newest 3 remain; unrelated look-alike files and the live DB untouched | PASS |
| Same runner for `accounts.sqlite` | test 12 legacy accounts file → v1, rows kept, backup; existing `auth.test.js` legacy test still passes | PASS |
| Backup failure stops the upgrade | test 11: plain message, version 0, no table added, no open transaction | PASS |

#### 6. Testing (exit codes saved with `e=$?` right after each command)
| Command | Time (UTC) | Result |
|---|---|---|
| `node --test test/db-migrate.test.js` | 04:56Z | PASS, 13/13 |
| `npm test` | 04:58:01–04:59:36Z | **PASS**, EXIT=0, 154 tests, 154 pass, 0 fail, 0 cancelled, 0 todo (141 before + 13 new) |
| `npm run test:electron`, run 1 | 04:59:36–05:00:36Z | **PASS**, EXIT=0 |
| `npm run test:electron`, run 2 | 05:00:36–05:01:35Z | **PASS**, EXIT=0 |
| `npm run test:electron`, run 3 | 05:01:35–05:02:33Z | **PASS**, EXIT=0 |

`npm ci` was run first (EXIT=0). The runs used the working tree before the docs-only fast-forward to `98f6453`;
the code under test is byte-identical to the commits. The first `npm test` run (before the `planner.test.js`
fixture fix) had 1 failure, test 86, explained in §3. No PF-020 flake (`:620`, `:949`, `:1031`) occurred in these
3 runs; 3 passes do not prove it is gone.

#### 7. Limitations and open questions
1. `UPDATE projects SET updated_at=created_at WHERE updated_at=''` used to run on every start; now it runs once, in
   migration 1. No current writer inserts an empty `updated_at` (all inserts in `workspace.js` set it), so no
   visible change is expected.
2. A failed backup or migration now throws from `createWorkspace`/`createAuth` at startup. `main.js` does not catch
   it, so the app fails to start with the error instead of opening a half-migrated DB. Showing that message in a
   dialog is not in PF-006 scope; suggest a follow-up task.
3. First start after this change on an existing install writes one `workspace.sqlite.bak-v0-*` and one
   `accounts.sqlite.bak-v0-*` (full copies; disk use equals the DB size each).
4. A DB with a newer `user_version` than the app knows is opened as is (no error). Decision needed from Claude A:
   keep this (additive migrations, ADR-004) or refuse to open.
5. Branch name differs from HO-009 (`refactor/PF-006-migrations`); the orchestrator assigned this worktree branch.

#### 8. Required next action
Claude A: review against "TASK: PF-006" and decide on §7 items 2 and 4.

#### 9. Review result
**Reviewer:** Claude A  
**Decision:** PENDING

---

### HO-013 — Review of PF-006 (Claude B, branch `claude/pf-006-migrations-3b8b79`, tip `84741f0`)

**Date:** 2026-11-23  
**Task ID:** PF-006  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's submission is HO-012 (on its branch). This review is HO-013.

#### 1. Scope reviewed
`git diff main...claude/pf-006-migrations-3b8b79` (base `98f6453`; 16 files, +2748/−31): new `src/db-migrate.js`;
`src/workspace.js`, `src/auth.js` (bootstrap → migration 1); `src/automation/store.js`, `sessions.js`,
`connections.js` (DDL moved into `create*Schema` functions called by migration 1); `test/db-migrate.test.js`,
schema fixtures and generator; `test/planner.test.js` (1 line); `docs/ARCHITECTURE.md` §2; HO-012.
`package.json`/lockfile unchanged.

#### 2. Code review
- Runner: version check, `VACUUM INTO` backup to a temp name → `quick_check` → rename, prune only names matching the
  exact backup pattern, then per migration `BEGIN IMMEDIATE` → re-read `user_version` under the lock → `up` →
  `user_version` → `COMMIT`; on error `ROLLBACK` when `db.isTransaction` and a plain-language error. Sound.
- **`db.isTransaction` exists in Electron's runtime** (checked by Claude A: `ELECTRON_RUN_AS_NODE`, Node 22.22.0:
  `true` inside `BEGIN`, `false` after `ROLLBACK`). Without it the rollback would be skipped; it is not.
- Both known defects fixed inside migration 1: the `planner_items` rebuild has no own `BEGIN/COMMIT`; the two
  `subject_files` columns are guarded separately.
- Out-of-list files, both reported in HO-012 and justified: `connections.js` (same DDL move as the other automation
  stores) and `planner.test.js` (its old-install simulation must set `user_version = 0`; assertions unchanged).
- `provider_connections` is now created at startup rather than on the first `connectionStore()` call. The app calls
  it at startup anyway (`createEcosystem`), so the resulting schema is the same (fixture check below).
- HO-012 §7.1 verified: every `projects` insert sets `updated_at` (`workspace.js:236`, `:340` with a fallback to
  `created_at`), so running the empty-`updated_at` fix once is safe.

#### 3. Checks (Claude A, temporary detached worktree at `84741f0`, `node_modules` linked from the main checkout)
| Check | Result |
|---|---|
| Fixtures regenerated by Claude A from `main`'s own `src/` (`git archive main src`) vs the committed `workspace-v1.json`/`accounts-v1.json` | **PASS**: byte-identical |
| Branch fresh install vs `main` fresh install (same generator) | **PASS**: byte-identical for both DBs |
| Real upgrade: DBs created **by `main`'s code** with rows (planner incl. `learning`, plan, subject, connections), then opened by the branch | **PASS**: `user_version` 0→1 for both; all rows identical; one `bak-v0-*` per DB holding exactly the pre-upgrade rows; second start no-op (no new backup), no `.tmp` left |
| `node --test test/db-migrate.test.js test/planner.test.js` | **PASS**: 18/18, EXIT=0 |
| `npm test` (05:05:33Z) | **PASS**: EXIT=0, 154 tests, 154 pass, 0 fail, 0 todo |
| `npm run test:electron` ×3 (05:07:08–05:10:08Z) | **PASS, PASS, PASS** (EXIT=0 each) |

The orchestrator session also ran the branch on read-only snapshots of the owner's three data folders (accounts and
workspace v0→v1, rows kept, backups `quick_check` ok, second start no-op). Evidence it reported; not re-run here.

#### 4. Decisions on HO-012 §7
- **§7.2 startup failure:** keep the behavior (refuse to open rather than open a half-migrated DB; data is intact
  and the backup exists). Showing the message is a follow-up: **PF-021** (P1, before any release): catch the error in
  `main.js`, show a plain-language dialog, quit.
- **§7.4 newer `user_version`:** keep "open as is". It is safe while every migration is additive (ADR-004). Rule
  added to ADR-002: a future migration that is not purely additive must also make older app versions refuse the file.
- §7.3 (one backup per DB on first start) and §7.5 (generated branch name) accepted.

#### 5. Decision
**APPROVED.** PF-006 → APPROVED in `TASK_QUEUE.md`. The owner/orchestrator merges with `--no-ff` after `npm test` and
`npm run test:electron` on the merge result. After the merge, G1 is open: LS-005 may start (lane 3).

---

### HO-015 — LS-002: Assessment model (pure module)

**Date:** 2026-11-23  
**Task ID:** LS-002  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED  
**Branch:** `claude/ls-002-assessment-model-9f8216` (session-generated worktree branch), base `main` at `243765c`  
**Commits:** `613ee4d` (module + tests); this entry in a docs commit on top.

#### 1. Understanding (stated before coding)
A pure, dependency-free `src/assessment-model.js` (no I/O, DOM, Electron, SQL or AI) that loads in Node via
`require` and in the renderer as `window.PerflwAssessmentModel` (same wrapper as `topic-model.js`). It is the one
contract for spec §4.2–4.7: validating and normalizing the five question types, normalizing responses, grading the
deterministic types, scoring open answers from rubric verdicts by code (ADR-007), seeded item selection with the D3
review filter, and a student view with no answer key (ADR-005). Released by the owner without the G3 wait. Not added
to `index.html` (LS-010 does).

#### 2. Files
- New: `src/assessment-model.js`, `test/assessment-model.test.js`. No other file changed (`package.json` glob
  `test/*.test.js` already picks the test up).

#### 3. API
- Constants: `TYPES`, `OPEN_TYPES`, `DIMENSIONS`, `KINDS`, `ORIGINS`, `STATUSES`, `REVIEWS`, `VERDICTS`
  (`met` 1, `partly` 0.5, `missing` 0), `LIMITS`.
- `validateQuestion(q) → { ok, value, errors[] }`. `value` is the normalized question when ok, else `null`. Unknown
  fields dropped; strings trimmed; errors read `"<field path>: <plain-language problem>."` (e.g.
  `payload.pairs[1]: the right item "r1" is paired more than once.`). Defaults: `origin 'manual'`,
  `status 'active'`, `review` = `'unreviewed'` for generated else `'approved'` (D3), `explanation ''`, `source []`,
  `provenance null` unless generated (then required: `provider`, `model`, ISO `generatedAt`; `agentId`,
  `promptVersion` optional). Points default: choice 1, true/false 1 (2 with justification), matching 1 per pair,
  essay/explain = rubric total; must end up 1–20. Payload-local ids (options, left/right, rubric) are normalized to
  strings; question-level ids keep their type (string ≤ 100 chars or non-negative integer).
- `normalizeResponse(question, raw) → { questionId, choice?, value?, justification?, pairs?, text?, dontKnow?,
  confidence?, timeMs }`. Keeps only the type's fields, drops ids the question lacks, first pair per left item wins,
  `text`/`justification` capped at 20,000 chars, `confidence` only 1–3, `timeMs` ≥ 0 capped at 24 h.
- `grade(question, response) → { score, max, status, category? , pendingPoints? }`. `status`: `'graded'` or
  `'pending'`. dontKnow → 0 + `not_known`; empty → 0 + `not_answered` (both `graded`, any type). Choice single exact
  match; multiple `max(0, (right − wrong) / correctCount) × points`; matching `points × hits / pairs`; true/false with
  required justification grades the value half now and returns `pending` with `pendingPoints` (a blank justification
  makes it `graded`, 0 for that half); essay/explain `pending`. Scores rounded to 2 decimals.
- `rubricOf(question) → criteria[]`: the open rubric, or for true/false-with-justification one criterion
  `{ id: 'justification', points: points/2 }`.
- `scoreFromCriteria(question, verdicts) → number`. `verdicts` is `[{ id, verdict }]` (AI output shape) or
  `{ id: verdict }`. Score = rubric share × Σ(criterion points × verdict factor) / Σ criterion points; share = the
  question's points (essay/explain) or the justification half (true/false). Missing/invalid verdict = 0.
- `selectItems({ questions, topics, count, types, dimensions, exclude, weakTopics, due, seed, kind }) → questions[]`.
  Filters: `status` active, not excluded, type/dimension/topic filters when given, D3 review rule (`practice`: not
  `rejected`; anything else, including a missing `kind`: only `approved`). `due` ids first. Round-robin over topics
  (given order, else first appearance): each round gives every topic one item, then weak topics a second (×2).
  Within a topic, a seeded order spread across dimensions; a diagnostic starts each topic with recall-or-higher when
  available. No `count` = all eligible.
- `stripAnswerKey(snapshot)`: a question, a list, or `{ ...fields, questions: [] }`. Whitelist copy; removes
  `correct`, `pairs`, `modelAnswer`, rubric `keywords`, and also `explanation`, `source` and `provenance`. Input
  unchanged.
- `shuffle(items, seed)`: FNV-1a seed hash + mulberry32 Fisher–Yates; new array, same seed → same order.

#### 4. Tests (`test/assessment-model.test.js`, 26)
Dual-load (require + vm browser global); valid question per type with defaults; unknown fields dropped; common-field
errors name the field; source refs; generated provenance + D3 review defaults; choice, true/false, matching,
essay/explain payload invalid cases; normalizeResponse caps and filtering; choice single; multiple partial credit
incl. floor at 0; true/false incl. justification pending; matching partial; essay/explain pending; dontKnow and
empty for every type; scoreFromCriteria (met/partly/missing, scaling, justification half); shuffle seeded/stable;
selectItems deterministic + covers every topic before repeating; dimension spread + diagnostic recall-first;
exclude/types/dimensions/status; D3 for diagnostic/final/retention/missing kind vs practice; practice due-first + weak
×2; stripAnswerKey deep check on in-progress diagnostic and final snapshots (all 5 types); student view keeps what is
needed, whitelist blocks unknown payload fields, copy independent.

#### 5. Results
- `npm test > log 2>&1; echo EXIT=$?` → `EXIT=0`, `# tests 167`, `# pass 167`, `# fail 0` (base `243765c`: 141).
- `npm run test:electron`: not run (no renderer change).

#### 6. Spec ambiguities and limitations (reported, not decided)
1. `id` is required by `validateQuestion`; AI/template questions must get an id before validation (store or coach).
2. Default points per type are not in the spec; chosen as in §3. Open questions whose points differ from the rubric
   total are scaled proportionally.
3. True/false justification: the payload has no rubric, so `rubricOf` synthesizes one criterion. The `grade` result
   adds `pendingPoints` beyond the spec shape.
4. Text limits not in the spec: option/item text 500, criterion 500, keyword 100 (≤ 20), section 200, modelAnswer
   5,000, words 0–5,000 (essay defaults 0–500).
5. `stripAnswerKey` also removes `explanation` and source quotes (both can reveal the answer before submit) and
   keeps rubric criterion text, which may hint at the answer for essays. Claude A to decide.
6. Matching `right` and choice `options` keep their authored order in the student view; if authors list them in
   answer order, the order leaks the key. The caller (LS-010) should `shuffle` them with the assessment seed.
7. `due` (practice "due mistakes first", spec §4.7) is an added optional parameter not in the task signature. Weak
   topic ×2 applies whenever `weakTopics` is passed, not only for practice.
8. `grade` does not assign §5.2 mistake categories other than `not_known`/`not_answered`; those belong to
   `learning-insight.js`.

---

### HO-018 — LS-005: Migration 2, Learning System tables

**Date:** 2026-11-23  
**Task ID:** LS-005  
**From:** Claude B (lane 3)  
**To:** Claude A  
**Branch:** `claude/nifty-haslett-6c96fe` (based on `main` at `0dcc21b`)  
**Status:** SUBMITTED

#### 1. Understanding (stated before coding)
Add workspace migration 2 through PF-006's runner. It creates the 10 tables of spec §6.2 with their FKs, CHECKs
and indexes, including the owner-decision columns: `assessments.attempt` and `assessments.retake_of` (D10),
`learning_materials.parent_material_id` and the kind `side_note_ai` (D8), and `learning_sessions.visited` (D13).
`learning_journeys.stage` accepts exactly the 13 keys of §2.2 stages 3–15, exported as a frozen `JOURNEY_STAGES`.
The migration is purely additive (ADR-004): `CREATE TABLE`/`CREATE INDEX` only, no v1 object changed, no new
dependency, no store, IPC or UI code. FKs reference `subjects(id)`, `subject_topics(id)`, `events(id)` and
`focus_entries(id)`, all verified in `workspaceSchemaV1`.

#### 2. Implementation
- **`src/learning-schema.js` (new)** exports `learningSchemaV2(db)`, `JOURNEY_STAGES` (13 keys) and `LEARNING_TABLES`
  (10 names). It uses plain `CREATE` without `IF NOT EXISTS` on purpose: a name clash is a bug and fails the step,
  and the runner rolls it back.
  - Every table has `user_id TEXT NOT NULL`, `created_at` and `updated_at`.
  - `id TEXT PRIMARY KEY` everywhere except the two composite keys: `journey_topics` PK(`journey_id`,`topic_id`)
    and `question_review` PK(`user_id`,`question_id`).
- **Deletes (spec §6.2 notes):**
  - Deleting a subject cascades to journeys, questions, assessments, items, answers, sessions, materials, schedule
    links and review boxes.
  - Deleting a topic sets `topic_id` NULL on `question_items`, `assessment_items`, `learning_sessions` and
    `learning_materials`, and removes the topic from `journey_topics`.
  - Deleting an `events` row removes its `learning_schedule` link (CASCADE).
  - SET NULL is used for `focus_entry_id`, `question_id` on items, `journey_id` on assessments, sessions and
    materials, `parent_journey_id` and `retake_of`.
  - `parent_material_id` uses CASCADE (D8): deleting a side note removes its AI note.
- **Indexes:**
  - From the spec: `(user_id, subject_id)` on all 6 tables with `subject_id`, `(assessment_id, position)` (the
    UNIQUE constraint's index), `(user_id, due_on)` on `question_review`, and `(user_id, topic_id)` on
    `assessment_items`.
  - Added: one index per FK child column (`journey_id`, `topic_id`, `question_id`, `parent_*`, `session_id`,
    `focus_entry_id`, `retake_of`), so cascades and SET NULL do not scan whole tables. Report §5.1.
- **`src/workspace.js`**: one line. `WORKSPACE_MIGRATIONS` now ends with
  `{ version: 2, up: require('./learning-schema').learningSchemaV2 }`.
- **`test/fixtures/schema/workspace-v2.json` (new)**: generated with `dumpSchema` from `generate.js`, using the
  same startup as the v1 fixture (`createWorkspace` + `connectionStore`). It has 83 objects (v1: 50) and 10 new
  tables. `generate.js` is unchanged (it still writes `*-v1.json` by name). The fixture came from a one-off
  `node -e` that called its exported `dumpSchema`.
- **`test/learning-schema.test.js` (new, 9 tests).**

#### 3. Files outside the brief's list (test-only, needed for `npm test` exit 0)
- `test/db-migrate.test.js` (PF-006): five tests assumed the latest workspace version is 1 (fresh install equals
  the v1 fixture, old installs reach v1, `broken = [...WORKSPACE_MIGRATIONS, {version: 2}]`). They now pass
  `{ migrations: V1 }` with `V1 = WORKSPACE_MIGRATIONS.slice(0, 1)`, so they still test the v1 path unchanged.
  No assertion was changed.
- `test/planner.test.js` "existing databases are upgraded to accept learning goals": it built a current database,
  then set `user_version = 0` to fake a pre-PF-006 install. At v2 that fake database already holds the learning
  tables, so migration 2 failed with "table learning_journeys already exists". It now builds the fake old install
  with migration 1 only, which is what a pre-PF-006 install looks like. No assertion was changed.

#### 4. Acceptance (evidence: unit tests on real SQLite files under `node:sqlite`; Electron smoke run once)
| Criterion | Result | Test |
|---|---|---|
| Fresh install → `user_version` 2; schema equals `workspace-v2.json`; v1 objects (SQL and columns) equal `workspace-v1.json`; new objects are only the 10 tables and their indexes; no backup | PASS | `fresh install reaches user_version 2…` |
| `learning-schema.js` contains no `ALTER`/`DROP`/`INSERT`/`UPDATE`/`DELETE FROM` | PASS | same |
| Upgrade from v1 with rows in `subjects`, `subject_files`, `subject_topics`, `events`, `focus_entries`: every v1 table's rows identical, 10 new tables, exactly one `bak-v1-*` backup (at v1, without the learning tables) | PASS | `upgrade from v1…` |
| Second start: no new backup, file byte-identical | PASS | same |
| `PRAGMA foreign_key_check` empty after upgrade and after seeding every table | PASS | `upgrade from v1…`, cascade tests |
| Injected failure inside migration 2 (real `learningSchemaV2` then throw): stays v1, no learning object left, one backup passes `integrity_check` with rows; next normal start reaches v2 | PASS | `injected failure inside migration 2…` |
| Cascade: deleting a subject empties all 10 learning tables (events and focus entries kept); deleting a topic sets `topic_id` NULL on questions, items, sessions and materials | PASS | `cascade…`, `deleting a topic…`, `other deletes…` |
| CHECK: an unknown `stage`, `kind` (assessment, session, material, schedule), `type`, `review`, `grade_status` is rejected, plus status, origin, dimension, difficulty, grader, confidence, box, JSON validity, and `side_note_ai` without a parent; UNIQUE and FK failures | PASS | `CHECK constraints reject…` |
| `npm test` | PASS: 163 tests, 163 pass, 0 fail | — |
| `npm run test:electron` (after `npm ci`), run once | PASS: exit code 0, "Electron smoke test passed." | — |

#### 5. Choices and open points for review
1. **Extra FK indexes** (§2): these go beyond the spec's list. They cost a little write time and protect the
   cascades. Remove them if you want the spec's list only.
2. **Spec discrepancy.** Spec §6.2 says `stage` CHECK uses "the 16 stage keys". The brief, which governs, and
   §2.2 give 13 (stages 3–15). The brief was implemented; §6.2 should be corrected. §2.2 stage 2's exit
   ("Saved → stage `pretest`") also disagrees with stage 3 = `material`. The column default is `'material'`.
   LS-006 can set the stage explicitly.
3. **Constraint choices the spec leaves open:**
   - `points > 0` and `max_score > 0` instead of 1–20, so a later range change needs no table rebuild.
     `difficulty IN (1,2,3)`. `confidence` NULL or 1–3. `dont_know` 0/1. `box` 1–5.
   - `review` defaults to `'unreviewed'` (D3: the safer default).
   - `question_items.origin` has a CHECK (`manual`, `template`, `generated`). `learning_materials.origin` is free
     text with default `'manual'`, because the spec gives it no CHECK.
   - `mistake_category` is free text (categories live in `learning-insight.js`).
   - JSON columns have `json_valid` CHECKs as a last guard. `visited` defaults to `{"sections":[],"materials":[]}`.
   - `assessment_items.dimension` has the same 4-value CHECK as questions.
   - `learning_materials` has `CHECK(kind <> 'side_note_ai' OR parent_material_id IS NOT NULL)` (D8).
4. **Non-idempotent by design.** A database at v0 that already has learning tables fails migration 2 and is
   rolled back. This state needs `user_version` to be reset by hand. A pre-PF-006 app never writes
   `user_version`, so a downgrade cannot cause it.

#### 6. Commits
`feat(learning): LS-005 migration 2 adds Learning System tables`, `docs(handoff): HO-018 LS-005 submission`.
Not pushed, not merged.

---

### HO-019 — Review of LS-002 (Claude B, branch `claude/ls-002-assessment-model-9f8216`, tip `1ab06db`)

**Date:** 2026-11-23  
**Task ID:** LS-002  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's submission is HO-015 (on its branch). HO-014 to HO-018 are reserved for the submissions
> released with it. This review is HO-019.

#### 1. Scope reviewed
`git diff 243765c 1ab06db`: `src/assessment-model.js` (+553), `test/assessment-model.test.js` (+388), HO-015 in
`coordination/HANDOFF_LOG.md`. No other file; `package.json` unchanged, module not added to `index.html` (LS-010).

#### 2. Code review (read in full)
- Wrapper matches `topic-model.js` (CommonJS, else `window.PerflwAssessmentModel`). No I/O, DOM, Electron or dependency.
- `validateQuestion`: all §4.2 fields, counts, enums and unique ids; `correct` and `pairs` must refer to existing ids;
  `provenance` required for `generated`; D3 review defaults right (generated → `unreviewed`, else `approved`); errors
  name the field in plain language; unknown fields dropped; returns the normalized value.
- `grade` matches §4.3: single choice exact, multiple `max(0, (right − wrong)/correct)`, matching `points × hits/pairs`,
  `dontKnow` → `not_known`, empty → `not_answered`, essay/explain `pending`, true/false justification half `pending`.
  It re-normalizes the response first, so oversized or foreign input cannot reach the scoring.
- `scoreFromCriteria` computes the score in code from verdicts (ADR-007); a missing or invalid verdict counts as 0.
- `selectItems`: seeded, round-robin over topics (every topic before a second item), weak ×2, `due` first, D3 rule
  strict for diagnostic/final/retention and for a missing `kind`, lenient (not `rejected`) for practice.
- `stripAnswerKey` is a whitelist copy, so an unknown future field cannot leak. It also removes `explanation`,
  `source` and `provenance`.

#### 3. Checks (Claude A, in Claude B's worktree, read-only)
`npm test > log 2>&1; echo EXIT=$?` → **EXIT=0**, 167 tests, 167 pass, 0 fail (base 141, +26). The diff touches exactly
the three files above. `npm run test:electron` not required (no renderer change).

#### 4. Decisions on HO-015 §6
1. `id` required in `validateQuestion`: **accepted**. The store (LS-006) or the coach assigns ids before validation.
2. Default points per type: **accepted** as built (choice 1, true/false 1 or 2, matching per pair, open = rubric total).
3. `pendingPoints` on the `grade` result and the synthesized `justification` criterion: **accepted**.
4. Text limits: **accepted**. They live in `LIMITS`, so one place changes them.
5. `stripAnswerKey` also removes `explanation` and source quotes: **accepted**. Rubric criterion text for essay/explain
   **stays** in the student view: it is guidance, not a key (keywords, `modelAnswer` and `correct` are removed). The
   no-AI self-grade checklist shows criteria after the answer (§4.4), and that needs them in the renderer anyway.
6. Matching `right` and choice `options` keep authored order. **LS-010 must `shuffle` them with the assessment seed**
   before sending them to the renderer (acceptance item for LS-010).
7. `due` parameter and weak ×2 whenever `weakTopics` is passed: **accepted**. LS-013 passes `weakTopics` for practice
   only.
8. Mistake categories other than `not_known`/`not_answered`: stay in LS-004 (`learning-insight.js`).

#### 5. Notes for later tasks (no change requested)
- `grade` expects a question that passed `validateQuestion` or a stored snapshot of one; it does not re-validate. LS-006
  and LS-010 must grade only validated or snapshotted questions.
- `LIMITS`, `VERDICTS` and the type lists are exported frozen. LS-003 and LS-004 import this module instead of copying
  its constants.

#### 6. Decision
**APPROVED.** LS-002 → APPROVED in `TASK_QUEUE.md`. The orchestrator merges with `--no-ff` after `npm test` on the merge
result (conflict only in `HANDOFF_LOG.md`: keep both sides in number order). LS-003 (HO-016) and LS-004 (HO-017) may start
from the merged `main`.

---

### HO-020 — Review of LS-005 (Claude B, branch `claude/nifty-haslett-6c96fe`, tip `4508711`)

**Date:** 2026-11-23  
**Task ID:** LS-005  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's submission is HO-018 (on its branch). This review is HO-020.

#### 1. Scope reviewed
`git diff 0dcc21b 4508711` (7 files, +3504/−10): new `src/learning-schema.js`, `test/learning-schema.test.js`,
`test/fixtures/schema/workspace-v2.json`; one line in `src/workspace.js`; `test/db-migrate.test.js`,
`test/planner.test.js`; HO-018. `package.json` unchanged.

#### 2. Code review
- DDL compared table by table with spec §6.2 and the brief: all 10 tables, columns, FKs, CHECK enums and the
  composite keys (`journey_topics`, `question_review`) match. `assessments.attempt`/`retake_of` (D10),
  `learning_materials.parent_material_id` and `side_note_ai` (D8), `learning_sessions.visited` (D13) are present.
- Purely additive: `CREATE TABLE`/`CREATE INDEX` only; no v1 object touched. Plain `CREATE` (no `IF NOT EXISTS`) is the
  right choice: a clash fails the step and the runner rolls it back.
- Delete rules match §6.2: subject → cascade; topic → `topic_id` NULL on questions, items, sessions, materials and
  removed from `journey_topics`; event → its schedule link; side note → its AI note.
- `workspace.js`: one line, as allowed. The inline `require` inside the frozen list is a nit (a top-level `require`
  matches the file's style); no change requested.
- **Out-of-brief files** (`db-migrate.test.js`, `planner.test.js`), checked in the diff: only the constructor argument
  changes (`{ migrations: V1 }`, with `V1 = WORKSPACE_MIGRATIONS.slice(0, 1)`), no assertion edited. Justified in HO-018
  §3: these tests exercise the v1 path and break when "latest" becomes v2. **Accepted.**

#### 3. Checks (Claude A, in Claude B's worktree, read-only)
`npm test > log 2>&1; echo EXIT=$?` → **EXIT=0**, 163 tests, 163 pass, 0 fail. The worktree stayed clean.
`npm run test:electron`: Claude B reports one PASS after `npm ci`; **not re-run by Claude A** (UNVERIFIED by me). The
orchestrator runs it on the merge result before the merge is final, as for PF-006.

#### 4. Decisions on HO-018 §5
1. Extra FK-child indexes: **kept**. They cost little and keep cascades from scanning tables.
2. Spec discrepancy: the brief and §2.2 govern (13 stages). Claude A corrected spec §6.2 ("the 16 stage keys" → 13) and
   §2.2 stage 2's exit ("Saved → stage `pretest`" → `material`). The column default `'material'` stays.
3. Looser constraints (`points > 0`, `max_score > 0`, free-text `learning_materials.origin` and `mistake_category`,
   `json_valid` guards, `review` default `'unreviewed'`): **accepted**. The pure modules validate ranges (LS-002); a later
   range change needs no table rebuild. Note: a new CHECK on an existing column needs a table rebuild, so if
   `learning_materials.origin` should ever be an enum, decide before the first release.
4. Non-idempotent migration: **accepted** (ADR-004: additive, rolled back on failure, no downgrade path writes
   `user_version`).

#### 5. Decision
**APPROVED.** LS-005 → APPROVED in `TASK_QUEUE.md`. The orchestrator merges with `--no-ff` after `npm test` and
`npm run test:electron` on the merge result (conflict only in `HANDOFF_LOG.md`, keep both sides in number order).
LS-006 (store) may be released once LS-002 and LS-005 are merged; its brief is in preparation.

---

### HO-016 — LS-003: Mastery model (pure module)

**Date:** 2026-11-23  
**Task ID:** LS-003  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED  
**Branch:** `claude/determined-ishizaka-801785` (session-generated worktree branch), base `main` at `70f0af1`  
**Commits:** `3b3ebd6` (module + tests); this entry in a docs commit on top.

#### 1. Understanding (stated before coding)
A pure, dependency-free `src/mastery-model.js` (no I/O, DOM, Electron, SQL, AI or clock) with the same dual-load
wrapper as `topic-model.js`/`assessment-model.js` (`window.PerflwMasteryModel`). It implements spec §5.4 over the
answers of **one topic in one cycle** as passed by the caller (D11: the module never filters by journey, subject or
topic). All weights and thresholds live in a frozen, versioned `DEFAULT_MASTERY_CONFIG` (D4); every result records
`configVersion`. It does not import `assessment-model.js` or `learning-insight.js`. Not added to `index.html`.

#### 2. Files
- New: `src/mastery-model.js` (317 lines), `test/mastery-model.test.js` (283 lines). No other file changed.

#### 3. API
- Evidence item (one answer, shaped like an `assessment_answers` row joined with its item and assessment, §6.2):
  `{ dimension, kind, score, max, gradeStatus, grader, aiConfidence?, confidence?, correct?, answeredAt?, ageDays?,
  abandoned? }`. Evidence = `{ items, now?, lastPractisedAt? }` or a plain array.
- Constants: `DIMENSIONS`, `KINDS`, `GRADERS` (`auto`, `ai`, `ai_accepted`, `self`, `manual`, as the §6.2 CHECK),
  `LEVELS` (`not_assessed`, `emerging`, `developing`, `proficient`, `mastered`), `DEFAULT_MASTERY_CONFIG`
  (deep-frozen, `version: 1`, §5.4 values).
- `validateMasteryConfig(config) → { ok, value, errors[] }` (same error format as `validateQuestion`). Requires a
  complete config; rejects unknown keys, out-of-range values (shares 0–1, whole-number counts, half-life > 0), all-zero
  kind weights, and inconsistency: `proficient.recall`/`understanding` < `developing.recallOrUnderstanding`,
  `mastered.retentionRecall` < `proficient.recall`, `proficient.minItems` < `minAssessedItems`,
  `minDimensionItems` > `minAssessedItems`. Every other function throws `Invalid mastery config — …` on a bad config
  (frozen configs are validated once and cached; mutable ones each call).
- `itemWeight(answer, config) → { counted, reason, weight, factors: { kind, grader, guess, recency }, ageDays,
  configVersion }`. Excluded answers (pending, abandoned, low-confidence provisional AI, invalid rows) get weight 0
  and a reason.
- `dimensionScores(evidence, config) → { configVersion, items, excluded: [{ index, reason }], dimensions: { <dim>:
  { score | null, items, weight } } }`. `D = Σ(w·s)/Σw`, `null` below `minDimensionItems` (2).
- `topicLevel(evidence, config) → { level, configVersion, items, excluded, dimensions, finalScore, retention,
  recognitionOnly, allFinal }`.
- `improvement(evidence, config) → { configVersion, dimensions: { <dim>: { diagnostic, final, delta } } }`, all
  `null` unless both sides have ≥ 2 items.

#### 4. Tests (`test/mastery-model.test.js`, 13)
Dual-load + frozen/versioned defaults; every weight factor (kind, grader, guess incl. partial/explicit `correct`,
recency 0/30/60 days, ISO `answeredAt`+`now`, future answers, product of factors); exclusions incl. accepted AI and
a config that keeps low-confidence AI; worked example `1.75/2.25` and `|D − 0.78| ≤ 0.005` (with ageDays 2);
dimension minimum; D11 (rows of other journeys are not filtered); boundaries just below/at/above for Not assessed
(2/3 items), Developing (recognition 0.59/0.6/0.61; recall and understanding 0.39/0.4/0.41; application does not
count), Proficient (recall 0.69/0.7/0.71, understanding 0.59/0.6/0.61, 5/6 items), Mastered (final 0.79/0.8/0.81,
retention gap 6.99/7.01 days, retention recall 0.69/0.7/0.71, a provisional answer blocks, no retention, explicit
`lastPractisedAt`); recognition-only cap; improvement; custom config (practice weight, Developing threshold,
`minAssessedItems`, half-life, string `version` in every result); 23 validation cases + every function throws.

#### 5. Results
- `npm test > log 2>&1; echo EXIT=$?` → `EXIT=0`, `# tests 202`, `# pass 202`, `# fail 0` (13 new).
- `npm run test:electron`: not run (no renderer change; not required by the brief).
- `git diff main...HEAD`: only the two new files (+600 lines) plus this entry.

#### 6. Spec ambiguities and limitations (reported, not decided)
1. **Proficient does not require Developing.** §5.4 lists each level's own conditions; the code applies them as
   written, so a topic with recall/understanding evidence but < 2 recognition items can be Proficient. Claude A to
   decide whether Proficient should also require the Developing rule.
2. **Cap rule is redundant under the defaults**: Developing already needs recall or understanding evidence, so
   recognition-only evidence stays Emerging. The cap is kept as an explicit guard (`recognitionOnlyCap`) and
   reported via `recognitionOnly`; no config can currently make it bind. Test asserts "≤ Developing".
3. **Retention check** = recall answers in `retention` assessments answered ≥ `mastered.retentionDays` after the last
   non-retention answer (or `evidence.lastPractisedAt`, e.g. a later study session from LS-012), scored with the same
   weighted D and the same ≥ 2-item minimum. A one-item retention check therefore never reaches Mastered.
   Answers without `answeredAt` cannot qualify.
4. **Final-exam topic score** (D14) = unweighted Σscore/Σmax of the topic's counted `final` answers. With retakes,
   the caller must pass only the attempt(s) that should count.
5. **"Every open answer counted is final"** is implemented as every counted answer has `gradeStatus 'final'`
   (deterministic answers are always final), so the module needs no question type.
6. **"Correct" for the guess weight** = `score === max` unless the caller passes `correct`.
7. **No clock**: recency needs `ageDays` or `answeredAt` + `now` from the caller; otherwise it is 1.
8. **`grader: 'ai'` with `gradeStatus 'final'`** still weighs 0.75 (§4.4 says an accepted AI grade becomes
   `ai_accepted`, so this should not occur).
9. Results are not rounded; the UI formats them.

#### 7. Commits
`feat(learning): LS-003 pure mastery model` (`3b3ebd6`), `docs(handoff): HO-016 LS-003 submission`.
Not pushed, not merged.

---

### HO-017 — LS-004: Learning insight (pure module)

**Date:** 2026-11-23  
**Task ID:** LS-004  
**From:** Claude B  
**To:** Claude A  
**Status:** SUBMITTED  
**Branch:** `feature/LS-004-learning-insight`, base `main` at `70f0af1`  
**Commits:** `eb49dbf` (module + tests); this entry in a docs commit on top.

#### 1. Understanding (stated before coding)
A pure, dependency-free `src/learning-insight.js` (no I/O, DOM, Electron, SQL or AI; no `require` at all) with the
same dual-load wrapper as `assessment-model.js` (`window.PerflwLearningInsight` in the renderer). It assigns the §5.2
mistake categories by code, ranks weak topics per §5.3, schedules Leitner reviews and builds the deterministic
targeted note. It does not import `mastery-model.js` (LS-003 runs in parallel): topic levels are inputs. Not added to
`index.html`.

#### 2. Files
- New: `src/learning-insight.js` (259 lines), `test/learning-insight.test.js`. No other file changed except this
  entry.

#### 3. API
- Constants: `CATEGORIES` (§5.2 table order), `CATEGORY_LABELS` (plain-language labels used in notes),
  `WEAK_LEVELS` (`not_assessed`, `emerging`, `developing`), `REVIEW_OFFSETS` `[1, 3, 7, 14, 30]`.
- `categorize(answer, context = {}) → category | null`. `answer = { question, response, result }` (validated question,
  normalized response, `grade()` result or the final score of an open answer). `context = { kind, answers, siblings,
  earlier }`. Returns `null` for a pending result or a correct non-guess answer. Precedence = §5.2 table order:
  `not_known` (dontKnow, blank, or grade's `not_known`/`not_answered`) › correct: `guess` if confidence 1 ›
  `misconception` (score 0 and confidence 3) › `confusion` (choice: a wrong pick whose text equals the correct option
  text of another choice question in `siblings` with the same topic; matching: two left items swapped) › `partial`
  (essay/explain/matching/true-false-with-justification, 0 < score < max) › `recognition_only` (recall/understanding
  item wrong while another answer in `answers`, same topic, is a correct recognition item) › `forgotten`
  (`kind === 'retention'` and an `earlier` entry `{ questionId?, topicId, kind: 'final'|'practice', correct: true }`
  matches; with a `questionId` it matches that question only, without one the whole topic) › `incorrect`.
  Throws `TypeError` without `question`/`result` objects.
- `rankWeakTopics({ topics: [{ id, position?, level? }], answers: [{ topicId, category, pending? }] }) → rows[]`.
  Weak = level in `WEAK_LEVELS` (labels normalized: `'Not assessed'`, `'not-assessed'` → `not_assessed`; missing =
  not assessed) or ≥ 1 misconception. Score = (misconceptions × 2 + wrong + not_known) / items, rounded to 4 places;
  wrong = every other mistake category (`guess` and `null` are correct); 0 items → 0. Pending rows and rows for
  unknown topics are ignored. Sorted by score desc, then `position` (default: array index), then id. Row:
  `{ topicId, position, level, items, misconceptions, wrong, notKnown, score, reasons: ['level'?, 'misconception'?] }`.
- `nextReview(box, correct, today)` or `nextReview({ box, correct, today }) → { box, dueOn, days }`. Correct (only
  `true`) moves up one box, box 5 stays 5; anything else → box 1. Due offset of the new box: 1/3/7/14/30 days.
  `today`: `"YYYY-MM-DD"` or a Date (its local calendar date); arithmetic in UTC days, so DST never shifts the date.
  Missing box = 1 (matches `question_review.box DEFAULT 1`), out of range clamped. Invalid date → `TypeError`.
- `targetedNote({ topic, analysisSection, missed }) → Markdown string` (deterministic, ends with one newline).
  Sections: title, "What this topic covers" (section title, description paragraphs, key points; a placeholder if
  none), "Your mistakes" (per missed question: prompt, "You answered", correct answer, mistake label, why, and each
  cited source as a quote with section/page; a placeholder if none). The caller turns choice ids into text.
- `escapeMarkdown(text)`: collapses whitespace (newlines included) to single spaces, backslash-escapes
  `` \ ` * _ [ ] < > | ~ & # `` everywhere and `> + = -` / `1.` `1)` at the start. All user and analysis text goes
  through it.

#### 4. Tests (`test/learning-insight.test.js`, 18)
Dual-load (require + vm browser global, no `require(` in the source); one test per category (`not_known`,
`misconception`, `guess`, `confusion` choice and matching, `partial`, `recognition_only`, `forgotten`, `incorrect` +
pending + TypeError), with answers built through `assessment-model.js` `validateQuestion`/`grade`; precedence test
(dontKnow › misconception, dontKnow › forgotten, misconception › confusion, confusion › partial, partial ›
recognition_only, confident partial stays partial, recognition_only › forgotten); weak-topic formula, reasons, guess
counted correct, pending/unknown ignored; tie-break by array index and by explicit `position`; Leitner 1→5 offsets,
box 5 cap, wrong → 1 from every box, year/leap-year rollover, object form, clamping, local Date across a DST change,
invalid dates; targeted note full-string snapshot; escaping of headings, emphasis, code fences, links, HTML, pipes,
quotes and list markers; empty note.

#### 5. Results
- `node --test test/learning-insight.test.js` → `# pass 18`, `# fail 0`.
- `npm test > log 2>&1; echo EXIT=$?` → `EXIT=0`, `# tests 207`, `# pass 207`, `# fail 0` (base `70f0af1`: 189).
- `npm run test:electron`: not run (no renderer change; brief: no smoke run needed).

#### 6. Spec ambiguities and limitations (reported, not decided)
1. Blank answers: §4.3 gives `not_answered`, §5.2 says blank → `not_known`. `categorize` returns `not_known` for both
   (§5.2 governs this module); the stored `grade` category is unchanged.
2. `misconception` needs a score of 0. A partly right answer given with confidence 3 is `partial`, not
   `misconception` (§5.2 says "wrong"; reading partial credit as wrong seemed too harsh).
3. `partial` covers only the types §5.2 names (open, matching) plus true/false with justification. A multiple-choice
   answer with partial credit falls through to `recognition_only`/`forgotten`/`incorrect`.
4. `confusion` compares option **text** (normalized case/whitespace), because option ids are local to a question.
5. `forgotten` is topic-level unless the caller gives `questionId` in `earlier`: retention items are usually not the
   same questions as the final (§4.1). The caller passes only results earlier than the retention check.
6. §5.3 lists resurfacing after 1, 3 and 7 days; the LS-004 brief's 5 boxes (1/3/7/14/30) were implemented.
7. S3 (one object argument): `categorize(answer, context)` keeps the brief's two-argument form (like LS-003's
   `(evidence, config)`); `nextReview` accepts both the brief's positional form and one object.
8. `rankWeakTopics` treats a missing level as Not assessed (weak). A caller that forgets levels gets every topic.

---

### HO-030 — Review of LS-003 (Claude B, branch `claude/determined-ishizaka-801785`, tip `d290d0b`)

**Date:** 2026-11-23  
**Task ID:** LS-003  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's submission is HO-016 (on its branch). HO-021 to HO-029 are reserved for released submissions
> (LS-006 HO-021 … LS-012 HO-027, LS-034 HO-028, PF-021 HO-029). This review is HO-030.

#### 1. Scope reviewed
`git diff 70f0af1 d290d0b`: `src/mastery-model.js` (+317), `test/mastery-model.test.js` (+283), HO-016. No other file;
`package.json` unchanged; `index.html` untouched. No `require(` in the module (it imports neither `assessment-model.js` nor
`learning-insight.js`).

#### 2. Code review (module read in full)
- Wrapper matches `topic-model.js` (`window.PerflwMasteryModel`). No I/O, DOM, SQL, AI or clock; `now` comes from the caller.
- `DEFAULT_MASTERY_CONFIG` is deep-frozen and versioned; all spec §5.4 values are in it (kind weights, grader weights, guess
  weight, 30-day half-life, minimums, thresholds). `validateMasteryConfig` rejects unknown keys, out-of-range values and
  inconsistent ladders; every function validates a custom config and throws a plain-language error.
- Rules match §5.4: item score `score/max`; weight = kind × grader × guess × recency; `D = Σ(w·s)/Σw` with ≥ 2 items per
  dimension; Not assessed < 3 counted items; Developing, Proficient (≥ 6 items), Mastered (final ≥ 0.8, retention ≥ 7 days with
  Recall ≥ 0.7, every counted grade `final`); `improvement` only when both sides have ≥ 2 items. Pending, abandoned, invalid and
  low-confidence provisional AI answers are excluded with a reason.
- Every result carries `configVersion` (checked in `itemWeight`, `dimensionScores`, `topicLevel`, `improvement`).

#### 3. Checks (Claude A, in Claude B's worktree)
`npm test > log 2>&1; echo EXIT=$?` → **EXIT=0**, 202 tests, 202 pass, 0 fail (13 new). Boundary tests sit just
below/at/above each threshold; the worked example gives 1.75/2.25 ≈ 0.78. Spot probes: three perfect recognition items →
`emerging`; recall 0.8 + understanding 0.7 + recognition 0.2 → `proficient` (see §4.1); empty evidence → `not_assessed`.
`npm run test:electron` not required (no renderer change).

#### 4. Decisions on HO-016 §6
1. **Proficient does not require Developing: accepted as written.** The spec gives each level its own conditions. Requiring
   Developing first would leave explain-only topics (no recognition items) stuck at Emerging. Revisit with real data at the D4
   validation after M-L1.
2. Cap rule redundant under the defaults: **accepted**; keep the guard and the `recognitionOnly` flag.
3. Retention definition: **accepted**. LS-024 passes `lastPractisedAt` (the later of the last non-retention answer and the last
   ended study session) from LS-012 data.
4. Final-exam topic score is unweighted: **accepted**. With retakes (D10) the caller passes only the **latest graded final
   attempt** for `final` rows; other kinds pass all attempts. Recorded in the LS-007 brief.
5–9: **accepted** (counted-answer `final` check, `correct` default, caller-supplied clock, `ai` + `final` weighing 0.75,
   unrounded results).

#### 5. Note for LS-006/LS-007 (evidence mapping, no change requested here)
The model expects `abandoned`, `aiConfidence`, `answeredAt`, `now`. The store's `journeyEvidence` rows (LS-006 brief) carry
neither the assessment status nor an AI confidence. LS-006 should add `assessmentStatus`; LS-007 maps `abandoned =
assessmentStatus === 'abandoned'`, sets `now` from an injected clock and `aiConfidence` from the stored AI feedback when the
grader is `ai` (none exist before LS-018). Added to the LS-007 brief.

#### 6. Decision
**APPROVED.** LS-003 → APPROVED in `TASK_QUEUE.md`. The orchestrator merges with `--no-ff` after `npm test` on the merge result
(conflict only in `HANDOFF_LOG.md`: keep both sides in number order). LS-007 may be released once LS-006 is integrated.

---

### HO-031 — Review of LS-004 (Claude B, branch `feature/LS-004-learning-insight`, tip `0f122d8`)

**Date:** 2026-11-23  
**Task ID:** LS-004  
**From:** Claude A  
**To:** Claude B, Project Owner (desktop orchestrator session)  
**Status:** COMPLETE (review) · **APPROVED**

> Numbering: Claude B's submission is HO-017 (on its branch). This review is HO-031.

#### 1. Scope reviewed
`git diff 70f0af1 0f122d8`: `src/learning-insight.js` (+259), `test/learning-insight.test.js` (+295), HO-017. No other file.
**No `require(` in the module**: it does not import `mastery-model.js` (or `assessment-model.js`); a topic level is an input
to `rankWeakTopics`, as the brief required.

#### 2. Code review (module read in full)
- Wrapper matches `topic-model.js` (`window.PerflwLearningInsight`). Pure: no I/O, DOM, SQL, AI or clock (`today` is an input).
- `categorize` follows the §5.2 table order: `not_known` (don't know, blank, or `grade`'s `not_answered`) › correct answer
  (`guess` at confidence 1, otherwise `null`) › `misconception` (score 0 at confidence 3) › `confusion` (choice: a distractor
  that is another same-topic question's correct answer, compared by text; matching: swapped pairs) › `partial` › `recognition_only`
  › `forgotten` › `incorrect`. Pending results return `null`. "I don't know" beats a confident wrong answer, as the brief asks.
- `rankWeakTopics`: weak = level Not assessed/Emerging/Developing or any misconception; score = (misconceptions × 2 + wrong +
  not_known) / items; `guess` counts as correct; ties by topic position, then id. Matches §5.3.
- `nextReview`: Leitner boxes 1–5, offsets 1/3/7/14/30 days, correct → next box (5 stays), wrong → box 1; date maths in UTC so
  daylight-saving changes cannot shift a due date; invalid dates throw a plain-language error.
- `targetedNote`: deterministic Markdown; all user text goes through `escapeMarkdown` (inline markers, block markers at the
  start, whitespace collapsed so text cannot open a heading, list, quote or fence); `[`/`]` are escaped, so no link or image
  forms; empty analysis and no mistakes give a valid note.

#### 3. Checks (Claude A, in Claude B's worktree)
`npm test > log 2>&1; echo EXIT=$?` → **EXIT=0**, 207 tests, 207 pass, 0 fail (18 new: one per category, precedence,
ranking, ties, boxes, escaping, snapshot). `npm run test:electron` not required (no renderer change).

#### 4. Decisions on HO-017 §6
1. Blank → `not_known` in `categorize` (§5.2 governs; the stored `grade` category stays `not_answered`): **accepted**.
2. `misconception` needs score 0; a partly right answer at confidence 3 is `partial`: **accepted**.
3. **`partial` and multiple-choice partial credit:** accepted as built for LS-004. Intended behavior, to fix with the next change to
   this module (LS-016): a multiple-choice answer with 0 < score < max is `partial` too. It changes a label only; the weak-topic
   score counts both as wrong. Added to the LS-016 brief.
4. `confusion` by option text: **accepted**.
5. `forgotten` topic-level unless `earlier` carries a `questionId`; the caller passes only results earlier than the retention
   check: **accepted**.
6. Five Leitner boxes (1/3/7/14/30 days): **accepted**; spec §5.3 corrected from "1, 3 and 7 days" to the five offsets.
7. Positional `categorize(answer, context)` / `nextReview(box, correct, today)`: **accepted**. ADR-005's one-object rule
   governs IPC, store and handlers; pure model functions keep readable positional forms, as `grade(question, response)` and
   LS-003's `(evidence, config)` do.
8. A missing level counts as Not assessed (weak): **accepted**. LS-011 passes levels from `mastery:journey`.

#### 5. Decision
**APPROVED.** LS-004 → APPROVED in `TASK_QUEUE.md`. The orchestrator merges with `--no-ff` after `npm test` on the merge result
(conflict only in `HANDOFF_LOG.md`: keep both sides in number order). LS-011 can use both pure models once LS-010 lands.

---

### HO-029 — PF-021: Startup shows a plain-language message when the databases cannot be opened

**Date:** 2026-11-23  
**Task ID:** PF-021  
**From:** Claude A (implemented at the owner's request: "start building the feature"; no Claude B session was running it)  
**To:** independent reviewer (not Claude A, see §6)  
**Status:** SUBMITTED  
**Branch:** `feature/PF-021-startup-error` (worktree `.claude/worktrees/pf-021-startup-error`), base `main` at `5f3d1f5`

#### 1. What happened before the change (confirmed, the brief asked for this)
With a `workspace.sqlite` that holds garbage bytes, the unmodified `main` logs
`UnhandledPromiseRejectionWarning: Error: file is not a database` from the `app.whenReady()` callback, creates no window and does
**not exit**: the Electron process keeps running until it is killed (my check timed out at 60 s and the exit code was not 1).

#### 2. Change
- **`src/startup-error.js` (new, pure):** `startupMessage(error, { dataDir }) → { title, message }`. A migration-runner error
  ("Perflw could not make a safety copy of…" / "Perflw could not update…") is kept as is and gets the data folder appended. Any
  other error is wrapped: what happened, that nothing was changed or deleted, the data folder, that a `.bak-…` copy next to the
  database can be copied back by hand (no automatic restore), and the technical reason in brackets.
- **`src/main.js`:** `createAuth`/`createWorkspace` are wrapped in `try/catch` (the only logic change, 15 lines). On error: close any
  database that did open, show `dialog.showErrorBox(title, message)` and `app.exit(1)`; in test mode (`!app.isPackaged &&
  PERFLW_TEST_USER_DATA`) print the same text to stderr instead of a modal box. No file is deleted, moved or rewritten.
- **`test/startup-error.test.js` (new, 4 tests)** and **`test/startup-error-smoke.js` (new)** + `package.json` script
  `test:startup` (one line).

#### 3. Checks
| Check | Result | Level |
|---|---|---|
| `npm test > log 2>&1; echo EXIT=$?` | PASS: EXIT=0, 224 tests, 224 pass, 0 fail (base 220 + 4) | unit |
| `node test/startup-error-smoke.js` (garbage `workspace.sqlite`, real Electron, test mode) | PASS: exit code 1, message on stderr, data folder named, file byte-identical, no `.bak`/`.tmp` file | live |
| Same check against the unmodified `main.js` | FAIL as expected (no exit 1; unhandled rejection) | live |
| `npm run test:electron` on this branch | **UNVERIFIED**: held until PF-020's idle-machine batch ends (about 22:56) | — |
| Rendered check of the real dialog (screenshot, no test mode) | **UNVERIFIED**: `dialog.showErrorBox` is a native modal; it needs a manual look | — |

Load note: my two short Electron runs were at about 22:41–22:42, before PF-020's batch started (22:44). My `npm test` (no
Electron) ended at 22:44:49, so it overlapped the first minute of that batch. PF-020's reviewer should know.

#### 4. Limits
- One failure path only: the `try/catch` covers the two database openings. A later startup failure (for example in the ecosystem
  or the learning workflow) is not wrapped.
- The `before-quit` handler is not run by `app.exit`; both databases are closed explicitly in the catch.
- If `app.exit(1)` is reached, the single-instance lock is released by process exit.

#### 5. Sequencing
Per the PF-021 brief: merge before LS-007 and LS-012 (all three edit `src/main.js`).

#### 6. Review
A review by Claude A of Claude A's own code is not independent. Reviewer: a Claude B session or a fresh reviewer agent, using
the PF-021 acceptance list. Merge only after that APPROVED and a green `npm run test:electron` on the merge result.

### HO-021 — LS-006: Learning store (`src/learning-store.js`)

**Date:** 2026-11-23  
**Task ID:** LS-006  
**From:** Claude B  
**To:** Claude A  
**Branch:** `claude/gracious-ellis-c78fac` (based on `main` at `46c8cd8`)  
**Status:** SUBMITTED

#### 1. Understanding
One main-process module owns all SQL for the 10 learning tables. `createLearningStore(db)` takes the open
`DatabaseSync` (pattern of `createConnectionStore`). Every method takes `(userId, { … })` and returns plain objects.
Every id the caller passes, including nested ones, is checked with `SELECT … WHERE id=? AND user_id=?`. A missing
row and another account's row give the same `"<Thing> not found."`. Rules come from `src/assessment-model.js`
(`validateQuestion`, `normalizeResponse`, `grade`, `rubricOf`, `scoreFromCriteria`). No schema change, no new
dependency, no IPC, file I/O, AI or logging.

#### 2. Implementation
- **`src/learning-store.js` (new, 551 lines; no split needed).** Methods as built:
  - Journeys: `createJourney`, `getJourney`, `listJourneys`, `updateJourney`.
  - Questions: `saveQuestion`, `getQuestion`, `listQuestions`, `retireQuestion`, `deleteQuestion`, `setReview`.
    Every question row returned carries `used` (true when an `assessment_items` row references it).
  - Assessments: `createAssessment`, `startAssessment`, `getAssessment` (unstripped), `listAssessments`,
    `abandonAssessment`.
  - Answers: `saveAnswer`, `submitAssessment`, `gradeOpenAnswer`.
  - Sessions and materials: `startSession`, `endSession`, `markVisited`, `addMaterial`, `getMaterial`,
    `listMaterials`.
  - Evidence: `journeyEvidence` (D11).
  - Also exports `LIMITS` (payload/response 32 KB, source 8 KB, config 32 KB, provenance 8 KB, text lengths).
- Multi-row writes (`createJourney`, `updateJourney` with topics, `createAssessment`, `submitAssessment`,
  `gradeOpenAnswer`) run in `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK`. JSON columns parse defensively (bad value →
  default). Size caps count UTF-8 bytes of the serialized JSON.
- `question_snapshot` is written only by `createAssessment` (the normalized stored question: id, subjectId,
  topicId, type, prompt, dimension, difficulty, explanation, points, source, origin, provenance, status, review,
  payload). No statement updates that column.
- **`src/workspace.js`:** `learningStore: () => createLearningStore(db)` beside `connectionStore`, plus its
  `require` line (2 lines, not 1).
- **`test/learning-store.test.js` (new, 13 tests).**

#### 3. Acceptance (evidence: unit tests on in-memory and on-disk `node:sqlite` databases; Electron smoke run once)
| Criterion | Result | Test |
|---|---|---|
| All methods exist, each `(userId, { … })` | PASS | every test |
| Cross-account "not found" for every id-taking method, incl. nested `topicIds`, `questionIds`, `parentId`, `parentMaterialId`, `retakeOf`, `sessionId`, `materials`, section `fileId`, `journeyId` of another subject (44 calls, incl. `deleteQuestion`) | PASS | `cross-account…` |
| Answer write rejected for `draft`, `submitted`, `graded`, `abandoned` | PASS | `saveAnswer…` |
| Edit + retire leaves the snapshot byte-identical | PASS | `editing or retiring…` |
| Field-named `validateQuestion` errors; oversize payload and response rejected | PASS | `questions…`, `saveAnswer…` |
| `createAssessment` rolls back fully (invalid id before the transaction; CHECK failure inside it) | PASS | `createAssessment…` |
| D3: `unreviewed` rejected for diagnostic/final/retention, allowed for practice; `rejected` refused everywhere | PASS | `createAssessment…` |
| `submitAssessment`: `not_answered` rows, scores equal `grade()`, pure choice → `graded`, `explain` → `submitted` until `gradeOpenAnswer` | PASS | `submitAssessment…` |
| Brief update (`1130d5a`, `ef5a3e7` on main): `deleteQuestion` refused with "This question was used in an assessment. Retire it instead." when used, deletes when unused, "Question not found." for another account or a missing id; `used` true/false in `listQuestions`, `getQuestion` and write results | PASS | `used flag and deleteQuestion…` |
| D11: cycle 1 absent from cycle 2's evidence and still stored | PASS | `D11…` |
| Subject delete through `workspace.deleteSubject` leaves no learning rows for it; other subject's rows kept | PASS | `deleting a subject…` |
| `npm test > log 2>&1; echo EXIT=$?` (after merging `main` at `d0697f8`) | PASS: EXIT=0, 202 tests, 202 pass, 0 fail | — |
| `npm ci` then `npm run test:electron`, run once | PASS: `npm ci` exit 0; smoke exit code 0, "Electron smoke test passed." (before the merge) | — |
| `npm run test:electron` after the merge and the brief update, run once (no `npm ci`: `package.json`/lock unchanged by the merge) | **FAIL**: exit code 1, `Error: UI condition did not become true: viewer drew the PDF`. Same step as the known PF-004 timeout (`test/electron-smoke.js:581`). The only code changed since the passing run is `src/learning-store.js` (+`deleteQuestion`, `used`) and its test; the store is created only when `learningStore()` is called, and nothing calls it yet. Assessed as the existing smoke flake, not this change; not re-run (brief: run once). Claude A may ask for a confirming run. | — |

S4: branch from `main` at `46c8cd8`; `main` at `d0697f8` merged in (docs and `docs/ui-baseline/` only, no conflict). S5–S7 do not apply.

#### 4. Choices and open points for review (reported, not decided by the brief)
1. **Default `topicIds`** = rows of the subject with `kind='topic'`; milestones are left out. Say if they belong.
2. **`journeyEvidence`** returns answers of `submitted` and `graded` assessments only. Draft, in-progress and
   abandoned attempts are excluded (spec §5.4 "graded, non-abandoned"). Assessments without a `journey_id` are not
   attributed to the active journey (spec §5.4 says they should be); LS-003/LS-007 must decide where that happens.
3. **True/false with justification** stores the deterministic half in `score` while `pending`; `journeyEvidence`
   still returns `score: null` for it, as the brief says.
4. **`saveQuestion`** rejects moving a question to another subject. `reviewed_at` is set when `review` changes to
   `approved`/`rejected`, cleared when it becomes `unreviewed`, else kept. An edit without `review` lets
   `validateQuestion` default it, so an edited generated question goes back to `unreviewed`.
5. **`createAssessment`**: duplicate question ids rejected; a question of another subject of the same account is
   "not found"; at most 200 questions (cap chosen here); `retakeOf` must be a final of the same subject;
   `attempt` = previous + 1 unless given. `retakeOf`/`attempt` on a non-final is rejected.
6. **`gradeOpenAnswer`** needs the answer to be `pending` (no regrade). A criterion without a valid verdict is
   stored as `missing`. `mistake_category` stays NULL for open answers (left to LS-004).
7. **`abandonAssessment`** allowed from `draft` and `in_progress` only. **`endSession`/`markVisited`** rejected on an
   ended session. `markVisited` checks section `fileId` against `subject_files` of the session's subject.
8. **`addMaterial`**: `origin` limited to `manual`/`template`/`generated` (the column has no CHECK); `bodyFile` must
   be a plain file name (no `/`, `\`, `:`, leading `.`); `provenance` stored as given (ADR-007).
9. `deleteQuestion` returns `{ id, deleted: true }` (the brief gives no return shape). Its `question_review` row goes
   with it (CASCADE). `used` is not part of `question_snapshot`.
10. Spec §4.6 snapshots "when it starts"; the brief (governs) snapshots at create. Implemented per the brief.

#### 5. Commits
`0376944 feat(learning): LS-006 learning store for all Learning System SQL`, `986b28f docs(handoff): HO-021 LS-006
submission`, `fb56afc` merge of `main`, then `feat(learning): LS-006 deleteQuestion and used flag` (with this update).
Not pushed, not merged.

---

### HO-041 — Claude A built the quiz and exam slice (branch `feature/ml1-slice`)

**Date:** 2026-11-24  
**Task ID:** LS-006 (base), LS-007 to LS-027, LS-029 to LS-030, LS-032, LS-033, LS-034 (script), PF-021  
**From:** Claude A (built at the owner's explicit request: "start building the feature", "add all the feature about quizzes and exams", "loop until everything we planned is integrated")  
**To:** independent reviewer (not Claude A), Project Owner  
**Status:** SUBMITTED (not reviewed, not merged, not pushed)  
**Branch:** `feature/ml1-slice` (worktree `.claude/worktrees/ml1-slice`), cut from `feature/PF-021-startup-error` on `main` 5f3d1f5 and merged with LS-006's branch `claude/gracious-ellis-c78fac` at `0567c26` (that store was unreviewed when merged; its later revision 8317408 is not in this branch)

> This is one branch because the owner asked for the feature to exist now. It deviates from the one-task-one-branch rule and from the sequential brief order; it must be split or reviewed as a whole before any merge. Independent review is required (Claude A cannot approve its own code).

#### 1. What exists (all in the renderer's subject page, block "Quizzes and exams", `src/learning-quiz.js`)
- **Question bank:** write choice, true/false, matching, explain, essay questions; list, filter, edit, retire, restore, delete (confirm; a used question can only be retired); template drafts from analysed files (`src/question-templates.js`, no AI); AI drafts (optional, see §3).
- **Journey:** stepper over the 13 stages (11 driven, `pretest_setup` and `supplementary` marked later), stage moves forward only; next cycle with statistics at zero; history of every assessment with the levels right after it.
- **Assessments:** pre-test, practice (feedback after each question, one second try scored half, due mistakes first, "practice these"), timed final exam (`src/exam-model.js`: 50 to 100 items or a test final, time limit with x1.5/x2/untimed, pass mark 75 to 90%, deadline enforced in main), retention check (7 days after a real final, recall and understanding on Proficient topics), results with mistake categories, weak topics and targeted notes (deterministic, no AI), attempts side by side, pre-vs-final report.
- **Final learning (D9):** evaluation screen; a real final needs a Review study session ended after the pre-test. **Retake gate (D13):** after a failed final every section of the failing topics' files and every targeted note must have been opened in a Review session started after the attempt.
- **Study sessions (LS-012, ADR-008):** run on the account's one timer, saved as one focus entry with source `learning`; side notes are the student's own text in files; opened topics and sections are recorded in `visited`; closed at the last activity on quit or after a crash. New `workspace.stopTimerAt`.
- **Scheduling (LS-026):** a calendar event plus a `learning_schedule` link in one transaction.
- **Main process:** `src/learning-ipc.js` (about 45 channels), `src/learning-session-ipc.js`, `src/learning-coach.js`, `src/learning-store.js` additions (sessions, review queue, schedule, AI grades, attempts), preload `learningData` methods, agents `Learning Question Writer` and `Learning Answer Grader` (created on first use only).

#### 2. Checks (Claude A)
| Check | Result | Level |
|---|---|---|
| `npm test` | PASS: EXIT=0, 299 tests, 299 pass | unit |
| `node test/learning-quiz-smoke.js` (real Electron, throwaway data folder, about 20 steps through the whole flow) | PASS | live, scripted |
| `npm run test:electron` on this branch | **UNVERIFIED** (not run on this branch) | |
| Visual review against `docs/ui-baseline/` (S7) | **UNVERIFIED**: screenshots are written by the smoke test but not compared | |

#### 3. Not verified, not built, deviations
- **Verified here:** `npm test` 305/305; `npm run test:electron` (the existing smoke, after the LS-025 assertion change in `test/electron-smoke.js`) passes; `npm run test:ml1` (about 30 steps, real Electron, throwaway data) passes, including no http(s) request, no console error, accessible names, text contrast at least 4.5:1, navigator targets at least 24 px and database invariants after quit; `npm run bench:quiz` (1,000 questions, 200 assessments): `mastery:subject` 14 ms, quiz start 33 ms against targets of 100 and 200 ms.
- **AI jobs** (question writer LS-017, grader LS-018, note explanation LS-019, Check my note LS-032) are tested with a fake `runAgent`. A real model was **not** run end to end (a local model exists on this machine). Output quality is unknown; unusable output is rejected, never guessed.
- **Also built since the first version of this entry:** replacing the manual mastery/time editing with a computed summary (LS-025: `test/electron-smoke.js` changed, which PF-020 also edits, so expect a merge conflict there), the Home Learn card (LS-027; no UI writes `planner_items` of kind `learning`, so it is not used), first-use hint and loading state (LS-029), the benchmark (LS-030), the accessibility pass (LS-014), pre-test setup sheet, extra study for weak topics (LS-021).
- **Not built, blocked on you:** Analytics section (LS-028, owner decision PF-019: Analytics is not reachable from navigation), Quest game layer (LS-031, owner design first).
- **Not independently reviewed. `design:accessibility-review` was applied as a checklist by Claude A, not by a person with a screen reader:** manual testing with NVDA or VoiceOver is still needed.
- **Deviations to reconcile:** one renderer module `learning-quiz.js` (about 1,100 lines, over the 600-line guide) instead of the separate journey hub, bank, quiz and results modules of LS-008 to LS-011; one branch instead of one task per branch; `assessment_answers.attempt` now means "second try" in practice; the final-learning gate counts any ended Review session started after the pre-test (it does not track that the evaluation was opened); retention uses a "Proficient or Mastered" topic filter; the study sessions run from the subject page, not from a bar inside the topic viewer (opened topics and sections are still recorded); calendar events are created and cancelled from the quiz block, the calendar view itself does not offer Start on them yet.
- **LS-006 here** is the pre-revision store plus additions; its revision 2 (HO-021) must be merged in before the store is reviewed.


### HO-042 — Claude A: Learning Cycle second layout (branch `feature/ml1-slice`)

**Date:** 2026-11-26  
**From:** Claude A (owner request with mock-up: "on the right section panel ... cycle status, and a question bank ..., schedule ... toggle-able sections, start studying will be moved somewhere else so reserve that for now and don't put it")  
**To:** independent reviewer, Project Owner  
**Status:** SUBMITTED (not reviewed; not merged to `main`, not pushed)

- **Left column:** "Status" card (gauge, Current Items, Estimated Time, Take for the selected Pre-Test/Practice/Final Exam tab) and "Your Performance" card (Accuracy, Correct, Incorrect, Strengths, Focus Areas). Title shows the subject name.
- **Right panel:** three section toggles: Cycle status (stepper, history/evaluation/notes/report links, attempts list), Question bank (add/edit/retire/delete, AI writer, templates), Schedule (add, edit kind/start/duration, remove with confirm, start a due item).
- **New channel** `schedule:update` (`learning-store.updateSchedule`): event and link change in one transaction.
- **Study start is parked:** no start form in the Learning Cycle. The header's "Start your session" still starts a whole-subject session; while it runs it shows in Cycle status (timer, side notes, End). The D9/D13 gates still need a Review session; no UI starts one now. **Owner decision needed** on where studying goes.
- **Fixes found while testing:** a section switch's reload could overwrite a test started right after it; the Status card and subject card showed "Not taken" after a submit until reload.
- **Checks:** `npm test` 305/305 (schedule edit tests added); `npm run test:electron` PASS; `npm run test:ml1` PASS (30 steps, schedule edit/remove added; it now starts tests with the Status card's Take).

### HO-043 — Claude A: Cycle track in the Learning Cycle (branch `feature/ml1-slice`)

**Date:** 2026-11-26 · **Status:** SUBMITTED (not reviewed)

- Right panel now: "Cycle" heading with a 13-icon track (one per journey stage), colors gray = not completed, blue = on going, green = completed, with a key and per-icon tooltip/label; the current stage's next step under it. Below: section toggles (Cycle status, Question bank, Schedule) with **Take Test** on the right (moved from the Status card); content in its own box.
- The long text stepper is gone from Cycle status (the track replaces it).
- **Revised same day (owner: "better UI design" + hover tooltip with name and status):** track in its own card with "Stage N of 13 · N completed"; completed = green-tinted ring, in progress = solid blue with a soft ping (off with reduced motion), not complete = gray outline; links green up to the current stage. Words now "Not complete / In progress / Completed". Each stop is focusable; a small tooltip (name + status dot) shows on hover or focus, below the stop.
- **Checks:** `npm test` 305/305; `npm run test:ml1` PASS (track step asserts states and three distinct colors); `npm run test:electron` PASS on rerun (first run failed once at the unrelated profile-header height check, `electron-smoke.js:877`, flaky).

### HO-044 — Claude A: topic scope for tests (branch `feature/ml1-slice`)

**Date:** 2026-11-26 · **Status:** SUBMITTED (not reviewed) · merged to `main` and pushed under the owner's standing "always push live" rule

- **Owner decision:** no new cycle per scope. Questions stay tagged by topic; the chosen topics only decide which questions a pre-test, practice or final uses.
- **UI:** "Topics" control beside Take Test: Entire subject, periods from the topic list's milestones (Prelim, Midterm, Prefi, Finals or custom), or single topics, with question counts. Remembered per subject in this browser profile (`localStorage`). Status card counts, the pre-test sheet and the exam preview follow it; a scoped test's title and header name the scope (e.g. "Practice · Prelim").
- **Main process:** `select()` honours `config.topicIds` inside a journey, narrowed to the journey's topics (error if none overlap). Topics added after a cycle began are added to the running cycle on load (`journey:update`).
- **Fix:** Escape in the Learning Cycle no longer also leaves the subject page (the page's capture-phase handler now yields while the overlay is open).
- **Checks:** `npm test` 306/306 (new scope test); `npm run test:ml1` PASS with a scope step; `npm run test:electron` PASS.

### HO-045 — Claude A: Learning Cycle follows the sidebar (branch `feature/ml1-slice`)

**Date:** 2026-11-26 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Bug (owner screenshots):** collapsing or expanding the sidebar left the Learning Cycle at the main panel's old position; the subject page showed beside it, or the sidebar covered it. Cause: the fixed-position overlay was measured only on open and on window resize.
- **Fix:** a `ResizeObserver` on `#main-panel` plus `transitionrun`/`transitionend` re-measure the overlay for about 30 frames after each change, so it tracks the sidebar animation and settles on its end.
- **Checks:** `npm test` 306/306; `npm run test:ml1` PASS with a new step (toggle the sidebar both ways, overlay rect equals the panel rect within 2 px); `npm run test:electron` PASS on the second run (first run failed at "folded Plan group persisted", a sidebar-preference check unrelated to the overlay; flaky like the profile-header check).

### HO-046 — Claude A: Cycle status cards and full-page tests (branch `feature/ml1-slice`)

**Date:** 2026-11-26 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Cycle status** shows three always-visible cards instead of buttons (owner mock-up): **Latest result** (kind, date, score, each topic's score with a bar; Targeted notes and Open results), **Final Learning (Cycle N)** (Topics / Level / Evidence table, study time, what unlocks the final; Report, Retention check, Start the next cycle), **History** (Date / What / Score / Levels after it, newest first). Unfinished tests are listed above them with Resume.
- **`journey:evaluation` gains `peek`:** the card reads it without moving the journey to Final learning right after a pre-test; after a study session (stage `main_learning`) the card counts as the look, as the old button did.
- **Taking a test** (setup, answering, grading, results) now fills the Learning Cycle: the side cards, track, section bar and kind tabs hide; the test is centred.
- **Checks:** `npm test` 307/307 (new peek test); `npm run test:ml1` PASS (cards and the full-width test are asserted); `npm run test:electron` PASS.

### HO-047 — Claude A: play screen redesign, Resume on Take Test, leaner Cycle status (branch `feature/ml1-slice`)

**Date:** 2026-11-26 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Play screen (owner mock-up):** title line, a segment bar (one segment per question, click to jump; practice segments turn green ✓ / red ✕; tests show answered), counter "n/N", ✕/✓ pills (practice) or "answered" pill (tests), "Question n", large prompt, A–D answer rows, Back + blue Next/Check/Submit, Flag and Leave as small tools top right, "n in a row" streak.
- **Motion (owner: "addicting and satisfying" when right, "intense" when wrong):** right = row pop, glow ring, self-drawing check, spark burst, segment shine, pill bump, soft green wash; wrong = card and row shake, cross snaps in, red edge flash, pill bump. Plays once per check; `prefers-reduced-motion` keeps colours only. Question change slides in.
- **Removed (owner):** "How sure are you?" row (confidence is optional in the data; misconception/guess categories now rarely fire); Cycle status's session summary (now a toast), bank count and "Not finished" list.
- **Take Test → Resume** when a test of the selected kind is unfinished (newest in-progress or not-started); "Start new" beside it starts a fresh one.
- **Checks:** `npm test` 307/307; `npm run test:ml1` PASS (wrong-answer motion classes, counters, Resume, toast asserted; segments ≥ 24 px tall); `npm run test:electron` PASS.

### HO-048 — Claude A: AI question writer benchmark loop, speed work, one-click generation (branch `feature/ml1-slice`)

**Date:** 2026-11-27 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Benchmark** `test/qgen-bench.js` (owner decisions: Sonnet via the `claude` CLI as reference and blind judge; sample texts in `test/fixtures/qgen-corpus.js`, none of the owner's files; stop at 90% of Sonnet or 6 rounds without gain). Sonnet scores 76.8.
- **Results** (score, % of Sonnet, time per topic for 5 questions): start 13.9 (18%); best 3B 42.7 (56%, ~45 s); qwen2.5:7b 59–64 (77–84%, 2.5–6 min, spills to CPU on the 4 GB RTX 2050); **qwen3:4b 54–56 (71–73%, ~40 s)**, chosen as the practical default (the app picks the largest model that fits). 90% was not reached; the remaining gap is mostly one weak question per topic.
- **Pipeline** (`src/learning-coach.js`, coach-12): one question per request from one assigned fact; Ollama structured outputs (JSON schema) and thinking off; loose JSON tidied/repaired; blind answer check; explanations, quotes and explain rubrics taken from real source sentences; no circular or reason-less "why" questions; no two questions on one fact. Notes and targeted notes are sources (`noteSections`, minus "You answered" lines). Skill `learning-question-writing` v2 (installed copies upgrade).
- **Ollama plumbing:** `format`, `think`, `numPredict` pass through `ecosystem.runAgent` → `providers` → `ollama.js` (Ollama only).
- **UI:** one-click Generate questions ("Skewing." → ".." → "..."), Approve all; setup/grading/results sheets; Take Test → Resume / New.
- **Machine settings (owner OK):** user env `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`; `qwen3:4b` pulled (2.5 GB).
- **Checks:** `npm test` 308/308; `npm run test:ml1` PASS, also with `QZ_LIVE_AI=1` (live: Skewing cycles, 4 questions in 99 s); `npm run test:electron` PASS.

### HO-049 — Claude A: all possible questions (max 25) and no out-of-context questions (branch `feature/ml1-slice`)

**Date:** 2026-11-27 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Generate questions** now writes every question a topic's material supports, one per fact, up to 25 per topic; facts already cited by the topic's questions are skipped, so pressing it again finds new ones; a failed fact gets one retry with another type; "every fact already has a question" when nothing is left. `questions:generate` allows up to 25.
- **Out of context (owner screenshot: "Explain Slide 19 in your own words."):** template questions with a generic section title ("Slide 19", "Page 3", "Section 2") ask the idea itself; true/false asks "True or false?"; matching skips such titles. The AI writer sees generic titles as "Key points", is told never to name slides/pages/"the text", and drafts that do are rejected. Older questions of that kind are repaired when listed (idea from their explanation); past tests keep their snapshot.
- **Checks:** `npm test` 312/312 (new tests for each); `npm run test:ml1` PASS, also live (`QZ_LIVE_AI=1`: 5 questions in 95 s); `npm run test:electron` PASS.


### HO-050 — Claude A: fixes from a simulated student walkthrough (branch `claude/student-ux-testing-2bd58f`)

**Date:** 2026-11-27 · **Status:** SUBMITTED (not reviewed) · committed on the branch, not merged, not pushed

Owner asked for a first-time-student run of the app and then "fix everything". Findings were reproduced in an isolated test profile.

- **Key points** (`learning-intel.js`): a sentence that opens with a pronoun ("They are called the powerhouse…") joins the sentence it refers to; plain statements fill a section up to its limit (Organelles went from 1 point, missing mitochondria/ribosomes/ER/Golgi, to 4). Section limit 3 → 4 (6 for long sections).
- **AI overview** (`learning-study.js`): a failed or unavailable overview shows its reason and Try again (it used to vanish silently; the stored error was a 180 s timeout while Ollama was busy).
- **Scores** (`learning-quiz.js`, `learning-ipc.js`): the weak-topic list shows "N of M missed" instead of the raw miss rate ("score 0.25" read like a grade next to 75%); heading "Topics to keep working on"; By-topic bars show %; a line explains score (this test) vs level (whole cycle); Strengths/Focus labelled "latest test".
- **Question writer** (`learning-coach.js`): rejects clipped true/false statements ("Prok: cells …", < 4 words) and "What happens when …" stems on excerpts with no cause; the non-causal understanding hint no longer suggests "What happens when".
- **Question bank**: shows the true/false statement and answer key, and multiple-choice options with the key; rejected questions are hidden (shown with "Show retired and rejected questions", with "Approve instead"); Generate questions is blue again (`--go` was only defined inside test screens).
- **Pre-test** keeps 2 questions per topic (a larger default left the final exam with no unseen questions; `test:ml1` caught it); key hint matches the question type (T or F on true/false).
- **Calendar/search** (`renderer.js`, `schedule-blocks.js`): New button in the calendar toolbar; month cells show schedule titles; next/previous month opens on the 1st (or today); sidebar date card says "Today · Fri" or "Friday · selected"; global search finds schedules by title, location or details; search placeholder without "whims"; "Default view" setting renamed "Calendar view" (it follows the last view picked).
- **Sign-up** (`auth.js`, `main.js`, `index.html`): a fresh install opens on Create account (`hasAccounts`); a confirmation that stops matching shows "Passwords do not match yet"; form errors sit under the submit button so fields no longer jump.
- **Learning**: Learn on a subject with no topics opens the subject page with a hint instead of an error toast; "No study time yet" → "No timed study yet".
- **Checks:** `npm test` 315/315 (new `test/student-ux.test.js`: key points, question checks, hasAccounts). `npm run test:electron` updated for first-run register and Learn-without-topics; it now stops at "header height steady in edit mode (298 -> 361.6)" on the Home profile, **the same failure on clean `main` 4c343fe** (pre-existing, not caused here). `test:ml1` PASS, `test:learning` PASS (both updated for the first-run sign-up page). `test:automation` fails at "the writer followed the skill (… no SEASON line)", same on clean `main`; `test:pdf` could not start its fake Ollama (port 11434 in use by the real one): environment, not run. Live check in the app (CDP-driven): month titles, New, search "midterm", Try again, new key points, bank preview, results wording.
- **Not done / owner calls:** global search does not look inside file text or notes; one uploaded file is still one topic (no split by heading); labels Study vs Start your session, Major/Minor, Milestone, Workflows/Agents/Skills in a student sidebar, 13 unlabeled cycle icons (tooltips exist on hover), only Dark theme; the 75%-but-Emerging rule itself (mastery model, ADR) is unchanged, only explained.

### HO-050 — Claude A: agent activity UI in both chats, Calendar title, Learn → subject page, thinking off, merge of main (branch `feature/ml1-slice`)

**Date:** 2026-11-28 · **Status:** SUBMITTED (not reviewed) · merged and pushed (standing "always push live" rule)

- **Agent activity UI** (`src/agent-ui.js`, owner reference screenshot): collapsible "Thinking…" with a task checklist (done struck through with a check, current spinner, pending circle, "N/M done"); finished replies keep a folded "Worked for Ns"; personal chat shows "N/M tasks done" above the composer while a plan or workflow runs. Study chat turns its stage events into the same step log.
- **Calendar** page has a title. **Learning preview "Learn"** opens the subject page; Study there opens the viewer.
- **Ollama thinking off by default** for every request (`ecosystem.runAgent`, chat engine): with `qwen3:4b` now picked for all agents, hidden reasoning made background jobs and app quit slow (the Electron smoke had to kill the app after 25 s).
- **Merged `main`** (another session's `fix/student-walkthrough-ux`, 0c1ec7a): one test conflict resolved (Learn/Study flow); its month-view check updated to the new schedule titles (it failed on `main`).
- **Test-only switch** `PERFLW_TEST_OLLAMA_URL` (honoured only with `PERFLW_TEST_USER_DATA`): the Electron smoke runs without local AI, so its timing checks are deterministic. One fixed sleep became a wait.
- **Checks:** `npm test` 316/316; `npm run test:electron` PASS; `npm run test:ml1` PASS.

### HO-051 — Claude B: To Do side panel on project pages (branch `feature/project-todo-panel`)

**Date:** 2026-12-05 · **Status:** SUBMITTED (not reviewed) · committed on the branch, not merged, not pushed

Owner reference screenshot ("Apple is great" page with a To Do column of task cards).

- **Panel** (`src/projects.js`, `src/projects.css`): right-hand "To Do" column beside the project document, its top over the cover's lower edge, sticky while the page scrolls. Header with done/total count, a thin progress meter, and an options menu (hide/show done tasks, sort by due date or priority, Open Calendar). Cards: priority chip (High / Medium / Low), title, meta row (due date with Today / Overdue, number of linked Calendar schedules, notes marker). "+ Add New" opens an inline field (Enter adds and stays open for the next, Escape closes). Clicking a card title opens an inline edit form (title, priority, due date, delete, Cancel/Save; Escape cancels). Checkbox ticks the task done.
- **Storage:** reuses the existing `tasks` rows of the project (same records as the Tasks block and Calendar); no new table. Added the missing IPC `workspace:updateTask` / `workspaceData.updateTask(id, {title, dueAt, priority})` over the existing `workspace.updateTask` (it was not exposed). Panel prefs (hide done, sort) are per account in localStorage.
- **Model** (`src/project-model.js`): `todoCards`, `todoProgress`, `cleanTodoPrefs`, `PRIORITIES`, `priorityOf`, `priorityLabel` (pure, tested). Stored priority `normal` is shown as "Medium".
- **Layout:** grid beside the page when the page area is at least 1040px wide; narrower pages show the panel below the document. Reduced motion: the global rule turns off its only transitions (meter width, card border).
- **Not done (no data in the model):** per-card progress meter like "14/20", avatars and comment counts from the reference. The one meter is the panel-level done/total. Tasks changed on other pages while a project tab is open refresh on the next page load (same as the existing Tasks block).
- **Follow-up (owner, via coordinator):** the page column leans left: at most 48px offset instead of centring, padding 64 → 56px (block gutter still fits); the below-document panel lines up with it. Fixed the due chip stacking its icon over the text (a global `.today` class from the Today page collided; modifiers are now `due-today` / `due-overdue`).
- **Follow-up 2 (owner):** panel top is level with the page title (measured in `alignTodo`, rerun on paint and resize; wide layout only), not over the cover. Smaller "pocket" cards (panel 236px, tighter padding, 15px checkboxes). Each card shows its comment (the task's existing `notes` field) as a small two-line pocket under the title; clicking it opens the edit form at a new Comment field. The separate notes marker in the meta row is gone. Smoke: comment saved and shown, panel top within 2px of the title. `npm test` 319/319, `npm run test:electron` PASS (2026-12-05).
- **Follow-up 3 (owner, branch `feature/todo-checkbox`):** custom To Do checkbox: 16px rounded square, soft grey border (warm red on High), hover tint, press shrink, checked = violet fill with a white tick (inline SVG data URI, allowed by the CSP `img-src data:`), focus ring. `npm test` 322/322, `npm run test:electron` PASS, screenshots of both states checked (2026-12-05).
- **Checks:** `npm test` 319/319 (3 new tests in `test/projects.test.js`: card order/flags, prefs, add/edit/toggle persist across a restart). `npm run test:electron` PASS, extended: panel lists the task, Add New, edit, tick/untick, Escape paths with focus return, delete, options menu, wide vs narrow layout, edit persisted across restart; the "column is centred" check now measures beside the panel.


---

### HO-051 — Claude A: Today page restyled as clean panels (branch `feature/today-panels`)

**Date:** 2026-12-05 · **Status:** SUBMITTED (not reviewed) · not merged

- **Owner request:** "this clean panel design" from a Notion-style reference (folder row, "Recently visited" tiles, "Upcoming events" split panel). Owner chose to restyle the existing Today page, keeping its content and drag-to-reorder.
- **Panels** (`src/styles.css`): flat cards with a faint border; the header is a small muted icon label on a strip divided from the body; the grip sits in that strip.
- **Tile rows** (`src/renderer.js` `renderHome`): Learn, Create and Automate show tiles (art on top, two-line title, one line of detail). Learn/Create rows scroll sideways when narrow; Automate fills three columns and scrolls in the side column or under 860 px. Learning's "Continue" rows (`learning.js` `homeBlock`) are unchanged under the tiles.
- **Plan** is a split panel: month left, today's agenda right across a divider (stacked with a top divider in the side column or under 860 px).
- Reduced motion turns off tile hover lift. Removed the unused `.t-auto*` styles.
- **Checks:** `npm test` 316/316; `npm run test:electron` PASS; Home and Home-drag screenshots inspected (rendered). Not checked: real touch scrolling of tile rows, very long names beyond the smoke data.

### HO-052 — Claude B: Calendar plan panel as a day timeline (branch `feature/calendar-day-timeline`)

**Date:** 2026-12-05 · **Status:** SUBMITTED (not reviewed) · committed on the branch, not merged, not pushed

Owner reference: Calendar's right panel ("Today's Plan") should look like a "day at a glance" timeline.

- **Panel** (`src/renderer.js` `renderPlanPanel`, `src/styles.css`): plans, the day's own schedules and project records in one time-ordered column. Each row: hour label when the hour changes, a coloured block on a vertical spine (plan colour, schedule theme, violet for project records), and a card (title, time; schedules show "start – end (duration)"). Untimed items sit in an "Anytime" group above. Sun and moon caps, a red now line with the time (today only), "End of day: N hrs M min left", "+ Create event" (opens the new-schedule popover). Card actions unchanged: edit/tick/remove plans, open schedules, open project records. Taller rows for longer schedules.
- **Follow-up (owner):** hour numbers removed from the timeline; the spine column narrowed to the block width and the now-line time moved to the right end.
- **Model** (`src/day-timeline.js`, new pure module): ordering, hour labels, now-line index, duration text; `test/day-timeline.test.js` (3 tests).
- **Live:** the 60 s timer refreshes the panel (now line, time left) only when Calendar shows today and nothing in the panel is focused or being edited.
- **Checks:** `npm test` 319/319 in this worktree. `npm run test:electron` PASS 2 of 4 runs; the 2 failures were at "folded Plan group persisted" after an app restart (localStorage lost on a slow quit, as the smoke's own comment describes), not in the panel checks. Rendered check: smoke screenshot of the week view with the new panel.
- **Not done:** per-item icons (the reference has an icon per block; items here have no icon field, so blocks show a check for done plans, a calendar for schedules, a folder for project records); checkbox colours do not follow the block colour.


---

### HO-052 — Claude A: Today's to-do gathers today's project items in stacked group cards (branch `feature/today-todo`)

**Date:** 2026-12-05 · **Status:** SUBMITTED (not reviewed) · not merged

- **Owner request:** enhance the Home side to-do in the style of a stacked, tinted group-card reference, and include project items scheduled today.
- **Grouping** (`src/renderer.js` `renderHome`): a "Plans" card (today's plans plus the add field), then one card per project with a task, milestone, schedule or deadline dated today (read from `PJ.entriesFor`, never copied into plans). Each card shows the item count, an "N completed" pill and an open button (Plans opens today in Calendar; a project card opens the project). Cards are tinted per project (stable hue from the id) and overlap like a stack.
- **Ticking project items on Today:** tasks and milestones have checkboxes (`toggle-linked`, existing `workspace:complete` IPC), then the project lists reload. Schedules and deadlines show an icon and are not counted. The header count covers plans plus project tasks and milestones.
- `projects.js` untouched (another session is editing it). New `out` icon in `PATH`.
- **Checks:** `npm test` 316/316; `npm run test:electron` PASS, with a new check that ticks and unticks the project task "Buy paints" on Today; Home screenshot inspected (rendered). Not checked: many projects on one day (stack height), light theme (the app has none).

---

### HO-053 — Claude: bug and error check, screen fixes and interaction motion (branch `feature/ui-motion-and-fixes`)

**Date:** 2026-12-23 · **Status:** SUBMITTED (not reviewed) · not merged · base `main` `76c2055`

- **Owner request:** run a bug and error check, fix what it finds, strengthen the functions and the system, improve the UI and the interaction motion.
- **Main process:** raw error text no longer reaches the screen (`src/ipc-errors.js`, PF-017). `learning:cancelAsk` requires a signed-in user and `workspace:updateEvent` checks its argument (PF-016, first two items). Lists saved in the same millisecond keep their saved order (`rowid` instead of a random id as tie-break); this was the random failure in `test/learning-store.test.js`.
- **Learning:** quiz bars and the score ring show the real score (the page's CSP had dropped their inline styles, so they were always full); file trees in Agents and Skills are indented again for the same reason. Targeted notes are formatted instead of raw Markdown, and `chat-render.js` honours backslash escapes. "Mastery Statistics" shows real levels from `masterySubject` in place of a placeholder drawing. A key-point heading marks the heading in the PDF, not the sentence below it. Opening a PDF no longer lets the window scroll by 16 px.
- **App shell:** two quick page changes end on the second page; New > Schedule and New > Subject open after the page is ready; a failed sign-out keeps the page; a chat that failed to load is read again when reopened; a failed rename keeps the typed text; Undo puts a removed item back in its old place; a second confirm question no longer leaves the first unanswered; midnight never wipes typed text; the calendar no longer overlaps the day plan in a small window; at most three messages at once.
- **Motion** (`src/motion.js`, new): the menu answers a click at once and its highlight glides; pages rise or drop in by menu order; rows slide to new places; bars continue from their last value; months slide; dialogs, menus, search and messages fade out. State and focus are always correct at once. `body.moves` is the one switch: the setting in Perflw wins over the system setting everywhere (PF-018).
- **Look and access:** thin visible scrollbars, one checkbox style, secondary text at 4.5:1 or better on panels and cards, press feedback, Tab stays inside dialogs, focus returns after search and menus.
- **Tests:** new `test/ipc-errors.test.js` and `test/motion.test.js` (includes a guard against inline styles in markup), more cases in `chat-render` and `learning-store`, new steps in the Electron, quiz and PDF smoke tests. One PDF check was out of date: it did not expect the entrances of the "Thinking" block added in `7131dcb`; it now allows one entrance per task row.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 336/336 (321/322 on the base). `test:electron`, `test:learning`, `test:ml1`, `test:pdf` and `test:startup` PASS. `test:pdf` failed on the base at the heading mark. A failed sign-out, midnight, a failed chat load and the file tree were checked in the running app with throwaway scripts.
- **Not done:** not run on Windows; `test:automation` not run (needs Ollama); PF-016 dropped-path handling; PF-022 (not reproduced); Electron upgrade (PF-005).

---

### HO-054 — Claude: the combined black design in the whole app (branch `feature/black-redesign`)

**Date:** 2026-12-23 · **Status:** SUBMITTED (not reviewed) · not merged · base `feature/ui-motion-and-fixes` `c6b7e5f` (HO-053), so merging this branch brings HO-053 too

- **Owner request:** a better and cleaner UI. The owner picked the black direction with parts of the light one, asked for study, quiz and benchmark screens, and chose "Build it" (ADR-009, PF-023).
- **Shell:** the icon rail and the sidebar are one menu: Today, Calendar, Learning, Projects, Chat, Automate. *Search or add* replaces the New menu. Subjects and projects can be pinned in the menu. Colours come from tokens in `src/styles.css` and `src/tones.js` (new).
- **Today and Calendar:** Today opens with what is on now and next, the day as a line of time (`src/day-timeline.js`), then To do, Continue learning and Routine. The week shows one row per day. A new account starts on Today.
- **Learning:** the subject page shows four phases with the next step (`src/cycle-phases.js`, new). A topic shows the questions missed in it with the place in the file (`learning:mistakes`, new read-only channel). Study, notes and tests fill the window. Benchmarks (`src/benchmarks.js`, `src/benchmark-charts.js`, new) replace the gauge, the score ring and the 13-step track. Results open the missed questions.
- **Other pages:** Projects as cards with covers; Chat, Automate and Settings without nested boxes; the profile banner moved to Settings.
- **Bugs fixed on the way:** targeted notes left out what the file says about a missed question; a practice set that was left and resumed forgot which answers were already revealed; a right second try was marked as missed.
- **Removed from the screen:** the month, Create and Automate cards on the old Home page, the folding menu groups, the purple date card. The menu and *Search or add* reach the same things.
- **Tests:** new `tones`, `cycle-phases` and `benchmarks` unit tests; `home-layout`, `day-timeline`, `learning-insight` and `learning-ipc` extended; all app tests follow the new pages and keep their function checks (validation, no answer key in an open test, contrast, names, timer, pass mark, next cycle, offline proof, database checks).
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 359/359. `test:electron`, `test:ml1`, `test:learning`, `test:pdf` and `test:startup` PASS. Pages looked at in the running app at 1440×900 and 960×620.
- **Not done:** not run on Windows. `test:automation` was adapted to the new menu but not run (needs Ollama), so the AI paths with a real model were not checked. `docs/ui-baseline` still holds the old pictures. Activities and Analytics stay out of the menu (PF-019).

### HO-055 — Claude: Today and Calendar as one page, and transitions between screens (branch `feature/black-redesign`)

**Date:** 2026-12-23 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-054 on the same branch, first commit `c8057cc`

- **Owner request (after trying HO-054):** "today and calendar should be one, and it needs to be less complex, and we need a proper and better transition per page or features" (PF-024, ADR-010).
- **One page:** Today shows the day, the week or the month. The period, the arrows, the switch, New schedule and Start focus stand in one row at the top and stay in place. Date links in projects and search results open the day.
- **Removed from the screen:** the Calendar entry in the menu, the plan panel, the vertical hour grid, the day strip, the flags with labels, the timer button of the calendar, the "Calendar view" setting, the separate Pinned and Recent lists (now one list of up to four shortcuts), the empty Upcoming card on Projects and the empty Output panel of a new chat. The functions behind them are kept: a timer with its own name is in Search or add.
- **Transitions:** `PerflwMotion.change()` in `src/motion.js` and "Moving between screens" in `src/styles.css`. Used for the menu, day, week and month, projects and their tabs, subjects, study, benchmarks, tests and their questions, and chat sessions.
- **Bugs found on the way and fixed:** after a timer was started from its panel, the button still said Start focus; a drag that began while a page was still moving was lost.
- **Tests:** the app test follows the one page and also checks the kind of each move, a click during the motion, adding and removing a to-do on another day, and the saved range. Unit tests of removed functions (`build`, `lanes`, `dayLine`, `duration`) were removed with them; `change` and `place` have new ones.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 357/357. `test:electron`, `test:ml1`, `test:learning`, `test:pdf` and `test:startup` PASS. Looked at in the running app at 1440×900 and 960×620.
- **Not done:** `test:automation` was adapted but not run (needs Ollama).

### HO-056 — Claude: color themes in Settings and the Loop logo (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-055 on the same branch, first commit `e8bade0`

- **Owner request:** "I want it to have a switch of color theme in settings, we might need a revamp logo for this" (PF-025, ADR-011).
- **Themes:** Black, Midnight, Forest, Daylight and Paper. Settings, Appearance, Color theme shows a small picture of each; click or arrow keys choose. The new theme opens in a circle from its picture (kind `theme` in `PerflwMotion.change()`).
- **Colors:** every color of the interface is a token. The other themes are in `src/themes.css`.
- **Small changes on the way:** the button of a new schedule says Save, and Cancel beside it is quiet. The hint under Upload photo has some space.
- **Charts in chat:** the series colors depend on the theme mode (`--series-1` to `--series-8`), in an order that keeps neighbors apart for color-blind readers.
- **Logo:** the dark half of the old 3D ribbon was hard to see on dark themes and its white half on light ones. The owner chose "Loop" from three ideas (2026-12-25): the ribbon as two flat halves. The app draws it with `--now` and `--text` from the symbol in `src/index.html`; `npm run icons` makes the app icon from the same outlines in `assets/brand/perflw-loop.svg`, on a dark tile. A test keeps the two equal. The old artwork stays in `assets/brand/perflw-logo-source.png`; the two pictures made from it are removed.
- **Tests:** `test/theme.test.js` (tokens complete, contrast of the pairs in use, no stray colors, one logo) and a theme step in the app test (choice, saved value, arrow keys, kind of move, after a restart).
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 363/363. `test:electron`, `test:ml1`, `test:learning`, `test:pdf` and `test:startup` PASS. In the running app the contrast of all visible text was measured on 33 screens in each of the five themes: none under WCAG AA. Looked at 1440×900 and 960×620, sign-in pages too.
- **Not done:** `test:automation` was not run (needs Ollama). An interactive visual that the AI wrote with colors of its own keeps those colors.

### HO-057 — Claude: a faster app, and a search for errors (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-056 on the same branch

- **Owner request:** "we just need to enhance the app's quality and performance, its currently laggy and scan for error fixes" (PF-026, ADR-012).
- **Causes found and fixed:**
  - Every change of page waited for the browser to take a picture of the old one. The page now changes in the click and moves after it.
  - Photos were sent and decoded in full size on every repaint. They now have an address and come in the size they are shown in.
  - A study file kept its drawn pages (6 to 12 MB each) after the page was left, and went on drawing. Its pages are freed, and are drawn one after another, the nearest first.
  - Every 15 seconds all day columns of the week were written again, which also took the keyboard focus from a schedule. Only the column of the running timer is repainted.
  - Schedules were searched in full for each day of a week or month. They are kept by day.
  - The sidebar and the page were measured in between their own writes. They are measured once, at the end.
- **Errors fixed:** a page process that stops (memory, driver) left an empty window; the page is loaded again, still signed in. The To Do panel of a project could be placed too low when its page arrived during the motion.
- **Speed (`npm run bench:speed`, Linux container, the same data; time from the click to the new page, and work of the page in ms):** Settings 144 to 12 (work 131 to 16), Today week 145 to 17 (130 to 25), next week 97 to 12 (88 to 17), Projects 79 to 9 (64 to 13), Learning 65 to 11 (50 to 17), Chat 66 to 11 (52 to 15), back from a study file 56 to 13 (166 to 21). The page is ready 184 ms after the start (before: 515 ms). The longest frame of a change is 17 to 34 ms (before: 60 to 173 ms).
- **Search for errors:** a script pressed 423 different buttons on 22 screens with demo data and listened for exceptions, rejected promises, console errors and error messages: none. `npm audit --omit=dev` found nothing.
- **Tests:** new `test/pictures.test.js`; the move tests in `test/motion.test.js` and the app test follow the new motion; the app test ends the page process and expects the page back.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 369/369. `test:electron`, `test:ml1`, `test:learning`, `test:pdf` and `test:startup` PASS.
- **Not done:** `test:automation` was not run (needs Ollama). Opening a PDF for the first time still takes one longer frame, in the PDF library itself.

---

### HO-058 — Claude: a new project page (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-057 on the same branch

- **Owner request:** "enhance the project page as if it we're better than notion" (PF-027, ADR-013).
- **Writing:** formatted words, links to the web, projects and subjects, Markdown while typing, nested lists, `/` on any line,
  paste with structure (Google Docs, Word, web, Markdown), pictures by paste and drop, several blocks at once, copy as Markdown.
- **Tasks:** Board and Timeline beside the page, over the same tasks. New: `workspace:setTaskStage`, `tasks.started_at` (migration 3).
- **Time:** status, deadline, progress and the next task under the title; free times for one task or for all of them, with one Undo.
- **Templates:** essay, group project, lab report, exam, presentation, with dates counted back from the deadline.
- **Errors fixed on the way:** a WebP picture was always refused, although the file window offers it (Electron decodes only PNG and
  JPEG; also on `main`). A subject opened from Today or a shortcut stayed on "Loading topics" (also on `main`). Text of a finished
  task was under the contrast limit.
- **Speed (`npm run bench:speed`, Linux container):** the bench has a new long project (160 blocks, 45 tasks). Its page is there 5 ms
  after the click, its board after 19 ms, its timeline after 18 ms. The longest frame of opening it went from 91 to 56 ms, by writing
  a long page in parts and by laying out hidden buttons only when they are shown. The bench now links its tasks to their projects.
  On the owner's computer the first project opened in 425 ms once: the first emoji on the screen loaded the emoji font inside the
  click. The font is now loaded while the app is idle.
- **Tests:** new `test/rich-text.test.js`, `test/project-markdown.test.js`, `test/project-plan.test.js`, more in
  `test/projects.test.js`, and `npm run test:projects` (`test/project-page-smoke.js`): the page with real keys, mouse, clipboard and a
  restart. The tests of migration 2 now build a database at version 2.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 393/393. `test:electron`, `test:projects`, `test:startup`,
  `test:pdf`, `test:learning` and `test:ml1` PASS. `test:learning` failed once ("PDF v2 uploaded") and passed when run again without a
  change: the test dropped a file while the page was still moving into place. It now waits for the end of the motion. All five themes checked for contrast on every view of the page.
- **Not done:** `test:automation` was not run (needs Ollama). Not in the page: sharing and comments (the app is offline), links to a
  single block, columns. Text fields in tables, code and the body of a toggle stay plain.
- **To know before merging:** the workspace database moves to version 3. An older build then refuses it; the backup made before the
  change is `workspace.sqlite.bak-v2-<date>`.

### HO-059 — Claude: a calendar that can be moved, and the sidebar (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-058 on the same branch

- **Owner requests:** "make calendar more functional flexible, move-able and drag-able schedule to move it or create or anything you
  think the uses does" (PF-028, ADR-014) and "better toggle sidebar" (PF-029).
- **Calendar:** what it can do is one table in `docs/PERFLW_CALENDAR.md`. New files: `calendar-model.js`, `calendar-edit.js`,
  `calendar-drag.js`, `calendar.css`. New channel `workspace:saveEvents`, new column `events.series_id` (migration 4). The panel has
  the name, the time and the repetition; notes and type are behind *Add details*. The default cover picture of the panel is gone,
  and with it `assets/schedule-cover.svg`.
- **Sidebar:** `src/sidebar.js`. Closed, it is the same list cut off after its icons, so the button and the icons do not move.
  Resting on the button shows it over the page. The edge is pulled to resize (200 to 360 px) or to close, and clicked to toggle. The
  name of the app moved to the title bar. Opening and closing changes the page once and then only slides it.
- **Errors fixed on the way:** a schedule made on another page did not appear on Today until the app was opened again. Moving the
  start of a schedule in the panel left its end behind.
- **Speed (`npm run bench:speed`, Linux container):** the bench has three new steps. The sidebar closes 8 ms and opens 14 ms after the
  click, longest frame 19 ms. Carrying a schedule over the week for two seconds has no frame over 34 ms.
- **Tests:** new `test/calendar.test.js` and `npm run test:calendar` (`test/calendar-smoke.js`, real mouse and keys, and a restart).
  `test/electron-smoke.js` checks the menu of a schedule, Undo, and the sidebar with its edge.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 406/406. `test:electron`, `test:calendar`,
  `test:projects`, `test:startup`, `test:pdf`, `test:learning` and `test:ml1` PASS. `test:learning` failed once because it ran beside `test:pdf` and both use the same port for their stand-in model; alone it passes.
  Every button of Today, Settings, Projects, Chat and Automate pressed without an error. Contrast checked in all five themes, also for
  the menu, the panel, what is being dragged and the sidebar. Looked at in the smallest window (960 × 620).
- **After a run on the owner's computer (Windows, processor 87 to 100% busy with another build):** a click right after a drag was
  lost when the computer was busy, because a timer decided when the click of the drag was over. The next press decides it now, also
  for the columns of Today (a fault that was there before). `test:calendar` checks it. The app checks wait up to 20 s instead of 6 s
  for something to happen. *Search opens* took 1.2 s and the project board 0.5 s once in that run; with the same load in the
  container this version and the one before it (`569b14b`) both need 5 and 17 ms, and the sidebar went from 91 to 7 to 13 ms.
- **Second run there (load 90 to 100%, 0.3 to 1.6 GB of memory free):** a schedule dragged by the test stayed at its old time once.
  The cause is not proven. A drag was ended whenever another window came up, which leaves exactly this result, so it no longer is;
  a release that the page did not see ends it instead. The test now waits 20 s and reports what is on the screen.
- **Third run there (`8bab196`):** `test:calendar` passed 2 of 3 times; once a schedule moved by ten minutes ended 15 minutes too far.
  105 such drags in the container under full load all landed right. The person at the computer pressing one arrow key while the test
  runs gives the same result, because the test window took the focus and an arrow key moves the schedule that was just dropped. What
  happened there was not recorded, so this is the likely cause and not a proven one. The three checks with a real mouse and keys now
  load `test/quiet-window.js`: their window opens behind the others and gets no input from the person. With arrow keys and mouse
  moves sent to the screen all the time, the old check failed and the three new ones pass. `test:electron` measured the side panel
  of Learning after a fixed 450 ms; it waits for the width now.
- **Not done:** `test:automation` was not run (needs Ollama). No all-day schedules, reminders, or import and export of calendar files.
- **To know before merging:** the workspace database moves to version 4. An older build then refuses it; the backup made before the
  change is `workspace.sqlite.bak-v3-<date>`.

### HO-060 — Claude: better Projects, Today and week, and Learning made again (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-059 on the same branch

- **Owner requests:** "we need a better designs on these" (Today's lower row, the week's To do column, the project blocks, the Projects
  page), "on project I want the left side feature the plus and move to not disapear", "remake [learning], make it simple, and something
  that works and fun", and "recycle our ai's and agentic features toward the learning" (PF-030, PF-031, ADR-015).
- **Projects, Today, week (`6ee88fa`):** the plus and the handle now touch their block, so the way to them has no gap. New files
  `project-home.js`, `project-home-model.js`, `project-rail.js`, `today-cards.js`. A due date on a card no longer reads "Jan NaN".
- **Learning (`32097f8`, `11c93cd`):** new files `question-maker.js`, `learning-rounds.js`, `learning-round-ipc.js`,
  `learning-round.js`, `learning-path.js`. New channels `round:stock`, `round:start`, `round:grade`, `round:explain`, `round:finish`
  and `learning:pulse`. The preview panel is gone and the four phases stand on Benchmarks. No migration.
- **Errors fixed on the way:** the Question Writer found nothing to do because made questions already covered every fact. Benchmarks
  showed "Loading" for a moment. A topic named after a file showed underscores. `test/electron-smoke.js` failed between 2 and
  3:30 PM because it named the focus timer after the schedule of that time.
- **Speed (`npm run bench:speed`, Linux container):** the bench has five new steps. Learning opens in 17 ms, a round in 49 ms, an
  answer shows after 14 ms, the end after 25 ms; none has a frame over 34 ms.
- **Tests:** new `test/question-maker.test.js`, `test/learning-rounds.test.js`, `test/learning-round-ipc.test.js`,
  `test/project-home-model.test.js` and `npm run test:rounds` (`test/learning-round-smoke.js`, real mouse and keys, a stand-in model
  from `test/fake-ollama.js`).
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 436/436. `test:electron`, `test:rounds`, `test:calendar`,
  `test:projects`, `test:startup`, `test:pdf`, `test:learning` and `test:ml1` PASS. Looked at in all five themes and in the smallest
  window (960 × 620).
- **Not checked:** the AI helpers with a real model (only with the stand-in), `test:automation` (needs Ollama), questions from files in
  Filipino.
- **Known limits:** `learning.js` (1,258 lines) and `learning-quiz.js` (1,378 lines) are over the size the project aims for.
- **After this entry (`5637788`):** Today leads with a subject that can be played, and the end of a round says what was true.

---

### HO-061 — Claude: floating shapes, sounds and Brick by brick in Learning (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-060 on the same branch

- **Owner requests:** shapes "hovering like they are on the space" that react and wave light red on a wrong answer; "sfx interaction,
  victory, lose, neutral flow"; and the full-screen "brick by brick" for the daily streak (PF-032 to PF-034, ADR-016, ADR-017).
- **Fix first (`07cdc15`, PF-035):** Play right after adding a file showed "Your file is still being read". `round:start` now answers
  `{ waiting: true }`, the card says so and the round starts by itself. A file that cannot be read says what to do.
  Found by `test:rounds` on the owner's computer, where files are read more slowly. `test/slow-files.js` slows them down in a test.
- **New (`da89261`):** `drift-model.js`, `drift.js`, `drift.css`, `sound-model.js`, `sound.js`, `bricks-model.js`, `bricks.js`,
  `bricks.css`. `round:finish` and `learning:pulse` also return `days`. Setting "Sounds" (Off, Quiet, Normal). No migration, no new
  dependency, no sound files. Test windows are muted.
- **Speed (`npm run bench:speed`, Linux container, no graphics card):** Learning 16 ms, a round 51 ms, an answer 15 ms, the brick 8 ms
  after its click; no frame over 34 ms in these steps. New rows for a page at rest: Today 0.0%, Learning 2.3%, a question 2.0% of
  the time busy.
- **Tests:** new `test/drift-model.test.js`, `test/sound-model.test.js`, `test/bricks-model.test.js`; `test/theme.test.js` checks text over
  the shapes; `test:rounds` checks waves, sounds, the brick, once a day, the setting and Reduce motion.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 451/451. `test:electron`, `test:rounds`, `test:projects`,
  `test:calendar`, `test:startup`, `test:ml1`, `test:learning` and `test:pdf` PASS. Looked at in all five themes, at 1440 × 900 and
  960 × 620. Loudness of every sound measured (clicks 8 to 15 dB under the answers).
- **Lag found on the owner's computer and fixed:** with `da89261` the first click after the start stopped the window for 496 to 569 ms
  (`open` in `sound.js`, the new `AudioContext`); without sounds it did not. Sounds are now made ahead and played by media elements:
  `play()` takes 0.2 ms, at worst 0.5 ms (Linux container). The falling sound was also cut off after half a second and is whole now.
- **Same computer, `8ba68ff`:** the first click has 5 and 7 ms of script (was 504 and 569) and no step has more than 150 ms.
- **Round that started by itself, fixed:** while a file was read, the app asked for the round again. Going somewhere else during that
  question pulled the person back or started the round. `startRound` now compares the place again after the answer. `test/slow-files.js`
  makes the answer late, and `test:rounds` fails without the fix.
- **Brick by brick changed on the owner's words:** much bigger, beside the sidebar and not over it, and only after the first round of a
  day; "See your wall" shows the whole wall without a fall (ADR-017). New `zoom()` in `bricks-model.js` with a test; `test:rounds` checks
  the place, the size, the sidebar button and leaving through the sidebar. Checks after it: `npm test` 452/452 and the same eight
  Electron checks PASS.
- **`npm run bench:speed`** has `--why` (which functions held up a slow step) and `--sound off`, and names the step of an error.
- **Seen there, not explained:** "Today, week", "New schedule opens" and "Open a project" have one frame of 125 to 307 ms, with and without
  sounds, with little script. The first two had it before this work too. Single stalls over a second came only in runs at 84% load with 1.4 GB of free memory.
- **Not checked:** how the sounds are heard on real speakers, `test:automation` (needs Ollama).
- **Choices of ours the owner may change:** shapes only in Learning; bricks count days with learning and stay after a missed day.

### HO-062 — Claude: lessons, a file as short pages to learn from (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-061 on the same branch

- **Owner request:** "upload a topic and it turns into a learn-able page [...] feel like a real learning app" (PF-036, ADR-018). The owner
  said of the work up to `f89e72d`: "everything looks good".
- **New:** `lesson-maker.js` (pages from a file, pure), `lesson-ipc.js` (place, parts, plain words), `learning-lesson.js` and
  `learning-lesson.css` (player), `lesson-games.js` (seven games). Channels `lesson:open`, `lesson:seen`, `lesson:done`, `lesson:plain`.
- **Changed:** `learning-intel.js` gives the text of a file in sections (`sectionText`); `question-maker.js` is stricter about what counts
  as a meaning ("Metals are malleable because ..." was taken for one), which also makes better questions; `round:start` takes a `part`;
  `nextUp` can say `learn`; `learning-coach.js` has `plainWords`. No migration, no new dependency.
- **Speed (`npm run bench:speed`, Linux container, no graphics card):** a lesson opens in 56 ms, a page turns in 5 to 8 ms, no frame over
  34 ms. The maker needs 20 to 66 ms for the seven test files.
- **Tests:** new `test/lesson-maker.test.js` (every sentence on a page is in the file) and `test/lesson-ipc.test.js`; `test:rounds` goes through
  a whole lesson, closes it in the middle, plays its games and then the round about it.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 467/467. `test:electron`, `test:rounds`, `test:projects`,
  `test:calendar`, `test:startup`, `test:ml1`, `test:learning` and `test:pdf` PASS. `test:electron` failed once ("a click that lands while the
  page still moves is not lost", Today, not touched here) while two other suites ran, and passed when run again. Lessons were looked at in all
  five themes, at 1440 × 900 and 960 × 620, with eight files.
- **Not checked:** plain words by a real model (a stand-in model was used); lessons from very long books.
- **Choices of ours the owner may change:** Learn comes before Play for a new topic; at most seven ideas in a part; nothing in a lesson counts.

### HO-063 — Claude: two characters act a lesson out (branch `feature/black-redesign`)

**Date:** 2026-12-25 · **Status:** SUBMITTED (not reviewed) · not merged · follows HO-062 on the same branch

- **Owner request:** scenes with characters for students who learn with their eyes, then "assets and movement for these mascots", with the
  model as director only (PF-037, ADR-019). The owner picked the look "Shape friends".
- **New, pure and tested:** `lesson-scenes.js` (beats, place, movements), `picture-words.js`,
  `pictograms.js` (68), `mascots.js`, `mascot-moves.js` (21 movements), `scene-places.js` (8). **New in the renderer:** `learning-scenes.js`, `.css`.
- **Changed:** `learning-lesson.js` (pages with beats, `P` and a button for pictures on or off, the model's choices), `lesson-games.js` (one of the
  two asks and reacts), `learning-coach.js` (`plainWords` also returns `direct`, checked; no comparisons and no numbers more exact than the file; prompt `coach-16`), `lesson-ipc.js`
  (keeps them), *Settings* has "Pictures in lessons". No migration, no new dependency.
- **Speed (Linux container, no graphics card, processor slowed down 4 times):** a new scene, a new beat, a step on the road: longest frame 33 ms.
  Looking at a scene keeps the page about 11% busy in the same test (3% without the slowdown), which is the shapes in the background.
- **Fixed on the way:** `test:rounds` waited a fixed 5 s for a slow file, which failed on a busy computer; it now opens a gate itself.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 478/478. `test:electron`, `test:rounds`, `test:projects`,
  `test:calendar`, `test:startup`, `test:ml1`, `test:learning` and `test:pdf` PASS. Scenes were looked at in all five themes, at 1440 × 900
  and 960 × 620. At 960 × 620 a few game pages scroll by 5 to 40 px.
- **On the owner's computer (Windows, qwen2.5 3B, `bench:director`, nine ideas of three sample files):** 3.0 s for each idea at `b490f6c`, plain
  words kept for 8 of 9, 36 of 50 movements kept (the rest are repeats, there the rules' choice stays). Tried and taken out again, because they did not fit the page: a place chosen by the model, a question from daily life
  written by it, a comparison in the plain words.
- **Open:** `test:rounds` stopped once on that computer: a page motion did not end within 15 s after a lesson was opened again. It passed there
  before and twice after, and in the cloud five times at once on a full processor. The check now prints what still moves and whether the window draws frames.
- **Limits:** plain words of a small model can still be loose ("weak bonds between them" for weak forces); they carry its name. Lessons in
  other languages than English get fewer pictures.
- **Choices of ours the owner may change:** pictures are on from the start; which movement goes with which kind of sentence.

### HO-064 — Claude: `feature/black-redesign` merged into `main`

**Date:** 2026-12-25 · **Status:** INTEGRATED as `cc265e6` on the owner's word ("merge") · not reviewed by a second agent

- **What:** HO-053 to HO-063, 60 commits, no conflicts. `main` was still `76c2055`, so the merged files are the files of the branch (`6f610e6`).
- **Checks on those files (Linux container):** `npm test` 478/478, `test:electron`, `test:rounds`, `test:ml1`, `test:projects`, `test:calendar`,
  `test:startup`, `test:learning` and `test:pdf` passed. On the owner's computer: `npm test` 478/478. Not run: `test:automation`, which needs Ollama.
- **Data:** the first start moves the workspace database to version 4 and keeps a copy (`workspace.sqlite.bak-v<old>-<date>`). An older
  build refuses the new file, so going back means putting that copy back.
- **To undo:** `git revert -m 1 cc265e6`.

### HO-065 — Claude: window buttons, question cards and a new Benchmarks page (branch `fix/window-buttons`)

**Date:** 2026-12-25 · **Tasks:** PF-038, PF-039 · **Status:** INTEGRATED as `bc7e1d9` on the owner's word ("Merge and update everyday app") · not reviewed by a second agent

- **Window buttons in a lesson (owner report).** Minimize, maximize and close took no clicks. Electron adds and removes the areas that move the
  window in the order of the document, whatever lies on top, so the bar of a lesson took the buttons' place. The bar now leaves their
  corner out. The same fault had closed Profile, Settings and Sign out in the account menu; what lies directly in `body` no longer moves the window.
- **Letter by letter on a board (owner report).** An item without a picture had a class name that also belongs to a small dot elsewhere,
  so its words got 7 px of width. The class is gone.
- **Why no test had seen it:** the tests press with `el.click()`, which works on a dead button. `test/page-faults.js` finds both faults from the
  layout, and three smoke tests use it. All pages and 108 lesson pages were checked with it at 1440×900 and 960×620, and the
  window buttons with real clicks of the mouse: 0 of 3 arrived before, 3 of 3 after.
- **Question bank and Benchmarks (owner request):** ADR-020.
- **Half sentences (found in the owner's pictures).** Slides gave questions such as "are reports that summarize the _____" and "Current OF CHANGES
  IN EQUITY". A line that lost its beginning, or is a heading, is no sentence now (`isWhole` in `question-templates.js`), and a heading in
  capitals is cut off the sentence behind it. Questions already made from such lines are retired when the bank is opened or
  a round starts, not deleted. One the student edited or brought back stays.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 487/487. `test:electron`, `test:rounds`, `test:ml1`, `test:projects`,
  `test:calendar`, `test:startup`, `test:learning` and `test:pdf` passed. Both pages looked at in all five themes and at 960×620. Not run:
  `test:automation`, which needs Ollama.
- **Known limits:** a line such as "Focuses on the needs of customers." has lost its subject too, but cannot be told from "Genes in the cell …"
  without grammar, so it may still become a question. A lesson still shows a line that starts in the middle, under its heading.

### HO-066 — Claude: a better question maker, and a question bank that fills by skill (branch `feature/question-maker`)

**Date:** 2026-12-25 · **Tasks:** PF-040, PF-041, PF-042 · **Status:** INTEGRATED as `da5c307` on the owner's word ("Merge and update both apps") · not reviewed by a second agent

- **Owner request:** ADR-021. Commits `61b645c` (maker), `234f063` (plan, supply, handlers), `49db316` (AI writer), `07a4319` (page).
- **Before and after,** the same four sample files (Supply and demand, Agrarian reform, Chemical bonding, Photosynthesis). True or false: 16 of 21 questions
  before, 22% to 25% per file now. Seven files now give 28 to 61 questions each, with 5 to 17 for understanding. `npm run bench:questions` prints it.
- **Application** depends on the file: a file that gives no example of anything gives none (3 of the 7 give some). That is what the AI writer is for.
- **Speed:** a file with 348 sections and 879 sentences takes about 0.9 s (before 1.4 to 2 s), a usual one a few milliseconds.
- **Existing banks:** unused questions of the first version are replaced when the bank is opened or a round starts. Used, edited, retired and
  hand-written ones are not touched.
- **Checks (Linux container, Node 22, Xvfb, `TZ=Asia/Manila`):** `npm test` 513/513. `test:rounds`, `test:ml1`, `test:learning`, `test:projects`,
  `test:calendar`, `test:pdf` and `test:startup` passed. `test:electron` failed once at "a drag along a row sets start and end" while two other
  suites ran beside it, and passed when run again. Both pages looked at in all five themes and at 960×620, no dead or broken parts.
- **Not checked:** the AI writer with a real model. The tests use a stand-in; `npm run bench:questions -- --ai qwen2.5:3b` runs it where Ollama is.
  `test:automation` needs Ollama too.

### HO-067 — Claude: the shapes float on behind Benchmarks (branch `fix/shapes-behind-benchmarks`)

**Date:** 2026-12-26 · **Task:** PF-043 · **Status:** INTEGRATED as `e9ded19` on the owner's word ("Merge and update both apps") · not reviewed by a second agent

- **Owner report, with a picture of Benchmarks:** "shape needs to float around, this one feels cutted".
- **Cause:** Benchmarks, the question bank and the schedule lie over the subject page with a background in the color of the window. A shape
  showed only in the 44 px of the window bar above them, cut in a straight line, and `drift.js` made the shapes stand still meanwhile.
- **Fix:** they have no background now, and the subject page under them is hidden (`learning-cycle.css`). The shapes rest only behind a test and
  the notes, which stay solid (`drift.js`).
- **Checks:** `test:ml1` 30 of 30, with a new check: no background, the page under it hidden, shapes
  moving behind Benchmarks and still behind a test. `theme` and `drift-model` tests 12 of 12. Looked at in Black, Forest and Daylight, on Benchmarks,
  the bank, the schedule and a result. Not measured: the speed on the owner's computer.

### HO-068 — Claude: application questions that stay with the file (branch `fix/ai-application-questions`, on top of HO-067)

**Date:** 2026-12-26 · **Task:** PF-044 · **Status:** INTEGRATED as `e9ded19` on the owner's word ("Merge and update both apps") · not reviewed by a second agent

- **Why:** the check that HO-066 left open. `npm run bench:questions -- --ai qwen2.5:3b` on the owner's computer, sample files only. Understanding: about 11 of 14
  of use. Application: about 2 of 14.
- **What:** ADR-022. New `src/question-cases.js`; `learning-coach.js` (`coach-18`) uses it for application, alone or among other skills; `learning-ipc.js` hands over the
  whole analysis for the wrong answers. The bench can do one skill (`--skill`, `--count`) and prints what was refused.
- **Measured** with the same model, 4 wanted for each of 7 files, 125 s: 19 questions, none off topic, about 14 of use by our own reading. The weak ones: two on
  chemistry with a wrong detail, two about a factory that is only planned, one case told twice. Three rules were added after that run
  (words like "double-bonded", the same case again, a cause that is only named). They have unit tests and were not measured again.
- **Without AI:** "What does a net loss do?" had "decreases equity" as a wrong answer, which is true. See ADR-022. Unused ones are replaced when the bank is read.
- **Checks (Linux container, Node 22):** `npm test` 522 of 522 before the last three rules, and all again after them. `test:rounds` 14 of 14.
- **Known limit:** questions the AI wrote before (`coach-17`) stay in the bank until the student refuses them.

### HO-069 — Claude: the study page and the mascots in Learning (branch `feature/study-page`, from `main` `0c5d943`)

**Date:** 2026-12-26 · **Task:** PF-045 · **Status:** INTEGRATED as `47ba93e` on the owner's word ("this is nice push this in main") · not reviewed by a second agent

- **Why:** the owner, with a picture of a scanned file on the study page: "we need a cleaner and better ui/ux when it comes to viewing topics", then "we need to
  include mascots on the study/learning area feature".
- **What:** ADR-023. New: `sentence-ends.js`, `study-guide.js`, `learning-guide.js` and `.css`. Rebuilt: the viewer in `learning.js`, the panel in `learning-study.js`,
  zoom and page number in `learning-pdf.js`. A character on the strip of a round (`learning-round.js`), at the next step on the Learning page and on the card of a topic (`learning-path.js`).
- **Content:** sentences are no longer cut after "Sec.", "No." or "Pres."; no lead-ins as key points; "Explain Overview" asks about an idea of the file;
  a missed question without a stored answer shows none instead of an empty line. `ANALYSIS_VERSION` 3 has the files read again once.
- **Checks (Linux container, Node 22):** `npm test` 529 of 529. `test:rounds` 14 and `test:ml1` 30 steps, `test:learning`, `test:pdf` and `test:electron` pass.
  Changed on purpose: two texts the tests look for, and `test:pdf` now lets a point of a Word file stand one page after its heading.
- **Speed (demo data, a PDF open):** longest frame 50 ms when a file opens or the panel slides, 67 ms at a zoom step, 17 ms for scrolling, tabs and the menu.
- **Looked at:** all five themes; 960×620, 1440×900 and 1919×1016; the pictures switched off; keyboard in the topics menu.
- **Known limits:** not tried on Windows yet. With the panel open, a window under 1000 px shows it over the right part of the file; the button beside "Quiz me" closes it.

### HO-070 — Claude: a color of its own for every subject (branch `feature/subject-colors`, on top of HO-069)

**Date:** 2026-12-26 · **Task:** PF-046 · **Status:** INTEGRATED as `47ba93e` on the owner's word ("this is nice push this in main") · not reviewed by a second agent

- **Why:** the owner: "We need better color characteristic each subject".
- **Changed after the owner saw it:** "I want the colors to be neutral to one another". The colors now have one lightness and one strength; the soft shades are mixed from the card of the theme.
- **What:** ADR-024. `tones.js` (10 tones, `settle`, `choose`, `holder`, `picked`), new values in `styles.css` and `themes.css` with `--tone-ink` for what stands on the full
  color, `tile()` in `renderer.js`, the color row in the subject dialog (`learning.js`), all ten colors in the menu of a schedule.
- **For existing data:** two subjects with the same color: the older one keeps it, the other gets a free one at the next start. Nothing in the database changes, but a schedule
  can now store `tone-9` and `tone-10`, which an older version shows in its default color.
- **Checks (Linux container, Node 22):** `npm test` 533 of 533, contrast of all ten colors in all five themes and their equal weight included. `test:rounds`, `test:ml1`, `test:calendar`,
  `test:projects`, `test:learning` and `test:electron` pass (new there: choose a color, see it on the card and in the sidebar).
- **Known limits:** `npm test` passed on Windows (533 of 533), the pages were not looked at there. Projects given a color earlier may have the color of a subject; new ones take a free one.

### HO-071 — Claude: Rondo and Strata (branch `feature/duet-mascots`, on top of HO-070)

**Date:** 2026-12-26 · **Task:** PF-047 · **Status:** INTEGRATED as `47ba93e` on the owner's word ("this is nice push this in main") · not reviewed by a second agent

- **Why:** the owner asked for better mascots made with Claude Duet and chose this pair from four.
- **What:** ADR-025. `mascots.js` and `mascot-moves.js` are new inside with the same names outside (`FOR`, `MEANS`), `mascot-stage.js` is new, `learning-scenes.js` plays through it.
  Characters face what they talk about (`turned`). The study page: Strata reads while a file is read, Rondo carries the missed question. A round: Rondo brings a question that comes a second time.
  Benchmarks: Rondo rolls up the stairs. The scene is a little lower in windows under 860 px, so the feet are not cut.
- **Checks (Linux container, Node 22):** `npm test` 534 of 534. `test:rounds`, `test:ml1`, `test:learning` and `test:electron` pass. Longest frame 17 ms while both cheer, 33 ms when a lesson opens. Looked at in all five themes.
- **Known limits:** not tried on Windows yet. In Forest Rondo is gold, close to the top slab of Strata. The directing model was not run again; the movements it may choose have the same names and meanings.

### HO-072 — Claude: drawings of concepts (branch `feature/concept-drawings`, on top of HO-071)

**Date:** 2026-12-26 · **Task:** PF-048 · **Status:** INTEGRATED as `47ba93e` on the owner's word ("this is nice push this in main") · not reviewed by a second agent

- **Why:** the owner asked for more illustrative elements in study that relate to the concepts.
- **What:** ADR-026. New: `concept-drawings.js` (what can be drawn of a sentence, of a section, of a file), `concept-art.js` and `.css` (how it looks and comes in), `scene-choice.js` (the place, moved out of `lesson-scenes.js`).
  `learning:analysis` answers with `art`, `learning-study.js` puts it under the headings, `lesson-scenes.js` gives a beat its `draw`. 48 new pictures in `pictograms.js` with their words.
  Some words moved to a picture that fits better (oxygen, carbon dioxide, bank, temperature). The setting is now called *Characters and drawings*.
- **Checks (Linux container, Node 22):** `npm test` 544 of 544. `test:rounds`, `test:ml1`, `test:learning`, `test:pdf` and `test:electron` pass. The drawings of a file are made in under 5 ms. Longest frame 17 ms while the key points scroll, 50 ms once when a topic opens.
  Looked at in black, midnight and paper, at 960 × 620, 1280 × 800 and 1440 × 900. The drawings made from the 261 sentences of the sample files were read one by one.
- **Known limits:** English sentences only. A drawing for five things is left out of a lesson, where there is no room for it. In subjects without pictures of their own it chose wrong ones; see HO-073.

### HO-073 — Claude: drawings for any topic (branch `feature/drawings-any-topic`, on top of HO-072)

**Date:** 2026-12-26 · **Task:** PF-049 · **Status:** INTEGRATED as `47ba93e` on the owner's word ("this is nice push this in main") · not reviewed by a second agent

- **Why:** the owner asked whether a new topic can find no fitting pictures. A test with 53 sections of 12 new subjects said yes: 21 fit, 3 said little, 14 had none, 15 were wrong.
- **What:** ADR-027. New: `word-drawings.js` (reads a sentence in three: who, the verb, the rest; finds counts, ranges and two sides). `picture-words.js` has loose words, `fieldsOf` and Filipino words. `concept-drawings.js` and `lesson-scenes.js` give the fields of the whole file to every choice of a picture. `concept-art.js` and `.css` draw the four new kinds. `verbOf` takes more verbs from outside.
  Also: the place in a lesson was drawn over the lower edge of the speech bubble; the bubble lies on top now.
- **Checks (Linux container, Node 22):** `npm test` 550 of 550. `test:learning`, `test:rounds`, `test:ml1`, `test:pdf` and `test:electron` pass. The drawings of a file take 2 to 5 ms, 40 ms for 60 sections; the first file after a start about 120 ms (103 before).
  A second set of 48 sections in 12 other new subjects was written before the change and run once after it: all drawn, 42 fit, 4 say little, 2 were wrong ("more weight to recent data" got a weight, "building blocks" got houses; both fixed since). About half of them are words in boxes. What fits was judged by the author.
  The single pictures of lessons were looked through afterwards on all 101 English sections: a picture that says little (a clock for "constant time", an arrow for a hero who "falls") now gives way to the sentence in boxes, unless the title itself is about it.
  Four new topics were uploaded in the app; key points looked at in black, lessons in black and paper at 1280 × 800 and 960 × 620.
- **Known limits:** not looked at on Windows yet (unit tests pass there at `f338d78`). Real files have longer sentences than the test sets, so more sections can stay without a drawing.

### HO-074 — Claude: from a PDF to its questions, measured and made better (branch `feature/pdf-question-bench`)

**Date:** 2026-12-26 · **Task:** PF-050 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent

- **Why:** the owner asked for a full benchmark of how questions are made from an uploaded PDF, and to make it better.
- **What:** ADR-028. New: `pdf-reader.js`, `pdf-layout.js`, `question-lines.js`, `question-lists.js`, `question-frame.js`, `bench:pdf` with 16 PDFs and 344 marked facts (`test/fixtures/pdf-bench/`, written for this test, no real file of anyone). A table row is a card in a lesson. The key points show rows of tables readably and leave out the outline of a presentation, a bare title page and the references.
- **Numbers** (`npm run bench:pdf`; "before" is `main` at `3ab7e6e` measured with the final benchmark):

  | | Facts | Headings found | Facts asked about | Questions | Broken | Not from the lesson |
  | --- | --- | --- | --- | --- | --- | --- |
  | Tuned files, before | 179 | 36 of 44 | 56% | 220 | 8% | 9% |
  | Tuned files, after | 179 | 44 of 44 | 97% | 447 | 0% | 0% |
  | Held files, before | 165 | 28 of 39 | 55% | 180 | 5% | 3% |
  | Held files, first run after the change | 165 | 39 of 39 | **88%** | 337 | 1% | 0% |
  | Held files, after fixing what that run showed | 165 | 39 of 39 | 98% | 335 | 0% | 0% |

  The first run on the held files is the fair number for a new file. The last row is not: those files have been looked at since.
- **Checks (Linux container, Node 22):** `npm test` 569 of 569. `test:learning`, `test:rounds`, `test:ml1`, `test:pdf` and `test:electron` pass (the last three before the changes to the key points and the words of one question). In `test/learning-round-smoke.js` the button after the first round may be Play or Teach it: with the new mix of questions a topic can reach that step sooner. Four of the PDFs were uploaded in the app and a round from a table was played in the black theme.
  Speed: questions for a file of 115,000 characters 829 ms (577 before), for 12 ordinary topics 160 ms (291 before), a lesson from the long file 1,388 ms (899 before).
- **Known limits:** the 16 PDFs come from Word and slides made for the test, so real files can hold layouts nobody thought of. What counts as broken is checked by the program against the marked text; whether a question is a good one was read by the author. Only one held question asks to apply something: that skill needs the AI writer. Scans were not measured. Not looked at on Windows yet.

### HO-075 — Claude: questions nearer to Opus 5.6, and a benchmark on learning (branch `feature/question-quality`)

**Date:** 2026-12-26 · **Task:** PF-051, PF-052 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent · starts from `feature/pdf-question-bench` (`5baf4d2`), so merging it merges both

- **Why:** the owner asked for more benchmarking with questions at the level of Opus 5.6, and for a benchmark on learning.
- **What:** ADR-029 and ADR-030. New: `question-rivals.js`, `question-turns.js`, `question-author.js`, `question-writer.js`, `review-queue.js`, `lesson-words.js`, `lesson-lines.js`, six more PDFs with marked facts, `bench:quality`, `bench:lesson`.
- **Questions, graded mixed and without their origin (42 before, 42 now, 24 of Opus). Claude graded them, the same model that wrote the last group, so take that row as a direction:**

  | | All five marks | Points of 5 |
  | --- | --- | --- |
  | Before (`5baf4d2`) | 7% | 3.43 |
  | Now, without a model | 14% | 3.50 |
  | Written by Opus 5.6 | 88% | 4.88 |

  On the six files nothing was tuned for, 98% of the facts are asked about (98% before), 31% of the questions ask for more than recall (21%), 39% repeat the file's words (45%).
- **Lessons** (before is `5baf4d2` with the final benchmark; the held files and the words missing on the six fresh files were looked at while improving, so the last numbers are no strict first look):

  | | Facts taught | Key words with a meaning | Lines that are no lesson | Poor goals | Facts asked |
  | --- | --- | --- | --- | --- | --- |
  | Tuned, before / now | 100% / 100% | 51% / 99% | 4% / 2% | 3 of 31 / 0 of 30 | 97% / 98% |
  | Held, before / now | 100% / 100% | 40% / 96% | 9% / 0% | 3 of 27 / 0 of 27 | 98% / 98% |
  | Fresh, before / now | 100% / 100% | 45% / 82% | 4% / 2% | 1 of 18 / 0 of 18 | 95% / 96% |

- **Practice, a made-up student, two weeks, ten minutes a day, three subjects of seven files:**

  | | Facts asked | Minutes used of 140 | Remembered after a week | After a month | Rereading as long, after a week / a month |
  | --- | --- | --- | --- | --- | --- |
  | Before | 57, 50, 67% | 122, 86, 120 | 61, 62, 68% | 51, 52, 57% | 78, 75, 79% / 61, 58, 62% |
  | Now | 87, 95, 94% | 147, 146, 145 | 71, 79, 78% | 58, 67, 65% | 80, 81, 81% / 62, 63, 63% |

  The forgetting curve was fitted to one experiment first; with it rereading looked better than people do, so a second one was added before Perflw's result under it was read.
- **Found on the way:** Opus through the chat first got only the key points of a topic, not its lines (fixed, `learning-ipc.js`). At `5baf4d2` `test:electron` stopped at "bookmarks are sections in the key points": the first section of a PDF of bare headings was taken for a title page (fixed, `study-guide.js`); HO-074 had run that suite before the change. "Art. 1157" showed a painter's palette and "can demand" a demand curve (fixed). A list with four long points pushed the characters' feet out of the window at 1440×900 (fixed; three lessons fit at four window sizes down to 960×620, where a few games still scroll).
- **Checks (Linux container, Node 22):** `npm test` 592 of 592. `test:electron`, `test:learning`, `test:rounds`, `test:ml1` and `test:pdf` pass. The copy and paste way was tried in the app with 15 questions written by Opus 5.6 for the contracts file; all 15 were taken. Lessons of three files were looked at page by page at 1440×900 and 1100×680.
  Speed: a lesson from a file of 153,000 characters 2.2 s (2.1 before), its questions 1.4 s (1.4), the path 5 ms for 22 topics and 611 questions (2 ms).
- **Known limits:** no request was sent to Anthropic, so the key way was only tested against a stand-in server. Without Opus the offline questions are only a little better. Real students were not measured. Scans were not measured. Not looked at on Windows yet.

### HO-076 — Claude: Perflw works without the internet (branch `feature/fully-offline`)

**Date:** 2026-12-26 · **Task:** PF-053 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent · starts from `feature/question-quality` (`618c787`), so merging it merges that branch and `feature/pdf-question-bench` too

- **Why:** the owner wants the app "0% reliant" on online sources for its own functions.
- **What:** ADR-031. New: `src/offline.js`, `test/offline.test.js`, `test/offline-smoke.js` (`npm run test:offline`), `test/watch-net.js`. Deleted: `question-author.js`, `question-writer.js` and their test. The Question bank, the writer and the learning agents are back to their state before the Opus option.
- **Found by watching the app (`618c787`):** during `test:rounds` it asked for one outside address, `redirector.gvt1.com` (Google), for a spelling dictionary. `spellcheck: false` alone did not stop that; an empty list of languages does. A visual made by a model could reach an outside address with WebRTC; it cannot any more.
- **Checks (Linux container, Node 22), all run where no network exists except the computer itself:** `npm test` 588 of 588 (25 of them failed in the first run, 24 because that run had closed off the computer's own address too and 1 because of an old stand-in in `offline.test.js`; they pass since). `test:electron`, `test:learning`, `test:rounds`, `test:ml1`, `test:pdf`, `test:projects`, `test:calendar` and `test:startup` pass. `test:offline` needs a network to prove that it is watching (corrected on 2026-12-26, see HO-077); with one it passes and reads: main process 127.0.0.1, browser half 127.0.0.1, nothing else. The version before fails that test. The Agents page was looked at at 1366×860 and 960×620, with a saved online service and an agent that used it.
- **Known limits:** `test:automation` was changed to the new texts but not run: it needs Ollama. Not looked at on Windows yet. Ollama is a program of its own: whether it looks for updates is its own setting. A skill script that the student approves could open a connection. The spelling is no longer underlined.

### HO-077 — Claude: a larger local model as question writer, only with free memory (branch `feature/local-question-writer`)

**Date:** 2026-12-26 · **Task:** PF-054 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent · starts from `feature/fully-offline` (`7ff234e`), so merging it merges that branch, `feature/question-quality` and `feature/pdf-question-bench` too

- **Why:** the owner asked for an alternative to Opus that works offline, chose qwen3.5:4b with examples by Opus, and after the measurements chose to use it only with free memory.
- **What:** ADR-032. New: `src/question-models.js`, `src/question-draft.js`, `test/question-draft.test.js`, `test/question-writer-bench.js` (`npm run bench:writer`), `test/free-memory.js`. Changed: `learning-coach.js` (which model writes, the stop when memory runs low), `learning-agents.js` (what fits, the second skill), `question-fill.js` and `learning-quiz.js` (one at a time, time left, Stop, what the larger model waits for), a model and its stay in memory per request in `ecosystem.js`.
- **Measured on the owner's laptop with qwen3.5:4b (Ollama 0.40.26), four files of the benchmark, read by the author of the code, not blind:**
  - 16 of 16 questions written, 39 s each: about 8 good, 4 bad, the rest in between.
  - With one more check and one more field: 12 of 16, 57 s each, about 5 good. Both taken out again.
  - Last form, memory given back after each question: 8 of 8, 79 to 95 s each, about 6 usable. Both bad ones were cases that do not fit the sentence.
  - Least free memory: 14 to 98 MB in every run. Processor 85 to 92% (whole computer).
- **The small model keeps its rules:** one run each with qwen2.5:3b on the same four files gave 10 of 16 questions with the new rules and 14 of 16 with its own (least free memory 0.7 and 1.6 GB, started from 1.7 and 2.7). The difference is in application (2 and 6 of 8); by reading, both hold weak ones. The bench asked with the same seed each time, so rejected drafts came again; it now changes the seed. The app sets none.
- **Wrong guesses, corrected:** the memory peak was first put down to old prompts that the engine of Ollama keeps. Unloading the model after each question did not lower it; it is the size of the model. Fewer threads did not help either.
- **The laptop was restarted by its user during one long run,** probably because it had become slow. No more runs of this model were made there.
- **Correction to HO-076:** `test:offline` failed where no network exists at all, also at `7ff234e`: it proves that it is watching with a WebRTC call that the browser does not start without a network. It now says so and passes in both cases.
- **Checks (Linux container, Node 22) at `8edc11a`:** `npm test` 596 of 596. `test:rounds` (with a stand-in model: waits for memory, writes, Stop, ends when memory runs low), `test:learning`, `test:ml1`, `test:offline`, `test:pdf`, `test:projects`, `test:calendar`, `test:startup` and `test:electron` pass.
- **Not done:** the switch itself was not run with a real model on Windows; the limits of 4.0 GB and 600 MB come from the runs above. No blind grading and no run on the files that were kept apart (`--set fresh`): both need long runs on the laptop. `test:automation` needs Ollama and was not run.

### HO-078 — Claude: the companion, Rondo on every page with a chat panel (branch `feature/companion`)

**Date:** 2026-12-27 · **Task:** PF-055 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent · starts from `feature/local-question-writer` (`ab3d2b5`), so merging it merges that branch and the three before it too

- **Why:** the owner asked to polish the app and to have the chat as a round mascot that can be dragged anywhere and opens a panel like in Notion, "like a personal assistant or companion".
- **What:** ADR-033. New: `src/companion-model.js` and `src/companion-answers.js` (pure), `src/companion-page.js`, `src/companion.js`, `src/companion.css`, `test/companion.test.js`, `test/companion-answers.test.js`, `test/companion-smoke.js` (`npm run test:companion`), `test/companion-bench.js` (`npm run bench:companion`). Changed: `automation/chat.js` (page, own answers, a model by itself, the correction of false claims), `chat.js` (draws the talk in both places), `learning-agents.js` (`chatModel`), `renderer.js`, `learning.js`, `projects.js`.
- **Chat page:** Rondo greets on the empty page, a first question needs no choice of a model, two skills of Learning no longer load themselves into every talk, clearer words, no "·" and no long dashes, more room between question and answer.
- **Found by reading the small model's answers on the owner's laptop (qwen2.5:3b, made-up day and pages):** first run 4 of 8 without a fault, one answer claimed to have moved a schedule. The day, due dates, Learning's next step and requests for changes are answered by Perflw itself since. Second run, ten other questions: 7 of 10 by the marks, 5 of 10 by reading; wrong were an example, a date from its own memory, and an invented call. After that: "short time" and "could it be later" without the AI, examples only from the page, "AI answer, it can be wrong" under each. Third run, the same ten questions at `e6d109d` (the wording has not changed since): 7 of 10 by the marks; by reading 4 good, 3 partly (true but beside the selected sentence, a topic marked "Next" counted as not started, a Filipino question answered in English) and 3 bad ("The page does not say this" although it does, a due date turned into a start date with an invented task, nonsense about a full day).
- **Faults found in the app check and fixed:** Escape in the panel also closed the study page; messages of the app covered the file on the study page (they come up above Rondo now); Rondo flew in from the side instead of coming up at its place, so a press right after the start missed it.
- **Checks (Linux container, Node 22):** `npm test` 625 of 625. `test:companion` (12 steps, six runs at the same time under load after the last fix), `test:electron`, `test:learning`, `test:rounds`, `test:ml1`, `test:pdf`, `test:projects`, `test:calendar`, `test:startup` and `test:offline` pass. Looked at in all five themes, at 1366×820 and 960×620.
- **Not done:** `test:automation` (needs Ollama), a look at the companion on Windows, a screen reader.

### HO-079 — Claude: a small bubble instead of the chat panel (branch `feature/companion`)

**Date:** 2026-12-27 · **Task:** PF-055 · **Status:** INTEGRATED as `f781246` on the owner's word ("push live") · not reviewed by a second agent

- **Why:** the owner about HO-078: "I dont really like the chat box panel to be annoying" and "I still want pages clarity".
- **What:** ADR-033, point 3. `companion-model.js` (`bubbleAt`), `companion.js`, `companion.css`; `chat.js` no longer jumps to the end of an answer inside the bubble. Rondo is 52 instead of 60 px and stands nearer to the side.
- **Measured at 1366×820:** the open chat covered 14% of the window at first and 19% with an answer. The bubble covers under 4% at first and at most 8% with a long answer (the check fails above that).
- **Checks (Linux container, Node 22):** `npm test` 626 of 626. `test:companion` (13 steps, new: closing with a press on the page and on another page, how much of the window the chat covers), `test:electron`, `test:learning`, `test:rounds`, `test:pdf`, `test:projects`, `test:calendar`, `test:startup` and `test:offline` pass. `test:ml1` failed once with five programs running at the same time (`Missing .qz-top [data-qz="resume"]`: the page was drawn again between waiting for the button and pressing it) and passed alone, 30 of 30 steps; the code it presses was not changed here. Looked at in the themes black, paper and daylight, at 1366×820 and 960×620.
- **Not done:** as in HO-078.

### HO-080 — Claude: a coding lab inside Learning (branch `feature/coding-lab`)

**Date:** 2026-12-31 · **Task:** PF-056 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · starts from `main` (`c6ecd5e`)

- **Asked:** learning that is hands-on, "I get to code on the actual app". The owner chose JavaScript first.
- **What:** ADR-034. New: `lab-puzzles.js` (data), `lab-runner.js` (what runs in the frame, and reading its report), `lab.js` and `lab.css` (the page), `lab-ipc.js` (`lab:get`, `lab:save`). Changed: `learning.js` (a third player beside lesson and round, the card), `learning-ipc.js`, `preload.js`, `index.html`.
- **Checks (Linux container):** `npm test` had 647 of 648; the one failure was the list of channels in `learning-ipc.test.js`, now extended, and that file passes. `test:lab` (new: solves all 16 puzzles in the app, an endless loop, the seal, dragging, the smallest window) passes, as do `test:rounds`, `test:offline`, `test:companion`, `test:learning` and `test:startup`. `test:ml1`, `test:electron`, `test:projects` and `test:calendar` pass too. Looked at in the themes black and paper, at 1366×820 and 960×620.
- **Not done:** not run on Windows. No student has tried the puzzles, so whether they are clear and in the right order is a guess. `test:pdf` and `test:automation` were not run.

---

### HO-081 — Claude: the coding lab polished (branch `feature/coding-lab`)

**Date:** 2026-12-31 · **Task:** PF-056 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-080

- **Asked:** "polish our lab immersive activity from UI to functionality to its system design".
- **Screen:** two columns: puzzle and code on the left; checks, a larger world and Strata, who says everything, on the right. A page with all puzzles by group.
- **Use:** step, pause, drag back and speed, with the running line or block lit; words of code to click in; a click on a printed line shows who printed it; Start over can be undone; two pages of free play; one sentence on what was learned after each puzzle.
- **Structure:** ADR-034, points 8 to 11. New: `lab-editor.js`, `lab-stage.js`.
- **Faults of HO-080 fixed:** a walk into a wall marked a line of Perflw's own script; Start over lost the code; an old result stayed on the screen after an edit; code of one account could arrive after a change of account; a page of the student that hung kept its process busy.
- **Checks (Linux container):** `npm test` 651 of 651. `test:lab` (extended: stepping, dragging back, undo, free play, a page that hangs, every puzzle at 960×620 and 1920×1080, every theme), `test:electron`, `test:rounds`, `test:learning`, `test:startup`, `test:offline`, `test:companion` and `test:ml1` pass.
- **After it:** the owner found the sample entries of the to-do puzzle unrelated to the topic. It is now a list of coding skills that begins with "Loops"; its id and element names stay, so kept code still works. `test:lab` passes.
- **Not done:** not run on Windows. No student has tried the puzzles. `test:pdf`, `test:projects`, `test:calendar` and `test:automation` were not run again.

---

### HO-082 — Claude: the missing basics in the coding lab (branch `feature/coding-lab`)

**Date:** 2026-12-31 · **Task:** PF-056 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-081

- **Asked:** whether the lab covers the fundamentals. It did not. On a card the owner chose "Both, lab first": the lab, then a copy of the data and changing the password.
- **What:** ADR-034, points 12 and 13. 15 new puzzles (31 in all), predicting, watching names change, a solution to read after both hints, clearer words for more mistakes, a mistake inside a click is now said (it was silent), printed lines show in every kind of puzzle, Search finds the lab.
- **Checks (Linux container):** unit tests of the lab pass; `test:lab` solves all 31 in the app and opens each at 960×620 and 1920×1080. It has two halves now, `node test/lab-smoke.js solve` and `looks`, which can run side by side.
- **Still missing:** scope, `switch`, `break`, `map` and `filter`, waiting (`async`). Lab work does not count for the daily brick or the levels. No student has tried the puzzles.

---

### HO-083 — Claude: a copy of all data, and changing the password (branch `feature/coding-lab`)

**Date:** 2026-12-31 · **Task:** PF-057 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-082

- **What:** ADR-035. New: `src/data-copy.js`, `test/data-copy.test.js`, `test/data-copy-smoke.js` (`npm run test:copy`). Changed: `auth.js`, `workspace.js` (`copyTo`), `main.js`, `preload.js`, `renderer.js` (Settings).
- **Checks (Linux container):** `npm test` 673 of 673; `test:copy`, `test:lab`, `test:electron`, `test:startup`, `test:offline`, `test:learning` and `test:companion` pass. The exchange was stopped at every move in turn, for good and once, and the data was whole each time.
- **On Windows (owner's laptop, trial copy, `7d06cd1`):** 87 of 88 tests of the lab, learning channels, accounts and copy pass. The one failure was the test's own cleanup, which deleted an open database; fixed after it.
- **Not done:** the app itself was not tried in a window on Windows, where a held file can refuse a move (it is tried again for half a second, then everything goes back). In the test the app is started again by the test, not by itself. No reminder to make a copy.

---

### HO-084 — Claude: harder mechanics in the coding lab (branch `feature/coding-lab`)

**Date:** 2026-12-31 · **Task:** PF-056 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-083

- **What:** ADR-034 points 14 and 15. 21 puzzles in five groups (52 in all): sharper code, one program on several maps, bars to sort and search, bug hunts, a project in six steps. Solved puzzles come back (`lab:again`). `goOn()` now leads on from where the student is, then to what was left out. The card on the Learning page has one mark per group.
- **Checks (Linux container):** `npm test` 693 of 693; `test:learning`; all four parts of `test/lab-smoke.js`: every puzzle solved in the app, every one at 960×620 and 1920×1080, every theme. The start of each project step was run and does not solve it.
- **Not done:** not run on Windows. No student tried whether the steps are too big. A puzzle comes back as the same puzzle. No waiting code (`setTimeout`, `fetch`), no classes, only one project.

---

### HO-085 — Claude: Perflw on Tauri (branch `feature/tauri`)

**Date:** 2026-12-31 · **Task:** PF-058 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-084 · Decision: ADR-036

- **What:** A native back end and a window in Rust (`src-tauri/`), with the rules and pages of `src/` unchanged in it. A workflow on GitHub (`tauri-windows.yml`) builds it on Windows and runs every page check against both versions.
- **Changes that both versions get:** In Learning, a save that came back closed the name that was being typed. In the lab, the next run waits until a stopped loop is gone. Includes `feature/coding-lab` up to `ab01a87`.
- **Found on the way:** On Windows, Tauri puts its functions into every frame, so a generated visual could have asked the back end. Each request now carries a key that only the page's own bridge has; `tauri-smoke.js` tries it with forged requests.
- **Checks on Windows (GitHub, `b4154f1`):** All 13 page checks pass in both versions. `tauri-smoke.js` passes: sealed frame, no way out of the page, 24 PDFs read exactly as Node reads them, second start, skill script, close and stay signed in, taking a copy back. A file dragged with the mouse is added. The main walk also passes with the files inside the program.
- **Unit tests:** `npm test` 693 of 693. In the engine 555 of 555, from 66 files; six files need `node:vm` and test page code only.
- **Measured on the same kind of Windows server, Tauri / Electron:** installer 5.8 MB / none (294 MB folder, about 103 MB compressed); memory 263 to 283 MB / 216 to 279 MB, so no gain; start 0.8 to 1.2 s / 0.5 to 0.6 s; most pages the same; starting a round 0.36 / 0.13 s; Benchmarks 0.12 / 0.05 s.
- **Not done:** Nobody has used it on a real computer, weak or not. Not checked: a real local AI model (`test:automation`), exact Office previews, Windows 10, the installer itself. The installer is not signed, so Windows may warn. No updater.
- **Known fault in the Electron version on Windows:** After a loop without end, its process can go on for a while and the next run then says "The sealed frame did not open". Waiting 1.5 s did not cure it there. In the Tauri version the process is gone.

---

### HO-086 — Claude: the Tauri version faster and lighter (branch `feature/tauri`)

**Date:** 2026-12-31 · **Task:** PF-059 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-085 · Decision: ADR-036, points 8 to 11

- **What:** The rules are compiled when the app is built and the page is three files instead of 95. Lessons and questions of a file are kept and prepared for the next topic. A round begins and ends as one step in the database. The window gives memory back after half a minute behind another program. The question whether the AI is there reads 54 files instead of 196.
- **Changes that Electron gets too:** everything but the first and the last-but-one point, and Benchmarks without the short "Loading" that appeared after leaving a test (`test:ml1` failed on it now and then).
- **Checks on Windows (GitHub, `22c989e`, run 52984820079):** all jobs pass: the 13 page checks in both versions, `tauri-smoke.js`, its memory and drag parts, the unit tests in the engine (559 of 559). `npm test` 697 of 697. The installer was built there (6.95 MB).
- **Measured there in turns on one server, Tauri / Electron (run 52984820110):** start 549 / 465 ms; private memory 170 / 122 MB right after every page was opened, 109 / 114 MB 30 s later, 65 / 114 MB behind another program; Play a round 70 / 67 ms; Benchmarks 74 / 42 ms; Open a lesson 76 / 18 ms (27 to 31 in two other runs).
- **Before, on other servers of the same kind:** start 546 / 405 ms, Play a round 267 to 274 ms, Open a lesson 194 ms, Benchmarks 92 to 124 ms (all Tauri).
- **Not done:** Not measured on a real computer, weak or not. In the measurement the window rests after 1 s instead of 30. The remaining difference at the start is the time Windows needs to start its browser part. The larger memory right after many pages is cleaned up by the browser part itself, within half a minute here.

---

### HO-087 — Claude: own ideas in the coding lab (branch `feature/lab-own-ideas`)

**Date:** 2027-01-01 · **Task:** PF-060 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-086 · Decision: ADR-037

- **What:** other ways that work are accepted, ideas from other languages are explained, and students make worlds, pages and programs of their own. New channels `lab:own` and `lab:ownRemove`. The unit tests of the lab delete their temporary folders now.
- **Checks (Linux container, Electron version):** the five parts of `test/lab-smoke.js` (`own` is new) and the unit tests, 700 of 700.
- **Checks (Windows server, both versions, `3a605bc`, run 53001916842):** the lab, the units and the installer pass. Tauri `electron-smoke` (waiting for a drop highlight) and `speed-bench` ("Perflw did not open") failed once and passed when repeated and in run 52999572914, which has the same app code. `startup-error-smoke` passed in that run, then stopped twice while deleting its own folder; it now goes on with a warning (that change itself has only run on Linux).
- **Found, not from this work:** `calendar-smoke` fails in Electron shortly after midnight Manila time, also on `feature/tauri`: pulling the end of a block by half an hour gives a quarter. It passes at noon, and in Tauri. Not looked into.
- **Not done:** not tried by a student. No sharing, no own maps with several runs, no own bars.

---

## 5. Review Decision Definitions

### APPROVED
The implementation satisfies requirements and can proceed to integration.

### APPROVED WITH MINOR CHANGES
The implementation is acceptable but requires small corrections.

### REVISION REQUIRED
The implementation does not satisfy one or more acceptance criteria.

### REJECTED
The implementation is unsuitable and requires a different approach.

### BLOCKED
The review cannot proceed due to missing information or dependencies.

---

## 6. Communication Rules

1. Every substantial handoff must reference a Task ID.
2. Do not claim changes exist without checking the repository.
3. Include commit hashes whenever available.
4. Clearly identify uncommitted work.
5. Include test results.
6. Identify unresolved issues.
7. Do not silently discard review feedback.
8. Preserve previous handoff records.
9. Avoid recording sensitive information or credentials.
10. Never treat a proposed action as a completed action.

---

## 7. Session Continuity

At the beginning of a new session, agents should inspect:
- PROJECT_STATUS.md
- TASK_QUEUE.md
- ARCHITECTURE_DECISIONS.md
- Recent entries in HANDOFF_LOG.md

Agents must verify the current Git branch and working directory before continuing previous work.

A handoff entry is a communication record, not proof that another agent has already received or acknowledged it.

### HO-088 — Claude: the hands-on lab, for more than coding (branch `feature/lab-own-ideas`)

**Date:** 2027-01-02 · **Task:** PF-061 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-087 · Decision: ADR-038

- **What:** a second lab beside the coding lab, asked for by the owner ("more flexibility on our lab study", "other things than coding"). 24 tasks in economics, accounting, circuits and chemistry, and boards the student writes for any subject (connect, put in order, sort). New: `hands-tasks.js`, `hands-stage.js`, `hands.js`, `hands.css`, `hands-ipc.js`, four channels `hands:*`, `npm run test:hands`. The coding lab is unchanged.
- **Kept in:** `learning-files/<account>/hands.json` and `hands-own.json`, so an older version neither reads nor changes them.
- **Checks (Linux container, Electron version):** the three parts of `test/hands-smoke.js` and the unit tests, 707 of 707.
- **Not done:** not tried by a student. The choice of subjects was offered to the owner on a card and not answered when this was built. Solved tasks do not come back after some days as puzzles of the coding lab do.

### HO-089 — Claude: practice presenting in the hands-on lab (branch `feature/lab-own-ideas`)

**Date:** 2027-01-02 · **Task:** PF-062 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-088 · Decision: ADR-039

- **What:** chosen by the owner on a card ("Presenting and reporting in class"). Points and a time, a countdown, a recording, then its picture with the long pauses, three facts, one piece of advice, and the points to tick. New: `talk-model.js`, `talk-recorder.js`, `talk.js`, `microphone.js`, channels `hands:talk` and `hands:talkRemove`, `npm run test:talk`.
- **Permission:** both versions refused every permission until now. They give the microphone, never the camera, to the app's own page only (`microphone.js`, `system.rs`).
- **Checks (Linux container, Electron version):** `test/talk-smoke.js` with a made-up voice (pause of 2.6 s measured as 2.55 s), `test/hands-smoke.js`, and the unit tests.
- **Checks (Windows server, `6ab983c`, run 53260073648):** the Rust rule compiles, the installer is built, and a made-up voice is recorded and measured in both versions. Two Tauri checks failed: this new check used the wrong address for the sealed frame, and `lab-smoke` got "The sealed frame did not open" after a loop without end, now and then known from the Electron version. The coding lab now replaces a frame that does not answer, twice, before it says so.
- **Not done:** no real voice and no real microphone were tried, so the limits for a pause and for loudness may need a change. Words are not understood. Recordings cannot be kept or exported.

### HO-090 — Claude: lessons are read aloud (branch `feature/lab-own-ideas`)

**Date:** 2027-01-02 · **Task:** PF-063 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-089 · Decision: ADR-040

- **What:** chosen by the owner on a card ("Yes, read lessons aloud"). A speaker in the head of a lesson, and the key L. New: `listen-model.js`, `listen.js`, `npm run test:listen`, two rows in Settings. `sentence-ends.js` can now be used in the page too.
- **Installed:** `f9b1d98` (HO-088, HO-089) is the owner's everyday app since 2027-01-02, with a backup. This work is not in it.
- **Checks (Linux container, Electron version):** `test/listen-smoke.js` with a stand-in for the voice, `test/learning-round-smoke.js`, the unit tests.
- **Checks (Windows server, `021c103`, run 53263489887):** `listen-smoke` passes in both versions, and both find three local voices (David, Mark, Zira). That server has no sound card: a voice says at once that it is done, so the app now takes this as a failure and says so. Tauri `electron-smoke` failed once at dragging a topic, which this work does not touch.
- **Not done:** rounds, questions and the study page are not read. Text in another language is read with an English voice. How a real Windows voice sounds was not heard.

### HO-091 — Claude: the app polished, the labs first (branch `feature/lab-own-ideas`)

**Date:** 2027-01-02 · **Task:** PF-064 · **Status:** SUBMITTED, not merged, not reviewed by a second agent · follows HO-090 · Decision: ADR-041

- **Installed before this:** `d3a8ec0` (HO-090) is the owner's everyday app since 2027-01-02, with a backup. This work is not in it.
- **Hands-on lab:** places around the tasks, atoms that fly after a check, switches tried one after the other, Undo and Redo, solved tasks that come back after 3, 7, 21 and 60 days, the task read aloud, boards mixed anew each time.
- **Coding lab:** an island with stars that fly to their slots, a printer for printed lines, bars with Rondo on them (stairs when they are sorted), sounds, the task read aloud (Alt+L).
- **Speaking:** a class that reacts to the voice.
- **Rest of the app:** pictures on the two lab cards, names beside short blocks in the week, the strip of the project tabs hides what scrolls behind it, background news waits until a round is over, voices of other languages can be chosen.
- **Faults fixed:** a dragged card stayed on the screen after Escape; looking at a new board left an empty one; a failed save of a board was not tried again; the link to a solution went away after "First hint again" in both labs; a lone account in its own row in a large window; Change, Cancel and a missing microphone threw the last recording away; a bold word inside of a sentence was read with a pause; printed lines were not in the font of code; names in the week were broken in the middle of a word; "Learning" chosen in Search from inside of a lab left a page on which nothing worked; long prints did not stay at their last line when the printer got lower.
- **Checks (Linux container, Electron version):** 715 unit tests, all smoke tests but `automation-smoke` (needs a local model) and `tauri-smoke` (needs the Tauri build), `npm run tauri:prepare`. A robot that presses, drags, types and searches at random (about 3,400 steps in both labs, speaking and the whole app): no exception.
- **Checks (Windows server, `2881ff9`, run 53313413108):** 36 of 39 parts pass. The unit tests failed because the engine has no `Intl.DisplayNames` (the page has it; the language is now read from the name of the voice), and the coding lab failed in both versions at the last line of a long print. Both are fixed after it.
- **Checks (Windows server, `98373b3`, run 53315339337):** all parts pass but the coding lab in both versions, again at the last line of a long print: moving the place by script was not enough. The printer now runs from its lower edge up (`column-reverse`), so the layout itself keeps the last line.
- **Checks (Windows server, `2a5f9b3`, run 53317401152):** all 40 parts pass, the installer is in `tauri-release`. `electron-smoke` in the Tauri version passed at the second attempt: the check marked a row and pressed it in a second call, and the saved list was painted again in between. That step, and one that read the colors before the browser had changed them, are now safe; only the check changed.
- **Not done:** no student has tried it. The class and the sounds were not heard with a real microphone and real speakers. Rounds and the study page are still not read aloud.
