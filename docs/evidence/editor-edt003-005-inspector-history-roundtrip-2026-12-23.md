# EDT-003–005 — Inspector keyboard history round-trip (2026-12-23)

## Change

Added a focused real-Chromium regression test to the existing Inspector lifecycle test file. It changes a real Inspector font-size preset, applies `Ctrl+Z` and `Ctrl+Y` through the Editor shell, verifies that neither history action writes to the server, saves the draft, reloads the Editor, and confirms the public page changes only after explicit Publish.

The test covers one Inspector property flow and does not claim the full history contract or Editor acceptance. After the initial Ctrl+Z/Ctrl+Y pass, the shortcut matrix was extended to alternate Ctrl+Z, Ctrl+Shift+Z, Meta+Z, Meta+Shift+Z, and Meta+Y/Ctrl+Y, asserting each direction changes the property before the next shortcut. It also reloads the saved page, makes a fresh edit (history is local to the loaded session), and exercises mobile-toolbar Undo/Redo before an explicit second Save and Publish.

## Verification

- Targeted test selection via the repository Linux subreaper: **1/1 PASS** (`Inspector keyboard Undo/Redo stays local through Save, reload and separate Publish`), with eight alternating Ctrl/Meta shortcut actions and mobile-toolbar Undo/Redo after a new post-reload edit.
- `node --check tests/browser/editor-inspector-lifecycle.test.js`: **PASS**.
- `npm run typecheck`: **PASS**.
- `python3 tests/plan-contract.test.py`: **22/22 PASS**; `python3 scripts/check-canonical-plan.py`: **PASS**; `python3 scripts/build-feature-traceability.py --check`: **396/396 PASS**; active-point audit: **77.44.7.D OPEN / NOT_CERTIFIED**.
- `git diff --check`: **PASS**.
- `tests/plan-contract.test.py`: **22/22 PASS** after keeping the canonical entry below its 60,000-byte contract (59,938 bytes); canonical plan check and 396-source traceability check: **PASS**.
- The full Inspector lifecycle test did not return in two local attempts in this environment, so its local whole-file result is **UNVERIFIED**. The exact-SHA Editor Core workflow subsequently ran the full Inspector shard to **PASS**.
- Exact-SHA CI for `6daf3b6d97e78926f641fc89e62838e686004683`: Editor Core #4603, F0 #2876, Canonical Plan #1834, Active Point Audit #1376 and Twitch #3973 all **PASS**. Editor Core's first attempt had two unrelated intermittent failures: Countdown browser validation and Miniflare media delete cleanup. Their targeted Chromium retries passed; both Countdown viewports passed locally (2/2), and the complete local `test:media:storage` group passed 8/8. No runtime/test change was made for the retries.
- This follow-up extends only the test and its evidence after that exact-SHA CI pass. Per the repository test-harness-only `[skip ci]` rule, the new shortcut matrix has targeted local evidence but **no hosted CI result of its own**.
- This is a test and evidence change only. No Worker deploy, D1 write, migration, or Publish was performed. The Cloudflare API read showed Worker version `7e9c6544-4d0a-4332-bcd7-ae5a09c5783e` at 100%; its version appeared after the prior verified release. Direct production HTTP route/asset verification was blocked by this environment's outbound connection refusal.

## Acceptance boundary

EDT-003–005 remain **PARTIAL**. Other command sources, composite command coverage, the wider durable lifecycle matrix, physical device checks, and the owner's combined two-Creator acceptance remain open. D-06, `77.44.7.D`, and the full Visual Editor remain **OPEN / NOT CERTIFIED**.
