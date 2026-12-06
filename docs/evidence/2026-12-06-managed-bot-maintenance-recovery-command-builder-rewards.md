# Managed bot maintenance and recovery, command builder, reward desk

Date: 2026-12-06 (Europe/Budapest). Canonical INT-011 / 49.7.A / 77.44.7.D remain OPEN / NOT CERTIFIED. This bounded implementation evidence does not close the overall Twitch or Visual Editor scope.

## Implementation

- Managed operator stored authorization maintenance: existing minute cron, every fifth minute, with exact ENABLED / SCHEMA_READY / D1 source gates; no D1/provider access while disabled. Validate near the persisted hourly deadline; refresh only after trusted HTTP 401, never solely by expiry or on 403/429/network errors. Same-generation validation persists exact encrypted metadata and advances the revision via whole-row CAS. Invalid account/scope and definite permission failure block use. Atomic refresh claim prevents duplicate POST; uncertain provider or storage outcome cannot auto-retry or reclaim a refreshing row. Scope response accepts only exact required grants; independent Twitch validation of returned token.
- Explicit operator recovery: only a frozen uncertain or reauthorization-required stored grant can use the dedicated operator consent flow. Encrypted single-use PKCE state binds exact revision/generation and row fingerprint; no takeover of refreshing or healthy grant. CAS checks exact old row when committing a new, independently verified pair. Operator-only UI distinguishes missing, ready, validation due, uncertain, reauthorization required, refreshing, mismatch, and scheduler disabled. No tokens or provider raw errors exposed.
- Managed registration: internal preflight independently validates exact current operator and channel credentials, checks current D1 generation/scopes/identity after GETs, uses an explicitly configured canonical callback, and produces only a short-lived internal snapshot/grant proof. No provider writes. Separate 0057 candidate preserves immutable correlated challenge, revocation and conflict evidence, with dual-proof promotion, bounded crash reconciliation, generation and lease checks. It does NOT turn on the subscription creation route or live chat dispatch.
- Draft command builder: 22 actual compiler-supported variables, context labels, cursor-safe insertion, synthetic preview (live/offline and unavailable data), malformed-variable/limit handling, accessible search by actual prefix, alias and group, enabled/disabled filtering. No provider writes; draft Save remains separate from Activate.
- Twitch channel-points reward desk: four editable presets; exact selection of up to 50 same-reward pending redemption IDs; owner/app manageability and token/scope preflight plus same-origin explicit confirmation and minimal audit. Partial or uncertain outcome requires refresh, never auto-retry. New optional read-only consent group (p4 mask retains p1-p3 decoding); existing defaults not widened. Read-only queue now usable without manage rights. Twitch app-created reward limitations retained.

## Verification

- `npm run test:integrations`: 423 server and 8 browser tests PASS.
- `npm run test:chatbot`: 252 server and 23 browser tests PASS.
- Total final test cases: 706 PASS, no failure or skip.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS.
- `npm run deploy:safe -- --dry-run`: PASS. 0054-0057 are review-only, not automatic/applied migrations. 0057 SHA256 f0f62c2b8f71f26aab5df6a0bc19fd0f651b77ab7ce80ab6271110331046e622.
- Read-only D1 preflight: one connected Twitch channel, no managed tables, zero writes. No changes to production credentials, application settings, paid infrastructure or provider accounts.
- Metrics command `node tests/dev-metrics.mjs start --task=INT-011 --trigger=manual` failed because the available working copy has no .git metadata (git rev-parse --git-path exit 128); no duration fabricated.

## Unverified/open

Actual operator consent, initial schema review/application, independent provider subscription registration, routing for signed managed callbacks, exact provider enabled confirmation, channel-specific runtime identity and dispatch (including pause/revocation/reconciliation), root secret lifecycle, multi-tenant live acceptance, authenticated production admin and real Twitch reward action/eligibility remain open. No managed bot activation or live provider action claimed.

Official references: https://dev.twitch.tv/docs/authentication/validate-tokens/ ; https://dev.twitch.tv/docs/authentication/refresh-tokens/ ; https://dev.twitch.tv/docs/api/reference/#update-redemption-status ; https://dev.twitch.tv/docs/api/reference/#get-custom-reward-redemption .

## Release evidence

- Runtime commit [e1883e579a704a2c6c12f9de259f01aca632ccf7](https://github.com/sanci9517/sanci9517/commit/e1883e579a704a2c6c12f9de259f01aca632ccf7), 39 exact changed Git blobs, normal expected-head fast-forward to `v2/foundation`.
- Cloudflare build `bdd9f031-cb37-445b-bf48-ce605c8dddee`: stopped/success, exact runtime SHA.
- Deployment `078bc6fe-5569-46a3-bd86-a555ed256980`, Worker version `6dff8645-d1b9-4c47-ad0d-b994df042660`, 100% traffic as observed 2026-12-06T17:22:55.701493Z.
- Production `/api/health`: HTTP 200. Exact versioned asset hashes equal local:
  - `admin-integrations.js?v=20261206-stream-control-9`: `5d8398dcfdfe2b0dc61c1b74f82fcf9e438c6d9e1ed030b1735fd59969aac9a6`
  - `admin-chatbot.js?v=12`: `461b22a00a6b4f6e09254cf1daf46afbd1755965668c155cf15d7e95590290f0`
  - `admin-chatbot.css?v=10`: `102a3e233ffdb33f5a1f38e3f9463c56bbf7afe5773487a4661f67e7e3d1065a`
  - `admin-managed-bot-operator.js?v=2`: `70c982d516730d3a07c0efdbd7b51e770ffd8864e03fb681d5f4c05997e695ab`
- D1 postflight: same single connected Twitch channel, no managed tables, zero writes.
- Exact-SHA GitHub CI snapshot:
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47678687287): IN_PROGRESS (not a PASS)
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/47678686844): SUCCESS
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/47678686882): SUCCESS
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47678686969): SUCCESS
- Cost: 0 Ft newly authorized; standard existing public GitHub CI and Worker path only. No D1 migrations or provider writes.

