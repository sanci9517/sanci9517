# RES-013 current production checkpoint — 2026-12-23

## Verified implementation and production state

The production Editor contains the site-owned WOFF2 selection and font delivery path described in [the implementation evidence](editor-d06-res013-private-woff2-2026-12-22.md). The runtime source release is commit `374b3791c71f626a90eef0b5d5777ba0b3c58c2d` on `v2/foundation`. Its production Worker deployment is `5a0610ed-3443-4b71-b163-c72951fd26a8`, with version `6ef2a308-6132-4fde-bd51-144f46f3a563` serving 100% of traffic. Production `/api/health` returned HTTP 200 and `ok:true`. The live `public/editor-v2/app.js` SHA-256 `90f9460b84cdbfdd595ae4148e056900d8ceaeae5c93f0f2956069e4d097bb5b` matches the deployed source bytes.

The latest completed Editor Core workflow recorded for the font picker path was #4576; all 17 jobs passed, including the layout shard containing `tests/browser/editor-font-asset-picker.test.js`. F0 #2849, Twitch #3946 and production source smoke #1064 passed. Subsequent capability-label test commit `9e38487004190177556085c2d2e0b863ecbc1f00` also passed Editor Core #4583 (17/17), F0 #2856 and Twitch #3953. The current docs-only follow-up is tracked separately and does not change runtime source.

The automated checks cover exact `font/woff2` filtering, stable UUID tokens, malformed token rejection, private-by-default delivery, same-site published visible references, hidden-reference denial, foreign-tenant rejection and distinct identities for identical font bytes. No production D1 migration, D1 row write or R2 mutation was part of this release.

Current targeted rerun: `CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-font-asset-picker.test.js` **1/1 PASS**; `node --experimental-loader ./tests/ts-extension-loader.mjs --test --test-name-pattern='WOFF2 font uploads' tests/media-api.test.js` **1/1 PASS**; `node --test public/editor-v2/tests/font-registry.test.js` **4/4 PASS**.

## Acceptance boundary

RES-013 is **PARTIAL**, not complete. The two-Creator production lifecycle still needs the owner-controlled manual acceptance: upload and select a font independently in two Creator accounts, save and reload each Editor, compare Canvas with the saved public Preview, verify that Save alone does not alter the published result, then Publish and confirm the intended change. The user has asked to defer the consolidated manual checks until they signal. Rights/source/permission records also need a deliberate product acceptance; visible metadata and a warning do not establish licensing permission. D-06, 77.44.7.D and complete Visual Editor acceptance remain OPEN / NOT CERTIFIED.
