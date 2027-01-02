# Editor layer reference filter setup settlement — 2027-01-02

## Scope

This is a test-only correction for the recurring Editor layout shard-0 failure in `tests/browser/editor-layer-tree-persistence.test.js`, test “layer reference inventory includes draft and published header/footer links without exposing route queries”. The earlier failure recorded one `PUT` while asserting that local filter controls issue no admin request. That attempt captured only the method, so it did not establish the request path or payload.

## Diagnosis and correction

The test opened the Layers rail and began observing requests before the normal debounced account workspace-preference write had settled. The rail can queue that preference write during setup. The sibling large-inventory test already drained setup before checking the filter. The filter itself must remain entirely local.

The fixture now supports an opt-in delay for workspace preference PUT responses. This case uses 350 ms and explicitly waits for the preference GET and the exact workspace PUT response before attaching its request tracker. The filter tracker retains method, path, and body for any `/api/admin/` request and still asserts an empty list after the search and kind filters run. Existing assertions also keep page Save/Publish writes at zero. The production editor code is unchanged.

## Verification

- The focused reference-inventory case passed three consecutive runs with the delayed fixture response.
- The complete `editor-layer-tree-persistence.test.js` passed 31/31.
- `npm run test:editor:layout:shard -- --shard 0` passed: 26/26 layout files, 1/1 separately dispatched PARTIAL-type batch, and 1/1 preview file. The changed inventory case passed inside this full shard.

This closes the observed shard-0 setup race in the browser-test fixture. It does not certify full EDT-012 or D-06 owner/device acceptance; those remain OPEN / NOT CERTIFIED.
