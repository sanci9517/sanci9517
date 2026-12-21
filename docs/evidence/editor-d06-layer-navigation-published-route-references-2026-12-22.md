# Editor layer references in draft and published tenant navigation — 2026-12-22

## Delivered slice

The Visual Editor's read-only layer-reference dialog now checks both saved and published snapshots for the current tenant's header and footer navigation. Matching external HTTPS links are reported only for a trusted origin and an exact current page slug and layer anchor. Rows identify the navigation placement and snapshot state; their source IDs are disambiguated across draft and published trees. Query values remain absent from displayed URLs. The dialog does not save, publish, or mutate navigation. A missing published snapshot, malformed tree, unsupported version, or unavailable tenant page/navigation read suppresses the whole result rather than showing an incomplete list.

The Creator workspace continues to use its existing tenant-scoped GET route. No schema, migration, provider, secret, R2, or billing configuration changed.

## Local verification

- Visual Editor Core — 114/114 PASS, including published-state labeling, source identity, invalid-version rejection, HTTPS/origin matching and query redaction.
- `tests/browser/editor-layer-tree-persistence.test.js` — 23/23 PASS, covering draft and published header/footer rows, missing published state fail-closed, two-Creator isolation, and no Save/Publish writes.
- `tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS with the new transitive cache identity.
- `npm run typecheck`, `npm run test:web013:migration-gate`, `node --check public/editor-v2/app.js`, and `git diff --check` — PASS.
- `tests/plan-contract.test.py` — 22/22 PASS. `scripts/plan_contract.py`, `scripts/build-feature-traceability.py --check`, `scripts/audit-active-plan-point.py`, and `scripts/check-canonical-plan.py` — PASS; 396 IDs and the current `77.44 / WEB-011 → 77.44.7.D` cursor remain intact and open.
- Exact runtime commit `289404c635e26a913b80fa4bed5b41d9f4616c2a` has all six required hosted workflows PASS (Editor Core, Twitch, active-point audit, canonical plan, F0, and Production Worker source smoke).
- Production deployment verification after the later shared Editor release: Worker deployment `ebbd56eb-d9ac-49ae-be00-5754f6746d15`, version `65e147e8-330d-4652-bcdb-57465a94042b`, 100% traffic; `/api/health` HTTP 200. Production `app.js` and Editor HTML SHA-256 match the checked-out assets exactly.
- Production D1 preflight was SELECT-only; latest migration remains `0078_media_asset_caption.sql`, `changed_db=false`, `rows_written=0`. `npm run test:web013:migration-gate`, Wrangler dry-run and `npm run deploy:safe` PASS. No migration or R2 operation occurred.

## Acceptance boundary

Tina's signed-in live-browser check PASS: both the header and footer rows appeared in the References dialog with target `/tina#manual-probe-heading`, without the `manual=probe` query. She removed both probe links and restored the original menu drafts without publishing. The probe heading remains only in the page draft. Do not publish temporary menu edits as part of this check. D-06 and full Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.
