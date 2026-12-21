# Editor layer references in tenant navigation drafts — 2026-12-22

## Delivered slice

The Visual Editor's read-only layer-reference dialog now checks the current tenant page catalog and the same tenant's saved header and footer navigation drafts. It reports an external HTTPS menu link only when its trusted origin, route slug, and fragment match the selected layer's current page route and effective anchor. Navigation references are informational rows because the menu item has no Editor layer to open. Query values are omitted from displayed URLs. Invalid or over-limit trees and any unavailable page/header/footer snapshot fail closed and suppress partial results. The check performs no save or publication.

The Creator workspace maps the existing navigation read to its tenant-scoped route. No schema, migration, provider, secret, R2, or billing configuration changed.

## Local verification

- `npm run typecheck` — PASS.
- `npm run test:web013:migration-gate` — PASS; no migration was applied.
- `python3 tests/plan-contract.test.py` — 22/22 PASS after correcting a stale 52,000-byte ceiling to 53,000 bytes. The immutable reference remains byte/hash checked.
- `python3 scripts/plan_contract.py` — PASS; 396 feature IDs, 13 master files, current cursor `77.44 / WEB-011 → 77.44.7.D`; functional acceptance remains `NOT_CERTIFIED`.
- `python3 scripts/audit-active-plan-point.py`, `python3 scripts/build-feature-traceability.py --check`, and `git diff --check` — PASS.
- Visual Editor Core tests — 114/114 PASS.
- `tests/browser/editor-layer-tree-persistence.test.js` — 22/22 PASS, including same-origin route/anchor matching, query redaction and fail-closed navigation reads.
- `tests/browser/editor-page-interactions.test.js` — 2/2 PASS after its mock began returning the tenant navigation GET response.
- `tests/editor-public-asset-cache-bust.test.js` — 19/19 PASS.
- `npm run deploy:safe -- --dry-run` — PASS with the migration safety gate; 561 assets packaged (3343.10 KiB; 726.58 KiB gzip), configured D1/R2 bindings resolved, no D1 write.

## Production preflight and release

Fresh Cloudflare D1 query-API reads before and after rollout were SELECT-only. Both saw the `0078_media_asset_caption.sql` latest migration marker and 2 sites / 2 memberships. Every query reported 0 rows written; no migration or data mutation ran.

Runtime commit `ade26b7e6d9b26a51cf79648d82b76a14ab841fc` was pushed by normal fast-forward to `v2/foundation`. Cloudflare deployment `7f34b029-18de-466b-9375-42a9e3493aa0` put Worker version `fbe2c3fa-8e63-4b42-837b-bd647f6f2ca0` at 100%. `/api/health` returned HTTP 200. Production Worker source smoke run `50815493434` passed after rollout propagation and verified exact SHA-256 for the changed public sources, including `app.js`, `core/design-audit.js`, `core/page-reference-usages.js`, and `index.html`.

The final exact-SHA Editor Core run `50816948582`, F0 run `50816948355`, and Twitch run `50816948360` passed on commit `0c93e31c4f29b29fc86d5cf9779126015bd6ed62`. Canonical-plan and active-point runs `50815746953` and `50815747200` passed on its parent test-only commit `fcf3b4d3b6388eb446dbbbb5a85324c3e821628e`. The first Editor run exposed a missing navigation mock, corrected in `0c93e31`; the first plan run exposed only the stale size ceiling, corrected in `fcf3b4d`.

Test-only commits `fcf3b4d3b6388eb446dbbbb5a85324c3e821628e` and `0c93e31c4f29b29fc86d5cf9779126015bd6ed62` did not change the runtime or trigger another Worker release.

## Acceptance boundary

This slice inspects saved header/footer **drafts** only. It does not inventory published navigation snapshots. No real signed-in Tina browser acceptance was performed in this release. The user should verify that the deployed dialog displays matching Tina header/footer draft references, redacts their query values, and leaves the public menu unchanged when the temporary test links are removed without publishing.

`77.44.7.D / D-06` and full Visual Editor acceptance remain **OPEN / NOT CERTIFIED**.
