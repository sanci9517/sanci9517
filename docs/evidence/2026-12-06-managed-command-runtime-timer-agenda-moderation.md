# Managed Twitch command runtime, timer agenda and moderation lookup

Date: 2026-12-06 (Europe/Budapest). Canonical INT-011 / 49.7.A / 77.44.7.D remain OPEN / NOT CERTIFIED. This bounded evidence does not close the overall Twitch or Visual Editor scope.

## Implementation

- Separate managed command activation, with exact saved draft revision, expected activation version CAS, current registration correlation, operator/channel generation, connected and verified grants, and no competing private binding. Activation checks provider subscription directly; pause is explicitly confirmed and remains available under grant drift or runtime-gate disablement when the schema is ready. Site-admin only, exact same origin, bounded strict JSON. Read-only status redacts secrets and raw messages. The private bot remains distinct.
- New review-only additive schema candidate 0058: activation snapshots and durable one-shot claims. Runtime requires the existing registration gates plus TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY=enabled. Exact HMAC and subscription correlation before dispatch, rejects forged/stale/shared-chat/loop/unauthorized role/missing-argument cases. Durable reservation before webhook acknowledgment and deferred execution, full current-grant and provider subscription revalidation before one source-channel-only send. No automatic retry after uncertain results or crash. Duplicate delivery/message IDs fenced across generations. Bounds: 10 sends/minute and 500/day, 2000 daily receipts, per-command/user cooldowns, 30s lease, provider rate-limit pause. Raw chat text, reply text and tokens are not stored in receipts. Bounded 48h retention purge in existing half-hour cron, schema-gated.
- New independent managed command status/activation panel, explicit confirmations, dirty revision guard, linked command editor, supported features and blocked-state explanation. Own-bot controls are labeled separately. Only supported text commands (literal/name/argument/random-choice/dice variables, always availability) can be activated in this phase; timers, flows, moderation enforcement, loyalty, points and action references are not dispatched by the managed runtime.
- Timer agenda: seven-day Budapest view with server-calculated next occurrence, per-timer timezone and DST, disabled/expired/beyond-window display, editing links, minute/day presets, preservation of custom seconds, keyboard interaction, stale result invalidation. The view does not show all repetitions or imply actual sends.
- Twitch moderation account lookup: exact login to ID resolution, owner-bound read-only lookup of bans/timeouts, mods and VIPs, targeted repeated user IDs (max 100), validated response IDs and pagination. Correct permanent-ban empty expires_at handling. Explicit transfer to existing write form, four timeout presets, stale selection invalidation. No new scopes, automatic moderation action or privilege widening.
- Official sources: https://dev.twitch.tv/docs/eventsub/handling-webhook-events/ ; https://dev.twitch.tv/docs/api/reference/#send-chat-message ; https://dev.twitch.tv/docs/api/reference/#get-banned-users ; https://dev.twitch.tv/docs/api/reference/#get-moderators ; https://dev.twitch.tv/docs/api/reference/#get-vips .

## Verification

- `npm run test:integrations`: 464 server and 10 browser tests PASS.
- `npm run test:chatbot`: 254 server and 30 browser tests PASS.
- Total 758 PASS, no failures or skips.
- `npm run typecheck`: PASS.
- `npm run deploy:safe -- --dry-run`: PASS, including migration safety gate. Candidate 0058 SHA256: 19796f1c2a0c7dbacabee4fcc816b4ce4708a80297be64cd1f2b1f3011c1a835. 0054-0058 remain review-only in scripts/pending; no migration applied.
- Read-only D1 preflight: one connected Twitch channel, no managed tables; both SELECTs changed_db=false and rows_written=0.
- Metrics command `node tests/dev-metrics.mjs start --task=INT-011 --trigger=manual` cannot run in checkout without .git metadata (exit 128); no duration fabricated.

## Unverified/open

Actual operator consent, isolated credential lifecycle, review and application of 0054-0058, controlled live subscription setup and central bot verification/activation, multi-tenant live acceptance, authenticated production admin and provider action eligibility remain open. No real Twitch message, scope change, registration or bot activation claimed. Managed flags remain disabled/unconfigured in production. At-most-once send may lose a reply on crash or uncertain provider outcome; in-flight send cannot be revoked retroactively. No claim of full managed feature parity or all Twitch APIs completed.

## Release evidence

- Runtime commit [69faceec600082c0f06b453101ef2bb88d56f443](https://github.com/sanci9517/sanci9517/commit/69faceec600082c0f06b453101ef2bb88d56f443), 32 exact changed Git blobs, normal expected-head fast-forward to `v2/foundation`.
- Cloudflare build `8a4eba42-a077-4f92-930d-e4a7638d76e2`: stopped/success, exact runtime SHA.
- Deployment `535e88ad-ea53-43c3-bbd4-ddd942c17db5`, Worker version `2ed36c40-de72-4545-a554-d0b058bc5e0b`, 100% traffic since 2026-12-06T18:01:54.061248Z.
- Production `/api/health`: HTTP 200. Exact versioned asset hashes equal tested local files:
  - `admin-chatbot.css?v=12`: `3904bfc9476fda4ad08692ab7858772d1b471fbdd530dd3743c452465974c377`
  - `admin-chatbot.js?v=14`: `5bb2486d829bee3c714d0cf0517a4faa7ba69b26c4a50c067ff6a7ef83f1441a`
  - `admin-managed-bot-registration.js?v=2`: `1fa81a7d2b30b51fa76c3bba8f8bedd2b6c739108c472390d48071d28e3cb0f4`
  - `admin-integrations.js?v=20261206-stream-control-11`: `63c0c7fcb22a2a501f8a94265898da3806b92d22852dfbbbe43f3e2c5f45386c`
- D1 postflight: same single connected Twitch channel, no managed tables, both queries unchanged DB and zero writes.
- Exact-SHA GitHub CI snapshot:
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47682617617): IN_PROGRESS (not a PASS)
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/47682617677): SUCCESS
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/47682617656): SUCCESS
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47682617682): SUCCESS
- Cost: 0 Ft newly authorized, existing standard public GitHub CI and Worker build. No actual Twitch writes, D1 migrations or production secret/config changes.
