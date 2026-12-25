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
