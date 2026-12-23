# D-06 — read-only media integrity diagnostics (2026-12-23)

## Verified slice

The authenticated Media Library exposes two explicit, bounded audits: D1 metadata rows whose R2 object is missing, and site-scoped R2 objects without a corresponding D1 registry row. The UI starts scans only on request, pages through at most 100 records per request, displays untrusted names/keys as text, rejects bad/cross-site/cyclic cursors and inconsistent responses, and does not infer a repair or deletion authorization from a diagnostic result. Recovery of a missing active original remains a separate explicit operation that checks exact content and requires confirmation.

## Automated verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='orphan audit|D1-to-R2 missing audit|missing audit' tests/media-api.test.js` — **6/6 PASS**; tenant/editor permissions, malformed/cross-site cursors, paging, read-only result and storage outage.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/admin-media-integrity.test.js` — **11/11 PASS** at 390 px and 1366 px; explicit start/retry, pagination, stale result clearing, fail-closed output, text safety and focus isolation.
- `npm run test:media` — **150/150 PASS**.
- No production media scan, repair, deletion, R2 mutation or D1 write was performed for this verification.

## Existing deployed source

- The tested source is on `v2/foundation` at runtime commit `6df6afc5e4f62601c6d3286da8dd28f32c24d7fe`; the documentation-only evidence pointer is at `198cd817f43b69b9833563ad867005eca667517d`.
- Exact-SHA CI for the deployed runtime: Editor Core **#4587 PASS**, Twitch Integration **#3957 PASS**, F0 **#2860 PASS**, Canonical Plan **#1819 PASS**, Active Point Audit **#1364 PASS**, Production Worker source smoke **#1065 PASS**.
- Worker deployment `089b619d-4163-45c6-b997-e173d7509c3c`, version `d016d51f-d0dd-476d-834d-42c7e5f10b52` at **100%**; production health HTTP 200 and exact changed-public-source smoke PASS.

## Limits

`RES-015` is **PARTIAL**. This evidence establishes the automated, read-only broken-object scan and diagnostics UI slice. It does not claim user-verified production behavior, file-download expiry or entitlement enforcement (`RES-014`/`SUP-006`), automatic cleanup, full media lifecycle acceptance, or overall D-06/Visual Editor acceptance. The canonical cursor remains `77.44 / WEB-011 → 77.44.7.D`, OPEN / NOT CERTIFIED.
