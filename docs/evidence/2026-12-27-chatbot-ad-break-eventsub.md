# INT-011 — Twitch Channel Ad Break Begin v1
Official [Twitch EventSub reference](https://dev.twitch.tv/docs/eventsub/reference/channel/#channel-ad-break-begin): `channel:read:ads`, exact broadcaster condition, actual `started_at`, duration in seconds and `is_automatic`.
Private first-site bot observation only, no commercial-start action or new scope grant.
New `0084` review-only candidate is separate from pending 0080. Immutable exact
tenant/channel/start occurrence, bounded 1–3600 seconds, typed variables and
scope/connection/revision fenced dispatch, early replay rejection and signed
revocation cancellation. No requester identity persisted. Event card explicitly
disables subscription until schema evidence is present. The flow builder supports
numeric duration and automatic/manual conditions in disabled drafts; fixed-text
overlay only for this event. Private health and activity timeline label the
event; common/managed bot parity is not claimed. No real account setup,
provider subscription, ad start, user setting, or production schema mutation.

Focused provider/admin 27/27; extra strict guard test passed; actual bundled
Workerd/D1 tests 2/2 (including new 0084); Chromium typed disabled draft test
1/1. All tests are isolated. Production readiness and real provider acceptance
remain open.

Previous #39 V4 portable reply pool release verified on GitHub
8f118e516be8599d4a73656cbff093648a6cf886, CF build
d54f2bde-1031-4a72-940f-c4d9d09574da, deployment
9cfd0b4d-b4dd-4a62-8ff3-95f53f16b201, version
c854cb85-8c6b-4fd7-b02c-436c2b26e7df 100%. Health and five exact
JS hashes matched, all six CI workflows passed; production D1 883 reads,
zero writes, mutation flag absent.

Final validation after resumption: backend 840/840, expanded Helix 287/287,
additional schedule/OAuth/ownership/transport/readiness contracts 133/133,
actual bundled isolated Workerd/D1 suites 42/42 (1 community, 26 cost/managed,
7 managed community, 5 native correlation, 2 power/ad EventSub, 1 moderation
delete), Chromium 176/176 plus 5/5 managed-admin subset, WEB013 170/170,
typecheck, exact review-only migration safety gate, Wrangler dryrun, plan 22/22
and 396 source mappings. Zero failures or skips in final suites. Initial
health tests rejected a wildcard projection and the old review-only candidate
allowlist lacked 0084; both corrected and full backend rerun passed, with
additional absent/present schema health and manifest tests. Actual mock
registration now asserts exact v1 broadcaster condition, scoped permission,
generation-specific HMAC and duplicate denial. Before release production
metadata read-only verified 83 migrations, 0083/0084 and their objects absent,
no native/command/stream receipts, actual draft21, managed draft6 activation10,
automatic public counter still absent and queue0; 1390 rows read, zero writes.
