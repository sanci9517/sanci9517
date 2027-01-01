# INS-05, MED-08 and MED-11 evidence pointer audit — 2027-01-01

## Scope and boundary

This evidence began as a read-only audit and was extended by a focused local route regression on 2027-01-02. It adds no runtime behavior, sends no request to a live Creator account, and does not change production D1 or R2. The exact hosted snapshot is commit `0b375f60d2d3ccd6f212ba57ec92fca0a25966c8`, Editor Core workflow run `53167920372`. The run and the named jobs below completed successfully. These fixture and code-contract results are not owner acceptance; D-06 remains **OPEN / NOT CERTIFIED**.

## INS-05 — invalid font, icon, and property identifiers

Existing local evidence:

- `public/editor-v2/tests/font-registry.test.js:12-23` accepts registered families and rejects an unregistered family through `normalizeInspectorValue`; lines 64-79 reject malformed or unsafe custom-font tokens through both Inspector normalization and Rich Text schema normalization.
- `public/editor-v2/tests/capability-contract.test.js:100-108` verifies `normalizeInspectorValue(null, 'unknown')` throws a readable unknown-controller error.
- `public/editor-v2/tests/element-content.test.js:219-228` verifies the canonical icon registry accepts only registered IDs and `normalizeElementContent` rejects `not-registered`.
- `public/editor-v2/tests/core.test.js:2059-2074` mutates a synthetic icon to `<script>`, checks that publication validation returns `INVALID_ICON_TYPE`, and verifies Undo restores a valid registered icon.
- The shared publication validator calls `validateInspectorStyleContract` for every page node before publishing (`src/core/editor-validation.ts:148`). That validator checks authored fields against the property registry and normalized value contract (`public/editor-v2/core/inspector-style-contract.js:8-17,44-72`). Fixed authored icon HTML resolves through `iconById` and renders fixed escaped markup rather than inserting arbitrary SVG (`public/editor-v2/core/authored-content.js:424`; `public/editor-v2/core/icon-options.js:28`).

Exact hosted evidence in run `53167920372`, `editor-core` job `164643108956`:

- `the authored icon field accepts the complete canonical registry and rejects unknown IDs` — PASS.
- `unknown icons fail closed instead of generating arbitrary SVG` — PASS.
- `INS-18 numeric field boundaries and unknown properties reject without changing the last valid document value` — PASS. This is the neighboring Inspector contract test, not a separately named malformed server HTTP request.

Limit: the current proof covers local/shared validation and safe rendering. It does not show a dedicated malformed-font/property HTTP request through the deployed server route. No such request was sent to production. Keep INS-05 **BLOCKED / TECH**.

Focused isolated route follow-up (2027-01-02): `tests/f0-3-route-integration.test.js:657-681`, test `Editor route rejects invalid font, property, and icon identifiers before draft or publication writes`. The production `adminEditorRoute` is exercised against an in-memory SQLite fixture. Three publish requests carrying an unregistered font, unknown Inspector property, and unknown icon each returned HTTP 409 with `INVALID_INSPECTOR_STYLE` / `INVALID_ICON_TYPE`; after each rejection the full page, published snapshot, revision ledger, and audit snapshot were deep-equal to their pre-request state, and the previous public document remained intact. The focused command passed **1/1**. Hosted on exact commit `cbd024f86a8e74d2d0055294fced5e7e7f04af20`: F0 baseline run `53185981217`, job `164700211784`, route test logged `ok 26` at `2027-01-01T19:12:53.0519328Z`; the file run reported **54 tests, 52 pass, 0 fail, 2 skip**. This closes the isolated server-route fixture gap for these three IDs only. No malformed request was sent to production and no owner acceptance was performed; INS-05 stays **BLOCKED / TECH**.

## MED-08 — expired session and revoked membership

Existing test pointer: `tests/media-api.test.js:533-562`, exact case `MED-08 expired session or revoked membership cannot read private media and denial is no-store`.

Hosted evidence: Editor Core run `53167920372`, job `164643108956`, log timestamp `2027-01-01T16:53:51.2502911Z` — PASS. The isolated fixture checks expired-session `401`, revoked-membership `403`, no-store denial, absence of a media response body, and no R2 body read or registration mutation. This preserves **PARTIAL / OWNER-PARTIAL + LOCAL-REGRESSION**: it does not establish full owner rights/access acceptance.

## MED-11 — malformed upload metadata and size

Existing test pointers in `tests/browser/media-worker-storage.test.mjs`:

- Lines 313-347: valid PNG upload baseline and rejected MIME mismatch / oversized submission with unchanged full D1 and R2 snapshots.
- Lines 349-375: malformed metadata PATCH cases (impossible date, invalid consent, unsafe source URL, overlong caption), each rejected with HTTP 400 and unchanged D1/R2 state.

Hosted evidence: Editor Core run `53167920372`, shard 12 job `164643109105`:

- `real Worker rejects invalid upload metadata and size without changing D1 or R2` — PASS (`2027-01-01T16:48:29.1235865Z`).
- `real Worker rejects malformed media metadata without changing D1 or R2` — PASS (`2027-01-01T16:48:33.4466597Z`).

These are isolated Worker/D1/R2 fixture checks. They do not prove the full native-owner matrix or a production R2 inventory. Preserve **BLOCKED** and the owner-side evidence label.

## Reuse decision

These exact hosted logs were inspected instead of dispatching a duplicate workflow or rerunning the named suites. No new test, production write, deployment, or owner-acceptance claim was made in this audit.

## SAVE-04 — exact existing evidence pointer

The integration audit also aligned the traceability SHA for the already-present `tests/media-api.test.js` to its current bytes; that file was not changed in this batch. No additional SAVE-04 test was run. On commit `0b375f60d2d3ccd6f212ba57ec92fca0a25966c8`, Editor Core run `53167920372`, shard 11 job `164643109052`, the raw log at `2027-01-01T16:45:04.179Z` records `real save race, offline and ambiguous writes preserve latest local draft and require explicit recovery` — PASS. At `16:45:05.671Z`, `two browser tabs retain the winning server draft and the conflicting local draft as an independent page` — PASS. Source pointers: `tests/browser/editor-save-recovery.test.js:60-99` (offline/5xx, ambiguous commit, no duplicate retry, local recovery/export) and `:143-163` (concurrent tab conflict and independent local fork). This is existing hosted technical evidence only; SAVE-04 remains **BLOCKED / TECH**, with no owner network manipulation or owner acceptance.
