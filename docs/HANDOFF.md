# Handoff log

Newest entry first. Each entry: date, agent, branch, last commit, done, half-done, tests run, next step.
Keep it short; detail belongs in PR descriptions and `docs/QA_REPORT.md`.

## 2026-12-20 · Codex · feature/studio-guidance-batch-camera · PR #6
- Last code commit 3528587. Owner requested direct Vercel publishing. Production cliplyy-psi.vercel.app/studio verified byte-for-byte against the tested file. Branch deployed directly. Main has NOT merged #6, so the next main deployment can replace this version.
- Gaming now looks for bursts relative to surrounding audio and identifies spoken reactions backed by nearby peaks. Fixed a race where finishing auto-analysis hid the language prompt.
- Tests: 151/152 before the race fix, prompt 5/5 after fix, then full npm test 152/152 on Chrome Headless Shell 159. Synthetic media only.
- Still open: evaluate against real gameplay and music, confirm the desired domain with the owner if switching away from cliplyy-psi. Owner merges PR #6 before other main deployments.

## 2026-12-20 · Codex · feature/studio-guidance-batch-camera (PR #6 → main, owner merges)
- Last code/test commit before this log: d0e5a4b8c9. Codex took over index.html and tests/e2e from Claude per owner request. Main baseline 1e12d3f.
- Done: three-step local guide, sequential Export all with cancellation and storage recovery, suggested camera crop via persistent corner edges and optional native FaceDetector. Manual approval and undo. Added specs/13-workflow.spec.mjs.
- Tests: npm ci, Chrome Headless Shell 159 via CHROME_PATH (system install requires admin, full Chrome cannot open a singleton socket here), npm test baseline 142/142. Post-change npm test 149/149 passed (4.2m). Extra offline 360px smoke with VideoEncoder disabled: two short ranges recorded, both in Exports.
- Partial: camera suggestion is an estimate, not tracking. Real gameplay, native face detector (stubbed in tests), real Whisper, Safari/iPhone, Firefox and sign-in remain unverified.
- Next: Owner to review PR #6 and try a real gameplay clip with camera and HUD. Leave main, provider settings, analytics, publishing and billing alone without owner approval.

## 2026-12-20 · Claude · feature/fast-export (PR → main)
- **Why:** export ran in real time (a 60 s clip took 60 s and the tab had to stay visible) and dropped frames on slow machines.
- **Done:** `fastExport()` decodes frames with WebCodecs via mediabunny (`CanvasSink`), draws them with the same `compose()` + `drawCaption()` as the preview, and encodes H.264 + AAC (Opus where no AAC encoder exists, e.g. Chrome on Linux) into MP4. Steady 30 fps, works with the tab hidden. If the browser has no encoder, or has audio but no audio encoder, it falls back to the old real-time MediaRecorder path, so sound is never dropped silently. `compose()` now takes an optional image source.
- **Measured (2 cores, no GPU):** 10 s clip in ~3.6 s, 300/300 frames, audio burst at the right time.
- **Copy:** "Export runs in real time" texts replaced ("Ready to export").
- **Tests:** `npm test` 142/142, `@perf` 2/2. New: `08-export` › "fast export", `11-errors` fallbacks.
- **Includes PR #4** if it is not merged yet (branched from it).
- **Next:** owner tests with a real recording on PC; then batch export of all suggestions, facecam auto-detection.

## 2026-12-20 · Claude · feature/unify-workspace (PR #4 → main)
- **Merged earlier:** PR #3 (tests, QA fixes, redesign) was merged to `main` by the owner and is live on https://cliply-ai.vercel.app.
- **Workflow:** Claude pushes a branch and opens a PR against `main`; the owner merges (one click). Merging deploys production via Vercel.
- **Why this PR:** the landing page had its own "My workspace" dashboard (`#board`, `render()`) duplicating the studio library with different code and tabs.
- **Done:** dashboard removed; `/#dashboard` redirects to `/studio#projects`. Account (`#railAccount`) and "Import edit (.json)" (`#importEdit`) live in the studio. Landing page rebuilt: hero, features, how it works, FAQ, footer; "STUDIO / TEST BUILD" removed; header button "Open studio". After magic-link sign-in users go to `/studio#projects` (redirect URL unchanged, so no Supabase setting needed).
- **Tests:** `npm test` 139/139 (Chrome 158). New tests in `12-studio-ux` › "one workspace".
- **Next:** backend review (owner OK needed before anything that deploys to Railway), batch export, facecam detection, iPhone check.

