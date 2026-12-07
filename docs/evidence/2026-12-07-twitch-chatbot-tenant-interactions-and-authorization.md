# INT-011 / 77.44.7.D — tenant interaction management and authorization fences

2026-12-07. Partial implementation, OPEN / NOT CERTIFIED. This is evidence for the existing canonical plan, not a second roadmap. First creator is a tenant, not a global authorization bypass. Save and activation remain separate. No new dependency, paid platform, provider permission activation, production tenant provisioning or D1 migration.

## Implemented

- Independent `TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY` and `TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY` stages require all existing tenant admin/read/write/membership/scoped-settings gates; expose only POST polls/predictions and POST channel-points respectively. Stage-specific scopes `channel:manage:polls`, `channel:manage:predictions` and `channel:manage:redemptions` are independently allowed for explicit management OAuth and checked again before callback exchange. Existing grants are retained, never silently reduced. UI server markers default disabled. Production still has no `SITE_TENANT_ADMIN_ENABLED` or secondary OAuth redirect allowlist.
- Tenant Twitch UI: create/terminate/archive polls; create/lock/cancel/resolve predictions (explicit selected winner in the verified locked prediction); create/update/delete manageable rewards and read pending redemptions for an exact currently selected reward. Single and bounded bulk fulfillment/cancellation use explicit selection, confirmation and verified broadcaster. Read-only and manageable rewards are distinguished. Current record and fresh five-minute snapshot must agree; after every mutation or uncertainty projections clear and a fresh user-triggered read is required; incomplete bulk is not declared successful; no automatic retry.
- Native moderation: 13 write variants across bans/timeouts/unban, AutoMod settings, Shield Mode, warning, blocked terms, unban requests, moderator/VIP membership. Site/admin/initiating session/channel/grant/token epoch guarded at each effect (including post-audit check) and before result release. Exact expected channel mandatory for secondary and sent by canonical UI, with legacy first-site compatible payload shape preserved. Canonical controls lock and clear previous channel rows upon access drift. No new secondary moderation gate or scope consent enabled in this block.
- Existing native and extra Twitch read/write credential fences now check exact cookie-derived session hash, actor, active site/admin membership and exact connection credential epoch in one SQLite snapshot. Revocation at the final epoch SELECT denies access; alternate same-user session cannot substitute. Legacy enforcement-off first site still requires current global admin session and active site; secondary fails closed. External provider effects are not transactionally atomic with D1 after the final check; a result after grant loss is not disclosed or retried.
- Native signed EventSub callback: recheck verified callback host/site and active site/channel atomically at event admission and receipt insertion/duplicate lookup; same message ID with altered safe projection/occurrence is rejected, same ID on two independently scoped sites is isolated. Advisory signed revocations do not mutate local data. Generic native EventSub lacks a durable subscription-ID registration table; managed bot registration correlation remains exact. No live subscription change.
- Tenant chatbot FAQ and loyalty draft editors: one-node literal whole-word NFC keyword replies with add/edit/toggle/remove, default disabled, collision validation and advanced graphs preserved in order; bounded virtual loyalty policy (award, per-day cap, minimum interval) uses existing draft validation/CAS. No balance mutation or automatic activation; supported runtime projection unchanged. Reload/known access loss clears previous private draft, FAQ, timer, simulation, points, and comparison projections rather than keeping stale forms usable.
- Four managed chatbot runtime/status/diagnostic routes (command and timer status, command and moderation diagnostics) recheck exact initiating session/admin membership/active site in a single query before serializing private data, including post-mutation/conflict responses. Existing lifecycle write CAS remains; committed authorized operations are not undone if result disclosure is subsequently denied.

## Local verification

- Final nonbrowser `test:integrations` command: 757/757 PASS; exact epoch race tests, 13 moderation variants, two-site collisions, copied session, role/site/session revocation, provider ambiguous outcomes. `npm run typecheck` PASS.
- Nonbrowser `test:chatbot`: 273/273 PASS; extended focused chatbot/tenant workspace/keyword/loyalty tests 282/282 PASS; site workspace test uses independent SQLite data for first/A/B and no outbox or active state changes. Managed status/diagnostic focused 87/87 PASS.
- `npm run test:web013`: 122/122 PASS; exact independent stage and OAuth callback revocation test included, focused stage/live contracts 11/11 PASS. `npm run test:schedule`: 59/59 PASS. `npm run test:editor`: 543/543 PASS (523 editor/contract + 5 template + 15 preferences).
- Tenant UI DOM harness 9/9 PASS; 179 unique DOM IDs, changed JS and test syntax valid. Local real Chromium not installed; hosted exact-SHA Chromium step is required for the new controls. No production provider actions were triggered by mocks.
- Canonical plan 13 files / 396 mappings / one cursor; source traceability 396/396, plan contract 17/17, git diff whitespace check PASS. Canonical master preserved verbatim: blob `26f5f084113408333f6ca6b50509462d2406dc25`, 2,237,813 bytes.
- SELECT-only remote D1 preflight: 70 migration markers, 1 active site, 0 FK violations, active chatbot release activation version 5 / draft revision 2 / paused 0, 0 timer activations, historical receipts sent 4 and dropped 2. Zero rows written across all queries. D1 daily usage at preflight 89,840 reads / 470 writes (within included 5M/100k daily quotas), Worker build limit not exhausted. No paid upgrade; billing API not connected.
- `WRANGLER_SEND_METRICS=false npm run deploy:safe -- --dry-run --outdir /tmp/round-native-dec7-worker` PASS; safety gate exact 0068 and older manual migrations, no replay; Wrangler 4.130.0, 487 assets. `COMMUNITY_WORKER_BUNDLE=/tmp/round-native-dec7-worker/index.js node --test tests/community-participation-worker.test.mjs`: 1/1 real Worker/SQLite PASS.
- 53-file reviewed exact source tree `7474dd67115bd92269764579010d60e94acd3b61`; verified remote commit `03d78a91f70a48825f89df73af10a9cb66a15325`, parent `e54312a8e2ff785b7338569439146e3fe25569b7`, normal expected-head non-force advancement of sole `v2/foundation`. Repo public, standard hosted CI, active branch ruleset no bypass, restrict outside foundation. No additional branch.

