# INT-011 — Twitch Shoutout Create / Received v1
Official [Twitch reference](https://dev.twitch.tv/docs/eventsub/reference/channel/#shoutout-create):
exact broadcaster and owner-as-moderator condition for both directions,
`moderator:read:shoutouts` or existing `moderator:manage:shoutouts` grant.
Independent 0085 review-only candidate with bounded immutable receipts,
actual event starts, tenant/channel/type/counterpart hash, signed exact
registration/connection and revision binding, scope withdrawal, cancellation,
and duplicate fences. Only public counterpart broadcaster ID and viewer count
are exposed as typed variables; no moderator identity, display names or raw
payload. The same tenant can author two distinct disabled draft trigger types.
Provider subscription status and private health/timeline recognize both. No
automated outbound shoutout action, and no new provider setup.
Explicit opt-in read-only scope is in the existing advanced permission group,
not any preset or default. OAuth state p8 is used only when the new scope is
selected, preserving exact older state decoding/encoding. Optional schema
health discovery uses one bounded query for the three independent families,
preserving older schema availability without SELECT * disclosure.

Focused SQLite/provider/admin/health/migration tests 50/50; actual bundled
Workerd/D1 independent schema, signed direction, cross-tenant/peer denial and
zero outbound effects 3/3; scoped permission catalog/state and OAuth 15/15.
Actual production database schema, grant, eligibility and live or managed
bot acceptance remain OPEN. No user settings changed.

Preceding #40 ad break source release verified: GitHub
334cfb04932539d5f6b4ee6e8251ce9bcaecd187, CF build
2f5a9481-2d95-4528-9969-28346845fb6e, deployment
4a430b12-e94f-4e63-a86f-40739c26a801, version
8137205e-3948-4767-8666-b5e9c9613eae at 100%, health OK and all three
changed public JS assets exact SHA256. Read-only D1 unchanged, 1390 rows
read / zero writes, 0084 absent and zero ad objects, 0083 mutation readiness
absent. No settings or actual provider actions.

Final exact local acceptance: backend 843/843, expanded Helix 287/287,
schedule/OAuth/ownership/transport/readiness contracts 133/133,
actual isolated bundled Workerd/D1 suites 43/43 (1 + 26 + 7 + 5 + 3 + 1),
Chromium 177/177 plus 5/5 managed-admin subset, WEB013 170/170,
typecheck, exact candidate safety gate, Wrangler dryrun, plan 22/22 and
396 source mappings. Zero final failures/skips. Early focused tests found
the increased optional schema query count and invalid punctuation in test
delivery IDs; consolidated the schema scan and corrected fixture IDs;
all final source tests passed. Exact #40 final evidence and metric
reconciled before this source candidate. Production preflight read-only
83 ledger, 0083/0084/0085 and effect/ad/shoutout objects absent;
existing draft21 managed draft6 activation10, no automatic consent or
queue, no receipts; 1978 rows read, zero writes. No source flag activated.
