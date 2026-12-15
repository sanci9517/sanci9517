# Editor saved preview revision pin — 2026-12-15

## Change

The Visual Editor now includes the last acknowledged saved revision in each saved-preview URL. The Creator preview route compares that revision with the current page revision before rendering. If another save lands between the Editor acknowledgement and preview read, the route returns the existing private, no-store 409 page instead of silently showing a different draft. The route retains its Creator session and membership fence; old preview URLs without a revision continue to work for compatibility. No automatic reload, save, publish, or data write is performed by a stale preview request.

This closes the silent version-switch race. The original QA-18 W13-01 report did not establish the cause of its one-time 409, so that manual reproduction remains OPEN and this change is not recorded as a pass for that original report.

## Verification

- `npm run typecheck` — PASS.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='registration, isolation' tests/browser/creator-workspace.test.mjs` — PASS, 1/1; real Worker/D1 and Chromium coverage verifies the emitted revision, stale-revision 409, tenant denial, explanatory response, and unchanged revision ledger.
- `npm run test:editor:preview-browser` — PASS, 2/2; Worker preview binding and fixed-shell browser regressions.
- `node --test tests/editor-public-asset-cache-bust.test.js` — PASS, 19/19; the Editor entry asset uses a new cache key.
- `node --check public/editor-v2/app.js` and `git diff --check` — PASS.
- Migration safety gate — PASS; no migration is included.
- Wrangler 4.130.0 production dry-run — PASS, 553 public assets read.
- Fresh remote D1 preflight — only `SELECT name FROM d1_migrations ORDER BY name DESC LIMIT 5`; latest migration `0075_admin_ui_preferences.sql`, 5 rows read, 0 rows written, `changed_db=false`.
- Remote D1 postflight repeated the same SELECT after deployment — same 5 migration names, 0 rows written, `changed_db=false`.

## Release

Commit `304d62e1b86f6bc481a83c2c24a5597146dd9b08` was pushed by normal fast-forward to `v2/foundation`. Cloudflare Worker Build `d5e25cf1-6a8f-4cbe-8103-0b3d94211778` for that exact commit completed successfully; deployment `159e94ba-c615-4c7f-9dc5-ca1384a4cf0d` routes 100% to Worker version `a961a4bf-f6ae-48cd-84b1-de59e62bc431` (#4822). Production `/api/health` returned HTTP 200. The deployed `/editor-v2/app.js?v=20261215-preview-revision-pin-v1` bytes match the committed source exactly (SHA-256 `82cde60ca8d4d43da027a0a013adeef363572edfbb767d90fb2980ffb356235e`). The Worker serves the protected `/editor-v2/index.html` directly as HTTP 410 without a session; the exact-SHA Production Worker source smoke workflow, which exercises the configured source check, completed successfully.

For exact SHA `304d62e1b86f6bc481a83c2c24a5597146dd9b08`, F0 (`49626188148`), Production Worker source smoke (`49626188212`), canonical plan (`49626188183`), active point audit (`49626188184`) and Twitch Integration (`49626188242`) completed PASS. Editor Core (`49626188133`) remains IN_PROGRESS at `Test real Worker media upload with isolated D1 and R2`; its final result is not claimed. The two older Editor Core runs `49617930769` and `49621282913` also remain active in the long layout step.

## Acceptance boundary

`77.44.7.D`, D-06, the full Visual Editor, and QA-18 W13-01 remain OPEN / NOT CERTIFIED. The code is live and covered by targeted local tests plus exact production source smoke; full Editor Core CI, Twitch CI, and the original QA-18 manual reproduction remain outstanding.
