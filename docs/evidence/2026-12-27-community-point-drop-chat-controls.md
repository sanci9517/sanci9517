# BR-08 — separately authorized signed chat start/stop controls

Source only; additive hash-pinned review-only 0093 and independent
TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY absent in production.
The no-code control panel and exact scoped admin GET/POST arm/revoke select
one existing draft revision, current managed activation/connection/prefix
and distinct start/stop names. Owner by default; optional own-channel
signed moderator role explicitly allowed. Preview/confirm does not start a
session; revoke stops further chat controls but does not stop or change an
existing session. Current activation change or draft revision drift blocks
new launch. One armed control per site with bounded quotas, immutable
history; no ambiguous user-supplied values, draft/title or amounts from chat.

Only authenticated, verified current own-channel managed EventSub message,
exact root/prefix, no args/shared-chat/bot/automation, signed owner or
separately enabled moderator, 15-second freshness, current exact activation
and grant fence. Claim commands keep precedence; current armed chat command
roots cannot be assigned to manual launch claim. Receipt admission is
idempotent by site/message and delivery hash, bounded by minute/day/site and
global budget. One atomic D1 batch inserts a receipt, changes at most one
exact session, and terminalizes applied/ignored outcome (including blocked
start, stale draft, or replay). Exact launch reuses immutable draft snapshot
and existing 0090 caps/guards; stop can affect only its exact bound draft
session with current epoch and message timestamp after launch. No provider
chat send, real points, provider effect, cash, wagers, or automatic launch
from admin arm. No live schema/settings/account changes. Future chat status
reply and explicit live schema/flag/account acceptance remain OPEN. Existing
Editor and cursor untouched; hosted Creator admin parity not certified here.

Focused unit/migration and real Worker/D1 signed controls: two isolated
creators with colliding IDs, exact admin scope, role denial, shared-chat and
argument denial, owner/mod start/stop, dedup and replay after stop,
ignored receipt replay, stale draft and revoke. Earlier focused mobile
browser no-code arm/revoke, tenant isolation and uncertainty PASS. Final
exact-source full validation still pending.

Previous #51 commit db4e28243da9cb349ca76d5dc5db88911460ddfc tree
4fb272a08e071a1f6ac11f57f29018a08b69f08c; Cloudflare build
26a3b63e-912f-4d07-9609-5589c72e26af successful, deployment
4cd58c0b-0a4e-42e9-a16d-f059f5b4f138 version
74bb95a8-d894-4646-8616-f6ab69503881 100%. Health and exact public and admin
JS hashes 37f35f79c6f5e0c26f2a1bede3e7a3978f8df4aeb9047a10e6210c476d0e68ec
and d83f88d854c8605d30571e03d0d1fa3572ad57e4dcb839c4834bce1000d071be
verified. Public route generic 404, actual 66 bindings, no blocked readiness,
D1 pre/post unchanged6094 reads / 0 writes, 0092 and objects absent.

Exact source validation at local 5614d82e9fb7bcb6f132951ac39339ce21c90ef7:
867 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 194 + 5 Chromium,
51 serial actual Worker/D1 across six groups, TypeScript, 22 canonical plan
tests and 396 traceability mappings PASS. Local locked Wrangler dry-run
PASS; candidate readiness flags absent. Real two-Creator fixture includes
signed moderator admission, explicit deny, immutable draft revision, ignored
receipt replay, manual launch collision fence and successful noncollision.
Previous #51 all six hosted CI successful. Production pre-release D1 metadata
SELECT 6682 reads / 0 writes: ledger83, 0089–0093 and candidate objects absent;
draft21 / active draft6 / activation10, automatic followers null / queue0
unchanged. No real settings, provider or website state changed.
