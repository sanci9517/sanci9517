# BR-09 — independently opted-in virtual reward web catalogue

Source only; additive hash-pinned review-only 0094 and independent
TWITCH_MANAGED_BOT_REWARD_WEB_READY absent in production. Existing signed
managed viewer rewards and chat opt-in do not imply public-web permission.
Creator admin panel lists only own current reward catalogue data (no
redemption histories or actor IDs), exact reward revision and grant version.
Separate explicit preview/confirmation of public title/virtual cost,
remaining stock/cooldown and optionally exact description; append-only
publish/revoke history with bounded grants, exact active channel/activation
scope, actor, session, CAS and request uniqueness. Revocation does not
change any reward, points, existing chat behaviour, or fulfilment. Reward
revision edit or changed channel invalidates public visibility; new
revision requires separate consent. Re-publication after revoke explicit.

Public verified-domain paths `/community/rewards` and
`/api/public/reward-shop/v1`, registered canonical hosted creator slug
`/creator/<slug>/reward-shop` and `/creator/<slug>/published-reward-shop`.
Exact host and persisted registration/domain, GET only, current active
managed viewer-reward release and current verified local registration,
explicit latest grant exact reward revision, active time window and safe
bounded aggregate remaining from statuses in the existing 0045 redemption
lifecycle. Finite stock cap follows managed viewer reward limit. Safe
title, optional plain description, cost, remaining, cooldown, availability,
reward ID for existing chat syntax; no individual balance/history, raw
actor or provider data. No cookies, arbitrary URLs or provider calls for
public GET, no caching, no direct website debit/purchase or redemption.
Visible standalone source page reflects current snapshot on GET; no actual
website navigation, content, Editor or settings changes. Dynamic viewer
account redemption, image rights/asset and richer shop controls remain
future work, with actual live acceptance OPEN.

Focused 24 unit/migration and isolated actual bundled Worker/D1 test PASS:
two creators colliding reward IDs, explicit independent description
permission, revision CAS, revoke/re-publish, stale revision, safe aggregate
stock after existing signed isolated redemption, domain/hosted slug, no
provider effect from web catalogue. Twelve focused Chromium (mobile admin panel, primary and secondary Creator workspaces) PASS. Full-source tests still pending.

Previous #53 source commit 6ef0bf5920821a311d33a4556b2268d2525f2290 tree
ff44dc1febb7b870a8963056193011ed0697900c, build
88692e53-3013-4318-8266-75fa1ef98fea success, deployment
57b5589f-fe57-4bc9-8475-5593f558de92 v7b539303-037b-40a1-95fd-506383eb6397
100%. Health and three changed public JS hashes
97dd3dc6d5ec6062705118581a037f7f3265e2e0d3d120d31cf9ebd08ce78d45,
105bf141054d8ecc8019aac77811a166da3c9ced8e43f14f4585e485bd675685,
be16a6ad8fe4943ac56fe93ea92078f3779279fdc228f648e2d731954b83a85d
matched; 66 actual bindings without readiness, D1 metadata unchanged
6682 reads / 0 writes, no real account settings.

Exact source validation at local 3fed66edd09d28f2cbbf0bb639f8d736a44486d5:
871 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 196 + 5 Chromium,
53 serial actual Worker/D1 across six groups, TypeScript, 22 canonical plan
tests and 396 traceability mappings PASS. Local locked Wrangler dry-run
PASS; candidate readiness flags absent. Real two-Creator fixture includes
domain revocation and hosted registration withdrawal tests. Production
pre-release D1 metadata SELECT 7270 reads / 0 writes: ledger83, 0089–0094
and candidate objects absent, draft21 / active draft6 / activation10,
automatic followers null / queue0 unchanged. No real settings changed.
