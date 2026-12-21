# D-06 / EDT-011 — verified site-domain page references

Scope: `77.44 / WEB-011 → 77.44.7.D`, following the same-origin absolute-route inventory. A same-site verified HTTPS hostname can now be recognized as an internal `/p/<slug>#<anchor>` target by the read-only Layers reference inventory.

## Implementation and safety

- The existing tenant-fenced `GET /api/admin/pages` response includes only verified, verified-at, syntactically valid HTTPS origins belonging to its resolved `siteId`. Pending domains and domains owned by another site are excluded. If the domain query is unavailable, the response marks the alias inventory incomplete and the UI warns that absolute links on other hosts may be omitted.
- The Editor adds the server-provided origins to the current Editor origin for inventory and stale-result rechecks. The bounded route parser accepts only exact trusted origins and HTTP(S); credentials, other hosts and ports remain excluded. Query values remain hidden in the Inspector. No external network request is made.
- The local SQLite route regression includes verified, pending and foreign-site domains; only the first site's verified HTTPS origins are returned. Chromium opens a cross-page anchor reference on a verified alias and confirms that no Save or Publish request occurs. The reference inventory is read-only.

## Local verification

- `npm run test:editor` — **759/759 PASS**.
- `npm run test:editor:publish-guard` — **48/48 PASS**; includes the authenticated site-domain response, foreign-site exclusion and unchanged Save/Publish data.
- `python3 scripts/run-with-linux-subreaper.py --test-files node --test --test-concurrency=1 tests/browser/editor-layer-tree-persistence.test.js` — **17/17 PASS**; includes verified custom-domain navigation and query redaction.
- `node --test tests/editor-public-asset-cache-bust.test.js` — **19/19 PASS**.
- `npm run typecheck`, `npm run test:web013:migration-gate`, traceability rebuild/check (396 mappings), plan contract, active-point audit and `git diff --check` — **PASS**.
- `WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run` — **PASS**, 560 assets. Fresh production D1 SELECT-only preflight: 80 migration rows, latest `0078_media_asset_caption.sql`, one verified site-domain, zero writes.

## Release and remaining scope

Runtime commit: [`ab2c94277c72683c134952f790901053d2cbba0f`](https://github.com/sanci9517/sanci9517/commit/ab2c94277c72683c134952f790901053d2cbba0f), pushed normally to `v2/foundation` from `565704335e7145e75c9b03c16eb658e7f9197b49`.

- Exact-SHA GitHub Actions all **PASS**: [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/50709340499) (13/13 jobs; 12/12 layout shards), [F0 baseline](https://github.com/sanci9517/sanci9517/actions/runs/50709340530), [Canonical Plan](https://github.com/sanci9517/sanci9517/actions/runs/50709340441), [Active Point Audit](https://github.com/sanci9517/sanci9517/actions/runs/50709340480), [Twitch Integration](https://github.com/sanci9517/sanci9517/actions/runs/50709340465) and [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/50709340558). The unrelated Twitch staging deploy was skipped.
- Cloudflare latest deployment is `1307bdc3-b24d-4af9-a0ad-92ba0609264b`, Worker version `c42e250f-aced-4395-bac8-39df95c4398d`, serving **100%** since `2026-12-21T01:44:10Z`. Production source smoke checked the exact changed assets and passed with `/api/health` HTTP 200 after rollout. Locally observed SHA-256: `public/editor-v2/app.js` `89e1b2bcd78986d73168a1195c023526f18a267425b5f9f2099248212b0a8bdf`; `public/editor-v2/core/page-reference-usages.js` `754503130d6ae76470a0090fe5ccf33311650b93ec2b15eac62dde4a43522fb1`; `public/editor-v2/index.html` `690b8b4af5cf3de8cc1ce312c3d2e245c75ad0aa8fd7179d0db1b88455ed8d3a`. The smoke workflow matched these source bytes at their routed production URLs.
- Fresh production D1 SELECT-only preflight before the runtime push: 80 migration rows, latest `0078_media_asset_caption.sql`, one verified site-domain, `rowsWritten=0`. No production D1 migration/write, R2 operation or new paid service was used for this slice.

This adds the verified-alias slice only. The complete reference catalogue, full two-tenant Editor acceptance, consolidated manual/physical acceptance and D-06 remain **OPEN / NOT CERTIFIED**.
