# INT-011 — Twitch Hype Train Progress v2
Official [Twitch reference](https://dev.twitch.tv/docs/eventsub/reference/hype-train/#hype-train-progress):
v2 `channel:read:hype_train`, exact broadcaster condition and aggregate snapshot.
Progress deliveries may arrive out of order or before Begin; shared trains
may include contributions from multiple channels. This independent private
first-site observation uses bounded total, level, progress, goal and shared
flag only. No raw train ID, contributor identity, participant list, or
payment implication is persisted. Hash-bound train namespace and strictly
increasing total receipt fence suppress duplicates, reordered/lower totals
and changed metadata for identical total; no synthetic Begin or End events
and no claim of current active Hype Train state. Existing begin/end and
their aggregate tables remain unchanged. Review-only 0086, exact
schema and scope gates, typed disabled draft flow and health/timeline.
No production D1 migration, user settings or real provider actions.

Focused exact source tests 53/53, including mock v2 registration with
exact scope/condition/HMAC, real mobile Chromium 1/1, actual bundled isolated
Workerd/D1 4/4 (including older independent schemas) passed. Full regression
underway.

Previous #42 private subscription trial read exact live:
37c5d7bb125905848c07c1322e743fd4f13a397b, CF build
cfca90e2-c069-4ddb-a56e-71c697a0c38a, deployment
2e8d8124-70e7-42e7-ad56-43fc126d0f36, version
3e49209a-6a9f-44d1-b20b-7216be2790f4 100% rollout. Health and exact primary
and tenant JS source hashes matched. Read-only D1 unchanged, 1978 reads
zero writes; 0084/0085 candidate tables absent. Before #43 release, read-only
preflight includes 0086: 2566 rows read, zero writes, ledger83, all
candidate objects absent, existing draft21 and managed draft6 activation10,
no automatic consent/queue nor native/command/stream receipts.

Final exact-source local regression: backend 846/846, expanded Helix
288/288, additional schedule/OAuth/ownership/audience/transport/readiness
and admin contracts 143/143, actual isolated bundled Workerd/D1 suites
44/44 (1 + 26 + 7 + 5 + 4 + 1), Chromium 179/179 plus 5/5 managed-admin
subset, WEB013 170/170, typecheck, review-only migration safety gate,
safe Wrangler dryrun, plan 22/22 and all 396 source mappings. Zero final
failures/skips. Actual bundled signed event test received total100 then
150, rejected lower120 and changed same-total snapshot, exact private
tenant/host isolation and revoked run cancellation; no provider outbound
action and no contributor identity. The optional schema check remains a
single bounded read.
