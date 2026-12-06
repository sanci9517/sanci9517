# INT-011 / 49.7.A / 77.44.7.D — parallel Twitch/chatbot slice, 2026-12-06

Runtime commit 643cabf36028007744b7b99cf974699abbcc25b1; Cloudflare build 535edf66-e2bb-4518-b10d-8abd226af5ff succeeded; deployment f8b74cce-d6dc-489c-a6bf-17eebe20a72b, version fb030878-0b77-47aa-8d85-556c4970ee66 serves 100%. Health HTTP 200. Exact versioned URLs (/admin-chatbot.js?v=10, /admin-chatbot.css?v=8, /admin-integrations.js?v=20261206-stream-control-6) returned HTTP 200 and local SHA256:
- chatbot JS 259d5df70d430a79dc4cb8d03b63a91a32ae39c5d11993c7062276bd0820cc53
- chatbot CSS 5c8de583dedd161e8e2b371ac9d75ca6af848c5008cdad6a66b545b18a2ecee1
- integrations JS 5318624df14c4be76ae21444de6355c337128dd1a111a97f8bf3708e9f2f4a17
Unversioned/cache-busting queries briefly returned older assets during rollout; exact application versions verified, no purge.

## Delivered
- Private, explicitly requested and paginated broadcaster followers/subscribers lists, exact viewer ID lookup, tier/gift status, follower date and aggregate points, scope/tenant guard including post-refresh recheck, no automated retention or export. Official Twitch API references: https://dev.twitch.tv/docs/api/reference/channels#get-channel-followers and https://dev.twitch.tv/docs/api/reference/subscriptions#get-broadcaster-subscriptions.
- Four configurable disabled-by-default timer presets, editable cadence, preview, rotation, activity gates, duplicate/limit and stale-preview protections. Command presets for schedule and uptime.
- Live command context schedule.next uses bounded site-owned scheduled Twitch title and start only, exact Budapest time and final recheck; production preflight found platform spelling Twitch, regression covers case-insensitive platform. No URL/notes returned. Human uptime derives from existing verified live sample.
- Managed operator credential validation/rotation candidate, least privilege and identity checks, time/expiry/hourly advisory; integrated in read-only preflight. Pure managed registration state machine with exact fence, CAS design, single-attempt intent and exact signed challenge binding; no D1 persistence or actual managed registration/activation. Early unknown-ID challenge cannot bind; transport correlation still open.

## Verification
Typecheck, migration gate and Wrangler dry-run passed. Integrations 343 backend + 5 browser; chatbot 248 backend + 16 browser, 612 total; case-sensitive platform correction focused context tests 7/7. Initial integration browser invocation used unavailable system Chromium; rerun with existing /tmp/chromium passed 5/5, no code/test weakening. Fresh SELECT-only D1 status and schedule platform aggregate: one connected Twitch site, seven scheduled rows with platform Twitch. No runtime migrations, provider writes, credential changes or paid resources. 
GitHub workflows at verification: Editor Core Test: in_progress/pending; Production Worker source smoke: completed/success; F0 baseline checks: completed/success; Twitch Integration Check: completed/success.

Open: actual operator account authorization and renewable token storage, durable CAS binding and early-challenge correlation, signed verification/independent GET, managed runtime routing, revocation/recovery and end-to-end live multi-tenant acceptance. Overall 49.7.A, INT-011 and 77.44.7.D are not accepted as complete. No direct live subscriber lookup or chat send was performed.
