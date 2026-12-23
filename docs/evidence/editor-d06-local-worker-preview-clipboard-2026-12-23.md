# D-06 — local Worker media, preview and clipboard regressions (2026-12-23)

## Automated coverage

- `npm run test:media:storage` — **4/4 PASS** with the actual Worker and isolated local Miniflare D1/R2. The cases cover sanitized SVG storage, image upload through draft usage navigation and explicit Publish/archive, audio/video Save-reload-Publish and playback, plus bulk replacement and revision restore. Synthetic data only; no production rows, objects or account credentials are used.
- `npm run test:editor:preview-browser` — **2/2 PASS**. A real Worker draft preview binds the toolbar, viewport iframe and serialized Page Model; stale and anonymous preview requests fail closed. Fixed public routes use the shared authored shell without a loading page or duplicate providers.
- `npm run test:editor:clipboard-browser` — **3/3 PASS**. Keyboard copy/paste stays inside the tenant across tabs and account reloads without relying on browser clipboard access; copy/paste is disabled when the loaded document has no tenant scope. Save remains separate from Publish.

## Evidence boundary

These are local browser/Worker fixtures, not a production account session. They strengthen the automated evidence for the tenant-scoped clipboard/privacy, draft preview, explicit publish and public shell slices. They do not certify every block type, complete two-account manual acceptance, or the full Visual Editor.

- Runtime source is `6df6afc5e4f62601c6d3286da8dd28f32c24d7fe` on `v2/foundation`; latest documentation pointer is `e94c206a15bc09425f45b8b922b95992db277538`.
- The runtime SHA's Editor Core #4587, Twitch #3957, F0 #2860, plan #1819, active-point #1364 and production source-smoke #1065 workflows all passed.
- Its Worker deployment `089b619d-4163-45c6-b997-e173d7509c3c` / version `d016d51f-d0dd-476d-834d-42c7e5f10b52` remains at 100%; health and exact changed-public-source checks passed in the release evidence.
- No production D1/R2 mutation, deployment or newly billable service was performed by these tests.

The canonical cursor remains `77.44 / WEB-011 → 77.44.7.D`, OPEN / NOT CERTIFIED. Related EDT-013, EDT-018, EDT-032, EDT-033 and EDT-034 acceptance remains PARTIAL.
