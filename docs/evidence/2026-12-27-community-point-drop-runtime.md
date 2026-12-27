# BR-08 — managed virtual point-drop sessions and claims

Source-stage implementation, not live activation. Pending 0090 is additive,
hash-pinned and review-only. Both the draft and independent managed runtime
readiness gates must be accepted before launch or claim. The production flag
and schema are absent, and no existing user's settings have changed.

- Explicit creator launch previews the exact current draft/revision, active
  managed config version/revision/prefix and verified same-site channel
  connection and activation epoch. Command conflicts fail closed. Immutable
  session snapshot; manual or minute-aligned scheduled windows, bounded
  session and launch budgets, one current window per site.
- Admin status shows awarded count and value; explicit stop is scoped and CAS
  guarded, even when runtime readiness is off. No autonomous launches.
- An authentic signed managed chat delivery, exact command and current
  activation may claim. Subscriber policy, owner/bot/automation/shared-chat
  exclusions, time, daily/balance and site budgets, and deduplication are
  enforced. One viewer per session; message and delivery deduplication.
  The atomic database trigger appends one canonical virtual loyalty earn
  ledger entry. Claim command does not fall through to passive earning within
  matching session; unrelated chat remains subject to ordinary earning.
- Creator and tenant no-code panel supports load, exact launch confirmation,
  scoped aggregate status refresh and stop. No chat sends, overlay or public
  status, moderator chat controls, cash, wagers, provider balances or monetary
  effects. These remaining approved-scope features and separate real migration,
  flag, account and provider acceptance remain open.

Focused 20 validation/migration tests, 12 Chromium (including primary and
tenant workspace), and real isolated bundled Worker signed two-Creator D1
claim test PASS. Covers draft immutability, eligibility, duplicate and parallel
claims, cap, expiry, explicit stop and grant loss; no provider chat send.
Full exact-source release validation is separately recorded.

Previous #48 draft source release: 4747c2e1c06af76e088191c8d986b0545bb9fb86,
Cloudflare build 6a6e0682-eff1-41f2-8619-80bf68c3157c successful; deployment
d864d027-fa0e-4b23-9c54-49c826b46c12, version
712276a3-a640-4ab9-aa56-ba45e049da93 100%. Public health and exact new
JS SHA-256 07a6c45ecc5fc7e24fbf36162e9e0bf821c9fb4c9c794c6a272abcffab2ccba8
matched. D1 metadata SELECT 4330 reads / 0 writes; 0089 and its objects remain
absent, as do readiness flags. No production settings altered.

Exact source validation at local 2c41cfa85652c204289341a4071bc3b6f0e8924a:
860 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 184 + 5 Chromium,
50 serial actual Worker/D1 integration across all six groups, TypeScript,
22 canonical plan tests and 396 traceability mappings PASS. Direct locked
local Wrangler dry-run PASS; both point-drop flags absent. Production
pre-release D1 metadata SELECT 4918 reads / 0 writes: ledger 83, migration
0089/0090 and all candidate objects absent, draft 21 / activation draft 6 /
version 10 unchanged, public follower automation null / queue 0.
