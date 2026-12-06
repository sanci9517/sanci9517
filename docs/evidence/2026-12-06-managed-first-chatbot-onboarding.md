# 49.7.A / INT-011 — managed-first onboarding release, 2026-12-06

Runtime commit: a95f4bbf951f7cdf8fc6a81774247065a429db19. Production Cloudflare build e7c7eb3f-d3a9-479c-a178-890733fafcfa succeeded; deployment 03fcb0a8-80d8-4a23-a3e0-482236068efc version 9c657a2a-68ab-4128-bc53-46ba4386b7fc serves 100%. Health returned HTTP 200. Production JS and CSS exactly matched local SHA256:
- JS 16a58e07ae1fd3923535405d047155ae0ac102b7bff1a27a0b085b5b51614ea6
- CSS f5bd7523410d68e7bad05fb202bf4bb882ad4de42091ab5f7cbda8db1bd68b73

Managed setup is prioritized, clearly labeled as not yet activatable; private-bot guide is optional and opens for existing connections. A draft-only command shortcut is available. Existing private activation, credentials and subscriptions are unchanged. Cache versions incremented. Mobile browser tests verify explicit managed grant preflight and optional private setup. Typecheck passed; chatbot 246 unit/integration + 14 browser tests passed; final affected browser checks 6/6; migration gate and Wrangler dry-run passed. Fresh SELECT-only D1 preflight returned one connected site. No migration, provider mutation, paid service or credential change.

GitHub workflows at verification: Twitch Integration Check: completed/success; Editor Core Test: in_progress/pending; F0 baseline checks: completed/success; Production Worker source smoke: completed/success.

Open: platform bot operator grant and renewable credential lifecycle, durable managed target binding and verified EventSub registration, runtime send/receive, revocation/recovery, multi-tenant live acceptance. No operator account configured or managed activation claimed. INT-011 remains open.
