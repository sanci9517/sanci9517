# BR-08 — explicit managed point-drop OBS consent and aggregate

Source only; additive review-only 0091 and independent
TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY are absent in production.
The creator has a separate exact-confirmation action for a current immutable
session. No overlay display is automatic merely because a draft or session
exists. Same-site admin/host/session context, exact revision and activation
epoch checked before grant; durable per-session grant, one-way revoke and
request uniqueness. Revocation can take place without live runtime readiness.
No grant resurrected for a stopped/expired session or different activation.

The existing authenticated, rate-bounded OBS browser source samples at most
six times per token per minute. Only the exact active current session and
explicit current grant may produce a projection: validated claim command,
points per viewer, claimed/max capacity, eligible audience and remaining
milliseconds. No title, IDs, personal data, raw payload or provider effect.
The existing authorization is rechecked after asynchronous sampling; token
revocation, expiration, tenant mismatch, unavailable session/activation,
grant revocation, expired window and invalid state fail closed. Browser
renders using textContent and local monotonic countdown, clears on expiry,
invalid/revoked snapshot, failed poll, rate limit or 20-second stale timeout.
No new public unauthenticated feed; no automatic chat send or new OBS token.
Existing editor/cursor unchanged. Separate public opt-in and managed chat
status/moderator action and live schema/flag/account acceptance remain open.

Focused source validation: 22 unit/migration and scoped actual isolated
bundled Worker test passed, including colliding tenant session IDs, distinct
OBS tokens, default hidden, exact consent, grant revocation, no cross-site
read/write, scheduled/stop and current aggregate. Nine focused Chromium tests (OBS browser source and mobile session consent controls) passed. Full exact release checks still pending.

Previous #49 managed drop source: commit 871d06d4cbef134119a1064e0f4a571d8071f61b
tree ec48f95d063c2d16b2a9e65d0586f0f0cd0a5998, Cloudflare build
ee5ee8d9-a6d1-41af-a41e-0d391b59fd87 success, deployment
9763febc-26ae-4698-b7cf-c9609deca5d8 version d561c3a0-7d83-4ae9-bf6f-e640723502a7
100%. Health and public JS SHA-256
5a593804f54aed36778fd88ff8deaf3e5c31fb68df9581263eaad056953c78a0
verified; actual 66 bindings, blocked readiness absent; D1 before/after
unchanged 4918 reads / 0 writes, 0090 and candidate objects absent, no
real settings or accounts changed.

Exact source validation at local 972c173efda8dfe4ddbd33118e7f210d2a3b49a5:
863 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 192 + 5 Chromium,
50 serial actual Worker/D1 across six groups, TypeScript, 22 canonical plan
tests and 396 traceability mappings PASS. Local locked Wrangler dry-run
PASS; all point-drop readiness flags absent. Prior #48 and #49 both have all
six exact hosted CI workflows successful (including targeted retry of #48
unrelated Editor shard). Production pre-release D1 metadata SELECT 5506
reads / 0 writes: ledger 83, 0089/0090/0091 and candidate objects absent;
draft21 / active draft6 / activation10, follower auto null / queue0 unchanged.
