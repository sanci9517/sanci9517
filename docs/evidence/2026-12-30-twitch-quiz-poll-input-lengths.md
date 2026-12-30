# 2026-12-30 — 49.7.A / P2.1 / BR-10 quiz and poll input bounds

**PARTIAL — local candidate only; not released.** The plan's main cursor remains `77.44 / WEB-011` → `77.44.7.D`; this is an independent, already-open INT-011 workstream. No D1 migration, production data write, new OAuth scope, provider call, chat action, score, reward, launch, publication, or OBS effect was added.

## User-facing issue and fix

The private quiz/poll authoring panel allowed a 320-character question and 160-character options in its native fields, while its existing validated plan contract accepts at most 160 and 80 characters respectively. A creator could therefore enter text the UI permitted but the preview rejected. The shared panel now sets native `maxlength` values to 160 for questions and 80 for each option. All three authenticated Admin shells point at the new cache key `admin-community-game-drafts.js?v=3-plan-lengths`.

## Evidence

- Browser regression: `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/chatbot-quiz-drafts.test.mjs tests/browser/chatbot-poll-drafts.test.mjs` — **3 PASS, 0 FAIL**. Both quiz and poll assert the exact maxlength values and verify keyboard entry is capped at 160/80. Existing paired BR-10 coverage also exercises the three authenticated shells, dark/light themes, 320/390/1280 px layouts, local filtering with unsaved input preservation, stale/revoked state, and no implicit writes.
- Worker/server regressions: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/chatbot-quiz-drafts.test.js tests/chatbot-poll-drafts.test.js tests/twitch-managed-bot-community-worker.test.mjs` — **20 PASS, 52 review-only SKIP, 0 FAIL**. Quiz/poll source/version assertions cover the new asset key and both tenant shells.
- `python3 tests/plan-contract.test.py` — **22/22 PASS** after refreshing all changed source fingerprints in the crosswalk. `npm run test:web013:migration-gate`, `npx wrangler deploy --dry-run`, `node --check public/assets/admin-community-game-drafts.js`, and `git diff --check` — **PASS**. The dry run read 772 assets and exited without deployment.
- After the exact Editor C3J work reached `f7930370df90a9a7d81902c2f6a7b7307e0a2368`, the local BR-10 commit was rebased on that latest `v2/foundation` parent without conflict; the intervening commit changed Editor sources and shared evidence only, not the chatbot source/test inputs. The full `npm run test:chatbot` command completed **PASS** on the same chatbot source tree; its browser phase reported **154 PASS, 0 FAIL**. Plan-contract was rerun after rebase: **22/22 PASS**.
- Earlier exact CI for the previous BR-10 selection-preservation runtime SHA had F0 and production source smoke PASS, Twitch Integration PASS; its Canonical Creator Platform Plan run failed on stale fingerprints from that older SHA. The current local plan contract passes after refreshing changed source fingerprints; this does not rewrite the old GitHub result.
- Production deployment, live asset hash for this candidate, and fresh pre-deploy D1 preflight: **NOT RUN**. The previous C3J Editor Worker deployment is separate and currently live; this chatbot candidate is still unpushed and must pass the normal release gates before its own runtime rollout.

## Remaining

BR-10 and INT-011 stay **PARTIAL / OPEN**. Actual owner/provider game lifecycle acceptance, broader managed action parity, final exact-SHA CI and release checks remain open. This narrow input-bound fix does not certify the complete chatbot or Visual Editor.
