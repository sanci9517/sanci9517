# 2026-12-30 — 49.7.A E/P2.1 / BR-10 quiz and poll draft filter preservation

**PARTIAL — local source candidate; candidate production release not yet started.** This continues the paired private quiz/poll draft review identified by the quote-command binding evidence. The Visual Editor acceptance remains independent and open. No new feature ID, D1 schema, scope, service, fee, provider call, saved draft, game/session launch, publication, score, points or OBS effect was added.

## User-facing gap and change

In the shared private quiz/poll review panel, typing into the local question search or changing a state/connection facet called the same render path used after selecting a different draft. That path reset the authoring fields to the selected source revision. If a draft no longer matched the active facet, the select silently changed to “new question”, which also changed the operation. This could discard unsaved text or accidentally turn the next explicit preview into a create operation.

The shared panel now keeps the current selection as an explicitly labeled “selected outside filters” option, preserves typed authoring fields while local facets redraw, and invalidates any pending confirmation. An explicit change to a different row still loads that row’s values and chooses its first allowed operation (revise for a current draft, cancel for a stale draft, create for a new draft). The server routes, CAS, exact tenant fences, sample TTL, and independent downstream session/reward/public/overlay gates are unchanged.

The shared script cache key is bumped in all three admin entrypoints. The authenticated Worker route contract and browser fixture now assert the new key.

## Validation

- `npm run test:chatbot`: 557 server/unit tests PASS and 154 browser tests PASS on the candidate before the unrelated Editor fast-forward. The full suite includes the BR-10 tests across primary chatbot, secondary chatbot, and primary Community shells; both themes; 320/390/1280 viewport sizes; facet changes, no-match search, preserved unsaved fields, explicit row switching, stale samples, close/hide/revoke and no writes.
- Current post-fast-forward focused browser run: `node --test tests/browser/chatbot-quiz-drafts.test.mjs tests/browser/chatbot-poll-drafts.test.mjs` — 3 PASS, 0 FAIL, across three authenticated shell fixtures.
- Current focused Worker/server run: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/chatbot-quiz-drafts.test.js tests/chatbot-poll-drafts.test.js tests/twitch-managed-bot-community-worker.test.mjs` — 20 PASS, 52 existing review-only cases SKIP, 0 FAIL.
- `npm run test:web013:migration-gate`: PASS. No migration was added.
- `npx wrangler deploy --dry-run`: completed with `--dry-run: exiting now`; reports the expected Worker bindings and assets, no deployment or D1 operation. This was run again after the non-overlapping Editor fast-forward.
- Fresh production D1 preflight used SELECT-only D1 query API calls. `sqlite_master` returned 16 relevant existing quiz/poll objects (8 for each surface); `community_quiz_draft_revisions` and `community_poll_draft_revisions` each returned count 0; every query reported `rows_written: 0` and `changed_db: false`. No production data was changed.
- The exact base SHA `2baab045a002967ca11b7991892296c8ddd1e3cb` had all six push workflows PASS: Canonical Creator Platform Plan `52838280119`, F0 baseline `52838280118`, Worker source smoke `52838279989`, Active Point Audit `52838279955`, Editor Core `52838279997`, and Twitch Integration `52838280121`.
- The subsequent non-overlapping Editor SHA `699105a89d8623943d6387187c9275a99e64ba75` reached Worker deployment `5c4723b0-92df-4238-8bbe-d7ea718fc563`, version `5bfe36b4-5e34-45ec-909b-f3024ba48ea3`, at 100%. Production `/api/health` returned HTTP 200 and the live `editor-refresh.css` bytes matched that SHA's source (`21352df92370cc92c0cfe27403db05f51ce1ee1929c0970a9db5d4e9475077ea`). Its Twitch Integration and Editor Core exact-SHA workflows were still running when the BR-10 candidate was pushed.

## Candidate release and plan-check correction

- Runtime commit `bcf418ebb901d9a19aba97658085e635bf6525bf` was pushed normally with parent `699105a89d8623943d6387187c9275a99e64ba75`. GitHub reported F0 PASS (`52841966703`) and Production Worker source smoke PASS (`52841966662`); Twitch Integration `52841966810` and Editor Core `52841966724` were still in progress/queued at this evidence update.
- The first exact Canonical Creator Platform Plan run (`52841966783`) failed because the changed Admin HTML fingerprints, shared game-drafts asset, and Worker test source still had their old values in `docs/evidence/feature-traceability.json`. The failure was detected after the push; no plan cursor or feature acceptance state was changed.
- The five affected fingerprint values were then refreshed surgically. `python3 tests/plan-contract.test.py` passes **22/22** on the corrected local tree. This local correction still requires a normal documentation-only follow-up commit; it does not retroactively turn the failed `bcf418e` exact run into PASS.
- Candidate Worker deployment `5b0b5e32-1dda-4511-ab67-442f665fc4de` runs version `4bad8dda-2e70-44d9-8fc8-fc7a637cdb7f` at 100%. Production health returned HTTP 200. The live shared `admin-community-game-drafts.js?v=2-filter-preserve` bytes exactly match the candidate source SHA-256 `c9d8a60c77b958046592b3e8d963ace79e603315ce1c13b92cb267240b93e12a`; the source smoke workflow is PASS. The three Admin HTML entrypoints remain auth-gated and were not directly fetched without an authenticated owner session.

## Remaining gates

The local fingerprint correction still needs a documentation-only fast-forward delivery with the repository's `[skip ci]` convention after the 22/22 local plan-contract test. The `bcf418e` exact Canonical Plan check remains recorded as failed, so the runtime batch is not fully CI-certified even though F0/source smoke passed and the candidate Worker is live. The full Creator acceptance and any real Creator or provider/game lifecycle acceptance remain open; this local UI regression is not manual acceptance.

## Independent 22:41–22:44 CET reconciliation

The documentation-only fingerprint refresh is present in `eda35a5065349b984271e13bc81c62aaefe1b12d`, with metrics-only follow-up `cdbeb85a2e959eef8a19ae4fc00fc4636cb24014`; both used `[skip ci]`, neither retroactively certifies the runtime. Exact runtime Twitch Integration `52841966810` succeeded; F0 and source smoke succeeded as previously recorded. Editor Core shard6 observed a visitor-side count before asynchronous rendering, with failed job rerun requested. The independent fix synchronizes the structural regression to the exact rendered root and expected positive-scope node, preserving all negative and isolation assertions; real local Chromium 1/1 PASS 92.95s on the exact bcf418e runtime tree. Reproducible plan22/trace396 PASS, unchanged acceptance flags. Normal non-runtime corrective follow-up requests fresh CI and adds the canonical BR-10 evidence link. No runtime, schema or production data change. Independent production readback verified exact Cloudflare build/100% version and live JS bytes above, health/root/Tina HTTP 200, anonymous editor API401, D1 SELECT ledger95/schema681/pages48 and zero rows written. Full creator acceptance OPEN.
