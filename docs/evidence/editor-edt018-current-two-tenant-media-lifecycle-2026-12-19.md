# EDT-018 current two-tenant media lifecycle regression

**Date:** 2026-12-19  
**Plan:** 77.44 / WEB-011 → 77.44.7.D, D-06 / EDT-018  
**Branch / tested HEAD:** `v2/foundation` / `d28ae44fe260c8de6bc11696fc3c4a31c03e1948`

## Result

- PASS — `CHROMIUM_PATH=/usr/bin/chromium node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/browser/creator-workspace.test.mjs` (1/1; 184.7 s).

The test runs the real Worker against isolated local D1/R2 and Chromium with two independently registered Creator accounts. The second account uploads and captions its own image; the first account receives 404 for the asset and 403 for the other Creator route, and its media listing omits the image. The second Creator selects the asset and receives its caption in the actual Editor; draft Save/reload preserves it while the public asset remains unavailable. Only the second Creator's explicit Publish makes that asset publicly retrievable.

## Scope

This verifies the current local two-tenant media and Save/Publish path. It does not certify every EDT-018 field/media type, the full D-06 acceptance matrix, or the live production rollout. No production data was changed and no Worker was deployed. EDT-018 and D-06 remain PARTIAL / OPEN.
