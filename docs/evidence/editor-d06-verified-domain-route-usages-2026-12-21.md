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

Runtime commit, exact-SHA CI, Worker deployment/version/traffic, production health and changed-asset hashes are added after direct verification. No D1 migration/write, R2 operation or new paid service is part of this slice.

This adds the verified-alias slice only. The complete reference catalogue, full two-tenant Editor acceptance, consolidated manual/physical acceptance and D-06 remain **OPEN / NOT CERTIFIED**.
