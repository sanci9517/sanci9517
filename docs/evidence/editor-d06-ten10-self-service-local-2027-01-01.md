# TEN-10 local self-service Worker regression

**Result:** focused local regression PASS (1/1 test, 10.84 s subtest; 13.61 s process). This is a local test candidate only. `77.44 / WEB-011 → 77.44.7.D`, D-06 and the full Visual Editor remain OPEN / NOT CERTIFIED.

## Exact source and scope

- Parent/source checkout: `282252b7104a0522e3c06efe039aa25a9165d8bf` (`v2/foundation` HEAD at preparation time); worktree is detached and no shared branch was changed.
- Test: `tests/browser/media-worker-storage.test.mjs`, test `real Worker TEN-10: self-service signup, two signed tenant sessions and reciprocal forged writes stay isolated`.
- Test-only binary diff SHA-256 before this evidence file was added: `81352f6ee54c201e13ea2a28189a941538e5be405f766b5e1cc0f33000f2b8d0`.
- No runtime, schema, production data, acceptance status, canonical plan, traceability map, visual design, MED-11 file, or deployment was changed.

The fixture uses the actual Worker registration and Creator document routes with isolated Miniflare D1/R2 and a successful local Turnstile verification mock. It issues and reuses both real `__Host-creator` signed session cookies. The Worker receives HTTPS-origin `Request` objects for `https://127.0.0.1`; there are no production requests or writes.

## Assertions covered

- **6 positive operations:** two self-service registrations, two owner-session reads of their own starter documents, and two owner-session draft saves.
- Each signup creates a separate active `creator_*` site, active admin membership, active user, `creator.register` audit row, and starter page.
- Each Save uses the returned owner, version and lifecycle token, creates exactly one new revision, stores its private marker in the draft, and leaves `published_content_json` and `published_revision_id` null with `is_published = 0`.
- **8 negative operations:** for both tenants, a foreign-page read, forged foreign-page write, unknown-page read and forged unknown-page write. All return 404 and do not expose the private marker.
- After each negative operation, full relevant D1 snapshots (sites, memberships, users, sessions, all pages, revisions and audits) and the complete R2 key/size/etag inventory match the post-Save baseline.
- D1 `foreign_key_check` is empty, `quick_check` is `ok`, and the fixture reports no browser errors.

## Reproduction and gates

```sh
CHROMIUM_PATH=/usr/lib/chromium/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=1 --test-name-pattern='TEN-10: self-service signup' --test-reporter=tap tests/browser/media-worker-storage.test.mjs
node --check tests/browser/media-worker-storage.test.mjs
git diff --check
python3 tests/plan-contract.test.py
python3 scripts/plan_contract.py
python3 scripts/audit-active-plan-point.py
python3 scripts/build-feature-traceability.py --check
```

Results: targeted test **PASS 1/1**; syntax and diff check **PASS**; plan contract **22/22 PASS**; plan gate **PASS** with 13 master files and active cursor `77.44.7.D`; active-point audit **PASS**, acceptance `NOT_CERTIFIED`; source traceability **PASS 396/396**. The traceability builder reported 180 `PARTIAL_SOURCE` and 216 `UNVERIFIED`; these are source inventory statuses, not acceptance results.

The first local attempts exposed two test fixture assumptions, not Worker failures: `.invalid` is rejected by the production email validator, and the success envelope is `{ok:true,data:{slug}}`. The fixture now uses `.test` and asserts the actual envelope; the final focused run above passed.

## Not established

This test does not certify the complete Visual Editor, Canvas/Public parity, browser Save/reload/Publish lifecycle, hosted CI for this uncommitted candidate, shared-branch integration, or production release. The independent exact-parent Editor Core workflow result is tracked separately and is not CI for this test change. No commit was pushed and no Worker deployment occurred.
