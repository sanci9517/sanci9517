# D-06 — Canvas ↔ public preview parity (code/test slice, 2026-12-09)

## Scope and implementation

The Editor can open its existing bound, saved-draft preview in a separate tab and compare the current canvas with the public renderer at the current device width. The preview keeps the Worker's `pageId`/draft-binding preview contract and its standard desktop/tablet/mobile comparison view. A cryptographically random 256-bit, page-scoped BroadcastChannel name carries a one-time, 30-second bounded geometry summary. The Editor receives no DOM reference and embeds no authenticated same-origin public page into its own dialog.

The summary compares stable node IDs, root-relative CSS-pixel rectangles, `display`, and `position`; it is capped at 500 nodes. The public canvas is reported as the root node, including when root-authored styling also gives it a `data-node-id`. The result list is text-only, capped at 40 visible rows, and selecting a current-page canvas mismatch focuses its Editor layer. Invalid/ambiguous input fails closed. Measuring or selecting a result does not save, publish, mutate the Page Model, or write account preferences. Unsaved canvas changes are explicitly called out because the public side renders the server-saved draft.

This is a read-only diagnostic slice. It does not certify full DOM/style parity, browser-specific rendering, custom-code/third-party embeds, every responsive state, or the full D-06 acceptance matrix.

## Verified checks

- `npm run test:editor` — **PASS**, 69/69 Editor unit/contract files, including structure diagnostics and public-asset cache-bust contracts.
- `node --test tests/browser/editor-public-parity.test.js tests/browser/editor-public-parity-compare.test.js` — **PASS**, 2/2 Chromium browser tests. The public renderer does not even create a BroadcastChannel for a malformed/unbound inspection key. The browser runner required Chromium outside the default sandbox.
- `npm run typecheck` — **PASS**.
- `node --check public/editor-v2/app.js && node --check public/assets/page-renderer.js` — **PASS**.
- `python3 scripts/check-canonical-plan.py` — **PASS**; one 13-part canonical master and cursor `77.44 / WEB-011 → 77.44.7.D`; functional acceptance remains **NOT CERTIFIED**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 source mappings; source inventory does not certify acceptance.
- `python3 scripts/audit-active-plan-point.py` — **PASS**, cursor unchanged and acceptance **NOT CERTIFIED**.
- `python3 tests/plan-contract.test.py` — **PASS**, 17/17.
- `git diff --check` — **PASS**.

## Release status and limits

The runtime commit was pushed with its separate `[skip ci]` documentation commit. Because the documentation commit became the push head, GitHub correctly skipped the push workflows and Cloudflare did not auto-deploy; this was verified, not assumed. A tests/docs-only follow-up (`49b95f66645e580de5ff5ca0516ab3dea4bcd724`) then triggered five exact-head workflows without a Cloudflare build. Its F0 run (`48354794633`) found one stale hard-coded renderer cache token in `tests/sanci-fixed-shell.test.js`, not a runtime assertion failure. The fixture now expects the new D-06 cache token, and its focused route regression passes 1/1; a follow-up exact-head CI run is required before deployment.

Local release preflight is complete: pinned Wrangler 4.130.0 `npm run deploy:safe -- --dry-run` exited successfully, read 527 public asset files (2,977.10 KiB; 641.05 KiB gzip), and did not deploy. The production D1 query was SELECT-only (`sqlite_master` table-name inventory): 640 rows read, 0 rows written, `changes=0`, `changed_db=false`; no migration was needed or run. The latest observed Worker deployment before this candidate was `fb8bdbaf-e2bf-4999-b1dc-e6f88c1396bf`, with version `e2dd0b68-5b4e-4ee5-a96a-e28ae16ad9ed` at 100%; it does not contain this candidate. Production deployment, health and public-asset hash verification remain **PENDING**. No D1 migration/write, R2 operation, paid dependency, Save, or Publish action was performed. The existing measured-gap overlay and stacking-context X-ray are separately documented slices. D-06, the full D block, and the complete Visual Editor stay **OPEN / NOT CERTIFIED** until remaining acceptance work and the final Editor audit are complete.
