# RES-013 authorized font fallback/performance — 2026-12-25

Baseline `b80501669707ffde51d94013865066d4ca0b51a7` is live and all six exact-SHA workflows passed. The previous Creator workspace root-selection test repair is included with its full 1/1 isolated browser PASS.

## Defect and resolution

A local Worker/D1/R2/Chromium fixture reproduced an old foreign-font token whose descriptor returned 404 but whose Editor CSS still contained a default `@font-face` targeting the inaccessible binary. The renderer previously issued speculative rules before authorization, including after descriptor denial. Both Editor and public/preview client now render an actual face only when the exact descriptor ID and canonical metadata arrive from the existing authorized endpoint, otherwise system-ui fallback remains. Per-scope state rejects stale responses after site/account or preview/public scope switches; asynchronous resolution refreshes only the current set of faces. Identical CSS is not rewritten. This is client-side performance/fallback hygiene, not a substitute for the existing server-side ownership, publication and rights fences.

The Creator snapshot renderer now preserves the current versioned template asset URL rather than substituting a stale hard-coded previous version. All relevant entry cache keys updated and exact cache-graph contracts exercised.

## Verified

- Real isolated default Admin/visitor negative regression: initial failure reproduced (denied descriptor nevertheless created active face), fix **1/1 PASS** on exact final source; both private and public 404 descriptor and no binary request; fallback remains visible.
- Real local WOFF2 upload, Inspector Save/reload, anonymous Publish font load and denial/fallback pair **2/2 PASS**.
- Real isolated two-Creator full lifecycle **1/1 PASS** on final source (distinct weight/style, independent Save/preview/publish and unpublish, 3 public viewport widths, cross-tenant negatives).
- Editor Core **798/798 PASS**, Media **154/154 PASS**, TypeScript, migration safety gate, 22 plan tests, 396 source mappings, Wrangler dry-run and git diff check PASS.
- Production D1 SELECT preflight: pages 45/published 40/media 47/font 1/0079 marker 1, rows_written=0, changes=0. No schema or data changes and no added paid services.

This batch avoids speculative font binary requests; no eager preload is claimed. Runtime deployment and exact-SHA hosted CI for this change still must be verified. RES-013 and D-06 / 77.44.7.D remain OPEN / NOT CERTIFIED; manual acceptance on actual production Creator sessions remains distinct from synthetic local tests.

## Production and exact CI readback

Runtime source `10df810316784f00030b824890ba8d2e9f585889`. Cloudflare build `f6063d0c-ee0b-4c83-8241-409e5b8252c3` SUCCESS 2026-12-25 13:53:28Z; deployment `da1291a6-a0f9-4c02-afd7-f99f36481405`, version `df06ea81-9379-4bef-aa31-2eeefb446bd6`, 100% at readback. Health HTTP 200; live app SHA256 `c99d5721afc45b45b7f5889d5693b71c8e605211e25559c3b54c5421c77b9792`, renderer `f8f92a7cb426aacd9c47ae749c825a42daf6cc5db377816249f6ef221a26e955`, exact local match. D1 SELECT postflight 45 pages/40 published/47 media/1 font/0079 marker 1, 0 writes/0 changes. All six exact-SHA workflows SUCCESS: Editor 51795330763, F0 51795330724, source smoke 51795330798, audit 51795330777, plan 51795330780, Twitch 51795330742. Later deployments supersede this historical release; D-06 and RES-013 remain OPEN.
