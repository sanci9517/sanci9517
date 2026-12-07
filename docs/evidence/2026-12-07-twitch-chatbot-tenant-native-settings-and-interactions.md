# INT-011 / 77.44.7.D — tenant-native settings and interaction safety

2026-12-07. Partial implementation, OPEN / NOT CERTIFIED. This is evidence for the existing canonical plan, not a second roadmap. First creator is a tenant, not a privileged global identity. Preserve Save ≠ Publish.

## Implementation

- Exact independent `TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY` stage admits only schedule POST/PATCH/DELETE, vacation POST, chat-settings PATCH, and those two necessary OAuth scope choices (`channel:manage:schedule`, `moderator:manage:chat_settings`) when the separate OAuth, tenant admin, membership, scoped settings, read and write gates are satisfied. OAuth callback rechecks stage before exchanging code. No new secondary site or callback is activated by production config; `SITE_TENANT_ADMIN_ENABLED` and the secondary redirect allowlist remain absent.
- Tenant UI offers recurring/one-off schedule creation, selected current segment edit/cancel/delete, vacation enable/disable, and one selected chat-mode change including duration. Exact account, grant and fresh snapshot (five minutes) must agree; confirmed body plus fresh connection check; stale result or authorization loss clears projections; no automatic retry. Category edit/search and recurring start change are intentionally not exposed in this slice. Provider account eligibility is not inferred. Reference: https://dev.twitch.tv/docs/api/reference/schedule and https://dev.twitch.tv/docs/api/reference/chat.
- Poll create/end, prediction create/end, reward create/update/delete, redemption single/bulk status (nine operations): exact native session/site/channel/scope/token-epoch guard with a pre-read and post-audit pre-effect recheck, redacted post-effect authorization loss, no ambiguous retry. Exact provider reward and winning outcome IDs. First site keeps backward-compatible existing body shape, while canonical UI submits confirmed and expected broadcaster in all three families. New secondary mutations remain denied by the route-stage allowlist until tenant-specific UI and acceptance; no broad path expansion.
- Extra Twitch tools use exact validated credential epoch, active tenant local administrator access, pre-effect audit + fresh guard (including VOD/extension pre-read), post-effect private result suppression, bounded same-origin fetch metadata; AutoMod simulation has read fence. Existing canonical UI binds all these operations to displayed broadcaster and locks on access drift, handles transport ambiguity without repeat. New secondary extra mutations remain closed.
- Managed chatbot command activation/dispatch checks exact deployed Twitch application, bot and callback, including post-provider-read checks. Repeated activation of same current draft/activation version is idempotent and preserves dependent timer/pending receipt. Command/timer provider reconciliation rechecks initiating exact actor and session; same-site sibling mutations denied.
- New exact managed `POST /api/admin/chatbot/managed-points-read` is intentionally read-only, with strict viewer-ID-only input in body, tenant stage plus existing schema and exact resolved host, admin/session grant in a single indexed SELECT. Returns site-community SANCI virtual balance and last 20 redacted movement types, deltas, balances and timestamps; unknown vs zero distinguished, no viewer directory, raw sources, actors, reasons, provider call, watch-time claim or points mutation. Secondary settings show this capability only when available; clear on selection change, reload/pagehide. Canonical existing points UI remains available as before. No new tables, dependencies, paid infrastructure or provider effects.

## Exact-source local gates

Base branch `78eaedbf4dff9c598ce4b01fe1d830c1b607b03f`, verified remote runtime commit `ea985cfe31e7290d2e809f20da2b595e7c9a9bf1`, exact tree `0b5dd47a92662e1848ece4dc3d92d95898a65ca3`, 52 reviewed paths. Unchanged canonical master blob `26f5f084113408333f6ca6b50509462d2406dc25` (2,237,813 bytes). Default branch public `v2/foundation`, verified active no-bypass ruleset restricts other branches' creation and updates. Normal expected-head non-force update; stale local index/worktree not reset.

- `npm run typecheck` PASS.
- Server portion of `npm run test:integrations` 748/748 PASS (final after fixing exact source-contract regexes, not weakening checks).
- Server portion of `npm run test:chatbot` 273/273 PASS.
- `npm run test:web013` 121/121 PASS; `npm run test:schedule` 59/59 PASS; `npm run test:editor` 543/543 PASS.
- DOM-harness subset `node --test --test-name-pattern='DOM|harness' tests/browser/twitch-tenant-management.test.mjs` 6/6 PASS; JavaScript syntax/unique HTML IDs PASS. Local real Chromium binary not installed; hosted focused suite includes new native-settings real browser test, tenant loyalty lookup, canonical integration/native target/history/bulk browser cases. Local DOM pass does not certify real browser.
- `npm run deploy:safe -- --dry-run` PASS, migration safety gate PASS, no migration replay. Real Worker+D1 `tests/community-participation-worker.test.mjs` rehearsal PASS (two workflows, isolation and protected assets).
- `python3 scripts/build-feature-traceability.py --check` 396 mappings PASS; `python3 scripts/check-canonical-plan.py` PASS; `python3 tests/plan-contract.test.py` 17/17 PASS. Not functional acceptance of all plan features.
- Fresh production preflight SELECT-only: 70 D1 migration markers, 1 active site, 0 FK violations; bot draft/active revision 2, activation version 5, paused=0; 0 active timers, receipt counts sent=4, dropped=2, all preflight queries rows_written=0. Daily query earlier 87,943 rows read and 469 rows written; within included Workers D1 allowances (5M/100k daily). Build minutes flag not exhausted. No paid services, new infrastructure, database migration, provider consent or real external mutation.

