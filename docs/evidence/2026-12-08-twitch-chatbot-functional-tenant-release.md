# INT-011 — functional Twitch and managed chatbot parallel tenant tranche

2026-12-08; exact starting production-branch HEAD `5a43b617f4cb64a6754ae74f198d65a8fcd61bfe`. Single active development/release branch `v2/foundation`, canonical INT-011 and 77.44.7.D remain OPEN / NOT CERTIFIED (canonical master untouched).

## Implemented in parallel

- Native Twitch: ten advanced own-channel/account read variants, five paginatable lists, per-scope explicit consent and exact stage guards; keyboard-accessible secondary admin tab. Existing first-site content-library and developer-analytics HTTP dispatch repaired. See `2026-12-08-twitch-tenant-advanced-read-stage.md`.
- Managed bot: single explicitly confirmed combined moderator check/grant + server-managed registration; provider read-back, no repeat ambiguous request, host/domain/session/identity fences in browser-origin mutations. See `2026-12-08-managed-chatbot-onboarding-lifecycle.md`.
- Managed workspace: lossless literal interval timer editing, disabled duplicate, search and status filters for commands, FAQ and timers; draft/save/activation remain distinct. See `2026-12-08-managed-tenant-chatbot-timer-editor-search.md`.
- Managed command `site.url`: own verified domain binding independent of shared EventSub host; exact final receipt claim rechecks current persisted domain. See `2026-12-08-managed-site-link-tenant-context.md`.
- Existing CI now includes registration and operator tests as runtime changes require; no new paid workflow or service. No dependencies, migrations, production tenant provisioning, OAuth consent or live Twitch provider writes.

## Integrated exact worktree checks

- `npm run typecheck` PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-concurrency=6 tests/twitch-*.test.js tests/twitch-*.test.mjs tests/chatbot-*.test.js tests/chatbot-*.test.mjs`: **995/995 PASS**.
- `npm run test:web013`: **125/125 PASS**; migration safety gate PASS, exact new flag snapshot included.
- Focused tenant Twitch real-script DOM harness **16/16 PASS**, tenant chatbot real compiler DOM harness **1/1 PASS**. Local Chromium launch unavailable (installed wrapper has no actual binary); real mobile browser regression authored, hosted workflow required.
- `WRANGLER_SEND_METRICS=false npm run deploy:safe -- --dry-run --outdir /tmp/sanci-next-final-bundle`: PASS, 2489.81 KiB / gzip 536.72 KiB; `COMMUNITY_WORKER_BUNDLE=/tmp/sanci-next-final-bundle/index.js node --test tests/community-participation-worker.test.mjs`: **1/1 PASS**, actual Worker/D1 integration locally.
- Canonical plan and 396-row traceability check PASS; functional acceptance explicitly NOT certified. `git diff --check` PASS.

## Remote read-only preflight and cost

Cloudflare D1 SELECT-only API: 70 migration markers, 1 active site, 0 FK violations, command activation v5/r2/unpaused, zero timer activations, 6 receipts; 78 total rows read, 0 writes. Daily D1 analytics 12,295 reads / 177 writes; Builds account limit not reached (refresh 2026-12-31). No additional expense authorized; existing standard free public-repository CI and Worker Build trigger only.

No second live tenant or actual live second-creator OAuth acceptance; new tenant-admin paths remain off until separately provisioned and enabled with verified domain and consent. The overall Twitch/Chatbot requirements remain open. Remote release, exact-SHA workflow and production asset/health results recorded separately once verified.
