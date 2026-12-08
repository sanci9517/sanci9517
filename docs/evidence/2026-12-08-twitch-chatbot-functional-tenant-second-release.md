# INT-011 — second functional tenant Twitch / managed chatbot tranche

2026-12-08. Exact starting live branch `32642f19e6a05281dd4bf626d54262d6237685cb`; public repository default `v2/foundation`, active sole-branch rule excludes only v2/foundation, zero bypass actors. Canonical 2,237,813-byte master blob `26f5f084113408333f6ca6b50509462d2406dc25` untouched. INT-011 / 77.44.7.D remain OPEN / NOT CERTIFIED.

## Integrated features

- Managed timer tenant-owned URL, fresh channel login and bounded next Twitch schedule variables; immutable exact final-claim context and no unrelated provider read. See `2026-12-08-managed-timer-tenant-variables.md`.
- Tenant command policy editor (aliases, role predicates, availability, cooldowns, reply mode, disabled duplicate, template picker), managed timer variable picker and conservative lossless editing. See `2026-12-08-managed-tenant-chatbot-command-policy.md`.
- Native pinned own-channel message duration update, unpin and delete: exact fresh pinned-state and shared-chat checks, explicit stage and consent, no retry. See `2026-12-08-twitch-tenant-chat-actions-stage.md`.
- Canonical virtual points private ranking and confirmed adjustment, same existing route for first/secondary site, atomic authorization at ledger append, no Twitch points or provider effects. See `2026-12-08-managed-tenant-virtual-point-management.md`.

## Integrated checks

- `npm run typecheck` PASS; `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=6 tests/twitch-*.test.js tests/twitch-*.test.mjs tests/chatbot-*.test.js tests/chatbot-*.test.mjs`: **1010/1010 PASS**. Updated the older timer unsupported-variable regression to assert positive newly supported tenant context, retain rejection of viewer variables, and retain separate timer activation invariant.
- `npm run test:web013`: **126/126 PASS**; migration safety gate and exact new flag snapshot PASS.
- Tenant chatbot compiler-backed DOM **1/1 PASS**, tenant Twitch real-script DOM **17/17 PASS**. Mobile browser fixtures extended; local executable absent, exact-SHA hosted real Chromium gate required.
- `WRANGLER_SEND_METRICS=false npm run deploy:safe -- --dry-run --outdir /tmp/sanci-next2-final-bundle`: PASS, 2502.00 KiB / gzip 539.53 KiB; `COMMUNITY_WORKER_BUNDLE=/tmp/sanci-next2-final-bundle/index.js node --test tests/community-participation-worker.test.mjs`: actual bundled Worker/D1 integration **1/1 PASS**.
- Source traceability rebuilt with the new shared tenant context helper, 396/396 and canonical plan gates PASS, `git diff --check` PASS.
- SELECT-only remote D1 preflight: 70 schema markers; 1 active site; 0 FK violations; command release v5/r2/unpaused; 0 timer releases; 6 receipts; virtual balance accounts 0, total 0, ledger 0. 79 reads / 0 writes. Daily D1 analytics 12,805 reads / 177 writes; Cloudflare Builds account limit not reached (December 31 refresh). No new paid service, dependency, account, migration, production tenant activation, consent, live Twitch effect or points mutation.
- Prior exact-SHA standard hosted Twitch/Worker source-smoke checks PASS; broader prior Editor Core still RUNNING at observation. New runtime commit must trigger and verify exact-SHA hosted tests / Cloudflare rollout.

Actual independent second-creator OAuth/production acceptance and further chatbot and Twitch functional parity remain OPEN. The production stage gates do not create or activate a new site. Release verification recorded separately.
