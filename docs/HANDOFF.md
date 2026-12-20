# Handoff log

Newest entry first. Each entry: date, agent, branch, last commit, done, half-done, tests run, next step.
Keep it short; detail belongs in PR descriptions and `docs/QA_REPORT.md`.

## 2026-12-20 · Claude · feature/studio-regression-tests (in progress)
- **Task:** Playwright regression tests for the studio (owner's task 1). No changes to `index.html`, production, Supabase or Railway.
- **Done:** test harness in `tests/e2e/` (own package.json, local server mirroring vercel.json, synthetic media via FFmpeg, all external traffic blocked; Whisper and mediabunny served locally). Specs 01–11 written. 01–08 and 11 run on Chrome 158: confirmed bugs are marked `test.fail('QA-xx …')`.
- **Half-done:** 09-responsive and 10-long-video not yet run. `docs/QA_REPORT.md` not yet written.
- **Next step:** run 09 and 10, write QA report, open draft PR.
- **Note for Codex:** refactoring `index.html` will likely break selectors. Run `cd tests/e2e && npm ci && npm test` before and after; a test that flips from expected-fail to pass means a QA bug got fixed (remove its `test.fail`).
