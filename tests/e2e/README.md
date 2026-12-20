# Cliply studio regression tests

Playwright tests for the studio in `index.html`. They run fully offline against a local server and never contact production (Supabase, Railway, Vercel).

## Run
```bash
cd tests/e2e
npm ci
# Playwright's bundled Chromium lacks H.264/AAC. Use real Chrome:
npx playwright install chrome          # or set CHROME_PATH=/path/to/chrome
npm test                               # desktop + responsive, skips @perf
npm run test:fast                      # also skips @slow (21-minute video)
npm run test:perf                      # frame-rate checks (hardware dependent, QA-03)
npm run test:cross-browser             # Firefox + WebKit smoke test
npm run report                         # HTML report
```
Requires Node 20+ and FFmpeg with libvpx, libopus and libx264 on PATH. The first run generates synthetic media into `.media/` (about 4 MB, gitignored).

## Layout
- `server.mjs` serves only the files Vercel ships (`index.html`, `demo.webm`) and rewrites `/studio` like `vercel.json`.
- `media.mjs` creates synthetic recordings (see header comment for what each contains).
- `helpers.mjs` holds the fixtures: blocks all external requests, serves mediabunny from `node_modules`, and replaces Whisper with a stub when a test sets `test.use({ whisper: { chunks: [...] } })`.
- `specs/01…11` map to the areas in `docs/QA_REPORT.md`; `specs/12-studio-ux` covers the redesign (auto-analysis, layout cards, caption styles, safe zones, 1080p).
- `specs/13-workflow` covers the first-run guide, batch export into IndexedDB, cancellation before and after a save, storage failures and suggested camera crops. It uses a synthetic corner overlay and a stubbed FaceDetector, so real-world camera accuracy is still unverified. Run just this group with `npx playwright test --project=desktop-chrome 13-workflow`.

## Conventions
- Known bugs are marked `test.fail(true, 'QA-xx …')`. When a fix makes such a test pass, remove the line and update `docs/QA_REPORT.md`.
- Tests read app state through the same globals the page uses (`seek`, `len`, `crop`, `analysis`, `layoutState()`). If a refactor renames or encapsulates them, update `state()` and `picks()` in `helpers.mjs` (or expose a small test hook) rather than every spec.
- Selectors use element ids from `index.html`. Keep ids stable during refactors, or update the specs in the same PR.
- Never commit real recordings or credentials.
