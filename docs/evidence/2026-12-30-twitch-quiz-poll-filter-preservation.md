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
- `npx wrangler deploy --dry-run`: completed with `--dry-run: exiting now`; reports the expected Worker bindings and assets, no deployment or D1 operation.
- Fresh production D1 preflight used SELECT-only D1 query API calls. `sqlite_master` returned 16 relevant existing quiz/poll objects (8 for each surface); `community_quiz_draft_revisions` and `community_poll_draft_revisions` each returned count 0; every query reported `rows_written: 0` and `changed_db: false`. No production data was changed.
- The exact base SHA `2baab045a002967ca11b7991892296c8ddd1e3cb` now has all six push workflows PASS: Canonical Creator Platform Plan `52838280119`, F0 baseline `52838280118`, Worker source smoke `52838279989`, Active Point Audit `52838279955`, Editor Core `52838279997`, and Twitch Integration `52838280121`.
- Base Worker deployment `3eacb402-f694-4648-8c58-03e31b5d17f5` runs version `2f12b591-c6ad-4978-9c5a-2b85368c83d1` at 100%. Production `/api/health` returned HTTP 200. The live `admin-community-game-drafts.js` bytes match the base `2baab045` asset SHA-256 `a32dc0f67f6bb50b0d959d5833609923c6a0a089668bf3870b20b15639b26985`. This is base-release evidence, not evidence that the local candidate has shipped.

## Remaining gates

The local candidate still needs to be committed, pushed by normal fast-forward to the latest verified `v2/foundation` HEAD, then pass exact-SHA CI, automatic Worker build and 100% rollout, production health, and exact changed asset hash readback. The full Creator acceptance and any real Creator or provider/game lifecycle acceptance remain open; this local UI regression is not manual acceptance.
