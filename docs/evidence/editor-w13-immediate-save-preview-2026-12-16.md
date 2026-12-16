# Editor preview immediately after Save — W13-01 automated follow-up (2026-12-16)

## Automated browser result

The two-Creator registration/isolation browser flow now exercises the normal popup-enabled **Mentés és előnézet** path. A dirty Editor draft is saved with `publish:false`; the opened Creator preview URL carries exactly the version returned by the save response; its bound preview iframe returns HTTP 200 and renders the saved content. The public visitor still receives 404, so this action does not publish. The same run also retains the popup-blocked fallback, which confirms the draft is saved and shows the manual preview guidance, while an earlier preview binding is rejected with 409 after the revision changes.

Command:

```sh
node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='registration, isolation' tests/browser/creator-workspace.test.mjs
```

Result: **1/1 PASS**, using local Miniflare D1/R2 and Chromium. This is a new test-only change in `tests/browser/creator-workspace.test.mjs`; it does not change runtime code, production data or the published route.

## Acceptance boundary

The automated reproduction now verifies the normal immediate-save preview path and the stale-binding failure path without reloading the Editor. It does **not** establish the root cause of the one-off QA-18 W13-01 manual 409 from 2026-12-10, and does not change its historical manual status to PASS. Real account/device acceptance and the full D-06/Editor acceptance remain OPEN / NOT CERTIFIED. Save remains separate from Publish.