## Production deployment and readback

Cloudflare automatic build `0dfe01e9-ba29-476b-bdd3-d99c2c58f19e` succeeded for exact commit `ea985cfe31e7290d2e809f20da2b595e7c9a9bf1`, trigger `v2/foundation`, `npm run typecheck`, `npm run deploy:safe`. Deployment `38a87f92-8558-4eb0-a618-a6e2ee375cf5`, Worker version `41cf284c-2fec-4836-8fa3-9aad0dd60521` takes 100% traffic (2026-12-07 21:51:37 UTC). No D1 migrations. Direct `/api/health` returned healthy (`ok:true`, service `sanci9517-streamer-brand`, version `2.0.0`). Direct compare of live public bytes to git-source SHA-256 matched all four changed public JS/CSS assets:

| Asset | SHA256 |
|---|---|
| `public/admin-integrations.js` | `42367986e3fc0871defe02674458afb72d75824e0ffe8a2f8587901c1048d798` |
| `public/assets/admin-tenant-chatbot.js` | `3584a77a97495a1270da415ea933f43e2c72ae2b056f04c54e99a27d818d42e7` |
| `public/assets/admin-tenant-twitch.js` | `70549a20b43098f87ed089e5763c86d176dffd56c97f49d20d8b2b896bc20759` |
| `public/assets/admin-tenant-twitch.css` | `ee5397fbfd2b237ff281c43a0292beb8f9ad7200ebfd7006283c4d0db78f066d` |

Direct tenant HTML backing URLs return HTTP 410 (`admin-tenant-home.html`, `admin-tenant-chatbot.html`, `admin-tenant-twitch.html`); direct canonical `admin-integrations.html` probe timed out, but exact-SHA Production Worker source smoke (`47927476185`) PASS including guarding modified canonical HTML and public-asset hashes. Authenticated browser loaded canonical `/admin/twitch#twitch-interactions` with `admin-integrations.js?v=20261207-stream-control-24`, current Twitch connected; existing scope readiness and read-only empty poll/prediction lists displayed. `/admin/chatbot` after reload showed saved revision 2 and locally enabled managed release 2; no provider action, sending, activation, moderation, points changes or OAuth consent performed. This is not a second live tenant or actual external action acceptance.

Fresh SELECT-only postflight preserved all preflight counts and activation version, FK=0, 70 markers, active sites=1, receipts sent=4/dropped=2, timers=0; each query wrote zero rows. Daily D1 usage readback 88,880 reads/470 writes, within included quotas, build minutes not exhausted. No new spending authorized or incurred by added services; billing API not connected.

## Exact-SHA remote CI and outstanding acceptance

| Workflow | Run | Observed outcome |
|---|---:|---|
| Twitch Integration Check | 47927476109 | PASS, job 147006592630 — exact-SHA Chromium focused regression step and real Worker/D1 integration both success |
| F0 baseline checks | 47927475853 | PASS |
| Canonical Creator Platform Plan | 47927476065 | PASS |
| Canonical Plan Active Point Audit | 47927476076 | PASS |
| Production Worker source smoke | 47927476185 | PASS |
| Editor Core Test | 47927476155 | IN_PROGRESS at evidence capture; broader SANCI public showcase Chromium step running, subsequent editor/WEB-013 browser/media steps pending; full CI not declared PASS |

**Next dependency-ready scope:** the secondary tenant poll/prediction/reward manage UI and exact scope-consent + method stage (backend fenced here), then remaining native moderation/chat/ad/role/account APIs and EventSub capability-specific tenant acceptance; no blanket route exposure. Secondary provisioning/real Twitch registration and live two-user acceptance remain OPEN. Existing first-site user data unchanged. The primary INT-011, 77.44.7.D, D-06/D-block and complete Visual Editor stay OPEN / NOT CERTIFIED. No owner action required for the next implementation slice.

Development meter: `20261207213945-58268868`, 867 measured elapsed seconds (14m27s), `partial` because overall plan feature remains OPEN. Local checkout revision remains `64f3b9f…` by design; the verified runtime remote commit/tree above is the release identity. Evidence-only follow-up uses `[skip ci]` and must not trigger Worker redeployment.