## Production release verification

Cloudflare automatic build `ed4434dc-e119-4374-aa5f-0c03b6f9fa99` completed SUCCESS for exact commit `03d78a91f70a48825f89df73af10a9cb66a15325` (2026-12-07 22:11:17 UTC), `v2/foundation`, `npm run typecheck`, `npm run deploy:safe`. Deployment `7dedee30-f7ce-4ab9-bf63-1c10efa39dd2`, Worker version `d66fd682-7070-4223-b44c-96c319900d07` receives 100% traffic (22:11:10 UTC). No D1 migrations.

Exact-SHA Production Worker source smoke run 47931099242, job 147019420224, health/public SHA-256 step PASS, including guarded Admin backing HTML HTTP 410 checks and changed assets. Direct shell network GET attempts timed out; do not claim independent curl success. CI source expected hashes and exact-source verification:

| Asset | SHA256 |
|---|---|
| `public/admin-integrations.js` | `2069e7f2fc87390ddd6711a9df120effcc488d009e96ce1018b6c469fcdb596e` |
| `public/assets/admin-tenant-twitch.js` | `64f5a5160b5fe9cad9ea26dc766e6c8d47150a11272c1323e9d493050742f636` |
| `public/assets/admin-tenant-twitch.css` | `54f703a25e6b7208c88ea679643dafb10239080b549998015b469c08e87805df` |
| `public/assets/admin-tenant-chatbot.js` | `17567294696f093a8892fc133033f1ffd2b36145e6a2916c90efeb80814fe7bd` |

Read-only authenticated browser verified `/admin/twitch#twitch-interactions`: new cache key 20261207-stream-control-25, connected account, no existing polls or predictions. On `/admin/chatbot` saved revision 2 equals locally enabled command release 2; no provider write, sending, OAuth re-consent, or activation performed.

SELECT-only D1 postflight: preflight counts and activation version unchanged, 70 markers, 1 active site, 0 FK violations, active chatbot release version 5 / draft 2 / paused 0, 0 timers, sent 4 and dropped 2 receipts. 0 rows written by checks. Daily D1 usage readback 90,187 reads / 470 writes; included quotas not exhausted, Cloudflare build minutes limit not reached. No new charge, no paid upgrade; billing API not connected.

## Exact-SHA remote CI

| Workflow | Run | Observed outcome |
|---|---:|---|
| Twitch Integration Check | 47931100077 | PASS, job 147019423473: focused Twitch and managed chatbot real Chromium regressions and real Worker/D1 integration both success |
| F0 baseline checks | 47931099240 | PASS |
| Canonical Creator Platform Plan | 47931098977 | PASS |
| Canonical Plan Active Point Audit | 47931099262 | PASS |
| Production Worker source smoke | 47931099242 | PASS |
| Editor Core Test | 47931099306 | IN_PROGRESS at evidence capture; broader unrelated Editor/WEB-013 browser/media gate not declared PASS |

**Next dependency-ready scope:** secondary tenant native moderation controls, bans, blocked terms, unban requests and channel roles UI with their exact scope/method gates; then remaining native chat/ad/commercial/account/guest/API operations with capability-specific acceptance. More managed-chatbot regulars, moderation configuration, queue and flow UI parity remain open. No blanket route exposure; no new paid service. Only one live site exists; authenticated real second-tenant Twitch OAuth, live provider mutation and end-to-end acceptance remain OPEN. The complete INT-011, 77.44.7.D, D-06/D-block and Visual Editor remain OPEN / NOT CERTIFIED.


Development meter: `20261207215938-ef3c26c8`, 817 measured elapsed seconds (13m37s), partial because overall plan feature remains OPEN. Local checkout revision remains 64f3b9f by design; exact remote runtime SHA/tree above is the release identity. Evidence-only follow-up uses [skip ci] and must not trigger Worker deployment.
