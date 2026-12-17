# EDT-038 clipboard tenant boundary — 2026-12-17

## Scope

Node copy and paste now require an explicit, non-empty source and target `siteId` with an exact match, including same-page paste. A matching page ID or two missing tenant scopes do not establish ownership. The Editor disables copy/paste actions when the loaded document lacks server-provided tenant scope, while local same-page duplicate remains available. Clipboard snapshots remain immutable and site-owned pages keep their existing copy/paste workflow.

## Verification

- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/clipboard-selection.test.js public/editor-v2/tests/core.test.js` — **104/104 PASS**.
- `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/edt-media-accessibility-safety.test.js` — **5/5 PASS**, including duplicate/paste anchor and local-link remapping.
- `CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/editor-node-clipboard.test.js` — **2/2 PASS**; tenant-owned clipboard flow still duplicates into draft with Save separate from Publish, and unscoped documents disable copy/paste while retaining duplicate with zero writes.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run test:editor` — **730/730 PASS**.
- `npm run typecheck` — **PASS**.
- `node scripts/web013-migration-safety-gate.mjs` — **PASS**; deploy path remains migration-free.
- `npx wrangler deploy --dry-run` — **PASS**; 553 public assets read and 3,321.82 KiB total upload size; dry-run ended without deployment.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 source mappings.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, cursor `77.44 / WEB-011 → 77.44.7.D`; functional acceptance remains NOT CERTIFIED.
- `python3 tests/plan-contract.test.py` — **22/22 PASS**.
- `git diff --check` — **PASS**.

## Production and release status

- GitHub Actions for exact source SHA `316b4f11fc96c75319bbe6bb43c3404598644505` all **PASS**: Editor Core Test (including 11 coverage-checked layout shards), Twitch Integration Check, F0 baseline checks, canonical plan, active-point audit, and Production Worker source smoke. Twitch CI link: https://github.com/sanci9517/sanci9517/actions/runs/50114174350. Editor Core CI link: https://github.com/sanci9517/sanci9517/actions/runs/50114174285.
- The Worker is at version `a941a363-3c4e-4f91-9700-7b4da01ce834` with 100% traffic. `/api/health` returned HTTP 200. The production `/editor-v2/` HTML points at the new cache key, and the served app contains the tenant fence. The source-smoke workflow verified exact bytes for the changed public assets against SHA `316b4f1`.
- Production D1 preflight was one read-only `SELECT`: 46 pages, 31 published, 42 media items, 791 editor revisions; `rows_written=0`, `changed_db=false`.

This slice adds partial automated evidence for `EDT-038`; it does not certify the full keyboard, copy/paste, or D-06 workflow, nor does it claim manual second-account testing. Changes cover Editor client/runtime guards and tests; no D1 data or publish state was modified. Hosted CI and source verification completed successfully for the deployed source SHA. Full `EDT-038`, D-06, and Editor acceptance remain PARTIAL / NOT CERTIFIED; production account-switch behavior still needs a hands-on check.

## User-reported second-account check

Tina's existing unpublished Napló draft was used because creating a new draft was rejected. In Tina's own Visual Editor, duplicate a layer, save, and reload preserved the copied heading and text. Removing that duplicate, saving, and reloading restored the original 22-layer view. Nothing was published. This verifies same-account layer duplication and draft persistence in the second Creator account.

The browser clipboard prevented verification of Ctrl+C/Ctrl+V. The report does not verify clipboard isolation between accounts. The user performed this check; it has not been independently reproduced here, so `EDT-038` remains PARTIAL.
