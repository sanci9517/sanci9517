# INT-011 / 49.7.A / 77.44.7.D — developer analytics, moderation, managed bot stores (2026-12-06)

Runtime commit 8f2c99c9cdbc465b7a5d6f31d53aba12d35d1a8b; Cloudflare build 1b2361a6-258f-4249-a67d-575faaaaa4df succeeded; deployment cf6a5a31-9ebf-46c4-a53d-146e7a045da5, version b14bd3e1-5030-43ff-a661-f16680f1236a serves 100%. Health HTTP 200. Exact versioned URLs returned HTTP 200 and local SHA256:
- /admin-chatbot.js?v=11 9e44db2550f18bb80ac06a0ca9e1bdb52acbbba49190104f54a9032b4f15d380
- /admin-chatbot.css?v=9 e1ad9bd7b59b4c4941cef6649c08f8dd0073695c5664f0e15fb7b8ee29f4a8c0
- /admin-chatbot-controls.js?v=5 642e2f338f66015506139bf797dd82a10742cee33b3a666776b5d5f06859e54f
- /admin-integrations.js?v=20261206-stream-control-7 a445684f3a79040c50f25834219433a2ed57e1c6ebc7d2fe08fa7d97e300b54c

## Implemented
- Developer extension/game analytics (official https://dev.twitch.tv/docs/api/reference/analytics), exact separate optional scopes, p3 compact OAuth state retaining p1/p2 decoding. Dates/presets, pagination, same-account resource reports and conservative short-lived CSV links to exact documented report host/path. No signed report URL persisted, no shared app token used; current connection/grants rechecked after provider call. No live report requested.
- Chatbot moderation four presets/seven warning-only types, disabled drafts with explicit selection and preview, collision/limit/stale safeguards, editable exemptions, simulator link. Chat entertainment random.choice (2–10 nonempty unique viewer choices) and random.dice (1–6), unbiased bounded crypto sample with no extra Twitch reads, deterministic simulation and command presets.
- Managed operator renewal transport, separate encrypted token pair, generation/revision CAS, exact operator identity, no ambiguous POST retry/reclaim; independently tested D1 adapter. Durable managed registration storage, per-channel generation and full version CAS, active uniqueness, scope/expiry/current operator fencing. These are candidates, not activated.
- Review-only candidates (not applied nor in automatic migration directory):
  - 0054_twitch_managed_bot_registration.sql a32b750797b5a0ada591926fadde5352840ef88fc72010d9e54149cc154f1017
  - 0055_twitch_managed_bot_operator_grant.sql ff5e362b1acdeb65f24e0b8f021106b770f82a29414eb3cb320226593849b953
  Exact candidate ledger and migration safety gate updated; existing applied migration hashes untouched.

## Verification
Typecheck, migration gate and Wrangler dry-run passed. Integrations 365 backend + 6 browser; chatbot 252 backend + 18 browser; total 641. Fresh SELECT-only D1 preflight: one connected Twitch site, no managed schema. No D1 migrations, provider mutations, real chat sends, credential capture, or added paid resources.
GitHub workflow status at recording: Editor Core Test: in_progress/pending; F0 baseline checks: completed/success; Twitch Integration Check: completed/success; Production Worker source smoke: completed/success.

Open: managed operator account consent, deployment-approved additive D1 migration and postflight, real operator store/runtime admission and reciprocal private/managed fencing, verified EventSub early-challenge correlation, independent provider GET, actual runtime routing/revocation/recovery, multi-tenant live acceptance. 49.7.A, INT-011, 77.44.7.D remain OPEN. Existing user still need not register a private Twitch account; administrator-owned bot account is needed for platform service in the future.
