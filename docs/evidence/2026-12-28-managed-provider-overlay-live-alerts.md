# BR-13 managed Twitch event → OBS alerts (four sources)

Owner requested own alert delivery as part of streaming readiness. The established central bot chat/active release and timers, legacy provider delivery, StreamElements fallback, Visual Editor, and separate subathon authorizations remain unchanged. No new service, OAuth scope, or paid dependency.

## Implementation and limits

- Exact current managed registration + channel/bot operator grant + matched signed source challenge; only follow, subscribe, subscription.gift, cheer. The separate per-source OBS consent requires current tenant admin, matched source, active main overlay token and exact migration/runtime readiness.
- Authenticated event projection independently verifies managed callback origin, generation, timestamp and signed provider subscription proof; DB batch atomically claims hashed delivery ID per tenant then queues the event/detail. Duplicate delivery, gift recipient subscribe duplicates, expired delivery, revoked role/token/source, and schema drift fail closed. Gift aggregate only, anonymous cheers have no display name. No chat, loyalty or legacy event receipt action is granted.
- Explicit no-code consent panel; no default enabling or existing event registration mutation. No managed raid, resubscription-message, test receipt, or subathon activation. Actual natural Twitch events and OBS readback on the owner's broadcast remain OPEN until verified; fixture tests are not provider acceptance.

## Production migration proof

Read-only D1 preflight: ledger 90, 2 sites, one overlay token, one setting, 2 events / 1 detail, one managed bot registration, zero legacy/aggregate subscriptions and candidate objects. Production storage ~27.9 MB; verified Time Travel recovery bookmark immediately before DDL. Executed exact additive statements for 0138 and 0140; no existing data mutation. The initial trigger statement splitter omitted six internal comments, corrected only the new empty-table trigger with the exact source definition before promoting. All 13 resulting object definition hashes now match the runtime, old counts are unchanged, candidate rows 0. Ledger entries 91 and 92 recorded selectively; no automatic migration application. Hash-pinned evidence: `scripts/d1/managed-provider-overlay-alerts-acceptance.json`.

## Checks

- 125 targeted chatbot/source/registration regression checks PASS before promotion, 68 migration-candidate checks PASS after promotion.
- Exact migration safety gate, types, Wrangler dry-run, canonical 396-source trace and master structural check PASS.
- Two actual Chromium fixture tests, and two actual bundled Worker tests including legacy/subathon isolation and managed source→OBS HTTP readback: PASS on candidate and final configured bundle (2/2).
- Current branch `v2/foundation`, verified starting SHA `86c436dc52fcab689895e9b0bb11397bf7c52a07`. Prior Worker version `3552cd4c-727e-42a5-995d-8221917d90ac` (rollback deployment); production release/CI/live asset readback not yet certified by this pre-release evidence. Do not treat this note as proof of deployment or natural events.

## Free-tier activation pack follow-up

Initial exact commit `1e7d1ff4bdff46fef2968032fb6e9c5a70c06da5` triggered automatic Cloudflare build `997c9f05-1f38-4036-8f69-0a990361cd84`. Build/typecheck and migration gate passed but deployment was rejected with Workers Free binding limit error 10055 (66 vs 64). Previous production continued at 100%; no source grants or migrations were repeated. Keep free plan: production prior settings are 52 text + 12 secrets; raw v3 config remains 52 text variables with only two new logical flags included in the exact versioned readiness pack. V1/V2 remain independently compatible and malformed/direct-conflict packs fail closed; the same migration proof gates both new capabilities. Corrected exact activation contract includes the verified schema and only these additional flags. 71 activation/migration tests PASS. Natural Twitch and real display acceptance still OPEN.

Follow-up actual bundle: legacy managed source/subathon isolation, existing v2 OBS administration, v3 four-source signed event→overlay exact readback 3/3 PASS. Additional production readiness/schema/migration-chain 16/16 PASS, Wrangler dry-run/TypeScript/canonical checks PASS. No further D1 write.
