# Managed timers, command organization and native Twitch channel targeting

Date: 2026-12-06 (Europe/Budapest). Canonical INT-011 / 49.7.A / 77.44.7.D remain OPEN / NOT CERTIFIED. This evidence does not close overall Twitch integration or Visual Editor scope.

## Implementation and bounded acceptance

- New separate managed timer activation, pause, status, receipt and state persistence; canonical site admin HTTPS GET and explicit same-origin confirmed POST; expected draft, parent command activation and timer activation versions. No draft save starts a timer. The exact current active command release and verified registration must exist and be rechecked against live Twitch during activation. Repeated current activation does not reset rotation. Parent command release change/pause blocks timers; independent timer pause does not stop commands. Local status items show only timer ID, next scheduled occurrence, processed/success times, and result, never message payload or token.
- Manual-only additive candidate `scripts/pending/0059_twitch_managed_chatbot_timers.sql`, SHA256 `80125e2274a8d110dfce9ec3d104e1a90dcfed663ebd5898a2ad86dc4e0695bc`, requires 0058; exact review manifest, release gate and tests updated. Independent schema/runtime flags absent from production; both plus command runtime gate required. No fake private bot row, private scheduler/config mutation or provider call from GET.
- Enabled always-available literal text timers only (interval, weekly/calendar schedules, existing quiet hours and text rotation where valid); activity, game/live filters, variables, command/action references are not admitted. Durable occurrence reservation with exact activation/version and optimistic prior-state fence; global common 10/minute and 500/day reservation limit between both ledgers enforced by SQLite admission guards, even with later runtime gate disable. Both directions of 429 throttle, including reserved command dispatch transition. Timer spacing 50s durable reservation for >=30s between timer dispatch initiations given 20s deadline; not a provider-delivery interval guarantee. Max three candidate timers per minute runner, oldest due/latest occurrence policy, no catch-up/replay; collisions skip rather than queue and priority can dominate. 48h receipt expiry, bounded retention on existing 30-minute cron. Per-occurrence provider preflight, exact enabled EventSub lookup, app token, final one-shot claim and source-channel-only POST. Rotation advances only after positively acknowledged delivery. No automatic retry of dropped/ambiguous sends. Already in-flight provider requests cannot be recalled.
- Same-snapshot combined command/timer quota diagnostics when timer schema gate on; bounded indexed read-only aggregate and unknown remaining when incomplete; command history and receipt counts still separate. Code/status redaction preserved.
- Timer tab has independent confirmed buttons, manual status retrieval, current versions, active timer result cards, stale/unsaved activation prevention, link to parent command mode and from overview. Mobile and real browser tests.
- Command library now includes display-only sorting, visible selection, atomic confirmed bulk group/tag edits, disabled unique-trigger duplication without aliases, preservation of unsaved drafts, Hungarian/English language templates and 4 kits, capacity/collision checks and stale prepared preview invalidation, links to import/presets/simulator, responsive and keyboard affordances.
- Native shoutout/raid target finder: exact Twitch login or ID lookup with source account assertion, profile and advisory live status/stream preview, safe text rendering, no self-target, stale-response rejection, scope-aware direct permission link, explicit prepare+confirm action. Source target identity checked again before write. Distinguishes raid pending from completed; cancel prefill is not a write. Uncertain actions require reload rather than replay. Official references: https://dev.twitch.tv/docs/api/reference/users ; https://dev.twitch.tv/docs/api/reference/streams ; https://dev.twitch.tv/docs/api/reference/chat#send-a-shoutout ; https://dev.twitch.tv/docs/api/reference/raids#start-a-raid . No new dependency or paid SDK.

## Verification

- Final `npm run test:integrations`: 507 server + 12 browser = 519 PASS; initial cache-key assertion and time-sensitive fixture failed under parallel load, fixed cache contract and fixture's read time from persisted activation, full rerun passed. No failure/skip on final run.
- Final `npm run test:chatbot`: 257 server + 38 browser = 295 PASS; Chromium executable/version verified and both path variables set. Total 814 PASS.
- `npm run typecheck` and `npm run deploy:safe -- --dry-run`: PASS, migration safety gate PASS. Candidate 0059 stayed outside auto/applied chains.
- SELECT-only D1 preflight and postflight: one connected Twitch channel, no managed tables, zero writes/changes. No production migration, secret/config flag changes, real Twitch writes or paid additions.
- Metric start cmd could not run in exact local source workspace lacking .git metadata (exit128); no duration fabricated.

## Release evidence

- Runtime commit [958532cdfebce206df7bad8cd01b2f69b0394b63](https://github.com/sanci9517/sanci9517/commit/958532cdfebce206df7bad8cd01b2f69b0394b63), 32 exact changed blobs, expected-head fast-forward to `v2/foundation`.
- Cloudflare build `7bd8f28a-450b-4a52-981f-f1635a436515`: stopped/success, exact runtime SHA.
- Deployment `624b1ea3-7f06-40f7-bbcb-52d42cd4e8fd`, Worker version `6b050689-0c70-4f4d-ad28-75387a538ac2`, 100% traffic since 2026-12-06T19:17:49.531759Z (20:17:49 Budapest).
- Production health HTTP 200; anonymous timer endpoint HTTP 401. Protected HTML/authenticated production UI not tested. Public assets matched tested local bytes:
  - `admin-chatbot.css?v=14`: `b84ad4f923dab119eb37bef0be04e5052745997eb3879bbdb93b058601ecd328`
  - `admin-chatbot.js?v=16`: `55bb037ea8636f6fd35343d355e27486a9c7d904473adba262e82ee102be9e10`
  - `admin-managed-bot-registration.js?v=4`: `ed8bec173b8e08748a50dd7f11427437a8fba5f1e9e2826489c055a0f3e5a734`
  - `admin-integrations.js?v=20261206-stream-control-13`: `4fcceb526a23cadfa8db1f94fbed13b129bed68075d8c463cbcada6b257f349a`
- Exact runtime SHA GitHub Actions snapshot:
  - [F0 baseline checks](https://github.com/sanci9517/sanci9517/actions/runs/47690447331): SUCCESS.
  - [Production Worker source smoke](https://github.com/sanci9517/sanci9517/actions/runs/47690447267): SUCCESS.
  - [Twitch Integration Check](https://github.com/sanci9517/sanci9517/actions/runs/47690447258): SUCCESS.
  - [Editor Core Test](https://github.com/sanci9517/sanci9517/actions/runs/47690447270): IN_PROGRESS (not a PASS).
- 0 Ft newly authorized; existing Worker and public-repo CI. No invoice-level billing confirmation.

## Open / not verified

Managed schema 0054-0059 applications, flags, operator grant/consent, authenticated live acceptance and controlled provider subscription/send verification remain open. The central architecture does not require each user to own a separate bot, but platform operator account authorization is still needed. Managed live/activity/game-gated timers, dynamic variables, flow, moderation, loyalty and cross-provider dispatch/tenant acceptance remain open. No real provider raid/shoutout/send, full feature coverage or unrestricted bot activation claimed.
