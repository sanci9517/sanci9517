# D-06 / EDT-011 — same-origin absolute route references

Scope: `77.44 / WEB-011 → 77.44.7.D`, Creator Master §38.4. This slice extends the read-only cross-page anchor inventory to absolute HTTP(S) links on the Editor's exact current origin.

## Change and tests

- `collectPageReferenceUsages` accepts an optional trusted origin. A matching absolute URL is reduced to its path/query/fragment for the existing bounded `/p/<slug>#anchor` parser, while the original href stays only in the read-only model result for exact stale-reference checks. The visible Inspector URL omits query values. The Editor passes `location.origin` during inventory and the stale-reference rechecks before and after navigation.
- Foreign host, different port, credential-bearing absolute URL, and an absolute URL with no supplied origin are not treated as this site's internal route. Relative canonical links retain their existing behavior. No DNS lookup or external request is made.
- Unit coverage verifies both relative and matching absolute links appear, and rejects foreign host, different port and credentials: `node --experimental-vm-modules --test --test-concurrency=1 public/editor-v2/tests/core.test.js` — **111/111 PASS**.
- Real Chromium test uses the running Editor origin for the absolute URL, opens the cross-page source, verifies query redaction and confirms no Page Model Save/Publish: targeted `tests/browser/editor-layer-tree-persistence.test.js` — **1/1 PASS**; whole file — **17/17 PASS**.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**; `npm run test:editor` — **759/759 PASS**; `npm run typecheck` — **PASS**.
- `python3 scripts/build-feature-traceability.py --check` — **PASS**, 396 mappings; `python3 scripts/audit-active-plan-point.py`, `python3 scripts/plan_contract.py`, and `git diff --check` — **PASS**. Functional acceptance remains `NOT_CERTIFIED`.
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run` — **PASS**, 560 public assets. Fresh production D1 `SELECT COUNT(*), MAX(name) FROM d1_migrations` preflight: 80 entries, latest `0078_media_asset_caption.sql`, `rows_written=0`, `changes=0`, `changed_db=false`.

## Scope and release state

This inventory recognizes only the exact current Editor origin supplied by the caller. Separate verified custom-domain aliases, cross-origin domains, published-page route inventory, and the complete reference catalog remain outside this slice. No production D1/R2 write, migration or new paid service was used.

Exact-SHA CI, Worker rollout, health and live asset hashes are added after their results are observed. D-06, `77.44.7.D`, and complete two-tenant/manual Editor acceptance remain **OPEN / NOT CERTIFIED**.
