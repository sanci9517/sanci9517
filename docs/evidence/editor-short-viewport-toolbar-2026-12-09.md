# Editor short-viewport toolbar — 2026-12-09

## Finding and change

A real Chromium regression at an effective 720×450 CSS-pixel viewport (desktop at 200% zoom) showed the fixed mobile quick-action bar covering the canvas toolbar's duplicate zoom controls. The fix keeps zoom in one reachable location on short viewports, compacts the canvas toolbar above the fixed bar, and reduces the action bar to four columns on very narrow screens.

The browser regression now checks actual visibility and center-point hit testing for all seven actions at 720×450 and 320×450, verifies no narrow-screen overflow, and verifies that the toolbar remains above the fixed bar. The Editor stylesheet cache token was updated.

## Verification

- Focused Chromium short-viewport regression: PASS at 720×450 and 320×450.
- `tests/editor-public-asset-cache-bust.test.js`: PASS.
- `npm run typecheck`: PASS.
- `git diff --check`: PASS.
- Wrangler 4.130.0 `npm run deploy:safe -- --dry-run`: PASS; no deployment from the dry-run.
- Production D1 preflight: SELECT-only; 10 rows read, 0 writes, 0 changes. No migration or data mutation.
- No R2 operation, new dependency, paid service, or new paid cost.

## Exact source and release

- Runtime source commit: [f8799171dda6058396aed3c2177166c94d01938b](https://github.com/sanci9517/sanci9517/commit/f8799171dda6058396aed3c2177166c94d01938b), on `v2/foundation`.
- Exact-SHA production Worker smoke: [run 48380098960](https://github.com/sanci9517/sanci9517/actions/runs/48380098960), SUCCESS; `/api/health` returned HTTP 200 and deployed asset hashes matched.
- Cloudflare deployment: `69ff2a6f-0783-46eb-a14b-37c5a029b9da`; Worker version `83a168f2-91a5-4023-8e6e-0f294f3efb66`, 100% traffic.
- `public/editor-v2/editor-refresh.css` SHA-256: `8df22d0819ac326b76149586aa2272af4d6713db8138759810a1b1f7b5ea5114`.
- `public/editor-v2/index.html` SHA-256: `185126fdc9c9f875d0081b9cc4c86a30320d6f06ec37232ce742afc39f51d7b1`.
- Exact-SHA F0 baseline run [48380098825](https://github.com/sanci9517/sanci9517/actions/runs/48380098825): SUCCESS.
- Exact-SHA Twitch Integration run [48380098757](https://github.com/sanci9517/sanci9517/actions/runs/48380098757): SUCCESS.
- Exact-SHA Editor Core run [48380099114](https://github.com/sanci9517/sanci9517/actions/runs/48380099114): PENDING when this evidence was recorded. Its Worker media integration step succeeded; its full browser layout regression was still in progress. This is not a full CI pass.

## Scope and remaining work

This fixes one responsive Editor defect only. It does not complete `77.44.7.D`, D-06, the full D block, or the Visual Editor. The canonical plan's full capability, multi-user, manual/physical and release acceptance requirements remain open. Save and Publish remain separate.
