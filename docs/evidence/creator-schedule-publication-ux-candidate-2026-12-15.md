# Creator schedule publication UX candidate — 2026-12-15

Status: CANDIDATE / NOT RELEASED / D-06 OPEN. Base main branch: 5ecfcc099cab30202246127a175f53e51f342826. Earlier candidate: 6d93d45f1afc5d15717c7d5fe9dfd566dd7f9764; current UX candidate: e8e98ad4608cf2f48477d5039c7abbe7bfbb0f4b. No production data was changed.

Implemented: public snapshot state vs draft comparison, guarded event-deletion sidecar cleanup, calendar and list state display, wrapping mobile actions, focus restoration after publication, dialog guidance, cache version v3. Private notes and images remain private. Canonical feature count and cursor are unchanged. Existing traceability hash updated only for the already-tracked changed file; original SHA-256 verified against the base.

Local checks: Node 22.16.0 isolated SQLite fixture 5/5 lifecycle and 4/4 publication SQL passed (copied source excerpts, simulated mutation fences, not D1 integration). Chromium with copied candidate render/setPublication functions and card styles, isolated fixture and simulated API: week/list label, 320/390/850/1366 px bounds, publication and withdrawal, keyboard focus restoration, no page exception: PASS. Repository browser regression added to tests/browser/admin-v3-schedule-layout.test.js; full-source browser test NOT RUN here.

Main branch CI for 5ecfcc099cab30202246127a175f53e51f342826: F0, canonical plan and Twitch Integration Check successful; Editor Core still in progress when checked. These results do not validate the candidate.

Blocker: git ls-remote fails with Could not resolve host: github.com; local checkout and dependencies not available, full TypeScript, repository browser suite, read-only production D1 preflight and Wrangler dry-run release gate not completed. No automatic release trigger or branch update was performed. Integrate candidate only after reconciling actual branch HEAD and running repository's required checks, including explicit schedule browser regression. No new spending authorized. No new feature acceptance claim.
