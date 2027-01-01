# D-06 MED-11 rejected-upload D1/R2 invariants — isolated candidate — 2027-01-01

## Scope

This local candidate tests the existing Admin Media upload route with synthetic bytes and an in-memory SQLite D1 fixture plus a Map-backed R2 fixture. It makes no production upload, D1 write, R2 operation, runtime change, or release. The main worktree and the other pre-existing candidate edits were preserved. No 396-ID status was changed.

The test-only change was first integrated at `635222d7dff5d0507fccc501b8c0c75a0e014206`; its Plan and Editor failures are retained below. The test-file fingerprint was refreshed in descendant `c5879da926761ffaccbbefa2492cd8632d82ee45`. GitHub readback for that exact branch SHA shows all five push workflows successful: `53099178877` (Canonical Creator Platform Plan), `53099178884` (Canonical Plan Active Point Audit), `53099178914` (F0 baseline checks), `53099178889` (Editor Core Test, 19/19 jobs), and `53099178916` (Twitch Integration Check). The Editor Core run's actual-Worker media storage shard also passed. The application/test files used here were verified against exact branch source blobs `tests/media-api.test.js` `04f97a9567482bf433d73fe8b38f0aa9c5ede750` and `src/routes/admin/media.ts` `bbe31cfc3073f86fa4fd4a13dd5fb26a09d93222`; the first isolated test run was not a whole-tree exact-source claim.

## Existing gap and change

The existing `rejects invalid media names, script payloads, wrong declared types and excessive data` case already exercised:

- missing upload name → HTTP 400;
- active SVG payload → HTTP 415;
- declared MIME/binary mismatch → HTTP 415;
- payload over 4 MiB → HTTP 413.

Before this change it checked only that the fixture's R2 map was empty at the end. It did not assert D1 stayed unchanged, or that each individual rejected request left both stores unchanged. The test now snapshots every D1 `media` column (`SELECT *`) and sorted R2 keys before the first request and deep-compares both after each rejection. The whole row comparison includes rights/caption metadata fields as well as storage identity. No application source was changed.

The exact-source browser file `tests/browser/media-worker-storage.test.mjs` (`0bc6092bc3a08ef11590a9f9361d12b604773a35`) separately already verifies against the actual Worker and local D1/R2 that active SVG and a rejected dotLottie manifest create neither a D1 row nor an R2 object. Its existing dirty candidate version contains unrelated concurrent work and was left untouched. There is no reusable actual-Worker fixture exported for this new MIME/size/name matrix, so no duplicate browser harness or additional Worker test was added. This change covers the missing D1 no-write assertion for those rejection types in the direct API fixture.

## Verification

- Targeted rejection case: `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='rejects invalid media names, script payloads, wrong declared types and excessive data' --test-reporter=tap tests/media-api.test.js` — exit 0; TAP reports **1/1 test-file wrapper PASS**, 0 failures, 0 skipped. The name filter selects the named rejection case; Node's TAP reporter in this invocation counts the file wrapper, not individual declarations. Final `SELECT *` snapshot version: 0.96 s.
- Full relevant API file: `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-reporter=tap tests/media-api.test.js` — exit 0; **1/1 test-file wrapper PASS**, 0 failures, 0 skipped. This is the whole module run, not a claim of one individual test case. Final `SELECT *` snapshot version: 2.66 s.
- `git diff --check -- tests/media-api.test.js` — PASS.
- Actual-Worker browser fixture: direct `node --test` could not resolve extensionless TypeScript imports (missing repository loader). Retried with `--experimental-loader ./tests/ts-extension-loader.mjs`; it produced no test output or CPU activity for about three minutes and was interrupted (exit 130). This local run is **inconclusive**, not a pass. Existing exact-source Worker coverage remains as mapped above.

These local isolated fixture results remain distinct from hosted CI. The first integration commit `635222d7dff5d0507fccc501b8c0c75a0e014206` used the exact branch parent and its F0 run `53096884765` passed. Canonical Plan run `53096884875` correctly exposed that this test file is also pinned in `feature-traceability.json`; the old fingerprint made plan-contract mutation tests fail before their intended assertions. Editor Core run `53096884859` also failed on an unrelated existing layer-tree preference test (`tests/browser/editor-layer-tree-persistence.test.js`, unexpected filtering `PUT`); both initial failures remain in history. The follow-up `c5879da` refreshes the generated source fingerprint for the final test-file SHA. All five exact `c5879da` push workflows now pass, including the Editor Core actual-Worker + isolated D1/R2 media storage job. The local actual-Worker run above remains inconclusive, not a pass. Read-only Cloudflare deployment API inspection showed production version `be6910ca-8ef8-4c23-a5e5-8a4f3c03d943` at 100%; deployment metadata does not establish a source SHA. A later independent health check returned HTTP 200; production D1 was queried with SELECT only, with no writes. Cost: 0 Ft.

**Disposition:** the targeted reject-before-storage invariant now has explicit D1 + R2 assertions in the isolated candidate. MED-11 remains OPEN/BLOCKED for the full owner row and any remaining malformed metadata cases; D-06 remains OPEN / NOT CERTIFIED.
