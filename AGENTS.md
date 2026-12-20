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
