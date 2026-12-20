# Cliply developer handoff

## Start here
Cliply turns gaming recordings into short clips. Prioritize the studio workflow over marketing pages. Keep the product UI in English. Check the latest main branch and open work before assuming this snapshot is current.

## Architecture and state at 345d880
- index.html contains the workspace, editor, browser media processing and most styling. Vercel serves /studio via vercel.json. The build copies index.html and demo.webm into dist. Include any new browser assets in the build.
- Projects, saved cuts, exports and caption edits are local to the browser. A project autosaves after the first manual save. The layout preset uses localStorage. Supabase account metadata does not back up the source video. Verify deployed schema against migrations before editing it.
- backend/main.py is a separate FastAPI service configured for Railway. GET /health and /v1/edits are distinct from browser rendering. No server-side video rendering is assumed.
- Gaming ranking uses audio, scene changes or transcript cues. It cannot verify kills. The demo uses sample labels. Facecam is a manual crop of the same recording. Preview and export share compose().
- The last round tested facecam framing with a synthetic video, undo/redo, preset recall and local project reopen in Chromium. Real gameplay quality, production sign-in and cross-browser behavior still need checking.

## Parallel work
Use a separate checkout or worktree and feature branch per task. Record the task and files in a draft PR or issue. Coordinate overlapping files before editing. While index.html is shared, give one developer studio changes and another backend or isolated tests. Review changes against current main, integrate sequentially and retest. Never put credentials, private recordings or chat history into the repository.

## Smoke test and next options
Serve the repository locally over HTTP, open / and launch the demo. Check the production /studio rewrite separately. Test trim, undo, layout, save, reopen and export with audio. Verify the exported dimensions and a frame against preview. Check desktop and narrow widths.
Suggested separate tasks are browser regression tests for layout and export, and caption styling with matching preview and output. These are ideas, not completed features.

## End of session
Record the branch, last commit, changed files, tests actually run, remaining risks and next step in the PR or handoff. Leave unfinished work on a pushed branch so the next session can fetch it.

## Switching between Codex and Claude
The owner alternates between OpenAI Codex and Claude when one plan hits its limit. Neither agent remembers earlier sessions: the repository is the only shared memory.
- Read this file, then `docs/HANDOFF.md`, then the open draft PRs before changing anything.
- Update `docs/HANDOFF.md` and push at every meaningful checkpoint, not only at the end. A session can stop without warning when its plan runs out; unpushed work is lost to the other agent.
- One agent works at a time. Do not edit a branch another agent has open work on without reading its latest commits first.
- Ownership by default: Codex owns architecture, refactoring and backend; Claude owns `tests/e2e/` and QA (`docs/QA_REPORT.md`). Either may take over the other's area when the owner asks, but must record it in `docs/HANDOFF.md`.
- Never merge to main without the owner's approval. Never touch production, Supabase or Railway settings from an agent session.