## 2026-12-20 · Claude · feature/studio-redesign (draft PR #3, stacked on #2)
- **Ownership:** Claude still owns `index.html` (Codex idle). Merge order: #1 → #2 → #3.
- **Done:** customer-facing studio upgrades from `docs/COMPETITOR_ANALYSIS.md`:
  - analysis starts by itself after a video loads (never moves the cut, never marks a new project unsaved);
  - visual layout cards (`#layoutCards`) replace the layout dropdown (`#scene` stays as hidden source of truth);
  - score badges on suggestions;
  - caption style presets `#capStyle` (boxed, bold outline, word highlight, clean shadow) drawn by one `drawCaption()`; preview `#sub` mirrors size, position and style;
  - captions moved above the bottom 26 % covered by TikTok/Reels/Shorts UI; optional safe-zone guide `#safeZones` (preview only);
  - export quality `#quality` 720p/1080p;
  - privacy line on the welcome screen.
- **Hardening:** QA-05 flush now opens its IndexedDB transaction synchronously and commits a single-store write when the source video is already stored (10/10 reload test; was 5/8 flaky). This lives on this branch, not on #2.
- **Tests run (Chrome 158, 2 cores):** `npm test` 136/136, `@perf` 2/2. New spec: `tests/e2e/specs/12-studio-ux.spec.mjs`.
- **Not verified:** real Safari/iOS, Firefox, real gameplay, real Whisper.
- **Next ideas (not started):** batch "export all suggestions", automatic facecam detection, prompt search for moments, publishing (needs backend/OAuth: Codex area).

## 2026-12-20 · Claude · fix/export-and-data-qa (in progress)
- **Ownership change (owner decision, 21:40):** Codex is not working right now; Claude owns the whole project including `index.html` until this entry says otherwise. Codex: read the latest commits on Claude's branches before touching `index.html`.
- **Plan:** (1) this branch fixes QA-01…QA-11 on top of the test suite, (2) competitor study → `docs/COMPETITOR_ANALYSIS.md`, (3) redesigned customer-facing studio on its own branch.
- **Status:** QA-01…QA-11 fixed in `index.html` on this branch (PR #2, stacked on PR #1). `npm test` equivalents run on Chrome 158: desktop 94/94, responsive 26/26, @slow 6/6, @perf 6/6.
- **Data migration:** IndexedDB `cliply-studio` goes from v1 to v2 (new `sources` store). Existing v1 rows keep working; new saves move the video into `sources`.
- **Risk to check on real devices:** Safari/iOS export path (Web Audio + MP4) has only been simulated in Chrome.
- **Next:** competitor study → `docs/COMPETITOR_ANALYSIS.md`, then redesign on `feature/studio-redesign`.

## 2026-12-20 · Claude · feature/studio-regression-tests (draft PR #1)
- **Task:** Playwright regression tests for the studio (owner's task 1). No changes to `index.html`, production, Supabase or Railway.
- **Done:** suite in `tests/e2e/` covering all 12 requested areas (specs 01–11 + cross-browser). Findings QA-01…QA-11 in `docs/QA_REPORT.md`, each with a `test.fail` test. Added `AGENTS.md` (with switching protocol), `CLAUDE.md`, this file.
- **Tests actually run:** `npm test` on Chrome for Testing 158, Linux, 2 cores, no GPU: 125 tests, 124 passed (including 17 expected failures for known bugs), 1 failed because of a test-point mistake, fixed and re-run twice green. `@perf` run separately: 2 expected failures (QA-03). Long-video specs: 6/6 pass in ~46 s.
- **Not run:** Firefox/WebKit (Playwright browser downloads blocked in the sandbox), real devices, real gameplay, real Whisper, sign-in/cloud save.
- **Next step (owner decides):** fix QA-01/02/03/04 first (export compatibility, MP4, frame drops, storage). Add a GitHub Actions workflow that runs `npm test` on PRs. Run `npm run test:cross-browser` on a machine where Playwright browsers install.
- **Note for Codex:** refactoring `index.html` will likely break selectors or the globals read in `helpers.mjs` (`state()`, `picks()`). Run `cd tests/e2e && npm ci && npm test` before and after. A test that flips from expected-fail to pass means a QA bug got fixed: remove its `test.fail` and update the report.
