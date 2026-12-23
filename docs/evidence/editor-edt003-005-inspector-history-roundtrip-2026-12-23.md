# EDT-003–005 — Inspector keyboard history round-trip (2026-12-23)

## Change

Added a focused real-Chromium regression test to the existing Inspector lifecycle test file. It changes a real Inspector font-size preset, applies `Ctrl+Z` and `Ctrl+Y` through the Editor shell, verifies that neither history action writes to the server, saves the draft, reloads the Editor, and confirms the public page changes only after explicit Publish.

The test covers one Inspector property flow and does not claim the full history contract or Editor acceptance.

## Verification

- Targeted test selection via the repository Linux subreaper: **1/1 PASS** (`Inspector keyboard Undo/Redo stays local through Save, reload and separate Publish`).
- `node --check tests/browser/editor-inspector-lifecycle.test.js`: **PASS**.
- `npm run typecheck`: **PASS**.
- `git diff --check`: **PASS**.
- The full Inspector lifecycle test was attempted directly and via the repository wrapper, but both runs remained in Chromium beyond four minutes without a result and were interrupted. Therefore the whole-file local result is **UNVERIFIED**; the new named case passed independently.
- Full Editor Core remains at the previously documented **792/792 PASS** for the prior commit. Exact-SHA CI for this test/doc commit is pending.
- This is a test and evidence change only. No Worker deploy, D1 write, migration, or Publish was performed. The Cloudflare API read showed Worker version `7e9c6544-4d0a-4332-bcd7-ae5a09c5783e` at 100%; its version appeared after the prior verified release. Direct production HTTP route/asset verification was blocked by this environment's outbound connection refusal.

## Acceptance boundary

EDT-003–005 remain **PARTIAL**. Other command sources, composite command coverage, the wider durable lifecycle matrix, physical device checks, and the owner's combined two-Creator acceptance remain open. D-06, `77.44.7.D`, and the full Visual Editor remain **OPEN / NOT CERTIFIED**.
