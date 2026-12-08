# INT-011 — managed command/timer runtime and diagnostics host fence

2026-12-08, `v2/foundation`; baseline `173b0162e27310e0723cabad43942e3378da9605`. Independent branch-development work block, same production branch. Overall INT-011 and live two-creator acceptance remain OPEN. No migration, dependency, tenant, consent, provider write, or new paid service.

## Defect and implemented correction

Managed draft/history already fenced the current trusted host binding and verified D1 domain, but managed command/timer activations, pauses and command/moderation diagnostics carried only the authenticated user and initiating session hash. Revoking a domain between initial ingress and presentation or an atomic mutation could preserve that in-flight authorization. Commands/timers also omitted the actor at the core CAS for the older first-site membership-disabled HTTP path.

- Command and timer runtime routes now derive the existing host-aware lifecycle proof and always supply it for HTTP writes. Core activation/pause use the existing shared request-authority SQL fence, rechecking active site/member/admin/user/session, exact deployment binding, and the current verified D1 domain in the same mutation SQL. The existing provider-reconciliation authorization callback also uses this scope. The historical default bootstrap alias retains its documented binding behavior; trusted actorless server compatibility calls remain constrained by membership mode.
- Command/timer status and command/moderation diagnostics recheck the same host-aware authority immediately before disclosure. Unknown/changed binding, expired/revoked session, inactive site or role/domain loss fails closed. No client-owned site ID enters the query.
- Narrowed environment type declarations only for the existing shared host and authorization helper; no route-admission change, no new data table, no extra privileges.

## Verification

- `npm run typecheck` PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-command-activation.test.mjs tests/twitch-managed-bot-command-diagnostics.test.mjs tests/twitch-managed-bot-moderation-diagnostics.test.mjs tests/twitch-managed-bot-timer-store.test.mjs tests/twitch-managed-bot-command-runtime-route.test.mjs tests/twitch-managed-bot-timer-runtime-route.test.mjs`: focused regression PASS 66/66. Expanded command-route fixture then verifies both independently activated sites, colliding timer IDs, token crossover rejection, domain revocation at provider GET and at the exact command/timer INSERT and pause UPDATE, private GET disclosure rejection, first-site legacy logout/demotion CAS fencing, and peer state preservation. Final exact fixture rerun PASS 23/23, including D1 100-bound-parameter assertion.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot*.test.mjs tests/chatbot-*.test.js tests/chatbot-*.test.mjs tests/twitch-chatbot*.test.js`: managed and legacy chatbot suite PASS 616/616 (before last test-only fixture extension; affected fixture rerun 23/23 PASS).
- Two-tenant receipt diagnostics exercise verified domain revocation and deployment-binding reassignment at aggregate read completion; the authorized other tenant's count remains unchanged. All provider responses are test fixtures.
- Exact four SQL command/timer activation and pause statements captured from real HTTP/SQLite regression; Python SQLite EXPLAIN with `SQLITE_LIMIT_EXPR_DEPTH=100` and `SQLITE_LIMIT_VARIABLE_NUMBER=100`: all 4 PASS, parameter counts command/timer INSERT 55/55, UPDATE 11/10. This is a D1-limit proxy, not a production D1 mutation/verification.
- `git diff --check` PASS. No canonical master rewrite.

Remaining risk/scope: managed registration/moderator and platform operator routes have distinct authorization/lifecycle code; this slice does not certify their host-race behavior, broader chatbot features, or actual two-live-tenant OAuth/physical acceptance. Browser regressions, combined release checks, exact branch push, CI and Worker production verification belong to the combined release block; not claimed here.
