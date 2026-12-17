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

This slice adds partial automated evidence for `EDT-038`; it does not certify the full keyboard, copy/paste, or D-06 workflow, nor does it claim manual account-switch testing, hosted CI, or a Worker rollout. Changes cover Editor client/runtime guards and tests; no D1 data or publish state was modified. Exact-SHA CI, deployment dry-run, production smoke, and production D1 read-only preflight remain required before release.
