# 77.44.7.D / D-06 — Media upload ownership reconciliation after interrupted writes

## Implemented slice

The existing upload mutation fence rejects authorization changes at D1 write time. It did not safely distinguish a genuinely failed INSERT from a committed INSERT whose acknowledgement was lost: role revocation after that commit, a concurrent archive, or an unavailable recovery lookup could delete the now-owned R2 object. This could invalidate a saved or published page referencing the asset. The recovery path now:

- preserves the object's binary when its exact random key is owned by the committed tenant-scoped row, including a concurrently archived row;
- deletes only the request's proven unused key (confirmed zero-row write or another winning key);
- retains the key when both write outcome and ownership are uncertain; unregistered candidates remain discoverable by the existing **read-only** orphan audit, never authorized for physical deletion;
- rechecks the active editor membership before returning an existing or newly committed asset's private metadata, including a deduplication verification interrupted by role revocation.

Changed files: `src/routes/admin/media.ts`, `tests/media-api.test.js`. No migration/schema, dependency, public asset, or new service is required. No production D1/R2 operation or deployment performed in this bounded local implementation.

## Local verification

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/media-api.test.js`: **73/73 PASS** (4 new regression tests).
- `npm run test:media`: **128/128 PASS**, seven files.
- `npm run typecheck`: **PASS** for this runtime source.
- `git diff --check -- src/routes/admin/media.ts tests/media-api.test.js`: **PASS**.

The tests cover two distinct creators/site memberships with identical image bytes, cross-tenant read denial, authorization revocation before and after the INSERT, ambiguous acknowledgement plus unavailable ownership read or missing row, safe retry/deduplication, archive/restore after interrupted upload, private draft reference versus explicit published snapshot, quota rejection and concurrent duplicate loser cleanup. The draft/published boundary is exercised with SQLite snapshot fixtures and the real public Media route, not a physical production browser.

Source blobs at test completion: `src/routes/admin/media.ts` `286e0bc9a038190df7796e56e5101b70b2698634`; `tests/media-api.test.js` `00539b3f0fc3342afea2826a0126b619e44aaac0`.

**Status:** local bounded implementation PASS; integrated release/CI/production verification pending. Full D-06, D-01–D-07 and Visual Editor remain OPEN / NOT CERTIFIED. Save ≠ Publish. No new spending authorized; no destructive production cleanup conducted.
