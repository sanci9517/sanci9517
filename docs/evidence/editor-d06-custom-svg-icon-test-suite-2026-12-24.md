# D-06 — own SVG icon reference suite in Editor Core (2026-12-24)

The existing `tests/editor-icon-media-contract.test.js` covered typed media
references, navigation to the selected icon layer, safe replacement,
same-origin image rendering, and the built-in icon fallback. It was not part
of `npm run test:editor`, so the main Editor Core CI job did not execute this
three-test contract suite.

Added the file to the existing Editor Core command. No production code,
workflow steps, dependencies, Worker source, D1 data, R2 data, or publication
behavior changed.

## Verification

- `node --test tests/editor-icon-media-contract.test.js`: **3/3 PASS**.
- `npm run test:editor`: **798/798 PASS** after adding the suite.
- The exact-source Editor Core workflow is configured to run this command.
  This is a test-harness-only follow-up; no new CI run is claimed for this
  commit, and the earlier source CI result is not relabeled as covering it.
- No Worker deployment was needed because runtime source is unchanged.

This improves automated regression coverage for the D-06 SVG icon slice; it
does not certify that slice, D-06, `77.44.7.D`, or the Visual Editor as a whole.

## Editor browser lifecycle follow-up

The existing structured Inspector browser scenario now also selects a real
SVG record from the media picker. It checks the image-family API filter and
SVG MIME result, private Editor preview route, decorative image plus separate
accessible icon name, built-in/custom switching, Undo/Redo, explicit Save,
Editor reload, and separately published public `/media/{id}` output. Save is
asserted to leave the previous published built-in icon intact. The fixture
uses an in-process API and browser, not production credentials or data.

- `node --test --test-concurrency=1 --test-name-pattern='structured Inspector editing survives' tests/browser/editor-structured-content.test.js`: **1/1 PASS** (desktop and mobile path; 88.8 seconds).
- `node --test --test-concurrency=1 tests/browser/editor-structured-content.test.js`: **14/14 PASS** (144.2 seconds).
- `npm run test:editor`: **798/798 PASS**.

The existing `tests/media-api.test.js` custom-icon archival test now seeds two
independent active Creator sites and accounts. Both upload/publish their own
SVG under the same logical page/node IDs; either account is denied private
read/archive access to the other's valid asset ID; each site's published
asset remains protected from archival and public delivery stays site-bound.
The test runs against the existing in-memory D1/R2 route fixture.

- `npm run test:media`: **151/151 PASS** including the two-Creator SVG reference test.
- Canonical contract suite **22/22 PASS**, plan cursor/396-ID traceability **396/396 PASS**; the active cursor stays `77.44 / WEB-011 → 77.44.7.D` and functional acceptance stays NOT CERTIFIED.
- Runtime files and production data were not changed. The production Worker remains version `246329b7-5459-4ea5-91c0-3a8f6fa0d6d0` at 100%; health returned HTTP 200 during this check.
- These are focused browser/API regression proofs. They do not close the broader EDT-017, RES-012, D-06, or Visual Editor acceptance gaps.

## Real Creator Editor tenant route follow-up

The local Worker + Miniflare D1/R2 + Chromium Creator workspace test now
uploads a sanitized SVG for Bravo, checks that Alpha cannot read it through
either tenant media route, selects it in Bravo's actual Editor Inspector, and
checks the authenticated private preview URL. It then verifies draft Save,
Editor reload, separate Publish, site-scoped public delivery, and the final
Bravo media listing. The first end-to-end run exposed a real Editor bug: its
canvas preview used `/creator/bravo?id=...` instead of `/creator/bravo/media?id=...`.
The preview URL now uses the tenant media route; the regression test covers
that fix.

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='registration, isolation, revocation and rollback on local D1 and Chromium' tests/browser/creator-workspace.test.mjs`: **1/1 PASS** (221.1 seconds).
- `npm run test:editor`: **798/798 PASS**.
- `npm run test:media`: **151/151 PASS**.
- This changes public Editor runtime source. The production Worker was not
  modified in this local test run; rollout remains subject to the existing CI
  and release checks. Overall D-06 functional acceptance remains NOT CERTIFIED.
