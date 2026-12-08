# INT-011 — parallel Twitch/native chatbot tenant lifecycle hardening

2026-12-08. Sole authorized development/release branch `v2/foundation`, baseline `173b0162e27310e0723cabad43942e3378da9605`. Repository public, default branch exact, active `Only v2/foundation development` ruleset excludes only this branch and has zero bypass actors. No new dependency, schema, account, provider grant, paid service or production mutation. INT-011 and 77.44.7.D remain OPEN / NOT CERTIFIED; canonical 77.44 / WEB-011 cursor unchanged.

## Independent parallel development

- Native extra API: 8 adapters, 14 route variants each fence provider read at dispatch, including read-only AutoMod simulation; stale provider error classifications blocked, uncertain mutations not automatically retried; secondary writes require exact source broadcaster assertion. See `2026-12-08-twitch-native-extra-provider-epochs.md`.
- Managed chatbot command/timer runtime and diagnostics: exact host, current verified domain, membership, user and session checks at disclosure/atomic CAS including first tenant legacy route; no owner bypass. See `2026-12-08-managed-chatbot-runtime-host-fences.md`.
- Tenant UI: Back/forward cache navigation hides and disables the private Twitch and chatbot workspaces before departure; Twitch invalidates all prior snapshots and epoch; chatbot discards draft/points/history/projections and rejects late responses, reloads through a fresh authenticated document on persisted return. No automatic replay of any provider write. The chatbot reload intentionally drops unsaved local edits on return, consistent with no cross-session restore. Versioned assets bumped from v6 to v7. Two-tenant simulated DOM lifecycle checks and Chromium regression authored; the local Chromium executable is missing and Playwright's download endpoint is blocked by network, so actual browser cases are UNVERIFIED locally and remain part of the unmodified hosted CI.

## Combined local validation

- Native Twitch suite (all `tests/twitch-*.test.*` except managed-bot and chatbot groups): 380/380 PASS.
- Managed + legacy chatbot suite 616/616 PASS, last fixture-only extension rerun 23/23 PASS. Four new exact command/timer activation and pause SQL statements compiled under SQLite D1 expression/parameter-limit proxy.
- Executed tenant Twitch/chatbot DOM tests: 16/16 PASS, including navigation during an in-flight status read. Real browser invocation blocked by missing executable (6 browser cases not executed successfully); install retry blocked. No assertion weakened or test removed.
- WEB-013 route/site isolation 124/124 PASS. Typecheck, migration gate, safe deploy dry-run and real bundled community Worker/SQLite integration 1/1 PASS. Traceability 396/396 and canonical 13-file master, one cursor PASS. Canonical master byte size 2,237,813; Git blob `26f5f084113408333f6ca6b50509462d2406dc25`, unchanged. No migration needed.
- SELECT-only remote D1 preflight: 70 migration markers, 1 active site, 0 FK violations, command activation v5/r2/unpaused, 0 timer activations, 6 command receipts; 78 rows read, 0 written. Account daily D1 usage readback 10,684 reads / 167 writes (within included 5M/100k daily quotas); Builds limit not reached. Existing Cloudflare production trigger `a9ff3c51-4161-4aa8-bf22-77cf5da625ea` targets only `v2/foundation`, uses `npm run typecheck` and `npm run deploy:safe`. GitHub standard hosted public CI only. No added cost authorized.

## Remaining acceptance

No second active live tenant or exact secondary Twitch callback; staged route eligibility unchanged. Real two-creator authorization/provider effect acceptance, further registration/moderator/operator host-race coverage, broader UI parity and remaining planned capabilities OPEN. No live Twitch message, provider mutation, OAuth grant, or onboarding was performed. Production rollout/hosted CI and read-only postflight are recorded after direct verification.
