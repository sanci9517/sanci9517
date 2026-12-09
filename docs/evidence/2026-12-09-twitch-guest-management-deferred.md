# INT-011 / 49.7.A / P1.3 – guest invitations and slot operations: deferred integration

Status: PARTIAL / NOT RELEASED. 2026-12-09. Current branch v2/foundation; reviewed HEAD 67d77bcf4277b3ab1406db71deefaf3f52ca3192. The production branch remains the only authorized development branch. Unrelated Editor commits have been preserved. No runtime source, database schema, stage flag or provider setting has been modified in this work block.

## Prepared implementation (local package, not committed runtime)
The previous invitation slice includes a closed send/delete request, current own session and exact pending timestamp preconditions, duplicate/self/assigned-guest rejection, and an invitation UI based on a validated channel-search result or pending invite. The new slot slice adds a typed closed request and optimistic session/occupant/time preconditions for four existing native operations:
- assign only an empty configured guest slot and only a matching pending invitation (provider determines readiness; no overwrite);
- move/swap only slots 1–5 with both expected occupants or explicit empty destination;
- delete a guest slot with an explicit re-invite choice and exact occupant;
- update audio/video/public live flags with expected current flags and changed fields only, no host/screen-share controls, no implicit live enablement.

Reuse the existing executeTwitchGuestStarAction adapter and existing guest-star-update staged own-write route. Proposed integration preserves exact own broadcaster, actor, scope, grant, origin, confirmation, audit and before/after provider-boundary guards. No new dependency or paid resource. A provider-side conditional mutation is not available, so an off-platform race remains possible. An uncertain mutation must not be retried automatically.

## Evidence and gate
Local combined isolated test run: 57/57 PASS (17 invitation backend, 16 invitation UI helper, 24 new slot backend). Strict standalone TypeScript check of both helper modules PASS, invitation JS syntax PASS. Previous adapted DOM harness invitation checks: 10/10 PASS; not a new real browser test. The complete clone was unavailable (DNS failure for github.com); the full route compilation, Worker/D1 and browser regressions, canonical plan contract, dry-run, production release and real Twitch acceptance were NOT performed. No fake development metrics. The canonical plan's acceptance and active cursor remain unchanged.

Package in the originating conversation: sanci-stream-together-guest-management-dev.zip (source, tests, TEST-RESULTS.txt, SHA256SUMS, reviewed-hash-gated backend and invitation UI integration scripts). It is not a deployed artifact or a GitHub source commit. Preserve it for integration rather than reimplementing the same helper. Do not apply the earlier invitation-only patch in addition to the combined backend installer.

Reviewed exact existing Git blobs (unchanged across concurrent Editor updates):
- src/core/twitch-guest-star.ts: 814175610d90a66376c17f2eff2c22774b0f7292
- src/routes/integrations/twitch-extra.ts: 32f02a082f4d7fe30726d6435b4cf9300bbefaf1
- public/assets/admin-tenant-twitch.js: 821b16850e5d06531d8f8ceb919b11a4ac5d7615
- public/admin-tenant-twitch.html: 8e7dd8c6a9310c7c91d50c5e16321c45d22bfebb
- tests/browser/twitch-tenant-management.test.mjs: 611cda230cf8b56ff30a1c956d503f4362645ebc

Next authorized work: reconcile and apply the package in a full checkout, implement the remaining guest slot controls and route/Worker tests, including independently scoped tenants, revocation, stale snapshots, uncertain provider results, mobile browser. Complete required typecheck, regression, traceability, migration safety, read-only D1 preflight, safe release gates; verify deployment and real-provider eligibility separately. Do not mark the six invitation/slot native actions tenant-accepted before evidence. Official reference: https://dev.twitch.tv/docs/api/reference/guest-star .
