# Admin v3 chatbot navigation follow-up — 2026-12-11

## User-visible gap and scope

The prior 390 px Parancsok slice is live, but it does not make the rest of the Admin match the video. The task tabs deliberately show one chatbot workspace at a time; older managed-bot checks assumed all panels were visible at once. This follow-up corrects the exposed route/accessibility regressions and keeps the remaining video parity explicitly open. Visual Editor and the public site are out of scope and unchanged.

## Changes in this follow-up

- Twitch OAuth return URLs containing `managed_operator` now open the chatbot Overview before the result message is rendered. The previous default Parancsok tab hid that message inside Overview.
- The Chatbot's own cross-page links into Integrations were replaced with short guidance naming the shared Integrations menu. Direct links to another Admin page are not needed inside the Chatbot.
- Browser tests select the task workspace whose panel they assert and check the shared-menu-only navigation contract. No provider write or OAuth flow is sent by the tests.
- The callback regression asserts that the failed result is visible, the Overview tab is selected, and the one-time callback query is removed.

## Checks

- Focused Chromium suite — **17/17 PASS**:
  `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/browser/chatbot-managed-operator.test.mjs tests/browser/chatbot-managed-registration.test.mjs tests/browser/chatbot-managed-command-runtime.test.mjs tests/browser/chatbot-studio-onboarding.test.mjs tests/browser/chatbot-studio-command-library.test.mjs`
- `node --check public/admin-chatbot.js` — PASS.
- `node --check public/admin-managed-bot-registration.js` — PASS.
- `node --check public/admin-managed-bot-operator.js` — PASS.
- Canonical master plan shape — PASS: 13 master files, one active cursor, 396 mappings; acceptance remains NOT CERTIFIED.
- Feature traceability — PASS: 396 source mappings; source fingerprints regenerated after HTML/JS changes.
- `git diff --check` — PASS.
- Wrangler 4.130.0 `deploy --dry-run` — PASS, 544 assets, 3116.13 KiB / gzip 666.35 KiB.

## Read-only production preflight

Two fresh Cloudflare D1 API queries were SELECT-only. The schema inventory read 1,110 rows; the latest five migration names query read 5. Both report `rows_written=0`, `changes=0`, `changed_db=false`; no migration or data write was run.

## Previous slice release and CI findings

The preceding chatbot-commands runtime commit `6ed7de35e81565245072b3fa19407740b124e134` is live from `v2/foundation`. Its Cloudflare deployment is `42556b78-88fd-4fd0-a7d8-c4a8e847bad4`, version `2a92642e-1f2e-4269-bdf9-10583a6901d0`, at 100% traffic. Exact-SHA production source smoke run `48880283482` completed successfully and reported health HTTP 200 plus exact public source byte checks.

That commit's other CI runs exposed tests that still treated all chatbot panels as simultaneously visible and expected cross-module CTAs. We updated those checks and added the OAuth-return regression above. The new follow-up runtime commit has not yet been pushed or deployed; its required CI and release checks must run before it is treated as released.

## Remaining work

49.UX remains **OPEN / PARTIAL / NOT CERTIFIED**. This patch does not implement the timer screen shown in the video, the rest of the chatbot workspaces, other Admin modules, full light/dark and 320/390 px visual acceptance, or the two-tenant acceptance matrix. Next visual implementation should compare the timer workspace against the video and continue one bounded module slice at a time. No claim of whole-admin or full-video parity is made.

## 2026-12-11 — tenant-local Twitch shortcut CI follow-up (49.UX.5, PARTIAL)

The runtime commit `0e40c8561f9b3ba711f01654c45436b29a202f7a` was pushed to `v2/foundation` and deployed as Worker version `6ebf7b10-3864-4ca4-a9a7-df52f190b1a5` at 100% traffic. Its exact-SHA production source smoke run `48883765343` passed. The same-SHA Editor Core and Twitch Integration workflows failed at the tenant-workspace contract: the tenant-managed chatbot intentionally reuses the shared registration UI, and its local `#tenant-channel` shortcut had been changed into plain guidance while removing cross-page Admin navigation.

The follow-up restores the two `#tenant-channel` anchors only when `body.dataset.tenantManagedChatbot === "true"`. On the regular Chatbot route those controls remain plain guidance; there is still no direct cross-page Admin CTA, and the shared Admin menu remains the route switcher. `admin-chatbot.html` advances the registration script cache key to `v19`. This is a narrow tenant-shell regression fix; it does not bring the rest of the Admin into visual parity with the v3 video.

### Checks on this follow-up source

- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-tenant-workspace.test.mjs` — PASS (1/1 file).
- Focused Chromium suite for operator, registration, command runtime, onboarding and command library — PASS (17/17).
- `tests/browser/chatbot-managed-tenant-workspace.test.mjs` — PASS (2/2), including tenant-specific browser flow.
- `npm run typecheck`, `python3 scripts/check-canonical-plan.py`, `python3 scripts/audit-active-plan-point.py`, `python3 tests/plan-contract.test.py` (17/17), feature-traceability check and `git diff --check` — PASS; canonical acceptance remains NOT CERTIFIED.
- Wrangler 4.130.0 `deploy --dry-run` — PASS, 544 assets, 3116.13 KiB / gzip 666.35 KiB.
- Fresh read-only D1 Studio preflight ran only `SELECT` statements: 969 rows read from schema inventory and 77 migration-ledger rows; no D1 migration or data write was attempted.

The repair is not yet committed or pushed at this evidence checkpoint; new exact-SHA CI, deployment, health and asset-hash verification remain pending. The previous `0e40c85` deployment remains live until a verified fix is released. The timer screen, all other Admin routes, complete video parity, full keyboard/mobile/light-dark acceptance and the multi-tenant acceptance matrix remain open. Visual Editor and public site remain untouched.
