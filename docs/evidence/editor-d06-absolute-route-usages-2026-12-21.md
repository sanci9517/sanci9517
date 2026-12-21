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

## Kiadás és adat

- Runtime commit `490c77d717d0d2990dda753126981e63e7386413` was fast-forwarded to `v2/foundation`; the post-push source commit was verified by CI.
- Exact-SHA GitHub Actions all **PASS**: [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/50704855583) (13/13 jobs, 12/12 layout shards), [F0 baseline](https://github.com/sanci9517/sanci9517/actions/runs/50704855554), [Canonical Plan](https://github.com/sanci9517/sanci9517/actions/runs/50704855639), [Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/50704856093), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50704855501) and [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50704855441). The Twitch staged-deploy job was skipped.
- Cloudflare deployment `8f8c9936-85da-44b5-a9fc-99c3dc0d6cc7` runs Worker version `50d0082d-6b52-4076-9769-0743fbe5d19d` at **100%**. Production source smoke verified `/api/health` HTTP **200** and exact live hashes: `app.js` `bd4e0261713041f74dd6cbaa6f8b4736388cd9d5fed0051fe48e0af15d80a6be`, `core/page-reference-usages.js` `e7112136ff8adaa501de20cfb7f7053b6996747f377d9f897df51e4e186de908`, and `index.html` `07ab661b87f7cb235b337a48dd9350d4b3166a645455ce502f7a4ac8e2d42b46`.
- Preflight and post-deployment production D1 SELECTs both returned 80 migrations, latest `0078_media_asset_caption.sql`, `rows_written=0`, `changes=0`, `changed_db=false`. No D1 migration/write or R2 operation occurred.
- No new paid service or spending was used. Any later evidence-only update does not change runtime source and does not need a Worker deployment.

D-06, `77.44.7.D`, and complete two-tenant/manual Editor acceptance remain **OPEN / NOT CERTIFIED**.
