# BR-08 — explicitly disclosed managed point-drop status reply

Source only; separate TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY absent in
production; no new migration, depends on exact review-only 0089/0090 and
current managed loyalty/command readiness. The no-code primary and tenant
command panels require separate explicit aggregate chat disclosure. The
fixed `{{pointdrop.status}}` template, reply mode, zero cost, owner role and
optional own-channel signed moderator, no aliases/args/other bindings,
always availability, >=5 second global and >=15 second user cooldown.
Confirmation creates a disabled local draft only, no automatic save,
activation, chat message or account change. No implicit public listing,
duplication, timer/flow reference, arbitrary template/action or portable
import. Private bot cannot activate or dispatch it; synthetic simulation
never loads real state. Specialized role and bulk reply policy guarded.

Current signed own-channel EventSub, exact managed registration and current
activation, role/argument validation, no shared-chat, 15-second freshness.
Existing durable command admission/receipt, one-shot provider reply with
exact parent message, no retry. Read after admission; bounded aggregate
proof binds site, command, exact session/activation, amount, eligible
audience, claim capacity/count and expiry. Before one-shot send, final
atomic receipt SQL checks exact still-current session and claim count or
exact absence, as well as existing activation/credential fences. Only fixed
aggregate command/points/count/time or "Nincs aktív ponteső." No title,
identifiers, raw chat, per-viewer data, provider lookup for aggregate or
ledger mutation; typed status invocation skips passive points earning.
Existing provider auth preflight/send is independently gated. Live actual
account/schema/flags/opt-in and all-account provider acceptance remain OPEN;
never send real test chat. Editor/cursor unchanged.

Focused compiler/evidence + existing quote tests 4/4 PASS; two actual admin
browser shell tests verify local-only consent, two tenant isolation,
role and no duplication; 11 focused Chromium PASS. Real bundled Workerd
signed two-Creator fixture PASS: colliding session IDs, distinct capacity,
owner/mod and denied viewer/args/shared, exact reply parent, duplicate,
concurrent stop during fresh grant read suppresses stale send, no active
session fixed status, and no virtual ledger mutation. Provider calls all
isolated mocks. Full exact-source release tests still pending.

Previous #52 source commit 4f6f3d935e0b1aacebbb33831b743834fcd24626
tree 8cd60061e85c72eddfc5703c0fcce11880c5df43; Cloudflare build
b792bfeb-dd4c-4afc-afa1-34c10e04a753 successful, deployment
37cfb876-950a-48ad-bfb6-10b08c374dad v844701e6-e6b3-4b8f-a56c-5a3f6803e09b
100%, health and new JS SHA-256
c9991272ce41cb7902c46c2408185ebac5422a83490bd5ce14c89d6e68aa6d87
verified. 66 actual bindings, no blocked readiness, D1 pre/post metadata
6682 reads / 0 writes, 0093 and all candidate objects absent, no settings changed.

Exact source validation at local 63418da35655d5a2d9cc390ea3958df028d93930:
869 backend, 288 Helix, 38 transport/readiness, 170 WEB013, 195 + 5 Chromium,
52 serial actual Worker/D1 across six groups, TypeScript, 22 canonical plan
tests and 396 traceability mappings PASS. Local locked Wrangler dry-run
PASS; status and other candidate flags absent. Previous #52 all six hosted
CI workflows successful. Production pre-release D1 metadata SELECT 6682
reads / 0 writes: ledger83, 0089–0093 and candidate objects absent; draft21 /
active draft6 / activation10, automatic followers null / queue0 unchanged.
No actual account, web settings, provider or live public state changed.
